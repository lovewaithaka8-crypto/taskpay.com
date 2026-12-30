import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  Lock,
  MailCheck,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatDateTime, formatStatusLabel } from '../../lib/constants';
import { logAuditEvent } from '../../lib/firestoreService';
import {
  DEFAULT_ONBOARDING_SETTINGS,
  PROFILE_FIELD_LABELS,
  isProfileFieldComplete,
  loadOnboardingSettings,
  saveOnboardingSettings,
} from '../../lib/onboardingService';
import { loadAdminPolicies } from '../../lib/policies';
import {
  OnboardingProfileField,
  OnboardingSettings,
  PlatformPolicy,
  PolicyAcceptance,
  PolicyVersionEntry,
  UserRecord,
} from '../../lib/types';
import { isPolicyAcceptedAtVersion } from '../../lib/policyAcceptanceService';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

type AdminTab = 'clients' | 'acceptances' | 'settings' | 'policies';
type ClientFilter =
  | 'all'
  | 'incomplete'
  | 'unverified_email'
  | 'missing_policies'
  | 'awaiting_approval'
  | 'complete'
  | 'blocked';

const ALL_PROFILE_FIELDS: OnboardingProfileField[] = [
  'fullName',
  'phone',
  'country',
  'accountType',
];

const BLOCKED_STATUSES = new Set(['suspended', 'restricted', 'rejected', 'deactivated']);

function csvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Guard against spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function bumpMinorVersion(version: string): string {
  const clean = version.trim();
  const match = clean.match(/^(\d+)\.(\d+)$/);
  if (match) return `${match[1]}.${Number(match[2]) + 1}`;
  const num = Number(clean);
  if (Number.isFinite(num)) return (num + 0.1).toFixed(1);
  return `${clean}.1`;
}

interface ClientComplianceRow {
  user: UserRecord;
  emailVerified: boolean;
  missingFields: OnboardingProfileField[];
  acceptedRequiredCount: number;
  requiredPolicyCount: number;
  missingPolicies: PlatformPolicy[];
  blocked: boolean;
  awaitingApproval: boolean;
  complete: boolean;
}

