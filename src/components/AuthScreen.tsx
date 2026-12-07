import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail, Moon, PhoneCall, Sun, Trash2, Upload, User as UserIcon } from 'lucide-react';
import type { AuthStatusResponse, User } from '../types';
import { useDeviceLayout } from '../contexts/DeviceLayoutContext';
import { apiRequest, type SavedAccountSession } from '../utils/api';
import { Avatar, UserBadges } from './Avatar';
import { DeviceModeCycleButton, DeviceModeSelector } from './DeviceModeSwitcher';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  darkMode: boolean;
  onToggleDark: () => void;
  onAuthenticated: (token: string, user: User) => Promise<void> | void;
  savedAccounts?: SavedAccountSession[];
  switchingAccountId?: string | null;
  authNoticeError?: string | null;
  onSelectSavedAccount?: (account: SavedAccountSession) => Promise<void>;
  onRemoveSavedAccount?: (userId: string) => void;
}

type AuthMode = 'login' | 'register';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  darkMode,
  onToggleDark,
  onAuthenticated,
  savedAccounts = [],
  switchingAccountId = null,
  authNoticeError = null,
  onSelectSavedAccount,
  onRemoveSavedAccount,
}) => {
  const { resolvedMode } = useDeviceLayout();
  const isPhone = resolvedMode === 'phone';
  const isTablet = resolvedMode === 'tablet';
  const [mode, setMode] = useState<AuthMode>('login');
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);

  // Form fields
  const [identifier, setIdentifier] = useState('');
  const [contact, setContact] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [canInitializeOfficial, setCanInitializeOfficial] = useState(false);

  // Personal account restore from backup on login
  const [showRestoreBox, setShowRestoreBox] = useState(false);
  const [restoreBackupJson, setRestoreBackupJson] = useState<Record<string, unknown> | null>(null);
  const [restoreUsernameLabel, setRestoreUsernameLabel] = useState<string | null>(null);
  const [restorePassword, setRestorePassword] = useState('');

  const handlePickRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { kind?: string; user?: { username?: string } };
      if (parsed?.kind !== 'inwhatgrap-user-backup' || !parsed?.user?.username) {
        setRestoreBackupJson(null);
        setRestoreUsernameLabel(null);
        setError('الملف المختار ليس نسخة حساب صالحة.');
        return;
      }
      setRestoreBackupJson(parsed as Record<string, unknown>);
      setRestoreUsernameLabel(parsed.user.username);
    } catch {
      setRestoreBackupJson(null);
      setRestoreUsernameLabel(null);
      setError('تعذر قراءة ملف النسخة الاحتياطية.');
    }
  };

  const handleRestoreAccountSubmit = async () => {
    if (!restoreBackupJson) {
      setError('يرجى اختيار ملف نسخة الحساب أولاً.');
      return;
    }
    if (!restorePassword || restorePassword.length < 6) {
      setError('يرجى إدخال كلمة مرور الحساب للتحقق.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/restore-account', {
        method: 'POST',
        body: JSON.stringify({ backup: restoreBackupJson, password: restorePassword }),
      });
      if (!res?.token || !res?.user?.id) {
        throw new Error('تعذر استلام بيانات الحساب من الخادم.');
      }
      await onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر استعادة الحساب.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest<AuthStatusResponse>('/api/auth/status')
      .then((res) => setStatus(res))
      .catch(() => {});
  }, []);

  const handleInitializeOfficialAccount = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify({
          contact: identifier.trim(),
          fullName: 'الحساب الرسمي للتطبيق',
          username: 'inwhatgrap',
          password,
        }),
      });
      if (!res?.token || !res?.user?.id) {
        throw new Error('تعذر استلام بيانات الحساب الرسمي من الخادم.');
      }
      await onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تفعيل الحساب الرسمي.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCanInitializeOfficial(false);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });
        if (!res?.token || !res?.user?.id) {
          throw new Error('تعذر استلام بيانات الحساب من الخادم.');
        }
        await onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ contact, fullName, username, password }),
        });
        if (!res?.token || !res?.user?.id) {
          throw new Error('تعذر استلام بيانات الحساب من الخادم.');
        }
        await onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      let currentStatus = status;
      if (!currentStatus) {
        currentStatus = await apiRequest<AuthStatusResponse>('/api/auth/status').catch(() => null);
        if (currentStatus) setStatus(currentStatus);
      }
      if (
        mode === 'login' &&
        currentStatus?.adminNeedsClaim &&
        identifier.trim().toLowerCase() === 'ghenamkd@gmail.com' &&
        password.length >= 6
      ) {
        setCanInitializeOfficial(true);
        setError(null);
      } else {
        const msg = err instanceof Error ? err.message : 'تعذر إتمام العملية.';
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`min-h-[100dvh] bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex flex-col ${
        isPhone ? 'max-w-[440px] mx-auto w-full sm:border-x sm:border-slate-200 dark:sm:border-zinc-800 sm:shadow-xl' : ''
      }`}
    >
      {/* Top minimal bar */}
      <header
        className={`w-full mx-auto flex items-center justify-between gap-2 ${
          isPhone ? 'px-3.5 py-3' : isTablet ? 'max-w-4xl px-5 py-4' : 'max-w-6xl px-6 py-4'
        }`}
      >
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src="/pwa-512x512.png"
            alt="شعار inwhatgrap"
            referrerPolicy="no-referrer"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover shadow-sm"
          />
          <span className="text-lg sm:text-xl font-bold tracking-tight font-['Plus_Jakarta_Sans'] whitespace-nowrap">
            inwhatgrap
          </span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <DeviceModeCycleButton compact={isPhone} />
          {!isPhone && <PWAInstallButton />}
          <button
            type="button"
            onClick={onToggleDark}
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label="تبديل المظهر"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split adapted to Phone / iPad / Desktop */}
      <main
        className={`flex-1 w-full mx-auto items-center ${
          isPhone
            ? 'px-3.5 py-3 flex flex-col gap-5'
            : isTablet
              ? 'max-w-3xl px-5 py-5 flex flex-col gap-6'
              : 'max-w-6xl px-6 py-6 grid grid-cols-12 gap-8'
        }`}
      >
        {/* Merged Cover Showcase */}
        <section
          className={
            isPhone
              ? 'order-2 w-full flex flex-col gap-3 pb-4'
              : isTablet
                ? 'order-2 w-full flex flex-col gap-4'
                : 'col-span-7 flex flex-col gap-6'
          }
        >
          <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-zinc-800 bg-zinc-900 aspect-[16/9] shadow-sm">
            <img
              src="/src/assets/images/inwhatgrap_cover_1795889559236.jpg"
              alt="غلاف inwhatgrap المدمج بين انستغرام وواتساب"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex flex-col justify-end p-4 sm:p-8">
              <h1 className="text-lg sm:text-3xl font-bold text-white leading-tight [text-wrap:balance]">
                عالم انستغرام وواتساب في مكان واحد
              </h1>
              <p className="mt-1.5 text-xs sm:text-base text-zinc-200 max-w-xl leading-relaxed">
                انشر القصص والريلز والمنشورات، وتواصل فوراً في دردشات خاصة وقروبات مع مكالمات صوت وفيديو مجانية.
              </p>
            </div>
          </div>

          <div className={`grid gap-3 text-sm ${isPhone ? 'grid-cols-1' : 'grid-cols-3 gap-4'}`}>
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
              <p className="font-semibold text-slate-900 dark:text-white">منشورات وقصص وريلز</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                تغذية بصرية، تفاعل مباشر، ومشاركة فورية في المحادثات.
              </p>
            </div>
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
              <p className="font-semibold text-slate-900 dark:text-white">دردشة وقروبات حية</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                رسائل فورية، تسجيلات صوتية، وإنشاء مجموعات بمرونة كاملة.
              </p>
            </div>
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
              <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <PhoneCall className="w-4 h-4 text-emerald-500" />
                <span>اتصالات مجانية</span>
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                مكالمات صوتية ومرئية فردية وجماعية بدون أي رسوم.
              </p>
            </div>
          </div>

          {isPhone && (
            <div className="p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-3">
              <PWAInstallButton />
              <DeviceModeSelector />
            </div>
          )}
        </section>

        {/* Auth Form Card */}
        <section className={isPhone || isTablet ? 'order-1 w-full' : 'col-span-5'}>
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-8 shadow-sm">
            <div className="flex flex-col items-center text-center mb-6">
              <img
                src="/pwa-512x512.png"
                alt="inwhatgrap"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover mb-3 shadow-sm"
              />
              <h2 className="text-2xl font-bold tracking-tight font-['Plus_Jakarta_Sans']">
                inwhatgrap
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                {mode === 'register'
                  ? 'أنشئ حسابك كما في انستغرام وابدأ التواصل فوراً'
                  : 'سجّل الدخول للوصول إلى حسابك ومحادثاتك'}
              </p>
            </div>

            {/* Saved accounts quick entry */}
            {savedAccounts.length > 0 && onSelectSavedAccount && (
              <div className="mb-5 p-3 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/80 space-y-2">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 px-0.5">
                  حسابات محفوظة على هذا الجهاز:
                </p>
                <div className="space-y-1.5">
                  {savedAccounts.map((acc) => {
                    const isSwitching = switchingAccountId === acc.id;
                    return (
                      <div
                        key={acc.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700"
                      >
                        <button
                          type="button"
                          disabled={Boolean(switchingAccountId)}
                          onClick={() => onSelectSavedAccount(acc)}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-right"
                        >
                          <Avatar src={acc.avatarUrl} name={acc.fullName} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-bold truncate">{acc.fullName}</span>
                              <UserBadges
                                isVerified={acc.isVerified}
                                isAdmin={acc.role === 'admin'}
                                isAssistantAdmin={acc.role === 'assistant_admin'}
                              />
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate" dir="ltr">
                              @{acc.username}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold shrink-0 flex items-center gap-1">
                            {isSwitching && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>دخول</span>
                          </span>
                        </button>
                        {onRemoveSavedAccount && (
                          <button
                            type="button"
                            disabled={Boolean(switchingAccountId)}
                            onClick={() => onRemoveSavedAccount(acc.id)}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center shrink-0"
                            title="إزالة الحساب المحفوظ"
                            aria-label="إزالة الحساب المحفوظ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mode Segmented Tabs (Strictly Login & Register) */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-800 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setShowRestoreBox(false);
                  setError(null);
                }}
                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                حساب جديد
              </button>
            </div>

            {(error || authNoticeError) && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {error || authNoticeError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'login' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                      اسم المستخدم، البريد أو الهاتف
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="username أو البريد الإلكتروني"
                        className="w-full h-11 pr-10 pl-3 rounded-xl bg-slate-50 dark:bg-zinc-800/70 border border-slate-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                      كلمة المرور
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-11 pr-10 pl-10 rounded-xl bg-slate-50 dark:bg-zinc-800/70 border border-slate-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label="إظهار كلمة المرور"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                      رقم الهاتف أو البريد الإلكتروني
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="name@example.com أو +966..."
                        className="w-full h-11 pr-10 pl-3 rounded-xl bg-slate-50 dark:bg-zinc-800/70 border border-slate-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                      الاسم الكامل
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="مثال: أحمد العتيبي"
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/70 border border-slate-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                      اسم المستخدم (بالإنجليزية)
                    </label>
                    <div className="relative" dir="ltr">
                      <span className="text-slate-400 text-sm absolute left-3.5 top-1/2 -translate-y-1/2">@</span>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))}
                        placeholder="ahmed.dev"
                        className="w-full h-11 pl-8 pr-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/70 border border-slate-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5">
                      كلمة المرور (6 أحرف فأكثر)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-11 pr-10 pl-10 rounded-xl bg-slate-50 dark:bg-zinc-800/70 border border-slate-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label="إظهار كلمة المرور"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl font-semibold text-sm text-white transition-all flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
              >
                {loading
                  ? 'جاري المعالجة...'
                  : mode === 'register'
                    ? 'إنشاء الحساب والدخول'
                    : 'تسجيل الدخول'}
              </button>

              {canInitializeOfficial && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
                  <p className="text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                    هذا الحساب الرسمي غير مهيأ بكلمة مرور محفوظة في إعدادات الخادم بعد. اضغط أدناه لاعتماد كلمة المرور الحالية والدخول مباشرة.
                  </p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleInitializeOfficialAccount}
                    className="w-full h-10 rounded-xl font-semibold text-xs text-white bg-emerald-600 hover:bg-emerald-700 transition"
                  >
                    اعتماد كلمة المرور والدخول للحساب الرسمي
                  </button>
                </div>
              )}

              {mode === 'login' && (
                <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRestoreBox((v) => !v);
                      setError(null);
                    }}
                    className="w-full py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center justify-center gap-1.5 transition"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{showRestoreBox ? 'إخفاء استعادة النسخة' : 'استعادة حسابك من نسخة محفوظة'}</span>
                  </button>

                  {showRestoreBox && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700 space-y-2.5">
                      <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                        اختر ملف نسخة الحساب الذي حفظته مسبقاً من ملفك الشخصي ثم أدخل كلمة المرور للدخول فوراً:
                      </p>
                      <label className="w-full h-10 px-3 rounded-xl border border-dashed border-emerald-400 dark:border-emerald-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-2 cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition">
                        <Upload className="w-4 h-4" />
                        <span>
                          {restoreUsernameLabel
                            ? `تم اختيار حساب @${restoreUsernameLabel}`
                            : 'اختيار ملف نسخة الحساب (.json)'}
                        </span>
                        <input
                          type="file"
                          accept="application/json,.json"
                          onChange={handlePickRestoreFile}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="password"
                        value={restorePassword}
                        onChange={(e) => setRestorePassword(e.target.value)}
                        placeholder="أدخل كلمة مرور الحساب للتحقق"
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={loading || !restoreBackupJson}
                        onClick={handleRestoreAccountSubmit}
                        className="w-full h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition"
                      >
                        {loading ? 'جاري الاستعادة...' : 'استعادة الحساب والدخول'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </form>
          </div>
        </section>
      </main>
    </div>
  );
};
