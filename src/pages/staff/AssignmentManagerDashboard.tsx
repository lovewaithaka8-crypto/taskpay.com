import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { ArrowRight, Briefcase, CalendarClock, ClipboardCheck } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatDate, formatMoney } from '../../lib/constants';
import { Assignment } from '../../lib/types';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  PageHeader,
  StatusText,
} from '../../components/UIPrimitives';

export function AssignmentManagerDashboard() {
  const { hasPermission } = useAuth();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(collection(db, 'assignments'));
        if (!active) return;
        setAssignments(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const openCount = assignments.filter((a) => a.status === 'open').length;
  const draftCount = assignments.filter((a) => a.status === 'draft').length;
  const pausedCount = assignments.filter((a) => a.status === 'paused').length;
  const closedCount = assignments.filter((a) => a.status === 'closed' || a.status === 'archived').length;
  const totalSubmissions = assignments.reduce((s, a) => s + (a.submissionCount || 0), 0);

  const upcomingDeadlines = assignments
    .filter((a) => a.status === 'open' && a.deadline)
    .sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''))
    .slice(0, 6);

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Assignment Manager Workplace"
        subtitle="Create, publish, schedule, and manage assignments, deadlines, rewards, and task availability."
        action={
          <div className="flex flex-wrap gap-2.5">
            {hasPermission('review_submissions') && (
              <Link
                to="/staff/assignments"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0D1726] border border-white/[0.1] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#38BDF8]/50 whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4 text-[#38BDF8]" />
                Submission Reviews
              </Link>
            )}
            <Link
              to="/staff/manage-assignments"
              className="inline-flex items-center gap-2 rounded-xl bg-[#00D98B] px-4 py-2.5 text-xs font-semibold text-[#050A12] hover:bg-[#00c47d] whitespace-nowrap"
            >
              <Briefcase className="w-4 h-4" />
              Manage Assignments
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricBlock label="Open" value={openCount} hint="Live for students" accent="emerald" />
        <MetricBlock label="Drafts" value={draftCount} hint="Awaiting publish" accent="blue" />
        <MetricBlock label="Paused" value={pausedCount} hint="Temporarily held" />
        <MetricBlock label="Closed / Archived" value={closedCount} hint="Ended tasks" />
        <MetricBlock label="Total Submissions" value={totalSubmissions} hint="Across all briefs" accent="purple" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#F8FAFC]">Recent Assignments</h2>
            <Link
              to="/staff/manage-assignments"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:underline whitespace-nowrap"
            >
              Open manager <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {assignments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No assignments published yet"
                description="Create your first digital task brief in Manage Assignments."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-5 py-3 font-medium">Title / Category</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Reward</th>
                    <th className="px-5 py-3 font-medium text-right">Submissions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {assignments.slice(0, 8).map((a) => (
                    <tr key={a.id}>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-medium text-[#F8FAFC]">{a.title}</p>
                        <p className="text-[#94A3B8]">{a.category}</p>
                      </td>
                      <td className="px-5 py-3.5"><StatusText status={a.status} /></td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#00D98B] tabular-nums whitespace-nowrap">
                        {formatMoney(a.rewardAmount, a.currency || 'USD')}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                        {a.submissionCount || 0}
                        {a.maxSubmissions ? ` / ${a.maxSubmissions}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#38BDF8]" />
            <h2 className="text-base font-bold text-[#F8FAFC]">Upcoming Deadline Watch</h2>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <p className="px-6 py-8 text-xs text-[#94A3B8]">
              No open assignments have scheduled deadlines right now.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {upcomingDeadlines.map((a) => (
                <div key={a.id} className="px-6 py-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#F8FAFC] truncate">{a.title}</p>
                    <p className="text-[#94A3B8] mt-0.5">Due {formatDate(a.deadline)}</p>
                  </div>
                  <span className="font-mono text-[#00D98B] shrink-0">
                    {formatMoney(a.rewardAmount, a.currency || 'USD')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
