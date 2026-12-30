import assert from 'node:assert/strict';
import {
  calculateInitialAssessmentScore,
  canApproveVideoReview,
  computeReviewSummary,
  evaluateSuspiciousPlayback,
  evaluateVideoTaskCompletionGates,
  generateCheckpointSchedule,
  gradeCheckpointAnswer,
  shouldAutoEnableCheckpoints,
} from '../src/lib/videoAssessmentUtils.ts';
import type { ClientReview, VideoAssessmentQuestion } from '../src/lib/communityTypes.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('computeReviewSummary aggregates strictly approved reviews only', () => {
  const reviews: ClientReview[] = [
    { id: '1', clientId: '1', authorName: 'A', rating: 5, reviewText: 'Great', status: 'approved', createdAt: '', updatedAt: '' },
    { id: '2', clientId: '2', authorName: 'B', rating: 4, reviewText: 'Good', status: 'approved', createdAt: '', updatedAt: '' },
    { id: '3', clientId: '3', authorName: 'C', rating: 1, reviewText: 'Pending', status: 'pending', createdAt: '', updatedAt: '' },
    { id: '4', clientId: '4', authorName: 'D', rating: 1, reviewText: 'Hidden', status: 'hidden', createdAt: '', updatedAt: '' },
  ];
  const s = computeReviewSummary(reviews);
  assert.equal(s.totalApproved, 2);
  assert.equal(s.averageRating, 4.5);
  assert.equal(s.distribution[5], 1);
  assert.equal(s.distribution[4], 1);
  assert.equal(s.distribution[1], 0);
});

test('shouldAutoEnableCheckpoints auto-enables strictly above 1200s (20 min)', () => {
  assert.equal(shouldAutoEnableCheckpoints(1200, false), false);
  assert.equal(shouldAutoEnableCheckpoints(1201, false), true);
  assert.equal(shouldAutoEnableCheckpoints(300, true), true);
});

test('generateCheckpointSchedule builds evenly spaced checkpoints', () => {
  assert.deepEqual(generateCheckpointSchedule(600, 120), [120, 240, 360, 480]);
  assert.deepEqual(generateCheckpointSchedule(400, 180), [180, 360]);
});

const qMcq: VideoAssessmentQuestion = {
  id: 'q1', taskId: 't1', prompt: 'Pick A', type: 'multiple_choice', checkpointSeconds: 60,
  options: ['A', 'B'], correctAnswers: ['A'], points: 10, order: 1, required: true,
};
const qTf: VideoAssessmentQuestion = {
  id: 'q2', taskId: 't1', prompt: 'True?', type: 'true_false', checkpointSeconds: 120,
  options: ['True', 'False'], correctAnswers: ['True'], points: 10, order: 2, required: true,
};
const qMulti: VideoAssessmentQuestion = {
  id: 'q3', taskId: 't1', prompt: 'Pick A and C', type: 'multiple_answer', checkpointSeconds: 180,
  options: ['A', 'B', 'C'], correctAnswers: ['A', 'C'], points: 20, order: 3, required: true,
};
const qShortAuto: VideoAssessmentQuestion = {
  id: 'q4', taskId: 't1', prompt: 'Keyword?', type: 'short_answer', checkpointSeconds: 240,
  options: [], correctAnswers: ['verify'], points: 10, order: 4, required: true,
};
const qShortManual: VideoAssessmentQuestion = {
  id: 'q5', taskId: 't1', prompt: 'Explain why', type: 'short_answer', checkpointSeconds: 300,
  options: [], correctAnswers: [], points: 15, order: 5, required: true,
};

test('gradeCheckpointAnswer handles MCQ, TF, multiple_answer, and short_answer accurately', () => {
  assert.equal(gradeCheckpointAnswer(qMcq, ['A']).earnedPoints, 10);
  assert.equal(gradeCheckpointAnswer(qMcq, ['B']).earnedPoints, 0);
  assert.equal(gradeCheckpointAnswer(qTf, ['true']).isCorrect, true);
  assert.equal(gradeCheckpointAnswer(qMulti, ['c', 'a']).earnedPoints, 20);
  assert.equal(gradeCheckpointAnswer(qMulti, ['a']).earnedPoints, 0);
  assert.equal(gradeCheckpointAnswer(qShortAuto, [], 'We must Verify first').isCorrect, true);
  const manual = gradeCheckpointAnswer(qShortManual, [], 'My honest explanation');
  assert.equal(manual.isAutoGraded, false);
  assert.equal(manual.isCorrect, undefined);
});

