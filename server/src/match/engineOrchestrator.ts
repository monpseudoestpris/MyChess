import type { ClientMessage, EngineConfig, EngineRole, ServerMessage } from '@rcg/shared';
import { parsePersonality } from '@rcg/shared';
import { getOfficialByFileName } from '../personalities/officialRegistry';
import { LC0_WEIGHT_FILENAME_RE, findMaiaWeightFile, getMaiaSearchDirs } from '../personalities/maiaPersonalities';
import {
  isDedicatedBookPath,
  pickRepertoireMove,
  selectMatchRepertoirePlan,
  type MatchRepertoirePlan,
} from '../personalities/openingRepertoire';
import { UciEngineProcess } from '../uci/uciProcess';
import { isBookOptionName, resolveEngineBookOptionValue } from './bookPathResolver';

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

const TRANSFORMER_WEIGHT_RE = /(?:^|[\\/])(t1|t2|t3|bt\d+)[-_]|distill|transformer/i;

function isTransformerWeightFile(weightsPath: string | undefined): boolean {
  return Boolean(weightsPath && TRANSFORMER_WEIGHT_RE.test(weightsPath));
}

/** Gère un moteur par rôle (white/black/analyzer) pour une connexion WebSocket. */
export class EngineOrchestrator {
  private sessions = new Map<EngineRole, UciEngineProcess>();
  private repertoires = new Map<EngineRole, { plan: MatchRepertoirePlan; elo: number }>();
  private lc0NodeLimits = new Map<EngineRole, number>();
  private searchLimits = new Map<EngineRole, { depth?: number; nodes?: number }>();

  constructor(
    private readonly getEngine: (id: string) => EngineConfig | undefined,
    private readonly send: Send,
    private readonly loadPersonality: PersonalityLoader = () => [],
    private readonly dataDir?: string,
  ) {}

