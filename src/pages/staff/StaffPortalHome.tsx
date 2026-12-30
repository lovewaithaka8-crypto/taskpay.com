import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Bell,
  Briefcase,
  ClipboardCheck,
  FileText,
  History,
  LifeBuoy,
  Mail,
  MessageSquare,
  PlaySquare,
  Scale,
  Shield,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_LABELS, formatDateTime, formatMoney } from '../../lib/constants';
import { PermissionKey } from '../../lib/permissions';
import { AppNotification, AuditLog } from '../../lib/types';
import { LoadingRows, MetricBlock, PageHeader, StatusText } from '../../components/UIPrimitives';

interface WorkspaceModule {
  to: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  permission?: PermissionKey;
}

const WORKSPACE_MODULES: WorkspaceModule[] = [
  {
    to: '/staff/assignment-manager',
    title: 'Assignment Manager Hub',
    description: 'Overview of open briefs, deadlines, rewards, and capacity.',
    icon: <Briefcase className="w-5 h-5 text-[#00D98B]" />,
    permission: 'manage_assignments',
  },
  {
    to: '/staff/assignments',
    title: 'Assignment Reviews',
    description: 'Inspect submitted work, request corrections, or approve rewards.',
    icon: <ClipboardCheck className="w-5 h-5 text-[#00D98B]" />,
    permission: 'review_submissions',
  },
  {
    to: '/staff/manage-assignments',
    title: 'Manage Assignments',
    description: 'Publish, pause, update deadlines, or archive task briefs.',
    icon: <Briefcase className="w-5 h-5 text-[#38BDF8]" />,
    permission: 'manage_assignments',
  },
  {
    to: '/staff/marketplace',
    title: 'Job & Proposal Management',
    description: 'Review client-posted jobs, worker proposals, versioned submissions, and disputes.',
    icon: <Store className="w-5 h-5 text-[#00D98B]" />,
    permission: 'manage_assignments',
  },
  {
    to: '/staff/video-manager',
    title: 'Video Campaign Manager Hub',
    description: 'Monitor live video campaigns, watch requirements, and completions.',
    icon: <Video className="w-5 h-5 text-[#38BDF8]" />,
    permission: 'manage_videos',
  },
  {
    to: '/staff/videos',
    title: 'Video Reviews',
    description: 'Verify viewing completions and review flagged playback sessions.',
    icon: <PlaySquare className="w-5 h-5 text-[#00D98B]" />,
    permission: 'review_videos',
  },
  {
    to: '/staff/manage-videos',
    title: 'Video Campaigns',
    description: 'Configure video URLs, durations, and verification modes.',
    icon: <Video className="w-5 h-5 text-[#8B5CF6]" />,
    permission: 'manage_videos',
  },
  {
    to: '/staff/verification',
    title: 'Client Verification Hub',
    description: 'Verify pending registrations and flag suspicious profiles.',
    icon: <UserCheck className="w-5 h-5 text-[#00D98B]" />,
    permission: 'verify_students',
  },
  {
    to: '/staff/compliance',
    title: 'Reports & Compliance Hub',
    description: 'Audit trails, policy compliance logs, and irregularity reviews.',
    icon: <ShieldCheck className="w-5 h-5 text-[#C4B5FD]" />,
    permission: 'view_audit_logs',
  },
  {
    to: '/staff/finance',
    title: 'Finance Officer Hub',
    description: 'USD liabilities, approval limits, pending/paid/failed payout queues.',
    icon: <BarChart3 className="w-5 h-5 text-[#00D98B]" />,
    permission: 'view_finance',
  },
  {
    to: '/staff/finance/ledger',
    title: 'Finance Control Centre',
    description: 'Full 16-module USD gateway, FX rate, collection, and reconciliation centre.',
    icon: <BarChart3 className="w-5 h-5 text-[#38BDF8]" />,
    permission: 'view_finance',
  },
  {
    to: '/staff/wallets',
    title: 'Client Wallets',
    description: 'Inspect wallet balances and perform reason-logged adjustments.',
    icon: <Wallet className="w-5 h-5 text-[#38BDF8]" />,
    permission: 'view_wallets',
  },
  {
    to: '/staff/withdrawals',
    title: 'Withdrawal Queue',
    description: 'Verify requests and record confirmed payment references.',
    icon: <ArrowLeftRight className="w-5 h-5 text-[#00D98B]" />,
    permission: 'manage_withdrawals',
  },
  {
    to: '/staff/referrals',
    title: 'Referral Review',
    description: 'Validate qualifying referrals and approve commissions.',
    icon: <Users className="w-5 h-5 text-[#8B5CF6]" />,
    permission: 'manage_referrals',
  },
  {
    to: '/staff/support',
    title: 'Support Tickets',
    description: 'Respond to client inquiries, complaints, and appeals.',
    icon: <LifeBuoy className="w-5 h-5 text-[#38BDF8]" />,
    permission: 'manage_support',
  },
  {
    to: '/staff/connect',
    title: 'Messages (TASKPAY CONNECT)',
    description: 'Job-scoped conversations and authorized client-worker support messaging.',
    icon: <MessageSquare className="w-5 h-5 text-[#00D98B]" />,
    permission: 'manage_support',
  },
  {
    to: '/staff/gmail',
    title: 'Gmail Control Centre',
    description: 'Official OAuth 2.0 mailbox, operational email templates, archive, and audit trail.',
    icon: <Mail className="w-5 h-5 text-[#00D98B]" />,
    permission: 'manage_support',
  },
  {
    to: '/staff/students',
    title: 'Client Accounts',
    description: 'View profiles, approve pending clients, or suspend access.',
    icon: <Users className="w-5 h-5 text-[#00D98B]" />,
    permission: 'manage_students',
  },
  {
    to: '/staff/notifications',
    title: 'Notifications',
    description: 'Send updates and announcements to targeted audiences.',
    icon: <Bell className="w-5 h-5 text-[#8B5CF6]" />,
    permission: 'send_notifications',
  },
  {
    to: '/staff/reports',
    title: 'Reports & Export',
    description: 'Generate CSV exports and operational summaries.',
    icon: <FileText className="w-5 h-5 text-[#38BDF8]" />,
    permission: 'export_reports',
  },
  {
    to: '/staff/policies',
    title: 'Legal Policies',
    description: 'Edit, publish, version, and manage the 80 platform legal policies.',
    icon: <Scale className="w-5 h-5 text-[#C4B5FD]" />,
    permission: 'manage_policies',
  },
];

