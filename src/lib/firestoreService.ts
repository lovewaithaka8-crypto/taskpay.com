import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  AppNotification,
  AssignmentSubmission,
  PlatformSettings,
  Referral,
  VideoCompletion,
  Wallet,
  WalletTxType,
  Withdrawal,
  WithdrawalStatus,
} from './types';
import { makeId } from './validators';

export async function logAuditEvent(params: {
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  actorRole?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeId('audit');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      actorId: user.uid,
      actorEmail: (user.email || '').slice(0, 200),
      actorRole: (params.actorRole || 'unknown').slice(0, 40),
      action: params.action.slice(0, 120),
      targetType: params.targetType.slice(0, 60),
      ...(params.targetId ? { targetId: params.targetId.slice(0, 128) } : {}),
      ...(params.details ? { details: params.details.slice(0, 1000) } : {}),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function logFinancialAuditEvent(params: {
  action: string;
  entityType: string;
  entityId?: string;
  providerId?: string;
  usdAmount?: number;
  originalAmount?: number;
  originalCurrency?: string;
  reference?: string;
  details?: string;
  actorRole?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeId('fin_audit');
  try {
    await setDoc(doc(db, 'financialAuditLogs', id), {
      actorId: user.uid,
      actorEmail: (user.email || '').slice(0, 200),
      actorRole: (params.actorRole || 'unknown').slice(0, 40),
      action: params.action.slice(0, 120),
      entityType: params.entityType.slice(0, 60),
      ...(params.entityId ? { entityId: params.entityId.slice(0, 128) } : {}),
      ...(params.providerId ? { providerId: params.providerId.slice(0, 40) } : {}),
      ...(typeof params.usdAmount === 'number' ? { usdAmount: Number(params.usdAmount.toFixed(2)) } : {}),
      ...(typeof params.originalAmount === 'number' ? { originalAmount: Number(params.originalAmount.toFixed(2)) } : {}),
      ...(params.originalCurrency ? { originalCurrency: params.originalCurrency.slice(0, 10) } : {}),
      ...(params.reference ? { reference: params.reference.slice(0, 128) } : {}),
      ...(params.details ? { details: params.details.slice(0, 1000) } : {}),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Financial audit log write skipped:', err);
  }
}

export async function createNotification(params: {
  userId: string;
  title: string;
  message: string;
  category: string;
}): Promise<void> {
  const id = makeId('notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      userId: params.userId.slice(0, 128),
      title: params.title.slice(0, 160),
      message: params.message.slice(0, 1000),
      category: params.category.slice(0, 40),
      read: false,
      createdAt: new Date().toISOString(),
    } satisfies Omit<AppNotification, 'id'>);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

/**
 * Atomic, idempotent assignment reward approval.
 * Uses deterministic ledger ID `tx_assign_{submissionId}` so two concurrent
 * approval clicks can NEVER credit the same submission twice.
 */
export async function approveAssignmentSubmissionAtomic(params: {
  submission: AssignmentSubmission;
  reviewerFeedback?: string;
  actorRole: string;
}): Promise<{ txId: string; alreadyCredited: boolean }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const subId = params.submission.id;
  const studentId = params.submission.studentId;
  const txId = `tx_assign_${subId}`.slice(0, 128);
  const now = new Date().toISOString();

  let alreadyCredited = false;

  try {
    await runTransaction(db, async (tx) => {
      const subRef = doc(db, 'assignmentSubmissions', subId);
      const txRef = doc(db, 'walletTransactions', txId);
      const walletRef = doc(db, 'wallets', studentId);

      const [subSnap, txSnap, walletSnap] = await Promise.all([
        tx.get(subRef),
        tx.get(txRef),
        tx.get(walletRef),
      ]);

      if (!subSnap.exists()) {
        throw new Error('Submission record not found.');
      }

      const subData = subSnap.data() as AssignmentSubmission;
      if (subData.rewardCredited || txSnap.exists()) {
        alreadyCredited = true;
        throw new Error('This assignment submission has already been credited.');
      }

      const reward = Number(subData.rewardAmount) || 0;
      const currency = subData.currency || 'USD';

      const currentWallet: Wallet = walletSnap.exists()
        ? (walletSnap.data() as Wallet)
        : {
            studentId,
            currency,
            availableBalance: 0,
            pendingBalance: 0,
            totalEarned: 0,
            totalWithdrawn: 0,
            updatedAt: now,
          };

      tx.update(subRef, {
        status: 'approved',
        rewardCredited: true,
        reviewerId: user.uid,
        reviewerFeedback: (params.reviewerFeedback || 'Approved after review').slice(0, 1500),
        transactionId: txId,
        updatedAt: now,
      });

      tx.set(txRef, {
        transactionId: txId,
        studentId,
        amount: reward,
        currency,
        originalAmount: reward,
        originalCurrency: currency,
        ...(currency === 'USD' ? { usdAmount: reward, exchangeRate: 1 } : {}),
        netAmount: reward,
        feeAmount: 0,
        auditReference: subId,
        type: 'assignment_reward' as WalletTxType,
        status: 'completed',
        description: `Assignment reward: ${(subData.assignmentTitle || subData.assignmentId).slice(0, 180)}`,
        reference: subId,
        actorId: user.uid,
        createdAt: now,
      });

      tx.set(walletRef, {
        studentId,
        currency: currentWallet.currency || currency,
        availableBalance: Number((currentWallet.availableBalance + reward).toFixed(2)),
        pendingBalance: Number((currentWallet.pendingBalance || 0).toFixed(2)),
        totalEarned: Number((currentWallet.totalEarned + reward).toFixed(2)),
        totalWithdrawn: Number((currentWallet.totalWithdrawn || 0).toFixed(2)),
        totalAssignmentEarnings: Number(((currentWallet.totalAssignmentEarnings || 0) + reward).toFixed(2)),
        updatedAt: now,
      });
    });

    await createNotification({
      userId: studentId,
      title: 'Assignment Approved',
      message: `Your submission for "${params.submission.assignmentTitle || 'Assignment'}" was approved and ${params.submission.currency} ${params.submission.rewardAmount.toFixed(2)} has been credited.`,
      category: 'assignment',
    });

    await logAuditEvent({
      action: 'assignment_reward_approved',
      targetType: 'assignmentSubmissions',
      targetId: subId,
      details: `Credited ${params.submission.currency} ${params.submission.rewardAmount} to ${studentId} (tx: ${txId})`,
      actorRole: params.actorRole,
    });
    await logFinancialAuditEvent({
      action: 'assignment_reward_credited',
      entityType: 'walletTransactions',
      entityId: txId,
      usdAmount: params.submission.currency === 'USD' ? params.submission.rewardAmount : undefined,
      originalAmount: params.submission.rewardAmount,
      originalCurrency: params.submission.currency,
      reference: subId,
      details: `Assignment reward credited to ${studentId}`,
      actorRole: params.actorRole,
    });

    return { txId, alreadyCredited };
  } catch (err) {
    if (err instanceof Error && err.message.includes('already been credited')) {
      return { txId, alreadyCredited: true };
    }
    handleFirestoreError(err, OperationType.WRITE, `assignmentSubmissions/${subId}`);
  }
}

/**
 * Atomic, idempotent video completion reward approval.
 */
export async function approveVideoCompletionAtomic(params: {
  completion: VideoCompletion;
  reviewerNotes?: string;
  actorRole: string;
}): Promise<{ txId: string; alreadyCredited: boolean }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const compId = params.completion.id;
  const studentId = params.completion.studentId;
  const txId = `tx_video_${params.completion.sessionId}`.slice(0, 128);
  const now = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const compRef = doc(db, 'videoCompletions', compId);
      const txRef = doc(db, 'walletTransactions', txId);
      const walletRef = doc(db, 'wallets', studentId);

      const [compSnap, txSnap, walletSnap] = await Promise.all([
        tx.get(compRef),
        tx.get(txRef),
        tx.get(walletRef),
      ]);

      if (!compSnap.exists()) throw new Error('Video completion record not found.');
      const compData = compSnap.data() as VideoCompletion;
      if (compData.rewardCredited || txSnap.exists()) {
        throw new Error('This video reward has already been credited.');
      }

      const reward = Number(compData.rewardAmount) || 0;
      const currency = compData.currency || 'USD';
      const currentWallet: Wallet = walletSnap.exists()
        ? (walletSnap.data() as Wallet)
        : {
            studentId,
            currency,
            availableBalance: 0,
            pendingBalance: 0,
            totalEarned: 0,
            totalWithdrawn: 0,
            updatedAt: now,
          };

      tx.update(compRef, {
        status: 'approved',
        rewardCredited: true,
        reviewerId: user.uid,
        reviewerNotes: (params.reviewerNotes || 'Playback verified and approved').slice(0, 1000),
        transactionId: txId,
        updatedAt: now,
      });

      tx.set(txRef, {
        transactionId: txId,
        studentId,
        amount: reward,
        currency,
        originalAmount: reward,
        originalCurrency: currency,
        ...(currency === 'USD' ? { usdAmount: reward, exchangeRate: 1 } : {}),
        netAmount: reward,
        feeAmount: 0,
        auditReference: compId,
        type: 'video_reward' as WalletTxType,
        status: 'completed',
        description: `Video reward: ${(compData.campaignTitle || compData.campaignId).slice(0, 180)}`,
        reference: compId,
        actorId: user.uid,
        createdAt: now,
      });

      tx.set(walletRef, {
        studentId,
        currency: currentWallet.currency || currency,
        availableBalance: Number((currentWallet.availableBalance + reward).toFixed(2)),
        pendingBalance: Number((currentWallet.pendingBalance || 0).toFixed(2)),
        totalEarned: Number((currentWallet.totalEarned + reward).toFixed(2)),
        totalWithdrawn: Number((currentWallet.totalWithdrawn || 0).toFixed(2)),
        totalVideoEarnings: Number(((currentWallet.totalVideoEarnings || 0) + reward).toFixed(2)),
        updatedAt: now,
      });
    });

    await createNotification({
      userId: studentId,
      title: 'Video Reward Approved',
      message: `Your completion for "${params.completion.campaignTitle || 'Video Campaign'}" was approved and ${params.completion.currency} ${params.completion.rewardAmount.toFixed(2)} has been credited.`,
      category: 'video',
    });

    await logAuditEvent({
      action: 'video_reward_approved',
      targetType: 'videoCompletions',
      targetId: compId,
      details: `Credited ${params.completion.currency} ${params.completion.rewardAmount} to ${studentId} (tx: ${txId})`,
      actorRole: params.actorRole,
    });
    await logFinancialAuditEvent({
      action: 'video_reward_credited',
      entityType: 'walletTransactions',
      entityId: txId,
      usdAmount: params.completion.currency === 'USD' ? params.completion.rewardAmount : undefined,
      originalAmount: params.completion.rewardAmount,
      originalCurrency: params.completion.currency,
      reference: compId,
      details: `Video reward credited to ${studentId}`,
      actorRole: params.actorRole,
    });

    return { txId, alreadyCredited: false };
  } catch (err) {
    if (err instanceof Error && err.message.includes('already been credited')) {
      return { txId, alreadyCredited: true };
    }
    handleFirestoreError(err, OperationType.WRITE, `videoCompletions/${compId}`);
  }
}

