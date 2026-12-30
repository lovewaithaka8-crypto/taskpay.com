import React from 'react';
import { AlertTriangle, Check, XCircle } from 'lucide-react';
import { formatStatusLabel } from '../../lib/constants';
import { MarketplaceTaskStatus } from '../../lib/types';

const STAGES: Array<{ key: string; label: string; matches: MarketplaceTaskStatus[] }> = [
  { key: 'open', label: 'Open', matches: ['draft', 'published', 'open'] },
  { key: 'proposal', label: 'Proposals', matches: ['proposal_pending', 'under_review'] },
  { key: 'assigned', label: 'Assigned', matches: ['assigned', 'accepted'] },
  { key: 'in_progress', label: 'In Progress', matches: ['in_progress'] },
  { key: 'submitted', label: 'Submitted', matches: ['submitted', 'resubmitted'] },
  { key: 'review', label: 'Review', matches: ['under_client_review', 'under_admin_review', 'correction_requested'] },
  { key: 'completed', label: 'Completed', matches: ['approved', 'completed'] },
];

export function JobLifecycleBar({ status }: { status: MarketplaceTaskStatus }) {
  if (status === 'cancelled') {
    return (
      <div className="flex items-center gap-2 text-xs text-rose-300 pt-2">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>This job was cancelled.</span>
      </div>
    );
  }

  const activeIdx = STAGES.findIndex((s) => s.matches.includes(status));

  return (
    <div className="space-y-2 pt-2">
      <div className="grid grid-cols-7 gap-1.5" role="list" aria-label={`Job status: ${formatStatusLabel(status)}`}>
        {STAGES.map((stage, idx) => {
          const isComplete = activeIdx > idx || (activeIdx === STAGES.length - 1 && idx === STAGES.length - 1);
          const isCurrent = activeIdx === idx && status !== 'completed';
          const isWarning = isCurrent && status === 'correction_requested';
          const isDisputed = status === 'disputed' && idx === 5;
          const barClass = isDisputed
            ? 'bg-rose-400'
            : isWarning
            ? 'bg-amber-400'
            : isComplete
            ? 'bg-[#00D98B]'
            : isCurrent
            ? 'bg-[#38BDF8]'
            : 'bg-white/[0.08]';

          return (
            <div key={stage.key} className="space-y-1 min-w-0" role="listitem">
              <div className={`h-1.5 rounded-full transition-colors ${barClass}`} />
              <p
                className={`text-[10px] truncate hidden sm:flex items-center gap-0.5 ${
                  isComplete
                    ? 'text-[#00D98B]'
                    : isWarning
                    ? 'text-amber-300'
                    : isDisputed
                    ? 'text-rose-300'
                    : isCurrent
                    ? 'text-[#38BDF8]'
                    : 'text-[#64748B]'
                }`}
              >
                {isComplete && <Check className="w-2.5 h-2.5 shrink-0" />}
                <span className="truncate">{stage.label}</span>
              </p>
            </div>
          );
        })}
      </div>
      {status === 'disputed' && (
        <p className="flex items-center gap-1.5 text-xs text-rose-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Dispute active — awaiting administrator review and resolution.</span>
        </p>
      )}
      {status === 'correction_requested' && (
        <p className="flex items-center gap-1.5 text-xs text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Correction requested — worker must resubmit a revised version.</span>
        </p>
      )}
    </div>
  );
}
