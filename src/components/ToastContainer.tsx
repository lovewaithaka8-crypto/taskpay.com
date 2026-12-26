import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { usePlatform } from '../contexts/PlatformContext';

export function ToastContainer() {
  const { toasts, dismissToast } = usePlatform();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto glass-surface rounded-xl px-4 py-3 flex items-start gap-3 shadow-2xl border border-white/10"
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#00D98B] shrink-0 mt-0.5" />}
          {t.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
          {t.type === 'info' && <Info className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />}
          <p className="text-sm text-[#F8FAFC] leading-snug flex-1">{t.message}</p>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="text-[#94A3B8] hover:text-[#F8FAFC] transition-colors shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
