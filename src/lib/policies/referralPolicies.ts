import { DEFAULT_EFFECTIVE_DATE, DEFAULT_LAST_UPDATED, SeedPolicyDef } from '../policyTypes';

export const REFERRAL_POLICIES: SeedPolicyDef[] = [
  {
    policyId: 'TP-REF-057',
    order: 57,
    category: 'referrals',
    slug: 'referral-programme-policy',
    title: 'Referral Programme Policy',
    summary: 'Master framework governing TASKPAY.COM student referral codes, qualifying conditions, and discretionary programme operation.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['referral-eligibility-policy', 'referral-reward-policy', 'referral-commission-approval-policy', 'referral-fraud-and-abuse-policy'],
    content: `1. Purpose and Nature of Programme
The TASKPAY.COM Referral Programme rewards eligible students who introduce genuine new students who register legitimately and satisfy required qualifying conditions. Referral participation is optional and does not create an employment, agency, or franchise relationship.

2. Unique Referral Codes
Every registered student receives a unique referral code and link inside the Referrals tab of the Student Workplace. Referral codes are tied permanently to the issuing student account and may not be altered or transferred.

3. Configurable Programme Availability
Whether the referral programme is active, along with commission amounts and applicable limits, is controlled dynamically in Platform Settings by Super Admin. No commission is promised for click-only visits or unverified signups.

4. Ethical Promotion Standards
Students sharing referral links must present TASKPAY.COM honestly—never promising guaranteed earnings, fake bonuses, instant withdrawals, or paid investments. Unsolicited spam across private groups, SMS blasts, or deceptive ads is prohibited.

5. Verification Before Credit
All referral records start with status Pending. Commissions are credited solely after qualifying criteria are met and an authorised administrator or finance officer approves the referral.`,
  },
  {
    policyId: 'TP-REF-058',
    order: 58,
    category: 'referrals',
    slug: 'referral-eligibility-policy',
    title: 'Referral Eligibility Policy',
    summary: 'Defines who may refer, who qualifies as a valid new student invitee, and exclusions such as self-referrals.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['referral-programme-policy', 'referral-fraud-and-abuse-policy', 'account-registration-and-eligibility-policy'],
    content: `1. Referrer Eligibility
To earn referral rewards, the referring student must hold an Active, email-verified TASKPAY.COM student account in good standing without unresolved fraud or suspension flags.

2. Referred Student Eligibility
A referred individual counts as eligible only if they:
- Are a genuine, distinct natural person who has never previously held a TASKPAY.COM account.
- Register directly using the referrer's valid referral code during initial account creation.
- Complete email verification and satisfy any required account approval step.
- Remain free of duplicate-account, bot, or academic dishonesty violations.

3. Retroactive Claims Not Supported
Referral codes entered after account creation generally cannot be applied retroactively to claim past commissions.

4. Prohibited Relationships and Self-Referrals
Students may strictly NOT refer themselves using secondary email addresses, alternate phone numbers, fake names, or shared payout accounts. Referrer ID and Referred Student ID must always belong to distinct individuals.`,
  },
  {
    policyId: 'TP-REF-059',
    order: 59,
    category: 'referrals',
    slug: 'referral-reward-policy',
    title: 'Referral Reward Policy',
    summary: 'Clarifies configurable referral commission values, non-cash-guarantee status before qualification, and currency display.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['referral-commission-approval-policy', 'earnings-calculation-policy', 'wallet-management-policy'],
    content: `1. Configurable Commission Amount
Referral commission amounts are configured in Platform Settings using the platform's active currency (default KES). Because amounts may be adjusted by Super Admin over time, commissions apply based on verified configuration when the referral qualifies and is approved.

2. No Reward for Clicks or Unverified Signups
Simply clicking a referral link, landing on the homepage, or starting an incomplete signup creates ZERO reward entitlement.

3. Qualifying Activity Requirement
A referral record transitions from Pending to Qualified only when the referred student satisfies applicable platform verification conditions (such as verified email, active account standing, and genuine legitimate platform activity where configured).

4. Single One-Time Credit
Unless a future promotion explicitly states otherwise, each qualified referred student generates at most one verified referral reward credit, recorded safely against duplicate claims on the immutable wallet ledger.

5. Tax and Balance Rules
Approved referral commissions credit your Available Wallet Balance on TASKPAY.COM and remain subject to standard Withdrawal Policy limits and verification.`,
  },
  {
    policyId: 'TP-REF-060',
    order: 60,
    category: 'referrals',
    slug: 'referral-commission-approval-policy',
    title: 'Referral Commission Approval Policy',
    summary: 'Documents administrative review checks executed prior to approving and crediting pending or qualified referral commissions.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['referral-reward-policy', 'reward-approval-and-release-policy', 'referral-fraud-and-abuse-policy'],
    content: `1. Purpose
Manual and structured review ensures referral rewards compensate genuine growth rather than fake accounts, self-referrals, or automated spam.

2. Referral Lifecycle Statuses
- Pending: Signup recorded with referral code; awaiting verification and qualifying conditions.
- Qualified: Preliminary eligibility satisfied; awaiting final Finance or Admin approval.
- Approved: Verified and cleared for duplicate-safe wallet ledger crediting.
- Rejected: Declined due to ineligible signup, duplicate account, self-referral, or fraud indicators.

3. Checks Performed Before Approval
- Confirm referrer and invitee are separate verified individuals.
- Confirm invitee email is verified and account status is Active.
- Screen for suspicious bursts, repeated fake profiles, or linked abuse patterns.
- Confirm the referral record has not already been credited.

4. Ledger Posting and Visibility
Approved commissions post a unique wallet transaction entry of type referral_reward and notify the referring student. Pending or rejected referrals generate zero wallet credit.`,
  },
  {
    policyId: 'TP-REF-061',
    order: 61,
    category: 'referrals',
    slug: 'referral-fraud-and-abuse-policy',
    title: 'Referral Fraud and Abuse Policy',
    summary: 'Prohibits fake signups, self-referrals, spam marketing, misleading income promises, and coordinated referral rings.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['referral-cancellation-policy', 'suspicious-activity-and-account-abuse-policy', 'account-suspension-and-termination-policy'],
    content: `1. Strict Prohibition on Referral Abuse
Manipulating the Referral Programme undermines platform sustainability and diverts rewards from honest community members.

2. Prohibited Referral Behaviours
- Self-referring through duplicate email addresses, virtual numbers, or alias identities.
- Creating fake or disposable accounts using automated tools or paid click-farms.
- Offering misleading claims (e.g., promising "instant guaranteed cash with zero work") to trick people into signing up.
- Posting referral spam in official support tickets, assignment comments, or unrelated third-party platforms against their rules.
- Colluding in circular rings to fabricate activity solely to unlock referral payouts.

3. Detection and Investigation
Administrators review abnormal signup surges, identical or sequential naming patterns, high unverified signup ratios, and shared payment destinations during referral audits.

4. Enforcement Penalties
Confirmed referral abuse results in rejection of affected pending/qualified commissions, reversal of any erroneously credited referral rewards, removal of referral privileges, and temporary or permanent account suspension.`,
  },
  {
    policyId: 'TP-REF-062',
    order: 62,
    category: 'referrals',
    slug: 'referral-cancellation-policy',
    title: 'Referral Cancellation Policy',
    summary: 'Explains circumstances under which a pending referral is cancelled, disqualified, or the referral programme is paused.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['referral-fraud-and-abuse-policy', 'referral-programme-policy', 'reversed-transactions-policy'],
    content: `1. Individual Referral Cancellation
A recorded referral may be rejected or cancelled prior to payout approval if:
- The referred student fails to verify their email address or complete required approval steps.
- The referred account is suspended or terminated for policy violations or academic dishonesty.
- The referred account voluntarily closes prior to qualifying.
- Investigation detects self-referral, duplicate identity, or deceptive promotion.

2. Post-Credit Reversal
If fraud or concealed duplicate identity is confirmed after a commission was credited, Finance may reverse the transaction through a documented counter-entry on the immutable wallet ledger.

3. Programme Pause or Modification
Super Admin may temporarily disable or permanently modify the referral programme at any time in Platform Settings. Previously approved and confirmed paid referral rewards remain unaffected unless tainted by confirmed fraud.`,
  },
];
