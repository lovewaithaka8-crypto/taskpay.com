import { DEFAULT_EFFECTIVE_DATE, DEFAULT_LAST_UPDATED, SeedPolicyDef } from '../policyTypes';

export const SECURITY_POLICIES: SeedPolicyDef[] = [
  {
    policyId: 'TP-SEC-063',
    order: 63,
    category: 'security',
    slug: 'information-security-policy',
    title: 'Information Security Policy',
    summary: 'Outlines technical and organisational safeguards protecting TASKPAY.COM accounts, files, wallets, and administrative access.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['personal-data-protection-policy', 'password-and-account-security-policy', 'security-incident-reporting-policy'],
    content: `1. Purpose and Objectives
This Information Security Policy outlines TASKPAY.COM's core security goals—Confidentiality, Integrity, and Availability—protecting student records, task deliverables, video verification logs, wallets, and internal administration systems.

2. Technical Controls
- Encrypted Transport: All browser-to-platform communications operate over secure HTTPS/TLS connections.
- Trusted Authentication: User identity is verified through Firebase Authentication with email verification checks for privileged access.
- Strict Role-Based Access Control (RBAC): Database security rules restrict every student to their own records and limit staff strictly to assigned modules and permissions.
- Immutable Financial Ledgers: Wallet transactions and administrative audit logs are append-only to prevent silent tampering.
- Safe File Handling: Uploads validate allowed formats and size limits before storage.

3. Organisational Safeguards
Staff access is granted strictly through expiring, single-use authorised invitations—never via public staff registration pages. Staff roles are monitored and revoked promptly when access is no longer needed.

4. No Absolute Security Claim
While TASKPAY.COM maintains reasonable safeguards appropriate to its operational scale, no online system can guarantee 100% immunity against every cyber threat. This policy does not claim external ISO/SOC certifications unless formally obtained and independently verified.

5. Continuous Review
Security rules, permissions, and audit trails are reviewed periodically and updated when new features or threats emerge.`,
  },
  {
    policyId: 'TP-SEC-064',
    order: 64,
    category: 'security',
    slug: 'personal-data-protection-policy',
    title: 'Personal Data Protection Policy',
    summary: 'Data protection standards aligned with principles of the Kenya Data Protection Act, 2019 without unverified certification claims.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['privacy-policy', 'user-privacy-rights-policy', 'data-retention-and-deletion-policy', 'third-party-services-policy'],
    content: `1. Purpose and Statutory Context
This policy sets out TASKPAY.COM's operational commitments for handling personal data responsibly, drafted with reference to the Kenya Data Protection Act, 2019 and applicable data protection regulations. TASKPAY.COM does NOT falsely claim formal registration, certification, or statutory audit approval with the Office of the Data Protection Commissioner (ODPC) unless completed and publicly verified. This policy must be reviewed by a qualified Kenyan legal professional before commercial reliance.

2. Core Data Protection Principles Applied
- Lawfulness, Fairness, and Transparency: Collecting only clearly explained personal data through visible notices and explicit acceptance.
- Purpose Limitation: Processing data strictly for student account management, task/video evaluation, wallet payouts, fraud prevention, and support.
- Data Minimisation: Avoiding collection of unnecessary sensitive personal data not required to run the platform.
- Accuracy: Enabling students to inspect and update profile contact and payment information.
- Storage Limitation: Retaining records only for justified operational, financial, and audit periods.
- Integrity and Confidentiality: Applying RBAC, isolated ownership checks, and encrypted infrastructure.

3. Special Categories & Children's Data
TASKPAY.COM does not intentionally collect biometric identifiers, medical records, or political/religious beliefs. Persons below the legal age threshold applicable in Kenya should not register independently without lawful guardian consent and legal review.

4. Cross-Border Cloud Hosting
Cloud authentication, database storage, and file services provided by third-party infrastructure providers may process data on servers outside Kenya. Where applicable, TASKPAY.COM seeks reputable infrastructure providers maintaining recognised security practices and flags cross-border transfer compliance for review by Kenyan legal counsel.

5. Accountability and Inquiries
Data protection questions or concerns may be raised via /submit-complaint or the Support Email configured in Platform Settings.`,
  },
  {
    policyId: 'TP-SEC-065',
    order: 65,
    category: 'security',
    slug: 'password-and-account-security-policy',
    title: 'Password and Account Security Policy',
    summary: 'Standards for strong passwords, session persistence, phishing awareness, and safe handling of account credentials.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['unauthorized-access-policy', 'user-responsibilities-policy', 'information-security-policy'],
    content: `1. Password Strength Standards
Every account using email/password authentication must use a password containing at least 8 characters. Students and staff are strongly encouraged to use unique passphrases combining uppercase letters, lowercase letters, numbers, and special symbols that are not reused on any other website.

2. Credential Confidentiality
Never share your password, verification links, password reset emails, or active browser session with anyone—including classmates, friends, or people claiming to be TASKPAY.COM support. Authorised staff will NEVER ask you to reveal your password.

3. Safe Session Handling
- Leave Remember Me unchecked when signing in from shared cybercafé, campus, or borrowed devices.
- Explicitly click Sign Out when ending a session.
- Lock your smartphone or laptop with a device PIN or biometrics.

4. Password Reset Procedure
If you forget your password or suspect compromise, immediately use the Reset Password flow at /forgot-password. Reset links are dispatched strictly to your verified registered email address.

5. Phishing and Impersonation Warnings
Always confirm your browser address bar points to the genuine TASKPAY.COM domain before entering credentials. Report suspicious lookalike links or impersonators via /report-problem.`,
  },
  {
    policyId: 'TP-SEC-066',
    order: 66,
    category: 'security',
    slug: 'unauthorized-access-policy',
    title: 'Unauthorized Access Policy',
    summary: 'Prohibits accessing other users’ accounts, bypassing role boundaries, or probing restricted administrative systems.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['acceptable-use-policy', 'password-and-account-security-policy', 'security-incident-reporting-policy'],
    content: `1. Zero Tolerance for Unauthorised Access
Attempting to enter, view, modify, or extract any account, document, wallet, staff tool, or database record without explicit authorisation is strictly prohibited.

2. Examples of Prohibited Conduct
- Signing into another student's account with or without their informal permission.
- Attempting to guess, intercept, or enumerate staff invitation tokens.
- Manipulating browser URLs, API payloads, or client-side variables to spoof elevated roles or read private records.
- Testing, scanning, or exploiting platform endpoints without written approval from Super Admin.

3. Strict Separation of Workplaces
Student accounts are restricted exclusively to the Student Workplace (/dashboard). Accessing staff workspaces (/staff/*) or the Admin Control Centre (/admin/*) requires a verified, active staff profile granted solely via authorised invitation.

4. Suspected Account Compromise
If you believe an unauthorised party accessed your account, change your password immediately, check recent wallet/withdrawal records, and report the event urgently through /report-problem or Support Tickets.

5. Enforcement and Legal Consequences
Unauthorised access attempts trigger immediate security logging, permanent account suspension, and potential referral under applicable cybercrime legislation (including the Kenya Computer Misuse and Cybercrimes Act, subject to review by Kenyan legal counsel).`,
  },
  {
    policyId: 'TP-SEC-067',
    order: 67,
    category: 'security',
    slug: 'data-retention-and-deletion-policy',
    title: 'Data Retention and Deletion Policy',
    summary: 'Explains how long account, submission, video telemetry, support, and financial audit records are retained and how deletion works.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['privacy-policy', 'personal-data-protection-policy', 'audit-and-record-keeping-policy'],
    content: `1. Retention Principle
TASKPAY.COM retains personal information only for as long as reasonably required to operate services, satisfy financial reconciliation needs, resolve disputes, prevent repeated fraud, and meet applicable legal obligations.

2. Category-Based Retention Guidance
- Active Account Profiles: Retained while your account remains open and active.
- Assignment Submissions & Attachments: Retained during active review, appeal windows, and operational reference periods, after which superseded or expired attachments may be archived or deleted periodically.
- Video Verification Telemetry: Retained for review verification, anti-fraud correlation, and audit verification.
- Financial Ledger, Withdrawals & Payment References: Retained on an immutable basis for reconciliation, tax/accounting support, dispute defence, and anti-fraud integrity.
- Policy Acceptance & Administrative Audit Logs: Retained permanently or for statutory limitation periods to demonstrate compliance and accountability.
- Support Tickets & Contact Inquiries: Retained while resolving the matter and for historical quality/dispute tracking.

3. Requesting Account & Data Deletion
Eligible students in good standing with no open withdrawals or active investigations may request deletion of non-mandatory personal profile data via Support Tickets. Upon verified approval, access is disabled and non-essential personal fields may be deleted or anonymised.

4. Exceptions to Deletion
Deletion requests cannot erase immutable financial ledger transactions, confirmed payout references, fraud suspension markers, or legal compliance audit logs required to protect legitimate platform or statutory obligations.`,
  },
  {
    policyId: 'TP-SEC-068',
    order: 68,
    category: 'security',
    slug: 'third-party-services-policy',
    title: 'Third-Party Services Policy',
    summary: 'Lists operational categories of external services relied upon (cloud auth, database, storage, video hosts, payment rails).',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['privacy-policy', 'cookie-policy', 'website-disclaimer'],
    content: `1. Role of Third-Party Infrastructure
To operate reliably and securely, TASKPAY.COM integrates with specialised third-party service providers rather than running unverified custom cryptography or banking infrastructure.

2. Categories of Third-Party Services
- Identity, Database & File Hosting: Cloud authentication, Firestore database storage, and cloud object storage (Firebase / Google Cloud infrastructure).
- Embedded Video Hosting: External video platforms such as YouTube or approved direct video hosts referenced in active campaigns.
- Payment & Payout Rails: Mobile money networks (M-Pesa, Airtel Money) and banking institutions used to execute verified student withdrawals.
- Communication Tools: Email delivery systems triggered for account verification, password resets, and official correspondence.

3. Independent Terms and Privacy Notices
Each third-party provider governs its own infrastructure under its respective terms of service and privacy policy. TASKPAY.COM selects established providers where feasible but does not control their independent software updates, outages, or pricing changes.

4. Minimised Disclosure
Only the specific data necessary to complete an operation—such as recipient phone/account details during a withdrawal or a verified email during login—is exchanged with the relevant service provider.`,
  },
  {
    policyId: 'TP-SEC-069',
    order: 69,
    category: 'security',
    slug: 'security-incident-reporting-policy',
    title: 'Security Incident Reporting Policy',
    summary: 'Provides safe channels and coordinated response procedures for reporting vulnerabilities, leaks, phishing, or account breaches.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['information-security-policy', 'unauthorized-access-policy', 'personal-data-protection-policy'],
    content: `1. Purpose
Prompt reporting of suspected vulnerabilities, exposed credentials, phishing campaigns, or abnormal account activity enables TASKPAY.COM to contain risks quickly and protect affected users.

2. How to Report an Incident
Users, researchers, or members of the public may report suspected security incidents confidentially via:
- The Report a Problem form at /report-problem (select Security / Technical Issue).
- The official Support Email configured on the Contact page.
Provide clear steps, affected URLs/pages, and relevant timestamps—do NOT publicly disclose active vulnerabilities before remediation.

3. Responsible Disclosure Expectations
- Do not intentionally access, copy, modify, or delete other users' private data while verifying a concern.
- Do not execute denial-of-service floods or disrupt platform availability.
- Give TASKPAY.COM reasonable time to investigate and patch reported defects.

4. Internal Incident Response Steps
Upon receiving a credible report, administrators triage severity, isolate affected features or accounts if required, inspect audit logs, patch root causes, notify affected users where legally required or appropriate (including evaluating breach-notification obligations under applicable Kenyan data protection law), and record corrective actions.`,
  },
  {
    policyId: 'TP-SEC-070',
    order: 70,
    category: 'security',
    slug: 'user-privacy-rights-policy',
    title: 'User Privacy Rights Policy',
    summary: 'Details how users can exercise rights to be informed, access, rectify, object, restrict, or request deletion of eligible data.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['privacy-policy', 'personal-data-protection-policy', 'data-retention-and-deletion-policy'],
    content: `1. Overview of Privacy Rights
With reference to data protection principles applicable in Kenya (including the Data Protection Act, 2019, subject to formal legal review), TASKPAY.COM provides clear pathways for users to exercise rights over their personal information.

2. Your Available Rights
- Right to Be Informed: Access clear notices inside this Legal & Policies Centre explaining how data is used.
- Right of Access: Request confirmation and a copy of core personal data stored about your account (most profile, submission, video, wallet, and withdrawal data is already viewable inside your Student Workplace).
- Right to Rectification: Correct inaccurate or outdated name, phone, country, institution, or preferred payout details via Profile Settings or Support Tickets.
- Right to Erasure (Deletion): Request deletion of eligible non-financial account data when no longer necessary, subject to audit and legal retention exceptions.
- Right to Object or Restrict: Object to optional non-essential processing or request restriction during active accuracy disputes.
- Right to Withdraw Consent: Where processing relies solely on optional consent, withdraw that consent going forward.

3. Identity Verification Requirement
To prevent unauthorised third parties from impersonating you and obtaining private records, TASKPAY.COM verifies account ownership before fulfilling sensitive data export or deletion requests.

4. Submitting a Request or Complaint
Submit privacy rights requests via Support Tickets or /submit-complaint. If you remain dissatisfied after internal review, you retain the right to lodge a complaint with the relevant statutory data protection authority (such as the ODPC in Kenya where applicable).`,
  },
];
