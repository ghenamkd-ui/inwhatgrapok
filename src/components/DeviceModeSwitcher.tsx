import React from 'react';
import { Monitor, MonitorSmartphone, Smartphone, Tablet } from 'lucide-react';
import {
  type DeviceModePreference,
  useDeviceLayout,
} from '../contexts/DeviceLayoutContext';

const OPTIONS: Array<{
  id: DeviceModePreference;
  label: string;
  shortLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'auto', label: 'تلقائي', shortLabel: 'تلقائي', Icon: MonitorSmartphone },
  { id: 'phone', label: 'الهاتف', shortLabel: 'الهاتف', Icon: Smartphone },
  { id: 'tablet', label: 'الآيباد', shortLabel: 'الآيباد', Icon: Tablet },
  { id: 'desktop', label: 'الكمبيوتر', shortLabel: 'الكمبيوتر', Icon: Monitor },
];

export const DeviceModeSelector: React.FC<{
  onChanged?: (next: DeviceModePreference) => void;
}> = ({ onChanged }) => {
  const { preference, resolvedMode, setPreference } = useDeviceLayout();

  const resolvedLabel =
    resolvedMode === 'phone' ? 'الهاتف' : resolvedMode === 'tablet' ? 'الآيباد' : 'الكمبيوتر';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-0.5 text-xs">
        <span className="font-bold text-slate-800 dark:text-zinc-100">وضع الشاشة المخصص</span>
        <span className="text-[11px] text-slate-500 dark:text-zinc-400">
          الوضع النشط: {resolvedLabel}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-zinc-700/70">
        {OPTIONS.map(({ id, label, Icon }) => {
          const active = preference === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPreference(id);
                onChanged?.(id);
              }}
              className={`min-h-[44px] px-1.5 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-semibold whitespace-nowrap transition ${
                active
                  ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-300 shadow-sm border border-emerald-200 dark:border-emerald-800'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const DeviceModeCycleButton: React.FC<{
  onCycle?: (next: DeviceModePreference) => void;
  compact?: boolean;
}> = ({ onCycle, compact = false }) => {
  const { preference, resolvedMode, setPreference } = useDeviceLayout();

  const handleNext = () => {
    const order: DeviceModePreference[] = ['auto', 'phone', 'tablet', 'desktop'];
    const idx = order.indexOf(preference);
    const next = order[(idx + 1) % order.length];
    setPreference(next);
    onCycle?.(next);
  };

  const ActiveIcon =
    resolvedMode === 'phone'
      ? Smartphone
      : resolvedMode === 'tablet'
        ? Tablet
        : Monitor;

  const activeName =
    preference === 'auto'
      ? resolvedMode === 'phone'
        ? 'تلقائي · هاتف'
        : resolvedMode === 'tablet'
          ? 'تلقائي · آيباد'
          : 'تلقائي · كمبيوتر'
      : preference === 'phone'
        ? 'وضع الهاتف'
        : preference === 'tablet'
          ? 'وضع الآيباد'
          : 'وضع الكمبيوتر';

  return (
    <button
      type="button"
      onClick={handleNext}
      className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition"
      title={`تغيير وضع الشاشة (الحالي: ${activeName})`}
      aria-label="تغيير وضع الشاشة"
    >
      <ActiveIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
      {!compact && <span className="hidden sm:inline">{activeName}</span>}
    </button>
  );
};