test('calculateInitialAssessmentScore enforces 65% threshold', () => {
  const passing = calculateInitialAssessmentScore(
    [qMcq, qTf, qMulti, qShortAuto, qShortManual],
    [
      gradeCheckpointAnswer(qMcq, ['A']),
      gradeCheckpointAnswer(qTf, ['True']),
      gradeCheckpointAnswer(qMulti, ['A', 'C']),
      gradeCheckpointAnswer(qShortAuto, [], 'wrong'),
      gradeCheckpointAnswer(qShortManual, [], 'notes'),
    ]
  );
  assert.equal(passing.score, 80);
  assert.equal(passing.passed, true);
  assert.equal(passing.requiresManualShortAnswerGrading, true);

  const failing = calculateInitialAssessmentScore(
    [qMcq, qTf, qMulti],
    [
      gradeCheckpointAnswer(qMcq, ['A']),
      gradeCheckpointAnswer(qTf, ['False']),
      gradeCheckpointAnswer(qMulti, ['B']),
    ]
  );
  assert.equal(failing.score, 25);
  assert.equal(failing.passed, false);
});

test('evaluateSuspiciousPlayback flags skips, excessive tab blurs, and short watch times', () => {
  const ok = evaluateSuspiciousPlayback({ seekSkipCount: 0, tabBlurCount: 1, elapsedActiveSeconds: 180, durationSeconds: 180 });
  assert.equal(ok.suspicious, false);
  const bad = evaluateSuspiciousPlayback({ seekSkipCount: 2, tabBlurCount: 4, elapsedActiveSeconds: 40, durationSeconds: 180 });
  assert.equal(bad.suspicious, true);
  assert.equal(bad.reasons.length, 3);
});

test('canApproveVideoReview enforces 75% minimum unless authorized admin override with reason', () => {
  assert.equal(canApproveVideoReview({ reviewScore: 74, initialScore: 80 }).allowed, false);
  assert.equal(canApproveVideoReview({ reviewScore: 75, initialScore: 65 }).allowed, true);
  assert.equal(canApproveVideoReview({ reviewScore: 60, initialScore: 65, isAdminOverride: true, actorCanOverride: false, overrideReason: 'Long enough reason' }).allowed, false);
  assert.equal(canApproveVideoReview({ reviewScore: 60, initialScore: 65, isAdminOverride: true, actorCanOverride: true, overrideReason: 'short' }).allowed, false);
  assert.equal(canApproveVideoReview({ reviewScore: 60, initialScore: 65, isAdminOverride: true, actorCanOverride: true, overrideReason: 'Verified oral follow-up with client.' }).allowed, true);
});

test('evaluateVideoTaskCompletionGates requires all 5 gates', () => {
  const missingSig = evaluateVideoTaskCompletionGates({
    durationSeconds: 100, elapsedActiveSeconds: 95, initialScore: 70, reviewScore: 80, reviewDecision: 'approve', signatureId: undefined, rewardCredited: false,
  });
  assert.equal(missingSig.canComplete, false);
  assert.equal(missingSig.missing.length, 1);

  const missingWatch = evaluateVideoTaskCompletionGates({
    durationSeconds: 100, elapsedActiveSeconds: 50, initialScore: 70, reviewScore: 80, reviewDecision: 'approve', signatureId: 'sig_1', rewardCredited: false,
  });
  assert.equal(missingWatch.canComplete, false);

  const ready = evaluateVideoTaskCompletionGates({
    durationSeconds: 100, elapsedActiveSeconds: 95, initialScore: 70, reviewScore: 80, reviewDecision: 'approve', signatureId: 'sig_1', rewardCredited: false,
  });
  assert.equal(ready.canComplete, true);
  assert.equal(ready.missing.length, 0);
});

console.log(`\nALL ${passed} COMMUNITY & VIDEO ASSESSMENT TESTS PASSED.`);