export function StaffPortalHome() {
  const {
    firebaseUser,
    staffProfile,
    userRecord,
    effectiveRole,
    effectivePermissions,
    hasPermission,
    isAdmin,
  } = useAuth();

  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState<{
    pendingSubmissions?: number;
    pendingMarketplace?: number;
    pendingVideos?: number;
    pendingWithdrawals?: number;
    openTickets?: number;
  }>({});
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activity, setActivity] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (!firebaseUser) return;

    const load = async () => {
      const tasks: Array<Promise<void>> = [];
      const nextCounts: typeof counts = {};

      if (hasPermission('review_submissions')) {
        tasks.push(
          getDocs(
            query(
              collection(db, 'assignmentSubmissions'),
              where('status', 'in', ['submitted', 'under_review'])
            )
          ).then((snap) => {
            nextCounts.pendingSubmissions = snap.size;
          })
        );
      }

      if (hasPermission('manage_assignments')) {
        tasks.push(
          getDocs(
            query(
              collection(db, 'marketplaceTasks'),
              where('status', 'in', ['submitted', 'resubmitted', 'under_admin_review', 'disputed'])
            )
          ).then((snap) => {
            nextCounts.pendingMarketplace = snap.size;
          })
        );
      }

      if (hasPermission('review_videos')) {
        tasks.push(
          getDocs(
            query(collection(db, 'videoCompletions'), where('status', '==', 'pending_review'))
          ).then((snap) => {
            nextCounts.pendingVideos = snap.size;
          })
        );
      }

      if (hasPermission('manage_withdrawals')) {
        tasks.push(
          getDocs(
            query(
              collection(db, 'withdrawals'),
              where('status', 'in', ['pending', 'under_review', 'approved', 'processing'])
            )
          ).then((snap) => {
            nextCounts.pendingWithdrawals = snap.size;
          })
        );
      }

      if (hasPermission('manage_support')) {
        tasks.push(
          getDocs(
            query(collection(db, 'supportTickets'), where('status', 'in', ['open', 'in_progress']))
          ).then((snap) => {
            nextCounts.openTickets = snap.size;
          })
        );
      }

      tasks.push(
        getDocs(
          query(
            collection(db, 'notifications'),
            where('userId', 'in', [firebaseUser.uid, 'all']),
            limit(10)
          )
        ).then((snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setNotifications(list.slice(0, 6));
        })
      );

      tasks.push(
        getDocs(
          query(
            collection(db, 'auditLogs'),
            where('actorId', '==', firebaseUser.uid),
            limit(15)
          )
        ).then((snap) => {
          const logs = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setActivity(logs.slice(0, 8));
        })
      );

      await Promise.allSettled(tasks);
      setCounts(nextCounts);
      setLoading(false);
    };

    void load();
  }, [firebaseUser, hasPermission]);

  const authorizedModules = WORKSPACE_MODULES.filter(
    (mod) => !mod.permission || hasPermission(mod.permission)
  );

  const staffName =
    staffProfile?.fullName || userRecord?.fullName || firebaseUser?.displayName || 'Staff Member';

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome, ${staffName}`}
        subtitle={`TASKPAY.COM Staff Portal — ${ROLE_LABELS[effectiveRole] || effectiveRole}. Access only the operational modules assigned to your account.`}
        action={
          isAdmin ? (
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 px-4 py-2.5 text-sm font-semibold text-[#C4B5FD] hover:bg-[#8B5CF6]/25 transition-colors whitespace-nowrap"
            >
              <Shield className="w-4 h-4" />
              Open Admin Control Centre
            </Link>
          ) : undefined
        }
      />

      {/* Profile & Role Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#94A3B8]">Staff Profile</p>
              <h2 className="text-lg font-bold text-[#F8FAFC] mt-1">{staffName}</h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {staffProfile?.email || firebaseUser?.email}
              </p>
              {staffProfile?.phone && (
                <p className="text-xs text-[#64748B] mt-0.5">{staffProfile.phone}</p>
              )}
            </div>
            <StatusText status={staffProfile?.active === false ? 'suspended' : 'active'} />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06] text-xs">
            <div>
              <p className="text-[#64748B]">Assigned Role</p>
              <p className="text-[#38BDF8] font-semibold mt-0.5">
                {ROLE_LABELS[effectiveRole] || effectiveRole}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Permissions Granted</p>
              <p className="text-[#F8FAFC] font-semibold mt-0.5 tabular-nums">
                {effectivePermissions.length} permissions
              </p>
            </div>
            {staffProfile?.paymentApprovalLimit && staffProfile.paymentApprovalLimit > 0 ? (
              <div className="col-span-2 pt-2 border-t border-white/[0.06]">
                <p className="text-[#64748B]">Assigned Payment Approval Limit</p>
                <p className="text-[#00D98B] font-mono font-semibold mt-0.5">
                  {formatMoney(staffProfile.paymentApprovalLimit, 'USD')} per withdrawal
                </p>
              </div>
            ) : null}
          </div>
          <Link
            to="/staff/settings"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#00D98B] hover:underline"
          >
            Update profile & security settings
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {hasPermission('review_submissions') && (
            <MetricBlock
              label="Pending Assignment Reviews"
              value={loading ? '—' : counts.pendingSubmissions ?? 0}
              hint="Submitted or under review"
              accent="emerald"
            />
          )}
          {hasPermission('manage_assignments') && (
            <MetricBlock
              label="Marketplace Review Queue"
              value={loading ? '—' : counts.pendingMarketplace ?? 0}
              hint="Submissions & disputes awaiting action"
              accent="blue"
            />
          )}
          {hasPermission('review_videos') && (
            <MetricBlock
              label="Pending Video Reviews"
              value={loading ? '—' : counts.pendingVideos ?? 0}
              hint="Awaiting playback verification"
              accent="blue"
            />
          )}
          {hasPermission('manage_withdrawals') && (
            <MetricBlock
              label="Active Withdrawal Queue"
              value={loading ? '—' : counts.pendingWithdrawals ?? 0}
              hint="Pending, approved, or processing"
              accent="purple"
            />
          )}
          {hasPermission('manage_support') && (
            <MetricBlock
              label="Open Support Tickets"
              value={loading ? '—' : counts.openTickets ?? 0}
              hint="Open or in progress"
              accent="blue"
            />
          )}
        </div>
      </div>

      {/* Authorized Modules */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#F8FAFC]">Authorized Modules</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Modules displayed below match your verified role and permission profile.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {authorizedModules.map((mod) => (
            <Link
              key={mod.to}
              to={mod.to}
              className="group bg-[#0D1726]/85 border border-white/[0.08] hover:border-[#00D98B]/35 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                  {mod.icon}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#00D98B] transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">{mod.description}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8]">
                Open workspace
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Notifications & Personal Activity History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#00D98B]" />
            <h2 className="text-sm font-bold text-[#F8FAFC]">Recent Notifications</h2>
          </div>
          {loading ? (
            <div className="p-5">
              <LoadingRows rows={3} />
            </div>
          ) : notifications.length === 0 ? (
            <p className="px-6 py-8 text-xs text-[#94A3B8]">
              No notifications posted to your staff account yet.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {notifications.map((n) => (
                <div key={n.id} className="px-6 py-4 space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold text-[#F8FAFC]">{n.title}</p>
                    <span className="text-[11px] text-[#64748B] whitespace-nowrap">
                      {formatDateTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center gap-2">
            <History className="w-4 h-4 text-[#38BDF8]" />
            <h2 className="text-sm font-bold text-[#F8FAFC]">Your Recent Activity</h2>
          </div>
          {loading ? (
            <div className="p-5">
              <LoadingRows rows={3} />
            </div>
          ) : activity.length === 0 ? (
            <p className="px-6 py-8 text-xs text-[#94A3B8]">
              Your audited staff actions will appear here.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {activity.map((log) => (
                <div key={log.id} className="px-6 py-3.5 space-y-0.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold text-[#F8FAFC]">
                      {log.action.replace(/_/g, ' ')}
                    </p>
                    <span className="text-[11px] text-[#64748B] whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                  {log.details && (
                    <p className="text-xs text-[#94A3B8] truncate">{log.details}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
