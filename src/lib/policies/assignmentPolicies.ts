import { DEFAULT_EFFECTIVE_DATE, DEFAULT_LAST_UPDATED, SeedPolicyDef } from '../policyTypes';

export const ASSIGNMENT_POLICIES: SeedPolicyDef[] = [
  {
    policyId: 'TP-ASN-017',
    order: 17,
    category: 'assignments',
    slug: 'assignment-policy',
    title: 'Assignment Policy',
    summary: 'Comprehensive framework governing published assignments, reservations, file submissions, reviews, integrity, and reward approval.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['digital-tasks-participation-policy', 'task-submission-policy', 'task-review-and-approval-policy', 'academic-integrity-policy', 'task-reward-and-compensation-policy'],
    content: `1. Introduction and Purpose
This Assignment Policy governs the complete lifecycle of approved assignments published on TASKPAY.COM, from browsing open task briefs to final reviewer approval and wallet credit release.

2. Permitted Assignment Categories
TASKPAY.COM only publishes approved digital tasks such as research assistance, data entry, document formatting, transcription, digital content tasks, surveys and research activities, and other authorised operational tasks. TASKPAY.COM does not authorise impersonation, plagiarism, examination cheating, or dishonest completion of assessed academic coursework on behalf of another person.

3. Publication Statuses
Only assignments marked Open accept student reservations and submissions. Tasks marked Draft, Paused, Closed, or Archived cannot be submitted for credit.

4. Workflow Progression
Every legitimate submission moves through clear statuses: Submitted, Under Review, and then either Correction Required, Approved, Rejected, or Paid. Students can monitor live status updates inside My Submissions in the Student Workplace.

5. Reward Conditions
Reward amounts displayed on an assignment brief represent the configured gross reward for an approved submission meeting every posted requirement. No reward is credited automatically upon upload; credits are issued exclusively by authorised reviewers using duplicate-safe wallet ledger records.

6. Student Obligations
- Read all task requirements and deadlines prior to reserving.
- Upload original, accurately formatted work within configured file size caps.
- Respond constructively to Correction Required requests.
- Never submit plagiarised, AI-spammed gibberish, blank files, or dishonest academic work.

7. Reviewer Responsibilities
Assignment Reviewers evaluate submissions objectively against published requirements, provide clear written feedback for corrections or rejections, and process reward approvals accurately.

8. Enforcement and Appeals
Violations of this policy may result in rejection without payment, temporary assignment restrictions, or account suspension. Students may contest disputed rejections through the Rejection and Appeal Policy.`,
  },
  {
    policyId: 'TP-ASN-018',
    order: 18,
    category: 'assignments',
    slug: 'digital-tasks-participation-policy',
    title: 'Digital Tasks Participation Policy',
    summary: 'Rules for participating responsibly in non-academic digital tasks such as data entry, transcription, formatting, and surveys.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['assignment-policy', 'quality-standards-policy', 'task-deadlines-and-extensions-policy'],
    content: `1. Scope
This policy governs participation in digital micro-tasks and structured project tasks listed in the TASKPAY.COM assignment marketplace.

2. Account Readiness
To participate in digital tasks, a student must maintain an active, verified account in good standing. Accounts marked Pending Approval or Suspended may browse public listings where visible but cannot reserve or submit deliverables.

3. Understanding Task Briefs
Each task brief lists its category, description, requirements, reward amount, currency, deadline (if applicable), and maximum submission capacity. Students must review all instructions independently before starting work to confirm they possess the skills and time required.

4. Accuracy and Completeness
Digital tasks—particularly data entry, transcription, and structured formatting—require high precision. Partially completed sheets, random guesses on surveys, or corrupted formatting fail quality standards and may be returned for correction or rejected.

5. Fair Access and Capacity
Where a task defines a maximum submission limit, slots are allocated fairly according to verified platform reservations and submission order. Students must not deploy automated scripts to claim or monitor slots ahead of others.

6. Confidentiality of Task Data
Some digital tasks include private datasets, audio recordings, or draft documents. Students must keep task inputs confidential, avoid uploading them to unauthorised public repositories, and delete local working copies once review is finalised if instructed.`,
  },
  {
    policyId: 'TP-ASN-019',
    order: 19,
    category: 'assignments',
    slug: 'task-application-and-reservation-policy',
    title: 'Task Application and Reservation Policy',
    summary: 'Rules controlling how students reserve available task slots, release unwanted slots, and avoid slot hoarding.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['assignment-policy', 'task-deadlines-and-extensions-policy', 'task-cancellation-policy'],
    content: `1. Purpose
Reservations allow students to indicate genuine intent to work on an open assignment while preventing unfair crowding of limited task capacity.

2. Reservation Statuses
A task reservation progresses through Reserved, Submitted, Released, or Expired. Simply reserving a task does not earn a reward and does not guarantee a payout if the task closes, expires, or fails quality review.

3. Responsible Reservation Conduct
- Reserve only tasks you genuinely intend to complete before the posted deadline.
- Avoid holding multiple simultaneous reservations you cannot finish to standard.
- If your schedule changes, release the reservation promptly so other eligible students may participate.

4. Reservation Expiry and Release
Where a task reaches its deadline, hits maximum approved capacity, or is paused/closed by administrators, unsubmitted reservations may expire or be released automatically or administratively.

5. Anti-Hoarding Enforcement
Patterns of repeatedly reserving and abandoning tasks may result in temporary restriction on reservation privileges or warning notices recorded on the account.

6. Submitting Reserved Tasks
When ready to deliver, submit your notes and required file attachment directly through the task detail page before the deadline. The reservation status transitions to Submitted once recorded.`,
  },
  {
    policyId: 'TP-ASN-020',
    order: 20,
    category: 'assignments',
    slug: 'task-submission-policy',
    title: 'Task Submission Policy',
    summary: 'Technical and formatting requirements for uploading valid task deliverables, permitted file types, and upload size limits.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['assignment-policy', 'quality-standards-policy', 'correction-and-resubmission-policy'],
    content: `1. Purpose
This policy specifies how students must package, describe, and upload assignment deliverables so reviewers can assess them accurately and securely.

2. Permitted File Formats and Size Limits
Allowed submission formats are PDF, DOC, DOCX, JPG, JPEG, and PNG (subject to MIME-type verification). Maximum file size is governed by the platform's configured upload limit (currently configurable in Platform Settings). Attempting to bypass extension filters or upload executable payloads is strictly prohibited.

3. Submission Notes
Students should include brief, clear notes summarising what was completed, any key assumptions, or references used. Notes must not contain external phishing links or abusive language.

4. Authenticity and Readability
- Ensure uploaded images are sharp, properly oriented, and legible.
- Verify documents open cleanly without password locks or file corruption before submitting.
- Confirm you uploaded the final draft, not a blank template or unrelated personal file.

5. Submission Confirmation
A submission is officially recorded only when it appears in My Submissions with status Submitted. Network drops during upload require refreshing and confirming the record exists before closing your browser.

6. Duplicate or Spam Submissions
Submitting identical files repeatedly across tasks or re-uploading unedited rejected work wastes review capacity and may result in rejection or account restriction.`,
  },
  {
    policyId: 'TP-ASN-021',
    order: 21,
    category: 'assignments',
    slug: 'task-review-and-approval-policy',
    title: 'Task Review and Approval Policy',
    summary: 'Standards applied by Assignment Reviewers when evaluating work, recording feedback, and authorising rewards.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['correction-and-resubmission-policy', 'rejection-and-appeal-policy', 'reward-approval-and-release-policy'],
    content: `1. Purpose
This policy ensures every student submission on TASKPAY.COM is evaluated consistently, impartially, and against documented standards.

2. Authorised Reviewers
Only verified staff members holding assignment review or administrative permissions may move submissions to Under Review, Correction Required, Approved, Rejected, or Paid. Students cannot self-approve or modify review statuses.

3. Evaluation Criteria
Reviewers assess submissions for:
- Complete adherence to the published task brief and requirements.
- Accuracy, clarity, formatting quality, and readability of uploaded files.
- Originality and compliance with academic integrity and copyright standards.
- Timely delivery prior to the posted deadline.

4. Possible Review Outcomes
- Correction Required: Core effort is valid but specific defects must be revised and resubmitted.
- Approved: Submission meets all requirements and is cleared for duplicate-safe wallet credit.
- Rejected: Submission fails fundamental criteria, misses requirements severely, violates policy, or shows plagiarism/dishonesty.
- Paid: Associated reward credit has been successfully posted to the student's wallet ledger.

5. Review Timing
Review turnaround depends on submission queue volume, task complexity, and integrity verification checks. TASKPAY.COM does not guarantee instant or fixed-hour approvals unless expressly configured for a specific campaign.

6. Audit Accountability
Every approval, correction request, rejection, and reward credit is linked to the reviewing staff member's identifier and timestamped permanently in audit records.`,
  },
  {
    policyId: 'TP-ASN-022',
    order: 22,
    category: 'assignments',
    slug: 'correction-and-resubmission-policy',
    title: 'Correction and Resubmission Policy',
    summary: 'Procedure for revising deliverables marked Correction Required and limits on repeated inadequate resubmissions.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['task-review-and-approval-policy', 'rejection-and-appeal-policy', 'quality-standards-policy'],
    content: `1. Purpose
The Correction Required status gives students a fair opportunity to fix minor omissions, formatting issues, or unclear sections without losing their work entirely.

2. Eligibility to Resubmit
Only submissions explicitly marked Correction Required by an authorised reviewer may be updated and resubmitted by the owning student. Approved, Paid, or finally Rejected submissions cannot be overwritten.

3. Reviewing Feedback Carefully
Students must read the reviewer's feedback message carefully and resolve every requested adjustment before re-uploading. Replacing a file without addressing the stated defect may lead directly to rejection.

4. Resubmission Scope
During resubmission, students may update their notes and attach a corrected file. Reward amounts, student identity, and assignment references remain locked and cannot be altered by the student.

5. Review Upon Resubmission
Once resubmitted, the status returns to Submitted for reassessment. Resubmission does not automatically guarantee approval; the revised deliverable must meet full quality standards.

6. Repeated Failures
If a task remains materially incomplete or inaccurate after reasonable correction opportunity, the reviewer may close it with status Rejected and record the final reason.`,
  },
  {
    policyId: 'TP-ASN-023',
    order: 23,
    category: 'assignments',
    slug: 'rejection-and-appeal-policy',
    title: 'Rejection and Appeal Policy',
    summary: 'Explains valid grounds for submission rejection and how students can submit a respectful, evidence-backed appeal.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['task-review-and-approval-policy', 'student-appeals-policy', 'administrative-review-policy'],
    content: `1. Common Grounds for Rejection
A submission may be rejected if it:
- Fails to answer or complete the core task requirements.
- Is blank, unreadable, corrupted, password-protected, or in the wrong format.
- Contains plagiarised, fabricated, or copied content from external sources without proper attribution or original work.
- Violates the Academic Integrity Policy or Prohibited Academic Misconduct Policy.
- Misses the published deadline without an approved extension.

2. Right to Understand the Decision
Reviewers provide concise written feedback explaining the basis for rejection whenever practical so students understand what went wrong and how to improve future tasks.

3. Submitting an Appeal
If you believe a rejection resulted from an objective misunderstanding, technical display issue, or misapplied requirement, submit an appeal via Support Tickets or /appeal. Include:
- Assignment title and submission reference.
- Specific requirement you believe was satisfied.
- Factual, polite explanation supporting your request for secondary review.

4. Independent Review Process
Where feasible, an Administrator or senior reviewer re-examines the original task brief, uploaded file, and feedback record. Note that submitting an appeal does not guarantee reversal; decisions remain final once formally reviewed unless material new evidence emerges.

5. Conduct During Appeals
Aggressive threats, spam appeals, or reposting identical rejected tasks across new tickets will not expedite review and may result in support restriction.`,
  },
  {
    policyId: 'TP-ASN-024',
    order: 24,
    category: 'assignments',
    slug: 'task-deadlines-and-extensions-policy',
    title: 'Task Deadlines and Extensions Policy',
    summary: 'Governs assignment cut-off times, late submissions, timezone clarity, and discretionary administrator extensions.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['task-application-and-reservation-policy', 'task-cancellation-policy', 'assignment-policy'],
    content: `1. Importance of Deadlines
Assignments often support time-sensitive operational schedules. Students must observe posted deadlines shown on the task listing and detail screen before reserving work.

2. Tracking Time Zones
Displayed dates and times follow standard browser or ISO date formats. Students should submit comfortably ahead of the posted deadline to allow time for slow internet speeds, file verification, or browser retries.

3. Late Submissions
Once a deadline has passed or an assignment status moves to Closed, new submissions are generally blocked or flagged as late. Late work may be rejected without reward at the reviewer's discretion.

4. Requesting an Extension
Extensions are not automatic or guaranteed. If exceptional circumstances arise (such as verified platform downtime during the final hour before cut-off), submit a Support Ticket before the deadline explaining the situation. Administrators may extend a task deadline where operationally feasible.

5. Platform Outage Consideration
Where a verified TASKPAY.COM outage prevents timely submission across affected users, administrators may extend deadlines or pause expiry for impacted tasks.`,
  },
  {
    policyId: 'TP-ASN-025',
    order: 25,
    category: 'assignments',
    slug: 'quality-standards-policy',
    title: 'Quality Standards Policy',
    summary: 'Minimum accuracy, formatting, clarity, originality, and completeness benchmarks expected across all task categories.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['assignment-policy', 'task-review-and-approval-policy', 'plagiarism-and-copyright-compliance-policy'],
    content: `1. Commitment to High Quality
TASKPAY.COM rewards careful, accurate, and original effort. Meeting minimum quality standards protects platform credibility and keeps worthwhile tasks available for all students.

2. Core Quality Benchmarks
- Completeness: Every numbered instruction, section, row, or prompt requirement must be addressed.
- Accuracy: Data entries, transcriptions, calculations, and citations must be double-checked and factually accurate.
- Formatting & Presentation: Deliverables must be cleanly structured, legible, properly labelled, and free of avoidable typographical errors.
- Originality: Explanations and summaries must be written in your own words unless exact quotation is expressly requested and attributed.
- Relevance: Uploads must strictly match the task topic—no filler text, padded paragraphs, or unrelated attachments.

3. Automated and Manual Quality Checks
Reviewers may cross-check consistency, formatting structure, originality indicators, and time plausibility against task complexity.

4. Continuous Improvement
Repeated minor errors may result in Correction Required guidance. Persistent submission of careless, rushed, or substandard work may lead to lower priority in assignment review or temporary restriction from task participation.`,
  },
  {
    policyId: 'TP-ASN-026',
    order: 26,
    category: 'assignments',
    slug: 'academic-integrity-policy',
    title: 'Academic Integrity Policy',
    summary: 'Reaffirms TASKPAY.COM prohibition against exam cheating, impersonation, plagiarism, and dishonest coursework completion.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    requiresReacceptance: true,
    relatedSlugs: ['prohibited-academic-misconduct-policy', 'plagiarism-and-copyright-compliance-policy', 'student-guidelines', 'account-suspension-and-termination-policy'],
    content: `1. Core Principle of Academic Integrity
TASKPAY.COM strictly upholds honesty, originality, and ethical conduct. TASKPAY.COM does NOT authorise, facilitate, promote, or compensate impersonation, plagiarism, examination cheating, or dishonest completion of assessed academic work on behalf of another person.

2. Distinction Between Permitted Support and Misconduct
- Permitted: Authorised digital tasks, research assistance summaries, data structuring, transcription, document formatting, and non-deceptive educational activities published openly on TASKPAY.COM.
- Prohibited: Taking live exams or quizzes for another individual, ghostwriting graded university/school assessments meant to be submitted falsely as another student's work, fabricating experimental or survey data, or falsifying citations.

3. Student Honesty Declaration
By submitting any task on TASKPAY.COM, you declare that your deliverable represents truthful, honest work created in compliance with this policy and applicable institutional ethics rules.

4. Zero Tolerance for Impersonation
Using someone else's name, student ID, login credentials, or identity to complete tasks, take tests, or submit coursework is a severe violation leading to immediate account suspension and potential permanent termination.

5. Reporting Academic Misconduct Concerns
If you believe a published task brief, message, or submission involves prohibited academic misconduct or exam cheating, report it immediately via /report-problem so administrators can remove the content and investigate promptly.

6. Enforcement Consequences
Confirmed academic integrity breaches result in immediate rejection of affected work, forfeiture of unapproved associated rewards, suspension or permanent termination of account access, and audit logging of the breach.`,
  },
  {
    policyId: 'TP-ASN-027',
    order: 27,
    category: 'assignments',
    slug: 'prohibited-academic-misconduct-policy',
    title: 'Prohibited Academic Misconduct Policy',
    summary: 'Enumerates strictly banned forms of academic dishonesty, contract cheating, data fabrication, and enforcement actions.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['academic-integrity-policy', 'plagiarism-and-copyright-compliance-policy', 'policy-enforcement-and-penalties'],
    content: `1. Purpose
This policy explicitly catalogues prohibited academic misconduct behaviours to eliminate ambiguity for students, reviewers, and administrators.

2. Expressly Prohibited Acts
- Examination Cheating: Accessing, solving, sharing, or submitting answers to active exams, proctored quizzes, or timed assessments on behalf of another person.
- Impersonation and Contract Cheating: Submitting graded coursework, theses, dissertations, or school assignments designed to deceive an educational institution regarding true authorship.
- Data Fabrication & Falsification: Inventing survey responses, altering research findings, or forging laboratory/statistical results.
- Citation Fraud: Inserting fake authors, non-existent URLs, fabricated DOIs, or misrepresented quotations.
- Unauthorised Collaboration: Sharing restricted task deliverables publicly so multiple accounts copy the same submission.

3. Reviewer Detection and Escalation
Reviewers who detect indicators of prohibited misconduct—such as exam question screenshots with institutional watermarks, forged references, or duplicated submissions across accounts—must hold approval immediately and escalate the submission to Administrators.

4. Disciplinary Outcomes
Depending on severity and recurrence, confirmed violations trigger:
- Immediate rejection of the submission without reward.
- Formal compliance warning or temporary task restriction.
- Permanent termination of account access for severe or repeated misconduct.

5. Preserving Evidence
Audit logs and flagged submission records involved in misconduct investigations are preserved securely to support appeals and protect platform integrity.`,
  },
  {
    policyId: 'TP-ASN-028',
    order: 28,
    category: 'assignments',
    slug: 'plagiarism-and-copyright-compliance-policy',
    title: 'Plagiarism and Copyright Compliance Policy',
    summary: 'Prohibits copying unattributed work, spinning third-party content, or violating copyright in uploaded task deliverables.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['intellectual-property-and-copyright-policy', 'academic-integrity-policy', 'quality-standards-policy'],
    content: `1. Purpose
This policy protects original authorship and ensures all assignments delivered through TASKPAY.COM comply with copyright standards and anti-plagiarism expectations.

2. Definition of Plagiarism
Plagiarism means presenting another person's words, research, images, datasets, templates, or ideas as your own original work without proper acknowledgement, quotation, or citation. It includes:
- Copy-pasting directly from websites, textbooks, or PDFs without attribution.
- Paraphrasing closely without crediting the original source.
- Using automated text spinners to disguise copied passages.
- Re-submitting another student's deliverable or publicly sold content.

3. Copyright Respect in Uploaded Files
Only include images, graphics, tables, or excerpts that you created yourself, that are properly licensed/public domain, or that are explicitly permitted under the task brief with clear source credits.

4. Handling Suspected Plagiarism
Reviewers may inspect unusual phrasing, inconsistent formatting styles, metadata mismatches, or identical text blocks across multiple submissions. Submissions raising reasonable plagiarism concerns may be paused for verification, returned for original rewriting, or rejected.

5. Consequences for Violations
First minor attribution omissions may receive a Correction Required notice instructing proper citation. Deliberate copying, spun text, or repeated copyright violations result in immediate rejection without reward and potential suspension under the Policy Enforcement and Penalties policy.`,
  },
  {
    policyId: 'TP-ASN-029',
    order: 29,
    category: 'assignments',
    slug: 'task-cancellation-policy',
    title: 'Task Cancellation Policy',
    summary: 'Explains when published assignments may be paused, closed, or cancelled and how active submissions are handled fairly.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['assignment-policy', 'task-application-and-reservation-policy', 'task-reward-and-compensation-policy'],
    content: `1. Authority to Pause or Cancel Tasks
Administrators may pause, close, or archive an assignment at any time when:
- Maximum approved submission capacity has been reached.
- Task requirements contained an error or policy compliance conflict.
- The underlying operational need or external request is withdrawn.
- Suspected academic misconduct or fraud concerns are discovered inside the brief.

2. Impact on Open Reservations
Unsubmitted reservations for a cancelled task are released automatically without penalty to the student's account standing.

3. Impact on Already-Submitted Work
If a task is paused or closed for capacity or administrative changes after a student validly submitted work prior to closure, reviewers will endeavour to assess eligible submissions in accordance with task requirements unless the task itself was cancelled due to legal/academic misconduct violations.

4. Communication
Where practical, affected students receive a dashboard notification explaining the task status change.

5. No Guaranteed Future Compensation
Cancellation of an unsubmitted or unapproved task does not entitle students to speculative compensation for unfinished work.`,
  },
  {
    policyId: 'TP-ASN-030',
    order: 30,
    category: 'assignments',
    slug: 'task-reward-and-compensation-policy',
    title: 'Task Reward and Compensation Policy',
    summary: 'Defines how assignment reward values are displayed, approved, credited without duplication, and adjusted when necessary.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['earnings-calculation-policy', 'pending-rewards-policy', 'reward-approval-and-release-policy', 'wallet-management-policy'],
    content: `1. Reward Display and Currency
Each published assignment displays its configured reward amount and currency (default currency configurable in Platform Settings, currently KES). Reward rates are fixed at the time the task brief is published unless formally amended before submission.

2. No Automatic Credit on Upload
Submitting or reserving an assignment does NOT create an immediately withdrawable balance. Reward value becomes eligible for wallet credit ONLY after an authorised reviewer approves the submission.

3. Duplicate-Safe Ledger Crediting
Each approved submission can be credited strictly once. TASKPAY.COM records a unique transaction reference linking the wallet credit directly to the approved submission ID to prevent accidental double-crediting.

4. Distinction Between Pending and Credited Rewards
- Submitted / Under Review / Correction Required: Pending evaluation; NOT part of your available wallet balance.
- Approved / Paid (with transaction reference): Released to your available wallet balance and visible in your Wallet Ledger.
- Rejected: No reward credited.

5. Reversals for Fraud or Error
If a reward is later discovered to have been credited due to a verified technical error, duplicate processing, or concealed policy violation (such as confirmed plagiarism or impersonation), administrators may record a documented balancing adjustment on the immutable ledger with written notice.

6. No Guaranteed Minimum Earnings
Task reward compensation strictly reflects approved work completed; TASKPAY.COM does not provide salaries, retainers, or guaranteed weekly payouts.`,
  },
];
