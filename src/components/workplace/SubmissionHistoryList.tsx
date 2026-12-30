import React from 'react';
import { Download, History } from 'lucide-react';
import { formatDateTime, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import { TaskSubmissionRecord } from '../../lib/types';

export function SubmissionHistoryList({
  submissions,
  title = 'Deliverable Version History',
}: {
  submissions: TaskSubmissionRecord[];
  title?: string;
}) {
  if (!submissions.length) return null;

  const sorted = [...submissions].sort((a, b) => b.version - a.version);

  return (
    <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
        <History className="w-3.5 h-3.5 text-[#38BDF8]" />
        <span>{title} ({sorted.length})</span>
      </p>
      <div className="divide-y divide-white/[0.06] rounded-xl bg-[#070E1A] border border-white/[0.07]">
        {sorted.map((sub) => (
          <div key={sub.id} className="px-4 py-3 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#94A3B8]">
                <span className="font-mono font-semibold text-[#F8FAFC]">v{sub.version}</span>
                <span aria-hidden="true">·</span>
                <span className={getStatusColorClass(sub.status)}>{formatStatusLabel(sub.status)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatDateTime(sub.createdAt)}</span>
              </div>
              {sub.fileUrl && (
                <a
                  href={sub.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#38BDF8] hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[180px]">{sub.fileName || 'Download file'}</span>
                </a>
              )}
            </div>
            {sub.notes && <p className="text-[#CBD5E1] leading-relaxed">{sub.notes}</p>}
            {sub.reviewerFeedback && (
              <p className="text-amber-200/90 leading-relaxed">
                Reviewer feedback: {sub.reviewerFeedback}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
