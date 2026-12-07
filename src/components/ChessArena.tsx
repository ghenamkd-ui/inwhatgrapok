import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Clock,
  Flag,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  BoardRoomSnapshot,
  ChessClientState,
  ChessPiece,
  ChessPieceColor,
  ChessPieceType,
  GameDifficulty,
  User,
} from '../types';
import {
  applyChessMove,
  chooseBestChessMove,
  createInitialChessState,
  getLegalChessMoves,
} from '../games/chessEngine';
import { Avatar } from './Avatar';
import type { ChessVoiceControls } from '../hooks/useChessVoice';

interface ChessArenaProps {
  me: User;
  onlineRoom: BoardRoomSnapshot | null;
  voiceControls?: ChessVoiceControls;
  onSendBoardWs: (payload: Record<string, unknown>) => void;
  onSwitchToOnlineMode?: () => void;
  onLeaveOnlineRoom?: () => void;
  onRecordLocalResult: (won: boolean, score: number) => void;
  onShareVictory: (text: string) => void;
}

const PIECE_POINTS: Record<ChessPieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function playChessTone(muted: boolean, kind: 'move' | 'capture' | 'check' | 'win') {
  if (muted || typeof window === 'undefined') return;
  try {
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'move') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.06);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (kind === 'capture') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.09);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === 'check') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(660, now + 0.08);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.2);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.1);
      osc.frequency.setValueAtTime(784, now + 0.2);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  } catch {
    // ignore restricted audio
  }
}

function ChessPieceSvg({ piece }: { piece: ChessPiece }) {
  const fill = piece.color === 'w' ? '#FFFFFF' : '#18181B';
  const stroke = piece.color === 'w' ? '#1E293B' : '#F8FAFC';
  const accent = piece.color === 'w' ? '#CBD5E1' : '#52525B';

  return (
    <svg viewBox="0 0 45 45" className="w-[82%] h-[82%] drop-shadow-sm select-none">
      {piece.type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
      {piece.type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
        </g>
      )}
      {piece.type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" />
          <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" />
          <circle cx="15" cy="15.5" r="1.1" fill={stroke} />
        </g>
      )}
      {piece.type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.3" />
          <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" stroke={accent} />
        </g>
      )}
      {piece.type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.2" />
          <circle cx="14" cy="9" r="2.2" />
          <circle cx="22.5" cy="8" r="2.2" />
          <circle cx="31" cy="9" r="2.2" />
          <circle cx="39" cy="12" r="2.2" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
        </g>
      )}
      {piece.type === 'k' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M22.5 11.63V6M20 8h5" strokeLinecap="round" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0" stroke={accent} />
        </g>
      )}
    </svg>
  );
}

