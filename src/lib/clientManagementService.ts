import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  AdminApprovalRequest,
  AdminAuditLogRecord,
  AdminNoteCategory,
  AdminNotePriority,
  ClientAccountRestriction,
  ClientActivityCategory,
  ClientManagementRecord,
  ClientPlanType,
  ClientReportExport,
  ClientSecurityEvent,
  InvestigationEvidenceItem,
  InvestigationSeverity,
  InvestigationStatus,
  ProfileFieldDiff,
  RestrictableFeature,
  WorkplaceSettingsDoc,
} from './clientManagementTypes';
import {
  DEFAULT_WORKPLACE_SETTINGS,
  canApproveRequest,
  createDefaultClientManagementRecord,
} from './clientManagementUtils';

export interface AdminActor {
  uid: string;
  fullName: string;
  role: string;
}

export async function getWorkplaceSettings(): Promise<WorkplaceSettingsDoc> {
  const snap = await getDoc(doc(db, 'platformSettings', 'clientWorkplace'));
  if (!snap.exists()) return { ...DEFAULT_WORKPLACE_SETTINGS };
  return { ...DEFAULT_WORKPLACE_SETTINGS, ...(snap.data() as Partial<WorkplaceSettingsDoc>) };
}

export async function saveWorkplaceSettings(
  settings: WorkplaceSettingsDoc,
  actor: AdminActor,
  reason: string
): Promise<void> {
  const now = new Date().toISOString();
  const payload: WorkplaceSettingsDoc = {
    ...settings,
    updatedAt: now,
    updatedBy: actor.uid,
  };
  await setDoc(doc(db, 'platformSettings', 'clientWorkplace'), payload, { merge: true });
  await writeAdminAuditLog({
    actor,
    action: 'update_workplace_settings',
    targetType: 'settings',
    targetId: 'clientWorkplace',
    reason: reason.trim() || 'Updated Client Management Workplace configuration',
    details: `Threshold: ${payload.highValueAdjustmentThreshold}, Single limit: ${payload.singleAdminAdjustmentLimit}`,
  });
}

export async function writeAdminAuditLog(params: {
  actor: AdminActor;
  action: string;
  targetType: AdminAuditLogRecord['targetType'];
  targetId: string;
  targetClientId?: string;
  reason: string;
  details: string;
  beforeSnapshot?: string;
  afterSnapshot?: string;
}): Promise<string> {
  const now = new Date().toISOString();
  const ref = await addDoc(collection(db, 'adminAuditLogs'), {
    actorId: params.actor.uid,
    actorName: params.actor.fullName,
    actorRole: params.actor.role,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    ...(params.targetClientId ? { targetClientId: params.targetClientId } : {}),
    reason: params.reason.slice(0, 800),
    details: params.details.slice(0, 2000),
    ...(params.beforeSnapshot ? { beforeSnapshot: params.beforeSnapshot.slice(0, 2000) } : {}),
    ...(params.afterSnapshot ? { afterSnapshot: params.afterSnapshot.slice(0, 2000) } : {}),
    createdAt: now,
  });
  return ref.id;
}

export async function logClientActivity(params: {
  clientId: string;
  category: ClientActivityCategory;
  action: string;
  description: string;
  actor: AdminActor;
  visibleToClient: boolean;
  referenceId?: string;
}): Promise<void> {
  await addDoc(collection(db, 'clientActivityEvents'), {
    clientId: params.clientId,
    category: params.category,
    action: params.action.slice(0, 120),
    description: params.description.slice(0, 1000),
    actorId: params.actor.uid,
    actorName: params.actor.fullName,
    actorRole: params.actor.role,
    visibleToClient: params.visibleToClient,
    ...(params.referenceId ? { referenceId: params.referenceId } : {}),
    createdAt: new Date().toISOString(),
  });
}

