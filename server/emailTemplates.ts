import { escapeHtml, sanitizeEmailUrl, sanitizeHeaderText } from './emailUtils.js';

export type EmailCategory =
  | 'task'
  | 'submission'
  | 'payment'
  | 'account'
  | 'client'
  | 'admin';

export type EmailPreferenceKey =
  | 'mandatory'
  | 'taskUpdates'
  | 'platformUpdates'
  | 'marketingAnnouncements';

export type EmailEventType =
  // A. Task notifications (14)
  | 'task.assigned_received'
  | 'task.new_available'
  | 'task.posted_by_client'
  | 'task.proposal_received'
  | 'task.proposal_accepted'
  | 'task.proposal_rejected'
  | 'task.assigned_to_worker'
  | 'task.deadline_approaching'
  | 'task.deadline_missed'
  | 'task.started'
  | 'task.updated'
  | 'task.cancelled'
  | 'task.completed'
  | 'task.reassigned'
  // B. Submission notifications (9)
  | 'submission.received'
  | 'submission.under_review'
  | 'submission.approved'
  | 'submission.rejected'
  | 'submission.requires_corrections'
  | 'submission.resubmitted'
  | 'submission.approved_after_corrections'
  | 'submission.review_completed'
  | 'submission.review_delayed'
  // C. Payment and wallet notifications (16)
  | 'payment.activation_initiated'
  | 'payment.activation_successful'
  | 'payment.activation_failed'
  | 'payment.verification_pending'
  | 'payment.verified'
  | 'payment.wallet_credited'
  | 'payment.wallet_debited'
  | 'payment.earnings_received'
  | 'payment.withdrawal_submitted'
  | 'payment.withdrawal_approved'
  | 'payment.withdrawal_rejected'
  | 'payment.withdrawal_processing'
  | 'payment.withdrawal_completed'
  | 'payment.withdrawal_failed'
  | 'payment.referral_reward_credited'
  | 'payment.reversal_refund_processed'
  // D. Account notifications (14)
  | 'account.registered'
  | 'account.email_verification_required'
  | 'account.email_verified'
  | 'account.awaiting_approval'
  | 'account.approved'
  | 'account.rejected'
  | 'account.suspended'
  | 'account.restored'
  | 'account.password_reset_requested'
  | 'account.password_changed'
  | 'account.new_login_detected'
  | 'account.security_changed'
  | 'account.profile_updated'
  | 'account.phone_updated'
  // E. Client notifications (8)
  | 'client.new_worker_proposal'
  | 'client.worker_assigned'
  | 'client.submission_received'
  | 'client.submission_approved'
  | 'client.submission_rejected'
  | 'client.payment_verified'
  | 'client.task_completed'
  | 'client.requires_attention'
  // F. Admin and staff notifications (12)
  | 'admin.new_user_registered'
  | 'admin.new_client_registered'
  | 'admin.new_worker_registered'
  | 'admin.new_task_posted'
  | 'admin.new_proposal_submitted'
  | 'admin.submission_awaiting_review'
  | 'admin.submission_awaiting_approval'
  | 'admin.withdrawal_awaiting_approval'
  | 'admin.payment_verification_issue'
  | 'admin.failed_email_delivery'
  | 'admin.system_alert'
  | 'admin.suspicious_activity';

export interface EmailEventDefinition {
  eventType: EmailEventType;
  category: EmailCategory;
  label: string;
  description: string;
  mandatory: boolean;
  preferenceKey: EmailPreferenceKey;
  audience: 'user' | 'client' | 'worker' | 'admin';
  defaultSubject: string;
  defaultHeading: string;
  defaultBody: string;
  defaultCtaLabel: string;
  defaultCtaPath: string;
}

export const EMAIL_CATEGORY_LABELS: Record<EmailCategory, string> = {
  task: 'Task Notifications',
  submission: 'Submission Notifications',
  payment: 'Payment & Wallet Notifications',
  account: 'Account & Security Notifications',
  client: 'Client Notifications',
  admin: 'Admin & Staff Alerts',
};

