import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  MAX_STUDY_PLIES,
  computeOpeningStudyFingerprint,
  openingBranchKey,
  type EngineConfig,
  type HumanOpeningPositionNode,
  type OpeningBranchNote,
  type OpeningStudy,
  type OpeningStudyAiPlyFact,
  type OpeningStudyListItem,
  type OpeningStudyMoveNote,
  type OpeningStudySide,
  type PlyEval,
  type ServerMessage,
} from '@rcg/shared';
import { START_FEN, pvToSan } from '../domain/chessGame';
import {
  buildFallbackOpeningStudy,
  extractTopRepliesFromPlyEval,
  formatWdlText,
  formatWhiteEval,
  scoreToWhiteCp,
} from '../domain/openingStudy';
import { fenToOpeningKey, type OpeningEntry } from '../domain/openings';
import { api, WsClient } from '../services/apiClient';

const STUDY_TIME_PER_PLY_MS = 400;
const STUDY_MULTIPV = 3;

function pickStockfishEngine(engines: readonly EngineConfig[]): EngineConfig | null {
  return (
    engines.find((e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath)) ??
    engines[0] ??
    null
  );
}

function buildLineFens(lineUci: readonly string[]): string[] {
  const chess = new Chess(START_FEN);
  const fens: string[] = [START_FEN];
  for (const raw of lineUci) {
    const low = raw.trim().toLowerCase();
    const moved = chess.move({
      from: low.slice(0, 2),
      to: low.slice(2, 4),
      promotion: low[4] as 'q' | 'r' | 'b' | 'n' | undefined,
    });
    if (!moved) break;
    fens.push(chess.fen());
  }
  return fens;
}

export type OpeningStudyPhase = 'idle' | 'stockfish' | 'ai' | 'branch';

export interface OpeningStudyState {
  phase: OpeningStudyPhase;
  progressDone: number;
  progressTotal: number;
  study: OpeningStudy | null;
  savedList: OpeningStudyListItem[];
  activeBranch: OpeningBranchNote | null;
  error: string | null;
  infoBanner: string | null;
  humanPositions: Record<string, HumanOpeningPositionNode>;
}

