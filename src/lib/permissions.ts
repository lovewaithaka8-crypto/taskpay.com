import { StaffRole, UserRole } from './types';

export type PermissionKey =
  // Core record operations
  | 'view_overview'
  | 'view_records'
  | 'create_records'
  | 'edit_records'
  | 'delete_records'
  | 'publish_campaigns'
  // Assignments & Submissions
  | 'manage_assignments'
  | 'review_submissions'
  | 'approve_submissions'
  | 'reject_submissions'
  | 'request_corrections'
  // Videos
  | 'manage_videos'
  | 'review_videos'
  // Students & Verification
  | 'manage_students'
  | 'verify_students'
  | 'suspend_accounts'
  | 'manage_client_restrictions'
  | 'approve_high_risk_actions'
  | 'manage_entitlements'
  | 'manage_investigations'
  | 'manage_admin_notes'
  | 'send_client_communications'
  // Financial & Wallets
  | 'view_finance'
  | 'view_wallets'
  | 'manage_wallets'
  | 'review_withdrawals'
  | 'approve_withdrawals'
  | 'confirm_payments'
  | 'manage_withdrawals'
  | 'manage_referrals'
  // Support, Reports & Compliance
  | 'manage_support'
  | 'send_notifications'
  | 'export_reports'
  | 'view_audit_logs'
  // Email & Gmail Control
  | 'gmail_view_inbox'
  | 'gmail_send_email'
  | 'gmail_manage_labels'
  | 'gmail_trash_messages'
  | 'gmail_manage_templates'
  | 'gmail_manage_connection'
  // Restricted Governance (Super Admin control)
  | 'manage_staff'
  | 'manage_policies'
  | 'manage_settings';

export type PermissionGroup =
  | 'Core Access'
  | 'Assignments & Videos'
  | 'Students & Verification'
  | 'Finance & Payments'
  | 'Support & Compliance'
  | 'Email & Gmail Control'
  | 'Restricted Governance';

export interface PermissionMeta {
  key: PermissionKey;
  label: string;
  description: string;
  group: PermissionGroup;
  restricted?: boolean;
}

