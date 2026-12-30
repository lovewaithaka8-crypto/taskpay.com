import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminConfigStatus, getAdminDbOrNull } from './firebaseAdmin.js';
import { type HttpResult, requireFirebaseAuth } from './paystackCore.js';
import { checkClientOnboardingAccess } from './onboardingGuard.js';

const SUPER_ADMIN_EMAIL = 'sswastasksorg@gmail.com';
const ASSIGNMENT_ROLES = new Set([
  'super_admin',
  'admin',
  'assignment_manager',
  'assignment_reviewer',
]);

async function isAuthorizedMarketplaceStaff(db: Firestore, uid: string, email: string): Promise<boolean> {
  if (email.toLowerCase() === SUPER_ADMIN_EMAIL) return true;
  const staffSnap = await db.collection('staffProfiles').doc(uid).get();
  if (!staffSnap.exists) return false;
  const data = staffSnap.data() || {};
  if (data['active'] !== true) return false;
  const role = String(data['role'] || '');
  if (ASSIGNMENT_ROLES.has(role)) return true;
  const perms = Array.isArray(data['permissions']) ? data['permissions'] : [];
  return (
    perms.includes('manage_assignments') ||
    perms.includes('review_submissions') ||
    perms.includes('approve_submissions')
  );
}

async function createServerNotification(
  db: Firestore,
  entry: { userId: string; title: string; message: string; category: string }
): Promise<void> {
  if (!entry.userId) return;
  const id = `notif_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  await db.collection('notifications').doc(id).set({
    userId: entry.userId.slice(0, 128),
    title: entry.title.slice(0, 160),
    message: entry.message.slice(0, 1000),
    category: entry.category.slice(0, 40),
    read: false,
    createdAt: new Date().toISOString(),
  });
}

async function writeServerAudit(
  db: Firestore,
  entry: {
    actorId: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    details: string;
  }
): Promise<void> {
  const id = `audit_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  await db.collection('auditLogs').doc(id).set({
    actorId: entry.actorId,
    actorEmail: entry.actorEmail.slice(0, 200),
    actorRole: entry.actorRole.slice(0, 40),
    action: entry.action.slice(0, 120),
    targetType: entry.targetType.slice(0, 60),
    targetId: entry.targetId.slice(0, 128),
    details: entry.details.slice(0, 1000),
    createdAt: new Date().toISOString(),
  });
}

export async function handleMarketplaceStatus(): Promise<HttpResult> {
  const status = getAdminConfigStatus();
  return {
    status: 200,
    body: {
      serverTransactionsConfigured: status.hasAdminFirestoreAccess,
      firestoreDatabaseId: status.firestoreDatabaseId,
      missingEnvVars: status.missingVars,
    },
  };
}

