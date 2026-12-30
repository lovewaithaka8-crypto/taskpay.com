import React, { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileText,
  History,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  MailCheck,
  Menu,
  MessageSquare,
  Play,
  PlaySquare,
  PlusCircle,
  RotateCcw,
  Scale,
  ScrollText,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Star,
  Store,
  User,
  UserCheck,
  UserCog,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PolicyReacceptanceBanner } from './PolicyReacceptanceBanner';
import { useAuth } from '../contexts/AuthContext';
import { usePlatform } from '../contexts/PlatformContext';
import { ROLE_LABELS, formatMoney, formatStatusLabel } from '../lib/constants';
import { PermissionKey } from '../lib/permissions';
import { isValidSafeUrl } from '../lib/validators';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
  requiredPermission?: PermissionKey;
}

const STUDENT_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
  { to: '/dashboard/profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
  { to: '/dashboard/security', label: 'My Account', icon: <ShieldCheck className="w-4 h-4" /> },
  { to: '/client/post-task', label: 'Post a Task', icon: <Store className="w-4 h-4" /> },
  { to: '/dashboard/browse-tasks', label: 'Browse Tasks', icon: <Briefcase className="w-4 h-4" /> },
  { to: '/client/tasks', label: 'My Tasks', icon: <ClipboardCheck className="w-4 h-4" /> },
  { to: '/dashboard/workplace', label: 'My Workplace', icon: <Sliders className="w-4 h-4" /> },
  { to: '/dashboard/video-tasks', label: 'Video Assessments', icon: <Video className="w-4 h-4" /> },
  { to: '/dashboard/wallet', label: 'My Wallet', icon: <Wallet className="w-4 h-4" />, end: true },
  { to: '/dashboard/wallet?tab=deposit', label: 'Deposit Funds', icon: <CreditCard className="w-4 h-4" /> },
  { to: '/dashboard/withdrawals', label: 'Withdraw Funds', icon: <ArrowLeftRight className="w-4 h-4" /> },
  { to: '/dashboard/premium', label: 'Premium Membership', icon: <Star className="w-4 h-4" /> },
  { to: '/dashboard/notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
  { to: '/dashboard/complaints', label: 'Complaints & Support', icon: <LifeBuoy className="w-4 h-4" /> },
  { to: '/dashboard/reviews', label: 'My Reviews', icon: <Star className="w-4 h-4" /> },
  { to: '/dashboard/documents', label: 'Documents', icon: <FileText className="w-4 h-4" /> },
  { to: '/dashboard/activity', label: 'Activity History', icon: <History className="w-4 h-4" /> },
  { to: '/dashboard/settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
];

const CLIENT_ITEMS: NavItem[] = [
  { to: '/client', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
  { to: '/client/post-task', label: 'Post a Job', icon: <PlusCircle className="w-4 h-4" /> },
  { to: '/client/tasks', label: 'My Posted Jobs', icon: <Briefcase className="w-4 h-4" /> },
  { to: '/client/proposals', label: 'Proposals Received', icon: <FileText className="w-4 h-4" /> },
  { to: '/client/workers', label: 'Selected Workers', icon: <UserCheck className="w-4 h-4" /> },
  { to: '/client/active', label: 'Active Projects', icon: <Play className="w-4 h-4" /> },
  { to: '/client/work', label: 'Submitted Work', icon: <ClipboardCheck className="w-4 h-4" /> },
  { to: '/client/corrections', label: 'Corrections', icon: <RotateCcw className="w-4 h-4" /> },
  { to: '/client/approved', label: 'Approved Work', icon: <CheckCircle2 className="w-4 h-4" /> },
  { to: '/client/payments', label: 'Payments', icon: <Wallet className="w-4 h-4" /> },
  { to: '/connect', label: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
  { to: '/client/reviews', label: 'Reviews', icon: <Star className="w-4 h-4" /> },
  { to: '/client/disputes', label: 'Disputes', icon: <AlertTriangle className="w-4 h-4" /> },
  { to: '/client/settings', label: 'Workplace Settings', icon: <Settings className="w-4 h-4" /> },
];

const WORKER_ITEMS: NavItem[] = [
  { to: '/worker', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
  { to: '/worker/browse', label: 'Available Jobs', icon: <Store className="w-4 h-4" /> },
  { to: '/worker/proposals', label: 'My Proposals', icon: <FileText className="w-4 h-4" /> },
  { to: '/worker/accepted', label: 'Accepted Jobs', icon: <CheckCircle2 className="w-4 h-4" /> },
  { to: '/worker/to-start', label: 'Jobs to Start', icon: <Play className="w-4 h-4" /> },
  { to: '/worker/active', label: 'Active Jobs', icon: <Briefcase className="w-4 h-4" /> },
  { to: '/worker/submit', label: 'Submit Work', icon: <Send className="w-4 h-4" /> },
  { to: '/worker/corrections', label: 'Corrections', icon: <RotateCcw className="w-4 h-4" /> },
  { to: '/worker/completed', label: 'Completed Jobs', icon: <ClipboardCheck className="w-4 h-4" /> },
  { to: '/worker/earnings', label: 'My Earnings', icon: <BarChart3 className="w-4 h-4" /> },
  { to: '/worker/wallet', label: 'My Wallet', icon: <Wallet className="w-4 h-4" /> },
  { to: '/worker/withdrawals', label: 'Withdrawals', icon: <ArrowLeftRight className="w-4 h-4" /> },
  { to: '/connect', label: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
  { to: '/dashboard/profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
];

const AGENT_ITEMS: NavItem[] = [
  { to: '/agent', label: 'Agent Overview', icon: <LayoutDashboard className="w-4 h-4" />, end: true },
  { to: '/connect', label: 'TASKPAY CONNECT', icon: <MessageSquare className="w-4 h-4" /> },
  { to: '/dashboard/wallet', label: 'Commissions Wallet', icon: <Wallet className="w-4 h-4" /> },
  { to: '/dashboard/withdrawals', label: 'Withdrawals', icon: <ArrowLeftRight className="w-4 h-4" /> },
  { to: '/dashboard/support', label: 'Support Centre', icon: <LifeBuoy className="w-4 h-4" /> },
  { to: '/dashboard/profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
  { to: '/dashboard/settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
];

const ADMIN_ITEMS: NavItem[] = [
  { to: '/admin', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, end: true, requiredPermission: 'view_overview' },
  { to: '/admin/marketplace', label: 'Marketplace Tasks', icon: <Store className="w-4 h-4" />, requiredPermission: 'manage_assignments' },
  { to: '/admin/clients', label: 'Client Management Centre', icon: <ShieldCheck className="w-4 h-4" />, requiredPermission: 'manage_students' },
  { to: '/admin/onboarding', label: 'Client Onboarding', icon: <UserCheck className="w-4 h-4" />, requiredPermission: 'manage_students' },
  { to: '/admin/students', label: 'Users & Clients', icon: <Users className="w-4 h-4" />, requiredPermission: 'manage_students' },
  { to: '/admin/assignments', label: 'Assignments', icon: <Briefcase className="w-4 h-4" />, requiredPermission: 'manage_assignments' },
  { to: '/admin/submissions', label: 'Submissions', icon: <ClipboardCheck className="w-4 h-4" />, requiredPermission: 'review_submissions' },
  { to: '/admin/videos', label: 'Video Campaigns', icon: <Video className="w-4 h-4" />, requiredPermission: 'manage_videos' },
  { to: '/admin/video-assessments', label: 'Video Assessments', icon: <Video className="w-4 h-4" />, requiredPermission: 'manage_videos' },
  { to: '/admin/video-reviews', label: 'Video Reviews', icon: <PlaySquare className="w-4 h-4" />, requiredPermission: 'review_videos' },
  { to: '/admin/finance', label: 'Finance Centre', icon: <BarChart3 className="w-4 h-4" />, requiredPermission: 'view_finance' },
  { to: '/admin/paystack', label: 'Paystack Payments', icon: <CreditCard className="w-4 h-4" />, requiredPermission: 'view_finance' },
  { to: '/admin/commercial-control', label: 'Commercial Control', icon: <Sliders className="w-4 h-4" />, requiredPermission: 'manage_settings' },
  { to: '/admin/wallets', label: 'Wallets', icon: <Wallet className="w-4 h-4" />, requiredPermission: 'view_wallets' },
  { to: '/admin/withdrawals', label: 'Withdrawals', icon: <ArrowLeftRight className="w-4 h-4" />, requiredPermission: 'manage_withdrawals' },
  { to: '/admin/referrals', label: 'Referrals & Agents', icon: <Users className="w-4 h-4" />, requiredPermission: 'manage_referrals' },
  { to: '/admin/staff', label: 'Staff & Roles', icon: <UserCog className="w-4 h-4" />, requiredPermission: 'manage_staff' },
  { to: '/admin/connect', label: 'TASKPAY CONNECT', icon: <MessageSquare className="w-4 h-4" />, requiredPermission: 'manage_support' },
  { to: '/admin/notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, requiredPermission: 'send_notifications' },
  { to: '/admin/reviews', label: 'Client Reviews', icon: <Star className="w-4 h-4" />, requiredPermission: 'manage_settings' },
  { to: '/admin/complaints', label: 'Complaints', icon: <LifeBuoy className="w-4 h-4" />, requiredPermission: 'manage_support' },
  { to: '/admin/support', label: 'Support Tickets', icon: <LifeBuoy className="w-4 h-4" />, requiredPermission: 'manage_support' },
  { to: '/admin/gmail', label: 'TASKPAY MAIL (Gmail)', icon: <Mail className="w-4 h-4" />, requiredPermission: 'manage_support' },
  { to: '/admin/email-notifications', label: 'Email Notifications', icon: <MailCheck className="w-4 h-4" />, requiredPermission: 'send_notifications' },
  { to: '/admin/reports', label: 'Reports & Export', icon: <FileText className="w-4 h-4" />, requiredPermission: 'export_reports' },
  { to: '/admin/policies', label: 'Legal Policies', icon: <Scale className="w-4 h-4" />, requiredPermission: 'manage_policies' },
  { to: '/admin/portal-settings', label: 'Portal & Brand', icon: <Sliders className="w-4 h-4" />, requiredPermission: 'manage_settings' },
  { to: '/admin/settings', label: 'Configuration', icon: <Settings className="w-4 h-4" />, requiredPermission: 'manage_settings' },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: <ScrollText className="w-4 h-4" />, requiredPermission: 'view_audit_logs' },
];

export function DashboardLayout({ mode }: { mode: 'student' | 'admin' | 'client' | 'worker' | 'agent' }) {
  const {
    userRecord,
    wallet,
    effectiveRole,
    hasPermission,
    isStaff,
    logout,
    firebaseUser,
    sendVerification,
    refreshAuthProfile,
    needsOnboarding,
    onboardingLoading,
  } = useAuth();
  const { portalSettings } = usePlatform();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');

  if (mode === 'client' && effectiveRole === 'client' && !onboardingLoading && needsOnboarding) {
    return (
      <Navigate
        to="/onboarding"
        state={{ from: `${location.pathname}${location.search}` }}
        replace
      />
    );
  }

  const items =
    mode === 'admin'
      ? ADMIN_ITEMS.filter((i) => !i.requiredPermission || hasPermission(i.requiredPermission))
      : mode === 'client'
      ? CLIENT_ITEMS
      : mode === 'worker'
      ? WORKER_ITEMS
      : mode === 'agent'
      ? AGENT_ITEMS
      : STUDENT_ITEMS;

  const portalLabel =
    mode === 'admin'
      ? 'Control Centre'
      : mode === 'client'
      ? 'Client Workplace'
      : mode === 'worker'
      ? 'Worker Workplace'
      : mode === 'agent'
      ? 'Agent Workplace'
      : 'Client Workplace';

  const hasWallpaper = portalSettings.dashboardWallpaperUrl && isValidSafeUrl(portalSettings.dashboardWallpaperUrl);

  const handleLogout = async () => {
    await logout();
    navigate(mode === 'admin' ? '/staff/login' : '/', { replace: true });
  };

  const handleResendVerification = async () => {
    try {
      await sendVerification();
      setVerifyMsg('Verification email sent. Check your inbox and click refresh once verified.');
    } catch {
      setVerifyMsg('Could not send right now. Please try again shortly.');
    }
  };

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.07]">
        <Link to="/" className="overflow-hidden">
          {collapsed ? (
            <span className="font-bold text-[#00D98B] text-lg">TP</span>
          ) : (
            <BrandLogo size="sm" />
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer"
          aria-label="Toggle sidebar width"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {!collapsed && (
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-[#64748B]">
            {portalLabel}
          </p>
        )}
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMobileOpen(false)}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#00D98B]/12 text-[#00D98B]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
              }`
            }
          >
            <span className="shrink-0">{item.icon}</span>
            {!collapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        ))}

        {isStaff && mode === 'admin' && (
          <Link
            to="/staff"
            className="mt-4 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#38BDF8] hover:bg-[#38BDF8]/10 transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">Staff Portal Home</span>}
          </Link>
        )}
      </nav>

      <div className="p-3 border-t border-white/[0.07]">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#94A3B8] hover:text-rose-400 hover:bg-rose-500/10 transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex relative">
      {hasWallpaper && (
        <div
          className="fixed inset-0 z-0 opacity-[0.06] pointer-events-none bg-cover bg-center"
          style={{ backgroundImage: `url("${portalSettings.dashboardWallpaperUrl}")` }}
          aria-hidden="true"
        />
      )}
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 bg-[#080F1B] border-r border-white/[0.07] transition-[width] duration-200 sticky top-0 h-screen no-print ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[260px] bg-[#080F1B] border-r border-white/[0.08] h-full">
            {SidebarContent}
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 glass-nav px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#CBD5E1] hover:bg-white/5 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#F8FAFC] truncate">
                {userRecord?.fullName || firebaseUser?.displayName || 'Account'}
              </p>
              <p className="text-xs text-[#94A3B8] truncate">
                {ROLE_LABELS[effectiveRole] || 'Client'}
                <span aria-hidden="true"> · </span>
                {formatStatusLabel(userRecord?.accountStatus || 'pending_approval')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            {mode !== 'admin' && wallet && (
              <div className="hidden sm:block text-right">
                <p className="text-[11px] text-[#94A3B8]">Available Balance</p>
                <p className="text-sm font-bold text-[#00D98B] tabular-nums font-mono">
                  {formatMoney(wallet.availableBalance, wallet.currency)}
                </p>
              </div>
            )}
            <Link
              to={mode === 'admin' ? '/admin/notifications' : '/dashboard/notifications'}
              className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.08] transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
            </Link>
          </div>
        </header>

        {/* Email verification reminder banner */}
        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 sm:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-200 no-print">
            <div>
              Please verify your email address ({firebaseUser.email}) to unlock full account security.
              {verifyMsg && <span className="ml-2 text-[#F8FAFC]">{verifyMsg}</span>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResendVerification}
                className="underline hover:text-white cursor-pointer"
              >
                Resend email
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => void refreshAuthProfile()}
                className="underline hover:text-white cursor-pointer"
              >
                I have verified
              </button>
            </div>
          </div>
        )}

        {/* Account pending approval notice */}
        {mode === 'student' && userRecord?.accountStatus === 'pending_approval' && (
          <div className="bg-[#38BDF8]/10 border-b border-[#38BDF8]/20 px-4 sm:px-8 py-3 text-xs text-[#BAE6FD] no-print">
            Your client registration is currently pending administrator approval. Some earning actions become available once approved.
          </div>
        )}

        {mode === 'student' && userRecord?.accountStatus === 'suspended' && (
          <div className="bg-rose-500/10 border-b border-rose-500/25 px-4 sm:px-8 py-3 text-xs text-rose-200 no-print">
            Your account is currently suspended. Contact Support Centre if you believe this is an error.
          </div>
        )}

        {/* Policy reacceptance notice for students */}
        {mode === 'student' && <PolicyReacceptanceBanner />}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