export const ALL_PERMISSIONS: PermissionMeta[] = [
  // Core Access
  { key: 'view_overview', label: 'View Dashboard Overview', description: 'Access operational KPIs and queue counts', group: 'Core Access' },
  { key: 'view_records', label: 'View Records', description: 'Read authorized platform records in read-only mode', group: 'Core Access' },
  { key: 'create_records', label: 'Create Records', description: 'Create new assignments, campaigns, or notices', group: 'Core Access' },
  { key: 'edit_records', label: 'Edit Records', description: 'Modify existing authorized records and briefs', group: 'Core Access' },
  { key: 'delete_records', label: 'Delete Records', description: 'Remove drafts or authorized obsolete records', group: 'Core Access', restricted: true },
  { key: 'publish_campaigns', label: 'Publish Campaigns', description: 'Publish assignments or video campaigns live to students', group: 'Core Access' },

  // Assignments & Videos
  { key: 'manage_assignments', label: 'Manage Assignments', description: 'Configure assignments, deadlines, rewards, and availability', group: 'Assignments & Videos' },
  { key: 'review_submissions', label: 'Review Submissions', description: 'Open and evaluate submitted student assignment work', group: 'Assignments & Videos' },
  { key: 'approve_submissions', label: 'Approve Submissions', description: 'Approve valid assignment or video submissions for credit', group: 'Assignments & Videos' },
  { key: 'reject_submissions', label: 'Reject Submissions', description: 'Reject non-compliant submissions with written feedback', group: 'Assignments & Videos' },
  { key: 'request_corrections', label: 'Request Corrections', description: 'Return work as Correction Required for student revision', group: 'Assignments & Videos' },
  { key: 'manage_videos', label: 'Manage Video Campaigns', description: 'Create, schedule, edit, pause, or close video campaigns', group: 'Assignments & Videos' },
  { key: 'review_videos', label: 'Review Video Completions', description: 'Inspect playback telemetry and verify reward eligibility', group: 'Assignments & Videos' },

  // Students & Verification
  { key: 'manage_students', label: 'Manage Students', description: 'Inspect student profiles, history, and administrative notes', group: 'Students & Verification' },
  { key: 'verify_students', label: 'Verify Student Accounts', description: 'Approve pending student registrations and flag suspicious ones', group: 'Students & Verification' },
  { key: 'suspend_accounts', label: 'Suspend Accounts', description: 'Temporarily suspend or reactivate non-compliant accounts', group: 'Students & Verification', restricted: true },
  { key: 'manage_client_restrictions', label: 'Manage Client Restrictions', description: 'Apply or lift feature-level client account restrictions and warnings', group: 'Students & Verification', restricted: true },
  { key: 'approve_high_risk_actions', label: 'Approve High-Risk Actions', description: 'Act as second approver for wallet adjustments, reversals, overrides, and deletions', group: 'Restricted Governance', restricted: true },
  { key: 'manage_entitlements', label: 'Manage Premium & Waivers', description: 'Grant, extend, waive, or revoke client premium plans and fee waivers', group: 'Students & Verification', restricted: true },
  { key: 'manage_investigations', label: 'Manage Security Investigations', description: 'Open, record evidence, and resolve client security investigations', group: 'Support & Compliance', restricted: true },
  { key: 'manage_admin_notes', label: 'Manage Private Client Notes', description: 'Create and view internal staff-only notes hidden from clients', group: 'Students & Verification' },
  { key: 'send_client_communications', label: 'Send Client Communications', description: 'Send targeted notifications and email notices directly to clients', group: 'Support & Compliance' },

  // Finance & Payments
  { key: 'view_finance', label: 'View Finance Centre', description: 'Read financial summaries and reconciliation tables', group: 'Finance & Payments' },
  { key: 'view_wallets', label: 'View Wallets', description: 'Inspect student wallet balances and transaction ledgers', group: 'Finance & Payments' },
  { key: 'manage_wallets', label: 'Adjust Wallets', description: 'Apply reason-logged manual wallet adjustments', group: 'Finance & Payments', restricted: true },
  { key: 'review_withdrawals', label: 'Review Withdrawals', description: 'Inspect withdrawal requests and mark Under Review', group: 'Finance & Payments' },
  { key: 'approve_withdrawals', label: 'Approve Withdrawals', description: 'Approve eligible withdrawals within assigned limit', group: 'Finance & Payments', restricted: true },
  { key: 'confirm_payments', label: 'Confirm Payments', description: 'Record real payment references and confirm Paid status', group: 'Finance & Payments', restricted: true },
  { key: 'manage_withdrawals', label: 'Manage Withdrawal Queue', description: 'Access full withdrawal queue console', group: 'Finance & Payments', restricted: true },
  { key: 'manage_referrals', label: 'Manage Referrals', description: 'Verify qualifying referrals and approve commissions', group: 'Finance & Payments' },

  // Support & Compliance
  { key: 'manage_support', label: 'Manage Support Tickets', description: 'Handle complaints, inquiries, tickets, and escalations', group: 'Support & Compliance' },
  { key: 'send_notifications', label: 'Send Notifications', description: 'Send targeted updates and announcements to users', group: 'Support & Compliance' },
  { key: 'export_reports', label: 'Export Reports', description: 'Generate CSV exports and operational compliance reports', group: 'Support & Compliance' },
  { key: 'view_audit_logs', label: 'View Audit Logs', description: 'Inspect permanent administrative and security audit records', group: 'Support & Compliance', restricted: true },

  // Email & Gmail Control
  { key: 'gmail_view_inbox', label: 'View Gmail Inbox', description: 'Read connected mailbox messages, threads, and attachments', group: 'Email & Gmail Control' },
  { key: 'gmail_send_email', label: 'Send Gmail Messages', description: 'Compose drafts, send emails, and reply via connected mailbox', group: 'Email & Gmail Control' },
  { key: 'gmail_manage_labels', label: 'Manage Gmail Labels & Archive', description: 'Archive, star, mark read/unread, and organize email labels', group: 'Email & Gmail Control' },
  { key: 'gmail_trash_messages', label: 'Trash Gmail Messages', description: 'Move emails to Gmail Trash (recoverable for 30 days)', group: 'Email & Gmail Control', restricted: true },
  { key: 'gmail_manage_templates', label: 'Manage Email Templates', description: 'Edit automated TASKPAY.COM operational email templates', group: 'Email & Gmail Control' },
  { key: 'gmail_manage_connection', label: 'Manage Gmail Connection & Scopes', description: 'Connect/disconnect mailbox, manage OAuth scopes, and auto-replies', group: 'Email & Gmail Control', restricted: true },

  // Restricted Governance
  { key: 'manage_staff', label: 'Manage Staff & Invitations', description: 'Invite staff, assign roles, edit permissions, and revoke access', group: 'Restricted Governance', restricted: true },
  { key: 'manage_policies', label: 'Manage Legal Policies', description: 'Create, edit, publish, archive, and version legal policies', group: 'Restricted Governance', restricted: true },
  { key: 'manage_settings', label: 'Manage Platform Settings', description: 'Control branding, limits, fees, and security configuration', group: 'Restricted Governance', restricted: true },
];