export const EMAIL_EVENT_CATALOG: EmailEventDefinition[] = [
  // A. Task notifications (14)
  {
    eventType: 'task.assigned_received',
    category: 'task',
    label: 'Task Assigned / Received',
    description: 'Sent when a user receives a newly assigned task.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'worker',
    defaultSubject: 'TASKPAY – A New Task Has Been Assigned to You',
    defaultHeading: 'New Task Assigned',
    defaultBody: 'A new task "{{taskTitle}}" has been assigned to your account. Review the instructions, deadline, and agreed terms in your workplace.',
    defaultCtaLabel: 'Open Assigned Task',
    defaultCtaPath: '/worker/active',
  },
  {
    eventType: 'task.new_available',
    category: 'task',
    label: 'New Task Available',
    description: 'Sent when a new task is opened on the platform.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'worker',
    defaultSubject: 'TASKPAY – New Task Available on the Marketplace',
    defaultHeading: 'New Task Available',
    defaultBody: 'A new task "{{taskTitle}}" is now available for proposals on TASKPAY. Sign in to inspect the requirements and submit your offer.',
    defaultCtaLabel: 'Browse Tasks',
    defaultCtaPath: '/worker/browse',
  },
  {
    eventType: 'task.posted_by_client',
    category: 'task',
    label: 'Task Posted by Client',
    description: 'Confirmation sent to the client after posting a task.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'client',
    defaultSubject: 'TASKPAY – Your Task Has Been Published',
    defaultHeading: 'Task Published Successfully',
    defaultBody: 'Your task "{{taskTitle}}" is now live on the TASKPAY marketplace. Verified workers can now submit proposals for your review.',
    defaultCtaLabel: 'View My Tasks',
    defaultCtaPath: '/client/tasks',
  },
  {
    eventType: 'task.proposal_received',
    category: 'task',
    label: 'Proposal Received',
    description: 'Confirmation when a proposal is received on a task.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'client',
    defaultSubject: 'TASKPAY – New Proposal Received for Your Task',
    defaultHeading: 'New Proposal Received',
    defaultBody: '{{workerName}} has submitted a proposal for "{{taskTitle}}". Review the proposed price, delivery estimate, and message.',
    defaultCtaLabel: 'Review Proposal',
    defaultCtaPath: '/client/proposals',
  },
  {
    eventType: 'task.proposal_accepted',
    category: 'task',
    label: 'Proposal Accepted',
    description: 'Sent to worker when their proposal is accepted.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'worker',
    defaultSubject: 'TASKPAY – Your Proposal Has Been Accepted',
    defaultHeading: 'Proposal Accepted',
    defaultBody: 'Your proposal for "{{taskTitle}}" has been accepted. You can now start working and submit deliverables from your workplace.',
    defaultCtaLabel: 'Start Task',
    defaultCtaPath: '/worker/active',
  },
  {
    eventType: 'task.proposal_rejected',
    category: 'task',
    label: 'Proposal Rejected',
    description: 'Sent to worker when their proposal is declined.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'worker',
    defaultSubject: 'TASKPAY – Update on Your Task Proposal',
    defaultHeading: 'Proposal Not Selected',
    defaultBody: 'Your proposal for "{{taskTitle}}" was not selected. {{reason}} You can continue submitting offers on other open tasks.',
    defaultCtaLabel: 'Browse Open Tasks',
    defaultCtaPath: '/worker/browse',
  },
  {
    eventType: 'task.assigned_to_worker',
    category: 'task',
    label: 'Task Assigned to Worker',
    description: 'Sent when a client or admin assigns a task to a worker.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'worker',
    defaultSubject: 'TASKPAY – A New Task Has Been Assigned to You',
    defaultHeading: 'Task Assigned to You',
    defaultBody: 'You have been officially assigned to "{{taskTitle}}". Please review the brief, deadline, and delivery requirements before beginning.',
    defaultCtaLabel: 'View Assigned Work',
    defaultCtaPath: '/worker/active',
  },
  {
    eventType: 'task.deadline_approaching',
    category: 'task',
    label: 'Task Deadline Approaching',
    description: 'Reminder sent before a task deadline is due.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'worker',
    defaultSubject: 'TASKPAY – Reminder: Task Deadline Approaching',
    defaultHeading: 'Deadline Approaching',
    defaultBody: 'This is a reminder that your assigned task "{{taskTitle}}" is approaching its deadline ({{deadline}}). Please submit your work on time.',
    defaultCtaLabel: 'Open Task',
    defaultCtaPath: '/worker/active',
  },
  {
    eventType: 'task.deadline_missed',
    category: 'task',
    label: 'Task Deadline Missed',
    description: 'Alert sent when a task passes its due date.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'worker',
    defaultSubject: 'TASKPAY – Notice: Task Deadline Passed',
    defaultHeading: 'Task Deadline Missed',
    defaultBody: 'The deadline for "{{taskTitle}}" ({{deadline}}) has passed without completion. Please contact support or update your task status immediately.',
    defaultCtaLabel: 'Check Task Status',
    defaultCtaPath: '/worker/active',
  },
  {
    eventType: 'task.started',
    category: 'task',
    label: 'Task Started',
    description: 'Sent when work begins on an assigned task.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'client',
    defaultSubject: 'TASKPAY – Work Has Started on Your Task',
    defaultHeading: 'Task In Progress',
    defaultBody: '{{workerName}} has started working on "{{taskTitle}}". You will be notified as soon as deliverables are uploaded for review.',
    defaultCtaLabel: 'Track Progress',
    defaultCtaPath: '/client/tasks',
  },
  {
    eventType: 'task.updated',
    category: 'task',
    label: 'Task Updated',
    description: 'Sent when task scope, instructions, or status changes.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'user',
    defaultSubject: 'TASKPAY – Task Details Updated',
    defaultHeading: 'Task Updated',
    defaultBody: 'The task "{{taskTitle}}" has been updated. {{details}} Please review the latest instructions in your portal.',
    defaultCtaLabel: 'View Task Updates',
    defaultCtaPath: '/dashboard',
  },
  {
    eventType: 'task.cancelled',
    category: 'task',
    label: 'Task Cancelled',
    description: 'Sent when a task is cancelled by client or admin.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Task Has Been Cancelled',
    defaultHeading: 'Task Cancelled',
    defaultBody: 'The task "{{taskTitle}}" has been cancelled. {{reason}} Reach out to Support Centre if you need assistance.',
    defaultCtaLabel: 'Visit Support Centre',
    defaultCtaPath: '/dashboard/support',
  },
  {
    eventType: 'task.completed',
    category: 'task',
    label: 'Task Completed',
    description: 'Sent when a task is marked completed.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Task Completed Successfully',
    defaultHeading: 'Task Completed',
    defaultBody: 'The task "{{taskTitle}}" has been marked as completed. Check your workplace for delivery summaries and any verified payout updates.',
    defaultCtaLabel: 'Open Workplace',
    defaultCtaPath: '/dashboard',
  },
  {
    eventType: 'task.reassigned',
    category: 'task',
    label: 'Task Reassigned',
    description: 'Sent when task ownership is reassigned.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'worker',
    defaultSubject: 'TASKPAY – Task Assignment Changed',
    defaultHeading: 'Task Reassigned',
    defaultBody: 'The assignment for "{{taskTitle}}" has been updated by an administrator. {{details}}',
    defaultCtaLabel: 'View Workplace',
    defaultCtaPath: '/worker/active',
  },

  // B. Submission notifications (9)
  {
    eventType: 'submission.received',
    category: 'submission',
    label: 'Submission Received',
    description: 'Confirmation when a user uploads a submission.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Submission Has Been Received',
    defaultHeading: 'Submission Received',
    defaultBody: 'We received your submission for "{{taskTitle}}". It is now queued for authorized review. You will receive an update once reviewed.',
    defaultCtaLabel: 'View My Submissions',
    defaultCtaPath: '/dashboard/submissions',
  },
  {
    eventType: 'submission.under_review',
    category: 'submission',
    label: 'Submission Under Review',
    description: 'Sent when a reviewer begins evaluating submitted work.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Submission Is Under Review',
    defaultHeading: 'Submission Under Review',
    defaultBody: 'Your submission for "{{taskTitle}}" is currently being evaluated by the TASKPAY review team.',
    defaultCtaLabel: 'Check Status',
    defaultCtaPath: '/dashboard/submissions',
  },
  {
    eventType: 'submission.approved',
    category: 'submission',
    label: 'Submission Approved',
    description: 'Sent with approved amount and wallet credit status after approval.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Submission Has Been Approved',
    defaultHeading: 'Submission Approved',
    defaultBody: 'Congratulations! Your submission for "{{taskTitle}}" has been approved. Approved amount: {{amount}}. Wallet credit status: {{creditStatus}}.',
    defaultCtaLabel: 'View My Wallet',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'submission.rejected',
    category: 'submission',
    label: 'Submission Rejected',
    description: 'Sent with rejection reason and guidance on corrections/resubmission.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Update on Your Submission (Rejected)',
    defaultHeading: 'Submission Rejected',
    defaultBody: 'Your submission for "{{taskTitle}}" could not be approved. Reason: {{reason}} Please review the feedback carefully before taking your next step.',
    defaultCtaLabel: 'Review Feedback',
    defaultCtaPath: '/dashboard/submissions',
  },
  {
    eventType: 'submission.requires_corrections',
    category: 'submission',
    label: 'Submission Requires Corrections',
    description: 'Sent when reviewer requests revisions before approval.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Corrections Requested for Your Submission',
    defaultHeading: 'Corrections Required',
    defaultBody: 'A reviewer has requested corrections on "{{taskTitle}}". Feedback: {{reason}} Please revise and resubmit your work from your portal.',
    defaultCtaLabel: 'Revise & Resubmit',
    defaultCtaPath: '/dashboard/submissions',
  },
  {
    eventType: 'submission.resubmitted',
    category: 'submission',
    label: 'Submission Resubmitted',
    description: 'Confirmation when revised work is resubmitted.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Revised Submission Has Been Received',
    defaultHeading: 'Revised Work Resubmitted',
    defaultBody: 'Thank you for resubmitting your updated work for "{{taskTitle}}". Our review team will inspect your revisions and notify you shortly.',
    defaultCtaLabel: 'Track Submission',
    defaultCtaPath: '/dashboard/submissions',
  },
  {
    eventType: 'submission.approved_after_corrections',
    category: 'submission',
    label: 'Submission Approved After Corrections',
    description: 'Sent when resubmitted work passes review.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Revised Submission Approved',
    defaultHeading: 'Approved After Corrections',
    defaultBody: 'Great job! Your revised submission for "{{taskTitle}}" has been approved. Approved amount: {{amount}}. Wallet credit status: {{creditStatus}}.',
    defaultCtaLabel: 'View My Wallet',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'submission.review_completed',
    category: 'submission',
    label: 'Submission Review Completed',
    description: 'Summary notification when review finishes.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'user',
    defaultSubject: 'TASKPAY – Submission Review Completed',
    defaultHeading: 'Review Completed',
    defaultBody: 'The review of your submission for "{{taskTitle}}" has concluded with status: {{statusLabel}}. {{reason}}',
    defaultCtaLabel: 'View Submission',
    defaultCtaPath: '/dashboard/submissions',
  },
  {
    eventType: 'submission.review_delayed',
    category: 'submission',
    label: 'Submission Review Delayed',
    description: 'Sent if a review exceeds the standard review window.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'user',
    defaultSubject: 'TASKPAY – Update: Your Submission Review Is Delayed',
    defaultHeading: 'Review Slightly Delayed',
    defaultBody: 'Your submission for "{{taskTitle}}" is taking longer than expected to review. Our team is actively processing the queue and will notify you once finalized.',
    defaultCtaLabel: 'Check Submissions',
    defaultCtaPath: '/dashboard/submissions',
  },

  // C. Payment and wallet notifications (16)
  {
    eventType: 'payment.activation_initiated',
    category: 'payment',
    label: 'Workplace Activation Initiated',
    description: 'Sent when a user initializes KSh 50 workplace activation checkout.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Workplace Activation Payment Initiated',
    defaultHeading: 'Activation Checkout Started',
    defaultBody: 'A one-time workplace activation checkout ({{amount}}) was initiated for your account under reference {{reference}}. Your workplace unlocks automatically once Paystack verifies the payment.',
    defaultCtaLabel: 'Complete Activation',
    defaultCtaPath: '/activate-workplace',
  },
  {
    eventType: 'payment.activation_successful',
    category: 'payment',
    label: 'Workplace Activation Successful',
    description: 'Sent ONLY after backend Paystack verification succeeds.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Workplace Activation Successful',
    defaultHeading: 'Your Workplace Is Active',
    defaultBody: 'Your one-time workplace activation payment of {{amount}} (Ref: {{reference}}) has been verified by our server. You now have full access to your TASKPAY workplace.',
    defaultCtaLabel: 'Open Workplace',
    defaultCtaPath: '/dashboard',
  },
  {
    eventType: 'payment.activation_failed',
    category: 'payment',
    label: 'Workplace Activation Failed',
    description: 'Sent when Paystack verification fails or payment is cancelled.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Workplace Activation Payment Failed',
    defaultHeading: 'Activation Payment Not Verified',
    defaultBody: 'Your workplace activation payment (Ref: {{reference}}) could not be verified. Reason: {{reason}} No workplace unlock was applied. You may retry when ready.',
    defaultCtaLabel: 'Retry Activation',
    defaultCtaPath: '/activate-workplace',
  },
  {
    eventType: 'payment.verification_pending',
    category: 'payment',
    label: 'Payment Verification Pending',
    description: 'Sent when payment confirmation requires server re-verification.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Payment Verification Pending',
    defaultHeading: 'Payment Verification Pending',
    defaultBody: 'We are currently confirming your payment reference {{reference}} with our payment provider. Do not submit duplicate payments while verification is pending.',
    defaultCtaLabel: 'Check Payment Status',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'payment.verified',
    category: 'payment',
    label: 'Payment Verified',
    description: 'Sent after backend confirms a valid payment.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Payment Verified',
    defaultHeading: 'Payment Verified',
    defaultBody: 'Your payment of {{amount}} (Ref: {{reference}}) has been verified and recorded on your TASKPAY ledger.',
    defaultCtaLabel: 'View Transactions',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'payment.wallet_credited',
    category: 'payment',
    label: 'Wallet Credited',
    description: 'Sent when verified funds are credited to the wallet.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Wallet Credited ({{amount}})',
    defaultHeading: 'Wallet Credited',
    defaultBody: 'Your TASKPAY wallet has been credited with {{amount}}. {{details}} Reference: {{reference}}.',
    defaultCtaLabel: 'Open Wallet',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'payment.wallet_debited',
    category: 'payment',
    label: 'Wallet Debited',
    description: 'Sent when funds are reserved or debited from the wallet.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Wallet Debited ({{amount}})',
    defaultHeading: 'Wallet Debit Recorded',
    defaultBody: 'A debit of {{amount}} has been recorded against your TASKPAY wallet. {{details}} Reference: {{reference}}.',
    defaultCtaLabel: 'Review Wallet Ledger',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'payment.earnings_received',
    category: 'payment',
    label: 'Earnings Received',
    description: 'Sent when approved task or video rewards enter the wallet.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – New Earnings Received ({{amount}})',
    defaultHeading: 'Earnings Received',
    defaultBody: 'Verified earnings of {{amount}} from "{{taskTitle}}" have been credited to your TASKPAY wallet. Reference: {{reference}}.',
    defaultCtaLabel: 'View Earnings',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'payment.withdrawal_submitted',
    category: 'payment',
    label: 'Withdrawal Request Submitted',
    description: 'Sent with 25% fee breakdown when a withdrawal is requested.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Withdrawal Request Submitted',
    defaultHeading: 'Withdrawal Request Received',
    defaultBody: 'We received your withdrawal request (Ref: {{reference}}) for {{amount}}. Transaction charge: {{charge}}. Net payable after fee: {{netAmount}}. Status: Pending approval.',
    defaultCtaLabel: 'Track Withdrawal',
    defaultCtaPath: '/dashboard/withdrawals',
  },
  {
    eventType: 'payment.withdrawal_approved',
    category: 'payment',
    label: 'Withdrawal Approved',
    description: 'Sent when Super Admin approves a withdrawal request.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Withdrawal Request Has Been Approved',
    defaultHeading: 'Withdrawal Approved',
    defaultBody: 'Your withdrawal request (Ref: {{reference}}) for {{amount}} (net payable: {{netAmount}}) has been approved and prepared for payout processing.',
    defaultCtaLabel: 'View Withdrawal',
    defaultCtaPath: '/dashboard/withdrawals',
  },
  {
    eventType: 'payment.withdrawal_rejected',
    category: 'payment',
    label: 'Withdrawal Rejected',
    description: 'Sent when a withdrawal request is rejected and funds restored.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Withdrawal Request Rejected',
    defaultHeading: 'Withdrawal Rejected',
    defaultBody: 'Your withdrawal request (Ref: {{reference}}) for {{amount}} was rejected. Reason: {{reason}} Any reserved balance has been restored to your wallet.',
    defaultCtaLabel: 'Check Wallet Balance',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'payment.withdrawal_processing',
    category: 'payment',
    label: 'Withdrawal Processing',
    description: 'Sent when payout transfer is initiated with provider.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Withdrawal Is Processing',
    defaultHeading: 'Payout Processing',
    defaultBody: 'Your withdrawal (Ref: {{reference}}, net payable: {{netAmount}}) has been submitted to the payout provider and is now processing.',
    defaultCtaLabel: 'Track Payout',
    defaultCtaPath: '/dashboard/withdrawals',
  },
  {
    eventType: 'payment.withdrawal_completed',
    category: 'payment',
    label: 'Withdrawal Completed',
    description: 'Sent ONLY after backend/webhook confirms payout succeeded.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Withdrawal Completed ({{netAmount}})',
    defaultHeading: 'Withdrawal Paid',
    defaultBody: 'Your withdrawal request (Ref: {{reference}}) has been confirmed paid by the payment provider. Requested: {{amount}} · Charge: {{charge}} · Paid: {{netAmount}}.',
    defaultCtaLabel: 'View Receipt',
    defaultCtaPath: '/dashboard/withdrawals',
  },
  {
    eventType: 'payment.withdrawal_failed',
    category: 'payment',
    label: 'Withdrawal Failed',
    description: 'Sent when provider reports transfer failure and balance is restored.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Withdrawal Failed & Funds Restored',
    defaultHeading: 'Withdrawal Failed',
    defaultBody: 'Your withdrawal transfer (Ref: {{reference}}) could not be completed. Reason: {{reason}} Reserved funds ({{amount}}) have been restored to your available wallet balance.',
    defaultCtaLabel: 'Review Withdrawals',
    defaultCtaPath: '/dashboard/withdrawals',
  },
  {
    eventType: 'payment.referral_reward_credited',
    category: 'payment',
    label: 'Referral Reward Credited',
    description: 'Sent when an eligible referral commission is credited.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Referral Reward Credited ({{amount}})',
    defaultHeading: 'Referral Reward Credited',
    defaultBody: 'Your qualified referral reward of {{amount}} has been credited to your wallet. Reference: {{reference}}.',
    defaultCtaLabel: 'View Referrals',
    defaultCtaPath: '/dashboard/referrals',
  },
  {
    eventType: 'payment.reversal_refund_processed',
    category: 'payment',
    label: 'Payment Reversal / Refund Processed',
    description: 'Sent when a refund or reversal event is confirmed.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Payment Reversal / Refund Processed',
    defaultHeading: 'Reversal / Refund Update',
    defaultBody: 'A payment reversal or refund update of {{amount}} (Ref: {{reference}}) has been processed. {{details}}',
    defaultCtaLabel: 'View Wallet Ledger',
    defaultCtaPath: '/dashboard/wallet',
  },

  // D. Account notifications (14)
  {
    eventType: 'account.registered',
    category: 'account',
    label: 'Account Registered',
    description: 'Welcome email sent upon successful account registration.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'Welcome to TASKPAY – Your Account Has Been Created',
    defaultHeading: 'Welcome to TASKPAY',
    defaultBody: 'Your TASKPAY account has been created successfully. Please verify your email address and review your account status inside your dashboard.',
    defaultCtaLabel: 'Open My Account',
    defaultCtaPath: '/dashboard',
  },
  {
    eventType: 'account.email_verification_required',
    category: 'account',
    label: 'Email Verification Required',
    description: 'Reminder that email verification is required.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Email Verification Required',
    defaultHeading: 'Verify Your Email Address',
    defaultBody: 'Please verify your registered email address using the verification email sent by our authentication system to unlock full account security and payment features.',
    defaultCtaLabel: 'Open Account Settings',
    defaultCtaPath: '/dashboard/settings',
  },
  {
    eventType: 'account.email_verified',
    category: 'account',
    label: 'Email Verified',
    description: 'Confirmation once email verification is complete.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Email Address Is Verified',
    defaultHeading: 'Email Verified',
    defaultBody: 'Your email address has been verified successfully. Thank you for securing your TASKPAY account.',
    defaultCtaLabel: 'Continue to Dashboard',
    defaultCtaPath: '/dashboard',
  },
  {
    eventType: 'account.awaiting_approval',
    category: 'account',
    label: 'Account Awaiting Approval',
    description: 'Sent when a newly registered account enters admin review.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Account Is Awaiting Approval',
    defaultHeading: 'Account Under Review',
    defaultBody: 'Your TASKPAY registration is currently awaiting administrator approval. You will be notified as soon as your account status is updated.',
    defaultCtaLabel: 'Check Account Status',
    defaultCtaPath: '/dashboard',
  },
  {
    eventType: 'account.approved',
    category: 'account',
    label: 'Account Approved',
    description: 'Sent when administrator approves/activates the account.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Account Has Been Approved',
    defaultHeading: 'Account Approved',
    defaultBody: 'Your TASKPAY account has been approved and is now active. Sign in to access your authorized workplace features.',
    defaultCtaLabel: 'Go to Dashboard',
    defaultCtaPath: '/dashboard',
  },
  {
    eventType: 'account.rejected',
    category: 'account',
    label: 'Account Rejected',
    description: 'Sent when an account application is declined.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Update on Your Account Application',
    defaultHeading: 'Account Application Rejected',
    defaultBody: 'Your TASKPAY account application was not approved. Reason: {{reason}} You may contact Support Centre if you wish to submit an appeal.',
    defaultCtaLabel: 'Submit Appeal',
    defaultCtaPath: '/appeal',
  },
  {
    eventType: 'account.suspended',
    category: 'account',
    label: 'Account Suspended',
    description: 'Sent when an account is suspended by an administrator.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Important Notice: Account Suspended',
    defaultHeading: 'Account Suspended',
    defaultBody: 'Your TASKPAY account has been suspended. {{reason}} If you believe this was in error, please submit an appeal via Support Centre.',
    defaultCtaLabel: 'Contact Support',
    defaultCtaPath: '/appeal',
  },
  {
    eventType: 'account.restored',
    category: 'account',
    label: 'Account Restored',
    description: 'Sent when a suspended account is reinstated.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Account Has Been Restored',
    defaultHeading: 'Account Restored',
    defaultBody: 'Your TASKPAY account access has been restored and is active once again. Thank you for your patience.',
    defaultCtaLabel: 'Open Dashboard',
    defaultCtaPath: '/dashboard',
  },
  {
    eventType: 'account.password_reset_requested',
    category: 'account',
    label: 'Password Reset Requested',
    description: 'Security alert when a password reset is requested (never contains links/tokens).',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Security Notice: Password Reset Requested',
    defaultHeading: 'Password Reset Requested',
    defaultBody: 'A password reset request was initiated for your TASKPAY account. Use only the official reset email from our authentication provider. If you did not request this, contact Support Centre immediately.',
    defaultCtaLabel: 'Security Settings',
    defaultCtaPath: '/dashboard/settings',
  },
  {
    eventType: 'account.password_changed',
    category: 'account',
    label: 'Password Changed',
    description: 'Security notice after password update (never includes password).',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Security Alert: Your Password Was Changed',
    defaultHeading: 'Password Changed',
    defaultBody: 'Your TASKPAY account password has been updated. If you did not authorize this change, please secure your account and contact Support Centre immediately.',
    defaultCtaLabel: 'Contact Support',
    defaultCtaPath: '/dashboard/support',
  },
  {
    eventType: 'account.new_login_detected',
    category: 'account',
    label: 'New Login Detected',
    description: 'Security notification sent after account sign-in.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Security Notice: New Login Detected',
    defaultHeading: 'New Login Detected',
    defaultBody: 'A sign-in to your TASKPAY account was recorded. Method: {{details}}. If this was not you, reset your password immediately and alert Support Centre.',
    defaultCtaLabel: 'Review Security',
    defaultCtaPath: '/dashboard/settings',
  },
  {
    eventType: 'account.security_changed',
    category: 'account',
    label: 'Security Settings Changed',
    description: 'Sent when important account security configurations change.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Security Settings Updated',
    defaultHeading: 'Security Change Confirmed',
    defaultBody: 'A security setting on your TASKPAY account was modified. Details: {{details}}. If you did not make this change, contact Support Centre immediately.',
    defaultCtaLabel: 'Review Account',
    defaultCtaPath: '/dashboard/settings',
  },
  {
    eventType: 'account.profile_updated',
    category: 'account',
    label: 'Profile Information Updated',
    description: 'Confirmation when account profile details are updated.',
    mandatory: false,
    preferenceKey: 'platformUpdates',
    audience: 'user',
    defaultSubject: 'TASKPAY – Your Profile Information Was Updated',
    defaultHeading: 'Profile Updated',
    defaultBody: 'Your TASKPAY profile details have been updated. If you did not make this change, please review your account settings.',
    defaultCtaLabel: 'View Profile',
    defaultCtaPath: '/dashboard/profile',
  },
  {
    eventType: 'account.phone_updated',
    category: 'account',
    label: 'Phone Number Updated',
    description: 'Security alert when registered phone number changes.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'user',
    defaultSubject: 'TASKPAY – Security Notice: Phone Number Updated',
    defaultHeading: 'Phone Number Updated',
    defaultBody: 'The phone number linked to your TASKPAY account was updated. If you did not authorize this update, contact Support Centre right away.',
    defaultCtaLabel: 'Check Profile',
    defaultCtaPath: '/dashboard/profile',
  },

  // E. Client notifications (8)
  {
    eventType: 'client.new_worker_proposal',
    category: 'client',
    label: 'New Worker Proposal',
    description: 'Alert sent to client when a worker submits a proposal.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'client',
    defaultSubject: 'TASKPAY – A Worker Submitted a Proposal on Your Task',
    defaultHeading: 'New Worker Proposal',
    defaultBody: '{{workerName}} submitted a proposal of {{amount}} for your task "{{taskTitle}}". Compare offers and assign the best fit in your Client Portal.',
    defaultCtaLabel: 'Review Proposals',
    defaultCtaPath: '/client/proposals',
  },
  {
    eventType: 'client.worker_assigned',
    category: 'client',
    label: 'Worker Assigned',
    description: 'Confirmation sent to client when a worker is assigned.',
    mandatory: false,
    preferenceKey: 'taskUpdates',
    audience: 'client',
    defaultSubject: 'TASKPAY – Worker Assigned to Your Task',
    defaultHeading: 'Worker Assigned',
    defaultBody: '{{workerName}} is now assigned to "{{taskTitle}}" with agreed amount {{amount}}. Use TASKPAY CONNECT for task updates.',
    defaultCtaLabel: 'View Task',
    defaultCtaPath: '/client/tasks',
  },
  {
    eventType: 'client.submission_received',
    category: 'client',
    label: 'Submission Received from Worker',
    description: 'Sent to client when worker uploads completed deliverable.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'client',
    defaultSubject: 'TASKPAY – Work Submitted for Your Review',
    defaultHeading: 'Deliverable Ready for Review',
    defaultBody: '{{workerName}} has submitted work for "{{taskTitle}}". Please inspect the deliverable and approve it or request corrections.',
    defaultCtaLabel: 'Review Deliverable',
    defaultCtaPath: '/client/work',
  },
  {
    eventType: 'client.submission_approved',
    category: 'client',
    label: 'Submission Approved',
    description: 'Confirmation to client when a submission is approved.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'client',
    defaultSubject: 'TASKPAY – Task Submission Approved',
    defaultHeading: 'Submission Approved',
    defaultBody: 'The submission for "{{taskTitle}}" has been approved. Agreed amount: {{amount}}. Status: {{statusLabel}}.',
    defaultCtaLabel: 'Open Client Portal',
    defaultCtaPath: '/client/tasks',
  },
  {
    eventType: 'client.submission_rejected',
    category: 'client',
    label: 'Submission Rejected / Returned',
    description: 'Confirmation to client when work is returned or rejected.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'client',
    defaultSubject: 'TASKPAY – Submission Returned for Revision',
    defaultHeading: 'Submission Returned',
    defaultBody: 'The submission for "{{taskTitle}}" was marked {{statusLabel}}. Notes: {{reason}}',
    defaultCtaLabel: 'View Task',
    defaultCtaPath: '/client/work',
  },
  {
    eventType: 'client.payment_verified',
    category: 'client',
    label: 'Client Payment Verified',
    description: 'Sent to client after backend verifies a payment.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'client',
    defaultSubject: 'TASKPAY – Your Payment Has Been Verified',
    defaultHeading: 'Client Payment Verified',
    defaultBody: 'Your payment of {{amount}} (Ref: {{reference}}) has been verified by the TASKPAY server.',
    defaultCtaLabel: 'View Wallet',
    defaultCtaPath: '/dashboard/wallet',
  },
  {
    eventType: 'client.task_completed',
    category: 'client',
    label: 'Client Task Completed',
    description: 'Confirmation to client when a task reaches completion.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'client',
    defaultSubject: 'TASKPAY – Your Task Is Complete',
    defaultHeading: 'Task Completed',
    defaultBody: 'Your task "{{taskTitle}}" has been marked as completed. You can access your completed deliverables inside the Client Portal.',
    defaultCtaLabel: 'View Completed Task',
    defaultCtaPath: '/client/tasks',
  },
  {
    eventType: 'client.requires_attention',
    category: 'client',
    label: 'Task Requires Client Attention',
    description: 'Alert when client input or approval is needed.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'client',
    defaultSubject: 'TASKPAY – Action Needed on Your Task',
    defaultHeading: 'Action Required',
    defaultBody: 'Your task "{{taskTitle}}" requires your attention. {{details}}',
    defaultCtaLabel: 'Open Client Portal',
    defaultCtaPath: '/client',
  },

  // F. Admin and staff notifications (12)
  {
    eventType: 'admin.new_user_registered',
    category: 'admin',
    label: 'Admin: New User Registration',
    description: 'Sent to authorized staff emails on new student/user signup.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – New User Registered',
    defaultHeading: 'New User Registration',
    defaultBody: 'A new user account ({{recipientName}}) has registered on TASKPAY with role {{details}}.',
    defaultCtaLabel: 'Review Users',
    defaultCtaPath: '/admin/students',
  },
  {
    eventType: 'admin.new_client_registered',
    category: 'admin',
    label: 'Admin: New Client Registration',
    description: 'Sent to authorized staff emails when a client registers.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – New Client Registered',
    defaultHeading: 'New Client Account',
    defaultBody: 'A new client account ({{recipientName}}) has registered and may require review or onboarding assistance.',
    defaultCtaLabel: 'Manage Users',
    defaultCtaPath: '/admin/students',
  },
  {
    eventType: 'admin.new_worker_registered',
    category: 'admin',
    label: 'Admin: New Worker Registration',
    description: 'Sent to authorized staff emails when a worker registers.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – New Worker Registered',
    defaultHeading: 'New Worker Account',
    defaultBody: 'A new worker/service provider account ({{recipientName}}) has registered on TASKPAY.',
    defaultCtaLabel: 'Review Accounts',
    defaultCtaPath: '/admin/students',
  },
  {
    eventType: 'admin.new_task_posted',
    category: 'admin',
    label: 'Admin: New Task Posted',
    description: 'Sent to authorized staff emails when a marketplace task is posted.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – New Task Posted',
    defaultHeading: 'New Marketplace Task',
    defaultBody: 'A new task "{{taskTitle}}" ({{amount}}) has been posted on the TASKPAY marketplace.',
    defaultCtaLabel: 'Open Marketplace Control',
    defaultCtaPath: '/admin/marketplace',
  },
  {
    eventType: 'admin.new_proposal_submitted',
    category: 'admin',
    label: 'Admin: New Proposal Submitted',
    description: 'Sent to authorized staff emails on worker proposal submission.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – New Proposal Submitted',
    defaultHeading: 'New Proposal Submitted',
    defaultBody: '{{workerName}} submitted a proposal ({{amount}}) for task "{{taskTitle}}".',
    defaultCtaLabel: 'Inspect Marketplace',
    defaultCtaPath: '/admin/marketplace',
  },
  {
    eventType: 'admin.submission_awaiting_review',
    category: 'admin',
    label: 'Admin: Submission Awaiting Review',
    description: 'Alert when new work awaits administrative or reviewer inspection.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – Submission Awaiting Review',
    defaultHeading: 'Submission Awaiting Review',
    defaultBody: 'A new submission for "{{taskTitle}}" has been uploaded and is awaiting review in the portal.',
    defaultCtaLabel: 'Review Submissions',
    defaultCtaPath: '/admin/submissions',
  },
  {
    eventType: 'admin.submission_awaiting_approval',
    category: 'admin',
    label: 'Admin: Submission Awaiting Approval',
    description: 'Alert when revised work awaits final approval.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – Submission Awaiting Final Approval',
    defaultHeading: 'Awaiting Final Approval',
    defaultBody: 'Work submitted for "{{taskTitle}}" is ready for final approval and reward processing.',
    defaultCtaLabel: 'Approve Work',
    defaultCtaPath: '/admin/marketplace',
  },
  {
    eventType: 'admin.withdrawal_awaiting_approval',
    category: 'admin',
    label: 'Admin: Withdrawal Awaiting Approval',
    description: 'Sent to finance/super admin emails when a withdrawal request arrives.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – Withdrawal Request Awaiting Approval',
    defaultHeading: 'Withdrawal Awaiting Approval',
    defaultBody: 'A new withdrawal request (Ref: {{reference}}) for {{amount}} (payable after fee: {{netAmount}}) requires Super Admin review.',
    defaultCtaLabel: 'Review Withdrawals',
    defaultCtaPath: '/admin/paystack',
  },
  {
    eventType: 'admin.payment_verification_issue',
    category: 'admin',
    label: 'Admin: Payment Verification Issue',
    description: 'Critical alert when Paystack verification, refund, or dispute fails.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin Alert – Payment Verification Issue',
    defaultHeading: 'Payment Verification Issue',
    defaultBody: 'A payment verification or provider event requires administrator review. Reference: {{reference}}. Details: {{details}}',
    defaultCtaLabel: 'Open Paystack Centre',
    defaultCtaPath: '/admin/paystack',
  },
  {
    eventType: 'admin.failed_email_delivery',
    category: 'admin',
    label: 'Admin: Failed Email Delivery',
    description: 'Alert when automated email deliveries exhaust retries or bounce.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin Alert – Email Delivery Failure',
    defaultHeading: 'Email Delivery Failure',
    defaultBody: 'An automated email notification failed to deliver after retries. Reference: {{reference}}. Details: {{details}}',
    defaultCtaLabel: 'Open Email Control Centre',
    defaultCtaPath: '/admin/email-notifications',
  },
  {
    eventType: 'admin.system_alert',
    category: 'admin',
    label: 'Admin: System Alert',
    description: 'General operational alert sent to authorized staff.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Admin – System Alert',
    defaultHeading: 'System Alert',
    defaultBody: 'An operational alert has been recorded on TASKPAY: {{details}}',
    defaultCtaLabel: 'Open Admin Console',
    defaultCtaPath: '/admin',
  },
  {
    eventType: 'admin.suspicious_activity',
    category: 'admin',
    label: 'Admin: Suspicious Account Activity',
    description: 'Security alert sent when suspicious account behavior is detected.',
    mandatory: true,
    preferenceKey: 'mandatory',
    audience: 'admin',
    defaultSubject: 'TASKPAY Security Alert – Suspicious Activity Detected',
    defaultHeading: 'Suspicious Activity Alert',
    defaultBody: 'Potential suspicious activity was flagged on TASKPAY. Reference: {{reference}}. Details: {{details}}',
    defaultCtaLabel: 'Inspect Audit Logs',
    defaultCtaPath: '/admin/audit-logs',
  },
];

