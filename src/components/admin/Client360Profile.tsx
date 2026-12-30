import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Crown,
  Download,
  FileText,
  History,
  KeyRound,
  LifeBuoy,
  Lock,
  Mail,
  MessageSquare,
  Printer,
  RefreshCw,
  Shield,
  ShieldAlert,
  StickyNote,
  User,
  Video,
  Wallet,
} from 'lucide-react';
import { auth, db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import {
  ClientAccountRestriction,
  ClientActivityEvent,
  ClientAdminNote,
  ClientInvestigation,
  ClientManagementRecord,
  ClientPlanType,
  ClientProfileChangeEntry,
  ClientSecurityEvent,
  EnrichedClientRow,
  InvestigationSeverity,
  InvestigationStatus,
  RestrictableFeature,
  WorkplaceSettingsDoc,
} from '../../lib/clientManagementTypes';
import {
  CLIENT_PROFILE_FIELD_LABELS,
  RESTRICTABLE_FEATURES,
  buildCsvDocument,
  createDefaultClientManagementRecord,
  diffProfileFields,
  downloadCsvFile,
  evaluateSecuritySignals,
  requiresDualApproval,
} from '../../lib/clientManagementUtils';
import {
  AdminActor,
  addClientAdminNote,
  applyClientEntitlement,
  createApprovalRequest,
  createClientInvestigation,
  createClientRestriction,
  liftClientRestriction,
  logClientActivity,
  logClientSecurityEvent,
  logReportExport,
  recordProfileChange,
  updateClientInvestigation,
  upsertClientManagementRecord,
  writeAdminAuditLog,
} from '../../lib/clientManagementService';
import {
  EmptyState,
  LoadingRows,
  StatusBadge,
  StatusText,
  dangerBtnClass,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../UIPrimitives';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';

type ProfileTabKey =
  | 'overview'
  | 'personal'
  | 'account'
  | 'wallet'
  | 'transactions'
  | 'deposits'
  | 'withdrawals'
  | 'tasks'
  | 'proposals'
  | 'assessments'
  | 'premium'
  | 'complaints'
  | 'communication'
  | 'security'
  | 'activity'
  | 'notes';

const PROFILE_TABS: Array<{ key: ProfileTabKey; label: string; icon: React.ReactNode }> = [
  { key: 'overview', label: 'Overview', icon: <User className="w-3.5 h-3.5" /> },
  { key: 'personal', label: 'Personal Details', icon: <FileText className="w-3.5 h-3.5" /> },
  { key: 'account', label: 'Account Management', icon: <Shield className="w-3.5 h-3.5" /> },
  { key: 'wallet', label: 'Wallet', icon: <Wallet className="w-3.5 h-3.5" /> },
  { key: 'transactions', label: 'Transactions', icon: <History className="w-3.5 h-3.5" /> },
  { key: 'deposits', label: 'Deposits', icon: <CreditCard className="w-3.5 h-3.5" /> },
  { key: 'withdrawals', label: 'Withdrawals', icon: <Download className="w-3.5 h-3.5" /> },
  { key: 'tasks', label: 'Tasks', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
  { key: 'proposals', label: 'Proposals', icon: <FileText className="w-3.5 h-3.5" /> },
  { key: 'assessments', label: 'Video Assessments', icon: <Video className="w-3.5 h-3.5" /> },
  { key: 'premium', label: 'Premium and Activation', icon: <Crown className="w-3.5 h-3.5" /> },
  { key: 'complaints', label: 'Complaints', icon: <LifeBuoy className="w-3.5 h-3.5" /> },
  { key: 'communication', label: 'Communication', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  { key: 'security', label: 'Security', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  { key: 'activity', label: 'Activity History', icon: <History className="w-3.5 h-3.5" /> },
  { key: 'notes', label: 'Admin Notes', icon: <StickyNote className="w-3.5 h-3.5" /> },
];

interface Client360ProfileProps {
  clientId: string;
  initialSummary?: EnrichedClientRow | null;
  workplaceSettings: WorkplaceSettingsDoc;
  phoneCountsMap: Map<string, number>;
  onBack: () => void;
  onDataChanged: () => void;
}

export function Client360Profile({
  clientId,
  initialSummary,
  workplaceSettings,
  phoneCountsMap,
  onBack,
  onDataChanged,
}: Client360ProfileProps) {
  const { userRecord, effectiveRole, hasPermission } = useAuth();
  const { pushToast: rawPushToast } = usePlatform();
  const pushToast = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => rawPushToast(message, type),
    [rawPushToast]
  );
  const [activeTab, setActiveTab] = useState<ProfileTabKey>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [userDoc, setUserDoc] = useState<Record<string, any> | null>(null);
  const [profileDoc, setProfileDoc] = useState<Record<string, any> | null>(null);
  const [mgmtDoc, setMgmtDoc] = useState<ClientManagementRecord>(
    createDefaultClientManagementRecord(clientId)
  );
  const [walletDoc, setWalletDoc] = useState<Record<string, any> | null>(null);
  const [transactions, setTransactions] = useState<Array<Record<string, any>>>([]);
  const [withdrawals, setWithdrawals] = useState<Array<Record<string, any>>>([]);
  const [activationPayments, setActivationPayments] = useState<Array<Record<string, any>>>([]);
  const [tasks, setTasks] = useState<Array<Record<string, any>>>([]);
  const [proposals, setProposals] = useState<Array<Record<string, any>>>([]);
  const [assessments, setAssessments] = useState<Array<Record<string, any>>>([]);
  const [complaints, setComplaints] = useState<Array<Record<string, any>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, any>>>([]);
  const [restrictions, setRestrictions] = useState<ClientAccountRestriction[]>([]);
  const [profileChanges, setProfileChanges] = useState<ClientProfileChangeEntry[]>([]);
  const [adminNotes, setAdminNotes] = useState<ClientAdminNote[]>([]);
  const [investigations, setInvestigations] = useState<ClientInvestigation[]>([]);
  const [securityEvents, setSecurityEvents] = useState<ClientSecurityEvent[]>([]);
  const [activityEvents, setActivityEvents] = useState<ClientActivityEvent[]>([]);

  // Form states
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    country: '',
    institution: '',
    bio: '',
    preferredPaymentMethod: '',
    preferredPaymentAccount: '',
    reason: '',
  });

  const [restrictionForm, setRestrictionForm] = useState({
    restrictionType: 'feature_restriction' as ClientAccountRestriction['restrictionType'],
    affectedFeatures: [] as RestrictableFeature[],
    reasonCategory: workplaceSettings.restrictionReasons[0] || 'Policy review',
    reason: '',
    clientExplanation: '',
    expiresAt: '',
  });
  const [statusReason, setStatusReason] = useState('');
  const [deletionReason, setDeletionReason] = useState('');

  const [walletAdjForm, setWalletAdjForm] = useState({
    actionType: 'wallet_credit' as 'wallet_credit' | 'wallet_debit' | 'wallet_correction' | 'wallet_reversal',
    amount: '',
    reference: '',
    reason: '',
  });

  const [entitlementForm, setEntitlementForm] = useState({
    planType: 'premium' as ClientPlanType,
    premiumExpiresAt: '',
    discountPercent: '0',
    reason: '',
  });

  const [commForm, setCommForm] = useState({
    channel: 'notification_and_email' as 'notification' | 'notification_and_email',
    subject: '',
    message: '',
  });

  const [noteForm, setNoteForm] = useState({
    category: 'general' as ClientAdminNote['category'],
    priority: 'normal' as ClientAdminNote['priority'],
    noteText: '',
  });

  const [invForm, setInvForm] = useState({
    title: '',
    severity: 'medium' as InvestigationSeverity,
    description: '',
  });
  const [evidenceText, setEvidenceText] = useState<Record<string, string>>({});
  const [activityFilter, setActivityFilter] = useState('all');

  const actor: AdminActor = useMemo(
    () => ({
      uid: userRecord?.uid || '',
      fullName: userRecord?.fullName || 'Administrator',
      role: effectiveRole,
    }),
    [userRecord, effectiveRole]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        uSnap,
        pSnap,
        mSnap,
        wSnap,
        txSnap,
        wdSnap,
        actPaySnap,
        taskSnap,
        propSnap,
        vaSnap,
        compSnap,
        notifSnap,
        resSnap,
        chgSnap,
        noteSnap,
        invSnap,
        secSnap,
        evSnap,
      ] = await Promise.all([
        getDoc(doc(db, 'users', clientId)).catch(() => null),
        getDoc(doc(db, 'studentProfiles', clientId)).catch(() => null),
        getDoc(doc(db, 'clientManagementRecords', clientId)).catch(() => null),
        getDoc(doc(db, 'wallets', clientId)).catch(() => null),
        getDocs(query(collection(db, 'walletTransactions'), where('userId', '==', clientId), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'withdrawals'), where('userId', '==', clientId), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'activationPayments'), where('userId', '==', clientId), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'marketplaceTasks'), where('clientId', '==', clientId), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'taskProposals'), where('workerId', '==', clientId), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'videoAssessmentSubmissions'), where('clientId', '==', clientId), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'clientComplaints'), where('clientId', '==', clientId), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'notifications'), where('userId', '==', clientId), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'clientAccountRestrictions'), where('clientId', '==', clientId), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'clientProfileChangeHistory'), where('clientId', '==', clientId), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'clientAdminNotes'), where('clientId', '==', clientId), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'clientInvestigations'), where('clientId', '==', clientId), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'clientSecurityEvents'), where('clientId', '==', clientId), limit(80))).catch(() => null),
        getDocs(query(collection(db, 'clientActivityEvents'), where('clientId', '==', clientId), orderBy('createdAt', 'desc'), limit(120))).catch(() =>
          getDocs(query(collection(db, 'clientActivityEvents'), where('clientId', '==', clientId), limit(120))).catch(() => null)
        ),
      ]);

      const uData: Record<string, any> | null = uSnap?.exists() ? { id: uSnap.id, ...(uSnap.data() as Record<string, any>) } : null;
      const pData: Record<string, any> | null = pSnap?.exists() ? { id: pSnap.id, ...(pSnap.data() as Record<string, any>) } : null;
      const mData: ClientManagementRecord = mSnap?.exists()
        ? { ...createDefaultClientManagementRecord(clientId), ...(mSnap.data() as Partial<ClientManagementRecord>), clientId }
        : createDefaultClientManagementRecord(clientId);

      setUserDoc(uData);
      setProfileDoc(pData);
      setMgmtDoc(mData);
      setWalletDoc(wSnap?.exists() ? { id: wSnap.id, ...wSnap.data() } : null);

      const sortByCreatedDesc = (a: Record<string, any>, b: Record<string, any>) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''));

      setTransactions((txSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortByCreatedDesc));
      setWithdrawals((wdSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortByCreatedDesc));
      setActivationPayments((actPaySnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortByCreatedDesc));
      setTasks((taskSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortByCreatedDesc));
      setProposals((propSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortByCreatedDesc));
      setAssessments((vaSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortByCreatedDesc));
      setComplaints((compSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortByCreatedDesc));
      setNotifications((notifSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortByCreatedDesc));
      setRestrictions(
        (resSnap?.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientAccountRestriction, 'id'>) })) || []).sort(sortByCreatedDesc)
      );
      setProfileChanges(
        (chgSnap?.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientProfileChangeEntry, 'id'>) })) || []).sort(sortByCreatedDesc)
      );
      setAdminNotes(
        (noteSnap?.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientAdminNote, 'id'>) })) || []).sort(sortByCreatedDesc)
      );
      setInvestigations(
        (invSnap?.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientInvestigation, 'id'>) })) || []).sort(sortByCreatedDesc)
      );
      setSecurityEvents(
        (secSnap?.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientSecurityEvent, 'id'>) })) || []).sort(sortByCreatedDesc)
      );
      setActivityEvents(
        (evSnap?.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClientActivityEvent, 'id'>) })) || []).sort(sortByCreatedDesc)
      );

      setEditForm({
        fullName: String(pData?.fullName || uData?.fullName || initialSummary?.fullName || ''),
        phone: String(pData?.phone || uData?.phone || initialSummary?.phone || ''),
        country: String(pData?.country || uData?.country || initialSummary?.country || ''),
        institution: String(pData?.institution || ''),
        bio: String(pData?.bio || ''),
        preferredPaymentMethod: String(pData?.preferredPaymentMethod || ''),
        preferredPaymentAccount: String(pData?.preferredPaymentAccount || ''),
        reason: '',
      });
    } catch {
      pushToast('error', 'Failed to load full client 360° profile.');
    } finally {
      setLoading(false);
    }
  }, [clientId, initialSummary, pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const displayName = String(profileDoc?.fullName || userDoc?.fullName || initialSummary?.fullName || 'Client');
  const displayEmail = String(profileDoc?.email || userDoc?.email || initialSummary?.email || '');
  const displayPhone = String(profileDoc?.phone || userDoc?.phone || initialSummary?.phone || '');
  const accountStatus = String(userDoc?.accountStatus || profileDoc?.accountStatus || initialSummary?.accountStatus || 'pending_approval');
  const currency = String(walletDoc?.currency || initialSummary?.currency || 'USD');
  const availableBalance = Number(walletDoc?.availableBalance || 0);
  const pendingBalance = Number(walletDoc?.pendingBalance || 0);
  const deposits = useMemo(
    () => transactions.filter((t) => t.type === 'collection_deposit' || t.type === 'assignment_reward' || t.type === 'video_reward'),
    [transactions]
  );

  const securitySignals = useMemo(
    () =>
      evaluateSecuritySignals({
        emailVerified: Boolean(userDoc?.emailVerified),
        warningCount: mgmtDoc.warningCount || 0,
        failedWithdrawalsCount: withdrawals.filter((w) => w.status === 'failed').length,
        suspiciousVideoCount: assessments.filter((a) => Boolean(a.suspiciousActivity)).length,
        openComplaintsCount: complaints.filter((c) => !['resolved', 'closed'].includes(c.status)).length,
        phoneMatchesCount: displayPhone ? phoneCountsMap.get(displayPhone.trim().toLowerCase()) || 1 : 0,
        requiresFurtherVerification: Boolean(mgmtDoc.requiresFurtherVerification),
      }),
    [userDoc, mgmtDoc, withdrawals, assessments, complaints, displayPhone, phoneCountsMap]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.reason.trim()) {
      pushToast('error', 'A mandatory reason is required for every admin profile edit.');
      return;
    }
    const before: Record<string, string | undefined> = {
      fullName: String(profileDoc?.fullName || userDoc?.fullName || ''),
      phone: String(profileDoc?.phone || userDoc?.phone || ''),
      country: String(profileDoc?.country || userDoc?.country || ''),
      institution: String(profileDoc?.institution || ''),
      bio: String(profileDoc?.bio || ''),
      preferredPaymentMethod: String(profileDoc?.preferredPaymentMethod || ''),
      preferredPaymentAccount: String(profileDoc?.preferredPaymentAccount || ''),
    };
    const after: Record<string, string | undefined> = {
      fullName: editForm.fullName,
      phone: editForm.phone,
      country: editForm.country,
      institution: editForm.institution,
      bio: editForm.bio,
      preferredPaymentMethod: editForm.preferredPaymentMethod,
      preferredPaymentAccount: editForm.preferredPaymentAccount,
    };
    const diffs = diffProfileFields(before, after, CLIENT_PROFILE_FIELD_LABELS);
    if (diffs.length === 0) {
      pushToast('info', 'No field changes detected.');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      if (profileDoc) {
        await updateDoc(doc(db, 'studentProfiles', clientId), {
          ...after,
          updatedAt: now,
        });
      }
      if (userDoc) {
        await updateDoc(doc(db, 'users', clientId), {
          fullName: editForm.fullName.trim(),
          phone: editForm.phone.trim(),
          country: editForm.country.trim(),
          updatedAt: now,
        }).catch(() => undefined);
      }
      await recordProfileChange({ clientId, actor, reason: editForm.reason.trim(), changes: diffs });
      pushToast('success', 'Profile updated and diff recorded in history.');
      setEditForm((prev) => ({ ...prev, reason: '' }));
      await loadAll();
      onDataChanged();
    } catch {
      pushToast('error', 'Could not update profile fields.');
    } finally {
      setSaving(false);
    }
  };

  const handleAccountStatusAction = async (
    nextStatus: 'active' | 'pending_review' | 'suspended' | 'restricted' | 'deactivated',
    label: string
  ) => {
    if (!statusReason.trim()) {
      pushToast('error', 'Please enter a reason before updating account status.');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'users', clientId), {
        accountStatus: nextStatus,
        restrictedReason: nextStatus === 'active' ? '' : statusReason.trim().slice(0, 500),
        updatedAt: now,
      });
      if (profileDoc) {
        await updateDoc(doc(db, 'studentProfiles', clientId), {
          accountStatus: nextStatus,
          updatedAt: now,
        }).catch(() => undefined);
      }
      if (nextStatus === 'active') {
        await upsertClientManagementRecord(
          clientId,
          {
            requiresFurtherVerification: false,
            verifiedBy: actor.uid,
            verifiedAt: now,
          },
          actor
        );
      }
      if (nextStatus === 'pending_review') {
        await upsertClientManagementRecord(
          clientId,
          {
            requiresFurtherVerification: true,
            verificationFlagReason: statusReason.trim(),
            verificationFlaggedBy: actor.uid,
            verificationFlaggedAt: now,
          },
          actor
        );
      }
      if (nextStatus === 'deactivated') {
        await upsertClientManagementRecord(
          clientId,
          {
            deactivatedAt: now,
            deactivationReason: statusReason.trim(),
            deactivatedBy: actor.uid,
          },
          actor
        );
      }
      await writeAdminAuditLog({
        actor,
        action: `account_status_${nextStatus}`,
        targetType: 'client',
        targetId: clientId,
        targetClientId: clientId,
        reason: statusReason.trim(),
        details: `${label} (previous status: ${accountStatus})`,
      });
      await logClientSecurityEvent({
        clientId,
        eventType:
          nextStatus === 'suspended'
            ? 'account_suspended'
            : nextStatus === 'deactivated'
            ? 'account_deactivated'
            : nextStatus === 'pending_review'
            ? 'verification_flagged'
            : 'account_reactivated',
        summary: `${label}: ${statusReason.trim()}`,
        severity: nextStatus === 'active' ? 'info' : 'warning',
        actor,
      });
      await logClientActivity({
        clientId,
        category: 'account',
        action: label,
        description: statusReason.trim(),
        actor,
        visibleToClient: true,
      });
      pushToast('success', `${label} completed.`);
      setStatusReason('');
      await loadAll();
      onDataChanged();
    } catch {
      pushToast('error', 'Failed to update account status. Check your RBAC permissions.');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyRestriction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restrictionForm.reason.trim() || !restrictionForm.clientExplanation.trim()) {
      pushToast('error', 'Internal reason and client-facing explanation are required.');
      return;
    }
    setSaving(true);
    try {
      await createClientRestriction({
        clientId,
        restrictionType: restrictionForm.restrictionType,
        affectedFeatures: restrictionForm.affectedFeatures,
        reasonCategory: restrictionForm.reasonCategory,
        reason: restrictionForm.reason,
        clientExplanation: restrictionForm.clientExplanation,
        expiresAt: restrictionForm.expiresAt ? new Date(restrictionForm.expiresAt).toISOString() : undefined,
        actor,
      });
      pushToast('success', 'Restriction / warning recorded.');
      setRestrictionForm({
        restrictionType: 'feature_restriction',
        affectedFeatures: [],
        reasonCategory: workplaceSettings.restrictionReasons[0] || 'Policy review',
        reason: '',
        clientExplanation: '',
        expiresAt: '',
      });
      await loadAll();
      onDataChanged();
    } catch {
      pushToast('error', 'Failed to apply restriction.');
    } finally {
      setSaving(false);
    }
  };

  const handleLiftRestriction = async (restrictionId: string) => {
    const reason = statusReason.trim() || 'Reviewed and lifted by administrator';
    setSaving(true);
    try {
      await liftClientRestriction({ restrictionId, clientId, liftReason: reason, actor });
      pushToast('success', 'Restriction lifted.');
      await loadAll();
      onDataChanged();
    } catch {
      pushToast('error', 'Could not lift restriction.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!displayEmail) {
      pushToast('error', 'No verified email address on record.');
      return;
    }
    setSaving(true);
    try {
      await sendPasswordResetEmail(auth, displayEmail);
      await logClientSecurityEvent({
        clientId,
        eventType: 'password_reset_triggered',
        summary: `Password reset email triggered for ${displayEmail}`,
        severity: 'info',
        actor,
      });
      await writeAdminAuditLog({
        actor,
        action: 'trigger_password_reset',
        targetType: 'client',
        targetId: clientId,
        targetClientId: clientId,
        reason: 'Administrator triggered password reset email',
        details: `Sent via Firebase Auth to ${displayEmail}`,
      });
      pushToast('success', `Password reset email dispatched to ${displayEmail}.`);
      await loadAll();
    } catch {
      pushToast('error', 'Could not dispatch password reset email right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestSessionRevocation = async () => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await upsertClientManagementRecord(
        clientId,
        {
          sessionRevokeRequestedAt: now,
          sessionRevokeRequestedBy: actor.uid,
        },
        actor
      );
      await logClientSecurityEvent({
        clientId,
        eventType: 'session_revocation_requested',
        summary: 'Session revocation flagged (server-side Firebase Admin SDK required to execute revokeRefreshTokens).',
        severity: 'warning',
        actor,
      });
      await writeAdminAuditLog({
        actor,
        action: 'request_session_revocation',
        targetType: 'client',
        targetId: clientId,
        targetClientId: clientId,
        reason: statusReason.trim() || 'Force logout requested',
        details: 'Queued locally; requires configured Firebase Admin SDK service account to revoke refresh tokens globally.',
      });
      pushToast(
        'info',
        'Session revocation logged. Note: global refresh-token revocation requires a configured Firebase Admin SDK server credential.'
      );
      await loadAll();
    } catch {
      pushToast('error', 'Could not record session revocation request.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletionRequest = async () => {
    if (!deletionReason.trim()) {
      pushToast('error', 'Provide a reason for the account deletion request.');
      return;
    }
    setSaving(true);
    try {
      await createApprovalRequest({
        actionType: 'account_deletion_request',
        targetClientId: clientId,
        targetClientName: displayName,
        targetClientEmail: displayEmail,
        reason: deletionReason.trim(),
        payloadSummary: `Request deactivation/deletion workflow for ${displayName} (${displayEmail}). Financial & audit logs remain permanently preserved.`,
        actor,
      });
      pushToast('success', 'Deletion request submitted to the dual-approval queue.');
      setDeletionReason('');
    } catch {
      pushToast('error', 'Failed to submit deletion request.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitWalletAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(walletAdjForm.amount);
    if (!numericAmount || Number.isNaN(numericAmount) || !walletAdjForm.reason.trim()) {
      pushToast('error', 'Enter a valid non-zero amount and mandatory reason.');
      return;
    }
    const needsDual = requiresDualApproval(walletAdjForm.actionType, numericAmount, workplaceSettings);
    setSaving(true);
    try {
      await createApprovalRequest({
        actionType: walletAdjForm.actionType,
        targetClientId: clientId,
        targetClientName: displayName,
        targetClientEmail: displayEmail,
        amount: numericAmount,
        currency,
        reference: walletAdjForm.reference.trim() || undefined,
        reason: walletAdjForm.reason.trim(),
        payloadSummary: `${formatStatusLabel(walletAdjForm.actionType)} of ${numericAmount.toFixed(2)} ${currency}${needsDual ? ' (Dual approval required)' : ' (Queued for independent review)'}`,
        actor,
      });
      pushToast(
        'success',
        'Wallet ledger adjustment submitted to the dual-approval queue. Another authorized admin must approve before funds move.'
      );
      setWalletAdjForm({ actionType: 'wallet_credit', amount: '', reference: '', reason: '' });
    } catch {
      pushToast('error', 'Failed to queue wallet adjustment request.');
    } finally {
      setSaving(false);
    }
  };

  const handleEntitlementAction = async (
    patch: Parameters<typeof applyClientEntitlement>[0]['patch'],
    defaultReason: string
  ) => {
    const reason = entitlementForm.reason.trim() || defaultReason;
    setSaving(true);
    try {
      await applyClientEntitlement({ clientId, patch, reason, actor });
      pushToast('success', 'Membership entitlement updated and logged.');
      setEntitlementForm((prev) => ({ ...prev, reason: '' }));
      await loadAll();
      onDataChanged();
    } catch {
      pushToast('error', 'Failed to update entitlement.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendCommunication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commForm.subject.trim() || !commForm.message.trim()) {
      pushToast('error', 'Subject and message body are required.');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'notifications'), {
        userId: clientId,
        title: commForm.subject.trim().slice(0, 140),
        message: commForm.message.trim().slice(0, 2000),
        type: 'info',
        read: false,
        createdAt: now,
      });

      let emailResultNote = 'In-app notification queued.';
      if (commForm.channel === 'notification_and_email' && displayEmail) {
        try {
          await triggerAutomatedEmail({
            eventType: 'admin_custom_notice',
            entityId: clientId,
            discriminator: `${Date.now()}`,
          });
          emailResultNote = 'In-app notification sent & email notification triggered via email engine.';
        } catch {
          emailResultNote = 'In-app notification sent. Email delivery engine returned an error or is not configured.';
        }
      }

      await writeAdminAuditLog({
        actor,
        action: 'send_client_communication',
        targetType: 'communication',
        targetId: clientId,
        targetClientId: clientId,
        reason: commForm.subject.trim(),
        details: emailResultNote,
      });
      await logClientActivity({
        clientId,
        category: 'admin',
        action: `Message from administration: ${commForm.subject.trim()}`,
        description: commForm.message.trim().slice(0, 300),
        actor,
        visibleToClient: true,
      });
      pushToast('success', emailResultNote);
      setCommForm({ channel: 'notification_and_email', subject: '', message: '' });
      await loadAll();
    } catch {
      pushToast('error', 'Failed to send communication.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteForm.noteText.trim()) return;
    setSaving(true);
    try {
      await addClientAdminNote({
        clientId,
        noteText: noteForm.noteText,
        category: noteForm.category,
        priority: noteForm.priority,
        actor,
      });
      pushToast('success', 'Private staff note saved (hidden from client).');
      setNoteForm({ category: 'general', priority: 'normal', noteText: '' });
      await loadAll();
    } catch {
      pushToast('error', 'Could not save internal note.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invForm.title.trim() || !invForm.description.trim()) return;
    setSaving(true);
    try {
      await createClientInvestigation({
        clientId,
        title: invForm.title,
        description: invForm.description,
        severity: invForm.severity,
        signals: securitySignals.map((s) => s.label),
        actor,
      });
      pushToast('success', 'Investigation opened.');
      setInvForm({ title: '', severity: 'medium', description: '' });
      await loadAll();
    } catch {
      pushToast('error', 'Failed to open investigation.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateInvestigation = async (inv: ClientInvestigation, nextStatus: InvestigationStatus) => {
    const note = (evidenceText[inv.id] || '').trim();
    setSaving(true);
    try {
      await updateClientInvestigation({
        investigationId: inv.id,
        clientId,
        status: nextStatus,
        existingEvidence: inv.evidence || [],
        newEvidence: note ? { summary: note } : undefined,
        resolutionSummary: nextStatus === 'resolved' || nextStatus === 'dismissed' ? note || `Marked ${nextStatus}` : undefined,
        actor,
      });
      pushToast('success', `Investigation updated to ${formatStatusLabel(nextStatus)}.`);
      setEvidenceText((prev) => ({ ...prev, [inv.id]: '' }));
      await loadAll();
    } catch {
      pushToast('error', 'Failed to update investigation.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportClientTransactions = async () => {
    const headers = ['ID', 'Type', 'Amount', 'Currency', 'Status', 'Reference', 'Description', 'Created At'];
    const rows = transactions.map((t) => [
      t.id,
      t.type,
      t.amount,
      t.currency || currency,
      t.status,
      t.reference || '',
      t.description || '',
      t.createdAt || '',
    ]);
    downloadCsvFile(`taskpay-client-${clientId.slice(0, 8)}-transactions.csv`, buildCsvDocument(headers, rows));
    await logReportExport({
      exportType: 'client_transactions_csv',
      format: 'csv',
      rowCount: rows.length,
      filterSummary: `Client 360 transaction export for ${displayEmail || clientId}`,
      targetClientId: clientId,
      actor,
    }).catch(() => undefined);
    pushToast('success', `Exported ${rows.length} transaction(s).`);
  };

  const handlePrintProfile = async () => {
    await logReportExport({
      exportType: 'client_profile_print',
      format: 'print_pdf',
      rowCount: 1,
      filterSummary: `Printable Client 360 snapshot for ${displayEmail || clientId}`,
      targetClientId: clientId,
      actor,
    }).catch(() => undefined);
    window.print();
  };

  const filteredActivity = useMemo(
    () =>
      activityFilter === 'all'
        ? activityEvents
        : activityEvents.filter((ev) => ev.category === activityFilter),
    [activityEvents, activityFilter]
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className={secondaryBtnClass}>
          <ArrowLeft className="w-4 h-4" /> Back to Directory
        </button>
        <LoadingRows rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6">
        <div className="flex items-start gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[#CBD5E1] hover:text-white cursor-pointer no-print"
            aria-label="Back to clients directory"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-12 h-12 rounded-2xl bg-[#00D98B]/15 border border-[#00D98B]/30 flex items-center justify-center text-[#00D98B] font-bold text-lg shrink-0">
            {displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-bold text-[#F8FAFC] truncate">{displayName}</h2>
              <StatusText status={accountStatus} />
              {mgmtDoc.premiumActive && (
                <StatusBadge label="Premium" className="text-[#FBBF24]" />
              )}
              {mgmtDoc.requiresFurtherVerification && (
                <StatusBadge label="Verification Flagged" className="text-amber-300" />
              )}
            </div>
            <p className="text-sm text-[#94A3B8] mt-0.5 truncate">{displayEmail || 'No email on record'}</p>
            <p className="text-xs text-[#64748B] font-mono mt-1">ID: {clientId}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button type="button" onClick={() => void loadAll()} className={secondaryBtnClass}>
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <button type="button" onClick={() => void handlePrintProfile()} className={secondaryBtnClass}>
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      {/* 16-tab navigation bar */}
      <div className="flex flex-wrap gap-1.5 bg-[#080F1B] border border-white/[0.07] rounded-2xl p-2 no-print">
        {PROFILE_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab.key
                ? 'bg-[#00D98B]/15 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-4">
              <p className="text-xs text-[#94A3B8]">Available Balance</p>
              <p className="text-xl font-bold font-mono text-[#00D98B] mt-1">{formatMoney(availableBalance, currency)}</p>
            </div>
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-4">
              <p className="text-xs text-[#94A3B8]">Pending Balance</p>
              <p className="text-xl font-bold font-mono text-[#38BDF8] mt-1">{formatMoney(pendingBalance, currency)}</p>
            </div>
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-4">
              <p className="text-xs text-[#94A3B8]">Tasks Posted / Completed</p>
              <p className="text-xl font-bold font-mono text-[#F8FAFC] mt-1">
                {tasks.length} / {tasks.filter((t) => t.status === 'completed').length}
              </p>
            </div>
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-4">
              <p className="text-xs text-[#94A3B8]">Open Complaints</p>
              <p className="text-xl font-bold font-mono text-amber-300 mt-1">
                {complaints.filter((c) => !['resolved', 'closed'].includes(c.status)).length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-5 space-y-3 text-sm">
              <h3 className="font-semibold text-[#F8FAFC]">Account Summary</h3>
              <dl className="grid grid-cols-2 gap-y-2.5 text-xs">
                <dt className="text-[#94A3B8]">Email Address</dt>
                <dd className="text-[#F8FAFC] truncate">{displayEmail || 'Not provided'}</dd>
                <dt className="text-[#94A3B8]">Email Verified</dt>
                <dd className={userDoc?.emailVerified ? 'text-[#00D98B] font-semibold' : 'text-amber-300 font-semibold'}>
                  {userDoc?.emailVerified ? 'Yes (Firebase Verified)' : 'No (Pending Verification)'}
                </dd>
                <dt className="text-[#94A3B8]">Last Verification Email</dt>
                <dd className="text-[#F8FAFC]">
                  {(() => {
                    const ev = securityEvents.find((e) =>
                      e.eventType === 'verification_resent' && e.summary.toLowerCase().includes('requested')
                    );
                    return ev ? formatDateTime(ev.createdAt) : 'Not recorded';
                  })()}
                </dd>
                <dt className="text-[#94A3B8]">Email Verified Date</dt>
                <dd className="text-[#F8FAFC]">
                  {(() => {
                    const ev = securityEvents.find((e) =>
                      e.summary.toLowerCase().includes('email address verified')
                    );
                    return ev ? formatDateTime(ev.createdAt) : userDoc?.emailVerified ? 'Verified (legacy)' : '—';
                  })()}
                </dd>
                <dt className="text-[#94A3B8]">Phone</dt>
                <dd className="text-[#F8FAFC]">{displayPhone || 'Not provided'}</dd>
                <dt className="text-[#94A3B8]">Country</dt>
                <dd className="text-[#F8FAFC]">{String(profileDoc?.country || userDoc?.country || 'Not provided')}</dd>
                <dt className="text-[#94A3B8]">Plan</dt>
                <dd className="text-[#F8FAFC] capitalize">{mgmtDoc.planType} ({formatStatusLabel(mgmtDoc.premiumStatus)})</dd>
                <dt className="text-[#94A3B8]">Workplace Activated</dt>
                <dd className="text-[#F8FAFC]">{userDoc?.workplaceActivated ? 'Yes' : 'No'}</dd>
                <dt className="text-[#94A3B8]">Active Restrictions</dt>
                <dd className="text-[#F8FAFC]">{mgmtDoc.restrictedFeatures?.length || 0} feature(s)</dd>
                <dt className="text-[#94A3B8]">Registered</dt>
                <dd className="text-[#F8FAFC]">{formatDateTime(String(userDoc?.createdAt || profileDoc?.createdAt || ''))}</dd>
                <dt className="text-[#94A3B8]">Warnings Issued</dt>
                <dd className="text-[#F8FAFC]">{mgmtDoc.warningCount || 0}</dd>
              </dl>
            </div>

            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-5 space-y-3">
              <h3 className="font-semibold text-[#F8FAFC]">Security Review Signals</h3>
              <p className="text-xs text-[#94A3B8]">
                Signals support human review only and do not constitute proof of fraud or real-world identity.
              </p>
              {securitySignals.length === 0 ? (
                <p className="text-xs text-[#00D98B] flex items-center gap-2 pt-2">
                  <CheckCircle2 className="w-4 h-4" /> No elevated review signals detected.
                </p>
              ) : (
                <ul className="space-y-2">
                  {securitySignals.map((sig) => (
                    <li
                      key={sig.code}
                      className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3 text-xs"
                    >
                      <p className="font-semibold text-amber-300">{sig.label}</p>
                      <p className="text-[#94A3B8] mt-0.5">{sig.detail}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: Personal Details */}
      {activeTab === 'personal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveProfile} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-[#F8FAFC]">Edit Permitted Client Fields</h3>
            <p className="text-xs text-[#94A3B8]">
              Sensitive credentials (passwords, tokens, API keys) are never displayed or editable here.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Full Name</label>
                <input
                  className={inputClass}
                  value={editForm.fullName}
                  onChange={(e) => setEditForm((p) => ({ ...p, fullName: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Phone</label>
                <input
                  className={inputClass}
                  value={editForm.phone}
                  onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelClass}>Country</label>
                <input
                  className={inputClass}
                  value={editForm.country}
                  onChange={(e) => setEditForm((p) => ({ ...p, country: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelClass}>Organization / Institution</label>
                <input
                  className={inputClass}
                  value={editForm.institution}
                  onChange={(e) => setEditForm((p) => ({ ...p, institution: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelClass}>Preferred Payout Method</label>
                <input
                  className={inputClass}
                  value={editForm.preferredPaymentMethod}
                  onChange={(e) => setEditForm((p) => ({ ...p, preferredPaymentMethod: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelClass}>Preferred Payout Account</label>
                <input
                  className={inputClass}
                  value={editForm.preferredPaymentAccount}
                  onChange={(e) => setEditForm((p) => ({ ...p, preferredPaymentAccount: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Bio / Summary</label>
              <textarea
                rows={3}
                className={inputClass}
                value={editForm.bio}
                onChange={(e) => setEditForm((p) => ({ ...p, bio: e.target.value }))}
              />
            </div>
            <div>
              <label className={labelClass}>Mandatory Reason for Edit *</label>
              <input
                className={inputClass}
                placeholder="e.g., Corrected spelling per verified client support ticket"
                value={editForm.reason}
                onChange={(e) => setEditForm((p) => ({ ...p, reason: e.target.value }))}
                required
              />
            </div>
            <button type="submit" disabled={saving || !hasPermission('manage_students')} className={primaryBtnClass}>
              Save Changes & Record Diff
            </button>
          </form>

          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-[#F8FAFC]">Profile Change History</h3>
            {profileChanges.length === 0 ? (
              <EmptyState title="No admin edits recorded" description="Every change made here records original value, new value, actor, reason, and timestamp." />
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {profileChanges.map((entry) => (
                  <div key={entry.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#F8FAFC]">{entry.changedByName}</span>
                      <span className="text-[#64748B]">{formatDateTime(entry.createdAt)}</span>
                    </div>
                    <p className="text-[#94A3B8]">Reason: {entry.reason}</p>
                    {entry.changes.map((c, idx) => (
                      <p key={idx} className="text-[#CBD5E1] font-mono text-[11px]">
                        {c.label}: &quot;{c.previousValue}&quot; → &quot;{c.newValue}&quot;
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: Account Management */}
      {activeTab === 'account' && (
        <div className="space-y-6">
          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-[#F8FAFC]">Lifecycle Status Controls</h3>
            <div>
              <label className={labelClass}>Reason / Operational Explanation (required for status actions)</label>
              <input
                className={inputClass}
                placeholder="State the clear reason recorded in the audit log..."
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAccountStatusAction('active', 'Verify / Reactivate Account')}
                className={primaryBtnClass}
              >
                <CheckCircle2 className="w-4 h-4" /> Verify / Reactivate
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAccountStatusAction('pending_review', 'Flag for Verification Review')}
                className={secondaryBtnClass}
              >
                <AlertTriangle className="w-4 h-4" /> Flag for Verification
              </button>
              <button
                type="button"
                disabled={saving || !hasPermission('suspend_accounts')}
                onClick={() => void handleAccountStatusAction('suspended', 'Suspend Account')}
                className={dangerBtnClass}
              >
                <Ban className="w-4 h-4" /> Suspend
              </button>
              <button
                type="button"
                disabled={saving || !hasPermission('suspend_accounts')}
                onClick={() => void handleAccountStatusAction('deactivated', 'Deactivate Account')}
                className={dangerBtnClass}
              >
                <Lock className="w-4 h-4" /> Deactivate
              </button>
              <button type="button" disabled={saving} onClick={() => void handlePasswordReset()} className={secondaryBtnClass}>
                <KeyRound className="w-4 h-4" /> Trigger Password Reset
              </button>
              <button type="button" disabled={saving} onClick={() => void handleRequestSessionRevocation()} className={secondaryBtnClass}>
                <Mail className="w-4 h-4" /> Request Session Revocation
              </button>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Note: Sending verification emails directly on behalf of another user and globally revoking Firebase refresh tokens require a configured server-side Firebase Admin SDK credential. Requests made here are recorded honestly in the security audit trail.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleApplyRestriction} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
              <h3 className="font-semibold text-[#F8FAFC]">Apply Restriction or Warning</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Type</label>
                  <select
                    className={inputClass}
                    value={restrictionForm.restrictionType}
                    onChange={(e) =>
                      setRestrictionForm((p) => ({
                        ...p,
                        restrictionType: e.target.value as ClientAccountRestriction['restrictionType'],
                      }))
                    }
                  >
                    <option value="feature_restriction">Feature Restriction</option>
                    <option value="warning">Account Warning</option>
                    <option value="suspension">Suspension Record</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Optional Expiry</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={restrictionForm.expiresAt}
                    onChange={(e) => setRestrictionForm((p) => ({ ...p, expiresAt: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>Reason Category</label>
                <select
                  className={inputClass}
                  value={restrictionForm.reasonCategory}
                  onChange={(e) => setRestrictionForm((p) => ({ ...p, reasonCategory: e.target.value }))}
                >
                  {workplaceSettings.restrictionReasons.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Affected Features</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RESTRICTABLE_FEATURES.map((feat) => {
                    const checked = restrictionForm.affectedFeatures.includes(feat.key);
                    return (
                      <label key={feat.key} className="flex items-start gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setRestrictionForm((p) => ({
                              ...p,
                              affectedFeatures: e.target.checked
                                ? [...p.affectedFeatures, feat.key]
                                : p.affectedFeatures.filter((k) => k !== feat.key),
                            }))
                          }
                          className="mt-0.5 accent-[#00D98B]"
                        />
                        <span>
                          <strong className="text-[#F8FAFC]">{feat.label}</strong>
                          <span className="block text-[#64748B]">{feat.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className={labelClass}>Internal Reason *</label>
                <input
                  className={inputClass}
                  value={restrictionForm.reason}
                  onChange={(e) => setRestrictionForm((p) => ({ ...p, reason: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Client-Facing Explanation *</label>
                <textarea
                  rows={2}
                  className={inputClass}
                  value={restrictionForm.clientExplanation}
                  onChange={(e) => setRestrictionForm((p) => ({ ...p, clientExplanation: e.target.value }))}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={saving || !hasPermission('manage_client_restrictions')}
                className={primaryBtnClass}
              >
                Apply Restriction / Warning
              </button>
            </form>

            <div className="space-y-6">
              <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
                <h3 className="font-semibold text-[#F8FAFC]">Active & Historical Restrictions</h3>
                {restrictions.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No restrictions or warnings recorded.</p>
                ) : (
                  <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                    {restrictions.map((r) => (
                      <div key={r.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#F8FAFC] capitalize">
                            {formatStatusLabel(r.restrictionType)}
                          </span>
                          <StatusText status={r.status} />
                        </div>
                        <p className="text-[#CBD5E1]">{r.reason}</p>
                        {r.affectedFeatures?.length > 0 && (
                          <p className="text-[#64748B]">Features: {r.affectedFeatures.join(', ')}</p>
                        )}
                        <div className="flex items-center justify-between text-[#64748B]">
                          <span>By {r.createdByName} · {formatDateTime(r.createdAt)}</span>
                          {r.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleLiftRestriction(r.id)}
                              className="text-[#00D98B] hover:underline cursor-pointer"
                            >
                              Lift Restriction
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#0D1726]/90 border border-rose-500/20 rounded-2xl p-6 space-y-3">
                <h3 className="font-semibold text-rose-300">Account Deletion Request (Dual Approval)</h3>
                <p className="text-xs text-[#94A3B8]">
                  Financial records and audit trails are never deleted. Approved requests deactivate the account and flag deletion workflow for compliance handling.
                </p>
                <input
                  className={inputClass}
                  placeholder="Reason for deletion workflow request..."
                  value={deletionReason}
                  onChange={(e) => setDeletionReason(e.target.value)}
                />
                <button type="button" disabled={saving} onClick={() => void handleDeletionRequest()} className={dangerBtnClass}>
                  Queue Deletion Request
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Wallet */}
      {activeTab === 'wallet' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-[#F8FAFC]">Wallet Balances</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4">
                <p className="text-xs text-[#94A3B8]">Available</p>
                <p className="text-2xl font-bold font-mono text-[#00D98B] mt-1">{formatMoney(availableBalance, currency)}</p>
              </div>
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4">
                <p className="text-xs text-[#94A3B8]">Pending</p>
                <p className="text-2xl font-bold font-mono text-[#38BDF8] mt-1">{formatMoney(pendingBalance, currency)}</p>
              </div>
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4">
                <p className="text-xs text-[#94A3B8]">Total Earned</p>
                <p className="text-lg font-bold font-mono text-[#F8FAFC] mt-1">{formatMoney(Number(walletDoc?.totalEarned || 0), currency)}</p>
              </div>
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4">
                <p className="text-xs text-[#94A3B8]">Total Withdrawn</p>
                <p className="text-lg font-bold font-mono text-[#F8FAFC] mt-1">{formatMoney(Number(walletDoc?.totalWithdrawn || 0), currency)}</p>
              </div>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Direct balance overwrites are forbidden. All adjustments execute atomically via the ledger transaction inside the Dual-Approval Queue.
            </p>
          </div>

          <form onSubmit={handleSubmitWalletAdjustment} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-[#F8FAFC]">Request Ledger Wallet Adjustment</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Adjustment Type</label>
                <select
                  className={inputClass}
                  value={walletAdjForm.actionType}
                  onChange={(e) =>
                    setWalletAdjForm((p) => ({
                      ...p,
                      actionType: e.target.value as typeof walletAdjForm.actionType,
                    }))
                  }
                >
                  <option value="wallet_credit">Credit (+)</option>
                  <option value="wallet_debit">Debit (-)</option>
                  <option value="wallet_correction">Balance Correction</option>
                  <option value="wallet_reversal">Transaction Reversal</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Amount ({currency})</label>
                <input
                  type="number"
                  step="0.01"
                  className={inputClass}
                  value={walletAdjForm.amount}
                  onChange={(e) => setWalletAdjForm((p) => ({ ...p, amount: e.target.value }))}
                  required
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Reference (optional)</label>
              <input
                className={inputClass}
                value={walletAdjForm.reference}
                onChange={(e) => setWalletAdjForm((p) => ({ ...p, reference: e.target.value }))}
                placeholder="e.g., Paystack / ticket ref"
              />
            </div>
            <div>
              <label className={labelClass}>Mandatory Reason *</label>
              <textarea
                rows={2}
                className={inputClass}
                value={walletAdjForm.reason}
                onChange={(e) => setWalletAdjForm((p) => ({ ...p, reason: e.target.value }))}
                required
              />
            </div>
            <button type="submit" disabled={saving} className={primaryBtnClass}>
              Submit for Dual Approval
            </button>
          </form>
        </div>
      )}

      {/* TAB: Transactions */}
      {activeTab === 'transactions' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[#F8FAFC]">Wallet Ledger Transactions ({transactions.length})</h3>
            <button type="button" onClick={() => void handleExportClientTransactions()} className={secondaryBtnClass}>
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>
          {transactions.length === 0 ? (
            <EmptyState title="No transactions recorded" description="This client has no ledger transactions yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-[#94A3B8] border-b border-white/[0.08]">
                  <tr>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Reference</th>
                    <th className="py-2.5">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="py-3 pr-4 text-xs text-[#94A3B8] whitespace-nowrap">{formatDateTime(t.createdAt)}</td>
                      <td className="py-3 pr-4 text-xs text-[#F8FAFC]">{formatStatusLabel(t.type)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#00D98B]">{formatMoney(Number(t.amount || 0), t.currency || currency)}</td>
                      <td className="py-3 pr-4"><StatusText status={t.status} /></td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#94A3B8]">{t.reference || '—'}</td>
                      <td className="py-3 text-xs text-[#CBD5E1]">{t.description || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: Deposits */}
      {activeTab === 'deposits' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h3 className="font-semibold text-[#F8FAFC]">Deposits & Credits ({deposits.length + activationPayments.length})</h3>
          {deposits.length === 0 && activationPayments.length === 0 ? (
            <EmptyState title="No deposits or activation payments" description="No verified Paystack deposits or reward credits exist for this client." />
          ) : (
            <div className="space-y-3">
              {activationPayments.map((p) => (
                <div key={p.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#F8FAFC]">Activation / Payment — {p.reference || p.id}</p>
                    <p className="text-[#94A3B8]">{formatDateTime(p.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[#00D98B]">{formatMoney(Number(p.amount || 0), p.currency || 'KES')}</p>
                    <StatusText status={p.status} />
                  </div>
                </div>
              ))}
              {deposits.map((d) => (
                <div key={d.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#F8FAFC]">{formatStatusLabel(d.type)} — {d.reference || d.id}</p>
                    <p className="text-[#94A3B8]">{d.description || formatDateTime(d.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[#00D98B]">{formatMoney(Number(d.amount || 0), d.currency || currency)}</p>
                    <StatusText status={d.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Withdrawals */}
      {activeTab === 'withdrawals' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h3 className="font-semibold text-[#F8FAFC]">Withdrawals ({withdrawals.length})</h3>
          {withdrawals.length === 0 ? (
            <EmptyState title="No withdrawal requests" description="This client has not submitted any withdrawal requests." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-[#94A3B8] border-b border-white/[0.08]">
                  <tr>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5 pr-4">Method</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {withdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="py-3 pr-4 text-xs text-[#94A3B8]">{formatDateTime(w.createdAt)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#F8FAFC]">{formatMoney(Number(w.amount || 0), w.currency || currency)}</td>
                      <td className="py-3 pr-4 text-xs text-[#CBD5E1]">{w.paymentMethod || '—'}</td>
                      <td className="py-3 pr-4"><StatusText status={w.status} /></td>
                      <td className="py-3 font-mono text-xs text-[#94A3B8]">{w.paymentReference || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: Tasks */}
      {activeTab === 'tasks' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h3 className="font-semibold text-[#F8FAFC]">Client Marketplace Tasks ({tasks.length})</h3>
          {tasks.length === 0 ? (
            <EmptyState title="No tasks posted" description="This client has not created any marketplace tasks yet." />
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => (
                <div key={task.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#F8FAFC] text-sm">{task.title || 'Untitled Task'}</p>
                    <p className="text-[#94A3B8] mt-0.5">{task.category || 'General'} · Posted {formatDateTime(task.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-[#00D98B]">{formatMoney(Number(task.budget || 0), task.currency || currency)}</span>
                    <StatusText status={task.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Proposals */}
      {activeTab === 'proposals' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h3 className="font-semibold text-[#F8FAFC]">Submitted Proposals ({proposals.length})</h3>
          {proposals.length === 0 ? (
            <EmptyState title="No proposals submitted" description="This client has not submitted any task proposals." />
          ) : (
            <div className="space-y-3">
              {proposals.map((prop) => (
                <div key={prop.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#F8FAFC] text-sm">{prop.taskTitle || prop.taskId}</p>
                    <p className="text-[#94A3B8] mt-0.5">{prop.coverLetter?.slice(0, 140) || 'No cover note'}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-[#00D98B]">{formatMoney(Number(prop.proposedAmount || 0), currency)}</span>
                    <StatusText status={prop.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Video Assessments */}
      {activeTab === 'assessments' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h3 className="font-semibold text-[#F8FAFC]">Video Assessment Submissions ({assessments.length})</h3>
          {assessments.length === 0 ? (
            <EmptyState title="No video assessments recorded" description="This client has not started or submitted any video assessments." />
          ) : (
            <div className="space-y-3">
              {assessments.map((sub) => (
                <div key={sub.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-[#F8FAFC] text-sm">{sub.taskTitle || sub.taskId}</p>
                    <StatusText status={sub.status} />
                  </div>
                  <div className="flex flex-wrap gap-4 text-[#94A3B8]">
                    <span>Initial Score: <strong className="text-[#F8FAFC]">{sub.initialScore ?? '—'}</strong></span>
                    <span>Review Score: <strong className="text-[#F8FAFC]">{sub.reviewScore ?? 'Pending'}</strong></span>
                    <span>Playback Flagged: <strong className={sub.suspiciousActivity ? 'text-amber-300' : 'text-[#00D98B]'}>{sub.suspiciousActivity ? 'Yes' : 'No'}</strong></span>
                    <span>Signed: <strong className="text-[#F8FAFC]">{sub.signatureId ? 'Yes' : 'No'}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Premium & Activation */}
      {activeTab === 'premium' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="font-semibold text-[#F8FAFC]">Premium Membership, Waivers & Activation Controls</h3>
            <p className="text-xs text-[#94A3B8] mt-1">
              Current Plan: <strong className="text-[#F8FAFC] capitalize">{mgmtDoc.planType}</strong> · Status:{' '}
              <strong className="text-[#00D98B]">{formatStatusLabel(mgmtDoc.premiumStatus)}</strong>
              {mgmtDoc.premiumExpiresAt ? ` · Expires ${formatDateTime(mgmtDoc.premiumExpiresAt)}` : ''}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Plan Type</label>
              <select
                className={inputClass}
                value={entitlementForm.planType}
                onChange={(e) => setEntitlementForm((p) => ({ ...p, planType: e.target.value as ClientPlanType }))}
              >
                <option value="free">Free</option>
                <option value="standard">Standard</option>
                <option value="premium">Premium</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Premium Expiry (optional)</label>
              <input
                type="date"
                className={inputClass}
                value={entitlementForm.premiumExpiresAt}
                onChange={(e) => setEntitlementForm((p) => ({ ...p, premiumExpiresAt: e.target.value }))}
              />
            </div>
            <div>
              <label className={labelClass}>Fee Discount (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                className={inputClass}
                value={entitlementForm.discountPercent}
                onChange={(e) => setEntitlementForm((p) => ({ ...p, discountPercent: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Reason / Audit Justification</label>
            <input
              className={inputClass}
              placeholder="e.g., Promotional access granted or activation fee waived per review"
              value={entitlementForm.reason}
              onChange={(e) => setEntitlementForm((p) => ({ ...p, reason: e.target.value }))}
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={saving || !hasPermission('manage_entitlements')}
              onClick={() =>
                void handleEntitlementAction(
                  {
                    planType: entitlementForm.planType,
                    premiumActive: entitlementForm.planType === 'premium',
                    premiumStatus: entitlementForm.planType === 'premium' ? 'active' : 'inactive',
                    ...(entitlementForm.premiumExpiresAt
                      ? { premiumExpiresAt: new Date(entitlementForm.premiumExpiresAt).toISOString() }
                      : {}),
                    discountPercent: Math.max(0, Math.min(100, Number(entitlementForm.discountPercent) || 0)),
                  },
                  `Updated membership plan to ${entitlementForm.planType}`
                )
              }
              className={primaryBtnClass}
            >
              <Crown className="w-4 h-4" /> Grant / Update Plan
            </button>
            <button
              type="button"
              disabled={saving || !hasPermission('manage_entitlements')}
              onClick={() =>
                void handleEntitlementAction(
                  { activationFeeWaived: true, freeRegistrationGranted: true, registrationFeeWaived: true },
                  'Activation and registration fees waived by administration'
                )
              }
              className={secondaryBtnClass}
            >
              Waive Activation & Reg Fee
            </button>
            <button
              type="button"
              disabled={saving || !hasPermission('manage_entitlements')}
              onClick={() =>
                void handleEntitlementAction(
                  { premiumActive: false, premiumStatus: 'suspended' },
                  'Premium membership suspended'
                )
              }
              className={dangerBtnClass}
            >
              Suspend Premium
            </button>
            <button
              type="button"
              disabled={saving || !hasPermission('manage_entitlements')}
              onClick={() =>
                void handleEntitlementAction(
                  { planType: 'free', premiumActive: false, premiumStatus: 'removed' },
                  'Premium membership removed'
                )
              }
              className={dangerBtnClass}
            >
              Remove Premium
            </button>
          </div>
        </div>
      )}

      {/* TAB: Complaints */}
      {activeTab === 'complaints' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h3 className="font-semibold text-[#F8FAFC]">Client Complaints ({complaints.length})</h3>
          {complaints.length === 0 ? (
            <EmptyState title="No complaints submitted" description="This client has no private complaints in the support system." />
          ) : (
            <div className="space-y-3">
              {complaints.map((c) => (
                <div key={c.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#F8FAFC] text-sm">{c.subject}</p>
                    <StatusText status={c.status} />
                  </div>
                  <p className="text-[#94A3B8]">Ref: {c.reference} · Category: {c.category} · {formatDateTime(c.createdAt)}</p>
                  <p className="text-[#CBD5E1] pt-1">{c.details}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Communication */}
      {activeTab === 'communication' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSendCommunication} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-[#F8FAFC]">Send Client Notice</h3>
            <div className="flex flex-wrap gap-2">
              {workplaceSettings.communicationTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() =>
                    setCommForm((p) => ({
                      ...p,
                      subject: tpl.subject,
                      message: tpl.body.replace('{{name}}', displayName),
                    }))
                  }
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.1] cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
            <div>
              <label className={labelClass}>Delivery Channel</label>
              <select
                className={inputClass}
                value={commForm.channel}
                onChange={(e) => setCommForm((p) => ({ ...p, channel: e.target.value as typeof commForm.channel }))}
              >
                <option value="notification_and_email">In-App Notification + Automated Email</option>
                <option value="notification">In-App Notification Only</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Subject *</label>
              <input
                className={inputClass}
                value={commForm.subject}
                onChange={(e) => setCommForm((p) => ({ ...p, subject: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className={labelClass}>Message *</label>
              <textarea
                rows={4}
                className={inputClass}
                value={commForm.message}
                onChange={(e) => setCommForm((p) => ({ ...p, message: e.target.value }))}
                required
              />
            </div>
            <button type="submit" disabled={saving || !hasPermission('send_client_communications')} className={primaryBtnClass}>
              <Bell className="w-4 h-4" /> Send Message
            </button>
          </form>

          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
            <h3 className="font-semibold text-[#F8FAFC]">Recent Client Notifications ({notifications.length})</h3>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">No notifications sent to this client yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {notifications.map((n) => (
                  <div key={n.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#F8FAFC]">{n.title}</span>
                      <span className="text-[#64748B]">{n.read ? 'Read' : 'Unread'}</span>
                    </div>
                    <p className="text-[#CBD5E1] mt-1">{n.message}</p>
                    <p className="text-[#64748B] mt-1">{formatDateTime(n.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: Security */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <form onSubmit={handleOpenInvestigation} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
              <h3 className="font-semibold text-[#F8FAFC]">Open Security / Risk Investigation</h3>
              <p className="text-xs text-[#94A3B8]">
                Investigations track objective signals and evidence for review. Automated signals are never proof of fraud or real-world identity.
              </p>
              <input
                className={inputClass}
                placeholder="Investigation title"
                value={invForm.title}
                onChange={(e) => setInvForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
              <select
                className={inputClass}
                value={invForm.severity}
                onChange={(e) => setInvForm((p) => ({ ...p, severity: e.target.value as InvestigationSeverity }))}
              >
                <option value="low">Low Severity</option>
                <option value="medium">Medium Severity</option>
                <option value="high">High Severity</option>
                <option value="critical">Critical Severity</option>
              </select>
              <textarea
                rows={3}
                className={inputClass}
                placeholder="Describe observations and evidence to review..."
                value={invForm.description}
                onChange={(e) => setInvForm((p) => ({ ...p, description: e.target.value }))}
                required
              />
              <button type="submit" disabled={saving || !hasPermission('manage_investigations')} className={primaryBtnClass}>
                Open Investigation
              </button>
            </form>

            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
              <h3 className="font-semibold text-[#F8FAFC]">Security Events Log ({securityEvents.length})</h3>
              {securityEvents.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">No security events logged.</p>
              ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {securityEvents.map((ev) => (
                    <div key={ev.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3 text-xs">
                      <p className="font-semibold text-[#F8FAFC]">{formatStatusLabel(ev.eventType)}</p>
                      <p className="text-[#CBD5E1] mt-0.5">{ev.summary}</p>
                      <p className="text-[#64748B] mt-1">{ev.actorName} · {formatDateTime(ev.createdAt)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
            <h3 className="font-semibold text-[#F8FAFC]">Investigations ({investigations.length})</h3>
            {investigations.length === 0 ? (
              <EmptyState title="No investigations opened" description="No security investigations are associated with this client." />
            ) : (
              <div className="space-y-3">
                {investigations.map((inv) => (
                  <div key={inv.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#F8FAFC] text-sm">{inv.title}</span>
                      <StatusText status={inv.status} />
                    </div>
                    <p className="text-[#CBD5E1]">{inv.description}</p>
                    {inv.evidence?.length > 0 && (
                      <ul className="border-t border-white/[0.06] pt-2 space-y-1 text-[#94A3B8]">
                        {inv.evidence.map((e) => (
                          <li key={e.id}>• {e.summary} ({e.addedByName})</li>
                        ))}
                      </ul>
                    )}
                    {!['resolved', 'dismissed'].includes(inv.status) && (
                      <div className="pt-2 space-y-2">
                        <input
                          className={inputClass}
                          placeholder="Add evidence note or resolution summary..."
                          value={evidenceText[inv.id] || ''}
                          onChange={(e) => setEvidenceText((p) => ({ ...p, [inv.id]: e.target.value }))}
                        />
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => void handleUpdateInvestigation(inv, 'under_review')} className={secondaryBtnClass}>
                            Save Evidence
                          </button>
                          <button type="button" onClick={() => void handleUpdateInvestigation(inv, 'resolved')} className={primaryBtnClass}>
                            Resolve
                          </button>
                          <button type="button" onClick={() => void handleUpdateInvestigation(inv, 'dismissed')} className={dangerBtnClass}>
                            Dismiss
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: Activity History */}
      {activeTab === 'activity' && (
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-semibold text-[#F8FAFC]">Chronological Activity History ({filteredActivity.length})</h3>
            <select
              className={`${inputClass} sm:w-52`}
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              <option value="account">Account</option>
              <option value="profile">Profile</option>
              <option value="wallet">Wallet</option>
              <option value="security">Security</option>
              <option value="premium">Premium</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          {filteredActivity.length === 0 ? (
            <EmptyState title="No activity events recorded" description="Actions taken on this client account appear here chronologically." />
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {filteredActivity.map((ev) => (
                <div key={ev.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#F8FAFC]">{ev.action}</p>
                    <p className="text-[#CBD5E1] mt-0.5">{ev.description}</p>
                    <p className="text-[#64748B] mt-1">
                      Category: {ev.category} · Actor: {ev.actorName} · {ev.visibleToClient ? 'Client-visible' : 'Internal only'}
                    </p>
                  </div>
                  <span className="text-[#64748B] whitespace-nowrap">{formatDateTime(ev.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Admin Notes */}
      {activeTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleAddNote} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-[#F8FAFC]">Add Private Staff Note</h3>
            <p className="text-xs text-amber-300">
              Strictly confidential — enforced by Firestore rules so clients can never read these notes.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Category</label>
                <select
                  className={inputClass}
                  value={noteForm.category}
                  onChange={(e) => setNoteForm((p) => ({ ...p, category: e.target.value as ClientAdminNote['category'] }))}
                >
                  <option value="general">General</option>
                  <option value="verification">Verification</option>
                  <option value="finance">Finance</option>
                  <option value="compliance">Compliance</option>
                  <option value="support">Support</option>
                  <option value="risk">Risk Review</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Priority</label>
                <select
                  className={inputClass}
                  value={noteForm.priority}
                  onChange={(e) => setNoteForm((p) => ({ ...p, priority: e.target.value as ClientAdminNote['priority'] }))}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelClass}>Internal Note *</label>
              <textarea
                rows={4}
                className={inputClass}
                value={noteForm.noteText}
                onChange={(e) => setNoteForm((p) => ({ ...p, noteText: e.target.value }))}
                required
              />
            </div>
            <button type="submit" disabled={saving || !hasPermission('manage_admin_notes')} className={primaryBtnClass}>
              Save Private Note
            </button>
          </form>

          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
            <h3 className="font-semibold text-[#F8FAFC]">Saved Internal Notes ({adminNotes.length})</h3>
            {adminNotes.length === 0 ? (
              <EmptyState title="No internal notes" description="Record private operational observations here." />
            ) : (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {adminNotes.map((n) => (
                  <div key={n.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#F8FAFC] capitalize">{n.category} · {n.priority}</span>
                      <span className="text-[#64748B]">{formatDateTime(n.createdAt)}</span>
                    </div>
                    <p className="text-[#CBD5E1] whitespace-pre-wrap">{n.noteText}</p>
                    <p className="text-[#64748B]">By {n.createdByName} ({n.createdByRole})</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