export function useOpeningStudy(params: {
  active: boolean;
  opening: OpeningEntry | null;
  side: OpeningStudySide;
  engines: readonly EngineConfig[];
  aiAvailable: boolean;
  hasActiveDatabase: boolean;
}) {
  const { active, opening, side, engines, aiAvailable, hasActiveDatabase } = params;
  const [phase, setPhase] = useState<OpeningStudyPhase>('idle');
  const [progressDone, setProgressDone] = useState(0);
  const [progressTotal, setProgressTotal] = useState(0);
  const [study, setStudy] = useState<OpeningStudy | null>(null);
  const [savedList, setSavedList] = useState<OpeningStudyListItem[]>([]);
  const [activeBranch, setActiveBranch] = useState<OpeningBranchNote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const [humanPositions, setHumanPositions] = useState<Record<string, HumanOpeningPositionNode>>({});

  const wsRef = useRef<WsClient | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeReviewIdRef = useRef<string | null>(null);
  const loadedHumanEcoRef = useRef<string | null>(null);

  const stockfishEngine = useMemo(() => pickStockfishEngine(engines), [engines]);

  const fingerprint = useMemo(
    () => (opening ? computeOpeningStudyFingerprint(opening.uci.slice(0, MAX_STUDY_PLIES), side) : null),
    [opening, side],
  );

  // Connexion WS dédiée pour les sondes Stockfish d'étude d'ouverture
  useEffect(() => {
    if (!active) return;
    const ws = new WsClient();
    ws.connect();
    wsRef.current = ws;
    return () => {
      if (activeReviewIdRef.current) {
        ws.send({ type: 'review.stop', reviewId: activeReviewIdRef.current });
        activeReviewIdRef.current = null;
      }
      ws.close();
      wsRef.current = null;
    };
  }, [active]);

  const refreshSavedList = useCallback(async () => {
    try {
      const res = await api.listOpeningStudies();
      setSavedList(res.studies);
    } catch {
      /* silencieux au chargement */
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void refreshSavedList();
  }, [active, refreshSavedList]);

  // Charge automatiquement l'étude déjà sauvegardée pour la ligne/camp courants
  useEffect(() => {
    if (!active || !fingerprint) {
      setStudy(null);
      setActiveBranch(null);
      return;
    }
    let cancelled = false;
    setActiveBranch(null);
    setError(null);
    setInfoBanner(null);
    api
      .findOpeningStudyByFingerprint(fingerprint)
      .then((res) => {
        if (!cancelled) setStudy(res.study);
      })
      .catch(() => {
        if (!cancelled) setStudy(null);
      });
    return () => {
      cancelled = true;
    };
  }, [active, fingerprint]);

  // Charge paresseusement l'arbre de fréquences humaines .si5 pour l'ECO courant si une base est active
  useEffect(() => {
    if (!active || !hasActiveDatabase || !opening) {
      setHumanPositions({});
      loadedHumanEcoRef.current = null;
      return;
    }
    const ecoPrefix = opening.eco && opening.eco !== 'PERSO' ? opening.eco.slice(0, 3) : '';
    const cacheKey = ecoPrefix || '__ALL__';
    if (loadedHumanEcoRef.current === cacheKey) return;
    loadedHumanEcoRef.current = cacheKey;
    let cancelled = false;
    api
      .buildDatabaseOpeningTree({
        ...(ecoPrefix ? { eco: ecoPrefix } : {}),
        maxGames: 800,
        maxPlies: 16,
      })
      .then((tree) => {
        if (!cancelled) setHumanPositions(tree.positions ?? {});
      })
      .catch(() => {
        if (!cancelled) setHumanPositions({});
      });
    return () => {
      cancelled = true;
    };
  }, [active, hasActiveDatabase, opening?.eco]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (activeReviewIdRef.current && wsRef.current) {
      wsRef.current.send({ type: 'review.stop', reviewId: activeReviewIdRef.current });
      activeReviewIdRef.current = null;
    }
    setPhase('idle');
  }, []);

  const runStockfishLine = useCallback(
    (startFen: string, moves: string[], signal: AbortSignal): Promise<Array<PlyEval | null>> => {
      return new Promise((resolve, reject) => {
        const ws = wsRef.current;
        if (!ws || !stockfishEngine) {
          reject(new Error('Aucun moteur UCI (Stockfish) configuré pour analyser cette ligne.'));
          return;
        }
        const reviewId = `opstudy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        activeReviewIdRef.current = reviewId;
        const evals: Array<PlyEval | null> = new Array(moves.length + 1).fill(null);
        let settled = false;

        const finish = (fn: () => void) => {
          if (settled) return;
          settled = true;
          unsub();
          signal.removeEventListener('abort', onAbort);
          if (activeReviewIdRef.current === reviewId) activeReviewIdRef.current = null;
          fn();
        };

        const onAbort = () => {
          ws.send({ type: 'review.stop', reviewId });
          finish(() => reject(new DOMException('Analyse annulée', 'AbortError')));
        };

        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });

        const unsub = ws.subscribe((msg: ServerMessage) => {
          if (msg.type === 'review.ply' && msg.reviewId === reviewId) {
            evals[msg.plyEval.ply] = msg.plyEval;
            setProgressDone((prev) => Math.max(prev, msg.completed));
          } else if (msg.type === 'review.done' && msg.reviewId === reviewId) {
            if (msg.cancelled) {
              finish(() => reject(new DOMException('Analyse annulée', 'AbortError')));
            } else {
              finish(() => resolve(evals));
            }
          } else if (msg.type === 'review.error' && msg.reviewId === reviewId) {
            finish(() => reject(new Error(msg.message)));
          }
        });

        ws.send({
          type: 'review.start',
          reviewId,
          engineId: stockfishEngine.id,
          startFen,
          moves,
          preset: 'fast',
          timePerPlyMs: STUDY_TIME_PER_PLY_MS,
          multipv: STUDY_MULTIPV,
          slot: 'primary',
        });
      });
    },
    [stockfishEngine],
  );

  const analyzeCurrentLine = useCallback(
    async (regenerate = false) => {
      if (!opening) return;
      cancel();
      setError(null);
      setInfoBanner(null);
      setActiveBranch(null);

      const lineUci = opening.uci.slice(0, MAX_STUDY_PLIES);
      const lineSan = opening.san.slice(0, MAX_STUDY_PLIES);
      if (lineUci.length === 0) {
        setError('Aucun coup à analyser dans cette ligne.');
        return;
      }

      const fens = buildLineFens(lineUci);
      if (fens.length !== lineUci.length + 1) {
        setError('Impossible de reconstruire les positions de cette ligne.');
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setProgressDone(0);
      setProgressTotal(fens.length);
      setPhase('stockfish');

      try {
        const evals = await runStockfishLine(START_FEN, lineUci, controller.signal);

        const plyFacts: OpeningStudyAiPlyFact[] = lineUci.map((uci, idx) => {
          const fenAfter = fens[idx + 1]!;
          const turnAfter: 'w' | 'b' = fenAfter.split(' ')[1] === 'b' ? 'b' : 'w';
          const ev = evals[idx + 1];
          const topReplies = extractTopRepliesFromPlyEval(fenAfter, ev);
          const wdlText = formatWdlText(ev);
          return {
            ply: idx + 1,
            san: lineSan[idx] ?? uci,
            uci,
            fenAfter,
            evalText: formatWhiteEval(ev?.lines[0]?.score, turnAfter),
            ...(wdlText ? { wdlText } : {}),
            ...(topReplies.length > 0
              ? { topReplies: topReplies.map((r) => ({ san: r.san, evalText: r.evalText, pvSan: r.pvSan })) }
              : {}),
          };
        });

        let payload = buildFallbackOpeningStudy({
          title: opening.name,
          eco: opening.eco !== 'PERSO' ? opening.eco : undefined,
          side,
          lineUci,
          lineSan,
          fens,
          evals,
        });

        if (aiAvailable) {
          setPhase('ai');
          try {
            const aiRes = await api.generateAiOpeningStudy(
              {
                title: opening.name,
                ...(opening.eco !== 'PERSO' ? { eco: opening.eco } : {}),
                side,
                lineUci,
                lineSan,
                plies: plyFacts,
              },
              controller.signal,
            );
            const moves: OpeningStudyMoveNote[] = aiRes.moves.map((m, idx) => {
              const fenAfter = fens[idx + 1]!;
              const topReplies = extractTopRepliesFromPlyEval(fenAfter, evals[idx + 1]);
              return {
                ...m,
                fenAfter,
                ...(topReplies.length > 0 ? { topReplies } : {}),
              };
            });
            payload = {
              title: opening.name,
              ...(opening.eco !== 'PERSO' ? { eco: opening.eco } : {}),
              side,
              lineUci,
              lineSan,
              summary: aiRes.summary,
              moves,
              hasAiCommentary: true,
              model: aiRes.model,
              preserveBranches: regenerate,
            };
          } catch (aiErr) {
            if (aiErr instanceof DOMException && aiErr.name === 'AbortError') throw aiErr;
            setInfoBanner(
              `Faits Stockfish calculés, mais le Prof IA est indisponible (${aiErr instanceof Error ? aiErr.message : 'erreur'}).`,
            );
          }
        } else {
          setInfoBanner('Prof IA non activé : affichage des faits Stockfish et des variantes ECO / .si5.');
        }

        const saved = await api.saveOpeningStudy({ ...payload, preserveBranches: regenerate });
        setStudy(saved.study);
        void refreshSavedList();
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setError(err instanceof Error ? err.message : 'Échec de l’analyse de la ligne.');
        }
      } finally {
        abortRef.current = null;
        setPhase('idle');
      }
    },
    [opening, side, aiAvailable, cancel, runStockfishLine, refreshSavedList],
  );

  const analyzeBranch = useCallback(
    async (ply: number, branchUci: string) => {
      if (!opening) return;
      const uci = branchUci.trim().toLowerCase();
      const bKey = openingBranchKey(ply, uci);

      // Déjà commentée et sauvegardée dans l'étude ? Affichage instantané.
      const existing = study?.branches[bKey];
      if (existing) {
        setActiveBranch(existing);
        return;
      }

      cancel();
      setError(null);
      setInfoBanner(null);

      const lineUciBefore = opening.uci.slice(0, ply);
      const lineSanBefore = opening.san.slice(0, ply);
      const chess = new Chess(START_FEN);
      for (const mv of lineUciBefore) {
        chess.move({
          from: mv.slice(0, 2),
          to: mv.slice(2, 4),
          promotion: mv[4] as 'q' | 'r' | 'b' | 'n' | undefined,
        });
      }
      const fenBefore = chess.fen();
      const moved = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] as 'q' | 'r' | 'b' | 'n' | undefined,
      });
      if (!moved) {
        setError('Coup de déviation illégal dans cette position.');
        return;
      }
      const fenAfter = chess.fen();
      const branchSan = moved.san;

      const controller = new AbortController();
      abortRef.current = controller;
      setProgressDone(0);
      setProgressTotal(2);
      setPhase('branch');

      try {
        const evals = await runStockfishLine(fenBefore, [uci], controller.signal);
        const turnBefore: 'w' | 'b' = fenBefore.split(' ')[1] === 'b' ? 'b' : 'w';
        const turnAfter: 'w' | 'b' = fenAfter.split(' ')[1] === 'b' ? 'b' : 'w';

        const evalBeforeText = formatWhiteEval(evals[0]?.lines[0]?.score, turnBefore);
        const evalAfterText = formatWhiteEval(evals[1]?.lines[0]?.score, turnAfter);
        const cpBefore = scoreToWhiteCp(evals[0]?.lines[0]?.score, turnBefore);
        const cpAfter = scoreToWhiteCp(evals[1]?.lines[0]?.score, turnAfter);
        // Delta du point de vue du camp qui vient de jouer la déviation
        const cpDelta = turnBefore === 'w' ? cpAfter - cpBefore : cpBefore - cpAfter;

        const bestLineAfter = evals[1]?.lines[0];
        const pvSan = bestLineAfter ? pvToSan(fenAfter, bestLineAfter.pv, 8) : [];
        const bestReplySan = pvSan[0];
        const alternativesBefore = extractTopRepliesFromPlyEval(fenBefore, evals[0]).map((r) => ({
          san: r.san,
          evalText: r.evalText,
        }));

        let note: OpeningBranchNote = {
          ply,
          uci,
          san: branchSan,
          fenBefore,
          fenAfter,
          verdict: cpDelta <= -120 ? 'mistake' : cpDelta <= -55 ? 'dubious' : 'solid',
          evalText: evalAfterText,
          idea: `Déviation ${branchSan} évaluée à ${evalAfterText} par Stockfish (${cpDelta >= 0 ? '+' : ''}${cpDelta} cp).`,
          refutationOrPlan: bestReplySan
            ? `Meilleure réponse Stockfish : ${bestReplySan} (${pvSan.slice(0, 5).join(' ')}).`
            : 'Position évaluée par Stockfish.',
          ...(bestReplySan ? { bestReplySan } : {}),
          ...(pvSan.length > 0 ? { pvSan } : {}),
          createdAt: new Date().toISOString(),
        };

        if (aiAvailable) {
          try {
            const aiRes = await api.generateAiOpeningBranch(
              {
                title: opening.name,
                ...(opening.eco !== 'PERSO' ? { eco: opening.eco } : {}),
                side,
                lineSanBefore,
                ply,
                branchSan,
                branchUci: uci,
                ...(opening.san[ply] ? { expectedSan: opening.san[ply] } : {}),
                fenBefore,
                fenAfter,
                evalBeforeText,
                evalAfterText,
                cpDelta,
                ...(bestReplySan ? { bestReplySan } : {}),
                ...(pvSan.length > 0 ? { pvSan } : {}),
                ...(alternativesBefore.length > 0 ? { alternativesBefore } : {}),
              },
              controller.signal,
            );
            note = {
              ply,
              uci,
              san: branchSan,
              fenBefore,
              fenAfter,
              verdict: aiRes.verdict,
              evalText: aiRes.evalText,
              idea: aiRes.idea,
              refutationOrPlan: aiRes.refutationOrPlan,
              ...(aiRes.bestReplySan ? { bestReplySan: aiRes.bestReplySan } : {}),
              ...(aiRes.pvSan ? { pvSan: aiRes.pvSan } : {}),
              model: aiRes.model,
              createdAt: new Date().toISOString(),
            };
          } catch (aiErr) {
            if (aiErr instanceof DOMException && aiErr.name === 'AbortError') throw aiErr;
            setInfoBanner(
              `Variante évaluée par Stockfish, Prof IA indisponible (${aiErr instanceof Error ? aiErr.message : 'erreur'}).`,
            );
          }
        }

        setActiveBranch(note);

        if (study) {
          const updated = await api.saveOpeningStudyBranch(study.id, {
            ply: note.ply,
            uci: note.uci,
            san: note.san,
            fenBefore: note.fenBefore,
            fenAfter: note.fenAfter,
            verdict: note.verdict,
            evalText: note.evalText,
            idea: note.idea,
            refutationOrPlan: note.refutationOrPlan,
            ...(note.bestReplySan ? { bestReplySan: note.bestReplySan } : {}),
            ...(note.pvSan ? { pvSan: note.pvSan } : {}),
            ...(note.model ? { model: note.model } : {}),
          });
          setStudy(updated.study);
          void refreshSavedList();
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setError(err instanceof Error ? err.message : 'Échec de l’analyse de la déviation.');
        }
      } finally {
        abortRef.current = null;
        setPhase('idle');
      }
    },
    [opening, side, study, aiAvailable, cancel, runStockfishLine, refreshSavedList],
  );

  const loadSavedStudy = useCallback(async (id: string): Promise<OpeningStudy | null> => {
    try {
      const res = await api.getOpeningStudy(id);
      setStudy(res.study);
      setActiveBranch(null);
      return res.study;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger cette étude.');
      return null;
    }
  }, []);

  const deleteSavedStudy = useCallback(
    async (id: string) => {
      try {
        await api.deleteOpeningStudy(id);
        if (study?.id === id) {
          setStudy(null);
          setActiveBranch(null);
        }
        await refreshSavedList();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible de supprimer cette étude.');
      }
    },
    [study?.id, refreshSavedList],
  );

  const getHumanNodeForFen = useCallback(
    (fen: string): HumanOpeningPositionNode | null => {
      return humanPositions[fenToOpeningKey(fen)] ?? null;
    },
    [humanPositions],
  );

  return {
    phase,
    progressDone,
    progressTotal,
    study,
    savedList,
    activeBranch,
    setActiveBranch,
    error,
    infoBanner,
    hasStockfish: stockfishEngine !== null,
    analyzeCurrentLine,
    analyzeBranch,
    cancel,
    loadSavedStudy,
    deleteSavedStudy,
    getHumanNodeForFen,
  };
}
