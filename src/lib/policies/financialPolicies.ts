import { DEFAULT_EFFECTIVE_DATE, DEFAULT_LAST_UPDATED, SeedPolicyDef } from '../policyTypes';

export const FINANCIAL_POLICIES: SeedPolicyDef[] = [
  {
    policyId: 'TP-FIN-041',
    order: 41,
    category: 'financial',
    slug: 'payment-policy',
    title: 'Payment Policy',
    summary: 'Master financial policy distinguishing pending rewards, approved rewards, available balances, requested withdrawals, and completed payments.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    requiresReacceptance: true,
    relatedSlugs: ['wallet-management-policy', 'withdrawal-policy', 'pending-rewards-policy', 'reward-approval-and-release-policy', 'payment-disputes-policy'],
    content: `1. Purpose and Financial Clarity
This Payment Policy governs how earnings, balances, credits, fees, and withdrawals operate on TASKPAY.COM. All monetary terms use the platform's configured currency (default KES, adjustable by Super Admin in Platform Settings).

2. Five Distinct Financial Stages (Critical Distinction)
Students must distinguish clearly among these five separate stages:
- Pending Rewards: Submitted assignments, video completions, or referrals awaiting review. These are NOT earned income and are NOT withdrawable.
- Approved Rewards: Items evaluated and approved by authorised reviewers, queued or processed for ledger crediting.
- Available Wallet Balance: Verified, released funds recorded on your wallet that may be requested for withdrawal (minus any open pending withdrawal requests).
- Requested Withdrawals: Payout requests you submitted that sit in Pending, Under Review, Approved, or Processing status awaiting finance execution and confirmation.
- Completed (Paid) Payments: Withdrawals that have ACTUALLY been disbursed and confirmed by Finance with a verified external payment reference.

3. Strict Rule on "Paid" Status
TASKPAY.COM never describes a withdrawal request as Paid merely because it was submitted, reviewed, or approved internally. A withdrawal is marked Paid ONLY after payout transfer is completed and a verified payment reference is recorded.

4. Supported Payout Channels
When enabled in platform configuration, supported withdrawal methods include M-Pesa, Airtel Money, and Bank Transfer. Processing periods, fees, minimum limits, and maximum limits are configurable in Platform Settings and displayed transparently inside the Student Workplace.

5. No Guaranteed Instant Payouts
TASKPAY.COM does not guarantee instant, automated, or fixed-hour disbursements. Finance verification protects both students and the platform against fraud and misdirected funds.`,
  },
  {
    policyId: 'TP-FIN-042',
    order: 42,
    category: 'financial',
    slug: 'wallet-management-policy',
    title: 'Wallet Management Policy',
    summary: 'Explains wallet creation, balance fields, immutable transaction ledgers, and strict access controls preventing client tampering.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['payment-policy', 'account-balance-adjustments-policy', 'earnings-calculation-policy'],
    content: `1. Wallet Structure
Every registered student account is provisioned with one personal platform wallet containing: Available Balance, Pending Balance, Total Earned, and Total Withdrawn, denominated in the configured platform currency.

2. Immutable Transaction Ledger
Every movement of value—assignment rewards, video rewards, referral rewards, withdrawals, withdrawal reversals, and administrative adjustments—is recorded as an append-only ledger entry containing a unique transaction ID, amount, type, status, description, reference, and timestamp. Ledger entries cannot be silently edited or deleted.

3. Security and Authority
Students can view their own wallet and transaction history at any time but cannot directly modify wallet balances or insert ledger credits. Only authorised finance, reward approval, or administrative staff operating under strict role-based security rules may update balances.

4. Pending Withdrawals vs. Available Balance
When you submit a withdrawal request, the requested amount remains guarded against duplicate requests until finance completes, rejects, or cancels it. Submitting multiple simultaneous withdrawal requests to exceed your true available balance is blocked and prohibited.

5. Personal Wallet Only
Platform wallets are non-transferable between students, cannot hold third-party customer deposits, and are not bank accounts or interest-bearing savings accounts.

6. Discrepancy Reporting
If you observe an unexpected balance figure or missing transaction reference, report it promptly via Support Tickets with the relevant submission or withdrawal ID.`,
  },
  {
    policyId: 'TP-FIN-043',
    order: 43,
    category: 'financial',
    slug: 'earnings-calculation-policy',
    title: 'Earnings Calculation Policy',
    summary: 'Explains how gross task rewards, video rewards, referral commissions, withdrawal fees, and net payouts are calculated.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['task-reward-and-compensation-policy', 'video-reward-approval-policy', 'referral-reward-policy', 'withdrawal-fees-policy'],
    content: `1. Sources of Legitimate Earnings
Total Earned reflects strictly approved credits from: (a) approved digital assignments, (b) verified approved video campaigns, and (c) qualified approved referral commissions (where enabled).

2. Gross vs. Net Calculation
- Gross Task / Video Reward: The amount published on the open task brief or video campaign prior to approval.
- Applicable Withdrawal Fee: Where a configurable fee applies to a payout method or request, the fee is subtracted transparently before calculating the net payout amount.
- Net Payout Amount = Requested Withdrawal Amount − Configured Applicable Fee.

3. Currency Display
All calculations use decimal-safe rounding to two decimal places in the platform's configured currency (default KES). Students should always review displayed net amount before confirming any withdrawal request.

4. Non-Qualifying Items
Rejected assignments, incomplete video sessions, unverified referral signups, cancelled withdrawals, and expired reservations contribute zero to Total Earned and Available Balance.

5. Reconciliation
If any mathematical discrepancy is identified between approved source records and displayed totals, Finance recalculates against the immutable transaction ledger and documents any corrective adjustment clearly.`,
  },
  {
    policyId: 'TP-FIN-044',
    order: 44,
    category: 'financial',
    slug: 'pending-rewards-policy',
    title: 'Pending Rewards Policy',
    summary: 'Defines pending rewards, why balances stay pending during verification, and why pending value cannot be withdrawn.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['reward-approval-and-release-policy', 'payment-policy', 'wallet-management-policy'],
    content: `1. Definition of Pending Rewards
Pending Rewards represent estimated or submitted earning items that have NOT yet completed review, verification, and final approval—for example, Submitted or Under Review assignments, Pending Review video completions, or Pending referrals.

2. Non-Withdrawable Nature
Pending Rewards are NOT part of your Available Wallet Balance. You cannot request a withdrawal, promise payment to third parties, or treat pending amounts as guaranteed funds until approval is finalised.

3. Reasons Items Remain Pending
- Assignment deliverables are awaiting quality, originality, and academic integrity evaluation.
- Video completions are undergoing playback telemetry, duration, and duplicate-view verification.
- Referrals are awaiting confirmation of required qualifying activities.
- Account or payout security reviews remain open.

4. Outcomes From Pending
A pending item resolves into one of three outcomes: (a) Approved and released to Available Balance, (b) Returned for Correction (assignments only), or (c) Rejected with zero credit.

5. Transparency
Students can monitor every pending item directly in My Submissions, Video History, or Referrals without guessing its review status.`,
  },
  {
    policyId: 'TP-FIN-045',
    order: 45,
    category: 'financial',
    slug: 'reward-approval-and-release-policy',
    title: 'Reward Approval and Release Policy',
    summary: 'Controls governing when approved rewards are posted to available balances using duplicate-safe financial references.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['pending-rewards-policy', 'wallet-management-policy', 'payment-policy'],
    content: `1. Separation of Review and Release
To safeguard financial integrity, rewards are released into Available Wallet Balance only when authorised reviewers explicitly execute approval in the control centre. No client-side button or browser script can self-release funds.

2. Conditions for Release
- Underlying task, video completion, or referral passed every applicable policy check.
- Item has not previously been credited (verified via duplicate-safe reference check).
- Student account is not suspended or frozen under a fraud investigation.

3. Posting Mechanism
When released, the platform creates a permanent wallet transaction record (with status Completed, transaction type, reference ID, actor ID, and timestamp) and updates the wallet's Available Balance and Total Earned concurrently.

4. Distinguishing Released Balance From Paid Cash
Once released, funds reside in your Available Wallet Balance on TASKPAY.COM. They do NOT become external cash in your M-Pesa, Airtel Money, or bank account until you submit a withdrawal request AND finance confirms completed payout.

5. Release Holds
Where credible security or fraud concerns emerge prior to release, administrators may hold release temporarily until verification concludes.`,
  },
  {
    policyId: 'TP-FIN-046',
    order: 46,
    category: 'financial',
    slug: 'withdrawal-policy',
    title: 'Withdrawal Policy',
    summary: 'Comprehensive rules for requesting payouts from available wallet balances, cancelling pending requests, and tracking statuses.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    requiresReacceptance: true,
    relatedSlugs: ['withdrawal-verification-policy', 'withdrawal-processing-policy', 'withdrawal-fees-policy', 'minimum-and-maximum-withdrawal-limits', 'failed-payment-policy'],
    content: `1. Purpose
This Withdrawal Policy sets out the conditions, stages, and responsibilities governing withdrawals from a student's Available Wallet Balance on TASKPAY.COM.

2. Eligibility to Withdraw
- Student account must be Active and email-verified.
- Requested amount must not exceed Available Wallet Balance (less any open pending withdrawal requests).
- Amount must fall within configured Minimum, Maximum, and Daily withdrawal limits.
- Destination payout details must be accurate and in a supported method (M-Pesa, Airtel Money, or Bank Transfer).

3. Official Withdrawal Lifecycle
Every withdrawal request moves strictly through documented stages:
- Pending: Newly submitted by the student; awaiting finance review.
- Under Review: Finance Officer is verifying wallet ledger, identity, and destination details.
- Approved: Internally approved for disbursement — NOT yet paid.
- Processing: Transfer submitted to payout rail — awaiting confirmation.
- Paid: External payment CONFIRMED complete with a recorded payment reference.
- Rejected: Declined with a documented reason (funds remain/return safely).
- Cancelled: Cancelled by the student while still in Pending status.

4. Student Cancellation Right
Students may cancel a withdrawal request ONLY while its status remains Pending. Once Finance moves a request to Under Review, Approved, Processing, or Paid, self-cancellation is disabled.

5. Accuracy Responsibility
Students are responsible for reviewing method, account number, and net amount prior to submission. See Incorrect Payment Details Policy for consequences of typographical errors.`,
  },
  {
    policyId: 'TP-FIN-047',
    order: 47,
    category: 'financial',
    slug: 'withdrawal-verification-policy',
    title: 'Withdrawal Verification Policy',
    summary: 'Explains pre-payout finance verification checks protecting student balances from fraud, typos, and account takeovers.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['withdrawal-policy', 'account-verification-policy', 'financial-fraud-prevention-policy'],
    content: `1. Purpose
Before any withdrawal is released to external payment networks, authorised Finance Officers complete verification checks to protect legitimate student earnings and ensure ledger accuracy.

2. Standard Verification Checks
- Sufficient verified Available Balance backed by approved immutable ledger entries.
- Absence of duplicate concurrent withdrawal requests exceeding true balance.
- Valid, formatted payout details matching the chosen method (M-Pesa, Airtel Money, or Bank Transfer).
- Compliance with minimum, maximum, and daily withdrawal limits.
- No unresolved fraud flags, academic integrity holds, or disputed reversals affecting the funds.

3. Enhanced Manual Verification
Additional confirmation may be requested if:
- The recipient phone number or bank name differs unexpectedly from the registered student profile.
- A large withdrawal follows a rapid spike in task/video/referral credits.
- Recent password or email changes occurred immediately before the payout request.

4. Verification Outcome
Cleared requests move to Approved and then Processing for payout execution. Requests failing checks are held for clarification or Rejected with a stated reason and preserved audit trail.`,
  },
  {
    policyId: 'TP-FIN-048',
    order: 48,
    category: 'financial',
    slug: 'withdrawal-processing-policy',
    title: 'Withdrawal Processing Policy',
    summary: 'Clarifies configurable processing timelines, business-day considerations, and strict confirmation before marking payouts Paid.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['withdrawal-policy', 'withdrawal-verification-policy', 'failed-payment-policy'],
    content: `1. Configurable Processing Estimates
Estimated withdrawal processing timeframes are configurable inside Platform Settings (displayed clearly on Contact and Withdrawal pages). Any stated timeframe is an operational target after finance verification—not a guaranteed instant settlement SLA.

2. Factors Affecting Processing Time
- Queue volume and manual finance review capacity.
- Weekends, public holidays in Kenya, or bank clearing schedules.
- Mobile money operator outages, maintenance, or delayed confirmation callbacks.
- Additional security verification on unusual requests.

3. Approval vs. Payment Confirmation
Internal status Approved means Finance cleared the request for transfer. It does NOT mean funds have arrived. Finance moves a withdrawal to Paid ONLY after disbursement succeeds and a genuine payment confirmation reference is recorded.

4. Tracking Your Payout
Students can monitor live status changes inside Withdrawals in the Student Workplace and receive dashboard notifications when status transitions to Approved, Processing, Paid, or Rejected.

5. Delayed Payout Inquiries
If a withdrawal remains in Processing significantly beyond the currently displayed estimated processing label, open a Support Ticket citing your withdrawal ID.`,
  },
  {
    policyId: 'TP-FIN-049',
    order: 49,
    category: 'financial',
    slug: 'withdrawal-fees-policy',
    title: 'Withdrawal Fees Policy',
    summary: 'Explains configurable platform withdrawal fees, third-party payment network charges, and transparent net-payout display.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['withdrawal-policy', 'earnings-calculation-policy', 'minimum-and-maximum-withdrawal-limits'],
    content: `1. Configurable Fee Structure
Withdrawal fees on TASKPAY.COM are strictly configurable by Super Admin in Platform Settings. TASKPAY.COM does not invent hidden undisclosed deductions beyond what is displayed when you submit a withdrawal request.

2. Transparent Net Display
Before confirming a withdrawal request, the interface displays:
- Requested Gross Amount
- Applicable Configured Fee (if any)
- Net Payout Amount to be disbursed

3. Third-Party Operator Charges
Mobile money providers (such as M-Pesa or Airtel Money) or receiving banks may apply their own statutory levies, withdrawal tariffs, or account-maintenance fees independently of TASKPAY.COM. Those external recipient-side charges are outside TASKPAY.COM's control.

4. Fee Changes
Super Admin may revise configured platform withdrawal fees to reflect payment gateway or operational costs. Revised fees apply prospectively to new withdrawal requests submitted after the change takes effect.

5. Reversed or Rejected Requests
Where a withdrawal request is rejected before disbursement due to internal checks, the request is not charged as a completed payout.`,
  },
  {
    policyId: 'TP-FIN-050',
    order: 50,
    category: 'financial',
    slug: 'minimum-and-maximum-withdrawal-limits',
    title: 'Minimum and Maximum Withdrawal Limits',
    summary: 'Documents configurable per-transaction minimum, maximum, and daily withdrawal limits used for cost control and security.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['withdrawal-policy', 'withdrawal-fees-policy', 'financial-fraud-prevention-policy'],
    content: `1. Purpose of Limits
Minimum, maximum, and daily withdrawal limits manage payment processing costs efficiently, reduce error exposure, and protect student accounts from rapid draining in case of compromised credentials.

2. Configurable Values
All thresholds—Minimum Withdrawal Amount, Maximum Withdrawal Amount, and Daily Withdrawal Limit—are maintained dynamically in Platform Settings and displayed clearly on the Student Withdrawals screen. Because these figures are configurable, this policy does not hardcode permanent guaranteed limits.

3. Minimum Withdrawal Rule
Requests below the currently configured minimum cannot be submitted. Students whose Available Balance is below the minimum retain their full verified balance safely until additional approved rewards bring them above the threshold.

4. Maximum & Daily Limit Rules
Single requests exceeding the maximum, or combined requests within a rolling 24-hour window exceeding the configured daily limit, will be blocked or split across subsequent eligible days.

5. Circumvention Prohibited
Attempting to bypass daily limits through multiple student accounts or repeated split requests intended to evade review controls violates this policy and may trigger verification holds.`,
  },
  {
    policyId: 'TP-FIN-051',
    order: 51,
    category: 'financial',
    slug: 'failed-payment-policy',
    title: 'Failed Payment Policy',
    summary: 'Procedure followed when an external M-Pesa, Airtel Money, or bank transfer fails during disbursement.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['reversed-transactions-policy', 'withdrawal-processing-policy', 'incorrect-payment-details-policy'],
    content: `1. What Constitutes a Failed Payment
A failed payment occurs when Finance initiates disbursement of an approved withdrawal, but the external payment provider (mobile network or bank) declines, rejects, times out, or fails to complete the transfer.

2. Status Handling
Failed payouts are never marked Paid. The withdrawal record is updated appropriately (such as Rejected or documented failure notes) and the status is communicated clearly to the student.

3. Common Causes
- Unregistered or inactive mobile money wallet number.
- Recipient mobile money account exceeding operator balance limits.
- Bank account number mismatch or closed account.
- Temporary payment operator downtime.

4. Wallet Balance Protection
Where funds were deducted from the platform wallet before confirmation of an external failure, Finance records a matching immutable Withdrawal Reversal entry restoring the verified amount to the student's Available Balance (less any non-refundable third-party charge actually incurred solely from erroneous user details, if applicable and documented).

5. Re-Submitting Safely
Once verified and notified, students may correct their payout destination details and submit a fresh withdrawal request.`,
  },
  {
    policyId: 'TP-FIN-052',
    order: 52,
    category: 'financial',
    slug: 'reversed-transactions-policy',
    title: 'Reversed Transactions Policy',
    summary: 'Rules for reversing erroneous credits, duplicate payouts, failed transfers, or fraud-tainted rewards on the immutable ledger.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['wallet-management-policy', 'account-balance-adjustments-policy', 'failed-payment-policy'],
    content: `1. Principle of Ledger Immutability
TASKPAY.COM never silently deletes or overwrites historical wallet transactions. Any correction or reversal is executed via a new, transparent counter-entry linked to the original transaction reference.

2. Legitimate Grounds for Reversal
- Failed External Payout: Restoring funds to a student's Available Balance after a confirmed failed disbursement.
- Duplicate Credit Error: Recovering an accidental double-posting caused by technical or human error.
- Fraud or Policy Breach: Reversing rewards later confirmed to originate from plagiarism, impersonation, automated video manipulation, or duplicate referral accounts.
- Payment Provider Recall: Adjustments triggered by verified bank or mobile money recalls.

3. Notification and Transparency
Reversal entries display a clear description, reference, and timestamp in the student's Wallet History. Where practical, affected students receive an explanatory notification.

4. Disputing a Reversal
If you believe a reversal was recorded in error, open a Support Ticket or appeal at /appeal citing the transaction ID. Finance will verify original source records and restore funds if an error is confirmed.`,
  },
  {
    policyId: 'TP-FIN-053',
    order: 53,
    category: 'financial',
    slug: 'payment-disputes-policy',
    title: 'Payment Disputes Policy',
    summary: 'Formal process and evidence standards for resolving missing credits, incorrect fees, delayed payouts, or disputed references.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['dispute-resolution-policy', 'withdrawal-policy', 'complaint-handling-policy'],
    content: `1. Scope of Payment Disputes
This policy covers disagreements concerning uncredited approved assignments or videos, missing referral commissions, withdrawal fee calculations, payouts marked Paid without confirmed receipt, or contested reversals.

2. Required Dispute Details
When raising a payment dispute through Support Tickets or /submit-complaint, include:
- Exact transaction ID, withdrawal ID, submission ID, or campaign title.
- Amount and currency in question.
- Date of the transaction or payout status update.
- Payment method and masked/relevant recipient details.
- Clear explanation (plus official operator statement excerpts if alleging non-receipt of a Paid payout).

3. Investigation Process
Finance Officers reconcile the dispute directly against immutable wallet ledger entries, approval logs, payout channel confirmation references, and external operator statements where needed.

4. Resolution Standards
- Confirmed platform shortfall or uncredited approved work is corrected promptly via a documented ledger entry.
- Confirmed external transfer displaying valid recipient-match confirmation closes the payout dispute with reference details provided.
- User-caused destination errors are handled under the Incorrect Payment Details Policy.

5. Escalation
Unresolved payment disputes may be escalated under the Dispute Resolution Policy for independent administrative review.`,
  },
  {
    policyId: 'TP-FIN-054',
    order: 54,
    category: 'financial',
    slug: 'financial-fraud-prevention-policy',
    title: 'Financial Fraud Prevention Policy',
    summary: 'Safeguards against multi-account draining, forged payment claims, collusion, money-laundering misuse, and ledger abuse.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['suspicious-activity-and-account-abuse-policy', 'account-verification-policy', 'audit-and-record-keeping-policy'],
    content: `1. Zero Tolerance for Financial Fraud
TASKPAY.COM treats financial manipulation, forged proof of payment, identity fraud, and collusion as severe violations.

2. Prohibited Financial Activities
- Submitting manipulated screenshots or fabricated claims alleging unpaid withdrawals or fake task approvals.
- Attempting to manipulate client-side requests to credit arbitrary balances or alter withdrawal amounts.
- Colluding with reviewers, referrers, or duplicate accounts to funnel illegitimate funds.
- Using TASKPAY.COM accounts to cycle, launder, or disguise illicit third-party funds.

3. Technical and Procedural Controls
- Server-enforced security rules forbid students from modifying wallets or writing ledger transactions.
- Dual-stage visibility separates reviewer approvals from confirmed Finance payouts.
- All financial records, references, and administrative adjustments generate immutable audit logs.

4. Protective Freezes
Upon detecting credible indicators of financial fraud, administrators may freeze withdrawals and pending releases while conducting an impartial review. Legitimate unrelated balances remain documented during inquiry.

5. Legal Escalation
Confirmed fraud involving material loss, forgery, or cybercrime may be referred to competent law enforcement or regulatory bodies in Kenya where appropriate.`,
  },
  {
    policyId: 'TP-FIN-055',
    order: 55,
    category: 'financial',
    slug: 'incorrect-payment-details-policy',
    title: 'Incorrect Payment Details Policy',
    summary: 'Sets responsibility and recovery boundaries when students enter wrong M-Pesa, Airtel Money, or bank account numbers.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['withdrawal-policy', 'failed-payment-policy', 'user-responsibilities-policy', 'limitation-of-liability-policy'],
    content: `1. Duty to Verify Before Submitting
Before submitting any withdrawal request, students must carefully double-check the selected payment method, mobile number or bank account number, bank name, and recipient name.

2. Cancelling Before Review
If you discover a typo immediately after submitting a request, cancel it directly inside Withdrawals while the status remains Pending, then submit a corrected request.

3. Errors Discovered After Approval or Transfer
- If the external payment fails (e.g., unregistered number), funds follow the Failed Payment Policy and are reversed back to your Available Balance.
- If a payout was successfully completed to an active third-party number/account entered inaccurately by the student, recovery is NOT guaranteed. TASKPAY.COM cannot unilaterally debit another person's mobile wallet or bank account.

4. Good-Faith Assistance
Where notified promptly, Finance may provide the recorded payment reference so you can request reversal assistance directly through your mobile network operator or bank (such as M-Pesa reversal support). TASKPAY.COM bears no liability for successfully delivered transfers misdirected by user-supplied account errors.

5. Updating Saved Payout Defaults
Always keep your preferred payment method and account details up to date inside Student Profile settings.`,
  },
  {
    policyId: 'TP-FIN-056',
    order: 56,
    category: 'financial',
    slug: 'account-balance-adjustments-policy',
    title: 'Account Balance Adjustments Policy',
    summary: 'Governs strictly authorised, reason-logged manual wallet credits or debits executed by Finance or Super Admin.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['wallet-management-policy', 'reversed-transactions-policy', 'audit-and-record-keeping-policy'],
    content: `1. Purpose
Occasionally an operational error, verified technical glitch, disputed award correction, or fraud recovery requires a direct administrative adjustment to a student's wallet balance.

2. Restricted Authority
Only authorised Finance Officers, Administrators, or Super Administrators holding wallet-management permissions may apply balance adjustments. Students and standard reviewers have no authority to edit balances directly.

3. Mandatory Documentation
Every administrative adjustment MUST record:
- Exact adjustment amount and currency (positive credit or negative debit).
- Transaction type admin_adjustment on the immutable ledger.
- Clear written reason explaining why the adjustment was made.
- Unique reference linking to the support ticket, submission, or audit investigation.
- Actor ID of the staff member executing the adjustment plus timestamp.

4. Prohibited Uses
Staff members may never issue undisclosed personal bonuses, alter balances without documented cause, or offset unrelated personal disputes through wallet adjustments.

5. Visibility and Review
All adjustments appear transparently in the student's Wallet History and inside permanent administrative Audit Logs. Students who disagree with an adjustment may submit a dispute under the Payment Disputes Policy.`,
  },
];
