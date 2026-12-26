import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DEFAULT_LEGAL_SETTINGS, DEFAULT_PLATFORM_SETTINGS } from '../lib/constants';
import { LegalSettings, PlatformSettings } from '../lib/types';
import { makeId } from '../lib/validators';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface PlatformContextValue {
  settings: PlatformSettings;
  legal: LegalSettings;
  loadingSettings: boolean;
  refreshSettings: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [legal, setLegal] = useState<LegalSettings>(DEFAULT_LEGAL_SETTINGS);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const refreshSettings = useCallback(async () => {
    try {
      const [pubSnap, legSnap] = await Promise.all([
        getDoc(doc(db, 'platformSettings', 'public')),
        getDoc(doc(db, 'platformSettings', 'legal')),
      ]);
      if (pubSnap.exists()) {
        setSettings({ ...DEFAULT_PLATFORM_SETTINGS, ...(pubSnap.data() as Partial<PlatformSettings>) });
      }
      if (legSnap.exists()) {
        setLegal({ ...DEFAULT_LEGAL_SETTINGS, ...(legSnap.data() as Partial<LegalSettings>) });
      }
    } catch {
      // Defaults remain active before Super Admin saves settings
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  return (
    <PlatformContext.Provider
      value={{
        settings,
        legal,
        loadingSettings,
        refreshSettings,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
