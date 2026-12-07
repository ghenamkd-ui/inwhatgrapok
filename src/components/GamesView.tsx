import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bot,
  Check,
  Clock,
  Copy,
  Crown,
  Flame,
  Gamepad2,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import type {
  BoardRoomSnapshot,
  ChessChallengeItem,
  ChessTournament,
  GameDifficulty,
  GameScoreEntry,
  PostItem,
  User,
} from '../types';
import { apiRequest, formatRelativeTime, isAdminOrAssistant } from '../utils/api';
import { useChessVoice, type ChessVoiceSignalPayload } from '../hooks/useChessVoice';
import { Avatar, UserBadges } from './Avatar';
import { ChessArena } from './ChessArena';

type GamesTab = 'play' | 'tournaments' | 'challenges' | 'leaderboard';
type PlayMode = 'instant' | 'online';

interface GamesViewProps {
  me: User;
  users: User[];
  gameScores: GameScoreEntry[];
  chessTournaments: ChessTournament[];
  chessChallenges: ChessChallengeItem[];
  boardRoomsList: BoardRoomSnapshot[];
  activeBoardRoom: BoardRoomSnapshot | null;
  onSetActiveBoardRoom: React.Dispatch<React.SetStateAction<BoardRoomSnapshot | null>>;
  onSetBoardRoomsList: React.Dispatch<React.SetStateAction<BoardRoomSnapshot[]>>;
  onSendBoardWs: (payload: Record<string, unknown>) => void;
  onRegisterVoiceSignalHandler?: (handler: ((payload: ChessVoiceSignalPayload) => void) | null) => void;
  onGameScoresUpdated: (scores: GameScoreEntry[]) => void;
  onMeSnapUpdated: (snapCount: number) => void;
  onTournamentCreated: (tournament: ChessTournament) => void;
  onTournamentUpdated: (tournament: ChessTournament) => void;
  onTournamentDeleted: (tournamentId: string) => void;
  onChallengeCreated: (challenge: ChessChallengeItem) => void;
  onChallengeUpdated: (challenge: ChessChallengeItem) => void;
  onChallengeDeleted: (challengeId: string) => void;
  onSharedVictoryPost: (post: PostItem) => void;
  onOpenProfile: (userId: string) => void;
  onNotify?: (msg: string) => void;
}

const DIFF_LABELS: Record<GameDifficulty, string> = {
  easy: 'سهل',
  medium: 'متوسط',
  hard: 'صعب',
};

function formatTimeControlLabel(sec: number): string {
  if (!sec || sec <= 0) return 'وقت مفتوح';
  const mins = Math.max(1, Math.round(sec / 60));
  if (mins === 1) return 'دقيقة واحدة';
  if (mins === 2) return 'دقيقتان';
  if (mins <= 10) return `${mins} دقائق`;
  return `${mins} دقيقة`;
}