export const EMAIL_EVENT_MAP: Record<EmailEventType, EmailEventDefinition> =
  EMAIL_EVENT_CATALOG.reduce((acc, item) => {
    acc[item.eventType] = item;
    return acc;
  }, {} as Record<EmailEventType, EmailEventDefinition>);

export function getEventDefinition(eventType: string): EmailEventDefinition | null {
  return (EMAIL_EVENT_MAP as Record<string, EmailEventDefinition>)[eventType] || null;
}

export function isMandatoryEventType(eventType: string): boolean {
  const def = getEventDefinition(eventType);
  return def ? def.mandatory : true;
}

export interface EmailTemplateOverride {
  subject?: string;
  heading?: string;
  body?: string;
  ctaLabel?: string;
  ctaPath?: string;
  active?: boolean;
}

export interface EmailRenderInput {
  eventType: EmailEventType;
  recipientName: string;
  appBaseUrl: string;
  supportEmail?: string;
  senderName?: string;
  statusLabel?: string;
  timestampIso?: string;
  metadata?: Array<{ label: string; value: string }>;
  variables?: Record<string, string | number | undefined | null>;
  override?: EmailTemplateOverride | null;
}

export interface RenderedEmail {
  subject: string;
  heading: string;
  html: string;
  text: string;
  ctaUrl: string;
}