function formatClock(sec: number): string {
  if (sec <= 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ChessArena: React.FC<ChessArenaProps> = ({
  me,
  onlineRoom,
  voiceControls,
  onSendBoardWs,
  onSwitchToOnlineMode,
  onLeaveOnlineRoom,
  onRecordLocalResult,
  onShareVictory,
}) => {
  const isOnline = Boolean(onlineRoom && onlineRoom.gameKind === 'chess');
  const [localOpponent, setLocalOpponent] = useState<'ai' | 'pass'>('ai');
  const [difficulty, setDifficulty] = useState<GameDifficulty>('medium');
  const [timeControlSec, setTimeControlSec] = useState<number>(0);
  const [customTimeMode, setCustomTimeMode] = useState(false);
  const [customMinutes, setCustomMinutes] = useState<number>(20);
  const [localColorChoice, setLocalColorChoice] = useState<ChessPieceColor>('w');
  const [localState, setLocalState] = useState<ChessClientState>(() =>
    createInitialChessState(0)
  );
  const [localUndoStack, setLocalUndoStack] = useState<ChessClientState[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<number | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: number; to: number } | null>(
    null
  );
  const [flipped, setFlipped] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showInstantMicHint, setShowInstantMicHint] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const recordedMatchRef = useRef<string | null>(null);

  const state: ChessClientState = useMemo(() => {
    if (isOnline && onlineRoom?.chess) return onlineRoom.chess;
    return localState;
  }, [isOnline, onlineRoom, localState]);

  const myColor: ChessPieceColor | 'both' = useMemo(() => {
    if (isOnline && onlineRoom) {
      const seatIdx = onlineRoom.seats.findIndex((s) => s.userId === me.id);
      if (seatIdx === 0) return 'w';
      if (seatIdx === 1) return 'b';
      return 'w';
    }
    return localOpponent === 'pass' ? 'both' : localColorChoice;
  }, [isOnline, onlineRoom, me.id, localOpponent, localColorChoice]);

  useEffect(() => {
    if (isOnline && myColor === 'b') {
      setFlipped(true);
    } else if (!isOnline) {
      setFlipped(localOpponent === 'ai' && localColorChoice === 'b');
    }
  }, [isOnline, myColor, localOpponent, localColorChoice]);

  const restartLocalGame = useCallback(
    (nextTime = timeControlSec, nextOpp = localOpponent, nextDiff = difficulty) => {
      setTimeControlSec(nextTime);
      setLocalOpponent(nextOpp);
      setDifficulty(nextDiff);
      setLocalState(createInitialChessState(nextTime));
      setLocalUndoStack([]);
      setSelectedSquare(null);
      setPendingPromotion(null);
      recordedMatchRef.current = null;
    },
    [timeControlSec, localOpponent, difficulty]
  );

  // Local Chess Clock Ticker
  useEffect(() => {
    if (isOnline || state.status !== 'playing' || state.timeControlSec <= 0) return;
    if (state.history.length === 0) return;
    const timer = window.setInterval(() => {
      setLocalState((curr) => {
        if (curr.status !== 'playing' || curr.timeControlSec <= 0) return curr;
        if (curr.turn === 'w') {
          const nw = Math.max(0, curr.whiteTimeSec - 1);
          if (nw === 0) {
            return { ...curr, whiteTimeSec: 0, status: 'timeout', winner: 'b' };
          }
          return { ...curr, whiteTimeSec: nw };
        }
        const nb = Math.max(0, curr.blackTimeSec - 1);
        if (nb === 0) {
          return { ...curr, blackTimeSec: 0, status: 'timeout', winner: 'w' };
        }
        return { ...curr, blackTimeSec: nb };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOnline, state.status, state.timeControlSec, state.history.length]);

  // Local AI Move Trigger
  useEffect(() => {
    if (isOnline || localOpponent !== 'ai' || state.status !== 'playing') return;
    const aiColor: ChessPieceColor = localColorChoice === 'w' ? 'b' : 'w';
    if (state.turn !== aiColor) return;

    setAiThinking(true);
    const t = window.setTimeout(() => {
      setLocalState((curr) => {
        if (curr.status !== 'playing' || curr.turn !== aiColor) return curr;
        const best = chooseBestChessMove(curr, difficulty);
        if (!best) return curr;
        const next = applyChessMove(curr, best.from, best.to, best.promotion);
        if (!next) return curr;
        if (next.status === 'checkmate') playChessTone(muted, 'win');
        else if (next.inCheck) playChessTone(muted, 'check');
        else if (next.history[next.history.length - 1]?.captured) playChessTone(muted, 'capture');
        else playChessTone(muted, 'move');
        return next;
      });
      setAiThinking(false);
    }, 360);

    return () => {
      window.clearTimeout(t);
      setAiThinking(false);
    };
  }, [isOnline, localOpponent, localColorChoice, state.status, state.turn, difficulty, muted]);

  // Record local match result once on completion
  useEffect(() => {
    if (isOnline || state.status === 'playing') return;
    const key = `${state.status}_${state.history.length}_${state.winner}`;
    if (recordedMatchRef.current === key) return;
    recordedMatchRef.current = key;
    if (state.winner && state.winner !== 'draw') {
      const iWon = localOpponent === 'pass' ? true : state.winner === localColorChoice;
      const movesBonus = Math.max(2, 30 - Math.floor(state.history.length / 4));
      onRecordLocalResult(iWon, iWon ? movesBonus : 5);
    }
  }, [isOnline, state.status, state.winner, state.history.length, localOpponent, localColorChoice, onRecordLocalResult]);

  const legalMovesForSelected = useMemo(() => {
    if (selectedSquare === null || state.status !== 'playing') return [];
    if (myColor !== 'both' && state.turn !== myColor) return [];
    return getLegalChessMoves(state, selectedSquare);
  }, [selectedSquare, state, myColor]);

  const executeMove = useCallback(
    (from: number, to: number, promotion?: 'q' | 'r' | 'b' | 'n') => {
      if (isOnline && onlineRoom) {
        onSendBoardWs({
          type: 'board:action',
          roomId: onlineRoom.id,
          action: { kind: 'chess_move', from, to, promotion },
        });
        setSelectedSquare(null);
        setPendingPromotion(null);
        playChessTone(muted, 'move');
        return;
      }

      setLocalState((curr) => {
        const next = applyChessMove(curr, from, to, promotion);
        if (!next) return curr;
        setLocalUndoStack((prev) => [...prev.slice(-15), curr]);
        if (next.status === 'checkmate') playChessTone(muted, 'win');
        else if (next.inCheck) playChessTone(muted, 'check');
        else if (next.history[next.history.length - 1]?.captured) playChessTone(muted, 'capture');
        else playChessTone(muted, 'move');
        return next;
      });
      setSelectedSquare(null);
      setPendingPromotion(null);
    },
    [isOnline, onlineRoom, onSendBoardWs, muted]
  );

  const handleSquareClick = (sq: number) => {
    if (state.status !== 'playing') return;
    if (myColor !== 'both' && state.turn !== myColor) return;

    if (selectedSquare !== null) {
      const matchingMoves = legalMovesForSelected.filter((m) => m.to === sq);
      if (matchingMoves.length > 0) {
        if (matchingMoves.some((m) => m.promotion)) {
          setPendingPromotion({ from: selectedSquare, to: sq });
        } else {
          executeMove(selectedSquare, sq);
        }
        return;
      }
    }

    const piece = state.board[sq];
    if (piece && piece.color === state.turn && (myColor === 'both' || piece.color === myColor)) {
      setSelectedSquare(sq === selectedSquare ? null : sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleUndoLocal = () => {
    if (isOnline || localUndoStack.length === 0) return;
    // In vs AI, pop back to player's previous state
    const stepsBack = localOpponent === 'ai' && state.turn === localColorChoice && localUndoStack.length >= 2 ? 2 : 1;
    const targetIdx = Math.max(0, localUndoStack.length - stepsBack);
    setLocalState(localUndoStack[targetIdx]);
    setLocalUndoStack((prev) => prev.slice(0, targetIdx));
    setSelectedSquare(null);
  };

  const handleResign = () => {
    if (state.status !== 'playing') return;
    if (isOnline && onlineRoom) {
      onSendBoardWs({
        type: 'board:action',
        roomId: onlineRoom.id,
        action: { kind: 'chess_resign' },
      });
      return;
    }
    const loser = myColor === 'both' ? state.turn : myColor;
    setLocalState((curr) => ({
      ...curr,
      status: 'resigned',
      winner: loser === 'w' ? 'b' : 'w',
    }));
  };

  const displaySquares = useMemo(() => {
    const arr: number[] = [];
    for (let i = 0; i < 64; i++) {
      arr.push(flipped ? 63 - i : i);
    }
    return arr;
  }, [flipped]);

  const whiteMat = state.capturedByWhite.reduce((sum, p) => sum + PIECE_POINTS[p], 0);
  const blackMat = state.capturedByBlack.reduce((sum, p) => sum + PIECE_POINTS[p], 0);

  const whiteSeat = isOnline ? onlineRoom?.seats[0] : null;
  const blackSeat = isOnline ? onlineRoom?.seats[1] : null;

  const topColor: ChessPieceColor = flipped ? 'w' : 'b';
  const bottomColor: ChessPieceColor = flipped ? 'b' : 'w';

  const renderPlayerBar = (color: ChessPieceColor) => {
    const seat = color === 'w' ? whiteSeat : blackSeat;
    const isTurn = state.status === 'playing' && state.turn === color;
    const timeSec = color === 'w' ? state.whiteTimeSec : state.blackTimeSec;
    const captured = color === 'w' ? state.capturedByWhite : state.capturedByBlack;
    const diff = color === 'w' ? whiteMat - blackMat : blackMat - whiteMat;
    const label = isOnline
      ? seat?.name || (color === 'w' ? 'الأبيض' : 'الأسود')
      : localOpponent === 'pass'
        ? color === 'w'
          ? 'اللاعب الأبيض'
          : 'اللاعب الأسود'
        : color === localColorChoice
          ? me.fullName
          : `الذكاء الاصطناعي (${difficulty === 'hard' ? 'صعب' : difficulty === 'medium' ? 'متوسط' : 'سهل'})`;

    return (
      <div
        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border transition ${
          isTurn
            ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700'
            : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {seat?.avatarUrl ? (
            <Avatar src={seat.avatarUrl} name={label} size="xs" />
          ) : !isOnline && color === localColorChoice ? (
            <Avatar src={me.avatarUrl} name={me.fullName} size="xs" />
          ) : (
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center border ${
                color === 'w'
                  ? 'bg-white text-slate-900 border-slate-300'
                  : 'bg-zinc-900 text-white border-zinc-700'
              }`}
            >
              {seat?.isBot || (!isOnline && localOpponent === 'ai' && color !== localColorChoice) ? (
                <Bot className="w-4 h-4" />
              ) : (
                <Users className="w-4 h-4" />
              )}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold truncate">{label}</span>
              <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                {color === 'w' ? 'أبيض' : 'أسود'}
              </span>
              {isTurn && (
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  · دوره الآن
                </span>
              )}
              {isOnline &&
                seat?.userId &&
                !seat.isBot &&
                (voiceControls?.voiceUserIds.includes(seat.userId) ||
                  (seat.userId === me.id && voiceControls?.micEnabled)) && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    <Mic className="w-3 h-3 animate-pulse" />
                    <span>المايك مفتوح</span>
                  </span>
                )}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-500 min-h-[16px]">
              {captured.map((pt, idx) => (
                <span key={`${pt}_${idx}`} className="leading-none font-bold">
                  {pt === 'q' ? '♛' : pt === 'r' ? '♜' : pt === 'b' ? '♝' : pt === 'n' ? '♞' : '♟'}
                </span>
              ))}
              {diff > 0 && (
                <span className="font-bold text-emerald-600 tabular-nums">+{diff}</span>
              )}
            </div>
          </div>
        </div>

        {state.timeControlSec > 0 ? (
          <div
            className={`px-3 py-1.5 rounded-xl text-sm font-mono font-bold tabular-nums flex items-center gap-1.5 ${
              isTurn
                ? 'bg-slate-900 text-white dark:bg-white dark:text-zinc-900'
                : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatClock(timeSec)}</span>
          </div>
        ) : (
          <div className="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-900/60 flex items-center gap-1 shrink-0">
            <Clock className="w-3 h-3" />
            <span>وقت مفتوح</span>
          </div>
        )}
      </div>
    );
  };

  const resultBanner = useMemo(() => {
    if (state.status === 'playing') return null;
    if (state.winner === 'draw') {
      return state.status === 'stalemate' ? 'تعادل بالخنق (Stalemate)' : 'تعادل في المباراة';
    }
    const winLabel = state.winner === 'w' ? 'فوز الأبيض!' : 'فوز الأسود!';
    if (state.status === 'checkmate') return `كش ملك — ${winLabel}`;
    if (state.status === 'timeout') return `انتهى الوقت — ${winLabel}`;
    if (state.status === 'resigned') return `انسحاب — ${winLabel}`;
    return winLabel;
  }, [state.status, state.winner]);

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-950 text-white overflow-y-auto p-3 sm:p-5 flex flex-col'
          : 'space-y-4'
      }
    >
      {/* Top Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl border ${
          isFullscreen
            ? 'bg-zinc-900/95 border-zinc-800'
            : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>الشطرنج الفردي 1v1</span>
          </span>

          {!isOnline && (
            <>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800">
                <button
                  type="button"
                  onClick={() => restartLocalGame(timeControlSec, 'ai', difficulty)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    localOpponent === 'ai'
                      ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  ضد الذكاء
                </button>
                <button
                  type="button"
                  onClick={() => restartLocalGame(timeControlSec, 'pass', difficulty)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    localOpponent === 'pass'
                      ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  لاعبين 1v1
                </button>
              </div>

              {localOpponent === 'ai' && (
                <select
                  value={difficulty}
                  onChange={(e) =>
                    restartLocalGame(timeControlSec, 'ai', e.target.value as GameDifficulty)
                  }
                  className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-semibold border border-slate-200 dark:border-zinc-700"
                >
                  <option value="easy">سهل</option>
                  <option value="medium">متوسط</option>
                  <option value="hard">صعب</option>
                </select>
              )}

              <div className="flex items-center gap-1.5">
                <select
                  value={customTimeMode ? 'custom' : String(timeControlSec)}
                  onChange={(e) => {
                    if (e.target.value === 'custom') {
                      setCustomTimeMode(true);
                      const mins = Math.max(1, Math.min(120, customMinutes || 20));
                      setCustomMinutes(mins);
                      restartLocalGame(mins * 60, localOpponent, difficulty);
                    } else {
                      setCustomTimeMode(false);
                      restartLocalGame(Number(e.target.value), localOpponent, difficulty);
                    }
                  }}
                  className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-semibold border border-slate-200 dark:border-zinc-700"
                >
                  <option value="0">بدون مؤقت (وقت مفتوح)</option>
                  <option value="180">3 دقائق</option>
                  <option value="300">5 دقائق</option>
                  <option value="600">10 دقائق</option>
                  <option value="900">15 دقيقة</option>
                  <option value="1800">30 دقيقة</option>
                  <option value="3600">60 دقيقة</option>
                  <option value="custom">وقت مخصص...</option>
                </select>
                {customTimeMode && (
                  <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-zinc-300">
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={customMinutes}
                      onChange={(e) => {
                        const mins = Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 1)));
                        setCustomMinutes(mins);
                        restartLocalGame(mins * 60, localOpponent, difficulty);
                      }}
                      className="w-14 h-8 px-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-center tabular-nums"
                    />
                    <span>دقيقة</span>
                  </label>
                )}
              </div>
            </>
          )}

          {isOnline && onlineRoom && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              غرفة أونلاين · رمز {onlineRoom.code}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isOnline && voiceControls ? (
            <>
              <button
                type="button"
                disabled={voiceControls.micBusy}
                onClick={voiceControls.toggleMic}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  voiceControls.micEnabled
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    : 'border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50'
                }`}
                title={voiceControls.micEnabled ? 'إغلاق المايك' : 'فتح المايك للتحدث مع صديقك'}
              >
                {voiceControls.micBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : voiceControls.micEnabled ? (
                  <Mic className="w-3.5 h-3.5 animate-pulse" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span>{voiceControls.micEnabled ? 'المايك مفتوح' : 'فتح المايك'}</span>
              </button>
              {(voiceControls.hasOpponent || voiceControls.opponentMicOpen) && (
                <button
                  type="button"
                  onClick={voiceControls.toggleSpeakerMute}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition ${
                    voiceControls.speakerMuted
                      ? 'border-rose-300 dark:border-rose-800 text-rose-500 bg-rose-50 dark:bg-rose-950/30'
                      : 'border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                  title={voiceControls.speakerMuted ? 'تشغيل صوت الصديق' : 'كتم صوت الصديق'}
                >
                  {voiceControls.speakerMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span className="hidden sm:inline">
                    {voiceControls.speakerMuted ? 'صوت الصديق مكتوم' : 'صوت الصديق'}
                  </span>
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => setShowInstantMicHint((v) => !v)}
              className="px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition"
              title="فتح المايك للتحدث مع صديقك أونلاين"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>فتح المايك</span>
            </button>
          )}

          {!isOnline && localOpponent === 'ai' && (
            <button
              type="button"
              onClick={() => {
                const nextColor = localColorChoice === 'w' ? 'b' : 'w';
                setLocalColorChoice(nextColor);
                setLocalState(createInitialChessState(timeControlSec));
                setLocalUndoStack([]);
                setSelectedSquare(null);
              }}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              اللون: {localColorChoice === 'w' ? 'أبيض' : 'أسود'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800"
            title="قلب الرقعة"
          >
            قلب الرقعة
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="p-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800"
            title={muted ? 'تشغيل أصوات الرقعة' : 'كتم أصوات الرقعة'}
            aria-label="أصوات الرقعة"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="p-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800"
            aria-label="ملء الشاشة"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Voice Chat Live Status / Guidance Strip */}
      {!isOnline && showInstantMicHint && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border text-xs ${
            isFullscreen
              ? 'bg-zinc-900 border-emerald-800/70 text-emerald-200'
              : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <span className="font-semibold">
            للتحدث بالمايك مباشرة مع صديقك أثناء اللعب، أنشئ غرفة 1v1 أونلاين أو ادخل غرفة صديقك.
          </span>
          <div className="flex items-center gap-2">
            {onSwitchToOnlineMode && (
              <button
                type="button"
                onClick={() => {
                  setIsFullscreen(false);
                  setShowInstantMicHint(false);
                  onSwitchToOnlineMode();
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                فتح غرفة 1v1 بالمايك
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowInstantMicHint(false)}
              className="px-2.5 py-1.5 rounded-xl border border-current/25 font-semibold"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {isOnline && voiceControls && (voiceControls.micError || voiceControls.autoplayBlocked || voiceControls.micEnabled || voiceControls.opponentMicOpen) && (
        <div className="space-y-1.5">
          {voiceControls.micError && (
            <div className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold">
              {voiceControls.micError}
            </div>
          )}
          {voiceControls.autoplayBlocked && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
              <span className="font-semibold text-amber-800 dark:text-amber-200">
                صديقك فاتح المايك — اضغط لسماع صوته مباشرة
              </span>
              <button
                type="button"
                onClick={voiceControls.resumeBlockedAudio}
                className="px-3 py-1 rounded-lg bg-amber-500 text-zinc-950 font-bold"
              >
                تشغيل الصوت
              </button>
            </div>
          )}
          {(voiceControls.micEnabled || voiceControls.opponentMicOpen) && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs ${
                isFullscreen
                  ? 'bg-zinc-900 border-emerald-800/70 text-emerald-300'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <Mic className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                <span>
                  {voiceControls.micEnabled && voiceControls.opponentMicOpen
                    ? `محادثة صوتية مفتوحة مع ${voiceControls.opponentName || 'صديقك'}`
                    : voiceControls.micEnabled
                      ? voiceControls.hasOpponent
                        ? `المايك مفتوح · ${voiceControls.opponentName} يسمعك الآن`
                        : 'المايك مفتوح · بانتظار انضمام صديقك'
                      : `${voiceControls.opponentName || 'صديقك'} فتح المايك — اضغط «فتح المايك» للرد`}
                </span>
              </span>
              {voiceControls.peerConnected && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  صوت مباشر متصل
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Board + Side Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Chessboard Column */}
        <div className="lg:col-span-7 space-y-2.5 max-w-[560px] w-full mx-auto">
          {renderPlayerBar(topColor)}

          <div className="relative aspect-square w-full rounded-2xl overflow-hidden border-4 border-amber-900/80 shadow-xl bg-amber-950 select-none">
            <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
              {displaySquares.map((sq) => {
                const r = Math.floor(sq / 8);
                const c = sq % 8;
                const isLight = (r + c) % 2 === 0;
                const piece = state.board[sq];
                const isSelected = selectedSquare === sq;
                const isLast =
                  state.lastMove && (state.lastMove.from === sq || state.lastMove.to === sq);
                const legalTarget = legalMovesForSelected.find((m) => m.to === sq);
                const isKingInCheck =
                  state.inCheck && piece?.type === 'k' && piece.color === state.turn;

                return (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => handleSquareClick(sq)}
                    className={`relative flex items-center justify-center transition-colors ${
                      isLight ? 'bg-[#EADBC8]' : 'bg-[#7A5230]'
                    }`}
                  >
                    {isLast && (
                      <div className="absolute inset-0 bg-amber-400/35 pointer-events-none" />
                    )}
                    {isSelected && (
                      <div className="absolute inset-0 bg-emerald-500/45 pointer-events-none" />
                    )}
                    {isKingInCheck && (
                      <div className="absolute inset-0 bg-rose-600/65 animate-pulse pointer-events-none" />
                    )}

                    {/* Coordinates */}
                    {c === (flipped ? 7 : 0) && (
                      <span
                        className={`absolute top-0.5 right-1 text-[9px] font-bold pointer-events-none ${
                          isLight ? 'text-[#7A5230]' : 'text-[#EADBC8]'
                        }`}
                      >
                        {8 - r}
                      </span>
                    )}
                    {r === (flipped ? 0 : 7) && (
                      <span
                        className={`absolute bottom-0.5 left-1 text-[9px] font-bold pointer-events-none ${
                          isLight ? 'text-[#7A5230]' : 'text-[#EADBC8]'
                        }`}
                      >
                        {'abcdefgh'[c]}
                      </span>
                    )}

                    {piece && (
                      <div className="relative z-10 w-full h-full flex items-center justify-center">
                        <ChessPieceSvg piece={piece} />
                      </div>
                    )}

                    {legalTarget && (
                      <div
                        className={`absolute z-20 pointer-events-none ${
                          piece
                            ? 'inset-1 rounded-full border-[3px] border-emerald-500/80'
                            : 'w-3.5 h-3.5 rounded-full bg-emerald-600/70'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Promotion Picker Overlay */}
            {pendingPromotion && (
              <div className="absolute inset-0 z-30 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white dark:bg-zinc-900 rounded-2xl p-4 border border-slate-200 dark:border-zinc-700 space-y-3 text-center">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    اختر قطعة الترقية
                  </p>
                  <div className="flex items-center gap-2">
                    {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                      <button
                        key={promo}
                        type="button"
                        onClick={() =>
                          executeMove(pendingPromotion.from, pendingPromotion.to, promo)
                        }
                        className="w-14 h-14 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 flex items-center justify-center"
                      >
                        <ChessPieceSvg piece={{ color: state.turn, type: promo }} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Game Over Overlay */}
            {resultBanner && (
              <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 z-30 bg-zinc-950/92 text-white rounded-2xl p-5 border border-amber-500/50 text-center space-y-3 shadow-2xl">
                <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
                <p className="text-base font-bold">{resultBanner}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {!isOnline ? (
                    <button
                      type="button"
                      onClick={() => restartLocalGame()}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>مباراة جديدة</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onSendBoardWs({
                          type: 'board:action',
                          roomId: onlineRoom!.id,
                          action: { kind: 'rematch' },
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>إعادة التحدي</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onShareVictory(
                        `أنهيت تحدي الشطرنج 1v1 في inwhatgrap (${resultBanner}) بعد ${state.history.length} نقلة!`
                      )
                    }
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>مشاركة النتيجة</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {renderPlayerBar(bottomColor)}
        </div>

        {/* Right Controls & Move Notation */}
        <div
          className={`lg:col-span-5 rounded-2xl border p-4 space-y-4 ${
            isFullscreen
              ? 'bg-zinc-900 border-zinc-800'
              : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-500" />
              <span>سجل النقلات والتحكم</span>
            </h3>
            {aiThinking && (
              <span className="text-xs font-semibold text-amber-500">الذكاء يفكر...</span>
            )}
            {state.inCheck && state.status === 'playing' && (
              <span className="text-xs font-bold text-rose-500">كش! (Check)</span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {!isOnline && (
              <>
                <button
                  type="button"
                  onClick={handleUndoLocal}
                  disabled={localUndoStack.length === 0 || state.status !== 'playing'}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold disabled:opacity-45 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>تراجع</span>
                </button>
                <button
                  type="button"
                  onClick={() => restartLocalGame()}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>مباراة جديدة</span>
                </button>
              </>
            )}

            {state.status === 'playing' && (
              <button
                type="button"
                onClick={handleResign}
                className="px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1.5"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>انسحاب</span>
              </button>
            )}

            {isOnline && onLeaveOnlineRoom && (
              <button
                type="button"
                onClick={onLeaveOnlineRoom}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                مغادرة الغرفة
              </button>
            )}
          </div>

          {/* Moves Table */}
          <div
            className={`rounded-xl border p-3 max-h-72 overflow-y-auto ${
              isFullscreen
                ? 'bg-zinc-950 border-zinc-800'
                : 'bg-slate-50 dark:bg-zinc-950/60 border-slate-200 dark:border-zinc-800'
            }`}
            dir="ltr"
          >
            {state.history.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6" dir="rtl">
                ابدأ بتحريك إحدى قطعك البيضاء لبدء التحدي.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-y-1 text-xs font-mono tabular-nums">
                {Array.from({ length: Math.ceil(state.history.length / 2) }).map((_, idx) => {
                  const wMove = state.history[idx * 2];
                  const bMove = state.history[idx * 2 + 1];
                  return (
                    <React.Fragment key={idx}>
                      <span className="text-slate-400">{idx + 1}.</span>
                      <span className="font-semibold">{wMove?.notation || ''}</span>
                      <span className="font-semibold text-slate-500 dark:text-zinc-300">
                        {bMove?.notation || ''}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>

          <div className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
            يدعم الشطرنج كامل القوانين الرسمية: التبييت القصير والطويل، الأكل بالتجاوز، ترقية البيدق، كش وكش ملك، ومؤقت المباراة.
          </div>
        </div>
      </div>
    </div>
  );
};
