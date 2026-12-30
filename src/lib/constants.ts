import { ApplicationPortalSettings, LegalSettings, PlatformSettings, StaffRole } from './types';

export const HERO_IMAGE = '/src/assets/images/hero_taskpay_workspace_1798286568183.jpg';
export const ABOUT_IMAGE = '/src/assets/images/about_students_collab_1798286568710.jpg';
export const TASKS_IMAGE = '/src/assets/images/task_marketplace_visual_1798286568645.jpg';
export const VIDEOS_IMAGE = '/src/assets/images/video_campaign_visual_1798286569566.jpg';

export const ASSIGNMENT_CATEGORIES = [
  'Research Assistance',
  'Data Entry',
  'Document Formatting',
  'Transcription',
  'Digital Content Tasks',
  'Surveys & Research Activities',
  'Other Approved Tasks',
];

export const COUNTRIES = [
  'Kenya',
  'Uganda',
  'Tanzania',
  'Rwanda',
  'Nigeria',
  'Ghana',
  'South Africa',
  'Egypt',
  'United Kingdom',
  'United States',
  'Canada',
  'Other',
];

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  mpesa: 'Safaricom M-Pesa',
  airtel_money: 'Airtel Money',
  paystack: 'Paystack',
  flutterwave: 'Flutterwave',
  paypal: 'PayPal',
  equity_bank: 'Equity Bank',
  kcb_bank: 'KCB Bank',
  bank_transfer: 'Bank Transfer',
};

export const ROLE_LABELS: Record<string, string> = {
  student: 'Client',
  client: 'Client',
  worker: 'Worker / Service Provider',
  agent: 'Agent',
  super_admin: 'Super Administrator',
  admin: 'Administrator',
  assignment_manager: 'Assignment Manager',
  assignment_reviewer: 'Assignment Reviewer',
  video_campaign_manager: 'Video Campaign Manager',
  video_reviewer: 'Video Reviewer',
  finance_officer: 'Finance Officer',
  support_agent: 'Client Support Agent',
  verification_officer: 'Client Verification Officer',
  compliance_officer: 'Reports & Compliance Officer',
};

export const MARKETPLACE_CATEGORIES = [
  'Academic Assistance',
  'Research & Analysis',
  'Data Entry & Spreadsheets',
  'Document Formatting & Editing',
  'Transcription & Subtitling',
  'Digital Content & Writing',
  'Design & Presentations',
  'Technical & Web Tasks',
  'Surveys & Field Support',
  'General Digital Tasks',
];

export const DEFAULT_PORTAL_SETTINGS: ApplicationPortalSettings = {
  registrationOpen: true,
  clientApplicationsOpen: true,
  workerApplicationsOpen: true,
  agentApplicationsOpen: true,
  activationRequired: true,
  activationFeeKes: 50,
  withdrawalChargePercent: 25,
  platformCommissionPercent: 10,
  adminReviewWindowMinutes: 90,
  websiteName: 'TASKPAY.COM',
  tagline: 'Work Smarter. Complete Tasks. Earn More.',
  logoUrl: '',
  faviconUrl: '',
  homepageBackgroundUrl: '',
  dashboardWallpaperUrl: '',
  brandAccentPrimary: '#00D98B',
  brandAccentSecondary: '#38BDF8',
  announcementEnabled: false,
  announcementText: '',
  whatsappSupportNumber: '',
  supportEmail: 'support@taskpay.com',
  footerNote: '© TASKPAY.COM — Unified Digital Task, Service Marketplace & Payment Platform.',
};

export const STAFF_ROLE_OPTIONS: StaffRole[] = [
  'super_admin',
  'admin',
  'assignment_manager',
  'assignment_reviewer',
  'video_campaign_manager',
  'video_reviewer',
  'finance_officer',
  'support_agent',
  'verification_officer',
  'compliance_officer',
];

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  siteName: 'TASKPAY.COM',
  slogan: 'Complete Tasks. Watch Videos. Earn Rewards.',
  logoUrl: '',
  backgroundUrl: '',
  currency: 'USD',
  supportEmail: 'support@taskpay.com',
  supportPhone: '+254 700 000 000',
  registrationEnabled: true,
  manualApprovalRequired: true,
  assignmentsEnabled: true,
  videosEnabled: true,
  minWithdrawalAmount: 5,
  maxWithdrawalAmount: 500,
  withdrawalFee: 0,
  dailyWithdrawalLimit: 500,
  withdrawalProcessingTime: '1–2 business days after finance verification',
  referralCommission: 0.5,
  referralEnabled: true,
  maxUploadSizeMb: 10,
};