export async function logClientSecurityEvent(params: {
  clientId: string;
  eventType: ClientSecurityEvent['eventType'];
  summary: string;
  severity: ClientSecurityEvent['severity'];
  actor: AdminActor;
}): Promise<void> {
  await addDoc(collection(db, 'clientSecurityEvents'), {
    clientId: params.clientId,
    eventType: params.eventType,
    summary: params.summary.slice(0, 1000),
    severity: params.severity,
    actorId: params.actor.uid,
    actorName: params.actor.fullName,
    actorRole: params.actor.role,
    createdAt: new Date().toISOString(),
  });
}

export async function getOrDefaultClientManagementRecord(
  clientId: string
): Promise<ClientManagementRecord> {
  const snap = await getDoc(doc(db, 'clientManagementRecords', clientId));
  if (!snap.exists()) return createDefaultClientManagementRecord(clientId);
  return {
    ...createDefaultClientManagementRecord(clientId),
    ...(snap.data() as Partial<ClientManagementRecord>),
    clientId,
  };
}

export async function upsertClientManagementRecord(
  clientId: string,
  patch: Partial<ClientManagementRecord>,
  actor: AdminActor
): Promise<void> {
  const current = await getOrDefaultClientManagementRecord(clientId);
  const now = new Date().toISOString();
  await setDoc(
    doc(db, 'clientManagementRecords', clientId),
    {
      ...current,
      ...patch,
      clientId,
      updatedAt: now,
      updatedBy: actor.uid,
    },
    { merge: true }
  );
}

export async function recordProfileChange(params: {
  clientId: string;
  actor: AdminActor;
  reason: string;
  changes: ProfileFieldDiff[];
}): Promise<void> {
  await addDoc(collection(db, 'clientProfileChangeHistory'), {
    clientId: params.clientId,
    changedBy: params.actor.uid,
    changedByName: params.actor.fullName,
    changedByRole: params.actor.role,
    reason: params.reason.slice(0, 800),
    changes: params.changes,
    createdAt: new Date().toISOString(),
  });
  await writeAdminAuditLog({
    actor: params.actor,
    action: 'edit_client_profile',
    targetType: 'client',
    targetId: params.clientId,
    targetClientId: params.clientId,
    reason: params.reason,
    details: params.changes.map((c) => `${c.label}: "${c.previousValue}" → "${c.newValue}"`).join('; '),
  });
  await logClientActivity({
    clientId: params.clientId,
    category: 'profile',
    action: 'Profile updated by administration',
    description: `Fields updated: ${params.changes.map((c) => c.label).join(', ')}.`,
    actor: params.actor,
    visibleToClient: true,
  });
}

export async function addClientAdminNote(params: {
  clientId: string;
  noteText: string;
  category: AdminNoteCategory;
  priority: AdminNotePriority;
  actor: AdminActor;
}): Promise<string> {
  const now = new Date().toISOString();
  const ref = await addDoc(collection(db, 'clientAdminNotes'), {
    clientId: params.clientId,
    noteText: params.noteText.trim().slice(0, 3000),
    category: params.category,
    priority: params.priority,
    createdBy: params.actor.uid,
    createdByName: params.actor.fullName,
    createdByRole: params.actor.role,
    createdAt: now,
    updatedAt: now,
  });
  await writeAdminAuditLog({
    actor: params.actor,
    action: 'add_internal_note',
    targetType: 'note',
    targetId: ref.id,
    targetClientId: params.clientId,
    reason: `Internal note (${params.category}, ${params.priority})`,
    details: 'Added private staff-only note (hidden from client).',
  });
  return ref.id;
}

