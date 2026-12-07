import { describe, expect, it } from 'vitest';
import { evaluateCandidateMove, scoreForSide } from '../src/domain/moveCheck';

const FEN_A = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FEN_B = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

describe('moveCheck', () => {
  it('convertit un score UCI selon le camp au trait', () => {
    expect(scoreForSide({ kind: 'cp', value: 120 }, 'w', 'w')).toEqual({ kind: 'cp', value: 120 });
    expect(scoreForSide({ kind: 'cp', value: 120 }, 'b', 'w')).toEqual({ kind: 'cp', value: -120 });
    expect(scoreForSide({ kind: 'mate', value: -2 }, 'b', 'w')).toEqual({ kind: 'mate', value: 2 });
  });

  it('accepte sans alerte le meilleur coup ou une petite différence (< 80 cp)', () => {
    const best = evaluateCandidateMove({
      uci: 'e2e4',
      san: 'e4',
      mover: 'w',
      before: { fen: FEN_A, turn: 'w', score: { kind: 'cp', value: 30 }, bestMove: 'e2e4' },
      after: { fen: FEN_B, turn: 'b', score: { kind: 'cp', value: 120 } },
    });
    expect(best).toBeNull();

    const good = evaluateCandidateMove({
      uci: 'd2d4',
      san: 'd4',
      mover: 'w',
      before: { fen: FEN_A, turn: 'w', score: { kind: 'cp', value: 40 }, bestMove: 'e2e4' },
      after: { fen: FEN_B, turn: 'b', score: { kind: 'cp', value: 20 } }, // -20 pour les Blancs -> perte 60 cp
    });
    expect(good).toBeNull();
  });

  it('accepte sans alerte les imprécisions et erreurs modérées (< 350 cp)', () => {
    // Perte 100 cp (imprécision) -> pas d'alerte
    const inacc = evaluateCandidateMove({
      uci: 'h2h3',
      san: 'h3',
      mover: 'w',
      before: { fen: FEN_A, turn: 'w', score: { kind: 'cp', value: 40 }, bestMove: 'e2e4' },
      after: { fen: FEN_B, turn: 'b', score: { kind: 'cp', value: 60 } },
      bestMoveSan: 'e4',
    });
    expect(inacc).toBeNull();

    // Perte 260 cp (erreur notable mais pas épouvantable) -> pas d'alerte
    const mistake = evaluateCandidateMove({
      uci: 'g2g4',
      san: 'g4',
      mover: 'w',
      before: { fen: FEN_A, turn: 'w', score: { kind: 'cp', value: 30 }, bestMove: 'e2e4' },
      after: { fen: FEN_B, turn: 'b', score: { kind: 'cp', value: 230 } },
    });
    expect(mistake).toBeNull();

    // Perte 350 cp (grosse gaffe : pièce donnée) -> alerte blunder
    const blunder = evaluateCandidateMove({
      uci: 'f2f3',
      san: 'f3',
      mover: 'w',
      before: { fen: FEN_A, turn: 'w', score: { kind: 'cp', value: 30 }, bestMove: 'e2e4' },
      after: { fen: FEN_B, turn: 'b', score: { kind: 'cp', value: 320 } },
      bestMoveSan: 'e4',
    });
    expect(blunder?.severity).toBe('blunder');
    expect(blunder?.cpLoss).toBe(350);
    expect(blunder?.bestMoveSan).toBe('e4');
  });

  it('détecte un mat adverse permis ou un mat forcé manqué', () => {
    const allowedMate = evaluateCandidateMove({
      uci: 'g2g4',
      san: 'g4',
      mover: 'w',
      before: { fen: FEN_A, turn: 'w', score: { kind: 'cp', value: 0 }, bestMove: 'e2e4' },
      after: { fen: FEN_B, turn: 'b', score: { kind: 'mate', value: 2 } }, // Noirs matent en 2
    });
    expect(allowedMate?.severity).toBe('blunder');
    expect(allowedMate?.reason).toContain('mat forcé en 2');

    const missedMate = evaluateCandidateMove({
      uci: 'a2a3',
      san: 'a3',
      mover: 'w',
      before: { fen: FEN_A, turn: 'w', score: { kind: 'mate', value: 3 }, bestMove: 'd1h5' },
      after: { fen: FEN_B, turn: 'b', score: { kind: 'cp', value: -100 } }, // +100 pour Blancs seulement
    });
    expect(missedMate?.severity).toBe('blunder');
    expect(missedMate?.reason).toContain('laisse échapper');
  });

  it('évite le bruit si la position reste archi-gagnante (+8 -> +6)', () => {
    const stillWinning = evaluateCandidateMove({
      uci: 'a2a3',
      san: 'a3',
      mover: 'w',
      before: { fen: FEN_A, turn: 'w', score: { kind: 'cp', value: 800 }, bestMove: 'e2e4' },
      after: { fen: FEN_B, turn: 'b', score: { kind: 'cp', value: -600 } }, // +600 pour Blancs
    });
    expect(stillWinning).toBeNull();
  });
});
