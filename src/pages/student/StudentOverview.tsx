import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDocs, limit, onSnapshot, query, where } from 'firebase/firestore';
import { ArrowRight } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatDateTime, formatMoney } from '../../lib/constants';
import {
  AppNotification,
  Assignment,
  AssignmentSubmission,
  VideoCampaign,
  VideoCompletion,
  Wallet,
  WalletTransaction,
} from '../../lib/types';
import { EmptyState, LoadingRows, MetricBlock, PageHeader, StatusText } from '../../components/UIPrimitives';

export function StudentOverview() {
  const { firebaseUser, userRecord, studentProfile } = useAuth();
  const { settings } = usePlatform();
  const uid = firebaseUser?.uid;

  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [videos, setVideos] = useState<VideoCampaign[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [videoCompletions, setVideoCompletions] = useState<VideoCompletion[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [mineNotifs, setMineNotifs] = useState<AppNotification[]>([]);
  const [allNotifs, setAllNotifs] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!uid) return;
    let active = true;

    // Fetch public open opportunities once
    Promise.all([
      getDocs(query(collection(db, 'assignments'), where('status', '==', 'open'), limit(50))),
      getDocs(query(collection(db, 'videoCampaigns'), where('status', '==', 'active'), limit(50))),
    ])
      .then(([aSnap, vSnap]) => {
        if (!active) return;
        setAssignments(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) })));
        setVideos(vSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCampaign, 'id'>) })));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Real-time listeners for wallet, activity, transactions, and notifications
    const unsubWallet = onSnapshot(doc(db, 'wallets', uid), (snap) => {
      setWallet(snap.exists() ? (snap.data() as Wallet) : null);
    });
    const unsubSubs = onSnapshot(
      query(collection(db, 'assignmentSubmissions'), where('studentId', '==', uid), limit(100)),
      (snap) => {
        setSubmissions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) })));
      }
    );
    const unsubVComps = onSnapshot(
      query(collection(db, 'videoCompletions'), where('studentId', '==', uid), limit(100)),
      (snap) => {
        setVideoCompletions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCompletion, 'id'>) })));
      }
    );
    const unsubTxs = onSnapshot(
      query(collection(db, 'walletTransactions'), where('studentId', '==', uid), limit(25)),
      (snap) => {
        setTransactions(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as WalletTransaction) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
            .slice(0, 8)
        );
      }
    );
    const unsubMineNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('userId', '==', uid), limit(20)),
      (snap) => {
        setMineNotifs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) })));
      }
    );
    const unsubAllNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('userId', '==', 'all'), limit(10)),
      (snap) => {
        setAllNotifs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) })));
      }
    );

    return () => {
      active = false;
      unsubWallet();
      unsubSubs();
      unsubVComps();
      unsubTxs();
      unsubMineNotifs();
      unsubAllNotifs();
    };
  }, [uid]);

  const notifications = Array.from(
    new Map([...mineNotifs, ...allNotifs].map((n) => [n.id, n])).values()
  )
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 5);

  if (loading) return <LoadingRows rows={6} />;

  const currency = wallet?.currency || settings.currency;
  const pendingAssign = submissions
    .filter((s) => ['submitted', 'under_review', 'correction_required'].includes(s.status))
    .reduce((sum, s) => sum + (Number(s.rewardAmount) || 0), 0);
  const pendingVideo = videoCompletions
    .filter((c) => c.status === 'pending_review')
    .reduce((sum, c) => sum + (Number(c.rewardAmount) || 0), 0);
  const completedAssign = submissions.filter((s) => s.status === 'approved' || s.status === 'paid').length;
  const completedVideos = videoCompletions.filter((c) => c.status === 'approved' || c.status === 'paid').length;

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome, ${userRecord?.fullName?.split(' ')[0] || 'Student'}`}
        subtitle={`${firebaseUser?.emailVerified ? 'Email verified' : 'Email verification pending'} · Account status: ${userRecord?.accountStatus?.replace('_', ' ') || 'pending'}${studentProfile?.referralCode ? ` · Referral code: ${studentProfile.referralCode}` : ''}`}
        action={
          <Link
            to="/dashboard/assignments"
            className="inline-flex items-center gap-2 rounded-xl bg-[#00D98B] px-5 py-2.5 text-sm font-semibold text-[#050A12] hover:bg-[#00c47d]"
          >
            Browse Tasks
            <ArrowRight className="w-4 h-4" />
          </Link>
        }
      />

      {/* Financial Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock
          label="Available Balance"
          value={formatMoney(wallet?.availableBalance || 0, currency)}
          accent="emerald"
          hint="Ready for withdrawal"
        />
        <MetricBlock
          label="Pending Earnings"
          value={formatMoney(pendingAssign + pendingVideo, currency)}
          accent="blue"
          hint="Awaiting reviewer approval"
        />
        <MetricBlock
          label="Total Approved Earnings"
          value={formatMoney(wallet?.totalEarned || 0, currency)}
          hint={`${completedAssign} tasks · ${completedVideos} videos`}
        />
        <MetricBlock
          label="Total Withdrawn"
          value={formatMoney(wallet?.totalWithdrawn || 0, currency)}
          accent="purple"
          hint="Confirmed payouts"
        />
      </div>

      {/* Activity Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Open Assignments" value={assignments.length} />
        <MetricBlock label="Active Video Campaigns" value={videos.length} />
        <MetricBlock label="Completed Assignments" value={completedAssign} />
        <MetricBlock label="Completed Video Campaigns" value={completedVideos} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent transactions */}
        <div className="lg:col-span-7 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-bold text-[#F8FAFC]">Recent Wallet Transactions</h2>
            <Link to="/dashboard/wallet" className="text-xs font-medium text-[#00D98B] hover:underline">
              Open Wallet
            </Link>
          </div>
          {transactions.length === 0 ? (
            <EmptyState
              title="No ledger transactions yet"
              description="Once an assignment submission, video completion, or referral is approved by reviewers, the transaction will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="pb-3 font-medium">Description</th>
                    <th className="pb-3 font-medium">Date</th>
                    <th className="pb-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {transactions.map((tx) => (
                    <tr key={tx.transactionId}>
                      <td className="py-3 pr-3">
                        <p className="text-[#F8FAFC] text-xs font-medium">{tx.description}</p>
                        <StatusText status={tx.status} />
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#94A3B8] whitespace-nowrap tabular-nums">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td
                        className={`py-3 text-right text-xs font-mono font-semibold tabular-nums whitespace-nowrap ${
                          tx.amount >= 0 ? 'text-[#00D98B]' : 'text-rose-400'
                        }`}
                      >
                        {tx.amount >= 0 ? '+' : ''}
                        {formatMoney(tx.amount, tx.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Notifications + Quick opportunities */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#F8FAFC]">Recent Notifications</h2>
              <Link to="/dashboard/notifications" className="text-xs font-medium text-[#38BDF8] hover:underline">
                View all
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-4">No notifications yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {notifications.map((n) => (
                  <div key={n.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-xs font-semibold text-[#F8FAFC]">{n.title}</p>
                    <p className="text-xs text-[#94A3B8] mt-0.5 line-clamp-2">{n.message}</p>
                    <p className="text-[11px] text-[#64748B] mt-1">{formatDate(n.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#F8FAFC]">Quick Links</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <Link to="/dashboard/assignments" className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3.5 hover:border-[#00D98B]/40 transition-colors">
                <p className="font-semibold text-[#F8FAFC]">Assignments</p>
                <p className="text-[#94A3B8] mt-0.5">{assignments.length} open now</p>
              </Link>
              <Link to="/dashboard/videos" className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3.5 hover:border-[#38BDF8]/40 transition-colors">
                <p className="font-semibold text-[#F8FAFC]">Watch Videos</p>
                <p className="text-[#94A3B8] mt-0.5">{videos.length} active</p>
              </Link>
              <Link to="/dashboard/withdrawals" className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3.5 hover:border-[#8B5CF6]/40 transition-colors">
                <p className="font-semibold text-[#F8FAFC]">Withdraw</p>
                <p className="text-[#94A3B8] mt-0.5">Request payout</p>
              </Link>
              <Link to="/dashboard/referrals" className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3.5 hover:border-white/20 transition-colors">
                <p className="font-semibold text-[#F8FAFC]">Referrals</p>
                <p className="text-[#94A3B8] mt-0.5">Invite students</p>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