export async function createClientRestriction(params: {
  clientId: string;
  restrictionType: ClientAccountRestriction['restrictionType'];
  affectedFeatures: RestrictableFeature[];
  reasonCategory: string;
  reason: string;
  clientExplanation: string;
  expiresAt?: string;
  actor: AdminActor;
  notifyClient?: boolean;
}): Promise<string> {
  const now = new Date().toISOString();
  const ref = await addDoc(collection(db, 'clientAccountRestrictions'), {
    clientId: params.clientId,
    restrictionType: params.restrictionType,
    affectedFeatures: params.affectedFeatures,
    reasonCategory: params.reasonCategory,
    reason: params.reason.trim().slice(0, 1000),
    clientExplanation: params.clientExplanation.trim().slice(0, 1000),
    effectiveAt: now,
    ...(params.expiresAt ? { expiresAt: params.expiresAt } : {}),
    status: 'active',
    createdBy: params.actor.uid,
    createdByName: params.actor.fullName,
    createdAt: now,
    updatedAt: now,
  });

  // Refresh cached restrictedFeatures on clientManagementRecords
  const existing = await getOrDefaultClientManagementRecord(params.clientId);
  const mergedFeatures = Array.from(
    new Set([...(existing.restrictedFeatures || []), ...params.affectedFeatures])
  );
  const nextWarningCount =
    params.restrictionType === 'warning' ? (existing.warningCount || 0) + 1 : existing.warningCount || 0;

  await upsertClientManagementRecord(
    params.clientId,
    {
      restrictedFeatures: mergedFeatures,
      warningCount: nextWarningCount,
      ...(params.restrictionType === 'warning'
        ? { lastWarningAt: now, lastWarningMessage: params.clientExplanation.trim().slice(0, 600) }
        : {}),
    },
    params.actor
  );

  await logClientSecurityEvent({
    clientId: params.clientId,
    eventType:
      params.restrictionType === 'suspension'
        ? 'account_suspended'
        : params.restrictionType === 'warning'
        ? 'warning_issued'
        : params.restrictionType === 'deactivation'
        ? 'account_deactivated'
        : 'account_restricted',
    summary: `${params.restrictionType}: ${params.reason}`,
    severity: params.restrictionType === 'warning' ? 'warning' : 'high',
    actor: params.actor,
  });

  await writeAdminAuditLog({
    actor: params.actor,
    action: `apply_${params.restrictionType}`,
    targetType: 'restriction',
    targetId: ref.id,
    targetClientId: params.clientId,
    reason: params.reason,
    details: `Features: ${params.affectedFeatures.join(', ') || 'none'}${params.expiresAt ? ` · Expires: ${params.expiresAt}` : ''}`,
  });

  await logClientActivity({
    clientId: params.clientId,
    category: 'security',
    action:
      params.restrictionType === 'warning'
        ? 'Account warning issued'
        : params.restrictionType === 'suspension'
        ? 'Account suspended'
        : params.restrictionType === 'deactivation'
        ? 'Account deactivated'
        : 'Feature restriction applied',
    description: params.clientExplanation || params.reason,
    actor: params.actor,
    visibleToClient: true,
    referenceId: ref.id,
  });

  if (params.notifyClient !== false) {
    await addDoc(collection(db, 'notifications'), {
      userId: params.clientId,
      title:
        params.restrictionType === 'warning'
          ? 'Account Warning Notice'
          : params.restrictionType === 'suspension'
          ? 'Account Suspended'
          : 'Account Access Update',
      message: params.clientExplanation || params.reason,
      type: 'warning',
      read: false,
      createdAt: now,
    });
  }

  return ref.id;
}

export async function liftClientRestriction(params: {
  restrictionId: string;
  clientId: string;
  liftReason: string;
  actor: AdminActor;
}): Promise<void> {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'clientAccountRestrictions', params.restrictionId), {
    status: 'lifted',
    liftedBy: params.actor.uid,
    liftedByName: params.actor.fullName,
    liftedAt: now,
    liftReason: params.liftReason.trim().slice(0, 600),
    updatedAt: now,
  });

  // Recompute remaining active restrictions
  const activeSnap = await getDocs(
    query(
      collection(db, 'clientAccountRestrictions'),
      where('clientId', '==', params.clientId),
      where('status', '==', 'active'),
      limit(50)
    )
  );
  const featureSet = new Set<RestrictableFeature>();
  activeSnap.forEach((d) => {
    const data = d.data() as ClientAccountRestriction;
    if (data.expiresAt && new Date(data.expiresAt).getTime() <= Date.now()) return;
    for (const f of data.affectedFeatures || []) featureSet.add(f);
  });

  await upsertClientManagementRecord(
    params.clientId,
    { restrictedFeatures: Array.from(featureSet) },
    params.actor
  );

  await writeAdminAuditLog({
    actor: params.actor,
    action: 'lift_restriction',
    targetType: 'restriction',
    targetId: params.restrictionId,
    targetClientId: params.clientId,
    reason: params.liftReason,
    details: 'Restriction lifted and active feature list recomputed.',
  });

  await logClientActivity({
    clientId: params.clientId,
    category: 'security',
    action: 'Restriction lifted',
    description: params.liftReason,
    actor: params.actor,
    visibleToClient: true,
    referenceId: params.restrictionId,
  });
}

