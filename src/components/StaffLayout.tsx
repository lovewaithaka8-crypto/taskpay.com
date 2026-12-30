import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileText,
  Home,
  LifeBuoy,
  LogOut,
  Mail,
  MailCheck,
  Menu,
  MessageSquare,
  PlaySquare,
  Scale,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Star,
  Store,
  UserCheck,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_LABELS } from '../lib/constants';
import { PermissionKey } from '../lib/permissions';

interface StaffNavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
  requiredPermission?: PermissionKey;
}

const STAFF_NAV_ITEMS: StaffNavItem[] = [
  { to: '/staff', label: 'Staff Home', icon: <Home className="w-4 h-4" />, end: true },
  {
    to: '/staff/assignment-manager',
    label: 'Assignment Hub',
    icon: <Briefcase className="w-4 h-4" />,
    requiredPermission: 'manage_assignments',
  },
  {
    to: '/staff/assignments',
    label: 'Assignment Reviews',
    icon: <ClipboardCheck className="w-4 h-4" />,
    requiredPermission: 'review_submissions',
  },
  {
    to: '/staff/manage-assignments',
    label: 'Manage Assignments',
    icon: <Briefcase className="w-4 h-4" />,
    requiredPermission: 'manage_assignments',
  },
  {
    to: '/staff/marketplace',
    label: 'Job & Proposal Reviews',
    icon: <Store className="w-4 h-4" />,
    requiredPermission: 'manage_assignments',
  },
  {
    to: '/staff/video-manager',
    label: 'Video Hub',
    icon: <Video className="w-4 h-4" />,
    requiredPermission: 'manage_videos',
  },
  {
    to: '/staff/videos',
    label: 'Video Reviews',
    icon: <PlaySquare className="w-4 h-4" />,
    requiredPermission: 'review_videos',
  },
  {
    to: '/staff/manage-videos',
    label: 'Video Campaigns',
    icon: <Video className="w-4 h-4" />,
    requiredPermission: 'manage_videos',
  },
  {
    to: '/staff/video-assessments',
    label: 'Video Assessments',
    icon: <Video className="w-4 h-4" />,
    requiredPermission: 'review_videos',
  },
  {
    to: '/staff/verification',
    label: 'Verification Hub',
    icon: <UserCheck className="w-4 h-4" />,
    requiredPermission: 'verify_students',
  },
  {
    to: '/staff/compliance',
    label: 'Compliance Hub',
    icon: <ShieldCheck className="w-4 h-4" />,
    requiredPermission: 'view_audit_logs',
  },
  {
    to: '/staff/finance',
    label: 'Finance Hub',
    icon: <BarChart3 className="w-4 h-4" />,
    requiredPermission: 'view_finance',
  },
  {
    to: '/staff/finance/ledger',
    label: 'Finance Ledger',
    icon: <BarChart3 className="w-4 h-4" />,
    requiredPermission: 'view_finance',
  },
  {
    to: '/staff/paystack',
    label: 'Paystack Payments',
    icon: <CreditCard className="w-4 h-4" />,
    requiredPermission: 'view_finance',
  },
  {
    to: '/staff/commercial-control',
    label: 'Commercial Control',
    icon: <Sliders className="w-4 h-4" />,
    requiredPermission: 'view_finance',
  },
  {
    to: '/staff/wallets',
    label: 'Wallets',
    icon: <Wallet className="w-4 h-4" />,
    requiredPermission: 'view_wallets',
  },
  {
    to: '/staff/withdrawals',
    label: 'Withdrawals',
    icon: <ArrowLeftRight className="w-4 h-4" />,
    requiredPermission: 'manage_withdrawals',
  },
  {
    to: '/staff/referrals',
    label: 'Referrals',
    icon: <Users className="w-4 h-4" />,
    requiredPermission: 'manage_referrals',
  },
  {
    to: '/staff/complaints',
    label: 'Complaints',
    icon: <LifeBuoy className="w-4 h-4" />,
    requiredPermission: 'manage_support',
  },
  {
    to: '/staff/reviews',
    label: 'Client Reviews',
    icon: <Star className="w-4 h-4" />,
    requiredPermission: 'manage_support',
  },
  {
    to: '/staff/support',
    label: 'Support Tickets',
    icon: <LifeBuoy className="w-4 h-4" />,
    requiredPermission: 'manage_support',
  },
  {
    to: '/staff/connect',
    label: 'Messages',
    icon: <MessageSquare className="w-4 h-4" />,
    requiredPermission: 'manage_support',
  },
  {
    to: '/staff/gmail',
    label: 'Gmail Control Centre',
    icon: <Mail className="w-4 h-4" />,
    requiredPermission: 'manage_support',
  },
  {
    to: '/staff/email-notifications',
    label: 'Email Notifications',
    icon: <MailCheck className="w-4 h-4" />,
    requiredPermission: 'send_notifications',
  },
  {
    to: '/staff/clients',
    label: 'Client Management',
    icon: <ShieldCheck className="w-4 h-4" />,
    requiredPermission: 'manage_students',
  },
  {
    to: '/staff/students',
    label: 'Clients',
    icon: <Users className="w-4 h-4" />,
    requiredPermission: 'manage_students',
  },
  {
    to: '/staff/notifications',
    label: 'Notifications',
    icon: <Bell className="w-4 h-4" />,
    requiredPermission: 'send_notifications',
  },
  {
    to: '/staff/reports',
    label: 'Reports & Export',
    icon: <FileText className="w-4 h-4" />,
    requiredPermission: 'export_reports',
  },
  {
    to: '/staff/policies',
    label: 'Legal Policies',
    icon: <Scale className="w-4 h-4" />,
    requiredPermission: 'manage_policies',
  },
  {
    to: '/staff/settings',
    label: 'Account Settings',
    icon: <Settings className="w-4 h-4" />,
  },
];