  async handle(msg: ClientMessage): Promise<void> {
    switch (msg.type) {
      case 'engine.start': return this.start(msg.role, msg.engineId, msg.options, msg.personality, msg.personalityText, msg.targetElo, msg.overrideOfficialElo, msg.bookPath);
      case 'engine.stop': return this.stop(msg.role);
      case 'engine.go': {
        const proc = this.require(msg.role);
        if (msg.role === 'white' || msg.role === 'black') {
          const rep = this.repertoires.get(msg.role);
          if (rep) {
            const pick = pickRepertoireMove({
              role: msg.role,
              fen: msg.fen,
              moves: msg.moves,
              favoriteOpenings: rep.plan.openings,
              elo: rep.elo,
              maxPliesOverride: rep.plan.maxPlies,
            });
            if (pick) {
              const tag = rep.plan.source === 'temperament'
                ? `répertoire style ${rep.plan.temperamentTag ?? 'libre'}`
                : 'répertoire perso';
              this.send({ type: 'engine.log', role: msg.role, direction: 'out', line: `# ${tag} (${pick.openingLabel}) -> ${pick.uci}` });
              this.send({ type: 'engine.bestmove', role: msg.role, move: pick.uci });
              return;
            }
          }
        }
        const lc0Nodes = this.lc0NodeLimits.get(msg.role);
        if (lc0Nodes !== undefined) {
          proc.go(msg.fen, msg.moves, { nodes: lc0Nodes });
          return;
        }
        const searchLimit = this.searchLimits.get(msg.role);
        if (searchLimit) {
          proc.go(msg.fen, msg.moves, {
            ...(searchLimit.depth !== undefined ? { depth: searchLimit.depth } : {}),
            ...(searchLimit.nodes !== undefined ? { nodes: searchLimit.nodes } : {}),
          });
          return;
        }
        proc.go(msg.fen, msg.moves, msg.go);
        return;
      }
      case 'engine.halt': this.require(msg.role).stopSearch(); return;
      case 'analysis.start': {
        const eng = this.require('analyzer');
        const mpv = Math.min(8, Math.max(1, Math.floor(msg.multipv)));
        eng.stopSearch();
        if (eng.options.some((o) => o.name.toLowerCase() === 'multipv')) eng.setOption('MultiPV', String(mpv));
        await eng.isReady();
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
    overrideOfficialElo?: boolean,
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
    proc.on('exit', () => {
      if (this.sessions.get(role) !== proc) return;
      this.sessions.delete(role);
      this.repertoires.delete(role);
      this.lc0NodeLimits.delete(role);
      this.searchLimits.delete(role);
      this.send({ type: 'engine.exit', role });
    });
    await proc.start();
    // Seules les options réellement déclarées par le moteur sont appliquées
    const known = new Map(proc.options.map((o) => [o.name.toLowerCase(), o.name]));
    const isRodent = cfg.dialect === 'rodent4' || cfg.dialect === 'rodent5';
    const isLc0 = cfg.dialect === 'lc0';
    const officialMeta = (isRodent || isLc0) && personality ? getOfficialByFileName(cfg.dialect, personality) : undefined;
    const applyKnownOptions = (opts: Record<string, string>, strict: boolean) => {
      for (const [name, value] of Object.entries(opts)) {
        const lower = name.toLowerCase();
        const real = known.get(lower);
        if (!real) {
          if (isRodent && (lower === 'uci_elo' || lower === 'uci_limitstrength')) {
            if (lower === 'uci_elo') proc.setOption('UCI_Elo', clampSpin(value, 800, 3000));
            else proc.setOption('UCI_LimitStrength', value === 'false' ? 'false' : 'true');
            continue;
          }
          if (isLc0 && (lower === 'uci_elo' || lower === 'uci_limitstrength' || lower === 'skill level')) {
            this.send({ type: 'engine.log', role, direction: 'out', line: `# option non utilisée par Lc0/Maia : ${name}` });
            continue;
          }
          if (strict) throw new Error(`Option inconnue pour ce moteur : ${name}`);
          this.send({ type: 'engine.log', role, direction: 'out', line: `# option ignorée : ${name}` });
          continue;
        }
        const spec = proc.options.find((o) => o.name === real);
        proc.setOption(real, spec?.type === 'spin' ? clampSpin(value, spec.min, spec.max) : value);
      }
    };
    let activeWeightsFile = cfg.options?.WeightsFile;
    let activeBackend = cfg.options?.Backend?.toLowerCase();
    if (cfg.options) {
      try { applyKnownOptions(cfg.options, false); } catch (e) { await proc.quit(); throw e; }
    }
    let hasDedicatedBook = Boolean(bookPath && !/[\r\n\0]/.test(bookPath));
    if (personality || personalityText) {
      // Un fichier de personnalité est une suite de `setoption`. Rodent masque la plupart de ses paramètres en UCI
      // tout en les acceptant : pour les dialectes Rodent on envoie donc tout, sans filtrer sur la liste `uci`.
      const trustFile = cfg.dialect === 'rodent4' || cfg.dialect === 'rodent5';
      const pairs: Array<[string, string]> = personalityText
        ? parsePersonality(personalityText).lines.flatMap((l): Array<[string, string]> => (l.kind === 'option' ? [[l.name, l.value]] : []))
        : this.loadPersonality(cfg, personality as string);
      for (const [name, rawValue] of pairs) {
        const isBookOpt = isBookOptionName(name);
        let value = isBookOpt
          ? resolveEngineBookOptionValue(cfg.binaryPath, cfg.dialect, rawValue)
          : rawValue;
        if (isLc0 && name.toLowerCase() === 'weightsfile' && LC0_WEIGHT_FILENAME_RE.test(rawValue) && !rawValue.includes('..')) {
          const resolvedWeight = findMaiaWeightFile(rawValue, getMaiaSearchDirs(cfg, this.dataDir ?? ''));
          if (!resolvedWeight) {
            await proc.quit();
            throw new Error(`Modèle Lc0 introuvable : ${rawValue} (chargez son dossier depuis Moteurs → Diagnostic Lc0)`);
          }
          value = resolvedWeight;
          this.send({ type: 'engine.log', role, direction: 'out', line: `# poids Lc0 résolu : ${rawValue} -> ${value}` });
        }
        if (isLc0 && name.toLowerCase() === 'weightsfile') activeWeightsFile = value;
        if (isLc0 && name.toLowerCase() === 'backend') activeBackend = value.toLowerCase();
        if (isBookOpt && isDedicatedBookPath(value)) hasDedicatedBook = true;
        if (value !== rawValue && !isLc0) {
          this.send({ type: 'engine.log', role, direction: 'out', line: `# livre corrigé (${name}) : ${rawValue} -> ${value}` });
        }
        const real = known.get(name.toLowerCase());
        if (real && real.toLowerCase() !== 'personalityfile') proc.setOption(real, value);
        else if (trustFile && name.toLowerCase() !== 'personalityfile') proc.setOption(name, value);
        else this.send({ type: 'engine.log', role, direction: 'out', line: `# option ignorée : ${name}` });
      }
    }
    if (isLc0 && activeBackend === 'opencl' && isTransformerWeightFile(activeWeightsFile)) {
      const backendSpec = proc.options.find((o) => o.name.toLowerCase() === 'backend');
      const fallback = backendSpec?.vars?.find((v) => v.toLowerCase() === 'blas')
        ?? backendSpec?.vars?.find((v) => v.toLowerCase() === 'eigen')
        ?? 'blas';
      proc.setOption(backendSpec?.name ?? 'Backend', fallback);
      this.send({
        type: 'engine.log',
        role,
        direction: 'out',
        line: `# réseau Transformer non supporté par OpenCL -> bascule automatique sur Backend=${fallback}`,
      });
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
    const useTrainingElo = Boolean(overrideOfficialElo && targetElo !== undefined);
    const effectiveElo = useTrainingElo ? targetElo : (officialMeta ? officialMeta.elo : targetElo);
    if (officialMeta?.unboundedStrength && !useTrainingElo) {
      const limitOpt = known.get('uci_limitstrength') ?? (isRodent ? 'UCI_LimitStrength' : undefined);
      if (limitOpt) proc.setOption(limitOpt, 'false');
    } else if (effectiveElo !== undefined && !isLc0) {
      const limitOpt = known.get('uci_limitstrength') ?? (isRodent ? 'UCI_LimitStrength' : undefined);
      const eloOptName = known.get('uci_elo') ?? (isRodent ? 'UCI_Elo' : undefined);
      if (limitOpt) proc.setOption(limitOpt, 'true');
      if (eloOptName) {
        const meta = proc.options.find((o) => o.name === eloOptName);
        const clamped = Math.max(meta?.min ?? 400, Math.min(meta?.max ?? 3000, Math.round(effectiveElo)));
        proc.setOption(eloOptName, String(clamped));
      } else {
        this.send({ type: 'engine.log', role, direction: 'out', line: `# UCI_Elo non supporté par ce moteur (cible ${effectiveElo})` });
      }
    }
    await proc.isReady(isLc0 ? 30_000 : 10_000);
    proc.newGame();
    this.sessions.set(role, proc);
    if (isLc0 && officialMeta?.lc0Nodes && officialMeta.lc0Nodes > 0) {
      this.lc0NodeLimits.set(role, officialMeta.lc0Nodes);
      this.send({
        type: 'engine.log',
        role,
        direction: 'out',
        line: `# mode Lc0 calibré : recherche fixée à ${officialMeta.lc0Nodes} nœud(s) (go nodes ${officialMeta.lc0Nodes})`,
      });
    } else if (!isLc0 && officialMeta?.searchLimit && (officialMeta.searchLimit.depth || officialMeta.searchLimit.nodes)) {
      const lim: { depth?: number; nodes?: number } = {
        ...(officialMeta.searchLimit.depth && officialMeta.searchLimit.depth > 0 ? { depth: officialMeta.searchLimit.depth } : {}),
        ...(officialMeta.searchLimit.nodes && officialMeta.searchLimit.nodes > 0 ? { nodes: officialMeta.searchLimit.nodes } : {}),
      };
      this.searchLimits.set(role, lim);
      const parts = [
        ...(lim.depth !== undefined ? [`depth ${lim.depth}`] : []),
        ...(lim.nodes !== undefined ? [`nodes ${lim.nodes}`] : []),
      ];
      this.send({
        type: 'engine.log',
        role,
        direction: 'out',
        line: `# mode débutant calibré (${officialMeta.elo} Elo) : go ${parts.join(' ')}`,
      });
    }
    if ((role === 'white' || role === 'black') && officialMeta && !hasDedicatedBook && !isLc0) {
      const repElo = effectiveElo ?? officialMeta.elo;
      const plan = selectMatchRepertoirePlan({
        role,
        favoriteOpenings: officialMeta.favoriteOpenings,
        temperamentTag: officialMeta.temperamentTag,
        elo: repElo,
        ...(officialMeta.strictFavoriteOpenings ? { strictFavorite: true } : {}),
        ...(officialMeta.repertoireMaxPlies !== undefined ? { maxPliesOverride: officialMeta.repertoireMaxPlies } : {}),
      });
      if (plan) this.repertoires.set(role, { plan, elo: repElo });
    }
    this.send({ type: 'engine.ready', role, name: proc.identity.name ?? cfg.name });
  }

  async stop(role: EngineRole): Promise<void> {
    const s = this.sessions.get(role);
    this.sessions.delete(role);
    this.repertoires.delete(role);
    this.lc0NodeLimits.delete(role);
    this.searchLimits.delete(role);
    if (s) await s.quit();
  }

  async dispose(): Promise<void> {
    const roles = Array.from(this.sessions, ([role]) => role);
    await Promise.all(roles.map((r) => this.stop(r)));
  }
}