export async function applyClientEntitlement(params: {
  clientId: string;
  patch: {
    planType?: ClientPlanType;
    premiumActive?: boolean;
    premiumStatus?: ClientManagementRecord['premiumStatus'];
    premiumExpiresAt?: string;
    premiumNote?: string;
    registrationFeeWaived?: boolean;
    activationFeeWaived?: boolean;
    freeRegistrationGranted?: boolean;
    discountPercent?: number;
  };
  reason: string;
  actor: AdminActor;
  notifyClient?: boolean;
}): Promise<void> {
  const now = new Date().toISOString();
  await upsertClientManagementRecord(
    params.clientId,
    {
      ...params.patch,
      ...(params.patch.premiumActive ? { premiumGrantedBy: params.actor.uid, premiumGrantedAt: now } : {}),
    },
    params.actor
  );

  if (params.patch.activationFeeWaived || params.patch.freeRegistrationGranted) {
    await updateDoc(doc(db, 'users', params.clientId), {
      workplaceActivated: true,
      workplaceActivatedAt: now,
      activationPaymentRef: params.patch.freeRegistrationGranted ? 'ADMIN_FREE_GRANT' : 'ADMIN_FEE_WAIVED',
      updatedAt: now,
    }).catch(() => undefined);
  }

  await writeAdminAuditLog({
    actor: params.actor,
    action: 'update_client_entitlement',
    targetType: 'entitlement',
    targetId: params.clientId,
    targetClientId: params.clientId,
    reason: params.reason,
    details: JSON.stringify(params.patch),
  });

  await logClientActivity({
    clientId: params.clientId,
    category: 'premium',
    action: 'Membership entitlement updated',
    description: params.reason,
    actor: params.actor,
    visibleToClient: true,
  });

  if (params.notifyClient !== false) {
    await addDoc(collection(db, 'notifications'), {
      userId: params.clientId,
      title: 'Membership & Entitlement Update',
      message: params.reason,
      type: 'info',
      read: false,
      createdAt: now,
    });
  }
}

export async function createClientInvestigation(params: {
  clientId: string;
  title: string;
  description: string;
  severity: InvestigationSeverity;
  signals: string[];
  actor: AdminActor;
}): Promise<string> {
  const now = new Date().toISOString();
  const ref = await addDoc(collection(db, 'clientInvestigations'), {
    clientId: params.clientId,
    title: params.title.trim().slice(0, 160),
    description: params.description.trim().slice(0, 2000),
    severity: params.severity,
    status: 'open',
    signals: params.signals,
    evidence: [],
    openedBy: params.actor.uid,
    openedByName: params.actor.fullName,
    createdAt: now,
    updatedAt: now,
  });
  await logClientSecurityEvent({
    clientId: params.clientId,
    eventType: 'investigation_opened',
    summary: `Investigation opened: ${params.title}`,
    severity: params.severity === 'critical' || params.severity === 'high' ? 'high' : 'warning',
    actor: params.actor,
  });
  await writeAdminAuditLog({
    actor: params.actor,
    action: 'open_investigation',
    targetType: 'investigation',
    targetId: ref.id,
    targetClientId: params.clientId,
    reason: params.title,
    details: `Severity: ${params.severity}. Signals: ${params.signals.join(', ') || 'none'}`,
  });
  return ref.id;
}

