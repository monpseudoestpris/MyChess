import type { ClientMessage, EngineConfig, EngineRole, ServerMessage } from '@rcg/shared';
import { parsePersonality } from '@rcg/shared';
import { UciEngineProcess } from '../uci/uciProcess';

type Send = (m: ServerMessage) => void;
/** Retourne les couples option/valeur d'un fichier de personnalité pour un moteur donné. */
export type PersonalityLoader = (cfg: EngineConfig, fileName: string) => Array<[string, string]>;

const MAX_INLINE_PERSONALITY = 32 * 1024;

/** Ramène une valeur numérique dans [min, max] ; une valeur non numérique est refusée. */
function clampSpin(value: string, min?: number, max?: number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Valeur numérique invalide : ${value}`);
  return String(Math.min(max ?? n, Math.max(min ?? n, Math.round(n))));
}

/** Gère un moteur par rôle (white/black/analyzer) pour une connexion WebSocket. */
export class EngineOrchestrator {
  private sessions = new Map<EngineRole, UciEngineProcess>();

  constructor(
    private readonly getEngine: (id: string) => EngineConfig | undefined,
    private readonly send: Send,
    private readonly loadPersonality: PersonalityLoader = () => [],
  ) {}

  async handle(msg: ClientMessage): Promise<void> {
    switch (msg.type) {
      case 'engine.start': return this.start(msg.role, msg.engineId, msg.options, msg.personality, msg.personalityText, msg.targetElo, msg.bookPath);
      case 'engine.stop': return this.stop(msg.role);
      case 'engine.go': {
        this.require(msg.role).go(msg.fen, msg.moves, msg.go);
        return;
      }
      case 'engine.halt': this.require(msg.role).stopSearch(); return;
      case 'analysis.start': {
        const eng = this.require('analyzer');
        const mpv = Math.min(8, Math.max(1, Math.floor(msg.multipv)));
        if (eng.options.some((o) => o.name.toLowerCase() === 'multipv')) eng.setOption('MultiPV', String(mpv));
        eng.stopSearch();
        eng.go(msg.fen, msg.moves, { infinite: true });
        return;
      }
      case 'analysis.stop': this.sessions.get('analyzer')?.stopSearch(); return;
    }
  }

  private require(role: EngineRole): UciEngineProcess {
    const s = this.sessions.get(role);
    if (!s) throw new Error(`Aucun moteur démarré pour ${role}`);
    return s;
  }

  private async start(
    role: EngineRole,
    engineId: string,
    options: Record<string, string>,
    personality?: string,
    personalityText?: string,
    targetElo?: number,
    bookPath?: string,
  ): Promise<void> {
    if (personalityText !== undefined && personalityText.length > MAX_INLINE_PERSONALITY) throw new Error('Personnalité trop volumineuse');
    await this.stop(role);
    const cfg = this.getEngine(engineId);
    if (!cfg) throw new Error('Moteur inconnu');
    const args = [...cfg.args, ...(cfg.dialect === 'rodent5' && cfg.allOptions ? ['alloptions'] : [])];
    const proc = new UciEngineProcess({ binaryPath: cfg.binaryPath, args });
    proc.on('info', (info) => this.send({ type: 'engine.info', role, info }));
    proc.on('bestmove', (move, ponder) => this.send({ type: 'engine.bestmove', role, move, ...(ponder ? { ponder } : {}) }));
    proc.on('log', (direction, line) => this.send({ type: 'engine.log', role, direction, line }));
    proc.on('error', (e) => this.send({ type: 'engine.error', role, message: e.message }));
    proc.on('exit', () => { this.sessions.delete(role); this.send({ type: 'engine.exit', role }); });
    await proc.start();
    // Seules les options réellement déclarées par le moteur sont appliquées
    const known = new Map(proc.options.map((o) => [o.name.toLowerCase(), o.name]));
    const applyKnownOptions = (opts: Record<string, string>, strict: boolean) => {
      for (const [name, value] of Object.entries(opts)) {
        const real = known.get(name.toLowerCase());
        if (!real) {
          if (strict) throw new Error(`Option inconnue pour ce moteur : ${name}`);
          this.send({ type: 'engine.log', role, direction: 'out', line: `# option ignorée : ${name}` });
          continue;
        }
        const spec = proc.options.find((o) => o.name === real);
        proc.setOption(real, spec?.type === 'spin' ? clampSpin(value, spec.min, spec.max) : value);
      }
    };
    if (cfg.options) {
      try { applyKnownOptions(cfg.options, false); } catch (e) { await proc.quit(); throw e; }
    }
    if (personality || personalityText) {
      // Un fichier de personnalité est une suite de `setoption`. Rodent masque la plupart de ses paramètres en UCI
      // tout en les acceptant : pour les dialectes Rodent on envoie donc tout, sans filtrer sur la liste `uci`.
      const trustFile = cfg.dialect === 'rodent4' || cfg.dialect === 'rodent5';
      const pairs: Array<[string, string]> = personalityText
        ? parsePersonality(personalityText).lines.flatMap((l): Array<[string, string]> => (l.kind === 'option' ? [[l.name, l.value]] : []))
        : this.loadPersonality(cfg, personality as string);
      for (const [name, value] of pairs) {
        const real = known.get(name.toLowerCase());
        if (real && real.toLowerCase() !== 'personalityfile') proc.setOption(real, value);
        else if (trustFile && name.toLowerCase() !== 'personalityfile') proc.setOption(name, value);
        else this.send({ type: 'engine.log', role, direction: 'out', line: `# option ignorée : ${name}` });
      }
    }
    if (bookPath && !/[\r\n\0]/.test(bookPath)) {
      if (cfg.dialect === 'rodent5') {
        proc.setOption('GuideBook', bookPath);
        proc.setOption('MainBook', bookPath);
      } else if (cfg.dialect === 'rodent4') {
        proc.setOption('GuideBookFile', bookPath);
        proc.setOption('MainBookFile', bookPath);
      } else {
        const bookOpt = known.get('bookfile') ?? known.get('mainbookfile') ?? known.get('mainbook');
        if (bookOpt) proc.setOption(bookOpt, bookPath);
      }
    }
    try { applyKnownOptions(options, true); } catch (e) { await proc.quit(); throw e; }
    if (targetElo !== undefined) {
      const limitOpt = known.get('uci_limitstrength');
      const eloOptName = known.get('uci_elo');
      if (limitOpt) proc.setOption(limitOpt, 'true');
      if (eloOptName) {
        const meta = proc.options.find((o) => o.name === eloOptName);
        const clamped = Math.max(meta?.min ?? 400, Math.min(meta?.max ?? 3000, Math.round(targetElo)));
        proc.setOption(eloOptName, String(clamped));
      } else {
        this.send({ type: 'engine.log', role, direction: 'out', line: `# UCI_Elo non supporté par ce moteur (cible ${targetElo})` });
      }
    }
    await proc.isReady();
    proc.newGame();
    this.sessions.set(role, proc);
    this.send({ type: 'engine.ready', role, name: proc.identity.name ?? cfg.name });
  }

  async stop(role: EngineRole): Promise<void> {
    const s = this.sessions.get(role);
    this.sessions.delete(role);
    if (s) await s.quit();
  }

  async dispose(): Promise<void> {
    const roles = Array.from(this.sessions, ([role]) => role);
    await Promise.all(roles.map((r) => this.stop(r)));
  }
}
