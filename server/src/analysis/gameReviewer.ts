import {
  MAX_REVIEW_PLIES,
  REVIEW_PRESETS,
  type EngineConfig,
  type PieceColor,
  type PlyEval,
  type PlyLineEval,
  type ReviewPresetId,
  type ReviewPresetSpec,
  type ServerMessage,
  type UciInfoLine,
} from '@rcg/shared';
import { UciEngineProcess } from '../uci/uciProcess';

type Send = (m: ServerMessage) => void;

export interface ReviewStartRequest {
  reviewId: string;
  engineId: string;
  startFen: string;
  moves: string[];
  preset: ReviewPresetId;
}

export interface GameReviewerOptions {
  /** Autorise un binaire non exécutable (ex. script Node de test) */
  skipExecCheck?: boolean;
}

const MOVE_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const FEN_RE = /^[1-8pnbrqkPNBRQK/]+ [wb] [KQkq-]+ (-|[a-h][36]) \d+ \d+$/;

interface ActiveRun {
  reviewId: string;
  cancelled: boolean;
  proc: UciEngineProcess | null;
  stopTimer: ReturnType<typeof setTimeout> | null;
  donePromise: Promise<void>;
}

function clampSpin(value: string, min?: number, max?: number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Valeur numérique invalide : ${value}`);
  return String(Math.min(max ?? n, Math.max(min ?? n, Math.round(n))));
}

function validateRequest(req: ReviewStartRequest): { presetSpec: ReviewPresetSpec; startTurn: PieceColor } {
  if (typeof req.reviewId !== 'string' || !req.reviewId.trim() || req.reviewId.length > 128) {
    throw new Error('Identifiant d\'analyse invalide');
  }
  if (typeof req.engineId !== 'string' || !req.engineId.trim()) {
    throw new Error('Identifiant de moteur manquant');
  }
  if (req.startFen !== 'startpos' && (typeof req.startFen !== 'string' || !FEN_RE.test(req.startFen))) {
    throw new Error('FEN initiale invalide');
  }
  if (!Array.isArray(req.moves) || req.moves.length > MAX_REVIEW_PLIES) {
    throw new Error(`Nombre de coups invalide (max ${MAX_REVIEW_PLIES})`);
  }
  for (const mv of req.moves) {
    if (typeof mv !== 'string' || !MOVE_RE.test(mv)) {
      throw new Error(`Coup UCI invalide : ${String(mv)}`);
    }
  }
  const presetSpec = REVIEW_PRESETS[req.preset];
  if (!presetSpec) {
    throw new Error('Préréglage d\'analyse invalide');
  }
  const startTurn: PieceColor = req.startFen === 'startpos'
    ? 'w'
    : (req.startFen.split(' ')[1] === 'b' ? 'b' : 'w');
  return { presetSpec, startTurn };
}

/**
 * Orchestre l'analyse complète d'une partie position par position sur un processus
 * moteur UCI dédié, avec streaming par demi-coup et annulation immédiate.
 */
export class GameReviewer {
  private activeRun: ActiveRun | null = null;
  private startChain: Promise<void> = Promise.resolve();

  constructor(
    private readonly getEngine: (id: string) => EngineConfig | undefined,
    private readonly send: Send,
    private readonly options: GameReviewerOptions = {},
  ) {}

  start(req: ReviewStartRequest): Promise<void> {
    this.startChain = this.startChain.then(() => this.beginRun(req));
    return this.startChain;
  }

  private async beginRun(req: ReviewStartRequest): Promise<void> {
    const safeReviewId = typeof req.reviewId === 'string' && req.reviewId ? req.reviewId : 'unknown';
    let validated: { presetSpec: ReviewPresetSpec; startTurn: PieceColor };
    try {
      validated = validateRequest(req);
    } catch (err) {
      this.send({
        type: 'review.error',
        reviewId: safeReviewId,
        message: err instanceof Error ? err.message : 'Requête d\'analyse invalide',
      });
      return;
    }

    const cfg = this.getEngine(req.engineId);
    if (!cfg) {
      this.send({ type: 'review.error', reviewId: req.reviewId, message: 'Moteur inconnu' });
      return;
    }

    await this.stop();

    let resolveDone!: () => void;
    const donePromise = new Promise<void>((resolve) => { resolveDone = resolve; });
    const run: ActiveRun = {
      reviewId: req.reviewId,
      cancelled: false,
      proc: null,
      stopTimer: null,
      donePromise,
    };
    this.activeRun = run;

    void this.executeRun(run, cfg, req, validated.presetSpec, validated.startTurn).finally(resolveDone);
  }

  private async executeRun(
    run: ActiveRun,
    cfg: EngineConfig,
    req: ReviewStartRequest,
    presetSpec: ReviewPresetSpec,
    startTurn: PieceColor,
  ): Promise<void> {
    const totalPlies = req.moves.length + 1;
    let completed = 0;
    let fatalError: string | null = null;

    const args = [...cfg.args, ...(cfg.dialect === 'rodent5' && cfg.allOptions ? ['alloptions'] : [])];
    const proc = new UciEngineProcess({
      binaryPath: cfg.binaryPath,
      args,
      ...(this.options.skipExecCheck ? { skipExecCheck: true } : {}),
    });
    run.proc = proc;

    try {
      await proc.start();
      if (run.cancelled) return;

      const known = new Map(proc.options.map((o) => [o.name.toLowerCase(), o]));
      if (cfg.options) {
        for (const [name, value] of Object.entries(cfg.options)) {
          const spec = known.get(name.toLowerCase());
          if (!spec) continue;
          proc.setOption(spec.name, spec.type === 'spin' ? clampSpin(value, spec.min, spec.max) : value);
        }
      }

      const limitOpt = known.get('uci_limitstrength');
      if (limitOpt) proc.setOption(limitOpt.name, 'false');

      const multipvOpt = known.get('multipv');
      if (multipvOpt) {
        const clamped = clampSpin(String(presetSpec.multipv), multipvOpt.min, multipvOpt.max);
        proc.setOption(multipvOpt.name, clamped);
      }

      await proc.isReady();
      proc.newGame();
      await proc.isReady();
      if (run.cancelled) return;

      this.send({
        type: 'review.started',
        reviewId: run.reviewId,
        engineName: proc.identity.name ?? cfg.name,
        totalPlies,
        preset: req.preset,
      });

      for (let ply = 0; ply < totalPlies; ply++) {
        if (run.cancelled) break;
        const turn: PieceColor = ((startTurn === 'w' ? 0 : 1) + ply) % 2 === 0 ? 'w' : 'b';
        const plyEval = await this.evaluatePosition(
          run,
          proc,
          req.startFen,
          req.moves.slice(0, ply),
          ply,
          turn,
          presetSpec,
        );
        if (run.cancelled) break;
        completed = ply + 1;
        this.send({
          type: 'review.ply',
          reviewId: run.reviewId,
          plyEval,
          completed,
          total: totalPlies,
        });
      }
    } catch (err) {
      if (!run.cancelled) {
        fatalError = err instanceof Error ? err.message : 'Erreur pendant l\'analyse moteur';
      }
    } finally {
      if (run.stopTimer) {
        clearTimeout(run.stopTimer);
        run.stopTimer = null;
      }
      await proc.quit().catch(() => {});
      if (this.activeRun === run) {
        this.activeRun = null;
      }
      if (fatalError) {
        this.send({ type: 'review.error', reviewId: run.reviewId, message: fatalError });
      } else {
        this.send({
          type: 'review.done',
          reviewId: run.reviewId,
          cancelled: run.cancelled,
          completed,
          total: totalPlies,
        });
      }
    }
  }

  private evaluatePosition(
    run: ActiveRun,
    proc: UciEngineProcess,
    startFen: string,
    movesPrefix: string[],
    ply: number,
    turn: PieceColor,
    presetSpec: ReviewPresetSpec,
  ): Promise<PlyEval> {
    return new Promise((resolve, reject) => {
      const exactByRank = new Map<number, PlyLineEval>();
      const fallbackByRank = new Map<number, PlyLineEval>();
      let settled = false;
      let hardTimer: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (run.stopTimer) {
          clearTimeout(run.stopTimer);
          run.stopTimer = null;
        }
        if (hardTimer) {
          clearTimeout(hardTimer);
          hardTimer = null;
        }
        proc.off('info', onInfo);
        proc.off('bestmove', onBestmove);
        proc.off('exit', onExit);
      };

      const onInfo = (info: UciInfoLine) => {
        const rank = info.multipv ?? 1;
        if (rank < 1 || rank > presetSpec.multipv || !info.score) return;
        const entry: PlyLineEval = {
          rank,
          score: info.score,
          pv: info.pv ?? [],
          ...(info.depth !== undefined ? { depth: info.depth } : {}),
        };
        if (!info.score.bound) {
          exactByRank.set(rank, entry);
        } else {
          const prev = exactByRank.get(rank);
          if (!prev || (entry.depth ?? 0) > (prev.depth ?? 0)) {
            fallbackByRank.set(rank, entry);
          }
        }
      };

      const onBestmove = (move: string) => {
        if (settled) return;
        settled = true;
        cleanup();

        const merged = new Map<number, PlyLineEval>(fallbackByRank);
        for (const [r, line] of exactByRank) {
          merged.set(r, line);
        }
        const lines = Array.from(merged.values()).sort((a, b) => a.rank - b.rank);
        const top = lines.find((l) => l.rank === 1) ?? lines[0];
        const validBest = move && move !== '0000' && move !== '(none)' ? move : top?.pv[0];

        resolve({
          ply,
          turn,
          ...(validBest ? { bestMove: validBest } : {}),
          ...(top ? { score: top.score } : {}),
          ...(top?.depth !== undefined ? { depth: top.depth } : {}),
          lines,
        });
      };

      const onExit = () => {
        if (settled) return;
        settled = true;
        cleanup();
        if (run.cancelled) {
          resolve({ ply, turn, lines: [] });
        } else {
          reject(new Error('Le moteur d\'analyse s\'est arrêté prématurément'));
        }
      };

      proc.on('info', onInfo);
      proc.once('bestmove', onBestmove);
      proc.once('exit', onExit);

      try {
        proc.go(startFen, movesPrefix, { depth: presetSpec.depth });
      } catch (err) {
        settled = true;
        cleanup();
        reject(err instanceof Error ? err : new Error('Impossible de lancer la recherche'));
        return;
      }

      run.stopTimer = setTimeout(() => {
        run.stopTimer = null;
        if (!settled) {
          try { proc.stopSearch(); } catch { /* moteur déjà arrêté */ }
        }
      }, presetSpec.maxTimePerPlyMs);

      hardTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(`Timeout analyse sur le demi-coup ${ply}`));
      }, presetSpec.maxTimePerPlyMs + 2000);
    });
  }

  async stop(reviewId?: string): Promise<void> {
    const run = this.activeRun;
    if (!run) return;
    if (reviewId && run.reviewId !== reviewId) return;
    run.cancelled = true;
    if (run.stopTimer) {
      clearTimeout(run.stopTimer);
      run.stopTimer = null;
    }
    if (run.proc) {
      try { run.proc.stopSearch(); } catch { /* déjà fermé */ }
      await run.proc.quit(500).catch(() => {});
    }
    await run.donePromise;
  }

  async dispose(): Promise<void> {
    await this.stop();
  }
}
