import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { User } from '../types';
import type { SavedAccountSession } from '../utils/api';
import { apiRequest } from '../utils/api';
import { Avatar, UserBadges } from './Avatar';

interface AccountSwitcherModalProps {
  activeUser: User;
  savedAccounts: SavedAccountSession[];
  switchingAccountId: string | null;
  onClose: () => void;
  onSwitchAccount: (account: SavedAccountSession) => Promise<void>;
  onRemoveAccount: (account: SavedAccountSession) => void;
  onAddedAccount: (token: string, user: User) => Promise<void>;
}

type AddMode = 'login' | 'register';

export const AccountSwitcherModal: React.FC<AccountSwitcherModalProps> = ({
  activeUser,
  savedAccounts,
  switchingAccountId,
  onClose,
  onSwitchAccount,
  onRemoveAccount,
  onAddedAccount,
}) => {
  const [showAddForm, setShowAddForm] = useState(savedAccounts.length <= 1);
  const [addMode, setAddMode] = useState<AddMode>('login');

  const [identifier, setIdentifier] = useState('');
  const [contact, setContact] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (addMode === 'login') {
        const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier: identifier.trim(), password }),
        });
        if (!res?.token || !res?.user?.id) {
          throw new Error('تعذر استلام بيانات الحساب من الخادم.');
        }
        await onAddedAccount(res.token, res.user);
      } else {
        const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            contact: contact.trim(),
            fullName: fullName.trim(),
            username: username.trim(),
            password,
          }),
        });
        if (!res?.token || !res?.user?.id) {
          throw new Error('تعذر استلام بيانات الحساب من الخادم.');
        }
        await onAddedAccount(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة الحساب.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                تبديل الحساب أو إضافة حساب
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                انتقل بين حساباتك بضغطة واحدة كما في انستغرام
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 transition"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Saved Accounts List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
              الحسابات المسجّلة على هذا الجهاز ({savedAccounts.length})
            </span>
          </div>

          <div className="space-y-2">
            {savedAccounts.map((acc) => {
              const isCurrent = acc.id === activeUser.id;
              const isSwitching = switchingAccountId === acc.id;

              return (
                <div
                  key={acc.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition ${
                    isCurrent
                      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/40 hover:border-slate-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isCurrent || Boolean(switchingAccountId)}
                    onClick={() => onSwitchAccount(acc)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-right disabled:cursor-default"
                  >
                    <Avatar src={acc.avatarUrl} name={acc.fullName} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {acc.fullName}
                        </span>
                        <UserBadges
                          isVerified={acc.isVerified}
                          isAdmin={acc.role === 'admin'}
                          isAssistantAdmin={acc.role === 'assistant_admin'}
                        />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate" dir="ltr">
                        @{acc.username}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>نشط</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(switchingAccountId)}
                        onClick={() => onSwitchAccount(acc)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5 transition"
                      >
                        {isSwitching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{isSwitching ? 'جاري التبديل...' : 'تبديل'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={Boolean(switchingAccountId)}
                      onClick={() => onRemoveAccount(acc)}
                      title={isCurrent ? 'تسجيل الخروج من هذا الحساب' : 'إزالة الحساب من هذا الجهاز'}
                      aria-label={isCurrent ? 'تسجيل الخروج' : 'إزالة الحساب'}
                      className="w-8 h-8 rounded-xl border border-slate-200 dark:border-zinc-700 flex items-center justify-center text-slate-500 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                    >
                      {isCurrent ? <LogOut className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Toggle Add Another Account */}
        <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-3">
          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setError(null);
            }}
            className="w-full py-2.5 px-4 rounded-2xl border border-dashed border-emerald-400 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>{showAddForm ? 'إخفاء نموذج إضافة حساب آخر' : 'إضافة حساب آخر (دخول أو حساب جديد)'}</span>
          </button>

          {showAddForm && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-800/50 border border-slate-200 dark:border-zinc-700/80 space-y-3.5">
              {/* Segmented Tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-zinc-900 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('login');
                    setError(null);
                  }}
                  className={`flex-1 py-2 px-2.5 text-xs font-semibold rounded-lg transition ${
                    addMode === 'login'
                      ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  تسجيل دخول لحساب موجود
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('register');
                    setError(null);
                  }}
                  className={`flex-1 py-2 px-2.5 text-xs font-semibold rounded-lg transition ${
                    addMode === 'register'
                      ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  إنشاء حساب جديد
                </button>
              </div>

              {error && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <form onSubmit={handleAddSubmit} className="space-y-3">
                {addMode === 'login' ? (
                  <>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                        اسم المستخدم، البريد أو الهاتف
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="username أو البريد الإلكتروني"
                          className="w-full h-10 pr-9 pl-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                        رقم الهاتف أو البريد الإلكتروني
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={contact}
                          onChange={(e) => setContact(e.target.value)}
                          placeholder="name@example.com أو +968..."
                          className="w-full h-10 pr-9 pl-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                        الاسم الكامل
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="مثال: سالم الحارثي"
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                        اسم المستخدم (بالإنجليزية)
                      </label>
                      <div className="relative" dir="ltr">
                        <span className="text-slate-400 text-xs absolute left-3 top-1/2 -translate-y-1/2">@</span>
                        <input
                          type="text"
                          required
                          value={username}
                          onChange={(e) =>
                            setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))
                          }
                          placeholder="salim.om"
                          className="w-full h-10 pl-7 pr-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                    كلمة المرور {addMode === 'register' ? '(6 أحرف فأكثر)' : ''}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={addMode === 'register' ? 6 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-10 pr-9 pl-9 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="إظهار كلمة المرور"
                    >
                      {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {submitting
                      ? 'جاري إضافة الحساب...'
                      : addMode === 'login'
                        ? 'إضافة الحساب والتبديل إليه'
                        : 'إنشاء الحساب الجديد والتبديل إليه'}
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