export const DEFAULT_EMAIL_TEMPLATES: Record<string, { subject: string; body: string }> = {
  welcome: {
    subject: 'Welcome to TASKPAY.COM',
    body: 'Hello {{name}},\n\nYour client account has been created. Please verify your email address to access the platform.',
  },
  email_verification: {
    subject: 'Verify your TASKPAY.COM email address',
    body: 'Hello {{name}},\n\nClick the verification link sent to your inbox to activate your account security.',
  },
  password_reset: {
    subject: 'Reset your TASKPAY.COM password',
    body: 'Hello {{name}},\n\nA password reset was requested for your account. Follow the secure link to set a new password.',
  },
  account_approved: {
    subject: 'Your TASKPAY.COM account is approved',
    body: 'Hello {{name}},\n\nYour registration has been reviewed and approved. You can now browse assignments and video campaigns.',
  },
  account_suspended: {
    subject: 'Important notice regarding your TASKPAY.COM account',
    body: 'Hello {{name}},\n\nYour account access has been temporarily suspended. Contact support if you need clarification.',
  },
  assignment_submitted: {
    subject: 'Submission received — {{title}}',
    body: 'Hello {{name}},\n\nWe received your work for "{{title}}". Our reviewers will evaluate it shortly.',
  },
  assignment_approved: {
    subject: 'Assignment approved — {{amount}} credited',
    body: 'Hello {{name}},\n\nYour submission for "{{title}}" was approved and {{amount}} has been credited to your wallet ledger.',
  },
  assignment_rejected: {
    subject: 'Submission update — {{title}}',
    body: 'Hello {{name}},\n\nYour submission for "{{title}}" could not be approved. Feedback: {{feedback}}',
  },
  video_reward: {
    subject: 'Video reward credited — {{amount}}',
    body: 'Hello {{name}},\n\nYour completion for "{{title}}" passed verification and {{amount}} has been added to your wallet.',
  },
  withdrawal_requested: {
    subject: 'Withdrawal request received — {{amount}}',
    body: 'Hello {{name}},\n\nYour withdrawal request for {{amount}} via {{method}} is now queued for finance review.',
  },
  withdrawal_paid: {
    subject: 'Withdrawal paid — Reference {{reference}}',
    body: 'Hello {{name}},\n\nYour withdrawal of {{amount}} has been paid. Payment reference: {{reference}}.',
  },
  staff_invitation: {
    subject: 'You have been invited to TASKPAY.COM Staff Portal',
    body: 'Hello {{name}},\n\nYou have been invited to join TASKPAY.COM as {{role}}. Sign in with your verified email address.',
  },
};

