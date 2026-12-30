import React from 'react';
import { X } from 'lucide-react';
import { formatStatusLabel, getStatusColorClass } from '../lib/constants';

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
      <div>
        <h1 className="tp-page-title text-[#F8FAFC]">{title}</h1>
        {subtitle && <p className="text-[15px] text-[#94A3B8] mt-1.5 max-w-2xl leading-relaxed">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2.5">{action}</div>}
    </div>
  );
}

export function MetricBlock({
  label,
  value,
  hint,
  accent = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: 'default' | 'emerald' | 'blue' | 'purple';
}) {
  const valueClass =
    accent === 'emerald'
      ? 'text-[#00D98B]'
      : accent === 'blue'
      ? 'text-[#38BDF8]'
      : accent === 'purple'
      ? 'text-[#8B5CF6]'
      : 'text-[#F8FAFC]';

  return (
    <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-2">
      <p className="text-[13px] font-medium text-[#94A3B8]">{label}</p>
      <p className={`num-currency text-[24px] sm:text-[26px] font-bold tracking-tight ${valueClass}`}>{value}</p>
      {hint && <p className="text-[12px] text-[#94A3B8]/80">{hint}</p>}
    </div>
  );
}

export function StatusText({ status }: { status?: string }) {
  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${getStatusColorClass(status)}`}>
      {formatStatusLabel(status)}
    </span>
  );
}

export function StatusBadge({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${className}`}>
      {label}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="bg-[#0D1726]/55 backdrop-blur-md border border-white/[0.09] rounded-2xl px-6 py-14 text-center flex flex-col items-center justify-center shadow-[0_16px_40px_-24px_rgba(0,0,0,0.7)]">
      {icon && <div className="mb-4 text-[#94A3B8]/70">{icon}</div>}
      <h3 className="tp-card-title text-[#F8FAFC] mb-1.5">{title}</h3>
      <p className="text-[15px] text-[#94A3B8] max-w-md leading-relaxed mb-6">{description}</p>
      {action}
    </div>
  );
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 rounded-xl bg-[#0D1726]/80 border border-white/[0.06] animate-pulse"
        />
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050A12]/80 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-[#0D1726] border border-white/10 rounded-2xl shadow-2xl my-8 overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-white/[0.08]">
          <div>
            <h2 className="tp-card-title text-[#F8FAFC]">{title}</h2>
            {subtitle && <p className="text-[13px] text-[#94A3B8] mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-5 max-h-[75vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (failed || !src) {
    return (
      <div
        className={`bg-gradient-to-br from-[#0D1726] via-[#080F1B] to-[#050A12] border border-white/[0.08] flex items-center justify-center p-6 text-center ${className}`}
      >
        <span className="text-sm font-medium text-[#94A3B8]">{fallbackTitle || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export const inputClass =
  'w-full rounded-xl bg-[#080F1B] border border-white/[0.1] px-4 py-2.5 text-[15px] font-body text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00D98B] focus:outline-none transition-colors';

export const labelClass = 'block text-[13px] font-medium text-[#CBD5E1] mb-1.5 font-body';

export const primaryBtnClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#00D98B] px-5 py-2.5 text-[14px] font-semibold font-body text-[#050A12] hover:bg-[#00c47d] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const secondaryBtnClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.06] border border-white/[0.1] px-4 py-2.5 text-[14px] font-medium font-body text-[#F8FAFC] hover:bg-white/[0.1] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const dangerBtnClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-2 text-[14px] font-medium font-body text-rose-300 hover:bg-rose-500/25 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer';
