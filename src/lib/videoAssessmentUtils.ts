import type {
  AssessmentQuestionType,
  CheckpointAnswerRecord,
  ClientReview,
  VideoAssessmentQuestion,
  VideoAssessmentSubmission,
} from './communityTypes.js';

export const DEFAULT_MIN_INITIAL_SCORE = 65;
export const DEFAULT_MIN_REVIEW_SCORE = 75;
export const AUTO_CHECKPOINT_THRESHOLD_SECONDS = 1200; // 20 minutes

export function generateReference(prefix: 'TP-CMP' | 'TP-VA' | 'TP-VAS' | 'TP-SIG'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? Array.from(crypto.getRandomValues(new Uint8Array(4)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()
      : Math.random().toString(36).slice(2, 10).toUpperCase();
  return `${prefix}-${rand}`;
}

export interface ReviewRatingSummary {
  averageRating: number;
  totalApproved: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

/**
 * Computes genuine rating summary strictly from approved reviews only.
 */
export function computeReviewSummary(reviews: ClientReview[]): ReviewRatingSummary {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const approved = reviews.filter((r) => r.status === 'approved' && r.rating >= 1 && r.rating <= 5);
  if (approved.length === 0) {
    return { averageRating: 0, totalApproved: 0, distribution };
  }
  let sum = 0;
  for (const r of approved) {
    const star = Math.round(r.rating) as 1 | 2 | 3 | 4 | 5;
    distribution[star] = (distribution[star] || 0) + 1;
    sum += r.rating;
  }
  return {
    averageRating: Number((sum / approved.length).toFixed(2)),
    totalApproved: approved.length,
    distribution,
  };
}

/**
 * Automatically enables checkpoints for videos longer than 1,200 seconds (20 minutes).
 */
export function shouldAutoEnableCheckpoints(durationSeconds: number, requested: boolean): boolean {
  return Number(durationSeconds) > AUTO_CHECKPOINT_THRESHOLD_SECONDS ? true : Boolean(requested);
}

/**
 * Generates evenly spaced checkpoint timestamps for long videos (e.g., every 120s or 180s).
 */
export function generateCheckpointSchedule(durationSeconds: number, intervalSeconds: number): number[] {
  const dur = Math.max(0, Math.floor(Number(durationSeconds) || 0));
  const interval = Math.max(30, Math.floor(Number(intervalSeconds) || 120));
  const points: number[] = [];
  for (let t = interval; t < dur - 5; t += interval) {
    points.push(t);
  }
  return points;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function gradeCheckpointAnswer(
  question: VideoAssessmentQuestion,
  submittedAnswers: string[],
  writtenAnswer?: string
): CheckpointAnswerRecord {
  const maxPoints = Math.max(1, Number(question.points) || 1);
  const cleanSubmitted = submittedAnswers.map((s) => s.trim()).filter(Boolean);
  const cleanWritten = (writtenAnswer || '').trim();
  const type: AssessmentQuestionType = question.type;

  let isAutoGraded = true;
  let isCorrect: boolean | undefined = false;
  let earnedPoints = 0;

  if (type === 'short_answer') {
    const expected = (question.correctAnswers || []).map(normalizeText).filter(Boolean);
    if (expected.length === 0) {
      // Short written answer graded by human reviewer
      isAutoGraded = false;
      isCorrect = undefined;
      earnedPoints = 0;
    } else {
      const normalized = normalizeText(cleanWritten);
      isCorrect = expected.some((kw) => normalized.includes(kw));
      earnedPoints = isCorrect ? maxPoints : 0;
    }
  } else if (type === 'multiple_answer') {
    const expectedSet = new Set((question.correctAnswers || []).map(normalizeText).filter(Boolean));
    const gotSet = new Set(cleanSubmitted.map(normalizeText).filter(Boolean));
    isCorrect =
      expectedSet.size > 0 &&
      expectedSet.size === gotSet.size &&
      Array.from(expectedSet).every((ans) => gotSet.has(ans));
    earnedPoints = isCorrect ? maxPoints : 0;
  } else {
    // multiple_choice or true_false
    const expected = (question.correctAnswers || []).map(normalizeText).filter(Boolean);
    const got = cleanSubmitted.length > 0 ? normalizeText(cleanSubmitted[0]) : '';
    isCorrect = expected.length > 0 && expected.includes(got);
    earnedPoints = isCorrect ? maxPoints : 0;
  }

  return {
    questionId: question.id,
    checkpointSeconds: question.checkpointSeconds,
    prompt: question.prompt,
    type,
    submittedAnswers: cleanSubmitted,
    ...(cleanWritten ? { writtenAnswer: cleanWritten.slice(0, 2000) } : {}),
    isAutoGraded,
    ...(typeof isCorrect === 'boolean' ? { isCorrect } : {}),
    earnedPoints,
    maxPoints,
    submittedAt: new Date().toISOString(),
  };
}

/**
 * Calculates initial percentage score from auto-graded checkpoint answers.
 * Default passing threshold is 65%.
 */
export function calculateInitialAssessmentScore(
  questions: VideoAssessmentQuestion[],
  answers: CheckpointAnswerRecord[],
  minInitialScore: number = DEFAULT_MIN_INITIAL_SCORE
): {
  score: number;
  earnedPoints: number;
  totalAutoGradedPoints: number;
  answeredCount: number;
  totalQuestions: number;
  passed: boolean;
  requiresManualShortAnswerGrading: boolean;
} {
  const answerMap = new Map<string, CheckpointAnswerRecord>();
  for (const a of answers) {
    if (a.questionId) answerMap.set(a.questionId, a);
  }

  let totalAutoGradedPoints = 0;
  let earnedPoints = 0;
  let requiresManualShortAnswerGrading = false;

  for (const q of questions) {
    const pts = Math.max(1, Number(q.points) || 1);
    const isManualShort = q.type === 'short_answer' && (!q.correctAnswers || q.correctAnswers.length === 0);
    if (isManualShort) {
      requiresManualShortAnswerGrading = true;
      continue;
    }
    totalAutoGradedPoints += pts;
    const ans = answerMap.get(q.id);
    if (ans) {
      earnedPoints += Math.min(pts, Math.max(0, Number(ans.earnedPoints) || 0));
    }
  }

  // If all questions are manual short-answer, pass initial stage when all are answered so reviewer can score them.
  const allAnswered = questions.length > 0 && answerMap.size >= questions.length;
  const score =
    totalAutoGradedPoints > 0
      ? Number(((earnedPoints / totalAutoGradedPoints) * 100).toFixed(2))
      : allAnswered
      ? 100
      : 0;

  return {
    score,
    earnedPoints,
    totalAutoGradedPoints,
    answeredCount: answerMap.size,
    totalQuestions: questions.length,
    passed: score >= minInitialScore,
    requiresManualShortAnswerGrading,
  };
}

/**
 * Flags suspicious playback activity (seeking past unplayed video or excessive tab switches).
 */
export function evaluateSuspiciousPlayback(input: {
  seekSkipCount: number;
  tabBlurCount: number;
  elapsedActiveSeconds: number;
  durationSeconds: number;
}): { suspicious: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (input.seekSkipCount > 0) {
    reasons.push(`Detected ${input.seekSkipCount} forward seek/skip attempt(s).`);
  }
  if (input.tabBlurCount >= 3) {
    reasons.push(`Excessive tab switches detected (${input.tabBlurCount}).`);
  }
  const minReasonable = Math.max(5, Math.floor(input.durationSeconds * 0.85));
  if (input.durationSeconds >= 30 && input.elapsedActiveSeconds < minReasonable) {
    reasons.push(`Active viewing time (${input.elapsedActiveSeconds}s) is below expected duration (${minReasonable}s).`);
  }
  return { suspicious: reasons.length > 0, reasons };
}

/**
 * Enforces the 75% human review minimum before approval (unless authorized admin override is provided with a reason).
 */
export function canApproveVideoReview(input: {
  reviewScore: number;
  minReviewScore?: number;
  initialScore: number | null;
  minInitialScore?: number;
  isAdminOverride?: boolean;
  overrideReason?: string;
  actorCanOverride?: boolean;
}): { allowed: boolean; reason?: string } {
  const minRev = input.minReviewScore ?? DEFAULT_MIN_REVIEW_SCORE;
  const minInit = input.minInitialScore ?? DEFAULT_MIN_INITIAL_SCORE;
  const score = Number(input.reviewScore);

  if (!Number.isFinite(score) || score < 0 || score > 100) {
    return { allowed: false, reason: 'Review score must be a number between 0 and 100.' };
  }

  const meetsInitial = (input.initialScore ?? 0) >= minInit;
  const meetsReview = score >= minRev;

  if (meetsInitial && meetsReview) {
    return { allowed: true };
  }

  if (input.isAdminOverride && input.actorCanOverride && (input.overrideReason || '').trim().length >= 10) {
    return { allowed: true };
  }

  if (!meetsInitial) {
    return {
      allowed: false,
      reason: `Cannot approve because initial score (${input.initialScore ?? 0}%) is below the ${minInit}% minimum. An authorized admin override with a written reason is required.`,
    };
  }
  return {
    allowed: false,
    reason: `Final review score (${score}%) must be at least ${minRev}% for approval.`,
  };
}

/**
 * Verifies ALL 5 mandatory completion gates before marking a task Completed and crediting reward.
 */
export function evaluateVideoTaskCompletionGates(
  submission: Pick<
    VideoAssessmentSubmission,
    | 'durationSeconds'
    | 'elapsedActiveSeconds'
    | 'initialScore'
    | 'reviewScore'
    | 'reviewDecision'
    | 'adminOverride'
    | 'signatureId'
    | 'rewardCredited'
  >,
  minInitialScore: number = DEFAULT_MIN_INITIAL_SCORE,
  minReviewScore: number = DEFAULT_MIN_REVIEW_SCORE
): { canComplete: boolean; missing: string[] } {
  const missing: string[] = [];
  const minWatch = Math.max(5, Math.floor(submission.durationSeconds * 0.9));

  if (submission.elapsedActiveSeconds < minWatch && !submission.adminOverride) {
    missing.push(`Video viewing requirement not met (${submission.elapsedActiveSeconds}s / ${minWatch}s).`);
  }
  if ((submission.initialScore ?? 0) < minInitialScore && !submission.adminOverride) {
    missing.push(`Initial assessment score below ${minInitialScore}%.`);
  }
  if ((submission.reviewScore ?? 0) < minReviewScore && !submission.adminOverride) {
    missing.push(`Reviewer score below ${minReviewScore}%.`);
  }
  if (submission.reviewDecision !== 'approve') {
    missing.push('Reviewer approval is required.');
  }
  if (!submission.signatureId) {
    missing.push('Client digital signature is required.');
  }
  return { canComplete: missing.length === 0, missing };
}
