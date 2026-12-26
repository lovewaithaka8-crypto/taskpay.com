import { DEFAULT_EFFECTIVE_DATE, DEFAULT_LAST_UPDATED, SeedPolicyDef } from '../policyTypes';

export const VIDEO_POLICIES: SeedPolicyDef[] = [
  {
    policyId: 'TP-VID-031',
    order: 31,
    category: 'videos',
    slug: 'video-watching-policy',
    title: 'Video Watching Policy',
    summary: 'Master policy explaining how sponsored and educational video campaigns work, verification requirements, and reward eligibility.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['video-verification-policy', 'video-completion-requirements', 'video-reward-eligibility-policy', 'duplicate-views-and-fraud-prevention-policy'],
    content: `1. Introduction and Purpose
This Video Watching Policy governs student participation in sponsored and educational video campaigns offered on TASKPAY.COM. Simply opening a video link, loading a page, or leaving a player idle in a background tab does NOT automatically guarantee payment.

2. Reward Condition
Video campaign rewards are earned strictly when all configured viewing, engagement, and verification requirements are successfully satisfied and the completion record receives authorised approval.

3. Supported Video Source Types
- Direct Video Campaigns: Track real playback progress, watched duration, tab focus, and seek-skip signals directly inside the platform player.
- YouTube Embedded Campaigns: Use supported player tracking for active viewing duration and interaction signals where available.
- External Link Campaigns: Clearly marked as requiring manual review because external websites cannot always provide automated playback telemetry to TASKPAY.COM.

4. Student Obligations
- Keep your viewing session active and watch genuinely without attempting to fast-forward past required segments.
- Do not open multiple simultaneous tabs or accounts to run the same campaign.
- Never use bots, browser extensions, playback-speed cheats, or automated refresh tools.

5. Status Progression
Completed viewing attempts are submitted as Pending Review before moving to Approved, Paid, or Rejected based on verification logs and reviewer assessment.

6. Enforcement
Abnormal telemetry, duplicate completion attempts, or suspected automation will flag the session for rejection and may result in account warnings or suspension.`,
  },
  {
    policyId: 'TP-VID-032',
    order: 32,
    category: 'videos',
    slug: 'video-campaign-participation-policy',
    title: 'Video Campaign Participation Policy',
    summary: 'Eligibility, campaign scheduling, participant caps, and responsible participation conditions for video campaigns.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['video-watching-policy', 'video-campaign-cancellation-policy', 'student-guidelines'],
    content: `1. Eligibility to Participate
Active, verified students whose accounts are in good standing may browse and join active video campaigns while slots remain open. Accounts marked Suspended cannot start new viewing sessions.

2. Campaign Availability and Caps
Each video campaign may configure a start date, end date, and maximum participant limit. Participation is only permitted while campaign status is Active and capacity remains available.

3. One Genuine Completion Per Campaign
Unless a campaign expressly states otherwise, each eligible student may submit strictly one genuine completion claim per campaign. Repeated attempts from duplicate accounts are strictly prohibited.

4. Device and Browser Expectations
Students should participate using a compatible modern browser with JavaScript enabled, adequate bandwidth, and normal playback speed. Aggressive privacy or script-blocking extensions may block legitimate playback heartbeats and prevent completion verification.

5. Respecting Campaign Content
Campaign videos may be educational, informational, or sponsored promotional materials. Students must not redistribute, deface, or falsely represent campaign content outside TASKPAY.COM.`,
  },
  {
    policyId: 'TP-VID-033',
    order: 33,
    category: 'videos',
    slug: 'video-completion-requirements',
    title: 'Video Completion Requirements',
    summary: 'Details required watch duration, continuous active viewing, heartbeat tracking, and submission confirmation steps.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['video-verification-policy', 'video-playback-and-engagement-policy', 'video-reward-eligibility-policy'],
    content: `1. Required Watch Duration
Every campaign defines a configurable Required Watch Duration (measured in seconds) displayed clearly before you begin. Reaching less than the required duration will not unlock a valid completion submission.

2. Genuine Continuous Playback
Opening the video link alone does not satisfy completion requirements. Watch time accumulates only while playback tracking records active viewing progress toward the configured threshold.

3. Tab Focus and Active Session Expectations
Sessions monitor focus changes (tab blur counts) and abnormal interruptions. Frequently switching away from the video player, minimizing the window to run unrelated apps, or attempting to play silently in hidden background tabs may trigger a flagged review.

4. Avoiding Seek-Skipping
Jumping forward on the timeline to bypass required content triggers seek-skip detection flags and can disqualify the session from automated or manual approval.

5. Submitting Completion
Once the session satisfies the required duration, the student submits the completion record for validation. The submission enters Pending Review status—it is not automatically credited until verified and approved.`,
  },
  {
    policyId: 'TP-VID-034',
    order: 34,
    category: 'videos',
    slug: 'video-reward-eligibility-policy',
    title: 'Video Reward Eligibility Policy',
    summary: 'Clarifies exact conditions separating eligible verified views from ineligible link clicks or incomplete sessions.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['video-watching-policy', 'video-reward-approval-policy', 'duplicate-views-and-fraud-prevention-policy'],
    content: `1. Core Rule — No Guarantee for Link Opening
Opening, clicking, bookmarking, or briefly loading a video URL does NOT qualify for a reward. Payment eligibility exists solely when verified viewing requirements are satisfied and confirmed by an authorised reviewer.

2. Mandatory Eligibility Criteria
- Registered, verified student account in Active standing (not suspended or pending review restrictions).
- Campaign is Active and within its configured schedule and participant limit.
- Watched seconds meet or exceed the campaign's required watch duration.
- Session is linked to a genuine single user viewing record without duplicate completion claims.
- Telemetry shows no unresolved manipulation flags (such as bots, scripted heartbeats, or severe seek-skipping).

3. Disqualifying Factors
- Incomplete watch duration caused by closing the tab early or losing session state.
- Attempting to claim a reward multiple times for the same campaign.
- Using proxy/bot farms, automation scripts, or shared multi-user accounts.
- External link visits lacking verifiable evidence where manual review cannot confirm completion.

4. Conditional Nature of Rewards
Displayed reward figures indicate the configured amount payable upon approval—not an unconditional entitlement upon pressing play.`,
  },
  {
    policyId: 'TP-VID-035',
    order: 35,
    category: 'videos',
    slug: 'video-verification-policy',
    title: 'Video Verification Policy',
    summary: 'Explains the three verification modes (playback-verified, timer-assisted, manual review) and transparent signal recording.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['video-playback-and-engagement-policy', 'video-reward-approval-policy', 'suspicious-activity-and-account-abuse-policy'],
    content: `1. Purpose of Verification
Verification protects advertisers, educators, and genuine students by ensuring rewards are paid strictly for authentic viewing rather than fake clicks or automated scripts.

2. Verification Modes Configured Per Campaign
- Playback Verified: Used for supported players (such as direct video streams) where real playback progress, watched seconds, seek-skip attempts, and tab focus events are recorded directly during the session.
- Timer Assisted: Used when full playback API hooks are restricted but session duration, heartbeats, and focus monitoring track engagement.
- Manual Review: Used primarily for external video links outside TASKPAY.COM's direct player control. External links are clearly labelled and are never misrepresented as playback-verified.

3. Telemetry Signals Collected
Verification records may store campaign ID, session ID, watched seconds, required duration, tab blur counts, seek-skip indicators, playback method, start timestamp, and last heartbeat timestamp.

4. Flagging Thresholds
Sessions showing unusual combinations—such as excessive tab blurs, seek-skip detections, mismatched elapsed time, or impossible simultaneous sessions—are automatically flagged for closer reviewer scrutiny.

5. Privacy Assurance
Verification telemetry focuses strictly on viewing session integrity inside TASKPAY.COM and never captures webcam feeds, microphones, or unrelated private browsing history.`,
  },
  {
    policyId: 'TP-VID-036',
    order: 36,
    category: 'videos',
    slug: 'video-playback-and-engagement-policy',
    title: 'Video Playback and Engagement Policy',
    summary: 'Behavioral standards for genuine video viewing, avoiding manipulation, and managing connectivity interruptions fairly.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['video-verification-policy', 'video-completion-requirements', 'acceptable-use-policy'],
    content: `1. Authentic Engagement Expectation
Students participating in video campaigns agree to play content genuinely at normal viewing speed and remain attentive during the required viewing window.

2. Prohibited Playback Manipulation
- Manipulating browser developer tools, JavaScript timers, or network requests to fake watched seconds.
- Accelerating playback speed through third-party extensions to shorten required watch time artificially.
- Muting and hiding players behind multiple background tabs solely to farm credits.
- Sharing automated clicker scripts or bypass instructions with other users.

3. Legitimate Technical Interruptions
Brief buffering, temporary internet drops, or accidental screen lock on mobile devices may pause playback. Where feasible, resume playback naturally so the session captures the full required duration. If a session expires or fails to sync, restart cleanly rather than submitting incomplete data.

4. Focus Discipline
Close unnecessary pop-ups and remain on the active campaign tab until the viewing requirement shows complete and you submit your completion claim.`,
  },
  {
    policyId: 'TP-VID-037',
    order: 37,
    category: 'videos',
    slug: 'duplicate-views-and-fraud-prevention-policy',
    title: 'Duplicate Views and Fraud Prevention Policy',
    summary: 'Anti-fraud rules preventing repeated view farming, multi-account replay abuse, and automated reward draining.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['suspicious-activity-and-account-abuse-policy', 'financial-fraud-prevention-policy', 'account-suspension-and-termination-policy'],
    content: `1. Zero Tolerance for View Farming
TASKPAY.COM enforces strict duplicate-view prevention to safeguard campaign budgets and reward honest students fairly.

2. What Constitutes Duplicate or Fraudulent Views
- Submitting multiple completion records for the same campaign using one or more accounts.
- Coordinating with others to rotate logins across devices to generate artificial view counts.
- Running scripted browser sessions, emulators, or bots to replay campaigns continuously.
- Exploiting technical glitches to submit completion claims without completing playback.

3. Detection and Prevention Controls
Each completion record binds strictly to a unique campaign ID, verified session ID, and student ID. Reviewers inspect flagged sessions, abnormal blur patterns, seek-skip flags, and duplicate account links before authorising wallet credits.

4. Consequences
Confirmed duplicate or fraudulent completions are rejected immediately with zero reward. Repeat or organised abuse triggers account suspension, permanent termination, and forfeiture of fraudulent unapproved balances.`,
  },
  {
    policyId: 'TP-VID-038',
    order: 38,
    category: 'videos',
    slug: 'suspicious-activity-and-account-abuse-policy',
    title: 'Suspicious Activity and Account Abuse Policy',
    summary: 'Describes automated/manual risk flags, temporary review holds, and user clarification steps during abuse investigations.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['duplicate-views-and-fraud-prevention-policy', 'policy-enforcement-and-penalties', 'student-appeals-policy'],
    content: `1. Purpose
This policy explains how TASKPAY.COM detects, evaluates, and resolves suspicious activity across video viewing and related earning accounts.

2. Examples of Suspicious Indicators
- Repeated seek-skip detections across multiple campaigns.
- Unusually high tab-blur counts combined with rapid back-to-back completions.
- Impossible completion times relative to video length.
- Overlapping active sessions targeting multiple video campaigns simultaneously.
- Sudden switches in account profile or payout details linked to flagged referral or task activity.

3. Protective Hold Procedure
When suspicious activity is flagged, the affected completion remains in Pending Review and wallet crediting is paused pending human assessment by an authorised Video Reviewer or Administrator. A flag alone is not a final finding of guilt.

4. Fair Review Opportunity
Students whose sessions were flagged due to legitimate network errors or mobile switching may explain the circumstances politely via Support Tickets or /appeal. Reviewers evaluate full session records before issuing a final decision.

5. Abuse Escalation
Where deliberate abuse is confirmed across multiple events, the account may face progressive sanctions ranging from formal warnings and reward rejections to full account suspension.`,
  },
  {
    policyId: 'TP-VID-039',
    order: 39,
    category: 'videos',
    slug: 'video-campaign-cancellation-policy',
    title: 'Video Campaign Cancellation Policy',
    summary: 'Rules governing paused, expired, or cancelled video campaigns and treatment of in-progress vs. submitted sessions.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['video-campaign-participation-policy', 'video-reward-approval-policy', 'platform-access-and-availability-policy'],
    content: `1. Authority to Pause or Close Campaigns
Administrators and authorised video managers may pause, close, or cancel a video campaign when:
- Maximum participant capacity is filled.
- The campaign's scheduled end date is reached.
- The source video URL becomes broken, unavailable, or violates platform safety/copyright standards.
- Fraudulent activity compromises the campaign's verification integrity.

2. Effect on In-Progress Sessions
Uncompleted sessions belonging to a paused or closed campaign may expire and become ineligible for new completion submissions. Opening a video before closure does not guarantee payout if completion requirements were not met while active.

3. Effect on Already-Submitted Completions
Legitimate completion records submitted while the campaign was active remain eligible for standard verification review unless the campaign was terminated for unlawful content or confirmed fraud.

4. Restoring or Updating Campaigns
Where a video link failed due to a harmless technical error, administrators may repair the URL and reopen the campaign without penalty to affected students.`,
  },
  {
    policyId: 'TP-VID-040',
    order: 40,
    category: 'videos',
    slug: 'video-reward-approval-policy',
    title: 'Video Reward Approval Policy',
    summary: 'Final verification, duplicate-safe crediting, reviewer notes, and rejection procedures for video completion rewards.',
    effectiveDate: DEFAULT_EFFECTIVE_DATE,
    lastUpdated: DEFAULT_LAST_UPDATED,
    version: '1.0',
    relatedSlugs: ['video-reward-eligibility-policy', 'pending-rewards-policy', 'reward-approval-and-release-policy'],
    content: `1. Purpose
This policy documents the final approval gate before any video campaign reward enters a student's available wallet balance.

2. No Automatic Payout Upon Video End
Reaching the end of a video player or clicking Submit Completion places your record into Pending Review status. No funds are available for withdrawal until an authorised Video Reviewer or Finance Officer approves the completion.

3. Reviewer Verification Checklist
Before clicking Approve, reviewers confirm:
- Valid watched duration met or exceeded required seconds.
- No unresolved duplicate completion for the same student and campaign.
- Verification telemetry matches campaign verification mode.
- Account is active and not under a fraud freeze.

4. Duplicate-Safe Crediting
Upon approval, a single immutable transaction entry is posted to the student's wallet ledger referencing the completion ID, preventing accidental duplicate payment. The completion record updates to Approved / Paid with the reviewer ID and timestamp.

5. Rejection Handling
If a completion fails verification, the reviewer records status Rejected along with concise notes (for example, insufficient verified watch time or seek-skip violation). Disputed rejections may be appealed under the Student Appeals Policy.`,
  },
];