export function AdminOnboardingCompliance() {
  const { firebaseUser, effectiveRole, hasPermission } = useAuth();
  const { pushToast } = usePlatform();

  const canManageSettings = hasPermission('manage_settings');
  const canSuspendAccounts = hasPermission('suspend_accounts');
  const canVerifyStudents = hasPermission('verify_students') || hasPermission('manage_students');
  const canManagePolicies = hasPermission('manage_policies');

  const [tab, setTab] = useState<AdminTab>('clients');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [settings, setSettings] = useState<OnboardingSettings>(DEFAULT_ONBOARDING_SETTINGS);
  const [settingsDraft, setSettingsDraft] = useState<OnboardingSettings>(DEFAULT_ONBOARDING_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [acceptances, setAcceptances] = useState<PolicyAcceptance[]>([]);
  const [allPolicies, setAllPolicies] = useState<PlatformPolicy[]>([]);

  const [clientSearch, setClientSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<ClientFilter>('all');
  const [acceptanceSearch, setAcceptanceSearch] = useState('');
  const [policySearch, setPolicySearch] = useState('');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Quick policy version publisher modal
  const [versionTarget, setVersionTarget] = useState<PlatformPolicy | null>(null);
  const [newVersion, setNewVersion] = useState('');
  const [newEffectiveDate, setNewEffectiveDate] = useState('');
  const [newRequiresReacceptance, setNewRequiresReacceptance] = useState(true);
  const [revisionNote, setRevisionNote] = useState('');
  const [publishingVersion, setPublishingVersion] = useState(false);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [obSettings, policiesResult, usersSnap, acceptancesSnap] = await Promise.all([
        loadOnboardingSettings(),
        loadAdminPolicies().catch(() => ({ policies: [] as PlatformPolicy[], storedSlugs: new Set<string>() })),
        getDocs(query(collection(db, 'users'), limit(500))),
        getDocs(
          query(collection(db, 'policyAcceptances'), orderBy('acceptedAt', 'desc'), limit(500))
        ).catch(() => getDocs(query(collection(db, 'policyAcceptances'), limit(500)))),
      ]);

      setSettings(obSettings);
      setSettingsDraft(obSettings);
      setAllPolicies(policiesResult.policies);

      const loadedUsers = usersSnap.docs
        .map((d) => ({ ...(d.data() as UserRecord), uid: (d.data() as UserRecord).uid || d.id }))
        .filter((u) => u.role === 'client');
      setUsers(loadedUsers);

      const loadedAcceptances = acceptancesSnap.docs
        .map((d) => ({ ...(d.data() as Omit<PolicyAcceptance, 'id'>), id: d.id }))
        .sort((a, b) => (b.acceptedAt || '').localeCompare(a.acceptedAt || ''));
      setAcceptances(loadedAcceptances);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not load onboarding records.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const publishedPolicies = useMemo(
    () => allPolicies.filter((p) => p.status === 'published'),
    [allPolicies]
  );

  const requiredPolicies = useMemo(() => {
    const bySlug = new Map<string, PlatformPolicy>();
    for (const p of publishedPolicies) bySlug.set(p.slug, p);
    const out: PlatformPolicy[] = [];
    const seen = new Set<string>();
    for (const slug of settings.requiredPolicySlugs) {
      const p = bySlug.get(slug);
      if (p && !seen.has(p.slug)) {
        out.push(p);
        seen.add(p.slug);
      }
    }
    if (settings.enforcePolicyUpdates) {
      for (const p of publishedPolicies) {
        if (p.requiresReacceptance && !seen.has(p.slug)) {
          out.push(p);
          seen.add(p.slug);
        }
      }
    }
    return out;
  }, [publishedPolicies, settings.requiredPolicySlugs, settings.enforcePolicyUpdates]);

  const acceptancesByUser = useMemo(() => {
    const map = new Map<string, PolicyAcceptance[]>();
    for (const acc of acceptances) {
      const uid = acc.userId || acc.uid;
      if (!uid) continue;
      const list = map.get(uid) || [];
      list.push(acc);
      map.set(uid, list);
    }
    return map;
  }, [acceptances]);

  const complianceRows = useMemo<ClientComplianceRow[]>(() => {
    return users.map((u) => {
      const userAccs = acceptancesByUser.get(u.uid) || [];
      const emailVerified = Boolean(u.emailVerified || u.emailVerifiedStatus === 'verified');
      const missingFields = settings.requiredProfileFields.filter(
        (field) => !isProfileFieldComplete(field, u, null)
      );
      const missingPolicies = requiredPolicies.filter(
        (policy) => !isPolicyAcceptedAtVersion(userAccs, policy)
      );
      const acceptedRequiredCount = requiredPolicies.length - missingPolicies.length;
      const blocked = BLOCKED_STATUSES.has(u.accountStatus);
      const awaitingApproval =
        settings.requireManualApproval &&
        !blocked &&
        u.accountStatus !== 'active' &&
        u.accountStatus !== 'approved';
      const emailOk = !settings.requireEmailVerification || emailVerified;
      const complete =
        !blocked &&
        emailOk &&
        missingFields.length === 0 &&
        missingPolicies.length === 0 &&
        !awaitingApproval;

      return {
        user: u,
        emailVerified,
        missingFields,
        acceptedRequiredCount,
        requiredPolicyCount: requiredPolicies.length,
        missingPolicies,
        blocked,
        awaitingApproval,
        complete,
      };
    });
  }, [users, acceptancesByUser, settings, requiredPolicies]);

  const metrics = useMemo(() => {
    const total = complianceRows.length;
    const complete = complianceRows.filter((r) => r.complete).length;
    const unverified = complianceRows.filter((r) => !r.emailVerified).length;
    const missingPolicies = complianceRows.filter((r) => r.missingPolicies.length > 0).length;
    const awaitingApproval = complianceRows.filter((r) => r.awaitingApproval).length;
    const blocked = complianceRows.filter((r) => r.blocked).length;
    return { total, complete, unverified, missingPolicies, awaitingApproval, blocked };
  }, [complianceRows]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    return complianceRows.filter((row) => {
      if (clientFilter === 'incomplete' && row.complete) return false;
      if (clientFilter === 'unverified_email' && row.emailVerified) return false;
      if (clientFilter === 'missing_policies' && row.missingPolicies.length === 0) return false;
      if (clientFilter === 'awaiting_approval' && !row.awaitingApproval) return false;
      if (clientFilter === 'complete' && !row.complete) return false;
      if (clientFilter === 'blocked' && !row.blocked) return false;
      if (!q) return true;
      return (
        (row.user.fullName || '').toLowerCase().includes(q) ||
        (row.user.email || '').toLowerCase().includes(q) ||
        (row.user.uid || '').toLowerCase().includes(q) ||
        (row.user.country || '').toLowerCase().includes(q)
      );
    });
  }, [complianceRows, clientFilter, clientSearch]);

  const filteredAcceptances = useMemo(() => {
    const q = acceptanceSearch.trim().toLowerCase();
    if (!q) return acceptances;
    return acceptances.filter(
      (a) =>
        (a.email || '').toLowerCase().includes(q) ||
        (a.userId || a.uid || '').toLowerCase().includes(q) ||
        (a.policyTitle || '').toLowerCase().includes(q) ||
        (a.policyId || '').toLowerCase().includes(q) ||
        (a.slug || '').toLowerCase().includes(q) ||
        (a.policyVersion || a.version || '').toLowerCase().includes(q)
    );
  }, [acceptances, acceptanceSearch]);

  const handleAccountAction = async (
    targetUser: UserRecord,
    nextStatus: 'active' | 'suspended'
  ) => {
    if (nextStatus === 'suspended' && !canSuspendAccounts) {
      pushToast('You do not have permission to suspend accounts.', 'error');
      return;
    }
    if (nextStatus === 'active' && !canVerifyStudents && !canSuspendAccounts) {
      pushToast('You do not have permission to approve or reactivate accounts.', 'error');
      return;
    }

    setBusyUserId(targetUser.uid);
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        accountStatus: nextStatus,
        updatedAt: now,
      });
      await updateDoc(doc(db, 'studentProfiles', targetUser.uid), {
        accountStatus: nextStatus,
        updatedAt: now,
      }).catch(() => undefined);

      await logAuditEvent({
        action:
          nextStatus === 'suspended'
            ? 'onboarding_account_suspended'
            : targetUser.accountStatus === 'suspended'
            ? 'onboarding_account_reactivated'
            : 'onboarding_account_approved',
        targetType: 'users',
        targetId: targetUser.uid,
        details: `Account status changed from ${targetUser.accountStatus} to ${nextStatus} via Onboarding & Compliance console`,
        actorRole: effectiveRole,
      });

      setUsers((prev) =>
        prev.map((u) => (u.uid === targetUser.uid ? { ...u, accountStatus: nextStatus, updatedAt: now } : u))
      );
      pushToast(
        nextStatus === 'suspended'
          ? `${targetUser.fullName || targetUser.email} suspended.`
          : `${targetUser.fullName || targetUser.email} marked active.`,
        'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed updating account status.', 'error');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleSaveSettings = async () => {
    if (!firebaseUser || !canManageSettings) {
      pushToast('Only administrators with settings permission can modify onboarding rules.', 'error');
      return;
    }
    if (settingsDraft.requiredProfileFields.length === 0) {
      pushToast('Select at least one required profile field.', 'error');
      return;
    }
    if (settingsDraft.requiredPolicySlugs.length === 0) {
      pushToast('Select at least one required platform policy.', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      const saved = await saveOnboardingSettings(
        {
          enabled: settingsDraft.enabled,
          requireEmailVerification: settingsDraft.requireEmailVerification,
          requireManualApproval: settingsDraft.requireManualApproval,
          enforcePolicyUpdates: settingsDraft.enforcePolicyUpdates,
          requiredProfileFields: settingsDraft.requiredProfileFields,
          requiredPolicySlugs: settingsDraft.requiredPolicySlugs,
        },
        firebaseUser.uid
      );
      setSettings(saved);
      setSettingsDraft(saved);
      await logAuditEvent({
        action: 'onboarding_settings_updated',
        targetType: 'platformSettings',
        targetId: 'onboarding',
        details: `enabled=${saved.enabled}, emailReq=${saved.requireEmailVerification}, manualApproval=${saved.requireManualApproval}, enforceUpdates=${saved.enforcePolicyUpdates}, fields=[${saved.requiredProfileFields.join(',')}], policies=[${saved.requiredPolicySlugs.join(',')}]`,
        actorRole: effectiveRole,
      });
      pushToast('Onboarding & compliance rules saved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed saving onboarding settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const openVersionModal = (policy: PlatformPolicy) => {
    setVersionTarget(policy);
    setNewVersion(bumpMinorVersion(policy.version));
    setNewEffectiveDate(new Date().toISOString().slice(0, 10));
    setNewRequiresReacceptance(true);
    setRevisionNote('');
  };

  const handlePublishNewVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!versionTarget || !firebaseUser || !canManagePolicies) return;
    const cleanVersion = newVersion.trim();
    if (!cleanVersion || cleanVersion.length > 20) {
      pushToast('Enter a valid version number (e.g. 1.1 or 2.0).', 'error');
      return;
    }
    setPublishingVersion(true);
    const now = new Date().toISOString();
    try {
      const nextHistory: PolicyVersionEntry[] = [
        ...(versionTarget.versionHistory || []),
        {
          version: cleanVersion,
          updatedAt: now,
          updatedBy: firebaseUser.email || firebaseUser.uid,
          note: revisionNote.trim() || `Published updated version ${cleanVersion}.`,
          content: versionTarget.content,
        },
      ];

      const updated: PlatformPolicy = {
        ...versionTarget,
        version: cleanVersion,
        status: 'published',
        effectiveDate: newEffectiveDate || now.slice(0, 10),
        lastUpdated: now.slice(0, 10),
        requiresReacceptance: newRequiresReacceptance,
        versionHistory: nextHistory,
        updatedAt: now,
        updatedBy: firebaseUser.uid,
      };

      const { id: _ignored, ...payload } = updated;
      await setDoc(doc(db, 'platformPolicies', versionTarget.slug), payload);

      await logAuditEvent({
        action: 'policy_version_published',
        targetType: 'platformPolicies',
        targetId: versionTarget.slug,
        details: `Published ${versionTarget.policyId} v${cleanVersion} (requiresReacceptance=${newRequiresReacceptance}). Note: ${revisionNote.trim() || 'none'}`,
        actorRole: effectiveRole,
      });

      setAllPolicies((prev) =>
        prev.map((p) => (p.slug === versionTarget.slug ? updated : p))
      );
      setVersionTarget(null);
      pushToast(
        `${versionTarget.title} updated to v${cleanVersion}.${newRequiresReacceptance ? ' Users must re-accept to continue.' : ''}`,
        'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not publish new policy version.', 'error');
    } finally {
      setPublishingVersion(false);
    }
  };

  const handleExportAcceptancesCsv = () => {
    const header = [
      'Acceptance ID',
      'User ID',
      'Email',
      'Policy ID',
      'Policy Slug',
      'Policy Title',
      'Version',
      'Revision ID',
      'Source',
      'Accepted At',
    ];
    const rows = filteredAcceptances.map((a) => [
      a.id,
      a.userId || a.uid || '',
      a.email || '',
      a.policyId,
      a.slug,
      a.policyTitle,
      a.policyVersion || a.version,
      a.policyRevisionId || '',
      a.source,
      a.acceptedAt,
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `taskpay-policy-acceptances-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const toggleDraftField = (field: OnboardingProfileField) => {
    setSettingsDraft((prev) => {
      const exists = prev.requiredProfileFields.includes(field);
      const next = exists
        ? prev.requiredProfileFields.filter((f) => f !== field)
        : [...prev.requiredProfileFields, field];
      return { ...prev, requiredProfileFields: next };
    });
  };

  const toggleDraftPolicy = (slug: string) => {
    setSettingsDraft((prev) => {
      const exists = prev.requiredPolicySlugs.includes(slug);
      const next = exists
        ? prev.requiredPolicySlugs.filter((s) => s !== slug)
        : [...prev.requiredPolicySlugs, slug];
      return { ...prev, requiredPolicySlugs: next };
    });
  };

  const candidatePolicies = useMemo(() => {
    const q = policySearch.trim().toLowerCase();
    return publishedPolicies.filter((p) => {
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.policyId.toLowerCase().includes(q)
      );
    });
  }, [publishedPolicies, policySearch]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Onboarding & Compliance"
        subtitle="Manage mandatory verification, profile completion, policy acceptances, and approvals exclusively for CLIENT accounts."
        action={
          <button
            type="button"
            onClick={() => void loadAll(true)}
            disabled={refreshing}
            className={secondaryBtnClass}
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      {/* Integrity & Scope Banner */}
      <div className="rounded-2xl bg-[#00D98B]/[0.06] border border-[#00D98B]/20 px-5 py-4 flex items-start gap-3 text-xs text-[#D1FAE5]">
        <Lock className="w-4 h-4 text-[#00D98B] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#F8FAFC]">Client-only scope &amp; verification integrity:</strong> These controls apply exclusively to <code className="font-mono text-[#00D98B]">client</code> accounts and never affect workers, students, agents, staff, or Super Admins. Administrators cannot falsify email verification or policy acceptance.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Total Clients', value: metrics.total, tone: 'text-[#F8FAFC]', filter: 'all' as ClientFilter },
          { label: 'Onboarding Complete', value: metrics.complete, tone: 'text-[#00D98B]', filter: 'complete' as ClientFilter },
          { label: 'Unverified Emails', value: metrics.unverified, tone: 'text-amber-300', filter: 'unverified_email' as ClientFilter },
          { label: 'Missing Policies', value: metrics.missingPolicies, tone: 'text-[#38BDF8]', filter: 'missing_policies' as ClientFilter },
          { label: 'Awaiting Approval', value: metrics.awaitingApproval, tone: 'text-violet-300', filter: 'awaiting_approval' as ClientFilter },
          { label: 'Suspended / Blocked', value: metrics.blocked, tone: 'text-rose-400', filter: 'blocked' as ClientFilter },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => {
              setTab('clients');
              setClientFilter(card.filter);
            }}
            className="text-left rounded-2xl bg-[#0D1726] border border-white/[0.08] hover:border-white/20 p-4 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-medium text-[#94A3B8]">{card.label}</p>
            <p className={`text-2xl font-bold mt-1 tabular-nums ${card.tone}`}>{card.value}</p>
          </button>
        ))}
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {(
          [
            { id: 'clients', label: 'Clients & Status', icon: Users },
            { id: 'acceptances', label: 'Policy Acceptances', icon: FileCheck2 },
            { id: 'settings', label: 'Onboarding Rules', icon: Settings },
            { id: 'policies', label: 'Required Policy Versions', icon: ShieldCheck },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#00D98B]/15 text-[#00D98B] border border-[#00D98B]/30'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingRows rows={6} />
      ) : tab === 'clients' ? (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Search by name, email, country, or user ID..."
                className={`${inputClass} pl-10`}
              />
            </div>
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value as ClientFilter)}
              className={`${inputClass} md:w-56`}
            >
              <option value="all">All Clients ({metrics.total})</option>
              <option value="incomplete">Incomplete Onboarding</option>
              <option value="unverified_email">Unverified Emails ({metrics.unverified})</option>
              <option value="missing_policies">Missing Policies ({metrics.missingPolicies})</option>
              <option value="awaiting_approval">Awaiting Approval ({metrics.awaitingApproval})</option>
              <option value="complete">Compliant & Ready ({metrics.complete})</option>
              <option value="blocked">Suspended / Restricted ({metrics.blocked})</option>
            </select>
          </div>

          {filteredClients.length === 0 ? (
            <EmptyState
              title="No matching clients"
              description="Try changing your search query or status filter."
            />
          ) : (
            <div className="rounded-2xl bg-[#0D1726] border border-white/[0.08] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#080F1B] text-[#94A3B8] border-b border-white/[0.07]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Client</th>
                      <th className="py-3 px-4 font-semibold">Email</th>
                      <th className="py-3 px-4 font-semibold">Profile</th>
                      <th className="py-3 px-4 font-semibold">Policies</th>
                      <th className="py-3 px-4 font-semibold">Account Status</th>
                      <th className="py-3 px-4 font-semibold">Onboarding</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredClients.map((row) => {
                      const u = row.user;
                      const isBusy = busyUserId === u.uid;
                      return (
                        <tr key={u.uid} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-[#F8FAFC]">{u.fullName || 'Unnamed'}</p>
                            <p className="text-[#94A3B8]">{u.email}</p>
                            <p className="text-[11px] text-[#64748B] font-mono mt-0.5">
                              {u.country || '—'} · {u.accountType || u.role}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            {row.emailVerified ? (
                              <span className="inline-flex items-center gap-1.5 text-[#00D98B] font-medium">
                                <MailCheck className="w-3.5 h-3.5" />
                                Verified
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Unverified
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            {row.missingFields.length === 0 ? (
                              <span className="inline-flex items-center gap-1.5 text-[#00D98B]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Complete
                              </span>
                            ) : (
                              <span className="text-amber-200">
                                Missing: {row.missingFields.map((f) => PROFILE_FIELD_LABELS[f]).join(', ')}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={
                                row.missingPolicies.length === 0 ? 'text-[#00D98B] font-medium' : 'text-[#38BDF8] font-medium'
                              }
                            >
                              {row.acceptedRequiredCount} / {row.requiredPolicyCount}
                            </span>
                            {row.missingPolicies.length > 0 && (
                              <p className="text-[11px] text-[#64748B] mt-0.5 max-w-[200px] truncate">
                                Pending: {row.missingPolicies.map((p) => p.policyId).join(', ')}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusText status={u.accountStatus} />
                          </td>
                          <td className="py-3.5 px-4">
                            {row.complete ? (
                              <span className="inline-flex items-center gap-1.5 text-[#00D98B] font-semibold">
                                <UserCheck className="w-3.5 h-3.5" />
                                Ready
                              </span>
                            ) : row.blocked ? (
                              <span className="inline-flex items-center gap-1.5 text-rose-400 font-semibold">
                                <XCircle className="w-3.5 h-3.5" />
                                Blocked
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                                <ShieldAlert className="w-3.5 h-3.5" />
                                {row.awaitingApproval ? 'Awaiting Approval' : 'Incomplete'}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {u.accountStatus === 'pending_approval' && canVerifyStudents && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleAccountAction(u, 'active')}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#00D98B]/15 text-[#00D98B] hover:bg-[#00D98B]/25 font-medium cursor-pointer disabled:opacity-50"
                                >
                                  Approve
                                </button>
                              )}
                              {u.accountStatus === 'suspended' && canSuspendAccounts && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleAccountAction(u, 'active')}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#00D98B]/15 text-[#00D98B] hover:bg-[#00D98B]/25 font-medium cursor-pointer disabled:opacity-50"
                                >
                                  Reactivate
                                </button>
                              )}
                              {!row.blocked && canSuspendAccounts && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleAccountAction(u, 'suspended')}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 font-medium cursor-pointer disabled:opacity-50"
                                >
                                  Suspend
                                </button>
                              )}
                              <Link
                                to={`/admin/clients/${u.uid}`}
                                className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.1] font-medium"
                              >
                                Profile
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : tab === 'acceptances' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={acceptanceSearch}
                onChange={(e) => setAcceptanceSearch(e.target.value)}
                placeholder="Search by email, user ID, policy ID, title, or version..."
                className={`${inputClass} pl-10`}
              />
            </div>
            <button
              type="button"
              onClick={handleExportAcceptancesCsv}
              disabled={filteredAcceptances.length === 0}
              className={secondaryBtnClass}
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          </div>

          {filteredAcceptances.length === 0 ? (
            <EmptyState
              title="No policy acceptance records yet"
              description="Accepted onboarding and re-acceptance records will appear here automatically."
            />
          ) : (
            <div className="rounded-2xl bg-[#0D1726] border border-white/[0.08] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#080F1B] text-[#94A3B8] border-b border-white/[0.07]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Timestamp</th>
                      <th className="py-3 px-4 font-semibold">Account</th>
                      <th className="py-3 px-4 font-semibold">Policy</th>
                      <th className="py-3 px-4 font-semibold">Version / Revision</th>
                      <th className="py-3 px-4 font-semibold">Source</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredAcceptances.map((a) => (
                      <tr key={a.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4 text-[#CBD5E1] whitespace-nowrap">
                          {formatDateTime(a.acceptedAt)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-[#F8FAFC] font-medium">{a.email || '—'}</p>
                          <p className="text-[11px] text-[#64748B] font-mono">{a.userId || a.uid}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-[#F8FAFC] font-medium">{a.policyTitle}</p>
                          <p className="text-[11px] text-[#64748B] font-mono">{a.policyId} · {a.slug}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-[#38BDF8] font-mono font-semibold">
                            v{a.policyVersion || a.version}
                          </p>
                          {a.policyRevisionId && (
                            <p className="text-[10px] text-[#64748B] font-mono truncate max-w-[200px]">
                              {a.policyRevisionId}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#94A3B8]">
                          {formatStatusLabel(a.source)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1.5 text-[#00D98B] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Accepted
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : tab === 'settings' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-[#0D1726] border border-white/[0.08] p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#F8FAFC]">Client Enforcement Controls</h2>
              <p className="text-xs text-[#94A3B8] mt-1">
                Changes apply exclusively to CLIENT accounts across Client Workplace routes and client-only backend APIs. Workers, staff, and Super Admins are never affected.
              </p>
            </div>

            {(
              [
                {
                  key: 'enabled' as const,
                  title: 'Require mandatory client onboarding',
                  desc: 'Redirect client accounts to /onboarding before granting access to the Client Workplace.',
                },
                {
                  key: 'requireEmailVerification' as const,
                  title: 'Require Firebase email verification (clients)',
                  desc: 'Block Client Workplace access until Firebase Authentication reports emailVerified = true.',
                },
                {
                  key: 'enforcePolicyUpdates' as const,
                  title: 'Require re-acceptance on updated policies (clients)',
                  desc: 'Automatically require clients to accept any published policy version flagged as mandatory re-acceptance.',
                },
                {
                  key: 'requireManualApproval' as const,
                  title: 'Require manual client approval',
                  desc: 'Hold client accounts on Step 4 (Account Approval) until an authorized administrator marks the client Active.',
                },
              ] as const
            ).map((opt) => (
              <label
                key={opt.key}
                className="flex items-start justify-between gap-4 rounded-xl bg-[#080F1B] border border-white/[0.07] p-4 cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#F8FAFC]">{opt.title}</p>
                  <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">{opt.desc}</p>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManageSettings}
                  checked={settingsDraft[opt.key]}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, [opt.key]: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 accent-[#00D98B] shrink-0"
                />
              </label>
            ))}

            <div>
              <p className={labelClass}>Required profile fields (Step 2)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2">
                {ALL_PROFILE_FIELDS.map((field) => {
                  const checked = settingsDraft.requiredProfileFields.includes(field);
                  return (
                    <label
                      key={field}
                      className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium cursor-pointer ${
                        checked
                          ? 'bg-[#00D98B]/10 border-[#00D98B]/30 text-[#F8FAFC]'
                          : 'bg-[#080F1B] border-white/[0.07] text-[#94A3B8]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!canManageSettings}
                        checked={checked}
                        onChange={() => toggleDraftField(field)}
                        className="accent-[#00D98B]"
                      />
                      {PROFILE_FIELD_LABELS[field]}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-[#64748B]">
                {settings.updatedAt
                  ? `Last updated ${formatDateTime(settings.updatedAt)}`
                  : 'Using default TASKPAY onboarding rules.'}
              </p>
              <button
                type="button"
                disabled={!canManageSettings || savingSettings}
                onClick={() => void handleSaveSettings()}
                className={primaryBtnClass}
              >
                {savingSettings ? 'Saving...' : 'Save Onboarding Rules'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0D1726] border border-white/[0.08] p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#F8FAFC]">Required Onboarding Policies (Step 3)</h2>
              <p className="text-xs text-[#94A3B8] mt-1">
                Selected published policies ({settingsDraft.requiredPolicySlugs.length}) must be opened and individually accepted before workplace access.
              </p>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={policySearch}
                onChange={(e) => setPolicySearch(e.target.value)}
                placeholder="Search published policies..."
                className={`${inputClass} pl-10`}
              />
            </div>

            <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1">
              {candidatePolicies.map((policy) => {
                const selected = settingsDraft.requiredPolicySlugs.includes(policy.slug);
                return (
                  <label
                    key={policy.slug}
                    className={`flex items-start gap-3 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#38BDF8]/10 border-[#38BDF8]/35 text-[#F8FAFC]'
                        : 'bg-[#080F1B] border-white/[0.07] text-[#CBD5E1] hover:border-white/20'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!canManageSettings}
                      checked={selected}
                      onChange={() => toggleDraftPolicy(policy.slug)}
                      className="mt-0.5 accent-[#00D98B] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{policy.title}</p>
                      <p className="text-[11px] text-[#94A3B8] font-mono mt-0.5">
                        {policy.policyId} · v{policy.version} · {policy.slug}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#94A3B8]">
              Active required policies currently enforced for client onboarding and mandatory re-acceptance.
            </p>
            <Link to="/admin/policies" className={secondaryBtnClass}>
              <ExternalLink className="w-4 h-4" />
              Open Full Policy Editor
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {requiredPolicies.map((policy) => {
              const acceptedCount = complianceRows.filter((row) =>
                isPolicyAcceptedAtVersion(acceptancesByUser.get(row.user.uid) || [], policy)
              ).length;
              return (
                <div
                  key={policy.slug}
                  className="rounded-2xl bg-[#0D1726] border border-white/[0.08] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-mono text-[#38BDF8]">
                          {policy.policyId} · Version {policy.version}
                        </p>
                        <h3 className="text-base font-bold text-[#F8FAFC] mt-1">{policy.title}</h3>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap ${
                          policy.requiresReacceptance
                            ? 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                            : 'bg-white/[0.06] text-[#CBD5E1]'
                        }`}
                      >
                        {policy.requiresReacceptance ? 'Mandatory Update' : 'Standard'}
                      </span>
                    </div>
                    <p className="text-xs text-[#94A3B8] mt-2 line-clamp-2 leading-relaxed">
                      {policy.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 mt-3 text-[11px] text-[#94A3B8]">
                      <span>Effective: {formatDate(policy.effectiveDate)}</span>
                      <span>
                        Accepted (v{policy.version}):{' '}
                        <strong className="text-[#00D98B]">{acceptedCount}</strong> / {users.length}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                    {canManagePolicies && (
                      <button
                        type="button"
                        onClick={() => openVersionModal(policy)}
                        className={primaryBtnClass}
                      >
                        Publish New Version
                      </button>
                    )}
                    <Link
                      to={`/legal/${policy.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={secondaryBtnClass}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Published
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Policy Version Publisher Modal */}
      <Modal
        open={Boolean(versionTarget)}
        onClose={() => setVersionTarget(null)}
        title={versionTarget ? `Publish New Version — ${versionTarget.title}` : 'Publish Version'}
      >
        {versionTarget && (
          <form onSubmit={handlePublishNewVersion} className="space-y-4">
            <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3 text-xs text-[#94A3B8]">
              Current published edition: <strong className="text-[#F8FAFC]">v{versionTarget.version}</strong> ({versionTarget.policyId}).
              Publishing a new version preserves full version history. To edit the full body text, use the Full Policy Editor.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>New Version Number</label>
                <input
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  className={inputClass}
                  placeholder="e.g. 1.1"
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Effective Date</label>
                <input
                  type="date"
                  value={newEffectiveDate}
                  onChange={(e) => setNewEffectiveDate(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Revision Note</label>
              <textarea
                rows={3}
                value={revisionNote}
                onChange={(e) => setRevisionNote(e.target.value)}
                className={inputClass}
                placeholder="Summarize what changed in this policy version..."
              />
            </div>
            <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={newRequiresReacceptance}
                onChange={(e) => setNewRequiresReacceptance(e.target.checked)}
                className="mt-0.5 accent-[#00D98B]"
              />
              <span>
                Require all clients to accept this updated version before continuing to use workplace features.
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVersionTarget(null)}
                className={secondaryBtnClass}
              >
                Cancel
              </button>
              <button type="submit" disabled={publishingVersion} className={primaryBtnClass}>
                {publishingVersion ? 'Publishing...' : 'Publish Version'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