export const PERMISSION_GROUPS: PermissionGroup[] = [
  'Core Access',
  'Assignments & Videos',
  'Students & Verification',
  'Finance & Payments',
  'Support & Compliance',
  'Email & Gmail Control',
  'Restricted Governance',
];

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  student: [],
  client: [],
  worker: [],
  agent: [],
  super_admin: ALL_PERMISSIONS.map((p) => p.key),
  admin: [
    'view_overview',
    'view_records',
    'create_records',
    'edit_records',
    'publish_campaigns',
    'manage_assignments',
    'review_submissions',
    'approve_submissions',
    'reject_submissions',
    'request_corrections',
    'manage_videos',
    'review_videos',
    'manage_students',
    'verify_students',
    'manage_client_restrictions',
    'manage_entitlements',
    'manage_admin_notes',
    'send_client_communications',
    'manage_support',
    'send_notifications',
    'export_reports',
    'view_audit_logs',
    'gmail_view_inbox',
    'gmail_send_email',
    'gmail_manage_labels',
    'gmail_trash_messages',
    'gmail_manage_templates',
  ],
  assignment_manager: [
    'view_overview',
    'view_records',
    'create_records',
    'edit_records',
    'publish_campaigns',
    'manage_assignments',
  ],
  assignment_reviewer: [
    'view_overview',
    'view_records',
    'review_submissions',
    'approve_submissions',
    'reject_submissions',
    'request_corrections',
  ],
  video_campaign_manager: [
    'view_overview',
    'view_records',
    'create_records',
    'edit_records',
    'publish_campaigns',
    'manage_videos',
  ],
  video_reviewer: [
    'view_overview',
    'view_records',
    'review_videos',
    'approve_submissions',
    'reject_submissions',
  ],
  finance_officer: [
    'view_overview',
    'view_records',
    'view_finance',
    'view_wallets',
    'review_withdrawals',
    'approve_withdrawals',
    'approve_high_risk_actions',
    'confirm_payments',
    'manage_withdrawals',
    'manage_referrals',
    'manage_admin_notes',
    'export_reports',
  ],
  support_agent: [
    'view_overview',
    'view_records',
    'manage_students',
    'manage_admin_notes',
    'send_client_communications',
    'manage_support',
    'gmail_view_inbox',
    'gmail_send_email',
    'gmail_manage_labels',
  ],
  verification_officer: [
    'view_overview',
    'view_records',
    'manage_students',
    'verify_students',
    'suspend_accounts',
    'manage_client_restrictions',
    'manage_investigations',
    'manage_admin_notes',
  ],
  compliance_officer: [
    'view_overview',
    'view_records',
    'view_finance',
    'view_wallets',
    'manage_investigations',
    'manage_admin_notes',
    'export_reports',
    'view_audit_logs',
  ],
};

export const ROLE_DESCRIPTIONS: Record<StaffRole, string> = {
  super_admin: 'Full control over the entire platform, staff, finances, policies, security, and system operations.',
  admin: 'Manages students, assignments, video campaigns, support, and operations. Financial and security permissions are restricted by Super Admin.',
  assignment_manager: 'Creates, publishes, edits, and manages assignments, deadlines, rewards, and task availability.',
  assignment_reviewer: 'Reviews student submissions, approves work, requests corrections, rejects submissions, and provides feedback.',
  video_campaign_manager: 'Creates video campaigns, manages video links, reward amounts, viewing requirements, and schedules.',
  video_reviewer: 'Reviews video completion records, inspects suspicious activity flags, and verifies reward eligibility.',
  finance_officer: 'Reviews wallet transactions, earnings, withdrawals, payment records, and financial reports within assigned approval limits.',
  support_agent: 'Handles student complaints, account assistance, support tickets, inquiries, and escalations.',
  verification_officer: 'Reviews student registration details, verifies accounts, and flags suspicious registrations.',
  compliance_officer: 'Prepares operational reports, monitors policy compliance, reviews audit records, and reports irregularities.',
};

export function resolveEffectivePermissions(
  role: UserRole,
  explicitPermissions?: string[] | null
): PermissionKey[] {
  if (role === 'super_admin') return ALL_PERMISSIONS.map((p) => p.key);
  if (role === 'student' || role === 'client' || role === 'worker' || role === 'agent') return [];
  if (explicitPermissions && explicitPermissions.length > 0) {
    const validSet = new Set<string>(ALL_PERMISSIONS.map((p) => p.key));
    return explicitPermissions.filter((p): p is PermissionKey => validSet.has(p));
  }
  return ROLE_DEFAULT_PERMISSIONS[role] || [];
}

export function hasPermission(
  role: UserRole,
  effectivePermissions: PermissionKey[],
  required?: PermissionKey
): boolean {
  if (!required) return true;
  if (role === 'super_admin') return true;
  return effectivePermissions.includes(required);
}

/**
 * Returns the verified default landing workplace after authentication.
 */
export function getDefaultLandingRoute(role: UserRole, permissions?: PermissionKey[]): string {
  switch (role) {
    case 'super_admin':
    case 'admin':
      return '/admin';
    case 'assignment_manager':
      return '/staff/assignment-manager';
    case 'assignment_reviewer':
      return '/staff/assignments';
    case 'video_campaign_manager':
      return '/staff/video-manager';
    case 'video_reviewer':
      return '/staff/videos';
    case 'finance_officer':
      return '/staff/finance';
    case 'support_agent':
      return '/staff/support';
    case 'verification_officer':
      return '/staff/verification';
    case 'compliance_officer':
      return '/staff/compliance';
    case 'client':
      return '/client';
    case 'worker':
      return '/worker';
    case 'agent':
      return '/agent';
    case 'student':
    default:
      if (permissions && permissions.length > 0 && permissions.includes('view_overview')) {
        return '/staff';
      }
      return '/dashboard';
  }
}

export function generateInviteToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
}

export function getDefaultRolePermissions(role: StaffRole): PermissionKey[] {
  return ROLE_DEFAULT_PERMISSIONS[role] || [];
}
