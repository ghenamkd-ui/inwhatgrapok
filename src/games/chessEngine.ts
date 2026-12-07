import type {
  ChessClientState,
  ChessMoveRecord,
  ChessPiece,
  ChessPieceColor,
  ChessPieceType,
  GameDifficulty,
} from '../types';

export interface ChessLegalMove {
  from: number;
  to: number;
  promotion?: 'q' | 'r' | 'b' | 'n';
  isCastling?: 'king' | 'queen';
  isEnPassant?: boolean;
}

const PIECE_VALUES: Record<ChessPieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at row 0 -> rank 1 at row 7)
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

export function squareName(idx: number): string {
  const file = 'abcdefgh'[idx % 8];
  const rank = 8 - Math.floor(idx / 8);
  return `${file}${rank}`;
}

export function createInitialChessState(timeControlSec = 0): ChessClientState {
  const board: Array<ChessPiece | null> = new Array(64).fill(null);
  const backRank: ChessPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    board[c] = { color: 'b', type: backRank[c] };
    board[8 + c] = { color: 'b', type: 'p' };
    board[48 + c] = { color: 'w', type: 'p' };
    board[56 + c] = { color: 'w', type: backRank[c] };
  }

  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    halfmoveClock: 0,
    fullmoveNumber: 1,
    inCheck: false,
    status: 'playing',
    winner: null,
    lastMove: null,
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
    whiteTimeSec: timeControlSec,
    blackTimeSec: timeControlSec,
    timeControlSec,
  };
}

function opposite(color: ChessPieceColor): ChessPieceColor {
  return color === 'w' ? 'b' : 'w';
}

export function isSquareAttacked(
  board: Array<ChessPiece | null>,
  sq: number,
  byColor: ChessPieceColor
): boolean {
  const r = Math.floor(sq / 8);
  const c = sq % 8;

  // Pawn attacks
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir;
    const pc = c + dc;
    if (pr >= 0 && pr < 8 && pc >= 0 && pc < 8) {
      const p = board[pr * 8 + pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr * 8 + nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = r + dr;
      const kc = c + dc;
      if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8) {
        const p = board[kr * 8 + kc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Orthogonal rays (Rook / Queen)
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr * 8 + nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal rays (Bishop / Queen)
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[nr * 8 + nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

function findKingSquare(board: Array<ChessPiece | null>, color: ChessPieceColor): number {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.color === color && p.type === 'k') return i;
  }
  return -1;
}

function generatePseudoMoves(state: ChessClientState, color: ChessPieceColor): ChessLegalMove[] {
  const moves: ChessLegalMove[] = [];
  const { board, castling, enPassant } = state;
  const enemy = opposite(color);

  for (let idx = 0; idx < 64; idx++) {
    const piece = board[idx];
    if (!piece || piece.color !== color) continue;
    const r = Math.floor(idx / 8);
    const c = idx % 8;

    if (piece.type === 'p') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;

      const oneR = r + dir;
      if (oneR >= 0 && oneR < 8) {
        const oneSq = oneR * 8 + c;
        if (!board[oneSq]) {
          if (oneR === promoRow) {
            for (const promo of ['q', 'r', 'b', 'n'] as const) {
              moves.push({ from: idx, to: oneSq, promotion: promo });
            }
          } else {
            moves.push({ from: idx, to: oneSq });
            if (r === startRow) {
              const twoSq = (r + dir * 2) * 8 + c;
              if (!board[twoSq]) {
                moves.push({ from: idx, to: twoSq });
              }
            }
          }
        }
      }

      for (const dc of [-1, 1]) {
        const capR = r + dir;
        const capC = c + dc;
        if (capR >= 0 && capR < 8 && capC >= 0 && capC < 8) {
          const capSq = capR * 8 + capC;
          const target = board[capSq];
          if (target && target.color === enemy) {
            if (capR === promoRow) {
              for (const promo of ['q', 'r', 'b', 'n'] as const) {
                moves.push({ from: idx, to: capSq, promotion: promo });
              }
            } else {
              moves.push({ from: idx, to: capSq });
            }
          } else if (enPassant === capSq) {
            moves.push({ from: idx, to: capSq, isEnPassant: true });
          }
        }
      }
    } else if (piece.type === 'n') {
      const offsets = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [dr, dc] of offsets) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const nsq = nr * 8 + nc;
          const target = board[nsq];
          if (!target || target.color === enemy) {
            moves.push({ from: idx, to: nsq });
          }
        }
      }
    } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
      const dirs: Array<[number, number]> = [];
      if (piece.type === 'b' || piece.type === 'q') {
        dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
      }
      if (piece.type === 'r' || piece.type === 'q') {
        dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
      }
      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const nsq = nr * 8 + nc;
          const target = board[nsq];
          if (!target) {
            moves.push({ from: idx, to: nsq });
          } else {
            if (target.color === enemy) moves.push({ from: idx, to: nsq });
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    } else if (piece.type === 'k') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const nsq = nr * 8 + nc;
            const target = board[nsq];
            if (!target || target.color === enemy) {
              moves.push({ from: idx, to: nsq });
            }
          }
        }
      }

      // Castling
      if (color === 'w' && idx === 60 && !isSquareAttacked(board, 60, 'b')) {
        if (
          castling.wK &&
          !board[61] &&
          !board[62] &&
          board[63]?.color === 'w' &&
          board[63]?.type === 'r' &&
          !isSquareAttacked(board, 61, 'b') &&
          !isSquareAttacked(board, 62, 'b')
        ) {
          moves.push({ from: 60, to: 62, isCastling: 'king' });
        }
        if (
          castling.wQ &&
          !board[59] &&
          !board[58] &&
          !board[57] &&
          board[56]?.color === 'w' &&
          board[56]?.type === 'r' &&
          !isSquareAttacked(board, 59, 'b') &&
          !isSquareAttacked(board, 58, 'b')
        ) {
          moves.push({ from: 60, to: 58, isCastling: 'queen' });
        }
      } else if (color === 'b' && idx === 4 && !isSquareAttacked(board, 4, 'w')) {
        if (
          castling.bK &&
          !board[5] &&
          !board[6] &&
          board[7]?.color === 'b' &&
          board[7]?.type === 'r' &&
          !isSquareAttacked(board, 5, 'w') &&
          !isSquareAttacked(board, 6, 'w')
        ) {
          moves.push({ from: 4, to: 6, isCastling: 'king' });
        }
        if (
          castling.bQ &&
          !board[3] &&
          !board[2] &&
          !board[1] &&
          board[0]?.color === 'b' &&
          board[0]?.type === 'r' &&
          !isSquareAttacked(board, 3, 'w') &&
          !isSquareAttacked(board, 2, 'w')
        ) {
          moves.push({ from: 4, to: 2, isCastling: 'queen' });
        }
      }
    }
  }

  return moves;
}

