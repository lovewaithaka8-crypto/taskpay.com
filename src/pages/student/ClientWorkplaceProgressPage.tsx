import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Briefcase, CheckCircle2, Circle } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime, formatMoney } from '../../lib/constants';
import { EmptyState, LoadingRows, PageHeader, StatusText, primaryBtnClass } from '../../components/UIPrimitives';

const TEN_STEPS = [
  'Drafted',
  'Published',
  'Receiving Proposals',
  'Provider Selected',
  'In Progress',
  'Draft Submitted',
  'Client Review',
  'Corrections / QA',
  'Approved',
  'Completed & Settled',
];

function mapStatusToStepIndex(status: string): number {
  switch (status) {
    case 'draft':
      return 0;
    case 'open':
      return 2;
    case 'assigned':
    case 'in_progress':
      return 4;
    case 'submitted':
      return 5;
    case 'under_review':
      return 6;
    case 'correction_required':
      return 7;
    case 'approved':
      return 8;
    case 'completed':
    case 'paid':
      return 9;
    default:
      return 1;
  }
}

export function ClientWorkplaceProgressPage() {
  const { firebaseUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Array<Record<string, any>>>([]);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    let active = true;
    (async () => {
      try {
        const [taskSnap, subSnap] = await Promise.all([
          getDocs(query(collection(db, 'marketplaceTasks'), where('clientId', '==', uid), limit(30))).catch(() => null),
          getDocs(query(collection(db, 'assignmentSubmissions'), where('userId', '==', uid), limit(30))).catch(() => null),
        ]);
        if (!active) return;
        const combined: Array<Record<string, any>> = [
          ...(taskSnap?.docs.map((d) => ({ id: d.id, source: 'Task', ...(d.data() as Record<string, any>) })) || []),
          ...(subSnap?.docs.map((d) => ({
            id: d.id,
            source: 'Assignment',
            title: d.data().assignmentTitle || d.data().assignmentId,
            budget: d.data().rewardAmount || 0,
            ...(d.data() as Record<string, any>),
          })) || []),
        ].sort((a: Record<string, any>, b: Record<string, any>) =>
          String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
        );
        setItems(combined);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Workplace"
        subtitle="Track every active task and assignment across the 10-step delivery workflow from posting through settlement."
        action={
          <Link to="/client/post-task" className={primaryBtnClass}>
            Post a New Task
          </Link>
        }
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="w-8 h-8" />}
          title="Your workplace is clear"
          description="Post a marketplace task or submit an assignment to track live 10-step milestone progress here."
          action={
            <Link to="/client/post-task" className={primaryBtnClass}>
              Post Your First Task
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {items.map((item) => {
            const currentStep = mapStatusToStepIndex(String(item.status || 'draft'));
            return (
              <div key={`${item.source}_${item.id}`} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#38BDF8] font-medium">{item.source}</p>
                    <h3 className="text-lg font-semibold text-[#F8FAFC]">{item.title || 'Active Item'}</h3>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      Updated {formatDateTime(item.updatedAt || item.createdAt)} · Value: {formatMoney(Number(item.budget || 0), item.currency || 'USD')}
                    </p>
                  </div>
                  <StatusText status={item.status} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2 pt-2">
                  {TEN_STEPS.map((label, idx) => {
                    const done = idx <= currentStep;
                    return (
                      <div
                        key={label}
                        className={`rounded-xl border p-2.5 text-[11px] flex flex-col items-start gap-1.5 ${
                          done
                            ? 'bg-[#00D98B]/10 border-[#00D98B]/30 text-[#F8FAFC]'
                            : 'bg-[#080F1B] border-white/[0.06] text-[#64748B]'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#00D98B]" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 text-[#475569]" />
                        )}
                        <span className="leading-tight font-medium">{idx + 1}. {label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
