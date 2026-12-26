import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import { AssignmentSubmission } from '../../lib/types';
import { EmptyState, LoadingRows, PageHeader, StatusText } from '../../components/UIPrimitives';

const STATUS_TABS = [
  'all',
  'submitted',
  'under_review',
  'correction_required',
  'approved',
  'paid',
  'rejected',
];

export function StudentSubmissions() {
  const { firebaseUser } = useAuth();
  const [items, setItems] = useState<AssignmentSubmission[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const unsub = onSnapshot(
      query(collection(db, 'assignmentSubmissions'), where('studentId', '==', firebaseUser.uid), limit(150)),
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setItems(rows);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return unsub;
  }, [firebaseUser?.uid]);

  const filtered =
    statusFilter === 'all' ? items : items.filter((s) => s.status === statusFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Submissions"
        subtitle="Track review progress, reviewer feedback, correction requests, and approved assignment rewards in real time."
      />

      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === st
                ? 'bg-[#00D98B]/15 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {st === 'all' ? `All (${items.length})` : formatStatusLabel(st)}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={statusFilter === 'all' ? 'No assignment submissions yet' : 'No submissions match this status'}
          description="Browse open assignments, complete the requirements, and upload your work to track reviews here."
          action={
            <Link to="/dashboard/assignments" className="px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold">
              Explore Assignments
            </Link>
          }
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Assignment</th>
                  <th className="px-5 py-3.5 font-medium">Submitted</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Reward</th>
                  <th className="px-5 py-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-4">
                      <p className="font-medium text-[#F8FAFC]">{s.assignmentTitle || s.assignmentId}</p>
                      {s.reviewerFeedback && (
                        <p className="text-xs text-[#94A3B8] mt-1 line-clamp-1">Feedback: {s.reviewerFeedback}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-[#94A3B8] whitespace-nowrap tabular-nums">
                      {formatDateTime(s.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusText status={s.status} />
                    </td>
                    <td className="px-5 py-4 text-right font-mono text-xs font-semibold text-[#00D98B] tabular-nums whitespace-nowrap">
                      {formatMoney(s.rewardAmount, s.currency)}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <Link
                        to={`/dashboard/assignments/${s.assignmentId}`}
                        className="text-xs font-medium text-[#38BDF8] hover:underline"
                      >
                        {s.status === 'correction_required' ? 'Resubmit' : 'View'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
