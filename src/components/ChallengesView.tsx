import React, { useState } from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  Crown,
  Gift,
  Heart,
  Loader2,
  Lock,
  Plus,
  Send,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  ChallengeEntry,
  ChallengeItem,
  ChallengeMediaRequirement,
  User,
} from '../types';
import { apiRequest, formatRelativeTime, isAdminOrAssistant, uploadMediaFile } from '../utils/api';
import { Avatar, UserBadges } from './Avatar';
import { ImageLightboxModal } from './ImageLightboxModal';

interface ChallengesViewProps {
  me: User;
  users: User[];
  challenges: ChallengeItem[];
  onChallengeCreated: (challenge: ChallengeItem) => void;
  onChallengeUpdated: (challenge: ChallengeItem) => void;
  onChallengeDeleted: (challengeId: string) => void;
  onOpenProfile: (userId: string) => void;
  onMeSnapUpdated?: (snapCount: number) => void;
  onNotify?: (msg: string) => void;
}

const REQUIREMENT_LABEL: Record<ChallengeMediaRequirement, string> = {
  any: 'صورة أو فيديو أو نص',
  image: 'صورة مطلوبة',
  video: 'فيديو مطلوب',
  text: 'مشاركة نصية أو إبداعية',
};

export const ChallengesView: React.FC<ChallengesViewProps> = ({
  me,
  users,
  challenges,
  onChallengeCreated,
  onChallengeUpdated,
  onChallengeDeleted,
  onOpenProfile,
  onMeSnapUpdated,
  onNotify,
}) => {
  const isAdmin = isAdminOrAssistant(me);

  const [filter, setFilter] = useState<'all' | 'open' | 'completed'>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Admin Create Challenge State
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrize, setNewPrize] = useState('');
  const [newRequirement, setNewRequirement] = useState<ChallengeMediaRequirement>('any');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Per-challenge Entry Draft State
  const [activeJoinId, setActiveJoinId] = useState<string | null>(null);
  const [entryCaption, setEntryCaption] = useState('');
  const [entryMediaUrl, setEntryMediaUrl] = useState('');
  const [entryMediaType, setEntryMediaType] = useState<'text' | 'image' | 'video'>('text');
  const [uploadingEntry, setUploadingEntry] = useState(false);
  const [submittingEntry, setSubmittingEntry] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  // Admin Winner Selection Modal
  const [winnerTarget, setWinnerTarget] = useState<{
    challenge: ChallengeItem;
    entry: ChallengeEntry;
    author: User | undefined;
  } | null>(null);
  const [winnerNote, setWinnerNote] = useState('');
  const [bonusSnaps, setBonusSnaps] = useState<number>(20);
  const [declaringWinner, setDeclaringWinner] = useState(false);
  const [winnerError, setWinnerError] = useState<string | null>(null);

  const [zoomImage, setZoomImage] = useState<{ src: string; caption?: string } | null>(null);

  const filteredChallenges = challenges.filter((c) => {
    if (filter === 'open') return c.status === 'open';
    if (filter === 'completed') return c.status === 'completed';
    return true;
  });

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await apiRequest<{ challenge: ChallengeItem }>('/api/challenges', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDesc.trim(),
          prize: newPrize.trim(),
          mediaRequirement: newRequirement,
        }),
      });
      onChallengeCreated(res.challenge);
      setNewTitle('');
      setNewDesc('');
      setNewPrize('');
      setNewRequirement('any');
      setShowCreateModal(false);
      onNotify?.('تم نشر التحدي الجديد للجميع');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'تعذر إنشاء التحدي.');
    } finally {
      setCreating(false);
    }
  };

  const handleUploadEntryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEntryError(null);
    setUploadingEntry(true);
    try {
      const uploaded = await uploadMediaFile(file);
      if (uploaded.mediaType === 'audio') {
        throw new Error('يرجى اختيار صورة أو فيديو للمشاركة في التحدي.');
      }
      setEntryMediaUrl(uploaded.url);
      setEntryMediaType(uploaded.mediaType);
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'فشل رفع الملف.');
    } finally {
      setUploadingEntry(false);
    }
  };

  const handleSubmitEntry = async (e: React.FormEvent, challengeId: string) => {
    e.preventDefault();
    setEntryError(null);
    setSubmittingEntry(true);
    try {
      const res = await apiRequest<{ challenge: ChallengeItem; snapCount?: number }>(
        `/api/challenges/${challengeId}/entries`,
        {
          method: 'POST',
          body: JSON.stringify({
            caption: entryCaption.trim(),
            mediaUrl: entryMediaUrl,
            mediaType: entryMediaUrl ? entryMediaType : 'text',
          }),
        }
      );
      onChallengeUpdated(res.challenge);
      if (typeof res.snapCount === 'number') {
        onMeSnapUpdated?.(res.snapCount);
      }
      setActiveJoinId(null);
      setEntryCaption('');
      setEntryMediaUrl('');
      setEntryMediaType('text');
      onNotify?.('تمت مشاركتك في التحدي بنجاح');
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'تعذر إرسال المشاركة.');
    } finally {
      setSubmittingEntry(false);
    }
  };

  const handleToggleLike = async (challengeId: string, entryId: string) => {
    try {
      const res = await apiRequest<{ challenge: ChallengeItem }>(
        `/api/challenges/${challengeId}/entries/${entryId}/like`,
        { method: 'POST' }
      );
      onChallengeUpdated(res.challenge);
    } catch {
      // ignore transient error
    }
  };

  const handleDeleteEntry = async (challengeId: string, entryId: string) => {
    try {
      const res = await apiRequest<{ challenge: ChallengeItem }>(
        `/api/challenges/${challengeId}/entries/${entryId}`,
        { method: 'DELETE' }
      );
      onChallengeUpdated(res.challenge);
      onNotify?.('تم حذف المشاركة');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر حذف المشاركة.');
    }
  };

  const handleToggleStatus = async (challenge: ChallengeItem) => {
    const nextStatus = challenge.status === 'open' ? 'completed' : 'open';
    try {
      const res = await apiRequest<{ challenge: ChallengeItem }>(
        `/api/challenges/${challenge.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      onChallengeUpdated(res.challenge);
      onNotify?.(nextStatus === 'completed' ? 'تم إغلاق التحدي' : 'تمت إعادة فتح التحدي للمشاركة');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر تحديث حالة التحدي.');
    }
  };

  const handleDeleteChallenge = async (challengeId: string) => {
    try {
      await apiRequest(`/api/challenges/${challengeId}`, { method: 'DELETE' });
      onChallengeDeleted(challengeId);
      onNotify?.('تم حذف التحدي');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر حذف التحدي.');
    }
  };

  const handleConfirmWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!winnerTarget || declaringWinner) return;
    setWinnerError(null);
    setDeclaringWinner(true);
    try {
      const res = await apiRequest<{ challenge: ChallengeItem }>(
        `/api/challenges/${winnerTarget.challenge.id}/winner`,
        {
          method: 'POST',
          body: JSON.stringify({
            entryId: winnerTarget.entry.id,
            winnerNote: winnerNote.trim(),
            bonusSnaps,
          }),
        }
      );
      onChallengeUpdated(res.challenge);
      setWinnerTarget(null);
      setWinnerNote('');
      onNotify?.(
        `تم إعلان ${winnerTarget.author?.fullName || 'الفائز'} فائزاً بالتحدي!`
      );
    } catch (err) {
      setWinnerError(err instanceof Error ? err.message : 'تعذر اعتماد الفائز.');
    } finally {
      setDeclaringWinner(false);
    }
  };

  const openCount = challenges.filter((c) => c.status === 'open').length;
  const completedCount = challenges.filter((c) => c.status === 'completed').length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Header & Primary Admin Action */}
      <section className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold">التحديات والمسابقات</h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {openCount} تحدٍ مفتوح · {completedCount} تحدٍ مكتمل · شارك بإبداعك ليفوز الأفضل
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition ${
                filter === 'all'
                  ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              الكل ({challenges.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('open')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition ${
                filter === 'open'
                  ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              المفتوحة ({openCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('completed')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition ${
                filter === 'completed'
                  ? 'bg-white dark:bg-zinc-900 text-amber-600 dark:text-amber-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              الفائزون ({completedCount})
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setShowCreateModal(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 transition shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء تحدي جديد</span>
            </button>
          )}
        </div>
      </section>

      {/* Challenges Stream */}
      {filteredChallenges.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-10 text-center space-y-3">
          <Trophy className="w-10 h-10 text-amber-500 mx-auto opacity-80" />
          <h2 className="text-base font-bold">لا توجد تحديات في هذا القسم حالياً</h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
            {isAdmin
              ? 'بصفتك المدير يمكنك إطلاق أول تحدي للمجتمع وتحديد الجائزة واختيار الفائز من بين المشاركين.'
              : 'سيقوم الحساب الرسمي بإطلاق تحديات ومسابقات جديدة قريباً لتشارك فيها وتنافس على الفوز.'}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء تحدي الآن</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {filteredChallenges.map((challenge) => {
            const creator = users.find((u) => u.id === challenge.creatorId);
            const winnerEntry = challenge.winnerEntryId
              ? challenge.entries.find((e) => e.id === challenge.winnerEntryId)
              : undefined;
            const winnerUser = challenge.winnerUserId
              ? users.find((u) => u.id === challenge.winnerUserId)
              : undefined;
            const isJoiningThis = activeJoinId === challenge.id;

            return (
              <article
                key={challenge.id}
                className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-xs"
              >
                {/* Challenge Header */}
                <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-zinc-800 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar
                        src={creator?.avatarUrl}
                        name={creator?.fullName || 'الحساب الرسمي'}
                        size="sm"
                      />
                      <div>
                        <p className="text-xs font-bold flex items-center gap-1">
                          <span>{creator?.fullName || 'الحساب الرسمي للتطبيق'}</span>
                          <UserBadges isVerified isAdmin />
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {formatRelativeTime(challenge.createdAt)} ·{' '}
                          {REQUIREMENT_LABEL[challenge.mediaRequirement]} ·{' '}
                          <span
                            className={
                              challenge.status === 'open'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : 'text-amber-600 dark:text-amber-400 font-semibold'
                            }
                          >
                            {challenge.status === 'open' ? 'مفتوح للمشاركة' : 'مكتمل'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {challenge.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEntryError(null);
                            setEntryCaption('');
                            setEntryMediaUrl('');
                            setEntryMediaType(
                              challenge.mediaRequirement === 'video' ? 'video' : 'text'
                            );
                            setActiveJoinId(isJoiningThis ? null : challenge.id);
                          }}
                          className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                            isJoiningThis
                              ? 'bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          <Award className="w-4 h-4" />
                          <span>{isJoiningThis ? 'إغلاق نموذج المشاركة' : 'شارك في التحدي'}</span>
                        </button>
                      )}

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(challenge)}
                            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-zinc-800"
                            title={challenge.status === 'open' ? 'إغلاق التحدي' : 'إعادة فتح التحدي'}
                          >
                            {challenge.status === 'open' ? (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">إغلاق</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">إعادة فتح</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChallenge(challenge.id)}
                            className="min-h-[42px] min-w-[42px] rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center"
                            title="حذف التحدي"
                            aria-label="حذف التحدي"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div>
                    <h2 className="text-base sm:text-lg font-bold">{challenge.title}</h2>
                    {challenge.description && (
                      <p className="text-sm text-slate-600 dark:text-zinc-300 mt-1 leading-relaxed whitespace-pre-wrap">
                        {challenge.description}
                      </p>
                    )}
                    {challenge.prize && (
                      <div className="mt-2.5 flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <Gift className="w-4 h-4 shrink-0" />
                        <span>الجائزة: {challenge.prize}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Winner Spotlight Banner */}
                {winnerUser && winnerEntry && (
                  <div className="p-5 sm:px-6 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-sm">
                        <Crown className="w-5 h-5 text-amber-500 fill-amber-500" />
                        <span>الفائز بالتحدي بإقرار الإدارة</span>
                      </div>
                      {challenge.decidedAt && (
                        <span className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                          {formatRelativeTime(challenge.decidedAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(winnerUser.id)}
                        className="flex items-center gap-2.5 text-right hover:opacity-85"
                      >
                        <Avatar src={winnerUser.avatarUrl} name={winnerUser.fullName} size="md" />
                        <div>
                          <p className="text-sm font-bold flex items-center gap-1">
                            <span>{winnerUser.fullName}</span>
                            <UserBadges
                              isVerified={winnerUser.isVerified}
                              isAdmin={winnerUser.role === 'admin'}
                              isAssistantAdmin={winnerUser.role === 'assistant_admin'}
                            />
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400" dir="ltr">
                            @{winnerUser.username}
                          </p>
                        </div>
                      </button>

                      {challenge.winnerNote && (
                        <p className="text-xs text-slate-700 dark:text-zinc-200 sm:border-r sm:border-amber-300/60 dark:sm:border-amber-800 sm:pr-3">
                          «{challenge.winnerNote}»
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Participation Composer */}
                {isJoiningThis && challenge.status === 'open' && (
                  <form
                    onSubmit={(e) => handleSubmitEntry(e, challenge.id)}
                    className="p-5 sm:px-6 bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-slate-200 dark:border-zinc-800 space-y-3"
                  >
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      أرسل مشاركتك في «{challenge.title}»
                    </p>

                    {entryError && (
                      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                        {entryError}
                      </div>
                    )}

                    <textarea
                      rows={2}
                      value={entryCaption}
                      onChange={(e) => setEntryCaption(e.target.value)}
                      placeholder="اكتب وصفاً أو تعليقاً لمشاركتك..."
                      className="w-full p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />

                    {entryMediaUrl ? (
                      <div className="relative rounded-2xl overflow-hidden bg-black max-h-64 flex items-center justify-center">
                        {entryMediaType === 'video' ? (
                          <video src={entryMediaUrl} controls className="max-h-64 w-full" />
                        ) : (
                          <img
                            src={entryMediaUrl}
                            alt="معاينة المشاركة"
                            className="max-h-64 w-full object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEntryMediaUrl('');
                            setEntryMediaType('text');
                          }}
                          className="absolute top-2 left-2 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center"
                          aria-label="إزالة الملف"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      challenge.mediaRequirement !== 'text' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800">
                            {uploadingEntry ? (
                              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                            ) : (
                              <Upload className="w-4 h-4 text-emerald-600" />
                            )}
                            <span>{uploadingEntry ? 'جاري الرفع...' : 'رفع صورة أو فيديو'}</span>
                            <input
                              type="file"
                              accept={
                                challenge.mediaRequirement === 'video'
                                  ? 'video/mp4,video/webm'
                                  : challenge.mediaRequirement === 'image'
                                    ? 'image/*'
                                    : 'image/*,video/mp4,video/webm'
                              }
                              onChange={handleUploadEntryFile}
                              className="hidden"
                            />
                          </label>

                          {challenge.mediaRequirement !== 'video' && (
                            <label className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition">
                              <Camera className="w-4 h-4" />
                              <span>تصوير بالكاميرا مباشرة</span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={handleUploadEntryFile}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      )
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveJoinId(null)}
                        className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-800"
                      >
                        إلغاء
                      </button>
                      <button
                        type="submit"
                        disabled={
                          submittingEntry ||
                          uploadingEntry ||
                          (!entryCaption.trim() && !entryMediaUrl)
                        }
                        className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Send className="w-4 h-4" />
                        <span>{submittingEntry ? 'جاري الإرسال...' : 'نشر المشاركة'}</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Challenge Entries Grid */}
                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                      مشاركات الأعضاء ({challenge.entries.length})
                    </h3>
                  </div>

                  {challenge.entries.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      لا توجد مشاركات حتى الآن — كن أول من يشارك في هذا التحدي!
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {challenge.entries.map((entry) => {
                        const author = users.find((u) => u.id === entry.authorId);
                        const isWinner = challenge.winnerEntryId === entry.id;
                        const isLiked = entry.likes.includes(me.id);
                        const canDelete = isAdmin || entry.authorId === me.id;

                        return (
                          <div
                            key={entry.id}
                            className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                              isWinner
                                ? 'border-amber-400 dark:border-amber-600 bg-amber-50/40 dark:bg-amber-950/20'
                                : 'border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/40'
                            }`}
                          >
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => author && onOpenProfile(author.id)}
                                  className="flex items-center gap-2.5 text-right min-w-0"
                                >
                                  <Avatar
                                    src={author?.avatarUrl}
                                    name={author?.fullName || 'عضو'}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold truncate flex items-center gap-1">
                                      <span className="truncate">{author?.fullName || 'مشارك'}</span>
                                      {author && (
                                        <UserBadges
                                          isVerified={author.isVerified}
                                          isAdmin={author.role === 'admin'}
                                          isAssistantAdmin={author.role === 'assistant_admin'}
                                        />
                                      )}
                                    </p>
                                    <p className="text-[11px] text-slate-400">
                                      {formatRelativeTime(entry.createdAt)}
                                    </p>
                                  </div>
                                </button>

                                {isWinner && (
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                                    <Crown className="w-4 h-4 fill-amber-500 text-amber-500" />
                                    <span>الفائز</span>
                                  </span>
                                )}
                              </div>

                              {entry.mediaType === 'image' && entry.mediaUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setZoomImage({
                                      src: entry.mediaUrl || '',
                                      caption: entry.caption || undefined,
                                    })
                                  }
                                  className="relative group/entry block w-full overflow-hidden rounded-xl bg-black"
                                >
                                  <img
                                    src={entry.mediaUrl}
                                    alt={entry.caption || 'صورة مشاركة'}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-56 object-cover"
                                  />
                                  <span className="absolute bottom-2 left-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover/entry:opacity-100 transition">
                                    <ZoomIn className="w-3.5 h-3.5" />
                                  </span>
                                </button>
                              )}

                              {entry.mediaType === 'video' && entry.mediaUrl && (
                                <video
                                  src={entry.mediaUrl}
                                  controls
                                  className="w-full h-56 rounded-xl bg-black object-cover"
                                />
                              )}

                              {entry.caption && (
                                <p className="text-sm text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                                  {entry.caption}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-zinc-800">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleToggleLike(challenge.id, entry.id)}
                                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                                    isLiked
                                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600'
                                      : 'hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                                  }`}
                                >
                                  <Heart
                                    className={`w-4 h-4 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`}
                                  />
                                  <span className="tabular-nums">{entry.likes.length}</span>
                                </button>

                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEntry(challenge.id, entry.id)}
                                    className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition"
                                    title="حذف المشاركة"
                                    aria-label="حذف المشاركة"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>

                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setWinnerError(null);
                                    setWinnerNote('');
                                    setBonusSnaps(20);
                                    setWinnerTarget({ challenge, entry, author });
                                  }}
                                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                                    isWinner
                                      ? 'bg-amber-500 text-white'
                                      : 'bg-amber-500/15 hover:bg-amber-500 text-amber-700 dark:text-amber-300 hover:text-white'
                                  }`}
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>{isWinner ? 'فائز معتمد' : 'اختيار كفائز بالتحدي'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Admin: Create Challenge Modal */}
      {showCreateModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span>إنشاء تحدي جديد للمجتمع</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateChallenge} className="p-6 space-y-4">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                  عنوان التحدي
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثال: تحدي أجمل صورة غروب"
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                  التفاصيل والشروط
                </label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="اشرح فكرة التحدي وما المطلوب من المشاركين..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                    الجائزة (اختياري)
                  </label>
                  <input
                    type="text"
                    value={newPrize}
                    onChange={(e) => setNewPrize(e.target.value)}
                    placeholder="مثال: +20 سناب وتمييز الحساب"
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                    نوع المشاركة المطلوب
                  </label>
                  <select
                    value={newRequirement}
                    onChange={(e) =>
                      setNewRequirement(e.target.value as ChallengeMediaRequirement)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm"
                  >
                    <option value="any">صورة أو فيديو أو نص</option>
                    <option value="image">صورة فقط</option>
                    <option value="video">فيديو فقط</option>
                    <option value="text">نص فقط</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={creating || newTitle.trim().length < 3}
                  className="min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  {creating ? 'جاري النشر...' : 'إطلاق التحدي'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin: Declare Challenge Winner Modal */}
      {winnerTarget && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500 fill-amber-500" />
                <span>اختيار الفائز بالتحدي</span>
              </h2>
              <button
                type="button"
                onClick={() => setWinnerTarget(null)}
                className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmWinner} className="p-6 space-y-4">
              {winnerError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {winnerError}
                </div>
              )}

              <div className="flex items-center gap-3 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50">
                <Avatar
                  src={winnerTarget.author?.avatarUrl}
                  name={winnerTarget.author?.fullName || 'عضو'}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">
                    {winnerTarget.author?.fullName || 'المشارك'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    التحدي: {winnerTarget.challenge.title}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                  رسالة التهنئة أو سبب الفوز (اختياري)
                </label>
                <input
                  type="text"
                  value={winnerNote}
                  onChange={(e) => setWinnerNote(e.target.value)}
                  placeholder="مثال: مشاركة مميزة واستحقاق المركز الأول"
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                  مكافأة نقاط سناب إضافية للفائز
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={bonusSnaps}
                  onChange={(e) => setBonusSnaps(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWinnerTarget(null)}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={declaringWinner}
                  className="min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Crown className="w-4 h-4" />
                  <span>{declaringWinner ? 'جاري الاعتماد...' : 'اعتماد الفائز وإعلان النتيجة'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ImageLightboxModal
        src={zoomImage?.src || null}
        caption={zoomImage?.caption}
        onClose={() => setZoomImage(null)}
      />
    </div>
  );
};
