import { describe, expect, it } from 'vitest';
import { decodeScidGameBuffer } from '../src/databases/scidGameDecoder';

const byte = (pieceNum: number, val: number) => ((pieceNum & 0x0f) << 4) | (val & 0x0f);
const ENCODE_NAG = 11;
const ENCODE_COMMENT = 12;
const ENCODE_START_MARKER = 13;
const ENCODE_END_MARKER = 14;
const ENCODE_END_GAME = 15;

describe('scidGameDecoder', () => {
  it('decodes standard opening moves, kingside castling, NAGs, comments, and RAV', () => {
    // 1. e4 (White e-pawn = slot 12, push 2 = val 15)
    // 1... e5 (Black e-pawn = slot 12, push 2 = val 15)
    // 2. Nf3 (White g1 knight = slot 6, +15 = val 7)
    // 2... Nc6 (Black b8 knight = slot 2, -15 = val 2)
    // 3. Bb5 (White f1 bishop = slot 5, b5 file=1, up-left => val=8+1=9)
    //    (3. Bc4 => file=2, up-left => val=8+2=10)
    // 3... Nf6 (Black g8 knight = slot 6, -17 = val 1)
    // 4. O-O (White king = slot 0, kingside = val 10)
    const stream: number[] = [
      0x00, // end of extra tags
      0x00, // standard start flags
      byte(12, 15), // e2e4
      ENCODE_NAG, 1, // !
      ENCODE_COMMENT, // comment 1
      byte(12, 15), // e7e5
      byte(6, 7), // g1f3
      byte(2, 2), // b8c6
      byte(5, 9), // f1b5
      ENCODE_START_MARKER,
      byte(5, 10), // f1c4 (RAV)
      ENCODE_COMMENT, // comment 2
      ENCODE_END_MARKER,
      byte(6, 1), // g8f6
      byte(0, 10), // e1g1 (O-O)
      ENCODE_END_GAME,
    ];
    const buf = Buffer.concat([
      Buffer.from(stream),
      Buffer.from('Meilleur par test\0Italienne\0', 'utf8'),
    ]);

    const decoded = decodeScidGameBuffer(buf);
    expect(decoded.moves.map((m) => m.uci)).toEqual([
      'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6', 'e1g1',
    ]);
    expect(decoded.moves[0]?.nags).toEqual([1]);
    expect(decoded.moves[0]?.comment).toBe('Meilleur par test');
    expect(decoded.moves[4]?.variations).toHaveLength(1);
    expect(decoded.moves[4]?.variations?.[0]?.[0]).toMatchObject({
      uci: 'f1c4',
      comment: 'Italienne',
    });
  });

  it('decodes captures with dynamic piece swap-with-last and 2-byte diagonal queen moves', () => {
    // 1. e4 (slot 12, val 15) d5 (Black d-pawn slot 11, val 15)
    // 2. exd5 (White e-pawn slot 12 captures left -> +7 = val 0)
    //    -> Black d-pawn (slot 11) is captured! Black's last piece (slot 15 = h7 pawn) swaps into slot 11.
    // 2... Qxd5 (Black queen slot 4 on d8 -> vertical to rank 5 (idx 4) => val = 8 + 4 = 12)
    //    -> White e-pawn (slot 12) is captured! White's last piece (slot 15 = h2 pawn) swaps into slot 12.
    // 3. h4 (White h2 pawn is now at slot 12! push 2 = val 15)
    // 3... Qa5 (Black queen slot 4 on d5 (file 3) -> diagonal to a5? Wait: a5 is horizontal; a2 (sq=8) is diagonal -> val=3, nextByte=8+64=72)
    const buf = Buffer.from([
      0x00, 0x00,
      byte(12, 15), // e2e4
      byte(11, 15), // d7d5
      byte(12, 0),  // e4d5
      byte(4, 12),  // d8d5
      byte(12, 15), // h2h4 (via swapped slot 12!)
      byte(4, 3), 8 + 64, // d5a2 (2-byte diagonal queen move)
      ENCODE_END_GAME,
    ]);

    const decoded = decodeScidGameBuffer(buf);
    expect(decoded.moves.map((m) => m.uci)).toEqual([
      'e2e4', 'd7d5', 'e4d5', 'd8d5', 'h2h4', 'd5a2',
    ]);
  });

  it('decodes custom start FEN, promotion, and extra tags', () => {
    const fen = '8/4P3/8/8/8/8/4k3/4K3 w - - 0 1';
    const tagName = Buffer.from('Annotator', 'utf8');
    const tagVal = Buffer.from('Capablanca', 'utf8');
    const buf = Buffer.concat([
      Buffer.from([tagName.length]), tagName,
      Buffer.from([tagVal.length]), tagVal,
      Buffer.from([0x00]), // end tags
      Buffer.from([0x01]), // hasStartFen = true
      Buffer.from(`${fen}\0`, 'utf8'),
      // White king on e1 = slot 0, White pawn on e7 = slot 1
      // 1. e8=Q (slot 1, forward + promo Q = val 4)
      // 1... Kd2 (Black king on e2 = slot 0, -1 = val 4)
      // 2. Qe2# (White promoted queen still at slot 1, vertical to rank 2 (idx 1) => val = 8+1 = 9)
      Buffer.from([byte(1, 4), byte(0, 4), byte(1, 9), ENCODE_END_GAME]),
    ]);

    const decoded = decodeScidGameBuffer(buf);
    expect(decoded.extraTags.Annotator).toBe('Capablanca');
    expect(decoded.startFen).toBe(fen);
    expect(decoded.moves.map((m) => m.uci)).toEqual(['e7e8q', 'e2d2', 'e8e2']);
  });
});