export async function handleAcceptProposal(
  authHeader: string | undefined,
  rawBody: unknown
): Promise<HttpResult> {
  const auth = await requireFirebaseAuth(authHeader);
  if (auth.error || !auth.actor) {
    return auth.error || { status: 401, body: { error: 'Authentication required.' } };
  }
  const actor = auth.actor;

  const db = getAdminDbOrNull();
  const onboardingCheck = await checkClientOnboardingAccess(actor, db);
  if (!onboardingCheck.allowed) {
    return { status: onboardingCheck.status, body: onboardingCheck.body };
  }
  if (!db) {
    return {
      status: 503,
      body: {
        error: 'Server-side Firestore credentials are not configured in this environment.',
        code: 'ADMIN_DB_UNAVAILABLE',
      },
    };
  }

  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const proposalId = typeof body['proposalId'] === 'string' ? body['proposalId'].trim() : '';
  const feedback = typeof body['feedback'] === 'string' ? body['feedback'].trim().slice(0, 800) : '';

  if (!proposalId || !/^[a-zA-Z0-9_-]{4,128}$/.test(proposalId)) {
    return { status: 400, body: { error: 'Valid proposalId is required.' } };
  }

  try {
    const isStaff = await isAuthorizedMarketplaceStaff(db, actor.uid, actor.email);
    const propRef = db.collection('taskProposals').doc(proposalId);
    const propSnap = await propRef.get();
    if (!propSnap.exists) {
      return { status: 404, body: { error: 'Proposal not found.' } };
    }
    const proposal = propSnap.data() || {};
    const taskId = String(proposal['taskId'] || '');
    const clientId = String(proposal['clientId'] || '');
    const workerId = String(proposal['workerId'] || '');
    const workerName = String(proposal['workerName'] || 'Worker');
    const workerEmail = String(proposal['workerEmail'] || '');
    const proposedAmount = Number(proposal['proposedAmount'] || 0);

    if (!taskId || !clientId || !workerId) {
      return { status: 400, body: { error: 'Proposal record is missing required identifiers.' } };
    }

    if (actor.uid !== clientId && !isStaff) {
      return { status: 403, body: { error: 'Only the task owner or authorized staff can accept this proposal.' } };
    }

    if (proposal['status'] === 'withdrawn' || proposal['status'] === 'rejected') {
      return { status: 409, body: { error: 'This proposal can no longer be accepted.' } };
    }

    const otherSnap = await db
      .collection('taskProposals')
      .where('taskId', '==', taskId)
      .get();

    const now = new Date().toISOString();
    const taskRef = db.collection('marketplaceTasks').doc(taskId);
    const rejectedWorkerIds: string[] = [];
    let taskTitle = String(proposal['taskTitle'] || 'Task');

    await db.runTransaction(async (tx) => {
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists) {
        throw new Error('TASK_NOT_FOUND');
      }
      const taskData = taskSnap.data() || {};
      taskTitle = String(taskData['title'] || taskTitle);
      const taskStatus = String(taskData['status'] || '');
      if (!['open', 'published', 'proposal_pending', 'draft', 'under_review'].includes(taskStatus)) {
        throw new Error('TASK_NOT_OPEN');
      }

      tx.update(propRef, {
        status: 'accepted',
        clientFeedback: feedback || 'Accepted for task execution.',
        updatedAt: now,
      });

      for (const otherDoc of otherSnap.docs) {
        if (otherDoc.id === proposalId) continue;
        const other = otherDoc.data() || {};
        if (other['status'] === 'pending' || other['status'] === 'under_review') {
          tx.update(otherDoc.ref, {
            status: 'rejected',
            clientFeedback: 'Another proposal was selected for this task.',
            updatedAt: now,
          });
          if (typeof other['workerId'] === 'string') {
            rejectedWorkerIds.push(other['workerId']);
          }
        }
      }

      tx.update(taskRef, {
        status: 'assigned',
        assignedWorkerId: workerId,
        assignedWorkerName: workerName,
        assignedWorkerEmail: workerEmail,
        acceptedProposalId: proposalId,
        agreedAmount: Number.isFinite(proposedAmount) && proposedAmount > 0 ? proposedAmount : Number(taskData['budget'] || 0),
        updatedAt: now,
      });
    });

    await createServerNotification(db, {
      userId: workerId,
      title: 'Proposal Accepted — Job Assigned',
      message: `Your proposal for "${taskTitle}" was accepted. Open Accepted Jobs to start work.`,
      category: 'marketplace',
    });

    for (const otherUid of rejectedWorkerIds.slice(0, 20)) {
      await createServerNotification(db, {
        userId: otherUid,
        title: 'Proposal Update',
        message: `Another provider was selected for "${taskTitle}". Browse available jobs to submit new offers.`,
        category: 'marketplace',
      });
    }

    await writeServerAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      actorRole: isStaff && actor.uid !== clientId ? 'staff' : 'client',
      action: 'proposal_accepted_server',
      targetType: 'marketplaceTasks',
      targetId: taskId,
      details: `Accepted proposal ${proposalId} from ${workerName} (${rejectedWorkerIds.length} competing proposal(s) declined)`,
    });

    return {
      status: 200,
      body: {
        ok: true,
        taskId,
        proposalId,
        assignedWorkerId: workerId,
        declinedCount: rejectedWorkerIds.length,
        persistedServerSide: true,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to accept proposal.';
    if (msg === 'TASK_NOT_FOUND') return { status: 404, body: { error: 'Task not found.' } };
    if (msg === 'TASK_NOT_OPEN') return { status: 409, body: { error: 'Task is no longer accepting proposals.' } };
    console.error('[marketplace/accept-proposal]', msg);
    return { status: 500, body: { error: 'Server failed to accept proposal.' } };
  }
}