/**
 * Atomic, idempotent referral commission approval.
 */
export async function approveReferralRewardAtomic(params: {
  referral: Referral;
  actorRole: string;
}): Promise<{ txId: string; alreadyCredited: boolean }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const refId = params.referral.id;
  const referrerId = params.referral.referrerId;
  const txId = `tx_ref_${refId}`.slice(0, 128);
  const now = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const refDoc = doc(db, 'referrals', refId);
      const txRef = doc(db, 'walletTransactions', txId);
      const walletRef = doc(db, 'wallets', referrerId);

      const [rSnap, txSnap, walletSnap] = await Promise.all([
        tx.get(refDoc),
        tx.get(txRef),
        tx.get(walletRef),
      ]);

      if (!rSnap.exists()) throw new Error('Referral record not found.');
      const rData = rSnap.data() as Referral;
      if (rData.rewardCredited || txSnap.exists()) {
        throw new Error('This referral commission has already been credited.');
      }

      const amount = Number(rData.commissionAmount) || 0;
      const currency = rData.currency || 'USD';
      const currentWallet: Wallet = walletSnap.exists()
        ? (walletSnap.data() as Wallet)
        : {
            studentId: referrerId,
            currency,
            availableBalance: 0,
            pendingBalance: 0,
            totalEarned: 0,
            totalWithdrawn: 0,
            updatedAt: now,
          };

      tx.update(refDoc, {
        status: 'approved',
        rewardCredited: true,
        updatedAt: now,
      });

      tx.set(txRef, {
        transactionId: txId,
        studentId: referrerId,
        amount,
        currency,
        originalAmount: amount,
        originalCurrency: currency,
        ...(currency === 'USD' ? { usdAmount: amount, exchangeRate: 1 } : {}),
        netAmount: amount,
        feeAmount: 0,
        auditReference: refId,
        type: 'referral_reward' as WalletTxType,
        status: 'completed',
        description: `Referral reward for inviting ${rData.referredStudentName || rData.referredStudentEmail || 'student'}`,
        reference: refId,
        actorId: user.uid,
        createdAt: now,
      });

      tx.set(walletRef, {
        studentId: referrerId,
        currency: currentWallet.currency || currency,
        availableBalance: Number((currentWallet.availableBalance + amount).toFixed(2)),
        pendingBalance: Number((currentWallet.pendingBalance || 0).toFixed(2)),
        totalEarned: Number((currentWallet.totalEarned + amount).toFixed(2)),
        totalWithdrawn: Number((currentWallet.totalWithdrawn || 0).toFixed(2)),
        totalReferralEarnings: Number(((currentWallet.totalReferralEarnings || 0) + amount).toFixed(2)),
        updatedAt: now,
      });
    });

    await createNotification({
      userId: referrerId,
      title: 'Referral Reward Credited',
      message: `Your qualified referral earned ${params.referral.currency} ${params.referral.commissionAmount.toFixed(2)}.`,
      category: 'referral',
    });

    await logAuditEvent({
      action: 'referral_reward_approved',
      targetType: 'referrals',
      targetId: refId,
      details: `Credited ${params.referral.currency} ${params.referral.commissionAmount} to ${referrerId}`,
      actorRole: params.actorRole,
    });
    await logFinancialAuditEvent({
      action: 'referral_reward_credited',
      entityType: 'walletTransactions',
      entityId: txId,
      usdAmount: params.referral.currency === 'USD' ? params.referral.commissionAmount : undefined,
      originalAmount: params.referral.commissionAmount,
      originalCurrency: params.referral.currency,
      reference: refId,
      details: `Referral commission credited to ${referrerId}`,
      actorRole: params.actorRole,
    });

    return { txId, alreadyCredited: false };
  } catch (err) {
    if (err instanceof Error && err.message.includes('already been credited')) {
      return { txId, alreadyCredited: true };
    }
    handleFirestoreError(err, OperationType.WRITE, `referrals/${refId}`);
  }
}