export const GamesView: React.FC<GamesViewProps> = ({
  me,
  users,
  gameScores,
  chessTournaments,
  chessChallenges,
  boardRoomsList,
  activeBoardRoom,
  onSetActiveBoardRoom,
  onSetBoardRoomsList,
  onSendBoardWs,
  onRegisterVoiceSignalHandler,
  onGameScoresUpdated,
  onMeSnapUpdated,
  onTournamentCreated,
  onTournamentUpdated,
  onTournamentDeleted,
  onChallengeCreated,
  onChallengeUpdated,
  onChallengeDeleted,
  onSharedVictoryPost,
  onOpenProfile,
  onNotify,
}) => {
  const [tab, setTab] = useState<GamesTab>('play');
  const [playMode, setPlayMode] = useState<PlayMode>('instant');
  const [busyAction, setBusyAction] = useState(false);

  const chessVoice = useChessVoice({
    meId: me.id,
    onlineRoom: activeBoardRoom,
    onSendBoardWs,
    onRegisterSignalHandler: onRegisterVoiceSignalHandler,
  });

  // Online Chess room setup state
  const [roomDifficulty, setRoomDifficulty] = useState<GameDifficulty>('medium');
  const [roomTimeSec, setRoomTimeSec] = useState<number>(0);
  const [customRoomTimeMode, setCustomRoomTimeMode] = useState(false);
  const [customRoomMinutes, setCustomRoomMinutes] = useState<number>(20);
  const [roomFillBots, setRoomFillBots] = useState<boolean>(false);
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Active AI skill challenge tracking
  const [activeSkillChallenge, setActiveSkillChallenge] = useState<ChessChallengeItem | null>(null);

  // Admin Create Top-3 Tournament Form
  const [showNewTournament, setShowNewTournament] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tPrize1, setTPrize1] = useState('🥇 120 نقطة + 5 نقاط سناب + وسام البطولة');
  const [tPrize2, setTPrize2] = useState('🥈 75 نقطة + 3 نقاط سناب');
  const [tPrize3, setTPrize3] = useState('🥉 40 نقطة + 2 نقطة سناب');

  // Create Chess Challenge Form
  const [showNewChallenge, setShowNewChallenge] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cKind, setCKind] = useState<'open_1v1' | 'ai_skill'>('open_1v1');
  const [cDiff, setCDiff] = useState<GameDifficulty>('medium');
  const [cTimeSec, setCTimeSec] = useState<number>(0);
  const [cRewardPts, setCRewardPts] = useState<number>(50);

  const fetchBoardRooms = useCallback(async () => {
    try {
      const res = await apiRequest<{ rooms: BoardRoomSnapshot[] }>('/api/board/rooms');
      onSetBoardRoomsList(res.rooms);
    } catch {
      // ignore transient error
    }
  }, [onSetBoardRoomsList]);

  useEffect(() => {
    if (tab === 'play' && playMode === 'online') {
      fetchBoardRooms();
    }
  }, [tab, playMode, fetchBoardRooms]);

  const sortedLeaderboard = useMemo(
    () => [...gameScores].sort((a, b) => b.totalPoints - a.totalPoints),
    [gameScores]
  );

  const handleRecordLocalChessResult = useCallback(
    async (won: boolean, score: number) => {
      try {
        if (won && activeSkillChallenge) {
          const chRes = await apiRequest<{
            challenge: ChessChallengeItem;
            alreadyCompleted?: boolean;
            gameScores?: GameScoreEntry[];
            snapCount?: number;
          }>(`/api/chess/challenges/${activeSkillChallenge.id}/complete`, {
            method: 'POST',
          });
          onChallengeUpdated(chRes.challenge);
          if (chRes.gameScores) onGameScoresUpdated(chRes.gameScores);
          if (typeof chRes.snapCount === 'number') onMeSnapUpdated(chRes.snapCount);
          onNotify?.(
            chRes.alreadyCompleted
              ? 'فزت مجدداً في تحدي المهارة!'
              : `مبروك! أكملت تحدي «${chRes.challenge.title}» وحصلت على ${chRes.challenge.rewardPoints} نقطة.`
          );
          setActiveSkillChallenge(null);
          return;
        }

        const res = await apiRequest<{
          gameScores: GameScoreEntry[];
          snapCount?: number;
        }>('/api/games/result', {
          method: 'POST',
          body: JSON.stringify({ game: 'chess', won, score }),
        });
        onGameScoresUpdated(res.gameScores);
        if (typeof res.snapCount === 'number') {
          onMeSnapUpdated(res.snapCount);
        }
        onNotify?.(
          won
            ? `تم تسجيل فوزك في الشطرنج (+${Math.max(12, Math.min(80, score))} نقطة و+1 سناب)`
            : 'تم تسجيل نتيجة المباراة في سجل الشطرنج'
        );
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'تعذر تسجيل النتيجة.');
      }
    },
    [
      activeSkillChallenge,
      onChallengeUpdated,
      onGameScoresUpdated,
      onMeSnapUpdated,
      onNotify,
    ]
  );

  const handleShareVictory = useCallback(
    async (text: string) => {
      try {
        const res = await apiRequest<{ post: PostItem }>('/api/posts', {
          method: 'POST',
          body: JSON.stringify({
            kind: 'post',
            mediaType: 'text-card',
            caption: text,
            bgTheme: 'emerald-coral',
            location: 'ساحة الشطرنج · inwhatgrap',
          }),
        });
        onSharedVictoryPost(res.post);
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'تعذر مشاركة الانتصار.');
      }
    },
    [onNotify, onSharedVictoryPost]
  );

  const handleCreateOnlineRoom = async () => {
    setBusyAction(true);
    try {
      const res = await apiRequest<{ room: BoardRoomSnapshot }>('/api/board/rooms', {
        method: 'POST',
        body: JSON.stringify({
          gameKind: 'chess',
          fillBots: roomFillBots,
          difficulty: roomDifficulty,
          chessTimeSec: roomTimeSec,
        }),
      });
      onSetActiveBoardRoom(res.room);
      setPlayMode('online');
      onNotify?.(`تم إنشاء غرفة الشطرنج · الرمز: ${res.room.code}`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر إنشاء الغرفة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleJoinOnlineRoom = async (opts: { code?: string; roomId?: string }) => {
    setBusyAction(true);
    try {
      const res = await apiRequest<{ room: BoardRoomSnapshot }>('/api/board/rooms/join', {
        method: 'POST',
        body: JSON.stringify(opts),
      });
      onSetActiveBoardRoom(res.room);
      setJoinCode('');
      setPlayMode('online');
      setTab('play');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر الانضمام للغرفة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleStartOnlineRoom = async () => {
    if (!activeBoardRoom) return;
    setBusyAction(true);
    try {
      const res = await apiRequest<{ room: BoardRoomSnapshot }>(
        `/api/board/rooms/${activeBoardRoom.id}/start`,
        { method: 'POST' }
      );
      onSetActiveBoardRoom(res.room);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر بدء المباراة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleRoomBots = async () => {
    if (!activeBoardRoom) return;
    setBusyAction(true);
    try {
      const res = await apiRequest<{ room: BoardRoomSnapshot }>(
        `/api/board/rooms/${activeBoardRoom.id}/config`,
        {
          method: 'POST',
          body: JSON.stringify({ fillBots: !activeBoardRoom.fillBots }),
        }
      );
      onSetActiveBoardRoom(res.room);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر تعديل إعدادات الغرفة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateRoomTime = async (chessTimeSec: number) => {
    if (!activeBoardRoom) return;
    setBusyAction(true);
    try {
      const res = await apiRequest<{ room: BoardRoomSnapshot }>(
        `/api/board/rooms/${activeBoardRoom.id}/config`,
        {
          method: 'POST',
          body: JSON.stringify({ chessTimeSec }),
        }
      );
      onSetActiveBoardRoom(res.room);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر تعديل وقت الغرفة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLeaveOnlineRoom = async () => {
    if (!activeBoardRoom) return;
    const roomId = activeBoardRoom.id;
    chessVoice.stopVoice();
    onSetActiveBoardRoom(null);
    try {
      await apiRequest(`/api/board/rooms/${roomId}/leave`, { method: 'POST' });
      fetchBoardRooms();
    } catch {
      // ignore
    }
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tTitle.trim().length < 3) return;
    setBusyAction(true);
    try {
      const res = await apiRequest<{ tournament: ChessTournament }>('/api/chess/tournaments', {
        method: 'POST',
        body: JSON.stringify({
          title: tTitle.trim(),
          description: tDesc.trim(),
          prizeFirst: tPrize1.trim(),
          prizeSecond: tPrize2.trim(),
          prizeThird: tPrize3.trim(),
        }),
      });
      onTournamentCreated(res.tournament);
      setTTitle('');
      setTDesc('');
      setShowNewTournament(false);
      onNotify?.('تم إطلاق مسابقة المراكز الأولى بنجاح!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر إنشاء المسابقة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleJoinTournament = async (tournamentId: string) => {
    setBusyAction(true);
    try {
      const res = await apiRequest<{ tournament: ChessTournament }>(
        `/api/chess/tournaments/${tournamentId}/join`,
        { method: 'POST' }
      );
      onTournamentUpdated(res.tournament);
      onNotify?.('تم انضمامك لمسابقة المراكز الأولى — كل فوز في الشطرنج يرفع رصيدك فيها!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر الانضمام للمسابقة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCompleteTournament = async (tournamentId: string) => {
    setBusyAction(true);
    try {
      const res = await apiRequest<{
        tournament: ChessTournament;
        gameScores: GameScoreEntry[];
      }>(`/api/chess/tournaments/${tournamentId}/complete`, { method: 'POST' });
      onTournamentUpdated(res.tournament);
      onGameScoresUpdated(res.gameScores);
      onNotify?.('تم تتويج أصحاب المراكز الثلاثة الأولى وتوزيع الجوائز!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر إنهاء المسابقة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteTournament = async (tournamentId: string) => {
    setBusyAction(true);
    try {
      await apiRequest(`/api/chess/tournaments/${tournamentId}`, { method: 'DELETE' });
      onTournamentDeleted(tournamentId);
      onNotify?.('تم حذف المسابقة');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر حذف المسابقة.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cTitle.trim().length < 3) return;
    setBusyAction(true);
    try {
      const res = await apiRequest<{ challenge: ChessChallengeItem }>('/api/chess/challenges', {
        method: 'POST',
        body: JSON.stringify({
          title: cTitle.trim(),
          description: cDesc.trim(),
          kind: cKind,
          difficulty: cDiff,
          timeControlSec: cTimeSec,
          rewardPoints: cRewardPts,
          rewardSnaps: cRewardPts >= 80 ? 2 : 1,
        }),
      });
      onChallengeCreated(res.challenge);
      setCTitle('');
      setCDesc('');
      setShowNewChallenge(false);
      onNotify?.('تم نشر تحدي الشطرنج بنجاح!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر نشر التحدي.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAcceptChallenge = async (challengeId: string) => {
    setBusyAction(true);
    try {
      const res = await apiRequest<{
        challenge: ChessChallengeItem;
        room: BoardRoomSnapshot;
      }>(`/api/chess/challenges/${challengeId}/accept`, { method: 'POST' });
      onChallengeUpdated(res.challenge);
      onSetActiveBoardRoom(res.room);
      setPlayMode('online');
      setTab('play');
      onNotify?.('تم قبول التحدي وبدأت مباراة الشطرنج 1v1 فوراً!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر قبول التحدي.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteChallenge = async (challengeId: string) => {
    setBusyAction(true);
    try {
      await apiRequest(`/api/chess/challenges/${challengeId}`, { method: 'DELETE' });
      onChallengeDeleted(challengeId);
      onNotify?.('تم حذف التحدي');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر حذف التحدي.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleResetLeaderboard = async () => {
    setBusyAction(true);
    try {
      const res = await apiRequest<{ gameScores: GameScoreEntry[] }>('/api/admin/games/reset', {
        method: 'POST',
      });
      onGameScoresUpdated(res.gameScores);
      onNotify?.('تم تصفير لوحة متصدري الشطرنج.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر تصفير اللوحة.');
    } finally {
      setBusyAction(false);
    }
  };

  const openTournamentsCount = chessTournaments.filter((t) => t.status === 'open').length;
  const openChallengesCount = chessChallenges.filter((c) => c.status !== 'completed').length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <audio ref={chessVoice.remoteAudioRef} autoPlay playsInline className="hidden" />
      {/* Header Banner & Primary Navigation Tabs */}
      <section className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold">ساحة الشطرنج · 1v1 والمسابقات</h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              تحديات فردية 1v1، مسابقات رسمية للمراكز الثلاثة الأولى، ومباريات فورية بوضع ملء الشاشة.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-zinc-800 rounded-2xl">
          <button
            type="button"
            onClick={() => setTab('play')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              tab === 'play'
                ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            <span>العب شطرنج</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('tournaments')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              tab === 'tournaments'
                ? 'bg-white dark:bg-zinc-900 text-amber-600 dark:text-amber-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span className="tabular-nums">مسابقات المراكز الأولى ({openTournamentsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('challenges')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              tab === 'challenges'
                ? 'bg-white dark:bg-zinc-900 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span className="tabular-nums">تحديات الشطرنج ({openChallengesCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('leaderboard')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              tab === 'leaderboard'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>المتصدرون</span>
          </button>
        </div>
      </section>

      {/* TAB 1: CHESS ARENA (INSTANT + ONLINE 1v1) */}
      {tab === 'play' && (
        <div className="space-y-5">
          {/* Play Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-3">
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => setPlayMode('instant')}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  playMode === 'instant'
                    ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                <Bot className="w-4 h-4" />
                <span>لعب فوري (AI أو صديق على نفس الجهاز)</span>
              </button>
              <button
                type="button"
                onClick={() => setPlayMode('online')}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  playMode === 'online'
                    ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                <Wifi className="w-4 h-4" />
                <span>غرف 1v1 أونلاين</span>
              </button>
            </div>

            {openTournamentsCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('tournaments')}
                className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1.5 px-2"
              >
                <Trophy className="w-4 h-4" />
                <span>انتصاراتك تُحسب تلقائياً في مسابقات المراكز الأولى المفتوحة</span>
              </button>
            )}
          </div>

          {activeSkillChallenge && playMode === 'instant' && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <Swords className="w-4 h-4" />
                  <span>تحدي المهارة النشط: {activeSkillChallenge.title}</span>
                </p>
                <p className="text-amber-700 dark:text-amber-400 mt-0.5 tabular-nums">
                  فُز بمباراة ضد الذكاء الاصطناعي لحصد +{activeSkillChallenge.rewardPoints} نقطة و+{activeSkillChallenge.rewardSnaps} سناب.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSkillChallenge(null)}
                className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 text-xs font-semibold text-amber-800 dark:text-amber-300"
              >
                إلغاء تتبع التحدي
              </button>
            </div>
          )}

          {playMode === 'instant' ? (
            <ChessArena
              me={me}
              onlineRoom={null}
              onSendBoardWs={onSendBoardWs}
              onSwitchToOnlineMode={() => setPlayMode('online')}
              onRecordLocalResult={handleRecordLocalChessResult}
              onShareVictory={handleShareVictory}
            />
          ) : activeBoardRoom ? (
            <div className="space-y-4">
              {/* Online Room Header & Lobby */}
              <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-bold flex items-center gap-2">
                      <Wifi className="w-4 h-4 text-emerald-500" />
                      <span>غرفة شطرنج 1v1</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeBoardRoom.code).catch(() => {});
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1800);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-extrabold tracking-widest flex items-center gap-1.5 tabular-nums"
                      title="نسخ رمز الغرفة"
                    >
                      <span>{activeBoardRoom.code}</span>
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    <span className="text-xs text-slate-500 dark:text-zinc-400">
                      المستوى: {DIFF_LABELS[activeBoardRoom.difficulty]} ·{' '}
                      {formatTimeControlLabel(activeBoardRoom.chessTimeSec)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={chessVoice.micBusy}
                      onClick={chessVoice.toggleMic}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                        chessVoice.micEnabled
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                          : 'border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      {chessVoice.micBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : chessVoice.micEnabled ? (
                        <Mic className="w-4 h-4 animate-pulse" />
                      ) : (
                        <MicOff className="w-4 h-4" />
                      )}
                      <span>{chessVoice.micEnabled ? 'المايك مفتوح' : 'فتح المايك'}</span>
                    </button>

                    {(chessVoice.hasOpponent || chessVoice.opponentMicOpen) && (
                      <button
                        type="button"
                        onClick={chessVoice.toggleSpeakerMute}
                        className={`p-2 rounded-xl border text-xs font-semibold transition ${
                          chessVoice.speakerMuted
                            ? 'border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30'
                            : 'border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                        }`}
                        title={chessVoice.speakerMuted ? 'تشغيل صوت الصديق' : 'كتم صوت الصديق'}
                        aria-label={chessVoice.speakerMuted ? 'تشغيل صوت الصديق' : 'كتم صوت الصديق'}
                      >
                        {chessVoice.speakerMuted ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    )}

                    {activeBoardRoom.hostUserId === me.id &&
                      activeBoardRoom.status !== 'playing' && (
                        <>
                          <select
                            disabled={busyAction}
                            value={
                              [0, 180, 300, 600, 900, 1800, 3600].includes(activeBoardRoom.chessTimeSec)
                                ? String(activeBoardRoom.chessTimeSec)
                                : '0'
                            }
                            onChange={(e) => handleUpdateRoomTime(Number(e.target.value))}
                            className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs font-semibold"
                            title="تغيير مؤقت الغرفة"
                          >
                            <option value="0">وقت مفتوح (بدون مؤقت)</option>
                            <option value="180">3 دقائق</option>
                            <option value="300">5 دقائق</option>
                            <option value="600">10 دقائق</option>
                            <option value="900">15 دقيقة</option>
                            <option value="1800">30 دقيقة</option>
                            <option value="3600">60 دقيقة</option>
                          </select>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={handleToggleRoomBots}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-zinc-800"
                          >
                            {activeBoardRoom.fillBots ? 'إلغاء البوت' : 'إضافة بوت للمقعد 2'}
                          </button>
                          <button
                            type="button"
                            disabled={busyAction || activeBoardRoom.seats.length < 2}
                            onClick={handleStartOnlineRoom}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Play className="w-4 h-4" />
                            <span>
                              {activeBoardRoom.status === 'finished' ? 'مباراة جديدة' : 'بدء المباراة'}
                            </span>
                          </button>
                        </>
                      )}
                    <button
                      type="button"
                      onClick={handleLeaveOnlineRoom}
                      className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>مغادرة</span>
                    </button>
                  </div>
                </div>

                {chessVoice.micError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl px-3 py-2">
                    {chessVoice.micError}
                  </p>
                )}

                {chessVoice.autoplayBlocked && (
                  <div className="flex items-center justify-between gap-2 text-xs bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
                    <span className="text-amber-800 dark:text-amber-300 font-semibold">
                      صديقك يتحدث الآن — اضغط لتشغيل الصوت في متصفحك
                    </span>
                    <button
                      type="button"
                      onClick={chessVoice.resumeBlockedAudio}
                      className="px-3 py-1 rounded-lg bg-amber-500 text-zinc-950 font-bold"
                    >
                      تشغيل الصوت
                    </button>
                  </div>
                )}

                {/* Seats Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[0, 1].map((slot) => {
                    const seat = activeBoardRoom.seats.find((s) => s.slot === slot);
                    const seatMicOpen = Boolean(
                      seat?.userId &&
                        !seat.isBot &&
                        ((activeBoardRoom.voiceUserIds || []).includes(seat.userId) ||
                          (seat.userId === me.id && chessVoice.micEnabled))
                    );
                    return (
                      <div
                        key={slot}
                        className="p-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/50 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-bold shrink-0 ${
                              slot === 0
                                ? 'bg-white text-slate-900 border-slate-300'
                                : 'bg-zinc-900 text-white border-zinc-700'
                            }`}
                          >
                            {slot === 0 ? '♔' : '♚'}
                          </span>
                          {seat ? (
                            <>
                              <Avatar src={seat.avatarUrl} name={seat.name} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-bold truncate">{seat.name}</p>
                                  {seatMicOpen && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                                      <Mic className="w-3 h-3 animate-pulse" />
                                      <span>المايك مفتوح</span>
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {slot === 0 ? 'القطع البيضاء' : 'القطع السوداء'}
                                  {seat.isBot ? ' · ذكاء اصطناعي' : ''}
                                </p>
                              </div>
                            </>
                          ) : (
                            <p className="text-xs text-slate-400">بانتظار انضمام منافس برمز الغرفة...</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {activeBoardRoom.status !== 'lobby' && (
                <ChessArena
                  me={me}
                  onlineRoom={activeBoardRoom}
                  voiceControls={chessVoice}
                  onSendBoardWs={onSendBoardWs}
                  onLeaveOnlineRoom={handleLeaveOnlineRoom}
                  onRecordLocalResult={handleRecordLocalChessResult}
                  onShareVictory={handleShareVictory}
                />
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Create Room Card */}
              <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-600" />
                  <span>إنشاء غرفة شطرنج 1v1 أونلاين</span>
                </h2>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1.5">
                      مؤقت المباراة (الافتراضي مفتوح لتلعبوا براحتكم)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[0, 300, 600, 900, 1800].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => {
                            setCustomRoomTimeMode(false);
                            setRoomTimeSec(sec);
                          }}
                          className={`py-2 px-1.5 rounded-xl text-xs font-bold border transition ${
                            !customRoomTimeMode && roomTimeSec === sec
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400'
                          }`}
                        >
                          {formatTimeControlLabel(sec)}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setCustomRoomTimeMode(true);
                          const mins = Math.max(1, Math.min(120, customRoomMinutes || 20));
                          setCustomRoomMinutes(mins);
                          setRoomTimeSec(mins * 60);
                        }}
                        className={`py-2 px-1.5 rounded-xl text-xs font-bold border transition ${
                          customRoomTimeMode
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400'
                        }`}
                      >
                        وقت مخصص
                      </button>
                    </div>
                    {customRoomTimeMode && (
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        <span className="text-slate-500 dark:text-zinc-400 font-semibold">
                          حدد الدقائق (1 - 120):
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={customRoomMinutes}
                          onChange={(e) => {
                            const mins = Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 1)));
                            setCustomRoomMinutes(mins);
                            setRoomTimeSec(mins * 60);
                          }}
                          className="w-20 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-center font-bold tabular-nums"
                        />
                        <span className="font-semibold">دقيقة</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1.5">
                      مستوى البوت (إن فُعّل)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['easy', 'medium', 'hard'] as GameDifficulty[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setRoomDifficulty(d)}
                          className={`py-2 rounded-xl text-xs font-bold border transition ${
                            roomDifficulty === d
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400'
                          }`}
                        >
                          {DIFF_LABELS[d]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={roomFillBots}
                      onChange={(e) => setRoomFillBots(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>ملء المقعد الثاني ببوت إلى أن ينضم صديق</span>
                  </label>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleCreateOnlineRoom}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {busyAction ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Gamepad2 className="w-4 h-4" />
                    )}
                    <span>إنشاء غرفة شطرنج وإصدار الرمز</span>
                  </button>
                </div>
              </div>

              {/* Join Room & Open Rooms List */}
              <div className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-600" />
                    <span>انضم لغرفة قائمة أو أدخل الرمز</span>
                  </h2>
                  <button
                    type="button"
                    onClick={fetchBoardRooms}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-zinc-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>تحديث</span>
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinCode.trim().length >= 4) handleJoinOnlineRoom({ code: joinCode.trim() });
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="أدخل رمز الغرفة (4 أحرف)..."
                    dir="ltr"
                    className="flex-1 h-11 px-4 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm font-bold tracking-widest text-center uppercase"
                  />
                  <button
                    type="submit"
                    disabled={busyAction || joinCode.trim().length < 4}
                    className="min-h-[44px] px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold disabled:opacity-40"
                  >
                    انضمام
                  </button>
                </form>

                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
                  <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                    الغرف المفتوحة حالياً ({boardRoomsList.length})
                  </p>
                  {boardRoomsList.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      لا توجد غرف مفتوحة الآن — أنشئ غرفة جديدة أو اطرح تحدي 1v1 في تبويب التحديات!
                    </p>
                  ) : (
                    boardRoomsList.map((r) => {
                      const host = users.find((u) => u.id === r.hostUserId);
                      const humanCount = r.seats.filter((s) => !s.isBot).length;
                      return (
                        <div
                          key={r.id}
                          className="p-3.5 rounded-2xl border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              src={host?.avatarUrl}
                              name={host?.fullName || 'لاعب'}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">
                                غرفة {host?.fullName || 'مضيف'} ·{' '}
                                <span dir="ltr" className="tabular-nums">
                                  {r.code}
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                {humanCount}/2 لاعبين · {formatTimeControlLabel(r.chessTimeSec)} ·{' '}
                                {DIFF_LABELS[r.difficulty]}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleJoinOnlineRoom({ roomId: r.id })}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
                          >
                            دخول 1v1
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TOP-3 COMPETITIONS (مسابقات المراكز الأولى) */}
      {tab === 'tournaments' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>مسابقات المراكز الثلاثة الأولى في الشطرنج</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                انضم إلى أي مسابقة مفتوحة وكل فوز أو مباراة شطرنج يضيف لرصيدك حتى لحظة تتويج الأوائل.
              </p>
            </div>
            {isAdminOrAssistant(me) && (
              <button
                type="button"
                onClick={() => setShowNewTournament((v) => !v)}
                className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>إطلاق مسابقة مراكز أولى</span>
              </button>
            )}
          </div>

          {isAdminOrAssistant(me) && showNewTournament && (
            <form
              onSubmit={handleCreateTournament}
              className="bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-800 rounded-3xl p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-amber-700 dark:text-amber-300">
                إنشاء مسابقة رسمية جديدة للمراكز الثلاثة الأولى
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">اسم المسابقة</label>
                  <input
                    type="text"
                    required
                    value={tTitle}
                    onChange={(e) => setTTitle(e.target.value)}
                    placeholder="مثال: بطولة أوائل الشطرنج الأسبوعية"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">الوصف والشروط</label>
                  <input
                    type="text"
                    value={tDesc}
                    onChange={(e) => setTDesc(e.target.value)}
                    placeholder="تُحسب نقاط جميع مبارياتك أثناء فتح المسابقة"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">جائزة المركز الأول 🥇</label>
                  <input
                    type="text"
                    value={tPrize1}
                    onChange={(e) => setTPrize1(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">جائزة المركز الثاني 🥈</label>
                  <input
                    type="text"
                    value={tPrize2}
                    onChange={(e) => setTPrize2(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">جائزة المركز الثالث 🥉</label>
                  <input
                    type="text"
                    value={tPrize3}
                    onChange={(e) => setTPrize3(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewTournament(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={busyAction || tTitle.trim().length < 3}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  نشر المسابقة
                </button>
              </div>
            </form>
          )}

          {chessTournaments.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
              لا توجد مسابقات شطرنج حالياً.
            </div>
          ) : (
            <div className="space-y-5">
              {chessTournaments.map((t) => {
                const isJoined = t.participantIds.includes(me.id);
                const myTournamentPts = t.scoresByUser[me.id] || 0;
                const rankedParticipantIds = [...t.participantIds].sort(
                  (a, b) => (t.scoresByUser[b] || 0) - (t.scoresByUser[a] || 0)
                );

                const podiumSlots: Array<{
                  rank: 1 | 2 | 3;
                  medal: string;
                  label: string;
                  prize: string;
                  accent: string;
                }> = [
                  {
                    rank: 1,
                    medal: '🥇',
                    label: 'المركز الأول',
                    prize: t.prizeFirst,
                    accent:
                      'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/25',
                  },
                  {
                    rank: 2,
                    medal: '🥈',
                    label: 'المركز الثاني',
                    prize: t.prizeSecond,
                    accent:
                      'border-slate-300 dark:border-zinc-700 bg-slate-50/80 dark:bg-zinc-800/40',
                  },
                  {
                    rank: 3,
                    medal: '🥉',
                    label: 'المركز الثالث',
                    prize: t.prizeThird,
                    accent:
                      'border-orange-300 dark:border-orange-800 bg-orange-50/60 dark:bg-orange-950/20',
                  },
                ];

                return (
                  <article
                    key={t.id}
                    className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold">{t.title}</h3>
                          <span className="text-xs text-slate-400">·</span>
                          <span
                            className={`text-xs font-bold ${
                              t.status === 'open'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {t.status === 'open' ? 'مفتوحة للمنافسة' : 'انتهت · تم تتويج الأوائل'}
                          </span>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                            {t.participantIds.length} مشارك
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                          {t.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {t.status === 'open' && !isJoined && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleJoinTournament(t.id)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            انضم للمسابقة
                          </button>
                        )}
                        {t.status === 'open' && isJoined && (
                          <button
                            type="button"
                            onClick={() => setTab('play')}
                            className="px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold"
                          >
                            مشارك · نقاطك {myTournamentPts} · العب الآن
                          </button>
                        )}
                        {isAdminOrAssistant(me) && t.status === 'open' && (
                          <button
                            type="button"
                            disabled={busyAction || t.participantIds.length === 0}
                            onClick={() => handleCompleteTournament(t.id)}
                            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold disabled:opacity-50"
                          >
                            تتويج المراكز الأولى الآن
                          </button>
                        )}
                        {isAdminOrAssistant(me) && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleDeleteTournament(t.id)}
                            className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="حذف المسابقة"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Top-3 Podium Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {podiumSlots.map((slot) => {
                        const officialWinner = t.winners?.find((w) => w.rank === slot.rank);
                        const liveUid =
                          officialWinner?.userId || rankedParticipantIds[slot.rank - 1];
                        const holder = liveUid ? users.find((u) => u.id === liveUid) : undefined;
                        const holderPts = officialWinner
                          ? officialWinner.points
                          : liveUid
                            ? t.scoresByUser[liveUid] || 0
                            : 0;

                        return (
                          <div
                            key={slot.rank}
                            className={`p-4 rounded-2xl border space-y-2.5 ${slot.accent}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold flex items-center gap-1.5">
                                <span>{slot.medal}</span>
                                <span>{slot.label}</span>
                              </span>
                              {holder && (
                                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                  {holderPts} نقطة
                                </span>
                              )}
                            </div>

                            {holder ? (
                              <button
                                type="button"
                                onClick={() => onOpenProfile(holder.id)}
                                className="flex items-center gap-2.5 w-full text-right hover:opacity-85 transition"
                              >
                                <Avatar
                                  src={holder.avatarUrl}
                                  name={holder.fullName}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold truncate flex items-center gap-1">
                                    <span className="truncate">{holder.fullName}</span>
                                    <UserBadges
                                      isVerified={holder.isVerified}
                                      isAdmin={holder.role === 'admin'}
                                      isAssistantAdmin={holder.role === 'assistant_admin'}
                                    />
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                    {t.status === 'completed' ? 'فائز رسمي' : 'متصدر مؤقت'}
                                  </p>
                                </div>
                              </button>
                            ) : (
                              <p className="text-xs text-slate-500 dark:text-zinc-400">
                                بانتظار متنافس على هذا المركز
                              </p>
                            )}

                            <p className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 pt-1 border-t border-black/5 dark:border-white/5">
                              الجائزة: {officialWinner?.rewardLabel || slot.prize}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* All Participants Mini Standings */}
                    {rankedParticipantIds.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800">
                        <p className="text-[11px] font-bold text-slate-500 dark:text-zinc-400 mb-2">
                          ترتيب المشاركين في المسابقة ({rankedParticipantIds.length})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {rankedParticipantIds.slice(0, 9).map((uid, idx) => {
                            const u = users.find((x) => x.id === uid);
                            if (!u) return null;
                            return (
                              <button
                                key={uid}
                                type="button"
                                onClick={() => onOpenProfile(uid)}
                                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800/50 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-2 text-xs transition"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span className="font-extrabold text-slate-400 tabular-nums w-4">
                                    #{idx + 1}
                                  </span>
                                  <Avatar src={u.avatarUrl} name={u.fullName} size="xs" />
                                  <span className="font-semibold truncate">{u.fullName}</span>
                                </span>
                                <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                                  {t.scoresByUser[uid] || 0} ن
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CHESS CHALLENGES (تحديات الشطرنج 1v1 والمهارة) */}
      {tab === 'challenges' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Swords className="w-4 h-4 text-rose-600" />
                <span>تحديات الشطرنج المباشرة (1v1 وتحديات المهارة)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                اطرح تحدي 1v1 مفتوحاً لأي منافس أو اقبل تحدياً قائماً لفتح مباراة شطرنج فورية.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewChallenge((v) => !v)}
              className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء تحدي شطرنج</span>
            </button>
          </div>

          {showNewChallenge && (
            <form
              onSubmit={handleCreateChallenge}
              className="bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-900 rounded-3xl p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">
                تحدي شطرنج جديد
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">عنوان التحدي</label>
                  <input
                    type="text"
                    required
                    value={cTitle}
                    onChange={(e) => setCTitle(e.target.value)}
                    placeholder="مثال: من يواجهني في مباراة 5 دقائق؟"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">وصف قصير (اختياري)</label>
                  <input
                    type="text"
                    value={cDesc}
                    onChange={(e) => setCDesc(e.target.value)}
                    placeholder="تحدي سريع للفوز بالنقاط..."
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">وقت المباراة</label>
                  <select
                    value={cTimeSec}
                    onChange={(e) => setCTimeSec(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  >
                    <option value={0}>بدون مؤقت (وقت مفتوح)</option>
                    <option value={180}>3 دقائق (بليتز)</option>
                    <option value={300}>5 دقائق</option>
                    <option value={600}>10 دقائق</option>
                    <option value={900}>15 دقيقة</option>
                    <option value={1800}>30 دقيقة</option>
                    <option value={3600}>60 دقيقة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">المستوى</label>
                  <select
                    value={cDiff}
                    onChange={(e) => setCDiff(e.target.value as GameDifficulty)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  >
                    <option value="easy">سهل</option>
                    <option value="medium">متوسط</option>
                    <option value="hard">صعب</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">مكافأة الفوز (نقاط)</label>
                  <input
                    type="number"
                    min={15}
                    max={250}
                    value={cRewardPts}
                    onChange={(e) => setCRewardPts(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs tabular-nums"
                  />
                </div>
              </div>

              {isAdminOrAssistant(me) && (
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                    <input
                      type="radio"
                      name="cKind"
                      checked={cKind === 'open_1v1'}
                      onChange={() => setCKind('open_1v1')}
                    />
                    <span>تحدي 1v1 مفتوح بين الأعضاء</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                    <input
                      type="radio"
                      name="cKind"
                      checked={cKind === 'ai_skill'}
                      onChange={() => setCKind('ai_skill')}
                    />
                    <span>تحدي مهارة ضد الذكاء الاصطناعي</span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewChallenge(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={busyAction || cTitle.trim().length < 3}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  نشر التحدي الآن
                </button>
              </div>
            </form>
          )}

          {chessChallenges.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
              لا توجد تحديات شطرنج حالياً. أنشئ أول تحدٍ لتحدي أصدقائك!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {chessChallenges.map((ch) => {
                const creator = users.find((u) => u.id === ch.creatorId);
                const winner = ch.winnerUserId
                  ? users.find((u) => u.id === ch.winnerUserId)
                  : undefined;
                const iCompletedSkill =
                  ch.kind === 'ai_skill' && ch.completedByUserIds.includes(me.id);
                const isMyOpen1v1 = ch.kind === 'open_1v1' && ch.creatorId === me.id;
                const isParticipantActive =
                  ch.status === 'active' &&
                  (ch.creatorId === me.id || ch.acceptedByUserId === me.id) &&
                  Boolean(ch.roomId);

                return (
                  <article
                    key={ch.id}
                    className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={creator?.avatarUrl}
                            name={creator?.fullName || 'عضو'}
                            size="sm"
                            onClick={() => creator && onOpenProfile(creator.id)}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">
                              {creator?.fullName || 'عضو'}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {ch.kind === 'ai_skill' ? 'تحدي مهارة AI' : 'تحدي 1v1 مفتوح'} ·{' '}
                              {formatRelativeTime(ch.createdAt)}
                            </p>
                          </div>
                        </div>

                        {(isAdminOrAssistant(me) || ch.creatorId === me.id) && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleDeleteChallenge(ch.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                            title="حذف التحدي"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-bold">{ch.title}</h3>
                        <p className="text-xs text-slate-600 dark:text-zinc-300 mt-1 leading-relaxed">
                          {ch.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-emerald-600" />
                          {formatTimeControlLabel(ch.timeControlSec)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>المستوى: {DIFF_LABELS[ch.difficulty]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          المكافأة: +{ch.rewardPoints} نقطة · +{ch.rewardSnaps} سناب
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                      {ch.kind === 'open_1v1' ? (
                        ch.status === 'completed' ? (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            مكتمل {winner ? `· الفائز: ${winner.fullName}` : ''}
                          </span>
                        ) : isParticipantActive ? (
                          <button
                            type="button"
                            onClick={() => handleJoinOnlineRoom({ roomId: ch.roomId! })}
                            className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            العودة لمباراة التحدي ({ch.roomCode})
                          </button>
                        ) : ch.status === 'active' ? (
                          <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                            المباراة جارية حالياً بين اللاعبين
                          </span>
                        ) : isMyOpen1v1 ? (
                          <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                            بانتظار منافس يقبل تحديك...
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => handleAcceptChallenge(ch.id)}
                            className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Swords className="w-4 h-4" />
                            <span>قبول التحدي وبدء 1v1</span>
                          </button>
                        )
                      ) : iCompletedSkill ? (
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                          <Check className="w-4 h-4" />
                          <span>أكملت هذا التحدي وحصدت المكافأة</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSkillChallenge(ch);
                            setPlayMode('instant');
                            setTab('play');
                            onNotify?.(
                              `تم تفعيل «${ch.title}» — فُز في اللعب الفوري ضد الذكاء الاصطناعي لحصد المكافأة!`
                            );
                          }}
                          className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>ابدأ تحدي المهارة الآن</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CHESS LEADERBOARD */}
      {tab === 'leaderboard' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>لوحة متصدري الشطرنج</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                ترتيب الأعضاء حسب نقاط الشطرنج ومرات الفوز وسلاسل الانتصارات.
              </p>
            </div>
            {isAdminOrAssistant(me) && (
              <button
                type="button"
                disabled={busyAction}
                onClick={handleResetLeaderboard}
                className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تصفير لوحة المتصدرين</span>
              </button>
            )}
          </div>

          {sortedLeaderboard.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
              لا توجد نتائج مسجلة بعد — ابدأ أول مباراة شطرنج لتتصدر القائمة!
            </div>
          ) : (
            <>
              {/* Top 3 Podium */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {sortedLeaderboard.slice(0, 3).map((entry, idx) => {
                  const u = users.find((x) => x.id === entry.userId);
                  if (!u) return null;
                  const medals = ['🥇 المركز الأول', '🥈 المركز الثاني', '🥉 المركز الثالث'];
                  return (
                    <button
                      key={entry.userId}
                      type="button"
                      onClick={() => onOpenProfile(u.id)}
                      className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-amber-500 rounded-3xl p-5 text-right flex items-center gap-3.5 transition"
                    >
                      <Avatar src={u.avatarUrl} name={u.fullName} size="lg" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
                          {medals[idx]}
                        </p>
                        <p className="text-sm font-bold truncate flex items-center gap-1 mt-0.5">
                          <span className="truncate">{u.fullName}</span>
                          <UserBadges
                            isVerified={u.isVerified}
                            isAdmin={u.role === 'admin'}
                            isAssistantAdmin={u.role === 'assistant_admin'}
                          />
                        </p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-1">
                          {entry.totalPoints} نقطة · {entry.chessWins} فوز ·{' '}
                          <Flame className="w-3 h-3 inline text-amber-500" /> {entry.winStreak} متتالي
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Full Table */}
              <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl overflow-hidden">
                <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {sortedLeaderboard.map((entry, idx) => {
                    const u = users.find((x) => x.id === entry.userId);
                    if (!u) return null;
                    return (
                      <div
                        key={entry.userId}
                        className="px-5 py-3.5 flex items-center justify-between gap-4"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProfile(u.id)}
                          className="flex items-center gap-3 min-w-0 text-right hover:underline"
                        >
                          <span className="w-7 text-xs font-extrabold text-slate-400 tabular-nums">
                            #{idx + 1}
                          </span>
                          <Avatar src={u.avatarUrl} name={u.fullName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate flex items-center gap-1">
                              <span className="truncate">{u.fullName}</span>
                              <UserBadges
                                isVerified={u.isVerified}
                                isAdmin={u.role === 'admin'}
                                isAssistantAdmin={u.role === 'assistant_admin'}
                              />
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400" dir="ltr">
                              @{u.username}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
                          <span className="text-slate-600 dark:text-zinc-300">
                            {entry.chessWins} فوز
                          </span>
                          <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                            {entry.totalPoints} نقطة
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
