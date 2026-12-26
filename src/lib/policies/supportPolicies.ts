import { DEFAULT_EFFECTIVE_DATE, DEFAULT_LAST_UPDATED, SeedPolicyDef } from '../policyTypes';

export const SUPPORT_POLICIES: SeedPolicyDef[] = [
  {
    policyId: 'TP-SUP-071',
    order: 71,
    category: 'support',
    slug: 'customer-support-policy',
    title: 'Customer Support Policy',
    summary: 'Outlines official support channels, expected information to include in tickets, respectful communication, and response priorities.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['complaint-handling-policy', 'student-appeals-policy', 'official-communication-policy'],
    content: `1. Purpose and Channels
TASKPAY.COM provides structured support to assist visitors and students with registration, assignments, video campaigns, wallets, withdrawals, and account security. Official channels include:
- Authenticated Support Tickets inside the Student Workplace (/dashboard/support)
- Public Contact Form (/contact)
- Report a Problem (/report-problem)
- Submit a Complaint (/submit-complaint)
- Appeal a Decision (/appeal)
- Official Support Email & Phone displayed on the Contact page

2. Helping Us Assist You Faster
Include your registered email address, category of inquiry, relevant reference ID (submission ID, campaign title, withdrawal ID, or transaction ID), and a concise factual description of the issue.

3. Ticket Priority Handling
Support tickets are triaged by priority (High, Normal, Low). Urgent security incidents, suspected unauthorised account access, and verified payment discrepancies receive elevated attention over general inquiries.

4. Expected Response Times
Response speed depends on queue volume, operational hours, and whether secondary Finance or technical investigation is required. TASKPAY.COM does not invent guaranteed 24/7 instant response SLAs unless explicitly published.

5. Mutual Respect
Both users and support personnel must communicate professionally. Abusive threats, profanity, or spam ticket flooding may lead to ticket closure or temporary support restrictions.`,
  },
  {
    policyId: 'TP-SUP-072',
    order: 72,
    category: 'support',
    slug: 'complaint-handling-policy',
    title: 'Complaint Handling Policy',
    summary: 'Structured lifecycle for receiving, logging, investigating, resolving, and learning from formal platform complaints.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['customer-support-policy', 'dispute-resolution-policy', 'administrative-review-policy'],
    content: `1. Purpose
This Complaint Handling Policy ensures every formal complaint concerning service quality, reviewer fairness, delayed payouts, privacy, or staff conduct is taken seriously and evaluated objectively.

2. Submitting a Formal Complaint
Use /submit-complaint (or select Complaint inside Support Tickets) and include:
- Clear statement of what occurred and when.
- Any relevant submission, withdrawal, ticket, or transaction references.
- The fair outcome or clarification you are requesting.

3. Investigation Stages
- Acknowledgement: The complaint is logged inside the support tracking system with status Open.
- Assignment & Inquiry: Status moves to In Progress while an authorised Support Agent or Administrator gathers authoritative logs, reviewer notes, and ledger records.
- Outcome & Notice: The complaint moves to Resolved with a factual explanation of findings and any corrective action taken.

4. Impartiality Principle
Complaints alleging misconduct or error by an individual staff member are escalated to an Administrator or Super Administrator independent of the contested action wherever feasible.

5. Record Retention
Complaint threads remain archived inside the support system for quality improvement and audit accountability.`,
  },
  {
    policyId: 'TP-SUP-073',
    order: 73,
    category: 'support',
    slug: 'student-appeals-policy',
    title: 'Student Appeals Policy',
    summary: 'Explains what decisions can be appealed, required supporting evidence, review objectivity, and final decision authority.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['rejection-and-appeal-policy', 'administrative-review-policy', 'account-suspension-and-termination-policy'],
    content: `1. Decisions Eligible for Appeal
Students may request a formal appeal regarding:
- Rejected assignment submissions believed to satisfy published requirements.
- Rejected video completions flagged for review error or technical interruption.
- Reversed wallet credits or rejected referral commissions.
- Temporary account suspensions or disciplinary warnings.

2. Preparing a Strong Appeal
Submit appeals via /appeal or Student Support Tickets with:
- Exact item identifier (submission ID, campaign title, transaction ID, or suspension notice date).
- Concise, respectful explanation identifying why the initial decision may be inaccurate.
- Relevant objective facts or context (for example, explaining a brief connectivity drop).

3. Review Process
An authorised Administrator or senior reviewer re-evaluates the underlying brief, uploaded deliverable, playback telemetry, and audit record. Where appropriate, the reviewer affirms the initial decision, requests clarification, or reverses the decision and restores eligibility/credit.

4. Finality of Review
Following formal secondary review, decisions are generally final unless genuinely new, material evidence becomes available that was previously unavailable during the appeal.

5. Anti-Abuse Rule
Repeatedly re-submitting identical appeals after a final decision without new evidence does not reopen the case.`,
  },
  {
    policyId: 'TP-SUP-074',
    order: 74,
    category: 'support',
    slug: 'administrative-review-policy',
    title: 'Administrative Review Policy',
    summary: 'Internal governance policy governing how Administrators reassess escalated decisions, audit records, and system errors.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['student-appeals-policy', 'dispute-resolution-policy', 'audit-and-record-keeping-policy'],
    content: `1. Purpose
Administrative reviews provide structured internal oversight when routine workflows raise ambiguity, escalated disputes, potential staff error, or policy interpretation questions.

2. Scope of Administrative Review
Authorised Administrators and Super Administrators may review:
- Disputed assignment or video approvals/rejections.
- High-risk withdrawal holds or payment reference reconciliations.
- Suspected multi-account or referral-ring investigations.
- Platform policy edge cases or systemic technical defects affecting multiple users.

3. Evidence-Based Standards
Reviews rely strictly on authoritative system records—Firestore documents, immutable wallet transactions, uploaded files, timestamps, telemetry logs, and audit trails—rather than assumptions or informal hearsay.

4. Consistency and Proportionality
Decisions must apply published policies consistently across users without favouritism or bias. Corrective actions—such as restoring an account or issuing a corrective ledger adjustment—must include documented justification.

5. Permanent Logging
Every administrative review action altering user status, review outcomes, or balances records an immutable Audit Log entry specifying actor, target, action, details, and timestamp.`,
  },
  {
    policyId: 'TP-SUP-075',
    order: 75,
    category: 'support',
    slug: 'staff-conduct-policy',
    title: 'Staff Conduct Policy',
    summary: 'Ethical, confidentiality, anti-bias, and access-boundary obligations expected of all invited TASKPAY.COM staff and administrators.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['unauthorized-access-policy', 'audit-and-record-keeping-policy', 'information-security-policy'],
    content: `1. Purpose and Applicability
This policy governs the ethical and operational conduct of all authorised TASKPAY.COM personnel—including Super Administrators, Administrators, Assignment Reviewers, Video Reviewers, Finance Officers, and Support Agents.

2. Onboarding Through Authorised Invitation Only
No individual may claim staff access without a verified, expiring staff invitation approved by Super Admin and bound to verified email authentication.

3. Least-Privilege Access and Confidentiality
- Staff must access only the modules and student records strictly required to perform their assigned duties.
- Personal student data, uploaded assignments, phone numbers, and payout details must never be copied, leaked, sold, or used for personal purposes.
- Staff must sign in exclusively through the dedicated Staff Portal and secure their personal devices and credentials.

4. Integrity and Impartiality
Staff must evaluate submissions, videos, referrals, and support tickets objectively without bribery, personal favouritism, or retaliation. Staff must recuse themselves and escalate any conflict of interest involving personal acquaintances.

5. Financial Controls
No staff member may approve their own student account rewards, fabricate payment references, mark unconfirmed withdrawals as Paid, or issue undocumented wallet adjustments.

6. Accountability and Revocation
Every privileged action is permanently logged. Violations of staff conduct result in immediate permission revocation, account deactivation, internal audit review, and legal escalation where warranted.`,
  },
  {
    policyId: 'TP-SUP-076',
    order: 76,
    category: 'support',
    slug: 'platform-monitoring-policy',
    title: 'Platform Monitoring Policy',
    summary: 'Describes legitimate operational, security, and anti-fraud monitoring conducted to safeguard fair earning workflows.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['suspicious-activity-and-account-abuse-policy', 'audit-and-record-keeping-policy', 'privacy-policy'],
    content: `1. Purpose
TASKPAY.COM conducts limited, proportionate monitoring of platform activity to detect fraud, verify video viewing integrity, safeguard financial ledgers, maintain availability, and enforce published policies fairly.

2. What Is Monitored
- Security Events: Authentication sign-in attempts, email verification status, role/permission updates, and unauthorised access errors.
- Task & Submission Patterns: Upload types, file integrity checks, duplicate submissions, and deadline compliance.
- Video Verification Signals: Playback duration seconds, tab focus/blur counts, seek-skip attempts, and session heartbeats inside active campaign players.
- Financial & Referral Integrity: Duplicate withdrawal prevention, payout limit enforcement, and referral qualification checks.

3. What Is Not Monitored
TASKPAY.COM does NOT access students' personal webcams, microphones, private offline files, unrelated browser history outside TASKPAY.COM, or private device messages.

4. Use of Monitoring Records
Signals are used strictly for verification, security investigation, operational reporting, and dispute resolution—never sold to advertisers or third-party data brokers.`,
  },
  {
    policyId: 'TP-SUP-077',
    order: 77,
    category: 'support',
    slug: 'audit-and-record-keeping-policy',
    title: 'Audit and Record-Keeping Policy',
    summary: 'Establishes immutable logging for financial ledger entries, policy updates, staff invitations, approvals, and administrative actions.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['wallet-management-policy', 'data-retention-and-deletion-policy', 'administrative-review-policy'],
    content: `1. Purpose
Comprehensive record-keeping protects both students and TASKPAY.COM by ensuring every critical decision, financial entry, policy update, and staff action can be verified objectively after the fact.

2. Records Preserved in Immutable Logs
- Wallet Transactions: Unique transaction ID, student ID, amount, currency, type, status, description, reference, actor ID, and timestamp.
- Administrative Audit Logs: Login events, staff invitations, role/permission changes, student approvals/suspensions, assignment/video approvals, withdrawal confirmations, platform configuration updates, and legal policy edits.
- Policy Acceptance Records: User ID, policy ID, slug, policy title, accepted version, acceptance source, and timestamp.

3. Non-Modifiability
Audit logs and wallet ledger entries are strictly append-only at the database security rule layer. No standard staff member, student, or administrator may silently edit or erase historical audit entries.

4. Controlled Access
Students can view their own transaction history inside My Wallet. Staff may view their own activity history inside the Staff Portal, while full platform Audit Logs are restricted exclusively to authorised Administrators.`,
  },
  {
    policyId: 'TP-SUP-078',
    order: 78,
    category: 'support',
    slug: 'policy-enforcement-and-penalties',
    title: 'Policy Enforcement and Penalties',
    summary: 'Graduated framework detailing proportionate enforcement measures from warnings and corrections through suspension and termination.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['account-suspension-and-termination-policy', 'acceptable-use-policy', 'student-appeals-policy'],
    content: `1. Objective and Proportionality
Consistent, fair enforcement protects honest students and maintains platform trustworthiness. Sanctions are calibrated to the severity, intent, recurrence, and financial or safety impact of each violation.

2. Graduated Enforcement Measures
- Level 1 — Educational Notice / Correction Request: Minor formatting defects, accidental incomplete uploads, or first-time attribution omissions.
- Level 2 — Rejection Without Reward: Incomplete submissions, invalid/insufficient video completions, duplicate attempts, or ineligible referrals.
- Level 3 — Formal Warning & Feature Restriction: Repeated hoarding of task reservations, abnormal viewing patterns, or disrespectful support conduct.
- Level 4 — Temporary Account Suspension & Reward Hold: Suspected duplicate accounts, plagiarism, referral rings, or pending fraud/security investigations.
- Level 5 — Permanent Termination & Legal Escalation: Confirmed financial fraud, ledger tampering, exam impersonation, malware attacks, or severe repeat violations.

3. Financial Remedies
Unapproved rewards tied to violations are rejected. Erroneously credited rewards tainted by confirmed fraud or error may be reversed through documented counter-entries on the immutable ledger.

4. Transparency and Appeal
Except where security containment prevents disclosure, enforcement notices state the policy basis and allow affected students to request review via the Student Appeals Policy.`,
  },
  {
    policyId: 'TP-SUP-079',
    order: 79,
    category: 'support',
    slug: 'service-interruptions-and-maintenance-policy',
    title: 'Service Interruptions and Maintenance Policy',
    summary: 'Explains planned maintenance, emergency security downtime, task/payout continuity, and post-incident recovery communication.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['platform-access-and-availability-policy', 'task-deadlines-and-extensions-policy', 'limitation-of-liability-policy'],
    content: `1. Types of Service Interruptions
- Planned Maintenance: Scheduled upgrades, database rule deployments, security patches, or UI improvements.
- Emergency Interruptions: Urgent containment of security threats, unexpected third-party cloud outages, or critical bug remediation.
- External Provider Outages: Disruptions affecting mobile money operators (M-Pesa/Airtel Money), banks, email delivery, or embedded video hosts.

2. Notice Practices
Where planned maintenance is expected to interrupt normal participation noticeably, TASKPAY.COM strives to communicate advance notice via dashboard notifications or official channels.

3. Impact on Active Work and Withdrawals
- Completed database records, wallets, and verified transaction ledgers remain securely stored across outages.
- In-progress video sessions interrupted by verified platform errors may need to be restarted cleanly once service resumes.
- Pending withdrawal requests remain safely queued for Finance verification once payout rails recover.
- Where verified TASKPAY.COM downtime blocks timely task submission prior to cut-off, administrators may extend impacted deadlines reasonably.

4. Post-Incident Verification
Following major interruptions, administrators inspect system integrity and financial queues before resuming normal operations.`,
  },
  {
    policyId: 'TP-SUP-080',
    order: 80,
    category: 'support',
    slug: 'official-communication-policy',
    title: 'Official Communication Policy',
    summary: 'Identifies authentic TASKPAY.COM notification channels, anti-impersonation warnings, and handling of official policy notices.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['customer-support-policy', 'changes-to-platform-policies', 'password-and-account-security-policy'],
    content: `1. Purpose
This policy clarifies how TASKPAY.COM communicates officially with students so users can distinguish genuine platform notices from scams, rumours, or impersonators.

2. Authentic Official Channels
- In-App Dashboard Notifications inside the Student Workplace (/dashboard/notifications).
- Official emails dispatched using configured authentication services (verification links, password resets, and platform updates) or the Support Email displayed in Platform Settings.
- Responses posted inside authenticated Support Tickets (/dashboard/support).
- Public notices published directly on TASKPAY.COM and inside the Legal & Policies Centre (/legal).

3. What TASKPAY.COM Will NEVER Do via Communication
- Never ask for your account password, OTP, or M-Pesa PIN.
- Never demand upfront "activation fees" or paid training deposits to unlock tasks or withdraw your own balance.
- Never instruct students to send money privately to an individual reviewer's personal number.

4. Keeping Contact Details Accurate
Students are responsible for maintaining access to their registered email address and reviewing dashboard notifications regularly for time-sensitive updates—such as correction requests, payout confirmations, or updated policies requiring renewed acceptance.

5. Reporting Impersonation
If you receive suspicious messages claiming to represent TASKPAY.COM from unverified numbers, social accounts, or domains, do not click links or send money—report the message immediately via /report-problem.`,
  },
];