export async function updateClientInvestigation(params: {
  investigationId: string;
  clientId: string;
  status: InvestigationStatus;
  resolutionSummary?: string;
  newEvidence?: Omit<InvestigationEvidenceItem, 'id' | 'addedBy' | 'addedByName' | 'addedAt'>;
  existingEvidence: InvestigationEvidenceItem[];
  actor: AdminActor;
}): Promise<void> {
  const now = new Date().toISOString();
  const nextEvidence = params.newEvidence
    ? [
        ...params.existingEvidence,
        {
          id: `ev_${Date.now()}`,
          summary: params.newEvidence.summary.trim().slice(0, 1000),
          ...(params.newEvidence.reference ? { reference: params.newEvidence.reference.trim().slice(0, 120) } : {}),
          addedBy: params.actor.uid,
          addedByName: params.actor.fullName,
          addedAt: now,
        },
      ]
    : params.existingEvidence;

  const isClosing = params.status === 'resolved' || params.status === 'dismissed';
  await updateDoc(doc(db, 'clientInvestigations', params.investigationId), {
    status: params.status,
    evidence: nextEvidence,
    ...(params.resolutionSummary ? { resolutionSummary: params.resolutionSummary.trim().slice(0, 1500) } : {}),
    ...(isClosing ? { closedBy: params.actor.uid, closedByName: params.actor.fullName, closedAt: now } : {}),
    updatedAt: now,
  });
  await writeAdminAuditLog({
    actor: params.actor,
    action: 'update_investigation',
    targetType: 'investigation',
    targetId: params.investigationId,
    targetClientId: params.clientId,
    reason: params.resolutionSummary || `Status set to ${params.status}`,
    details: params.newEvidence ? `Added evidence: ${params.newEvidence.summary}` : `Status → ${params.status}`,
  });
}

export async function createApprovalRequest(params: {
  actionType: AdminApprovalRequest['actionType'];
  targetClientId: string;
  targetClientName: string;
  targetClientEmail: string;
  amount?: number;
  currency?: string;
  reason: string;
  reference?: string;
  payloadSummary: string;
  payloadData?: Record<string, string | number | boolean>;
  actor: AdminActor;
}): Promise<string> {
  const now = new Date().toISOString();
  const ref = await addDoc(collection(db, 'adminApprovalRequests'), {
    actionType: params.actionType,
    targetClientId: params.targetClientId,
    targetClientName: params.targetClientName,
    targetClientEmail: params.targetClientEmail,
    ...(typeof params.amount === 'number' ? { amount: Number(params.amount.toFixed(2)) } : {}),
    ...(params.currency ? { currency: params.currency } : {}),
    reason: params.reason.trim().slice(0, 1000),
    ...(params.reference ? { reference: params.reference.trim().slice(0, 120) } : {}),
    payloadSummary: params.payloadSummary.trim().slice(0, 1000),
    ...(params.payloadData ? { payloadData: params.payloadData } : {}),
    status: 'pending',
    requesterId: params.actor.uid,
    requesterName: params.actor.fullName,
    requesterRole: params.actor.role,
    createdAt: now,
    updatedAt: now,
  });

  await writeAdminAuditLog({
    actor: params.actor,
    action: 'create_approval_request',
    targetType: 'approval',
    targetId: ref.id,
    targetClientId: params.targetClientId,
    reason: params.reason,
    details: `${params.actionType}: ${params.payloadSummary}`,
  });

  return ref.id;
}