export function StaffLayout() {
  const { userRecord, staffProfile, effectiveRole, hasPermission, isAdmin, logout, firebaseUser } =
    useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = STAFF_NAV_ITEMS.filter(
    (item) => !item.requiredPermission || hasPermission(item.requiredPermission)
  );

  const handleLogout = async () => {
    await logout();
    navigate('/staff/login', { replace: true });
  };

  const displayName =
    staffProfile?.fullName || userRecord?.fullName || firebaseUser?.displayName || 'Staff Member';

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.07]">
        <Link to="/staff" className="overflow-hidden flex items-center gap-2">
          {collapsed ? (
            <span className="font-bold text-[#00D98B] text-lg">TP</span>
          ) : (
            <div className="flex flex-col">
              <BrandLogo size="sm" />
              <span className="text-[10px] font-semibold tracking-wider uppercase text-[#38BDF8] mt-0.5">
                Staff Portal
              </span>
            </div>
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
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider uppercase text-[#64748B]">
            Authorized Workspace
          </p>
        )}
        {visibleItems.map((item) => (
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

        {isAdmin && (
          <Link
            to="/admin"
            onClick={() => setMobileOpen(false)}
            className="mt-4 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#8B5CF6] hover:bg-[#8B5CF6]/10 border border-[#8B5CF6]/20 transition-colors whitespace-nowrap"
          >
            <Shield className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">Admin Control Centre</span>}
          </Link>
        )}
      </nav>

      <div className="p-3 border-t border-white/[0.07] space-y-2">
        {!collapsed && (
          <div className="px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <p className="text-xs font-semibold text-[#F8FAFC] truncate">{displayName}</p>
            <p className="text-[11px] text-[#38BDF8] truncate">
              {ROLE_LABELS[effectiveRole] || effectiveRole}
            </p>
          </div>
        )}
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
    <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex">
      <aside
        className={`hidden lg:block shrink-0 bg-[#080F1B] border-r border-white/[0.07] transition-[width] duration-200 sticky top-0 h-screen no-print ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        {SidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[264px] bg-[#080F1B] border-r border-white/[0.08] h-full">
            {SidebarContent}
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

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
              <p className="text-sm font-semibold text-[#F8FAFC] truncate">{displayName}</p>
              <p className="text-xs text-[#94A3B8] truncate">
                {ROLE_LABELS[effectiveRole] || effectiveRole}
                <span aria-hidden="true"> · </span>
                <span className="text-[#00D98B]">Authorized Staff Session</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {hasPermission('send_notifications') && (
              <Link
                to="/staff/notifications"
                className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.08] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
              </Link>
            )}
            <Link
              to="/staff/settings"
              className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-white/[0.08] transition-colors"
              aria-label="Staff account settings"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
