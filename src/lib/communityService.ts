import { doc, runTransaction, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { createNotification, logAuditEvent, logFinancialAuditEvent } from './firestoreService';
import { VideoAssessmentSubmission } from './communityTypes';
import { evaluateVideoTaskCompletionGates } from './videoAssessmentUtils';
import { Wallet, WalletTxType } from './types';
import { makeId } from './validators';

/**
 * Records an immutable complaint activity timeline entry.
 */
export async function logComplaintActivity(params: {
  complaintId: string;
  clientId: string;
  actorName: string;
  actorRole: string;
  action: string;
  details: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeId('cact');
  await setDoc(doc(db, 'complaintActivity', id), {
    complaintId: params.complaintId.slice(0, 128),
    clientId: params.clientId.slice(0, 128),
    actorId: user.uid,
    actorName: params.actorName.slice(0, 120),
    actorRole: params.actorRole.slice(0, 40),
    action: params.action.slice(0, 100),
    details: params.details.slice(0, 1000),
    createdAt: new Date().toISOString(),
  });
}

/**
 * Atomic, idempotent completion & reward payout for a Video Assessment submission.
 * Strictly verifies ALL 5 mandatory gates before crediting wallet ledger:
 *  1. Active viewing duration satisfied
 *  2. Initial assessment score >= 65% (or authorized admin override)
 *  3. Human review score >= 75% (or authorized admin override)
 *  4. Reviewer decision == 'approve'
 *  5. Client digital signature recorded
 */
export async function finalizeVideoAssessmentPayoutAtomic(params: {
  submission: VideoAssessmentSubmission;
  minInitialScore?: number;
  minReviewScore?: number;
  actorRole: string;
}): Promise<{ txId: string; alreadyCredited: boolean }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const subId = params.submission.id;
  const clientId = params.submission.clientId;
  const txId = `tx_vas_${subId}`.slice(0, 128);
  const now = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const subRef = doc(db, 'videoAssessmentSubmissions', subId);
      const txRef = doc(db, 'walletTransactions', txId);
      const walletRef = doc(db, 'wallets', clientId);

      const [subSnap, txSnap, walletSnap] = await Promise.all([
        tx.get(subRef),
        tx.get(txRef),
        tx.get(walletRef),
      ]);

      if (!subSnap.exists()) throw new Error('Video assessment submission not found.');
      const subData = subSnap.data() as VideoAssessmentSubmission;
      if (subData.rewardCredited || txSnap.exists()) {
        throw new Error('This video assessment reward has already been credited.');
      }

      const gate = evaluateVideoTaskCompletionGates(
        subData,
        params.minInitialScore ?? 65,
        params.minReviewScore ?? 75
      );
      if (!gate.canComplete) {
        throw new Error(`Cannot complete task: ${gate.missing.join(' ')}`);
      }

      const reward = Number(subData.rewardAmount) || 0;
      const currency = subData.currency || 'KES';

      const currentWallet: Wallet = walletSnap.exists()
        ? (walletSnap.data() as Wallet)
        : {
            studentId: clientId,
            currency,
            availableBalance: 0,
            pendingBalance: 0,
            totalEarned: 0,
            totalWithdrawn: 0,
            updatedAt: now,
          };

      tx.update(subRef, {
        status: 'completed',
        rewardCredited: true,
        transactionId: txId,
        completedAt: now,
        updatedAt: now,
      });

      if (reward > 0) {
        tx.set(txRef, {
          transactionId: txId,
          studentId: clientId,
          amount: reward,
          currency,
          originalAmount: reward,
          originalCurrency: currency,
          netAmount: reward,
          feeAmount: 0,
          auditReference: subId,
          type: 'video_reward' as WalletTxType,
          status: 'completed',
          description: `Video Assessment completed: ${subData.taskTitle.slice(0, 140)}`,
          reference: subData.reference || subId,
          actorId: user.uid,
          createdAt: now,
        });

        tx.set(walletRef, {
          studentId: clientId,
          currency: currentWallet.currency || currency,
          availableBalance: Number((currentWallet.availableBalance + reward).toFixed(2)),
          pendingBalance: Number((currentWallet.pendingBalance || 0).toFixed(2)),
          totalEarned: Number((currentWallet.totalEarned + reward).toFixed(2)),
          totalWithdrawn: Number((currentWallet.totalWithdrawn || 0).toFixed(2)),
          totalVideoEarnings: Number(((currentWallet.totalVideoEarnings || 0) + reward).toFixed(2)),
          updatedAt: now,
        });
      }
    });

    await createNotification({
      userId: clientId,
      title: 'Video Assessment Completed',
      message: `Your signed video assessment "${params.submission.taskTitle}" is complete${params.submission.rewardAmount > 0 ? ` and ${params.submission.currency} ${params.submission.rewardAmount.toFixed(2)} has been credited to your wallet` : ''}.`,
      category: 'video',
    });

    await logAuditEvent({
      action: 'video_assessment_completed_paid',
      targetType: 'videoAssessmentSubmissions',
      targetId: subId,
      details: `All 5 gates verified; credited ${params.submission.currency} ${params.submission.rewardAmount} (tx: ${txId})`,
      actorRole: params.actorRole,
    });

    if (params.submission.rewardAmount > 0) {
      await logFinancialAuditEvent({
        action: 'video_assessment_reward_credited',
        entityType: 'walletTransactions',
        entityId: txId,
        originalAmount: params.submission.rewardAmount,
        originalCurrency: params.submission.currency,
        reference: params.submission.reference || subId,
        details: `Video assessment reward credited to ${clientId}`,
        actorRole: params.actorRole,
      });
    }

    return { txId, alreadyCredited: false };
  } catch (err) {
    if (err instanceof Error && err.message.includes('already been credited')) {
      return { txId, alreadyCredited: true };
    }
    if (err instanceof Error && err.message.startsWith('Cannot complete task:')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `videoAssessmentSubmissions/${subId}`);
  }
}