export async function decideApprovalRequest(params: {
  request: AdminApprovalRequest;
  decision: 'approved' | 'rejected';
  decisionNote: string;
  actor: AdminActor;
  hasApprovalPermission: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const check = canApproveRequest(params.request, params.actor.uid, params.hasApprovalPermission);
  if (!check.allowed) {
    return { ok: false, error: check.reason };
  }

  const now = new Date().toISOString();
  const reqRef = doc(db, 'adminApprovalRequests', params.request.id);

  if (params.decision === 'rejected') {
    await updateDoc(reqRef, {
      status: 'rejected',
      approverId: params.actor.uid,
      approverName: params.actor.fullName,
      approverRole: params.actor.role,
      decisionNote: params.decisionNote.trim().slice(0, 800),
      decidedAt: now,
      updatedAt: now,
    });
    await writeAdminAuditLog({
      actor: params.actor,
      action: 'reject_approval_request',
      targetType: 'approval',
      targetId: params.request.id,
      targetClientId: params.request.targetClientId,
      reason: params.decisionNote,
      details: `Rejected ${params.request.actionType}`,
    });
    return { ok: true };
  }

  // Execute approved action atomically where applicable
  try {
    const isWalletOp =
      params.request.actionType === 'wallet_credit' ||
      params.request.actionType === 'wallet_debit' ||
      params.request.actionType === 'wallet_correction' ||
      params.request.actionType === 'wallet_reversal';

    if (isWalletOp) {
      const signedAmount = Number(params.request.amount || 0);
      if (!signedAmount || Number.isNaN(signedAmount)) {
        throw new Error('Adjustment amount is missing or invalid.');
      }
      const delta =
        params.request.actionType === 'wallet_debit' ? -Math.abs(signedAmount) : signedAmount;
      const walletRef = doc(db, 'wallets', params.request.targetClientId);
      const txId = `tx_adj_${params.request.id}`;
      const txRef = doc(db, 'walletTransactions', txId);

      await runTransaction(db, async (tx) => {
        const existingTx = await tx.get(txRef);
        if (existingTx.exists()) return; // Idempotency guard

        const walletSnap = await tx.get(walletRef);
        const curAvail = walletSnap.exists() ? Number(walletSnap.data().availableBalance || 0) : 0;
        const curPending = walletSnap.exists() ? Number(walletSnap.data().pendingBalance || 0) : 0;
        const curEarned = walletSnap.exists() ? Number(walletSnap.data().totalEarned || 0) : 0;
        const curWithdrawn = walletSnap.exists() ? Number(walletSnap.data().totalWithdrawn || 0) : 0;
        const currency = walletSnap.exists()
          ? String(walletSnap.data().currency || 'USD')
          : params.request.currency || 'USD';

        const nextAvail = Number((curAvail + delta).toFixed(2));
        if (nextAvail < 0) {
          throw new Error('Insufficient available balance for debit adjustment.');
        }

        if (walletSnap.exists()) {
          tx.update(walletRef, {
            availableBalance: nextAvail,
            totalEarned: delta > 0 ? Number((curEarned + delta).toFixed(2)) : curEarned,
            updatedAt: now,
          });
        } else {
          tx.set(walletRef, {
            userId: params.request.targetClientId,
            currency,
            availableBalance: nextAvail,
            pendingBalance: curPending,
            totalEarned: delta > 0 ? delta : 0,
            totalWithdrawn: curWithdrawn,
            updatedAt: now,
          });
        }

        tx.set(txRef, {
          userId: params.request.targetClientId,
          type: 'admin_adjustment',
          amount: delta,
          currency,
          status: 'completed',
          reference: params.request.reference || txId,
          description: `Approved ledger adjustment: ${params.request.reason}`,
          createdBy: params.actor.uid,
          createdAt: now,
        });

        tx.update(reqRef, {
          status: 'executed',
          approverId: params.actor.uid,
          approverName: params.actor.fullName,
          approverRole: params.actor.role,
          decisionNote: params.decisionNote.trim().slice(0, 800),
          decidedAt: now,
          executedAt: now,
          updatedAt: now,
        });
      });

      await addDoc(collection(db, 'financialAuditLogs'), {
        eventType: 'dual_approved_wallet_adjustment',
        userId: params.request.targetClientId,
        reference: params.request.id,
        amount: delta,
        currency: params.request.currency || 'USD',
        previousBalance: null,
        actorId: params.actor.uid,
        actorName: params.actor.fullName,
        reason: `${params.request.reason} (Requested by ${params.request.requesterName}, Approved by ${params.actor.fullName})`,
        createdAt: now,
      }).catch(() => undefined);

      await addDoc(collection(db, 'notifications'), {
        userId: params.request.targetClientId,
        title: 'Wallet Ledger Adjustment',
        message: `Your wallet ledger was adjusted by ${delta >= 0 ? '+' : ''}${delta.toFixed(2)} ${params.request.currency || 'USD'}. Reason: ${params.request.reason}`,
        type: 'payment',
        read: false,
        createdAt: now,
      });
    } else if (params.request.actionType === 'account_deletion_request') {
      await upsertClientManagementRecord(
        params.request.targetClientId,
        {
          deletionRequested: true,
          deletionRequestedAt: now,
          deletionRequestReason: params.request.reason,
          deletionRequestId: params.request.id,
          deactivatedAt: now,
          deactivationReason: 'Approved deletion workflow (financial/audit records preserved).',
          deactivatedBy: params.actor.uid,
        },
        params.actor
      );
      await updateDoc(doc(db, 'users', params.request.targetClientId), {
        accountStatus: 'deactivated',
        restrictedReason: 'Account deactivated under approved deletion request. Financial & audit history retained.',
        updatedAt: now,
      }).catch(() => undefined);
      await updateDoc(reqRef, {
        status: 'executed',
        approverId: params.actor.uid,
        approverName: params.actor.fullName,
        approverRole: params.actor.role,
        decisionNote: params.decisionNote.trim().slice(0, 800),
        decidedAt: now,
        executedAt: now,
        updatedAt: now,
      });
    } else {
      await updateDoc(reqRef, {
        status: 'approved',
        approverId: params.actor.uid,
        approverName: params.actor.fullName,
        approverRole: params.actor.role,
        decisionNote: params.decisionNote.trim().slice(0, 800),
        decidedAt: now,
        updatedAt: now,
      });
    }

    await writeAdminAuditLog({
      actor: params.actor,
      action: 'approve_and_execute_request',
      targetType: 'approval',
      targetId: params.request.id,
      targetClientId: params.request.targetClientId,
      reason: params.decisionNote || params.request.reason,
      details: `Approved ${params.request.actionType} (requested by ${params.request.requesterName})`,
    });

    await logClientActivity({
      clientId: params.request.targetClientId,
      category: isWalletOp ? 'wallet' : 'account',
      action: isWalletOp ? 'Approved wallet adjustment executed' : 'Dual-approved administrative action',
      description: params.request.reason,
      actor: params.actor,
      visibleToClient: isWalletOp,
      referenceId: params.request.id,
    });

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Execution failed.';
    await updateDoc(reqRef, {
      status: 'failed',
      approverId: params.actor.uid,
      approverName: params.actor.fullName,
      approverRole: params.actor.role,
      decisionNote: params.decisionNote.trim().slice(0, 800),
      executionError: message.slice(0, 500),
      decidedAt: now,
      updatedAt: now,
    }).catch(() => undefined);
    return { ok: false, error: message };
  }
}

export async function logReportExport(params: {
  exportType: ClientReportExport['exportType'];
  format: ClientReportExport['format'];
  rowCount: number;
  filterSummary: string;
  targetClientId?: string;
  actor: AdminActor;
}): Promise<void> {
  await addDoc(collection(db, 'clientReportExports'), {
    exportType: params.exportType,
    format: params.format,
    rowCount: params.rowCount,
    filterSummary: params.filterSummary.slice(0, 500),
    ...(params.targetClientId ? { targetClientId: params.targetClientId } : {}),
    exportedBy: params.actor.uid,
    exportedByName: params.actor.fullName,
    exportedByRole: params.actor.role,
    createdAt: new Date().toISOString(),
  });
  await writeAdminAuditLog({
    actor: params.actor,
    action: 'export_report',
    targetType: 'report',
    targetId: params.exportType,
    ...(params.targetClientId ? { targetClientId: params.targetClientId } : {}),
    reason: `Exported ${params.format.toUpperCase()} report (${params.rowCount} rows)`,
    details: params.filterSummary,
  });
}

export async function fetchPendingApprovals(): Promise<AdminApprovalRequest[]> {
  const snap = await getDocs(
    query(collection(db, 'adminApprovalRequests'), orderBy('createdAt', 'desc'), limit(150))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminApprovalRequest, 'id'>) }));
}

export async function fetchAdminAuditLogs(maxRows = 250): Promise<AdminAuditLogRecord[]> {
  const snap = await getDocs(
    query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(maxRows))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAuditLogRecord, 'id'>) }));
}
