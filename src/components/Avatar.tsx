import React from 'react';
import { BadgeCheck, ShieldCheck, Users } from 'lucide-react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  hasStory?: boolean;
  storySeen?: boolean;
  isGroup?: boolean;
  isVerified?: boolean;
  isAdmin?: boolean;
  onClick?: () => void;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  isOnline = false,
  hasStory = false,
  storySeen = false,
  isGroup = false,
  onClick,
}) => {
  const initials = (name || '؟')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const inner = (
    <div
      className={`relative rounded-full overflow-hidden flex items-center justify-center font-semibold shrink-0 bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 ${SIZE_MAP[size]}`}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : isGroup ? (
        <Users className="w-1/2 h-1/2 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );

  const wrapped = hasStory ? (
    <div
      className={`p-[2.5px] rounded-full shrink-0 ${
        storySeen ? 'bg-slate-300 dark:bg-zinc-700' : 'story-ring-gradient'
      }`}
    >
      <div className="p-[2px] rounded-full bg-white dark:bg-zinc-950">{inner}</div>
    </div>
  ) : (
    inner
  );

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex shrink-0 ${onClick ? 'cursor-pointer' : ''}`}
    >
      {wrapped}
      {isOnline && (
        <span
          title="متصل الآن"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-950"
        />
      )}
    </div>
  );
};

export const UserBadges: React.FC<{
  isVerified?: boolean;
  isAdmin?: boolean;
  isAssistantAdmin?: boolean;
}> = ({ isVerified, isAssistantAdmin }) => {
  if (!isVerified && !isAssistantAdmin) return null;
  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      {isVerified && (
        <BadgeCheck
          className="w-4 h-4 text-emerald-500 inline shrink-0"
          aria-label="الحساب الرسمي الموثق"
        />
      )}
      {isAssistantAdmin && (
        <span
          title="مساعد المدير"
          aria-label="مساعد المدير"
          className="inline-flex items-center shrink-0"
        >
          <ShieldCheck className="w-4 h-4 text-indigo-500 inline shrink-0" />
        </span>
      )}
    </span>
  );
};