function applyRawBoardMove(
  board: Array<ChessPiece | null>,
  move: ChessLegalMove
): { nextBoard: Array<ChessPiece | null>; capturedPiece: ChessPiece | null } {
  const nextBoard = board.slice();
  const moving = nextBoard[move.from]!;
  let capturedPiece = nextBoard[move.to];

  nextBoard[move.to] = move.promotion
    ? { color: moving.color, type: move.promotion }
    : moving;
  nextBoard[move.from] = null;

  if (move.isEnPassant) {
    const capSq = moving.color === 'w' ? move.to + 8 : move.to - 8;
    capturedPiece = nextBoard[capSq];
    nextBoard[capSq] = null;
  }

  if (move.isCastling === 'king') {
    const rookFrom = moving.color === 'w' ? 63 : 7;
    const rookTo = moving.color === 'w' ? 61 : 5;
    nextBoard[rookTo] = nextBoard[rookFrom];
    nextBoard[rookFrom] = null;
  } else if (move.isCastling === 'queen') {
    const rookFrom = moving.color === 'w' ? 56 : 0;
    const rookTo = moving.color === 'w' ? 59 : 3;
    nextBoard[rookTo] = nextBoard[rookFrom];
    nextBoard[rookFrom] = null;
  }

  return { nextBoard, capturedPiece };
}

export function getLegalChessMoves(state: ChessClientState, fromSquare?: number): ChessLegalMove[] {
  if (state.status !== 'playing') return [];
  const color = state.turn;
  const enemy = opposite(color);
  const pseudo = generatePseudoMoves(state, color);
  const filtered = typeof fromSquare === 'number'
    ? pseudo.filter((m) => m.from === fromSquare)
    : pseudo;

  const legal: ChessLegalMove[] = [];
  for (const mv of filtered) {
    const { nextBoard } = applyRawBoardMove(state.board, mv);
    const kingSq = findKingSquare(nextBoard, color);
    if (kingSq !== -1 && !isSquareAttacked(nextBoard, kingSq, enemy)) {
      legal.push(mv);
    }
  }
  return legal;
}

