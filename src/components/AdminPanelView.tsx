import React, { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Film,
  Flag,
  Flame,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AdminOverview,
  Conversation,
  FriendStreak,
  ModerationReport,
  PostItem,
  StoryItem,
  User,
} from '../types';
import { apiRequest, formatRelativeTime } from '../utils/api';
import { Avatar, UserBadges } from './Avatar';

interface AdminPanelViewProps {
  me: User;
  users: User[];
  posts: PostItem[];
  stories: StoryItem[];
  conversations: Conversation[];
  streaks: FriendStreak[];
  reports?: ModerationReport[];
  onAdminUpdateUser: (userId: string, patch: Partial<User>) => Promise<void>;
  onAdminDeleteUser: (userId: string) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onDeleteStory: (storyId: string) => Promise<void>;
  onDeleteConversation: (convId: string) => Promise<void>;
  onStreakUpdated: (streak: FriendStreak) => void;
  onUserUpdated: (user: User) => void;
  onReportUpdated?: (report: ModerationReport) => void;
  onOpenProfile: (userId: string) => void;
  onOpenConversation: (convId: string) => void;
  onRestoredBackup: () => Promise<void>;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  me,
  users,
  posts,
  stories,
  conversations,
  streaks,
  reports = [],
  onAdminUpdateUser,
  onAdminDeleteUser,
  onDeletePost,
  onDeleteStory,
  onDeleteConversation,
  onStreakUpdated,
  onUserUpdated,
  onReportUpdated,
  onOpenProfile,
  onOpenConversation,
  onRestoredBackup,
}) => {
  const [section, setSection] = useState<'users' | 'reports' | 'content' | 'groups' | 'streaks'>('users');
  const [userFilter, setUserFilter] = useState<'all' | 'assistants' | 'suspended'>('all');
  const [query, setQuery] = useState('');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmReportDeleteId, setConfirmReportDeleteId] = useState<string | null>(null);
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);

  const isPrimaryAdmin = me.role === 'admin';

  // Admin Streak Boost state
  const [pairUserA, setPairUserA] = useState<string>(() => me.id);
  const [pairUserB, setPairUserB] = useState<string>(
    () => users.find((u) => u.id !== me.id)?.id || ''
  );
  const [customStreakCount, setCustomStreakCount] = useState('');
  const [snapTargetUserId, setSnapTargetUserId] = useState<string>(() => me.id);
  const [streakBusy, setStreakBusy] = useState(false);

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const snapshot = await apiRequest<Record<string, unknown>>('/api/admin/backup');
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inwhatgrap-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupNotice('تم تنزيل ملف النسخة الاحتياطية بنجاح.');
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : 'تعذر تنزيل النسخة الاحتياطية.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: unknown };
      const res = await apiRequest<{ ok: boolean; counts: { users: number; posts: number } }>(
        '/api/admin/restore',
        {
          method: 'POST',
          body: JSON.stringify({ data: parsed?.data ?? parsed }),
        }
      );
      await onRestoredBackup();
      setBackupNotice(`تمت الاستعادة: ${res.counts.users} حساب و${res.counts.posts} منشور.`);
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : 'ملف النسخة الاحتياطية غير صالح.');
    } finally {
      setBackupBusy(false);
    }
  };

  useEffect(() => {
    apiRequest<AdminOverview>('/api/admin/overview')
      .then(setOverview)
      .catch(() => {});
  }, [users.length, posts.length, stories.length, conversations.length, reports.length]);

  const allUsers = overview?.users || users;
  const allStreaks = overview?.streaks || streaks;

  const mergedReportsMap = new Map<string, ModerationReport>();
  for (const r of overview?.reports || []) mergedReportsMap.set(r.id, r);
  for (const r of reports) mergedReportsMap.set(r.id, r);
  const allReports = Array.from(mergedReportsMap.values()).sort(
    (a, b) => b.createdAt - a.createdAt
  );
  const pendingReportsCount = allReports.filter((r) => r.status === 'pending').length;

  const assistantsCount = allUsers.filter((u) => u.role === 'assistant_admin').length;

  const filteredUsers = allUsers.filter((u) => {
    if (userFilter === 'assistants' && u.role !== 'assistant_admin') return false;
    if (userFilter === 'suspended' && !u.isSuspended) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.contact || '').toLowerCase().includes(q)
    );
  });

  const handleToggleAssistant = async (target: User) => {
    if (!isPrimaryAdmin) return;
    const nextRole = target.role === 'assistant_admin' ? 'user' : 'assistant_admin';
    setRoleBusyId(target.id);
    setBackupNotice(null);
    try {
      await onAdminUpdateUser(target.id, { role: nextRole });
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u)),
            }
          : prev
      );
      setBackupNotice(
        nextRole === 'assistant_admin'
          ? `تم تعيين ${target.fullName} كمساعد مدير احتياطي بنجاح.`
          : `تمت إزالة صلاحية مساعد المدير عن ${target.fullName}.`
      );
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : 'تعذر تحديث صلاحية المساعد.');
    } finally {
      setRoleBusyId(null);
    }
  };

  const filteredReports = allReports.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const reporter = allUsers.find((u) => u.id === r.reporterId);
    const target = allUsers.find((u) => u.id === r.targetUserId);
    return (
      r.reason.toLowerCase().includes(q) ||
      (reporter?.fullName.toLowerCase().includes(q) ?? false) ||
      (reporter?.username.toLowerCase().includes(q) ?? false) ||
      (target?.fullName.toLowerCase().includes(q) ?? false) ||
      (target?.username.toLowerCase().includes(q) ?? false)
    );
  });

  const handleReportAction = async (
    report: ModerationReport,
    action: 'suspend' | 'dismiss' | 'resolve',
    adminNote?: string
  ) => {
    setReportBusyId(report.id);
    setBackupNotice(null);
    try {
      const res = await apiRequest<{ report: ModerationReport; updatedUser?: User }>(
        `/api/admin/reports/${report.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action, adminNote }),
        }
      );
      onReportUpdated?.(res.report);
      if (res.updatedUser) {
        onUserUpdated(res.updatedUser);
      }
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              reports: prev.reports.map((x) => (x.id === res.report.id ? res.report : x)),
              users: res.updatedUser
                ? prev.users.map((u) => (u.id === res.updatedUser!.id ? res.updatedUser! : u))
                : prev.users,
            }
          : prev
      );
      setBackupNotice(
        action === 'suspend'
          ? 'تم تجميد الحساب المُبلَّغ عنه وإغلاق البلاغ.'
          : action === 'dismiss'
            ? 'تم تجاهل البلاغ.'
            : 'تم تحديث حالة البلاغ.'
      );
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء على البلاغ.');
    } finally {
      setReportBusyId(null);
    }
  };

  const allConversations = overview?.conversations || conversations;

  const adjustFriendStreak = async (
    userAId: string,
    userBId: string,
    opts: { delta?: number; setCount?: number }
  ) => {
    if (!userAId || !userBId || userAId === userBId) {
      setBackupNotice('يرجى اختيار حسابين مختلفين لتعديل الستريك بينهما.');
      return;
    }
    setStreakBusy(true);
    setBackupNotice(null);
    try {
      const res = await apiRequest<{ ok: boolean; streak?: FriendStreak }>(
        '/api/admin/streaks/adjust',
        {
          method: 'POST',
          body: JSON.stringify({ userAId, userBId, ...opts }),
        }
      );
      if (res.streak) {
        onStreakUpdated(res.streak);
        setOverview((prev) => {
          if (!prev) return prev;
          const exists = prev.streaks.some((s) => s.id === res.streak!.id);
          const nextStreaks = exists
            ? prev.streaks.map((s) => (s.id === res.streak!.id ? res.streak! : s))
            : [...prev.streaks, res.streak!];
          return { ...prev, streaks: nextStreaks };
        });
        setBackupNotice(`تم تحديث الستريك بين الصديقين إلى ${res.streak.count} يوم.`);
      }
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : 'تعذر تعديل الستريك.');
    } finally {
      setStreakBusy(false);
    }
  };

  const adjustUserSnapScore = async (userId: string, snapDelta: number) => {
    if (!userId) return;
    setStreakBusy(true);
    setBackupNotice(null);
    try {
      const res = await apiRequest<{ ok: boolean; user?: User }>('/api/admin/streaks/adjust', {
        method: 'POST',
        body: JSON.stringify({ snapUserId: userId, snapDelta }),
      });
      if (res.user) {
        onUserUpdated(res.user);
        setOverview((prev) =>
          prev
            ? { ...prev, users: prev.users.map((u) => (u.id === res.user!.id ? res.user! : u)) }
            : prev
        );
        setBackupNotice(`تم تحديث نقاط سناب ${res.user.fullName} إلى ${res.user.snapCount ?? 0}.`);
      }
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : 'تعذر تعديل نقاط السناب.');
    } finally {
      setStreakBusy(false);
    }
  };

  const selectedPairStreak = allStreaks.find(
    (s) => pairUserA && pairUserB && s.userIds.includes(pairUserA) && s.userIds.includes(pairUserB)
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2 text-rose-600 dark:text-rose-400">
            {isPrimaryAdmin ? (
              <Shield className="w-6 h-6" />
            ) : (
              <ShieldCheck className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            )}
            <span>
              {isPrimaryAdmin ? 'لوحة إدارة التطبيق الرسمية' : 'لوحة مساعد المدير الاحتياطي'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            {isPrimaryAdmin
              ? 'تحكم شامل وفوري في الحسابات، مساعدي المدير الاحتياطيين، المنشورات، الريلز، القصص، والقروبات.'
              : 'صلاحيات مساعدة لإدارة الأعضاء العاديين، البلاغات، والمحتوى كاحتياط لإدارة التطبيق.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {isPrimaryAdmin && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={backupBusy}
                onClick={handleExportBackup}
                className="h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>حفظ نسخة احتياطية</span>
              </button>
              <label className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition">
                <Upload className="w-4 h-4" />
                <span>استعادة نسخة</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  disabled={backupBusy}
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </label>
            </div>
          )}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث باسم المستخدم أو البريد..."
              className="w-full h-10 pr-10 pl-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>
      </div>

      {backupNotice && (
        <div className="px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {backupNotice}
        </div>
      )}

      {/* Live Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-zinc-400">إجمالي الحسابات</p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {overview?.stats.totalUsers ?? users.length}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
            موقوف: {overview?.stats.suspendedUsers ?? users.filter((u) => u.isSuspended).length}
          </p>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-zinc-400">المنشورات والريلز</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{posts.length}</p>
          <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
            قصص نشطة: {stories.length}
          </p>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-zinc-400">القروبات والمحادثات</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{allConversations.length}</p>
          <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
            قروبات: {allConversations.filter((c) => c.type === 'group').length}
          </p>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-zinc-400">سجل المكالمات</p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {overview?.stats.totalCalls ?? 0}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">اتصالات مجانية مسجلة</p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSection('users')}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
            section === 'users'
              ? 'bg-rose-600 text-white'
              : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>الحسابات ({filteredUsers.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('reports')}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
            section === 'reports'
              ? 'bg-rose-600 text-white'
              : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
          }`}
        >
          <Flag className="w-4 h-4" />
          <span className="tabular-nums">
            البلاغات وطلبات الحظر ({pendingReportsCount})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSection('streaks')}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
            section === 'streaks'
              ? 'bg-amber-500 text-white'
              : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>الستريكات والسناب ({allStreaks.filter((s) => s.count > 0).length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('content')}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
            section === 'content'
              ? 'bg-rose-600 text-white'
              : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>المنشورات والريلز والقصص ({posts.length + stories.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('groups')}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
            section === 'groups'
              ? 'bg-rose-600 text-white'
              : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>القروبات والمحادثات ({allConversations.length})</span>
        </button>
      </div>

      {/* Users Management */}
      {section === 'users' && (
        <div className="space-y-4">
          {/* Backup Assistants Bar & Filter */}
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>طاقم الاحتياط ومساعدو المدير ({assistantsCount})</span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                {isPrimaryAdmin
                  ? 'يمكنك تعيين أعضاء موثوقين كمساعدين لإدارة التطبيق ومراجعة البلاغات والمحتوى كاحتياط، مع بقاء الصلاحيات العليا للمدير العام فقط.'
                  : 'أنت تعمل حالياً بصلاحية مساعد المدير لإدارة الحسابات العادية والبلاغات والمحتوى.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setUserFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  userFilter === 'all'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-zinc-900'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
                }`}
              >
                الكل ({allUsers.length})
              </button>
              <button
                type="button"
                onClick={() => setUserFilter('assistants')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  userFilter === 'assistants'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                }`}
              >
                مساعدو المدير ({assistantsCount})
              </button>
              <button
                type="button"
                onClick={() => setUserFilter('suspended')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  userFilter === 'suspended'
                    ? 'bg-amber-500 text-white'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                }`}
              >
                الموقوفون ({allUsers.filter((u) => u.isSuspended).length})
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl overflow-hidden">
            {filteredUsers.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                لا توجد حسابات مطابقة للتصفية الحالية.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === me.id;
                  const canModerateTarget =
                    !isSelf &&
                    u.role !== 'admin' &&
                    (isPrimaryAdmin || u.role === 'user');

                  return (
                    <div
                      key={u.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={u.avatarUrl} name={u.fullName} size="md" />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(u.id)}
                            className="font-bold text-sm flex items-center gap-1 hover:underline truncate"
                          >
                            <span className="truncate">{u.fullName}</span>
                            <UserBadges
                              isVerified={u.isVerified}
                              isAdmin={u.role === 'admin'}
                              isAssistantAdmin={u.role === 'assistant_admin'}
                            />
                          </button>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                            <span dir="ltr">@{u.username}</span>
                            {u.contact && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{u.contact}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{u.isSuspended ? 'موقوف' : 'نشط'}</span>
                            {u.role === 'admin' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  المدير العام · الحساب الرسمي
                                </span>
                              </>
                            )}
                            {u.role === 'assistant_admin' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                                  مساعد المدير (احتياطي)
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {canModerateTarget && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isPrimaryAdmin && (
                            <button
                              type="button"
                              disabled={roleBusyId === u.id || u.isSuspended}
                              onClick={() => handleToggleAssistant(u)}
                              title={
                                u.isSuspended
                                  ? 'يجب إعادة تفعيل الحساب قبل تعيينه كمساعد'
                                  : u.role === 'assistant_admin'
                                    ? 'إلغاء صلاحية مساعد المدير'
                                    : 'تعيين هذا الحساب كمساعد للمدير فقط'
                              }
                              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition disabled:opacity-50 ${
                                u.role === 'assistant_admin'
                                  ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50'
                                  : 'border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
                              }`}
                            >
                              {u.role === 'assistant_admin' ? (
                                <>
                                  <ShieldOff className="w-3.5 h-3.5" />
                                  <span>إزالة المساعد</span>
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>تعيين كمساعد مدير</span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onAdminUpdateUser(u.id, { isVerified: !u.isVerified })}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            <span>{u.isVerified ? 'إلغاء توثيق' : 'توثيق'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onAdminUpdateUser(u.id, { isSuspended: !u.isSuspended })}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1 ${
                              u.isSuspended
                                ? 'border-emerald-300 text-emerald-700 dark:text-emerald-300'
                                : 'border-amber-300 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{u.isSuspended ? 'إعادة تفعيل' : 'تجميد'}</span>
                          </button>

                          {confirmDeleteUserId === u.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onAdminDeleteUser(u.id);
                                  setConfirmDeleteUserId(null);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                              >
                                تأكيد الحذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(null)}
                                className="px-2.5 py-1.5 rounded-xl text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserId(u.id)}
                              className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-600 hover:text-white flex items-center gap-1 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف الحساب</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reports & Block Requests */}
      {section === 'reports' && (
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Flag className="w-4 h-4 text-rose-600" />
                <span>البلاغات وطلبات الحظر الواردة من الأعضاء</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                كل بلاغ أو طلب حظر يصل هنا ومعه رسالة مباشرة لصندوق المحادثات تحتوي السبب للتصرف الفوري.
              </p>
            </div>
            <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
              بانتظار المراجعة: {pendingReportsCount} · الإجمالي: {filteredReports.length}
            </span>
          </div>

          {filteredReports.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
              لا توجد بلاغات أو طلبات حظر مسجلة حالياً.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800">
              {filteredReports.map((r) => {
                const reporter = allUsers.find((u) => u.id === r.reporterId);
                const target = allUsers.find((u) => u.id === r.targetUserId);
                const contextLabel =
                  r.contextType === 'post'
                    ? 'منشور'
                    : r.contextType === 'chat'
                      ? 'محادثة مباشرة'
                      : 'ملف شخصي';
                const statusLabel =
                  r.status === 'pending'
                    ? 'بانتظار التصرف'
                    : r.adminAction === 'suspended'
                      ? 'تم تجميد الحساب'
                      : r.status === 'dismissed'
                        ? 'تم التجاهل'
                        : 'تمت المعالجة';

                return (
                  <div key={r.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-bold ${
                            r.kind === 'block'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {r.kind === 'block' ? '🚨 طلب حظر' : '⚠️ بلاغ'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500 dark:text-zinc-400">
                          المصدر: {contextLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-zinc-400 tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{formatRelativeTime(r.createdAt)}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            r.status === 'pending'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/70 dark:border-zinc-700/70 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={reporter?.avatarUrl}
                            name={reporter?.fullName || 'مُبلِّغ'}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">المُبلِّغ</p>
                            {reporter ? (
                              <button
                                type="button"
                                onClick={() => onOpenProfile(reporter.id)}
                                className="font-bold hover:underline truncate block"
                              >
                                {reporter.fullName} (@{reporter.username})
                              </button>
                            ) : (
                              <span className="font-semibold text-slate-400">حساب محذوف</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/50 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={target?.avatarUrl}
                            name={target?.fullName || 'مستهدف'}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] text-rose-600 dark:text-rose-400">
                              الحساب المُبلَّغ عنه
                            </p>
                            {target ? (
                              <button
                                type="button"
                                onClick={() => onOpenProfile(target.id)}
                                className="font-bold hover:underline truncate block"
                              >
                                {target.fullName} (@{target.username})
                                {target.isSuspended ? ' · موقوف' : ''}
                              </button>
                            ) : (
                              <span className="font-semibold text-slate-400">حساب محذوف</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-950/50 border border-slate-200 dark:border-zinc-800 text-xs leading-relaxed">
                      <span className="font-bold text-slate-700 dark:text-zinc-200 ml-1.5">
                        السبب:
                      </span>
                      <span className="text-slate-700 dark:text-zinc-300 whitespace-pre-wrap">
                        {r.reason}
                      </span>
                      {r.adminNote && (
                        <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                          ملاحظة الإدارة: {r.adminNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {target &&
                        !target.isSuspended &&
                        target.role !== 'admin' &&
                        (isPrimaryAdmin || target.role === 'user') && (
                          <button
                            type="button"
                            disabled={reportBusyId === r.id}
                            onClick={() => handleReportAction(r, 'suspend')}
                            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>تجميد الحساب</span>
                          </button>
                        )}

                      {target &&
                        target.role !== 'admin' &&
                        (isPrimaryAdmin || target.role === 'user') &&
                        (confirmReportDeleteId === r.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={reportBusyId === r.id}
                              onClick={async () => {
                                setReportBusyId(r.id);
                                try {
                                  await onAdminDeleteUser(target.id);
                                  await handleReportAction(r, 'resolve', 'تم حذف الحساب نهائياً');
                                } finally {
                                  setConfirmReportDeleteId(null);
                                  setReportBusyId(null);
                                }
                              }}
                              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                            >
                              تأكيد الحذف النهائي
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmReportDeleteId(null)}
                              className="px-2.5 py-2 rounded-xl text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={reportBusyId === r.id}
                            onClick={() => setConfirmReportDeleteId(r.id)}
                            className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف الحساب نهائياً</span>
                          </button>
                        ))}

                      {r.conversationId && (
                        <button
                          type="button"
                          onClick={() => onOpenConversation(r.conversationId!)}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                          <span>فتح المحادثة</span>
                        </button>
                      )}

                      {r.status === 'pending' && (
                        <button
                          type="button"
                          disabled={reportBusyId === r.id}
                          onClick={() => handleReportAction(r, 'dismiss')}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-600 dark:text-zinc-300 disabled:opacity-50"
                        >
                          تجاهل البلاغ
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Content Moderation */}
      {section === 'content' && (
        <div className="space-y-4">
          {stories.length > 0 && (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>القصص النشطة ({stories.length})</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {stories.map((st) => {
                  const author = users.find((u) => u.id === st.authorId);
                  return (
                    <div
                      key={st.id}
                      className="p-3 rounded-2xl border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={author?.avatarUrl} name={author?.fullName || 'عضو'} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{author?.fullName || 'عضو'}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {st.textOverlay || 'قصة مرئية'} · {formatRelativeTime(st.createdAt)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteStory(st.id)}
                        className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0"
                        title="حذف القصة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl divide-y divide-slate-100 dark:divide-zinc-800">
            {posts.map((p) => {
              const author = users.find((u) => u.id === p.authorId);
              return (
                <div key={p.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {p.mediaType === 'image' && p.mediaUrl ? (
                      <img
                        src={p.mediaUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                        <Film className="w-5 h-5 text-rose-500" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">
                        {author?.fullName || 'عضو'} · {p.kind === 'reel' ? 'ريلز' : 'منشور'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate max-w-md">
                        {p.caption || 'بدون وصف'} · {formatRelativeTime(p.createdAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeletePost(p.id)}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-600 hover:text-white flex items-center gap-1.5 shrink-0 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Groups & Conversations Moderation */}
      {section === 'groups' && (
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl divide-y divide-slate-100 dark:divide-zinc-800">
          {allConversations.map((c) => (
            <div key={c.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={c.avatarUrl} name={c.name || 'محادثة'} isGroup={c.type === 'group'} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">
                    {c.type === 'group' ? c.name : 'محادثة ثنائية'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {c.type === 'group' ? 'قروب' : 'دردشة خاصة'} · {c.memberIds.length} عضو
                    {c.lastMessagePreview ? ` · ${c.lastMessagePreview}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenConversation(c.id)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-zinc-800"
                >
                  فتح ومراقبة
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteConversation(c.id)}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-600 hover:text-white flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف نهائي</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {/* Streaks & Snap Management */}
      {section === 'streaks' && (
        <div className="space-y-5">
          {/* Boost Friend Streak Card */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Flame className="w-5 h-5 text-amber-500 fill-amber-500" />
                  <span>زيادة أو تعديل الستريك بين صديقين</span>
                </h3>
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  الحالي: {selectedPairStreak?.count ?? 0} يوم
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    الحساب الأول
                  </label>
                  <select
                    value={pairUserA}
                    onChange={(e) => setPairUserA(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  >
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} (@{u.username})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    الحساب الثاني
                  </label>
                  <select
                    value={pairUserB}
                    onChange={(e) => setPairUserB(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                  >
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} (@{u.username})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[1, 5, 10, 30, 100].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={streakBusy}
                    onClick={() => adjustFriendStreak(pairUserA, pairUserB, { delta: d })}
                    className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold hover:bg-amber-500 hover:text-white transition tabular-nums disabled:opacity-50"
                  >
                    +{d} يوم
                  </button>
                ))}
                <button
                  type="button"
                  disabled={streakBusy}
                  onClick={() => adjustFriendStreak(pairUserA, pairUserB, { setCount: 0 })}
                  className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                >
                  تصفير
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = Number(customStreakCount);
                  if (!Number.isFinite(num) || num < 0) return;
                  adjustFriendStreak(pairUserA, pairUserB, { setCount: num });
                  setCustomStreakCount('');
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="number"
                  min={0}
                  max={99999}
                  value={customStreakCount}
                  onChange={(e) => setCustomStreakCount(e.target.value)}
                  placeholder="أو اكتب عدد الأيام المطلوب (مثال: 50)"
                  className="flex-1 h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                />
                <button
                  type="submit"
                  disabled={streakBusy || customStreakCount === ''}
                  className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold disabled:opacity-50"
                >
                  تعيين
                </button>
              </form>
            </div>

            {/* Boost User Snap Score Card */}
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-500" />
                  <span>زيادة نقاط السناب للحسابات (Snap Score)</span>
                </h3>
                <span className="text-xs font-bold text-emerald-600 tabular-nums">
                  {allUsers.find((u) => u.id === snapTargetUserId)?.snapCount ?? 0} لقطة
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  اختر المستخدم
                </label>
                <select
                  value={snapTargetUserId}
                  onChange={(e) => setSnapTargetUserId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs"
                >
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} (@{u.username}) · {u.snapCount ?? 0} سناب
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[1, 10, 50, 100, 500].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={streakBusy}
                    onClick={() => adjustUserSnapScore(snapTargetUserId, d)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold hover:bg-emerald-600 hover:text-white transition tabular-nums disabled:opacity-50"
                  >
                    +{d} سناب
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* All Friend Streaks List */}
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <h4 className="text-sm font-bold">سجل الستريكات النشطة بين الأصدقاء</h4>
              <span className="text-xs text-slate-500 tabular-nums">{allStreaks.length} سجل</span>
            </div>
            {allStreaks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                لا توجد ستريكات مسجلة بعد. عند تبادل الصور اليومية في الدردشة أو زيادتها من الأعلى ستظهر هنا.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {allStreaks.map((st) => {
                  const u1 = allUsers.find((u) => u.id === st.userIds[0]);
                  const u2 = allUsers.find((u) => u.id === st.userIds[1]);
                  return (
                    <div
                      key={st.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex items-center -space-x-2 space-x-reverse shrink-0">
                          <Avatar src={u1?.avatarUrl} name={u1?.fullName || 'عضو'} size="sm" />
                          <Avatar src={u2?.avatarUrl} name={u2?.fullName || 'عضو'} size="sm" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate">
                            {u1?.fullName || 'مستخدم'} × {u2?.fullName || 'مستخدم'}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">
                            <span className="text-amber-600 dark:text-amber-400 font-bold tabular-nums">
                              🔥 {st.count} يوم
                            </span>
                            {st.lastStreakDay ? ` · آخر تحديث: ${st.lastStreakDay}` : ' · متوقف / بانتظار الصديقين'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {[1, 5, 10].map((d) => (
                          <button
                            key={d}
                            type="button"
                            disabled={streakBusy}
                            onClick={() =>
                              adjustFriendStreak(st.userIds[0], st.userIds[1], { delta: d })
                            }
                            className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold hover:bg-amber-500 hover:text-white flex items-center gap-1 tabular-nums"
                          >
                            <Plus className="w-3 h-3" />
                            <span>{d}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