/**
 * Atomic withdrawal decision and payout confirmation.
 * NEVER marks a withdrawal "paid" without a paymentReference!
 * Debits availableBalance and increments totalWithdrawn ONLY when confirmed paid.
 */
export async function updateWithdrawalStatusAtomic(params: {
  withdrawal: Withdrawal;
  newStatus: WithdrawalStatus;
  paymentReference?: string;
  adminNotes?: string;
  rejectionReason?: string;
  failedReason?: string;
  confirmedDestinationAmount?: number;
  actorRole: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const wId = params.withdrawal.id;
  const studentId = params.withdrawal.studentId;
  const now = new Date().toISOString();

  if (params.newStatus === 'paid' && !params.paymentReference?.trim()) {
    throw new Error('A verified payment reference is required before marking a withdrawal as Paid.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const wRef = doc(db, 'withdrawals', wId);
      const wSnap = await tx.get(wRef);
      if (!wSnap.exists()) throw new Error('Withdrawal not found.');
      const current = wSnap.data() as Withdrawal;

      if (current.status === 'paid' && params.newStatus === 'paid') {
        throw new Error('This withdrawal is already marked Paid.');
      }

      const providerId = current.providerId || current.paymentMethod;
      const destCurrency = current.destinationCurrency || current.currency;
      const payoutTxId = current.payoutTransactionId || `payout_${wId}`.slice(0, 128);
      const payoutRef = doc(db, 'payoutTransactions', payoutTxId);

      if (params.newStatus === 'paid') {
        const txId = `tx_wd_${wId}`.slice(0, 128);
        const txRef = doc(db, 'walletTransactions', txId);
        const payTxId = `ptx_wd_${wId}`.slice(0, 128);
        const payTxRef = doc(db, 'paymentTransactions', payTxId);
        const walletRef = doc(db, 'wallets', studentId);
        const [txSnap, walletSnap] = await Promise.all([tx.get(txRef), tx.get(walletRef)]);
        if (txSnap.exists()) {
          throw new Error('Payout ledger entry already exists for this withdrawal.');
        }
        if (!walletSnap.exists()) {
          throw new Error('Student wallet not found.');
        }
        const wallet = walletSnap.data() as Wallet;
        if (wallet.availableBalance < current.amount) {
          throw new Error('Insufficient available balance to complete this payout.');
        }

        const confirmedDest =
          typeof params.confirmedDestinationAmount === 'number' && params.confirmedDestinationAmount > 0
            ? params.confirmedDestinationAmount
            : current.estimatedDestinationAmount || current.netAmount;

        tx.set(txRef, {
          transactionId: txId,
          studentId,
          amount: -Math.abs(current.amount),
          currency: current.currency,
          originalAmount: confirmedDest,
          originalCurrency: destCurrency,
          exchangeRate: current.exchangeRate || 1,
          ...(current.currency === 'USD' ? { usdAmount: -Math.abs(current.amount) } : {}),
          feeAmount: current.providerFee ?? current.fee ?? 0,
          conversionFee: current.conversionFee ?? 0,
          netAmount: current.netAmount,
          provider: providerId,
          providerReference: params.paymentReference!.trim().slice(0, 128),
          auditReference: wId,
          type: 'withdrawal' as WalletTxType,
          status: 'completed',
          description: `Withdrawal payout via ${current.paymentMethod.replace('_', ' ')} (Ref: ${params.paymentReference?.trim()})`,
          reference: params.paymentReference!.trim().slice(0, 128),
          actorId: user.uid,
          createdAt: now,
        });

        tx.set(payTxRef, {
          id: payTxId,
          reference: wId,
          idempotencyKey: `idem_wd_${wId}`,
          direction: 'payout',
          userId: studentId,
          providerId,
          originalAmount: confirmedDest,
          originalCurrency: destCurrency,
          exchangeRate: current.exchangeRate || 1,
          usdAmount: current.amount,
          feeUsd: (current.providerFee ?? current.fee ?? 0) + (current.conversionFee ?? 0),
          netUsdAmount: current.netAmount,
          providerReference: params.paymentReference!.trim().slice(0, 128),
          status: 'confirmed',
          auditReference: txId,
          createdAt: now,
          updatedAt: now,
        });

        tx.set(payoutRef, {
          id: payoutTxId,
          withdrawalId: wId,
          studentId,
          studentName: current.studentName || '',
          providerId,
          environment: 'sandbox',
          usdAmount: current.amount,
          providerFeeUsd: current.providerFee ?? current.fee ?? 0,
          conversionFeeUsd: current.conversionFee ?? 0,
          netUsdAmount: current.netAmount,
          destinationCurrency: destCurrency,
          exchangeRate: current.exchangeRate || 1,
          estimatedDestinationAmount: current.estimatedDestinationAmount || current.netAmount,
          confirmedDestinationAmount: confirmedDest,
          destinationAccount: current.accountDetails,
          providerReference: params.paymentReference!.trim().slice(0, 128),
          status: 'paid',
          idempotencyKey: `idem_payout_${wId}`,
          preparedBy: current.approvedBy || user.uid,
          confirmedBy: user.uid,
          createdAt: current.createdAt || now,
          updatedAt: now,
        });

        tx.update(walletRef, {
          availableBalance: Number((wallet.availableBalance - current.amount).toFixed(2)),
          totalWithdrawn: Number((wallet.totalWithdrawn + current.amount).toFixed(2)),
          updatedAt: now,
        });
      }

      if (params.newStatus === 'failed') {
        tx.set(payoutRef, {
          id: payoutTxId,
          withdrawalId: wId,
          studentId,
          studentName: current.studentName || '',
          providerId,
          environment: 'sandbox',
          usdAmount: current.amount,
          providerFeeUsd: current.providerFee ?? current.fee ?? 0,
          conversionFeeUsd: current.conversionFee ?? 0,
          netUsdAmount: current.netAmount,
          destinationCurrency: destCurrency,
          exchangeRate: current.exchangeRate || 1,
          estimatedDestinationAmount: current.estimatedDestinationAmount || current.netAmount,
          destinationAccount: current.accountDetails,
          status: 'failed',
          failureReason: (params.failedReason || params.rejectionReason || 'Provider payout failed').slice(0, 600),
          idempotencyKey: `idem_payout_${wId}`,
          preparedBy: current.approvedBy || user.uid,
          confirmedBy: user.uid,
          createdAt: current.createdAt || now,
          updatedAt: now,
        });
      }

      const updatePayload: Record<string, unknown> = {
        status: params.newStatus,
        processedBy: user.uid,
        payoutTransactionId: payoutTxId,
        updatedAt: now,
      };
      if (params.newStatus === 'approved') {
        updatePayload.approvedBy = user.uid;
        updatePayload.approvedAt = now;
      }
      if (params.paymentReference?.trim()) {
        updatePayload.paymentReference = params.paymentReference.trim().slice(0, 128);
      }
      if (params.adminNotes !== undefined) {
        updatePayload.adminNotes = params.adminNotes.slice(0, 600);
      }
      if (params.rejectionReason !== undefined) {
        updatePayload.rejectionReason = params.rejectionReason.slice(0, 600);
      }
      if (params.failedReason !== undefined) {
        updatePayload.failedReason = params.failedReason.slice(0, 600);
      }
      if (typeof params.confirmedDestinationAmount === 'number' && params.confirmedDestinationAmount > 0) {
        updatePayload.confirmedDestinationAmount = params.confirmedDestinationAmount;
      }
      if (params.newStatus === 'paid') {
        updatePayload.paidConfirmedAt = now;
      }

      tx.update(wRef, updatePayload);
    });

    await createNotification({
      userId: studentId,
      title: `Withdrawal ${params.newStatus.replace('_', ' ')}`,
      message:
        params.newStatus === 'paid'
          ? `Your withdrawal of ${params.withdrawal.currency} ${params.withdrawal.amount.toFixed(2)} has been paid. Ref: ${params.paymentReference}.`
          : params.newStatus === 'failed'
          ? `Your withdrawal request (${params.withdrawal.currency} ${params.withdrawal.amount.toFixed(2)}) failed. Reserved funds remain safely available in your wallet.${params.failedReason ? ` Details: ${params.failedReason}` : ''}`
          : `Your withdrawal request (${params.withdrawal.currency} ${params.withdrawal.amount.toFixed(2)}) is now ${params.newStatus.replace('_', ' ')}.${params.rejectionReason ? ` Reason: ${params.rejectionReason}` : ''}`,
      category: 'withdrawal',
    });

    await logAuditEvent({
      action: `withdrawal_${params.newStatus}`,
      targetType: 'withdrawals',
      targetId: wId,
      details: `${params.withdrawal.currency} ${params.withdrawal.amount}${params.paymentReference ? ` ref=${params.paymentReference}` : ''}`,
      actorRole: params.actorRole,
    });
    await logFinancialAuditEvent({
      action: `withdrawal_${params.newStatus}`,
      entityType: 'withdrawals',
      entityId: wId,
      providerId: params.withdrawal.providerId || params.withdrawal.paymentMethod,
      usdAmount: params.withdrawal.currency === 'USD' ? params.withdrawal.amount : undefined,
      originalAmount: params.confirmedDestinationAmount || params.withdrawal.estimatedDestinationAmount || params.withdrawal.amount,
      originalCurrency: params.withdrawal.destinationCurrency || params.withdrawal.currency,
      reference: params.paymentReference || wId,
      details: params.failedReason || params.rejectionReason || params.adminNotes || `Status moved to ${params.newStatus}`,
      actorRole: params.actorRole,
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('payment reference') || err.message.includes('already marked') || err.message.includes('Insufficient'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `withdrawals/${wId}`);
  }
}

/**
 * Atomic administrative wallet adjustment (positive credit or negative debit).
 */
export async function adjustWalletAtomic(params: {
  studentId: string;
  amount: number;
  currency: string;
  reason: string;
  actorRole: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  if (!params.reason.trim()) throw new Error('A clear reason is required for wallet adjustments.');
  if (!Number.isFinite(params.amount) || params.amount === 0) {
    throw new Error('Adjustment amount must be a non-zero number.');
  }

  const txId = makeId('tx_adj');
  const now = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const walletRef = doc(db, 'wallets', params.studentId);
    const txRef = doc(db, 'walletTransactions', txId);
    const walletSnap = await tx.get(walletRef);

    const current: Wallet = walletSnap.exists()
      ? (walletSnap.data() as Wallet)
      : {
          studentId: params.studentId,
          currency: params.currency,
          availableBalance: 0,
          pendingBalance: 0,
          totalEarned: 0,
          totalWithdrawn: 0,
          updatedAt: now,
        };

    const nextAvailable = Number((current.availableBalance + params.amount).toFixed(2));
    if (nextAvailable < 0) {
      throw new Error('Adjustment would cause a negative wallet balance.');
    }

    const nextEarned =
      params.amount > 0
        ? Number((current.totalEarned + params.amount).toFixed(2))
        : current.totalEarned;

    tx.set(walletRef, {
      ...current,
      availableBalance: nextAvailable,
      totalEarned: nextEarned,
      updatedAt: now,
    });

    tx.set(txRef, {
      transactionId: txId,
      studentId: params.studentId,
      amount: params.amount,
      currency: current.currency || params.currency,
      originalAmount: params.amount,
      originalCurrency: current.currency || params.currency,
      ...((current.currency || params.currency) === 'USD' ? { usdAmount: params.amount, exchangeRate: 1 } : {}),
      netAmount: params.amount,
      feeAmount: 0,
      auditReference: txId,
      type: 'admin_adjustment' as WalletTxType,
      status: 'completed',
      description: `Admin adjustment: ${params.reason.trim().slice(0, 320)}`,
      reference: txId,
      actorId: user.uid,
      createdAt: now,
    });
  });

  await logAuditEvent({
    action: 'wallet_admin_adjustment',
    targetType: 'wallets',
    targetId: params.studentId,
    details: `${params.amount > 0 ? '+' : ''}${params.amount} ${params.currency} — ${params.reason}`,
    actorRole: params.actorRole,
  });
  await logFinancialAuditEvent({
    action: 'wallet_admin_adjustment',
    entityType: 'wallets',
    entityId: params.studentId,
    usdAmount: params.currency === 'USD' ? params.amount : undefined,
    originalAmount: params.amount,
    originalCurrency: params.currency,
    reference: txId,
    details: params.reason,
    actorRole: params.actorRole,
  });

  return txId;
}

export async function recordReferralOnSignup(params: {
  newUserId: string;
  newUserName: string;
  newUserEmail: string;
  referralCodeUsed: string;
  settings: PlatformSettings;
}): Promise<void> {
  const code = params.referralCodeUsed.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) return;
  try {
    const codeSnap = await getDoc(doc(db, 'referralCodes', code));
    if (!codeSnap.exists()) return;
    const ownerId = codeSnap.data().ownerId as string;
    if (!ownerId || ownerId === params.newUserId) return; // Block self-referrals

    const existingQ = query(
      collection(db, 'referrals'),
      where('referredStudentId', '==', params.newUserId),
      limit(1)
    );
    const existingSnap = await getDocs(existingQ);
    if (!existingSnap.empty) return;

    const refId = `ref_${params.newUserId}`.slice(0, 128);
    await setDoc(doc(db, 'referrals', refId), {
      referrerId: ownerId,
      referredStudentId: params.newUserId,
      referredStudentName: params.newUserName.slice(0, 120),
      referredStudentEmail: params.newUserEmail.slice(0, 200),
      referralCode: code,
      status: 'pending',
      commissionAmount: params.settings.referralCommission,
      currency: params.settings.currency,
      rewardCredited: false,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Referral link registration skipped:', err);
  }
}

export function exportRowsToCsv(filename: string, rows: Record<string, unknown>[]): void {
  if (!rows.length) return;
  const headers = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach((k) => set.add(k));
      return set;
    }, new Set<string>())
  );
  const escape = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function safeMarkNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}