export async function handleReviewWork(
  authHeader: string | undefined,
  rawBody: unknown
): Promise<HttpResult> {
  const auth = await requireFirebaseAuth(authHeader);
  if (auth.error || !auth.actor) {
    return auth.error || { status: 401, body: { error: 'Authentication required.' } };
  }
  const actor = auth.actor;

  const db = getAdminDbOrNull();
  const onboardingCheck = await checkClientOnboardingAccess(actor, db);
  if (!onboardingCheck.allowed) {
    return { status: onboardingCheck.status, body: onboardingCheck.body };
  }
  if (!db) {
    return {
      status: 503,
      body: {
        error: 'Server-side Firestore credentials are not configured in this environment.',
        code: 'ADMIN_DB_UNAVAILABLE',
      },
    };
  }

  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const taskId = typeof body['taskId'] === 'string' ? body['taskId'].trim() : '';
  const decision = typeof body['decision'] === 'string' ? body['decision'].trim() : '';
  const notes = typeof body['notes'] === 'string' ? body['notes'].trim().slice(0, 1500) : '';
  const submissionId = typeof body['submissionId'] === 'string' ? body['submissionId'].trim() : '';

  if (!taskId || !/^[a-zA-Z0-9_-]{4,128}$/.test(taskId)) {
    return { status: 400, body: { error: 'Valid taskId is required.' } };
  }
  if (!['approve', 'correction', 'under_admin_review', 'cancel'].includes(decision)) {
    return { status: 400, body: { error: 'Invalid review decision.' } };
  }
  if (decision === 'correction' && !notes) {
    return { status: 400, body: { error: 'Correction instructions are required.' } };
  }

  try {
    const isStaff = await isAuthorizedMarketplaceStaff(db, actor.uid, actor.email);
    const taskRef = db.collection('marketplaceTasks').doc(taskId);
    const portalSettingsSnap = await db.collection('platformSettings').doc('portal').get();
    const rawCommission = portalSettingsSnap.exists
      ? Number(portalSettingsSnap.data()?.['platformCommissionPercent'])
      : 10;
    const commissionPct = Number.isFinite(rawCommission)
      ? Math.max(0, Math.min(50, rawCommission))
      : 10;

    const now = new Date().toISOString();
    const txId = `tx_mkt_${taskId}`.slice(0, 128);
    let workerId = '';
    let taskTitle = '';
    let currency = 'KES';
    let workerNet = 0;
    let platformFee = 0;
    let alreadyCredited = false;

    await db.runTransaction(async (tx) => {
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists) throw new Error('TASK_NOT_FOUND');
      const taskData = taskSnap.data() || {};
      const clientId = String(taskData['clientId'] || '');
      const currentStatus = String(taskData['status'] || '');
      workerId = String(taskData['assignedWorkerId'] || '');
      taskTitle = String(taskData['title'] || 'Marketplace Task');
      currency = String(taskData['currency'] || 'KES');

      if (actor.uid !== clientId && !isStaff) {
        throw new Error('FORBIDDEN');
      }
      if ((currentStatus === 'completed' || currentStatus === 'cancelled') && decision !== 'approve') {
        throw new Error('TASK_CLOSED');
      }

      if (decision === 'correction') {
        tx.update(taskRef, {
          status: 'correction_requested',
          correctionNotes: notes,
          ...(isStaff ? { adminNotes: notes } : {}),
          updatedAt: now,
        });
        if (submissionId && /^[a-zA-Z0-9_-]{4,128}$/.test(submissionId)) {
          const subRef = db.collection('taskSubmissions').doc(submissionId);
          const subSnap = await tx.get(subRef);
          if (subSnap.exists && subSnap.data()?.['taskId'] === taskId) {
            tx.update(subRef, {
              status: 'correction_requested',
              reviewerFeedback: notes,
              reviewedBy: actor.uid,
              reviewedAt: now,
              updatedAt: now,
            });
          }
        }
        return;
      }

      if (decision === 'under_admin_review') {
        tx.update(taskRef, {
          status: 'under_admin_review',
          ...(notes ? { adminNotes: notes } : {}),
          updatedAt: now,
        });
        return;
      }

      if (decision === 'cancel') {
        tx.update(taskRef, {
          status: 'cancelled',
          cancellationReason: notes || 'Cancelled after review.',
          updatedAt: now,
        });
        return;
      }

      // decision === 'approve': complete task + idempotently credit worker net earnings
      const grossAmount = Number(taskData['agreedAmount'] ?? taskData['budget'] ?? 0);
      platformFee = Number(((grossAmount * commissionPct) / 100).toFixed(2));
      workerNet = Number(Math.max(0, grossAmount - platformFee).toFixed(2));

      if (taskData['rewardCredited'] === true) {
        alreadyCredited = true;
      }

      const ledgerRef = db.collection('walletTransactions').doc(txId);
      const ledgerSnap = await tx.get(ledgerRef);
      const walletRef = workerId ? db.collection('wallets').doc(workerId) : null;
      const walletSnap = walletRef ? await tx.get(walletRef) : null;

      if (workerId && walletRef && !alreadyCredited && !ledgerSnap.exists && workerNet > 0) {
        const currentWallet = walletSnap && walletSnap.exists ? walletSnap.data() || {} : {};
        const prevAvail = Number(currentWallet['availableBalance'] || 0);
        const prevEarned = Number(currentWallet['totalEarned'] || 0);
        const prevPending = Number(currentWallet['pendingBalance'] || 0);
        const prevWithdrawn = Number(currentWallet['totalWithdrawn'] || 0);
        const prevAssign = Number(currentWallet['totalAssignmentEarnings'] || 0);

        tx.set(ledgerRef, {
          transactionId: txId,
          studentId: workerId,
          amount: workerNet,
          currency,
          originalAmount: grossAmount,
          originalCurrency: currency,
          feeAmount: platformFee,
          netAmount: workerNet,
          auditReference: taskId,
          type: 'assignment_reward',
          status: 'completed',
          description: `Marketplace job completed: ${taskTitle.slice(0, 160)} (net after ${commissionPct}% fee)`,
          reference: taskId,
          actorId: actor.uid,
          createdAt: now,
        });

        tx.set(walletRef, {
          studentId: workerId,
          currency: String(currentWallet['currency'] || currency),
          availableBalance: Number((prevAvail + workerNet).toFixed(2)),
          pendingBalance: Number(prevPending.toFixed(2)),
          totalEarned: Number((prevEarned + workerNet).toFixed(2)),
          totalWithdrawn: Number(prevWithdrawn.toFixed(2)),
          totalAssignmentEarnings: Number((prevAssign + workerNet).toFixed(2)),
          updatedAt: now,
        });
      }

      tx.update(taskRef, {
        status: 'completed',
        completedAt: now,
        ...(isStaff && notes ? { adminNotes: notes } : {}),
        ...(workerId && !alreadyCredited ? { rewardCredited: true, completedTxId: txId, platformFeeAmount: platformFee, workerNetAmount: workerNet } : {}),
        updatedAt: now,
      });

      if (submissionId && /^[a-zA-Z0-9_-]{4,128}$/.test(submissionId)) {
        const subRef = db.collection('taskSubmissions').doc(submissionId);
        const subSnap = await tx.get(subRef);
        if (subSnap.exists && subSnap.data()?.['taskId'] === taskId) {
          tx.update(subRef, {
            status: 'approved',
            reviewerFeedback: notes || 'Approved and completed.',
            reviewedBy: actor.uid,
            reviewedAt: now,
            updatedAt: now,
          });
        }
      }
    });

    if (workerId) {
      if (decision === 'approve') {
        await createServerNotification(db, {
          userId: workerId,
          title: 'Work Approved & Earnings Credited',
          message: alreadyCredited
            ? `"${taskTitle}" has been marked Completed.`
            : `"${taskTitle}" was approved. Net earnings of ${currency} ${workerNet.toFixed(2)} (after ${commissionPct}% platform fee) have been credited to your wallet.`,
          category: 'marketplace',
        });
      } else if (decision === 'correction') {
        await createServerNotification(db, {
          userId: workerId,
          title: 'Correction Requested',
          message: `Revisions were requested on "${taskTitle}": ${notes.slice(0, 200)}`,
          category: 'marketplace',
        });
      }
    }

    await writeServerAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      actorRole: isStaff ? 'staff' : 'client',
      action: `marketplace_review_${decision}`,
      targetType: 'marketplaceTasks',
      targetId: taskId,
      details:
        decision === 'approve'
          ? `Approved "${taskTitle}". Net credited: ${currency} ${workerNet} (fee: ${platformFee}, tx: ${txId}, alreadyCredited: ${alreadyCredited})`
          : notes || `Decision: ${decision}`,
    });

    return {
      status: 200,
      body: {
        ok: true,
        taskId,
        decision,
        rewardCredited: decision === 'approve' && Boolean(workerId),
        alreadyCredited,
        workerNetAmount: decision === 'approve' ? workerNet : undefined,
        platformFeeAmount: decision === 'approve' ? platformFee : undefined,
        transactionId: decision === 'approve' && workerId ? txId : undefined,
        persistedServerSide: true,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to review work.';
    if (msg === 'TASK_NOT_FOUND') return { status: 404, body: { error: 'Task not found.' } };
    if (msg === 'FORBIDDEN') return { status: 403, body: { error: 'You are not authorized to review this task.' } };
    if (msg === 'TASK_CLOSED') return { status: 409, body: { error: 'Completed or cancelled tasks cannot be reopened or cancelled.' } };
    console.error('[marketplace/review-work]', msg);
    return { status: 500, body: { error: 'Server failed to complete review action.' } };
  }
}