function hasInsufficientMaterial(board: Array<ChessPiece | null>): boolean {
  const pieces: Array<{ color: ChessPieceColor; type: ChessPieceType; sq: number }> = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.type !== 'k') pieces.push({ color: p.color, type: p.type, sq: i });
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true;
  if (
    pieces.length === 2 &&
    pieces[0].type === 'b' &&
    pieces[1].type === 'b' &&
    pieces[0].color !== pieces[1].color
  ) {
    const c0 = (Math.floor(pieces[0].sq / 8) + (pieces[0].sq % 8)) % 2;
    const c1 = (Math.floor(pieces[1].sq / 8) + (pieces[1].sq % 8)) % 2;
    if (c0 === c1) return true;
  }
  return false;
}

function buildMoveNotation(
  piece: ChessPiece,
  move: ChessLegalMove,
  captured: ChessPiece | null,
  inCheck: boolean,
  isCheckmate: boolean
): string {
  if (move.isCastling === 'king') {
    return `O-O${isCheckmate ? '#' : inCheck ? '+' : ''}`;
  }
  if (move.isCastling === 'queen') {
    return `O-O-O${isCheckmate ? '#' : inCheck ? '+' : ''}`;
  }
  const pieceLetter: Record<ChessPieceType, string> = {
    p: '',
    n: 'N',
    b: 'B',
    r: 'R',
    q: 'Q',
    k: 'K',
  };
  const fromName = squareName(move.from);
  const toName = squareName(move.to);
  const capChar = captured || move.isEnPassant ? 'x' : '';
  const lead = piece.type === 'p' && capChar ? fromName[0] : pieceLetter[piece.type];
  const promoStr = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
  const suffix = isCheckmate ? '#' : inCheck ? '+' : '';
  return `${lead}${capChar}${toName}${promoStr}${suffix}`;
}

export function applyChessMove(
  state: ChessClientState,
  from: number,
  to: number,
  promotion?: 'q' | 'r' | 'b' | 'n'
): ChessClientState | null {
  if (state.status !== 'playing') return null;
  const legal = getLegalChessMoves(state, from);
  const matched = legal.find(
    (m) => m.to === to && (!m.promotion || m.promotion === (promotion || 'q'))
  );
  if (!matched) return null;

  const moving = state.board[from]!;
  const { nextBoard, capturedPiece } = applyRawBoardMove(state.board, matched);
  const nextTurn = opposite(state.turn);

  const nextCastling = { ...state.castling };
  if (moving.type === 'k') {
    if (moving.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (from === 63 || to === 63) nextCastling.wK = false;
  if (from === 56 || to === 56) nextCastling.wQ = false;
  if (from === 7 || to === 7) nextCastling.bK = false;
  if (from === 0 || to === 0) nextCastling.bQ = false;

  let nextEnPassant: number | null = null;
  if (moving.type === 'p' && Math.abs(Math.floor(to / 8) - Math.floor(from / 8)) === 2) {
    nextEnPassant = (from + to) / 2;
  }

  const nextHalfmove = moving.type === 'p' || capturedPiece ? 0 : state.halfmoveClock + 1;
  const nextFullmove = state.turn === 'b' ? state.fullmoveNumber + 1 : state.fullmoveNumber;

  const kingSq = findKingSquare(nextBoard, nextTurn);
  const inCheck = kingSq !== -1 && isSquareAttacked(nextBoard, kingSq, state.turn);

  const capturedByWhite = capturedPiece && state.turn === 'w'
    ? [...state.capturedByWhite, capturedPiece.type]
    : state.capturedByWhite;
  const capturedByBlack = capturedPiece && state.turn === 'b'
    ? [...state.capturedByBlack, capturedPiece.type]
    : state.capturedByBlack;

  const tempNext: ChessClientState = {
    ...state,
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassant: nextEnPassant,
    halfmoveClock: nextHalfmove,
    fullmoveNumber: nextFullmove,
    inCheck,
    status: 'playing',
    winner: null,
    lastMove: { from, to },
    capturedByWhite,
    capturedByBlack,
  };

  const oppMoves = getLegalChessMoves(tempNext);
  let status: ChessClientState['status'] = 'playing';
  let winner: ChessClientState['winner'] = null;

  if (oppMoves.length === 0) {
    if (inCheck) {
      status = 'checkmate';
      winner = state.turn;
    } else {
      status = 'stalemate';
      winner = 'draw';
    }
  } else if (nextHalfmove >= 100 || hasInsufficientMaterial(nextBoard)) {
    status = 'draw';
    winner = 'draw';
  }

  const notation = buildMoveNotation(
    moving,
    matched,
    capturedPiece,
    inCheck,
    status === 'checkmate'
  );

  const rec: ChessMoveRecord = {
    from,
    to,
    promotion: matched.promotion,
    notation,
    captured: capturedPiece?.type,
    color: state.turn,
  };

  return {
    ...tempNext,
    status,
    winner,
    history: [...state.history, rec],
  };
}

function evaluateBoard(board: Array<ChessPiece | null>): number {
  let score = 0;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p) continue;
    const pstIdx = p.color === 'w' ? i : (7 - Math.floor(i / 8)) * 8 + (i % 8);
    let pst = 0;
    if (p.type === 'p') pst = PAWN_PST[pstIdx];
    else if (p.type === 'n') pst = KNIGHT_PST[pstIdx];
    else if (p.type === 'b') pst = BISHOP_PST[pstIdx];
    else if (p.type === 'r') pst = ROOK_PST[pstIdx];
    else if (p.type === 'q') pst = QUEEN_PST[pstIdx];
    else if (p.type === 'k') pst = KING_PST[pstIdx];

    const val = PIECE_VALUES[p.type] + pst;
    score += p.color === 'w' ? val : -val;
  }
  return score;
}