function interpolateText(template: string, vars: Record<string, string>, htmlMode: boolean): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const raw = vars[key] ?? '';
    return htmlMode ? escapeHtml(raw) : raw;
  });
}

/**
 * Renders a branded, mobile-responsive TASKPAY HTML email (navy #050A12, white card, blue #38BDF8 & emerald #00D98B)
 * with strict HTML-escaping on EVERY interpolated variable and plain-text fallback.
 */
export function renderEmailTemplate(input: EmailRenderInput): RenderedEmail {
  const def = EMAIL_EVENT_MAP[input.eventType];
  const baseUrl = sanitizeEmailUrl(input.appBaseUrl, 'https://taskpaycom.vercel.app').replace(/\/+$/, '');
  const supportEmail = (input.supportEmail || 'sswastasksorg@gmail.com').trim();
  const senderName = sanitizeHeaderText(input.senderName || 'TASKPAY Notifications', 80);
  const ts = input.timestampIso ? new Date(input.timestampIso) : new Date();
  const formattedTime = Number.isNaN(ts.getTime())
    ? new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
    : ts.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  const safeVars: Record<string, string> = {
    recipientName: input.recipientName || 'Valued Member',
    taskTitle: '',
    workerName: '',
    clientName: '',
    amount: '',
    charge: '',
    netAmount: '',
    creditStatus: '',
    deadline: '',
    reference: '',
    reason: '',
    details: '',
    statusLabel: input.statusLabel || '',
    timestamp: formattedTime,
  };
  if (input.variables) {
    for (const [k, v] of Object.entries(input.variables)) {
      if (v !== undefined && v !== null) {
        safeVars[k] = String(v);
      }
    }
  }

  const subjectTpl = input.override?.subject?.trim() || def.defaultSubject;
  const headingTpl = input.override?.heading?.trim() || def.defaultHeading;
  const bodyTpl = input.override?.body?.trim() || def.defaultBody;
  const ctaLabelTpl = input.override?.ctaLabel?.trim() || def.defaultCtaLabel;
  const ctaPathRaw = (input.override?.ctaPath?.trim() || def.defaultCtaPath).trim();
  const ctaUrl = /^https?:\/\//i.test(ctaPathRaw)
    ? sanitizeEmailUrl(ctaPathRaw, baseUrl)
    : sanitizeEmailUrl(`${baseUrl}${ctaPathRaw.startsWith('/') ? '' : '/'}${ctaPathRaw}`, baseUrl);

  const subject = sanitizeHeaderText(interpolateText(subjectTpl, safeVars, false), 180);
  const headingText = interpolateText(headingTpl, safeVars, false);
  const headingHtml = escapeHtml(headingText);
  const bodyText = interpolateText(bodyTpl, safeVars, false);
  const bodyHtml = interpolateText(bodyTpl, safeVars, true).replace(/\n/g, '<br/>');
  const ctaLabelText = interpolateText(ctaLabelTpl, safeVars, false);
  const ctaLabelHtml = escapeHtml(ctaLabelText);
  const safeRecipientHtml = escapeHtml(input.recipientName || 'Valued Member');
  const safeStatusHtml = escapeHtml(input.statusLabel || def.label);
  const safeSupportHtml = escapeHtml(supportEmail);
  const safeSenderHtml = escapeHtml(senderName);
  const safeCtaUrlHtml = escapeHtml(ctaUrl);

  const accentColor =
    def.category === 'payment' || input.eventType.includes('approved') || input.eventType.includes('completed')
      ? '#00D98B'
      : input.eventType.includes('rejected') || input.eventType.includes('failed') || input.eventType.includes('suspended') || input.eventType.includes('suspicious')
      ? '#F43F5E'
      : '#38BDF8';

  const metadataRows = (input.metadata || [])
    .filter((row) => row.label && row.value)
    .slice(0, 12);

  const metadataHtml =
    metadataRows.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0 0;border:1px solid #E2E8F0;border-radius:12px;border-collapse:separate;overflow:hidden;background:#F8FAFC;">
          ${metadataRows
            .map(
              (row, i) => `<tr>
                <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#475569;border-top:${i === 0 ? '0' : '1px solid #E2E8F0'};width:42%;">${escapeHtml(row.label)}</td>
                <td style="padding:10px 14px;font-size:12px;color:#0F172A;font-weight:500;border-top:${i === 0 ? '0' : '1px solid #E2E8F0'};text-align:right;font-family:Inter,Arial,sans-serif;">${escapeHtml(row.value)}</td>
              </tr>`
            )
            .join('')}
        </table>`
      : '';

  const metadataText =
    metadataRows.length > 0
      ? '\n\n' + metadataRows.map((r) => `${r.label}: ${r.value}`).join('\n')
      : '';

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#050A12;font-family:Inter,Arial,Helvetica,sans-serif;color:#0F172A;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#050A12;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
            <!-- Header Bar -->
            <tr>
              <td style="background-color:#0D1726;border:1px solid rgba(255,255,255,0.08);border-bottom:0;border-radius:16px 16px 0 0;padding:22px 28px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:8px;background:linear-gradient(135deg,#00D98B,#38BDF8);color:#050A12;font-weight:800;font-size:13px;letter-spacing:-0.03em;vertical-align:middle;">TP</span>
                      <span style="margin-left:10px;font-size:16px;font-weight:800;color:#F8FAFC;letter-spacing:0.04em;vertical-align:middle;">TASKPAY<span style="color:#00D98B;">.COM</span></span>
                    </td>
                    <td style="text-align:right;vertical-align:middle;">
                      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:rgba(255,255,255,0.06);border:1px solid ${accentColor};color:${accentColor};font-size:11px;font-weight:700;letter-spacing:0.03em;">${safeStatusHtml}</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main White Card -->
            <tr>
              <td style="background-color:#FFFFFF;padding:32px 28px;border-left:1px solid rgba(255,255,255,0.08);border-right:1px solid rgba(255,255,255,0.08);">
                <p style="margin:0 0 8px 0;font-size:13px;font-weight:600;color:#38BDF8;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(EMAIL_CATEGORY_LABELS[def.category])}</p>
                <h1 style="margin:0 0 18px 0;font-size:22px;line-height:1.3;font-weight:800;color:#050A12;">${headingHtml}</h1>
                <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#1E293B;">Hello ${safeRecipientHtml},</p>
                <p style="margin:0;font-size:15px;line-height:1.65;color:#334155;">${bodyHtml}</p>

                ${metadataHtml}

                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px 0;">
                  <tr>
                    <td style="border-radius:10px;background-color:#00D98B;">
                      <a href="${safeCtaUrlHtml}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:700;color:#050A12;text-decoration:none;border-radius:10px;">${ctaLabelHtml}</a>
                    </td>
                  </tr>
                </table>

                <p style="margin:18px 0 0 0;font-size:12px;line-height:1.5;color:#64748B;">
                  Recorded on ${escapeHtml(formattedTime)}.<br/>
                  If the button does not open, copy this link: <a href="${safeCtaUrlHtml}" style="color:#0284C7;text-decoration:underline;word-break:break-all;">${safeCtaUrlHtml}</a>
                </p>

                <hr style="margin:26px 0 18px 0;border:0;border-top:1px solid #E2E8F0;" />
                <p style="margin:0;font-size:13px;line-height:1.55;color:#475569;">
                  Need help? Contact our team at <a href="mailto:${safeSupportHtml}" style="color:#0284C7;text-decoration:none;font-weight:600;">${safeSupportHtml}</a>.<br/>
                  Warm regards,<br/>
                  <strong style="color:#050A12;">${safeSenderHtml}</strong>
                </p>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color:#080F1B;border:1px solid rgba(255,255,255,0.08);border-top:0;border-radius:0 0 16px 16px;padding:18px 28px;text-align:center;">
                <p style="margin:0;font-size:11px;line-height:1.6;color:#94A3B8;">
                  This is an automated message from TASKPAY.COM. We will never ask for your password or secret keys by email.<br/>
                  © ${new Date().getUTCFullYear()} TASKPAY.COM · Digital Tasks, Service Marketplace & Verified Payments
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `TASKPAY.COM — ${headingText}`,
    '',
    `Hello ${input.recipientName || 'Valued Member'},`,
    '',
    bodyText,
    metadataText,
    '',
    `${ctaLabelText}: ${ctaUrl}`,
    '',
    `Status: ${input.statusLabel || def.label}`,
    `Timestamp: ${formattedTime}`,
    '',
    `Support: ${supportEmail}`,
    `— ${senderName}`,
    '',
    'Security note: TASKPAY will never ask for your password or secret keys by email.',
  ].join('\n');

  return { subject, heading: headingText, html, text, ctaUrl };
}
