import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type DeviceModePreference = 'auto' | 'phone' | 'tablet' | 'desktop';
export type ResolvedDeviceMode = 'phone' | 'tablet' | 'desktop';

const DEVICE_MODE_STORAGE_KEY = 'inwhatgrap_device_mode';

function readSavedDevicePreference(): DeviceModePreference {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'auto';
    const raw = window.localStorage.getItem(DEVICE_MODE_STORAGE_KEY);
    if (raw === 'phone' || raw === 'tablet' || raw === 'desktop' || raw === 'auto') {
      return raw;
    }
  } catch {
    // ignore storage restrictions
  }
  return 'auto';
}

export function resolveDeviceModeFromWidth(width: number): ResolvedDeviceMode {
  if (width < 768) return 'phone';
  if (width < 1180) return 'tablet';
  return 'desktop';
}

interface DeviceLayoutContextValue {
  preference: DeviceModePreference;
  resolvedMode: ResolvedDeviceMode;
  viewportWidth: number;
  setPreference: (next: DeviceModePreference) => void;
}

const DeviceLayoutContext = createContext<DeviceLayoutContextValue>({
  preference: 'auto',
  resolvedMode: 'desktop',
  viewportWidth: 1280,
  setPreference: () => {},
});

export const DeviceLayoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preference, setPreferenceState] = useState<DeviceModePreference>(() =>
    readSavedDevicePreference()
  );
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const setPreference = useCallback((next: DeviceModePreference) => {
    setPreferenceState(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(DEVICE_MODE_STORAGE_KEY, next);
      }
    } catch {
      // ignore
    }
  }, []);

  const resolvedMode = useMemo<ResolvedDeviceMode>(() => {
    if (preference !== 'auto') return preference;
    return resolveDeviceModeFromWidth(viewportWidth);
  }, [preference, viewportWidth]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-device-mode', resolvedMode);
    }
  }, [resolvedMode]);

  const value = useMemo(
    () => ({
      preference,
      resolvedMode,
      viewportWidth,
      setPreference,
    }),
    [preference, resolvedMode, viewportWidth, setPreference]
  );

  return (
    <DeviceLayoutContext.Provider value={value}>{children}</DeviceLayoutContext.Provider>
  );
};

export function useDeviceLayout(): DeviceLayoutContextValue {
  return useContext(DeviceLayoutContext);
}