function orderMoves(state: ChessClientState, moves: ChessLegalMove[]): ChessLegalMove[] {
  return [...moves].sort((a, b) => {
    const capA = state.board[a.to] ? PIECE_VALUES[state.board[a.to]!.type] : 0;
    const capB = state.board[b.to] ? PIECE_VALUES[state.board[b.to]!.type] : 0;
    const promoA = a.promotion ? 400 : 0;
    const promoB = b.promotion ? 400 : 0;
    return capB + promoB - (capA + promoA);
  });
}

function alphaBeta(
  state: ChessClientState,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (state.status === 'checkmate') {
    return state.winner === 'w' ? 99999 + depth : -99999 - depth;
  }
  if (state.status === 'stalemate' || state.status === 'draw') {
    return 0;
  }
  if (depth <= 0) {
    return evaluateBoard(state.board);
  }

  const moves = orderMoves(state, getLegalChessMoves(state));
  if (moves.length === 0) return 0;

  if (maximizingWhite) {
    let best = -Infinity;
    for (const mv of moves) {
      const next = applyChessMove(state, mv.from, mv.to, mv.promotion);
      if (!next) continue;
      const val = alphaBeta(next, depth - 1, alpha, beta, false);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const mv of moves) {
      const next = applyChessMove(state, mv.from, mv.to, mv.promotion);
      if (!next) continue;
      const val = alphaBeta(next, depth - 1, alpha, beta, true);
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseBestChessMove(
  state: ChessClientState,
  difficulty: GameDifficulty
): ChessLegalMove | null {
  const legal = orderMoves(state, getLegalChessMoves(state));
  if (legal.length === 0) return null;

  if (difficulty === 'easy') {
    // 55% greedy/capture, 45% random legal move
    if (Math.random() < 0.45) {
      return legal[Math.floor(Math.random() * legal.length)];
    }
  }

  const depth = difficulty === 'hard' ? 3 : difficulty === 'medium' ? 2 : 1;
  const maximizingWhite = state.turn === 'w';
  let bestMoves: ChessLegalMove[] = [];
  let bestVal = maximizingWhite ? -Infinity : Infinity;

  for (const mv of legal) {
    const next = applyChessMove(state, mv.from, mv.to, mv.promotion);
    if (!next) continue;
    const val = alphaBeta(next, depth - 1, -Infinity, Infinity, !maximizingWhite);
    if (maximizingWhite) {
      if (val > bestVal) {
        bestVal = val;
        bestMoves = [mv];
      } else if (val === bestVal) {
        bestMoves.push(mv);
      }
    } else {
      if (val < bestVal) {
        bestVal = val;
        bestMoves = [mv];
      } else if (val === bestVal) {
        bestMoves.push(mv);
      }
    }
  }

  if (bestMoves.length === 0) return legal[0];
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
