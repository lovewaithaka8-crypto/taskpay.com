import { DEFAULT_EFFECTIVE_DATE, DEFAULT_LAST_UPDATED, SeedPolicyDef } from '../policyTypes';

export const GENERAL_POLICIES: SeedPolicyDef[] = [
  {
    policyId: 'TP-GEN-001',
    order: 1,
    category: 'general',
    slug: 'terms-and-conditions',
    title: 'Terms and Conditions',
    summary: 'Master agreement governing access to TASKPAY.COM, student accounts, digital tasks, video campaigns, wallets, and platform enforcement.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    requiresReacceptance: true,
    relatedSlugs: ['privacy-policy', 'acceptable-use-policy', 'assignment-policy', 'video-watching-policy', 'payment-policy', 'dispute-resolution-policy'],
    content: `1. Introduction and Binding Agreement
These Terms and Conditions govern your registration, access to, and use of TASKPAY.COM, including the public website, Student Workplace, digital assignment marketplace, video campaign module, wallet ledger, referral programme, and support channels. By creating an account or accessing any service on TASKPAY.COM, you confirm that you have read, understood, and voluntarily agreed to be bound by these Terms and all incorporated policies.

2. Definitions
- Platform means TASKPAY.COM, its web interfaces, underlying database services, and authorised administrative tools.
- Student or User means any natural person who registers a personal account to participate in approved digital tasks or verified video campaigns.
- Assignment means a published digital task brief offered for completion subject to posted requirements, deadlines, and review.
- Video Campaign means a sponsored or educational viewing activity subject to platform verification requirements.
- Available Balance means approved and released reward value eligible for withdrawal requests under configured platform limits.

3. Scope of Application
These Terms apply to every visitor, applicant, registered student, and former account holder interacting with TASKPAY.COM. Specific workflows—including assignments, video viewing, withdrawals, referrals, and data protection—are further governed by dedicated policies in the Legal & Policies Centre. Where a conflict arises between a general clause and a dedicated policy, the dedicated policy controls for that workflow unless expressly stated otherwise.

4. Eligibility and Single-Account Rule
You must provide truthful, accurate, and complete registration details, maintain a verified email address, and meet the minimum legal age and eligibility standards in the Account Registration and Eligibility Policy. Each individual is permitted strictly one personal account. Duplicate accounts, shared logins, proxy registrations, or accounts created on behalf of another person are prohibited and subject to suspension.

5. Platform Earning Model
TASKPAY.COM operates strictly two earning categories: (a) completing approved digital assignments and research-assistance tasks, and (b) completing verified sponsored or educational video campaigns. TASKPAY.COM is not an investment scheme, deposit-taking institution, or guaranteed-income programme. Opening a task or video link never guarantees payment. All rewards depend on successful verification and authorised review approval.

6. User Obligations and Conduct
- Submit original, honest work that complies with the Academic Integrity Policy and Plagiarism and Copyright Compliance Policy.
- Comply with all playback verification controls during video campaigns; do not use bots, scripts, emulators, or automated clickers.
- Keep payment details accurate and strictly in your own name or authorised control.
- Safeguard login credentials and promptly report any suspected unauthorised access.
- Treat reviewers, staff, and support personnel respectfully in all tickets and messages.

7. Platform Responsibilities
TASKPAY.COM undertakes to maintain transparent workflow statuses, apply documented review criteria, record wallet credits and deductions on an auditable ledger, protect user information using reasonable technical safeguards, and provide structured channels for support inquiries, complaints, and appeals. Platform availability remains subject to maintenance, third-party infrastructure, and security controls.

8. Academic Integrity and Prohibited Activities
TASKPAY.COM strictly prohibits impersonation, plagiarism, examination cheating, or dishonest completion of assessed academic coursework on behalf of another person. Engaging in fraud, referral abuse, wallet manipulation, malicious uploads, harassment, or unauthorised access attempts constitutes a material breach of these Terms.

9. Enforcement, Suspension, and Termination
Where credible evidence indicates a violation of these Terms, TASKPAY.COM may pause pending reviews, withhold unapproved rewards, restrict withdrawal requests, reverse erroneously credited amounts, suspend account access, or permanently terminate an account. Actions affecting approved balances or standing will be documented in internal audit records with applicable appeal pathways where permitted.

10. Amendments, Governing Law, and Contact
Material updates to these Terms will be published with a revised version number and effective date, and affected users may be prompted to explicitly review and accept the updated version before continuing. Subject to formal review by a qualified Kenyan legal professional, these Terms are structured to align with applicable laws of the Republic of Kenya. Questions may be directed to the Support Email listed in Platform Settings or via /contact.`,
  },
  {
    policyId: 'TP-GEN-002',
    order: 2,
    category: 'general',
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    summary: 'Explains what personal data TASKPAY.COM collects, why it is processed, how it is protected, and how users exercise privacy rights.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    requiresReacceptance: true,
    relatedSlugs: ['personal-data-protection-policy', 'cookie-policy', 'data-retention-and-deletion-policy', 'third-party-services-policy', 'user-privacy-rights-policy'],
    content: `1. Introduction and Purpose
TASKPAY.COM respects the privacy of every visitor and registered student. This Privacy Policy explains how personal information is collected, stored, used, disclosed, and protected when you browse the public site, register an account, complete tasks or video campaigns, manage wallet balances, request withdrawals, or contact support.

2. Categories of Data Collected
- Account Identity Data: Full name, email address, phone number, country, optional institution name, and authentication verification status.
- Task and Submission Data: Assignment reservations, text notes, uploaded files within configured file limits, timestamps, and reviewer feedback.
- Video Verification Telemetry: Playback progress seconds, campaign identifiers, tab focus or blur counts, seek-skip indicators, and session timestamps.
- Financial and Payout Data: Wallet balances, immutable transaction ledger entries, preferred payment method, payout account details, and payment confirmation references.
- Support and Compliance Records: Support ticket messages, contact form submissions, referral codes, policy acceptance timestamps, and security audit logs.

3. Purposes and Lawful Basis for Processing
We process personal data solely for legitimate operational purposes: creating and verifying student accounts, evaluating task submissions and video completions, crediting and reconciling wallet balances, processing authorised withdrawals, preventing fraud and duplicate accounts, providing customer support, and complying with applicable legal obligations. Where required, processing relies on user consent, contractual necessity, legal obligation, or legitimate security interests.

4. Data Protection Principles (Kenya Context)
This Policy is drafted with reference to the principles of the Kenya Data Protection Act, 2019, including lawful and fair processing, purpose limitation, data minimisation, accuracy, storage limitation, and integrity and confidentiality. TASKPAY.COM does not claim external privacy certifications or regulatory registration numbers unless formally obtained and publicly verified.

5. Sharing and Third-Party Processors
TASKPAY.COM does not sell or rent student personal data to marketers or data brokers. Limited data may be processed by essential infrastructure providers—such as cloud authentication, database storage, file hosting, and payment payout channels—strictly as necessary to deliver platform services, or disclosed where required by a valid legal order from a competent authority.

6. Security Safeguards
Account isolation is enforced through authentication verification, role-based access rules, encrypted transport connections, immutable financial ledger design, and audit logging of administrative actions. Staff access is restricted strictly to the modules required for their assigned operational duties.

7. Data Retention
Personal records are retained only for as long as necessary to maintain active accounts, reconcile financial transactions, resolve disputes, prevent repeated fraud, and meet applicable statutory record-keeping periods. Specific retention practices are detailed in the Data Retention and Deletion Policy.

8. Your Privacy Rights
Subject to identity verification and statutory exceptions, you may request access to your personal data, correction of inaccurate profile information, withdrawal of optional consent, restriction of certain processing, or deletion of eligible non-financial account data. Financial ledger entries and fraud audit logs may be retained where necessary for accountability and legal compliance.

9. Policy Updates and Complaints
Changes to this Privacy Policy will be published in the Legal & Policies Centre with an updated version and effective date. Privacy inquiries, access requests, or complaints may be submitted via /submit-complaint or the configured Support Email. Unresolved matters may also be escalated to the Office of the Data Protection Commissioner (ODPC) in Kenya where applicable.`,
  },
  {
    policyId: 'TP-GEN-003',
    order: 3,
    category: 'general',
    slug: 'cookie-policy',
    title: 'Cookie Policy',
    summary: 'Describes browser storage, session cookies, authentication tokens, security mechanisms, and user preference controls.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['privacy-policy', 'third-party-services-policy', 'platform-access-and-availability-policy'],
    content: `1. Introduction
This Cookie Policy explains how TASKPAY.COM uses cookies, local storage, session storage, and similar browser technologies when you access our public website and authenticated Student Workplace.

2. Categories of Browser Technologies Used
- Strictly Necessary Authentication Storage: Keeps your verified sign-in session active, protects against unauthorised route access, and respects your Remember Me preference.
- Security and Integrity Signals: Supports abuse prevention, token validation, and session consistency during form submissions and video verification activities.
- Functional Preferences: Stores lightweight interface preferences such as collapsed sidebar state, active filters, or dismissible visual banners.
- Embedded Third-Party Media Cookies: When viewing an embedded video campaign (such as YouTube), the third-party video host may set cookies or collect telemetry subject to its own privacy policy.

3. What We Do Not Do
TASKPAY.COM does not use hidden browser storage to secretly assign elevated roles, bypass server-side authorization rules, or override verified database balances. Role checks and financial records are always verified against trusted backend records.

4. Managing Browser Cookies and Storage
Most modern browsers allow you to inspect, block, or clear cookies and local storage via privacy settings. Please note that disabling strictly necessary authentication storage will prevent you from signing in, maintaining a session, uploading assignments, or completing verified video playback.

5. Session Persistence Options
On the sign-in screen, selecting Remember Me allows your browser to retain your authenticated session across browser restarts on your personal device. When using a shared or public computer, leave Remember Me unchecked and explicitly sign out after finishing your session.

6. Third-Party Media Services
Embedded campaigns hosted on external platforms operate outside TASKPAY.COM's direct cookie control. Students who choose to launch external video links should review the privacy and cookie notices of those external destinations.

7. Updates and Inquiries
This Cookie Policy may be revised if new functional technologies, analytics tools, or third-party integrations are introduced. Questions may be submitted through /contact.`,
  },
  {
    policyId: 'TP-GEN-004',
    order: 4,
    category: 'general',
    slug: 'acceptable-use-policy',
    title: 'Acceptable Use Policy',
    summary: 'Establishes lawful, ethical, and secure conduct expectations for all users interacting with TASKPAY.COM.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['platform-rules-and-regulations', 'student-guidelines', 'unauthorized-access-policy', 'policy-enforcement-and-penalties'],
    content: `1. Purpose and Scope
This Acceptable Use Policy defines permitted and prohibited uses of TASKPAY.COM. It applies to all visitors, registered students, and authorised personnel accessing any page, upload endpoint, video campaign player, messaging tool, or API connected to the platform.

2. Permitted Use
Users may browse public information, register a single genuine student account, complete open digital assignments using original work, watch active video campaigns genuinely, track legitimate wallet balances, request authorised withdrawals, refer genuine peers, and submit honest support tickets.

3. Prohibited Technical Conduct
- Attempting to bypass authentication, role-based access rules, upload restrictions, or database validation checks.
- Using automated bots, headless browsers, scrapers, macros, scripts, or playback-acceleration tools to manipulate tasks, video timers, or referral signups.
- Uploading malware, ransomware, executable payloads, corrupted files, or disguised scripts through assignment or profile upload fields.
- Conducting denial-of-service attempts, credential stuffing, brute-force password guessing, or vulnerability scanning without written authorisation.

4. Prohibited Behavioural and Content Conduct
- Creating multiple accounts, impersonating another individual, or submitting forged identity or payment documents.
- Posting harassing, defamatory, hateful, sexually explicit, violent, or unlawful content inside submissions, profiles, or support messages.
- Engaging in academic dishonesty, plagiarism, examination cheating, or contract cheating.
- Soliciting private payments or directing other users to off-platform scams or fraudulent schemes.

5. Fair Use of Platform Resources
Students may not hoard assignment reservations without intent to complete them, flood support channels with duplicate tickets, or abuse referral links through spam across public forums or unsolicited bulk messages.

6. Monitoring and Enforcement
TASKPAY.COM reserves the right to log technical security signals, flag abnormal activity patterns, reject fraudulent submissions, suspend offending accounts, and report severe unlawful conduct (such as cybercrime or financial fraud) to appropriate authorities where legally required.

7. Reporting Misuse
If you encounter abusive content, suspicious accounts, or suspected security misuse, submit a report promptly at /report-problem.`,
  },
  {
    policyId: 'TP-GEN-005',
    order: 5,
    category: 'general',
    slug: 'platform-rules-and-regulations',
    title: 'Platform Rules and Regulations',
    summary: 'Core day-to-day operational rules governing account status, participation, reviews, communication, and compliance.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['terms-and-conditions', 'student-guidelines', 'acceptable-use-policy', 'policy-enforcement-and-penalties'],
    content: `1. Authority and Purpose
These Platform Rules and Regulations supplement the Terms and Conditions with practical day-to-day operational standards for participating smoothly and fairly on TASKPAY.COM.

2. Account Standing Rules
- New accounts must complete email verification and, where enabled in platform configuration, pass administrator approval before accessing full earning features.
- Students must keep contact email and mobile payout information current and reachable.
- Inactive or unverified accounts may face feature limitations until verification is completed.

3. Participation Rules
- Check task instructions, required file formats, maximum upload size limits, and deadlines before reserving or submitting an assignment.
- Review video campaign viewing requirements, verification modes, and participant limits before starting a session.
- Do not submit blank files, unrelated documents, or incomplete video attempts to trigger reviewer queues.

4. Financial Discipline Rules
- Respect configured minimum withdrawal amounts, maximum withdrawal amounts, daily limits, and applicable transaction fees.
- Never submit repeated withdrawal requests designed to exceed your available balance.
- Verify payout account numbers carefully before confirming withdrawal submissions.

5. Communication Standards
All interactions through Support Tickets, submission notes, and contact forms must be clear, factual, and courteous. Include relevant task titles, submission references, or ticket IDs to assist timely review.

6. Compliance Audits
TASKPAY.COM may periodically review accounts, referral trees, submission originality, and video session logs to ensure fair distribution of rewards. Cooperating honestly with clarification requests helps resolve reviews promptly.

7. Non-Compliance
Breaches of these rules are addressed proportionally through warnings, correction requests, rejected submissions, temporary restrictions, balance adjustments for erroneous credits, or account suspension as detailed in the Policy Enforcement and Penalties policy.`,
  },
  {
    policyId: 'TP-GEN-006',
    order: 6,
    category: 'general',
    slug: 'student-guidelines',
    title: 'Student Guidelines',
    summary: 'Practical best-practice handbook for students earning responsibly through approved assignments and verified videos.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['assignment-policy', 'video-watching-policy', 'academic-integrity-policy', 'withdrawal-policy'],
    content: `1. Welcome to TASKPAY.COM
These Student Guidelines offer practical standards to help registered students succeed honestly, avoid unnecessary rejections, and manage their accounts safely.

2. Setting Up a Strong Student Account
- Use your real legal name matching your payout account to prevent withdrawal verification delays.
- Verify your email address immediately after registering.
- Add your phone number, country, and institution accurately inside your profile settings.
- Use a strong, unique password and never share login access with friends or classmates.

3. Succeeding in Approved Assignments
- Read the complete task brief, formatting expectations, and deadline before starting.
- Reserve an assignment only when you have time to finish it carefully.
- Upload clean, readable files in allowed formats (PDF, DOC, DOCX, JPG, or PNG) within the configured file size cap.
- If a reviewer marks your work as Correction Required, address every point in the feedback carefully before resubmitting.

4. Completing Video Campaigns Properly
- Ensure a stable internet connection before launching a campaign session.
- Keep the viewing tab active and watch continuously without attempting to skip ahead or open multiple duplicate tabs.
- Understand whether a campaign uses playback verification, timer-assisted tracking, or manual review for external links.

5. Managing Your Wallet and Withdrawals
- Track the difference between pending reviews, available wallet balance, active withdrawal requests, and confirmed paid transactions.
- Double-check M-Pesa, Airtel Money, or bank account details before submitting a payout request.
- Keep copies of your payment reference numbers for your own personal records.

6. Protecting Your Integrity
Always submit your own original work. Never use TASKPAY.COM to cheat on examinations, impersonate another student, or plagiarise copyrighted material. Honest participation protects your account standing and keeps earning opportunities fair for everyone.`,
  },
  {
    policyId: 'TP-GEN-007',
    order: 7,
    category: 'general',
    slug: 'account-registration-and-eligibility-policy',
    title: 'Account Registration and Eligibility Policy',
    summary: 'Criteria for creating a student account, prohibited duplicate registrations, approval workflows, and eligibility reviews.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['account-verification-policy', 'account-suspension-and-termination-policy', 'terms-and-conditions'],
    content: `1. Purpose
This policy establishes who is eligible to register a student account on TASKPAY.COM, the conditions required to maintain eligibility, and the circumstances under which registrations may be declined or paused.

2. Registration Availability
Student registration availability is controlled through platform configuration. When registrations are temporarily paused by administrators, new signups are disabled until reopened.

3. General Eligibility Requirements
- Applicants must be natural persons registering strictly for themselves.
- Applicants must be legally capable of agreeing to platform terms in their jurisdiction (students under applicable legal age of majority must only participate where permitted with verifiable parental or guardian consent, subject to review by Kenyan legal counsel).
- Applicants must possess a valid, accessible email address and accurate contact phone number.
- Applicants must select their accurate country of residence and submit truthful profile details.

4. Single Account Limit
Each eligible individual may hold exactly one active student account. Creating multiple accounts using alternative email addresses, phone numbers, family identities, or referral codes is strictly prohibited.

5. Manual Approval Workflow
Where manual approval is enabled in platform settings, newly registered student accounts begin with status Pending Approval. Administrators may approve, request clarification on, or decline registrations showing incomplete, misleading, or duplicate data.

6. Explicit Policy Acceptance
No applicant is automatically treated as accepting platform terms. During registration, applicants must have the opportunity to review the Terms and Conditions and Privacy Policy and actively confirm acceptance. Acceptance versions and timestamps are recorded immutably.

7. Refusal of Registration
TASKPAY.COM may decline or revoke registrations associated with previously banned individuals, fraudulent referral loops, disposable/fake contact information, or unlawful activity.`,
  },
  {
    policyId: 'TP-GEN-008',
    order: 8,
    category: 'general',
    slug: 'account-verification-policy',
    title: 'Account Verification Policy',
    summary: 'Standards for email verification, profile accuracy checks, payout detail verification, and manual security reviews.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['account-registration-and-eligibility-policy', 'withdrawal-verification-policy', 'password-and-account-security-policy'],
    content: `1. Purpose and Objectives
Account verification protects students from unauthorised takeovers, ensures rewards reach the rightful earner, prevents duplicate accounts, and strengthens the integrity of withdrawals and referrals.

2. Email Address Verification
All email/password registrants must click the verification link dispatched to their registered email address. Unverified accounts may see restricted features and cannot access privileged workflows. Google sign-in accounts rely on Google's verified email status.

3. Profile Consistency Checks
Students must ensure their full name, country, phone number, and institution (if supplied) remain accurate and consistent. Deliberate discrepancies across identity or payout records may trigger manual review.

4. Enhanced Review Triggers
Administrators or Finance Officers may initiate reasonable verification checks when:
- A withdrawal request exceeds configured review thresholds or targets an account name differing from the registered student name.
- Multiple accounts appear linked to similar device indicators, contact details, or suspicious referral patterns.
- Abnormal task submission velocity or repeated flagged video sessions occur.
- A student reports suspected unauthorised access.

5. Handling Verification Information
Any additional clarification requested during verification will be minimised strictly to what is necessary to confirm identity or payout ownership, handled securely by authorised personnel, and never disclosed publicly.

6. Consequences of Failing Verification
Refusal to cooperate with reasonable verification requests, or submission of falsified records, may result in delayed payouts, rejected requests, temporary account freezes, or permanent suspension pending investigation.`,
  },
  {
    policyId: 'TP-GEN-009',
    order: 9,
    category: 'general',
    slug: 'account-suspension-and-termination-policy',
    title: 'Account Suspension and Termination Policy',
    summary: 'Explains grounds for temporary suspension or permanent termination, status effects on pending rewards, and appeal options.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['policy-enforcement-and-penalties', 'student-appeals-policy', 'account-verification-policy'],
    content: `1. Purpose
This policy defines how and why TASKPAY.COM may temporarily suspend or permanently terminate a student account, and outlines how pending tasks, rewards, and appeals are managed during restriction.

2. Grounds for Temporary Suspension
- Suspected duplicate accounts, shared credentials, or unauthorised third-party login activity.
- Repeated submission of plagiarised, blank, irrelevant, or low-quality tasks.
- Multiple flagged video sessions indicating seek-skipping, bots, or manipulation.
- Incomplete or conflicting payout verification information.
- Abusive or threatening language toward staff or reviewers.

3. Grounds for Permanent Termination
- Confirmed financial fraud, falsified payment claims, or wallet ledger tampering attempts.
- Confirmed academic misconduct involving examination cheating or impersonation.
- Serious cyber abuse, malware uploads, or attempts to compromise platform security.
- Systematic referral abuse or organised multi-account farming.
- Persistent failure to resolve prior compliance warnings.

4. Effect on Access, Submissions, and Withdrawals
While suspended, a student cannot submit new assignments, start new video campaigns, or submit new withdrawal requests. Pending reviews may be paused pending compliance evaluation. Legitimate, verified earnings unrelated to confirmed fraud may be evaluated during final account reconciliation.

5. Voluntary Account Closure
Students in good standing may request closure of their account through Support Tickets after settling any open tasks and eligible withdrawals. Financial ledger and audit records remain retained as required by the Data Retention and Deletion Policy.

6. Notice and Appeal Pathway
Except where urgent security containment or legal restriction prohibits disclosure, TASKPAY.COM will state the general reason for suspension. Students who believe a restriction was applied in error may submit a formal appeal via /appeal or a Support Ticket in accordance with the Student Appeals Policy.`,
  },
  {
    policyId: 'TP-GEN-010',
    order: 10,
    category: 'general',
    slug: 'user-responsibilities-policy',
    title: 'User Responsibilities Policy',
    summary: 'Details personal duties of students concerning accuracy, device security, lawful tax compliance, and responsible participation.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['terms-and-conditions', 'password-and-account-security-policy', 'incorrect-payment-details-policy'],
    content: `1. Overview
Maintaining a reliable, fair earning platform requires every student to uphold their personal obligations alongside TASKPAY.COM's operational controls.

2. Accuracy of Submitted Information
You are solely responsible for the accuracy of your registration profile, contact email, phone number, uploaded task files, support inquiries, and withdrawal destination details (such as M-Pesa phone number, Airtel Money number, or bank account details).

3. Account Security Duty
You must keep your password confidential, avoid reusing passwords from other websites, sign out on shared computers, and notify TASKPAY.COM immediately if you suspect unauthorised access. Actions taken from an authenticated account are treated as initiated by the account holder unless timely compromise is established.

4. Device and Connectivity Readiness
Students are responsible for obtaining lawful internet connectivity, functioning browsers, and compatible software required to view tasks, watch videos, and upload deliverables within configured limits.

5. Respecting Intellectual Property and Deadlines
You must ensure submitted work does not infringe third-party copyrights, trademarks, or confidentiality obligations, and submit deliverables prior to posted task deadlines.

6. Personal Tax and Legal Compliance
Where earnings received through TASKPAY.COM create tax reporting, licensing, or declaration obligations under Kenyan law or the laws of your country of residence, you are independently responsible for complying with those requirements. TASKPAY.COM does not provide personal tax or legal advice.

7. Prompt Communication
You are expected to check dashboard notifications and your registered email regularly for verification links, correction requests, payout updates, or material policy notices.`,
  },
  {
    policyId: 'TP-GEN-011',
    order: 11,
    category: 'general',
    slug: 'platform-access-and-availability-policy',
    title: 'Platform Access and Availability Policy',
    summary: 'Clarifies expected service availability, maintenance windows, browser compatibility, and non-guaranteed uptime conditions.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['service-interruptions-and-maintenance-policy', 'website-disclaimer', 'limitation-of-liability-policy'],
    content: `1. Purpose
This policy describes how access to TASKPAY.COM is provided, operational dependencies affecting uptime, and how temporary unavailability is handled.

2. Service Availability
TASKPAY.COM aims to keep the public site, Student Workplace, and earning modules reliably accessible; however, uninterrupted, error-free, or continuous uptime is not guaranteed. Availability may be affected by scheduled maintenance, security patching, cloud hosting outages, ISP disruptions, or force majeure events.

3. Feature Toggles and Controls
Administrators may temporarily pause new registrations, specific assignment categories, video campaigns, or withdrawal queues when necessary to safeguard platform accuracy, review capacity, or financial security.

4. Supported Access Methods
Access is designed for modern, updated desktop, tablet, and mobile web browsers with JavaScript and strictly necessary authentication storage enabled. Using heavily outdated browsers, aggressive ad/script blockers, or unstable VPN connections may disrupt video playback verification or file uploads.

5. Geographical and Legal Restrictions
Access is permitted only in jurisdictions where using the platform is lawful. TASKPAY.COM may restrict access from high-risk networks, anonymised proxy traffic, or jurisdictions presenting regulatory or fraud risks.

6. No Guarantee of Continuous Task Supply
Available assignments and video campaigns vary based on active campaign schedules and operational capacity. Account registration does not guarantee a constant volume of open tasks or minimum earning opportunities.

7. Maintenance Communication
When planned maintenance is expected to interrupt access significantly, TASKPAY.COM will endeavour to post an advance notice via dashboard notifications or official communication channels.`,
  },
  {
    policyId: 'TP-GEN-012',
    order: 12,
    category: 'general',
    slug: 'intellectual-property-and-copyright-policy',
    title: 'Intellectual Property and Copyright Policy',
    summary: 'Protects TASKPAY.COM brand assets, third-party task briefs, video campaign content, and defines ownership of submitted work.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['plagiarism-and-copyright-compliance-policy', 'terms-and-conditions', 'assignment-policy'],
    content: `1. Platform Branding and Software
All visual assets, logos, page designs, typography selections, source code, database structures, policy texts, interface layouts, and brand identifiers displayed on TASKPAY.COM are owned by or licensed to TASKPAY.COM and protected under applicable intellectual property laws. You may not copy, resell, scrape, mirror, or rebrand any portion of the platform without written permission.

2. Assignment Briefs and Reference Materials
Task instructions, datasets, and downloadable attachments provided inside assignments are licensed strictly for completing the designated task on TASKPAY.COM. Redistribution, public reposting, or commercial resale of task briefs is prohibited.

3. Video Campaign Content
Sponsored and educational videos made accessible through video campaigns remain the intellectual property of their respective creators, sponsors, or rights holders. Students may not download, rip, re-upload, modify, or redistribute campaign videos unless explicitly authorised.

4. Student Submissions
By submitting an assignment deliverable on TASKPAY.COM, you warrant that the work is original or appropriately cited and licensed, and that it does not infringe third-party rights. Upon approval and reward release, TASKPAY.COM receives a licence (or ownership where expressly specified in the task brief) to store, review, archive, and use the approved deliverable for its stated operational purpose.

5. Copyright Infringement Claims (Takedown Notice)
If you believe material hosted on TASKPAY.COM infringes your copyright, submit a written notice via /contact or the configured Support Email identifying: (a) the copyrighted work, (b) the exact location or reference on the platform, (c) your contact details, and (d) a good-faith statement of ownership or authority. Confirmed infringing content will be removed promptly and repeat infringers may lose account access.`,
  },
  {
    policyId: 'TP-GEN-013',
    order: 13,
    category: 'general',
    slug: 'website-disclaimer',
    title: 'Website Disclaimer',
    summary: 'States non-warranty notices, absence of financial/legal/academic guarantees, and responsibility for external third-party links.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['limitation-of-liability-policy', 'terms-and-conditions', 'third-party-services-policy'],
    content: `1. General Information Purpose
Content published on TASKPAY.COM—including guides, FAQs, task descriptions, video campaigns, and policy notices—is provided for general informational and operational purposes only. Nothing on this website constitutes legal, tax, financial, investment, or formal academic advice.

2. No Earnings Guarantee
TASKPAY.COM does not guarantee specific income levels, continuous task availability, instant approvals, or fixed payout outcomes. Actual earnings depend solely on the availability of open tasks and campaigns, successful compliance with requirements, verification checks, and authorised reviewer approval.

3. As-Is Provision
To the extent permitted by applicable law, the website and portal tools are provided on an "as is" and "as available" basis without express or implied warranties of uninterrupted availability, absolute error-free operation, or fitness for every individual purpose.

4. External Links and Third-Party Content
Certain video campaigns, educational references, or payment channels link to external websites or embedded third-party media not controlled by TASKPAY.COM. Linking to an external site does not imply endorsement of its security, accuracy, or privacy practices. Users access third-party destinations at their own discretion.

5. Legal Review Notice
Policies published inside the Legal & Policies Centre reflect operational standards intended for TASKPAY.COM and should be reviewed by a qualified Kenyan legal professional before relying on them for formal regulatory or commercial proceedings.`,
  },
  {
    policyId: 'TP-GEN-014',
    order: 14,
    category: 'general',
    slug: 'limitation-of-liability-policy',
    title: 'Limitation of Liability Policy',
    summary: 'Sets boundaries on recoverable losses, indirect damages, third-party outages, and user-caused errors within statutory limits.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['website-disclaimer', 'incorrect-payment-details-policy', 'service-interruptions-and-maintenance-policy', 'dispute-resolution-policy'],
    content: `1. Purpose and Legal Qualification
This policy clarifies the allocation of operational risk between TASKPAY.COM and its users. Nothing in this policy excludes or limits liability that cannot lawfully be excluded or limited under applicable laws of the Republic of Kenya. This clause is flagged for review by qualified Kenyan legal counsel.

2. Exclusion of Indirect and Consequential Losses
To the maximum extent permitted by law, TASKPAY.COM shall not be liable for indirect, incidental, punitive, or consequential losses—such as lost anticipated earnings, lost academic opportunities, missed personal deadlines, or reputational harm—arising from temporary downtime, task cancellations, rejected submissions, or delayed third-party payouts.

3. Third-Party Infrastructure and Payment Networks
TASKPAY.COM is not responsible for delays, outages, reversals, or errors caused solely by mobile network operators, banks, internet service providers, cloud hosting vendors, or external video hosting platforms outside its reasonable control.

4. User Error and Account Compromise
TASKPAY.COM is not liable for losses resulting from a student entering incorrect withdrawal account details, sharing login credentials, using compromised personal devices, or failing to safeguard email access.

5. Aggregate Financial Boundary
For any verified direct dispute concerning an approved platform transaction, any applicable remedy will generally be assessed by reference to the disputed approved ledger value recorded in TASKPAY.COM's authoritative database, subject to full investigation and applicable statutory consumer rights.`,
  },
  {
    policyId: 'TP-GEN-015',
    order: 15,
    category: 'general',
    slug: 'dispute-resolution-policy',
    title: 'Dispute Resolution Policy',
    summary: 'Structured process for resolving disagreements informally via support, escalating to formal administrative review, and legal options.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['complaint-handling-policy', 'student-appeals-policy', 'payment-disputes-policy', 'administrative-review-policy'],
    content: `1. Objective
TASKPAY.COM aims to resolve disagreements fairly, transparently, and efficiently through documented internal procedures before any external escalation becomes necessary.

2. Step 1 — Informal Support Resolution
Users must first submit the issue through the Student Support Centre (or /submit-complaint for visitors/locked accounts), providing full relevant details such as submission ID, campaign title, withdrawal reference, date, and supporting evidence. Support agents acknowledge inquiries and work with relevant operational teams to clarify facts.

3. Step 2 — Formal Administrative Review
If an issue remains unresolved after initial support review, the user may request escalation to an Administrator or Finance Officer (for payment matters) via /appeal. The reviewing authority evaluates authoritative database records, audit logs, uploaded attachments, and playback telemetry independently of the initial action where feasible.

4. Step 3 — External Mediation or Statutory Remedies
If internal review does not resolve a dispute, either party may seek independent mediation or pursue applicable statutory remedies before competent tribunals or courts in the Republic of Kenya, subject to formal jurisdiction review by qualified Kenyan legal counsel.

5. Good-Faith Participation
During an active dispute, users should refrain from opening duplicate accounts, filing abusive spam tickets, or initiating dishonest payment reversals. TASKPAY.COM will refrain from closing relevant audit records until the dispute is fully concluded.

6. Evidence and Record Authority
Resolution decisions rely on verifiable records—uploaded files, immutable wallet transactions, payment confirmation references, playback verification logs, and policy acceptance timestamps—rather than unverified screenshots alone.`,
  },
  {
    policyId: 'TP-GEN-016',
    order: 16,
    category: 'general',
    slug: 'changes-to-platform-policies',
    title: 'Changes to Platform Policies',
    summary: 'Explains how policies are updated, versioned, archived, announced, and when renewed student acceptance is required.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['terms-and-conditions', 'privacy-policy', 'official-communication-policy', 'audit-and-record-keeping-policy'],
    content: `1. Purpose
Digital platforms evolve over time to reflect new security risks, operational improvements, legal requirements, and user feedback. This policy explains how TASKPAY.COM updates, versions, and communicates policy revisions.

2. Authority to Amend
Only authorised Super Administrators or designated Administrators holding policy management permissions may draft, edit, publish, unpublish, or archive policies inside the Legal & Policies Management console. All revisions create permanent audit log entries.

3. Version Numbering and Revision History
Every published policy carries a Policy ID, version identifier (for example, 1.0, 1.1, or 2.0), effective date, and last updated date. Significant edits are preserved in the policy's internal version history so administrators can trace historical text accurately.

4. Minor vs. Material Changes
- Minor Clarifications (e.g., typo fixes, clearer wording, updated navigation links) take effect upon publication without requiring renewed acceptance.
- Material Changes (e.g., altering eligibility rules, reward verification standards, privacy processing, withdrawal conditions, or dispute obligations) will display updated effective dates and may trigger renewed acceptance notices.

5. Renewed Acceptance Requirement
When a required policy is updated with renewed acceptance enabled, affected students will be notified inside the Student Workplace and requested to review and explicitly confirm acceptance of the updated version. TASKPAY.COM never automatically marks a student as having accepted a revised policy.

6. Right to Discontinue Use
If you do not agree with a revised policy before its effective date, you may stop using earning features and request settlement of eligible verified balances and account closure through Support Tickets.`,
  },
];
