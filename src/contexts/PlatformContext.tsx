import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DEFAULT_LEGAL_SETTINGS, DEFAULT_PLATFORM_SETTINGS, DEFAULT_PORTAL_SETTINGS } from '../lib/constants';
import { ApplicationPortalSettings, LegalSettings, PlatformSettings } from '../lib/types';
import { makeId } from '../lib/validators';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface PlatformContextValue {
  settings: PlatformSettings;
  portalSettings: ApplicationPortalSettings;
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
  const [portalSettings, setPortalSettings] = useState<ApplicationPortalSettings>(DEFAULT_PORTAL_SETTINGS);
  const [legal, setLegal] = useState<LegalSettings>(DEFAULT_LEGAL_SETTINGS);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const refreshSettings = useCallback(async () => {
    try {
      const [pubSnap, legSnap, portalSnap] = await Promise.all([
        getDoc(doc(db, 'platformSettings', 'public')),
        getDoc(doc(db, 'platformSettings', 'legal')),
        getDoc(doc(db, 'platformSettings', 'portal')),
      ]);
      if (pubSnap.exists()) {
        setSettings({ ...DEFAULT_PLATFORM_SETTINGS, ...(pubSnap.data() as Partial<PlatformSettings>) });
      }
      if (legSnap.exists()) {
        setLegal({ ...DEFAULT_LEGAL_SETTINGS, ...(legSnap.data() as Partial<LegalSettings>) });
      }
      if (portalSnap.exists()) {
        setPortalSettings({
          ...DEFAULT_PORTAL_SETTINGS,
          ...(portalSnap.data() as Partial<ApplicationPortalSettings>),
        });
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

  // Dynamically sync browser title, favicon, and configured accent colors when portal settings update
  useEffect(() => {
    if (portalSettings.websiteName) {
      document.title = portalSettings.tagline
        ? `${portalSettings.websiteName} — ${portalSettings.tagline}`
        : portalSettings.websiteName;
    }
    if (portalSettings.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = portalSettings.faviconUrl;
    }
    if (portalSettings.brandAccentPrimary) {
      document.documentElement.style.setProperty('--taskpay-accent-primary', portalSettings.brandAccentPrimary);
    }
    if (portalSettings.brandAccentSecondary) {
      document.documentElement.style.setProperty('--taskpay-accent-secondary', portalSettings.brandAccentSecondary);
    }
  }, [
    portalSettings.websiteName,
    portalSettings.tagline,
    portalSettings.faviconUrl,
    portalSettings.brandAccentPrimary,
    portalSettings.brandAccentSecondary,
  ]);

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
        portalSettings,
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