export const DEFAULT_LEGAL_SETTINGS: LegalSettings = {
  terms: `Last updated: December 2026

1. Acceptance of Terms
By creating an account or accessing TASKPAY.COM, you agree to comply with these Terms and Conditions and all related policies.

2. Eligibility & Accounts
You must provide accurate registration details, verify your email address, and maintain a single account per individual. Duplicate accounts or impersonation result in immediate suspension.

3. Earning Categories
TASKPAY.COM supports exactly two earning categories: (a) completing approved digital assignments and research-assistance tasks, and (b) completing verified sponsored or educational video campaigns. We do not sell paid training packages or guaranteed investment returns.

4. Review & Rewards
No wallet credit is guaranteed until an authorized reviewer approves a valid submission or verified video completion. Rewards are recorded on an auditable ledger and may be withheld if suspicious activity or policy breaches are detected.

5. Academic Integrity
TASKPAY.COM strictly prohibits impersonation, plagiarism, cheating, or dishonest submission of assessed academic coursework.`,
  privacy: `Last updated: December 2026

1. Information We Collect
We collect your name, email address, phone number, country, institution (optional), uploaded task files, playback verification logs, withdrawal payment details, and support ticket messages.

2. How We Use Information
Your information is used strictly to verify identity, review tasks and video completions, credit your wallet ledger, process withdrawals, prevent fraud, and provide customer support.

3. Data Isolation & Protection
Personal records, wallets, and uploaded documents are protected through Firebase Authentication and strict role-based security rules. We never sell client personal information to third parties.

4. Audit & Retention
Financial transactions and administrative actions are permanently logged for reconciliation, security auditing, and dispute resolution.`,
  guidelines: `1. Maintain honest, accurate profile details at all times.
2. Submit original, properly formatted work that meets the published requirements and deadline.
3. Never use bots, scripts, tab-switching cheats, or automated players on video campaigns.
4. Keep communication with reviewers and support staff respectful and clear.
5. Never share your account password or attempt to create duplicate referral accounts.`,
  assignmentPolicy: `1. Only published, open assignments accept submissions.
2. Clients may upload PDF, DOC, DOCX, JPG, or PNG files within the configured file size limit.
3. Submission statuses move from Submitted -> Under Review -> Correction Required / Approved / Rejected -> Paid.
4. Wallet credits are issued exclusively after authorized reviewer approval using duplicate-safe ledger entries.
5. Assignments must never be used to commit plagiarism, exam impersonation, or academic dishonesty.`,
  videoPolicy: `1. Simply opening a video URL never qualifies for a reward.
2. Direct videos and supported YouTube embeds track real playback progress, duration requirements, seek-skip attempts, and tab focus signals.
3. External links without supported playback APIs are clearly marked for manual review and are never misrepresented as playback-verified.
4. Duplicate sessions, abnormal seek skipping, or automated playback may be flagged and rejected by Video Reviewers.
5. Credits are issued strictly after verified completion approval.`,
  paymentPolicy: `1. The primary platform accounting currency is USD (United States Dollar, $).
2. Supported payment providers (subject to country eligibility, API approval, and Super Admin activation) include Safaricom M-Pesa, Airtel Money, Paystack, Flutterwave, PayPal, Equity Bank, and KCB Bank.
3. Foreign currency payments and payouts display the exchange rate, provider fees, conversion fees, and estimated received amount prior to confirmation.
4. Withdrawals move through Pending -> Under Review -> Approved -> Processing -> Paid (or Failed / Rejected / Cancelled).
5. A withdrawal is never marked Paid by approving alone; finance records a verified payout reference confirming completion.`,
  referralPolicy: `1. Every registered client receives a unique referral code and link.
2. Self-referrals, duplicate accounts, and click-only manipulation are strictly prohibited.
3. Commissions are never awarded for clicks or unverified signups; referrals must meet qualification requirements and receive administrative approval.
4. Super Admin may adjust commission amounts, limits, or programme availability at any time.`,
  emailTemplates: DEFAULT_EMAIL_TEMPLATES,
};

export function formatMoney(amount: number, currency = 'USD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const code = (currency || 'USD').toUpperCase();
  const decimals = code === 'UGX' || code === 'TZS' ? 0 : 2;
  const formatted = safe.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (code === 'USD') {
    return safe < 0 ? `-$${Math.abs(safe).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `$${formatted}`;
  }
  return `${code} ${formatted}`;
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatStatusLabel(status?: string): string {
  if (!status) return '—';
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getStatusColorClass(status?: string): string {
  switch (status) {
    case 'active':
    case 'approved':
    case 'paid':
    case 'completed':
    case 'resolved':
    case 'open':
    case 'published':
    case 'accepted':
      return 'text-[#00D98B]';
    case 'pending':
    case 'pending_approval':
    case 'pending_review':
    case 'proposal_pending':
    case 'under_review':
    case 'under_client_review':
    case 'under_admin_review':
    case 'assigned':
    case 'in_progress':
    case 'processing':
    case 'submitted':
    case 'resubmitted':
    case 'qualified':
    case 'paused':
    case 'new':
    case 'watching':
    case 'assessment_in_progress':
    case 'awaiting_review':
    case 'awaiting_signature':
    case 'awaiting_client_response':
      return 'text-[#38BDF8]';
    case 'correction_required':
    case 'correction_requested':
    case 'corrections_required':
    case 'restricted':
    case 'escalated':
      return 'text-amber-400';
    case 'suspended':
    case 'rejected':
    case 'cancelled':
    case 'disputed':
    case 'failed':
    case 'flagged':
    case 'assessment_failed':
      return 'text-rose-400';
    case 'closed':
    case 'archived':
    case 'draft':
    case 'reversed':
    default:
      return 'text-[#94A3B8]';
  }
}
