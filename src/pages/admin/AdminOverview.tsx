import React, { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { ROLE_LABELS, formatMoney } from '../../lib/constants';
import {
  Assignment,
  AssignmentSubmission,
  UserRecord,
  VideoCampaign,
  VideoCompletion,
  WalletTransaction,
  Withdrawal,
} from '../../lib/types';
import { LoadingRows, MetricBlock, PageHeader } from '../../components/UIPrimitives';

export function AdminOverview() {
  const { effectiveRole, hasPermission } = useAuth();
  const { settings } = usePlatform();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalStudents: 0,
    pendingStudents: 0,
    activeStudents: 0,
    suspendedStudents: 0,
    totalAssignments: 0,
    pendingSubmissions: 0,
    approvedSubmissions: 0,
    activeVideos: 0,
    pendingVideoReviews: 0,
    totalCredited: 0,
    pendingWithdrawals: 0,
    completedWithdrawals: 0,
  });

  const canStudents = hasPermission('manage_students');
  const canAssignments = hasPermission('manage_assignments') || hasPermission('review_submissions');
  const canVideos = hasPermission('manage_videos') || hasPermission('review_videos');
  const canFinance = hasPermission('view_finance') || hasPermission('manage_withdrawals');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [uRes, aRes, subRes, vRes, vcRes, txRes, wdRes] = await Promise.allSettled([
          canStudents ? getDocs(collection(db, 'users')) : Promise.resolve(null),
          canAssignments ? getDocs(collection(db, 'assignments')) : Promise.resolve(null),
          canAssignments ? getDocs(collection(db, 'assignmentSubmissions')) : Promise.resolve(null),
          canVideos ? getDocs(collection(db, 'videoCampaigns')) : Promise.resolve(null),
          canVideos ? getDocs(collection(db, 'videoCompletions')) : Promise.resolve(null),
          canFinance ? getDocs(collection(db, 'walletTransactions')) : Promise.resolve(null),
          canFinance ? getDocs(collection(db, 'withdrawals')) : Promise.resolve(null),
        ]);
        if (!active) return;

        const students =
          uRes.status === 'fulfilled' && uRes.value
            ? uRes.value.docs
                .map((d) => d.data() as UserRecord)
                .filter((u) => u.role === 'student')
            : [];
        const assignments =
          aRes.status === 'fulfilled' && aRes.value
            ? aRes.value.docs.map((d) => d.data() as Assignment)
            : [];
        const subs =
          subRes.status === 'fulfilled' && subRes.value
            ? subRes.value.docs.map((d) => d.data() as AssignmentSubmission)
            : [];
        const videos =
          vRes.status === 'fulfilled' && vRes.value
            ? vRes.value.docs.map((d) => d.data() as VideoCampaign)
            : [];
        const comps =
          vcRes.status === 'fulfilled' && vcRes.value
            ? vcRes.value.docs.map((d) => d.data() as VideoCompletion)
            : [];
        const txs =
          txRes.status === 'fulfilled' && txRes.value
            ? txRes.value.docs.map((d) => d.data() as WalletTransaction)
            : [];
        const wds =
          wdRes.status === 'fulfilled' && wdRes.value
            ? wdRes.value.docs.map((d) => d.data() as Withdrawal)
            : [];

        const totalCredited = txs
          .filter((t) => t.amount > 0 && t.status === 'completed')
          .reduce((s, t) => s + t.amount, 0);

        setStats({
          totalStudents: students.length,
          pendingStudents: students.filter((u) => u.accountStatus === 'pending_approval').length,
          activeStudents: students.filter((u) => u.accountStatus === 'active').length,
          suspendedStudents: students.filter((u) => u.accountStatus === 'suspended').length,
          totalAssignments: assignments.length,
          pendingSubmissions: subs.filter((s) =>
            ['submitted', 'under_review', 'correction_required'].includes(s.status)
          ).length,
          approvedSubmissions: subs.filter((s) => s.status === 'approved' || s.status === 'paid').length,
          activeVideos: videos.filter((v) => v.status === 'active').length,
          pendingVideoReviews: comps.filter((c) => c.status === 'pending_review').length,
          totalCredited,
          pendingWithdrawals: wds.filter((w) =>
            ['pending', 'under_review', 'approved', 'processing'].includes(w.status)
          ).length,
          completedWithdrawals: wds.filter((w) => w.status === 'paid').length,
        });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [canStudents, canAssignments, canVideos, canFinance]);

  if (loading) return <LoadingRows rows={6} />;

  const chartData = [
    ...(canStudents ? [{ name: 'Pending Reg.', count: stats.pendingStudents }] : []),
    ...(canAssignments
      ? [
          { name: 'Pending Tasks', count: stats.pendingSubmissions },
          { name: 'Approved Tasks', count: stats.approvedSubmissions },
        ]
      : []),
    ...(canVideos ? [{ name: 'Video Reviews', count: stats.pendingVideoReviews }] : []),
    ...(canFinance ? [{ name: 'Pending Payouts', count: stats.pendingWithdrawals }] : []),
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Administration Overview"
        subtitle={`${ROLE_LABELS[effectiveRole]} workspace · Live metrics scoped to your authorized permissions.`}
        action={
          hasPermission('manage_assignments') ? (
            <Link
              to="/admin/assignments"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#00c47d]"
            >
              Manage Assignments
            </Link>
          ) : hasPermission('review_submissions') ? (
            <Link
              to="/admin/submissions"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#00c47d]"
            >
              Review Submissions
            </Link>
          ) : hasPermission('review_videos') ? (
            <Link
              to="/admin/video-reviews"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#00c47d]"
            >
              Review Videos
            </Link>
          ) : hasPermission('manage_withdrawals') ? (
            <Link
              to="/admin/withdrawals"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#00c47d]"
            >
              Process Withdrawals
            </Link>
          ) : hasPermission('manage_support') ? (
            <Link
              to="/admin/support"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#00c47d]"
            >
              Open Support Centre
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {canStudents && (
          <>
            <MetricBlock label="Total Registered Students" value={stats.totalStudents} />
            <MetricBlock label="Pending Registrations" value={stats.pendingStudents} accent="blue" />
            <MetricBlock label="Active Accounts" value={stats.activeStudents} accent="emerald" />
            <MetricBlock label="Suspended Accounts" value={stats.suspendedStudents} />
          </>
        )}

        {canAssignments && (
          <>
            <MetricBlock label="Total Assignments" value={stats.totalAssignments} />
            <MetricBlock label="Pending Submissions" value={stats.pendingSubmissions} accent="blue" />
            <MetricBlock label="Approved Submissions" value={stats.approvedSubmissions} accent="emerald" />
          </>
        )}

        {canVideos && (
          <>
            <MetricBlock label="Active Video Campaigns" value={stats.activeVideos} accent="purple" />
            <MetricBlock label="Pending Video Reviews" value={stats.pendingVideoReviews} accent="blue" />
          </>
        )}

        {canFinance && (
          <>
            <MetricBlock
              label="Total Earnings Credited"
              value={formatMoney(stats.totalCredited, settings.currency)}
              accent="emerald"
            />
            <MetricBlock label="Pending Withdrawals" value={stats.pendingWithdrawals} accent="blue" />
            <MetricBlock label="Completed Withdrawals" value={stats.completedWithdrawals} accent="emerald" />
          </>
        )}
      </div>

      {chartData.length > 0 && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6">
          <h2 className="text-base font-bold text-[#F8FAFC] mb-1">Operational Queue Snapshot</h2>
          <p className="text-xs text-[#94A3B8] mb-6">
            Real counts pulled directly from Cloud Firestore collections you are authorized to access.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="rgba(248,250,252,0.06)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F1B',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    color: '#F8FAFC',
                  }}
                />
                <Bar dataKey="count" fill="#00D98B" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}

