// Shared TypeScript interfaces for Reviews, Complaints, and the TASKPAY Video Assessment System

export type ReviewStatus = 'pending' | 'approved' | 'hidden' | 'rejected';

export interface ClientReview {
  id: string; // Equals clientUid to prevent duplicate reviews
  clientId: string;
  authorName: string;
  authorPhotoUrl?: string;
  rating: number; // 1..5
  reviewText: string;
  status: ReviewStatus;
  moderationNote?: string;
  moderatedBy?: string;
  moderatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewPlatformSettings {
  reviewsVisible: boolean;
  showRatingSummary: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_REVIEW_SETTINGS: ReviewPlatformSettings = {
  reviewsVisible: true,
  showRatingSummary: true,
};

export type ComplaintStatus =
  | 'new'
  | 'under_review'
  | 'awaiting_client_response'
  | 'escalated'
  | 'resolved'
  | 'closed';

export const DEFAULT_COMPLAINT_CATEGORIES = [
  'Payment issues',
  'Withdrawal problems',
  'Premium or activation issues',
  'Account access',
  'Task-related problems',
  'Technical problems',
  'Other',
] as const;

export interface ComplaintPlatformSettings {
  categories: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface ClientComplaint {
  id: string;
  reference: string; // e.g. TP-CMP-XXXXXX
  clientId: string;
  clientName: string;
  clientEmail: string;
  category: string;
  subject: string;
  details: string;
  relatedReference?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  status: ComplaintStatus;
  assignedToId?: string;
  assignedToName?: string;
  escalatedBy?: string;
  escalatedAt?: string;
  resolutionSummary?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintMessage {
  id: string;
  complaintId: string;
  clientId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  body: string;
  isInternal: boolean; // Internal staff notes are strictly isolated from clients
  attachmentUrl?: string;
  attachmentName?: string;
  createdAt: string;
}

export interface ComplaintActivity {
  id: string;
  complaintId: string;
  clientId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  details: string;
  createdAt: string;
}

// ------------------------------------------------------------------
// Video Assessment System Types
// ------------------------------------------------------------------

export type AssessmentQuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'multiple_answer'
  | 'short_answer';

export interface VideoAssessmentQuestion {
  id: string;
  taskId: string;
  prompt: string;
  type: AssessmentQuestionType;
  checkpointSeconds: number; // Playback second when video pauses for this question
  options: string[];
  correctAnswers: string[]; // Option values or expected keywords for grading reference
  points: number;
  order: number;
  required: boolean;
}

export type VideoAssessmentTaskStatus = 'draft' | 'active' | 'paused' | 'closed';

export interface VideoAssessmentTask {
  id: string;
  reference: string; // e.g. TP-VA-XXXXXX
  title: string;
  description: string;
  instructions: string;
  sourceType: 'direct_video' | 'youtube';
  videoUrl: string;
  durationSeconds: number;
  checkpointsEnabled: boolean; // Auto-enabled when durationSeconds > 1200
  checkpointIntervalSeconds: number; // 120 (2m), 180 (3m), or custom
  maxAttempts: number;
  minInitialScore: number; // Default 65
  minReviewScore: number; // Default 75
  availableFrom?: string;
  availableUntil?: string;
  eligibleGroup: 'all_active' | 'selected_clients';
  assignedClientIds: string[];
  rewardAmount: number;
  currency: string;
  completionRequirements: string;
  allowTypedSignature: boolean;
  questions: VideoAssessmentQuestion[];
  status: VideoAssessmentTaskStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type VideoAssessmentSubmissionStatus =
  | 'available'
  | 'watching'
  | 'assessment_in_progress'
  | 'assessment_failed'
  | 'awaiting_review'
  | 'corrections_required'
  | 'approved'
  | 'awaiting_signature'
  | 'completed';

export interface CheckpointAnswerRecord {
  questionId: string;
  checkpointSeconds: number;
  prompt: string;
  type: AssessmentQuestionType;
  submittedAnswers: string[];
  writtenAnswer?: string;
  isAutoGraded: boolean;
  isCorrect?: boolean;
  earnedPoints: number;
  maxPoints: number;
  submittedAt: string;
}

export interface VideoAssessmentSubmission {
  id: string;
  reference: string; // e.g. TP-VAS-XXXXXX
  taskId: string;
  taskTitle: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  attemptNumber: number;
  durationSeconds: number;
  elapsedActiveSeconds: number; // Only incremented while video is actively playing
  lastCheckpointSeconds: number;
  maxPlaybackReachedSeconds: number;
  tabBlurCount: number;
  seekSkipCount: number;
  suspiciousActivity: boolean;
  suspiciousReasons: string[];
  answers: CheckpointAnswerRecord[];
  questionsAnsweredCount: number;
  totalQuestionsCount: number;
  initialScore: number | null; // 0..100 percentage
  initialPassed: boolean;
  status: VideoAssessmentSubmissionStatus;
  assignedReviewerId?: string;
  assignedReviewerName?: string;
  reviewerId?: string;
  reviewerName?: string;
  reviewScore?: number | null; // 0..100 percentage (must be >= minReviewScore 75%)
  reviewComments?: string;
  reviewDecision?: 'approve' | 'reject' | 'request_corrections';
  adminOverride?: boolean;
  adminOverrideReason?: string;
  reviewedAt?: string;
  signatureId?: string;
  signedAt?: string;
  rewardAmount: number;
  currency: string;
  rewardCredited: boolean;
  transactionId?: string;
  completedAt?: string;
  startedAt: string;
  submittedAt?: string;
  updatedAt: string;
}

export interface VideoAssessmentSignature {
  id: string;
  submissionId: string;
  taskId: string;
  taskTitle: string;
  taskReference: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  signatureMethod: 'drawn' | 'typed';
  signatureDataUrl?: string; // Compact PNG data URL (<= 150KB) or empty when typed
  typedFullName?: string;
  statementConfirmed: boolean;
  confirmationStatement: string;
  supersedesSignatureId?: string; // Corrections create a new auditable record
  correctionReason?: string;
  signedAt: string;
}

export const VIDEO_SIGNATURE_STATEMENT =
  'I confirm that I have completed the assigned video assessment, provided my answers truthfully, and reviewed the task completion requirements.';
