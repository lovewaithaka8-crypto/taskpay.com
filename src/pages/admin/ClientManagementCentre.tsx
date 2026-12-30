import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import {
  CheckCircle2,
  Crown,
  Download,
  LayoutDashboard,
  Printer,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import {
  AdminApprovalRequest,
  AdminAuditLogRecord,
  ClientDirectoryFilters,
  ClientManagementRecord,
  EnrichedClientRow,
  WorkplaceSettingsDoc,
} from '../../lib/clientManagementTypes';
import {
  DEFAULT_WORKPLACE_SETTINGS,
  buildCsvDocument,
  canApproveRequest,
  computeClientKpis,
  downloadCsvFile,
  filterAndSortClients,
} from '../../lib/clientManagementUtils';
import {
  AdminActor,
  applyClientEntitlement,
  decideApprovalRequest,
  fetchAdminAuditLogs,
  fetchPendingApprovals,
  getWorkplaceSettings,
  logReportExport,
  saveWorkplaceSettings,
} from '../../lib/clientManagementService';
import { Client360Profile } from '../../components/admin/Client360Profile';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  PageHeader,
  StatusBadge,
  StatusText,
  dangerBtnClass,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

type CentreTab = 'dashboard' | 'directory' | 'approvals' | 'audit' | 'settings';

export function ClientManagementCentre({ basePath = '/admin/clients' }: { basePath?: string }) {
  const { clientId: routeClientId } = useParams<{ clientId?: string }>();
  const navigate = useNavigate();
  const { userRecord, effectiveRole, hasPermission } = useAuth();
  const { pushToast: rawPushToast } = usePlatform();
  const pushToast = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => rawPushToast(message, type),
    [rawPushToast]
  );

  const [tab, setTab] = useState<CentreTab>('dashboard');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(routeClientId || null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rows, setRows] = useState<EnrichedClientRow[]>([]);
  const [approvals, setApprovals] = useState<AdminApprovalRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [settings, setSettings] = useState<WorkplaceSettingsDoc>(DEFAULT_WORKPLACE_SETTINGS);
  const [rawReasonsText, setRawReasonsText] = useState('');
  const [settingsReason, setSettingsReason] = useState('');

  const [totals, setTotals] = useState({
    complaints: 0,
    pendingWithdrawals: 0,
    awaitingAssessments: 0,
  });

  const [filters, setFilters] = useState<ClientDirectoryFilters>({
    search: '',
    status: 'all',
    verification: 'all',
    plan: 'all',
    country: 'all',
    hasComplaints: 'all',
    hasPendingWithdrawals: 'all',
    hasPendingPayments: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'createdAt_desc',
  });

  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [bulkReason, setBulkReason] = useState('');
  const [decisionNoteMap, setDecisionNoteMap] = useState<Record<string, string>>({});
  const [auditSearch, setAuditSearch] = useState('');

  const actor: AdminActor = useMemo(
    () => ({
      uid: userRecord?.uid || '',
      fullName: userRecord?.fullName || 'Administrator',
      role: effectiveRole,
    }),
    [userRecord, effectiveRole]
  );

  useEffect(() => {
    setSelectedClientId(routeClientId || null);
  }, [routeClientId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        usersSnap,
        profilesSnap,
        mgmtSnap,
        walletsSnap,
        withdrawalsSnap,
        complaintsSnap,
        tasksSnap,
        assessmentsSnap,
        activationPaySnap,
        loadedSettings,
        loadedApprovals,
        loadedAudit,
      ] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'studentProfiles'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'clientManagementRecords'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'wallets'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'withdrawals'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'clientComplaints'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'marketplaceTasks'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'videoAssessmentSubmissions'), limit(400))).catch(() => null),
        getDocs(query(collection(db, 'activationPayments'), limit(400))).catch(() => null),
        getWorkplaceSettings().catch(() => DEFAULT_WORKPLACE_SETTINGS),
        fetchPendingApprovals().catch(() => []),
        fetchAdminAuditLogs(250).catch(() => []),
      ]);

      const profileMap = new Map<string, Record<string, any>>();
      profilesSnap?.forEach((d) => profileMap.set(d.id, d.data()));

      const mgmtMap = new Map<string, Partial<ClientManagementRecord>>();
      mgmtSnap?.forEach((d) => mgmtMap.set(d.id, d.data() as Partial<ClientManagementRecord>));

      const walletMap = new Map<string, Record<string, any>>();
      walletsSnap?.forEach((d) => walletMap.set(d.id, d.data()));

      const pendingWdByUser = new Map<string, number>();
      let totalPendingWd = 0;
      withdrawalsSnap?.forEach((d) => {
        const data = d.data();
        if (['pending', 'under_review', 'approved', 'processing'].includes(String(data.status || ''))) {
          totalPendingWd += 1;
          const uid = String(data.userId || '');
          pendingWdByUser.set(uid, (pendingWdByUser.get(uid) || 0) + 1);
        }
      });

      const openCompByUser = new Map<string, number>();
      let totalOpenComp = 0;
      complaintsSnap?.forEach((d) => {
        const data = d.data();
        if (!['resolved', 'closed'].includes(String(data.status || ''))) {
          totalOpenComp += 1;
          const uid = String(data.clientId || '');
          openCompByUser.set(uid, (openCompByUser.get(uid) || 0) + 1);
        }
      });

      const completedTasksByUser = new Map<string, number>();
      tasksSnap?.forEach((d) => {
        const data = d.data();
        if (data.status === 'completed') {
          const uid = String(data.clientId || '');
          completedTasksByUser.set(uid, (completedTasksByUser.get(uid) || 0) + 1);
        }
      });

      const awaitingAssessByUser = new Map<string, number>();
      let totalAwaitingAssess = 0;
      assessmentsSnap?.forEach((d) => {
        const data = d.data();
        if (data.status === 'awaiting_review') {
          totalAwaitingAssess += 1;
          const uid = String(data.clientId || '');
          awaitingAssessByUser.set(uid, (awaitingAssessByUser.get(uid) || 0) + 1);
        }
      });

      const pendingPayByUser = new Map<string, number>();
      activationPaySnap?.forEach((d) => {
        const data = d.data();
        if (['pending', 'initiated'].includes(String(data.status || ''))) {
          const uid = String(data.userId || '');
          pendingPayByUser.set(uid, (pendingPayByUser.get(uid) || 0) + 1);
        }
      });

      const clientUsers: EnrichedClientRow[] = [];
      const seen = new Set<string>();

      usersSnap?.forEach((d) => {
        const u = d.data();
        const role = String(u.role || 'student');
        if (!['student', 'client', 'worker', 'agent'].includes(role)) return;
        seen.add(d.id);
        const p = profileMap.get(d.id) || {};
        const m = mgmtMap.get(d.id) || {};
        const w = walletMap.get(d.id) || {};
        clientUsers.push({
          uid: d.id,
          fullName: String(p.fullName || u.fullName || 'Unnamed Client'),
          email: String(p.email || u.email || ''),
          phone: String(p.phone || u.phone || ''),
          country: String(p.country || u.country || ''),
          photoUrl: u.photoUrl ? String(u.photoUrl) : undefined,
          role,
          accountStatus: String(u.accountStatus || p.accountStatus || 'pending_approval'),
          emailVerified: Boolean(u.emailVerified),
          workplaceActivated: Boolean(u.workplaceActivated || p.workplaceActivated),
          planType: (m.planType as EnrichedClientRow['planType']) || 'free',
          premiumActive: Boolean(m.premiumActive),
          premiumStatus: String(m.premiumStatus || 'inactive'),
          premiumExpiresAt: m.premiumExpiresAt,
          requiresFurtherVerification: Boolean(m.requiresFurtherVerification),
          deletionRequested: Boolean(m.deletionRequested),
          restrictedFeatures: Array.isArray(m.restrictedFeatures) ? m.restrictedFeatures : [],
          availableBalance: Number(w.availableBalance || 0),
          pendingBalance: Number(w.pendingBalance || 0),
          currency: String(w.currency || 'USD'),
          completedTasksCount: completedTasksByUser.get(d.id) || 0,
          pendingWithdrawalsCount: pendingWdByUser.get(d.id) || 0,
          openComplaintsCount: openCompByUser.get(d.id) || 0,
          awaitingAssessmentsCount: awaitingAssessByUser.get(d.id) || 0,
          pendingPaymentsCount: pendingPayByUser.get(d.id) || 0,
          createdAt: String(u.createdAt || p.createdAt || ''),
          lastLoginAt: m.lastLoginAt,
        });
      });

      // Include orphaned studentProfiles if not present in users list
      profilesSnap?.forEach((d) => {
        if (seen.has(d.id)) return;
        const p = d.data();
        const m = mgmtMap.get(d.id) || {};
        const w = walletMap.get(d.id) || {};
        clientUsers.push({
          uid: d.id,
          fullName: String(p.fullName || 'Unnamed Client'),
          email: String(p.email || ''),
          phone: String(p.phone || ''),
          country: String(p.country || ''),
          role: 'student',
          accountStatus: String(p.accountStatus || 'pending_approval'),
          emailVerified: false,
          workplaceActivated: Boolean(p.workplaceActivated),
          planType: (m.planType as EnrichedClientRow['planType']) || 'free',
          premiumActive: Boolean(m.premiumActive),
          premiumStatus: String(m.premiumStatus || 'inactive'),
          premiumExpiresAt: m.premiumExpiresAt,
          requiresFurtherVerification: Boolean(m.requiresFurtherVerification),
          deletionRequested: Boolean(m.deletionRequested),
          restrictedFeatures: Array.isArray(m.restrictedFeatures) ? m.restrictedFeatures : [],
          availableBalance: Number(w.availableBalance || 0),
          pendingBalance: Number(w.pendingBalance || 0),
          currency: String(w.currency || 'USD'),
          completedTasksCount: completedTasksByUser.get(d.id) || 0,
          pendingWithdrawalsCount: pendingWdByUser.get(d.id) || 0,
          openComplaintsCount: openCompByUser.get(d.id) || 0,
          awaitingAssessmentsCount: awaitingAssessByUser.get(d.id) || 0,
          pendingPaymentsCount: pendingPayByUser.get(d.id) || 0,
          createdAt: String(p.createdAt || ''),
          lastLoginAt: m.lastLoginAt,
        });
      });

      setRows(clientUsers);
      setTotals({
        complaints: totalOpenComp,
        pendingWithdrawals: totalPendingWd,
        awaitingAssessments: totalAwaitingAssess,
      });
      setSettings(loadedSettings);
      setRawReasonsText((loadedSettings.restrictionReasons || []).join('\n'));
      setApprovals(loadedApprovals);
      setAuditLogs(loadedAudit);
    } catch {
      pushToast('error', 'Failed to load Client Management Centre data.');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const kpis = useMemo(
    () => computeClientKpis(rows, totals.complaints, totals.pendingWithdrawals, totals.awaitingAssessments),
    [rows, totals]
  );

  const filteredClients = useMemo(() => filterAndSortClients(rows, filters), [rows, filters]);

  const countries = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => {
      if (r.country) s.add(r.country);
    });
    return Array.from(s).sort();
  }, [rows]);

  const phoneCountsMap = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => {
      const p = r.phone.trim().toLowerCase();
      if (p) map.set(p, (map.get(p) || 0) + 1);
    });
    return map;
  }, [rows]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.action} ${l.actorName} ${l.targetType} ${l.targetClientId || ''} ${l.reason} ${l.details}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLogs, auditSearch]);

  const pendingApprovalsCount = useMemo(
    () => approvals.filter((a) => a.status === 'pending').length,
    [approvals]
  );

  const handleOpenClient = (uid: string) => {
    setSelectedClientId(uid);
    navigate(`${basePath}/${uid}`);
  };

  const handleBackFromClient = () => {
    setSelectedClientId(null);
    navigate(basePath);
  };

  const handleExportDirectoryCsv = async () => {
    const headers = [
      'Client ID',
      'Full Name',
      'Email',
      'Phone',
      'Country',
      'Status',
      'Email Verified',
      'Plan',
      'Premium Active',
      'Available Balance',
      'Pending Balance',
      'Currency',
      'Completed Tasks',
      'Open Complaints',
      'Pending Withdrawals',
      'Registered At',
    ];
    const dataRows = filteredClients.map((r) => [
      r.uid,
      r.fullName,
      r.email,
      r.phone,
      r.country,
      r.accountStatus,
      r.emailVerified ? 'Yes' : 'No',
      r.planType,
      r.premiumActive ? 'Yes' : 'No',
      r.availableBalance.toFixed(2),
      r.pendingBalance.toFixed(2),
      r.currency,
      r.completedTasksCount,
      r.openComplaintsCount,
      r.pendingWithdrawalsCount,
      r.createdAt,
    ]);
    downloadCsvFile('taskpay-clients-directory.csv', buildCsvDocument(headers, dataRows));
    await logReportExport({
      exportType: 'clients_directory_csv',
      format: 'csv',
      rowCount: dataRows.length,
      filterSummary: `Search="${filters.search}", Status="${filters.status}", Plan="${filters.plan}"`,
      actor,
    }).catch(() => undefined);
    pushToast('success', `Exported ${dataRows.length} client record(s).`);
  };

  const handleExportAuditCsv = async () => {
    const headers = ['Date', 'Actor', 'Role', 'Action', 'Target Type', 'Target Client', 'Reason', 'Details'];
    const dataRows = filteredAuditLogs.map((l) => [
      l.createdAt,
      l.actorName,
      l.actorRole,
      l.action,
      l.targetType,
      l.targetClientId || l.targetId,
      l.reason,
      l.details,
    ]);
    downloadCsvFile('taskpay-admin-audit-logs.csv', buildCsvDocument(headers, dataRows));
    await logReportExport({
      exportType: 'audit_logs_csv',
      format: 'csv',
      rowCount: dataRows.length,
      filterSummary: `Search="${auditSearch}"`,
      actor,
    }).catch(() => undefined);
    pushToast('success', `Exported ${dataRows.length} audit log row(s).`);
  };

  const handleBulkGrantPremium = async () => {
    if (selectedBulkIds.length === 0) return;
    const reason = bulkReason.trim() || `Bulk premium entitlement granted (${selectedBulkIds.length} clients)`;
    setBusyId('bulk');
    try {
      await Promise.all(
        selectedBulkIds.map((id) =>
          applyClientEntitlement({
            clientId: id,
            patch: { planType: 'premium', premiumActive: true, premiumStatus: 'active' },
            reason,
            actor,
          })
        )
      );
      pushToast('success', `Updated entitlements for ${selectedBulkIds.length} client(s).`);
      setSelectedBulkIds([]);
      setBulkReason('');
      await loadData();
    } catch {
      pushToast('error', 'Bulk entitlement update failed for one or more clients.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecideApproval = async (req: AdminApprovalRequest, decision: 'approved' | 'rejected') => {
    setBusyId(req.id);
    try {
      const note = decisionNoteMap[req.id] || (decision === 'approved' ? 'Verified and approved.' : 'Rejected after review.');
      const res = await decideApprovalRequest({
        request: req,
        decision,
        decisionNote: note,
        actor,
        hasApprovalPermission: hasPermission('approve_high_risk_actions') || hasPermission('manage_wallets'),
      });
      if (!res.ok) {
        pushToast('error', res.error || 'Approval decision blocked.');
      } else {
        pushToast('success', `Request ${decision === 'approved' ? 'approved & processed' : 'rejected'}.`);
        await loadData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('settings');
    try {
      const nextReasons = rawReasonsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await saveWorkplaceSettings(
        {
          ...settings,
          restrictionReasons: nextReasons.length > 0 ? nextReasons : DEFAULT_WORKPLACE_SETTINGS.restrictionReasons,
        },
        actor,
        settingsReason || 'Updated workplace thresholds and policies'
      );
      pushToast('success', 'Client Workplace settings saved and audited.');
      setSettingsReason('');
      await loadData();
    } catch {
      pushToast('error', 'Failed to save workplace settings.');
    } finally {
      setBusyId(null);
    }
  };

  if (selectedClientId) {
    const summary = rows.find((r) => r.uid === selectedClientId) || null;
    return (
      <Client360Profile
        clientId={selectedClientId}
        initialSummary={summary}
        workplaceSettings={settings}
        phoneCountsMap={phoneCountsMap}
        onBack={handleBackFromClient}
        onDataChanged={() => void loadData()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Management Centre"
        subtitle="Unified lifecycle operations, Client 360° profiles, dual-approval wallet adjustments, entitlements, investigations, and immutable audit trails."
        action={
          <button type="button" onClick={() => void loadData()} className={secondaryBtnClass}>
            <RefreshCw className="w-4 h-4" /> Refresh Live Data
          </button>
        }
      />

      {/* Navigation tabs */}
      <div className="flex flex-wrap gap-2 bg-[#080F1B] border border-white/[0.07] rounded-2xl p-2 no-print">
        {[
          { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
          { key: 'directory', label: `All Clients (${rows.length})`, icon: <Users className="w-4 h-4" /> },
          {
            key: 'approvals',
            label: `Approvals Queue (${pendingApprovalsCount})`,
            icon: <ShieldCheck className="w-4 h-4" />,
          },
          { key: 'audit', label: 'Immutable Audit Logs', icon: <ScrollText className="w-4 h-4" /> },
          { key: 'settings', label: 'Workplace Settings', icon: <Settings className="w-4 h-4" /> },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as CentreTab)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              tab === item.key
                ? 'bg-[#00D98B]/15 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingRows rows={6} />
      ) : (
        <>
          {/* DASHBOARD */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <MetricBlock label="Total Clients" value={kpis.totalClients} />
                <MetricBlock label="Verified Clients" value={kpis.verifiedClients} accent="emerald" />
                <MetricBlock label="Unverified Clients" value={kpis.unverifiedClients} />
                <MetricBlock label="Active Clients" value={kpis.activeClients} accent="emerald" />
                <MetricBlock label="Awaiting Review" value={kpis.awaitingReviewClients} accent="blue" />
                <MetricBlock label="Suspended" value={kpis.suspendedClients} />
                <MetricBlock label="Restricted" value={kpis.restrictedClients} />
                <MetricBlock label="Deactivated" value={kpis.deactivatedClients} />
                <MetricBlock label="Premium Clients" value={kpis.premiumClients} accent="purple" />
                <MetricBlock label="Free Plan Clients" value={kpis.freePlanClients} />
                <MetricBlock label="Open Complaints" value={kpis.outstandingComplaints} />
                <MetricBlock label="Pending Withdrawals" value={kpis.pendingWithdrawals} accent="blue" />
                <MetricBlock label="Awaiting Assessments" value={kpis.awaitingAssessmentsReview} accent="purple" />
                <MetricBlock label="Completed Tasks" value={kpis.completedTasksTotal} accent="emerald" />
                <MetricBlock label="Pending Dual Approvals" value={pendingApprovalsCount} accent="blue" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
                  <h3 className="font-semibold text-[#F8FAFC]">Recent Registrations</h3>
                  {rows.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">No registered clients found in Firestore yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {[...rows]
                        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                        .slice(0, 6)
                        .map((r) => (
                          <button
                            key={r.uid}
                            type="button"
                            onClick={() => handleOpenClient(r.uid)}
                            className="w-full text-left rounded-xl bg-[#080F1B] border border-white/[0.06] p-3 flex items-center justify-between gap-2 hover:border-[#00D98B]/40 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#F8FAFC] truncate">{r.fullName}</p>
                              <p className="text-xs text-[#94A3B8] truncate">{r.email}</p>
                            </div>
                            <StatusText status={r.accountStatus} />
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
                  <h3 className="font-semibold text-[#F8FAFC]">Attention & Flagged Accounts</h3>
                  {rows.filter((r) => r.accountStatus === 'suspended' || r.restrictedFeatures.length > 0 || r.requiresFurtherVerification).length === 0 ? (
                    <p className="text-xs text-[#00D98B] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" /> No restricted, suspended, or flagged accounts currently require review.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {rows
                        .filter((r) => r.accountStatus === 'suspended' || r.restrictedFeatures.length > 0 || r.requiresFurtherVerification)
                        .slice(0, 6)
                        .map((r) => (
                          <button
                            key={r.uid}
                            type="button"
                            onClick={() => handleOpenClient(r.uid)}
                            className="w-full text-left rounded-xl bg-[#080F1B] border border-white/[0.06] p-3 flex items-center justify-between gap-2 hover:border-amber-400/40 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#F8FAFC] truncate">{r.fullName}</p>
                              <p className="text-xs text-amber-300 truncate">
                                {r.restrictedFeatures.length > 0
                                  ? `${r.restrictedFeatures.length} feature restriction(s)`
                                  : r.requiresFurtherVerification
                                  ? 'Flagged for verification'
                                  : 'Suspended'}
                              </p>
                            </div>
                            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DIRECTORY */}
          {tab === 'directory' && (
            <div className="space-y-4">
              <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="relative lg:col-span-2">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                    <input
                      className={`${inputClass} pl-10`}
                      placeholder="Search name, email, phone, client ID..."
                      value={filters.search}
                      onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                    />
                  </div>
                  <select
                    className={inputClass}
                    value={filters.status}
                    onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active / Approved</option>
                    <option value="pending_approval">Pending Approval</option>
                    <option value="pending_review">Pending Review</option>
                    <option value="restricted">Restricted</option>
                    <option value="suspended">Suspended</option>
                    <option value="deactivated">Deactivated</option>
                  </select>
                  <select
                    className={inputClass}
                    value={filters.verification}
                    onChange={(e) => setFilters((p) => ({ ...p, verification: e.target.value as ClientDirectoryFilters['verification'] }))}
                  >
                    <option value="all">All Verification</option>
                    <option value="verified">Verified Email</option>
                    <option value="unverified">Unverified Email</option>
                    <option value="flagged">Flagged for Review</option>
                  </select>
                  <select
                    className={inputClass}
                    value={filters.plan}
                    onChange={(e) => setFilters((p) => ({ ...p, plan: e.target.value as ClientDirectoryFilters['plan'] }))}
                  >
                    <option value="all">All Plans</option>
                    <option value="premium">Premium Only</option>
                    <option value="free">Free Plan Only</option>
                  </select>
                  <select
                    className={inputClass}
                    value={filters.country}
                    onChange={(e) => setFilters((p) => ({ ...p, country: e.target.value }))}
                  >
                    <option value="all">All Countries</option>
                    {countries.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    className={inputClass}
                    value={filters.hasComplaints}
                    onChange={(e) => setFilters((p) => ({ ...p, hasComplaints: e.target.value as ClientDirectoryFilters['hasComplaints'] }))}
                  >
                    <option value="all">Complaints: Any</option>
                    <option value="yes">With Open Complaints</option>
                    <option value="no">No Open Complaints</option>
                  </select>
                  <select
                    className={inputClass}
                    value={filters.hasPendingWithdrawals}
                    onChange={(e) => setFilters((p) => ({ ...p, hasPendingWithdrawals: e.target.value as ClientDirectoryFilters['hasPendingWithdrawals'] }))}
                  >
                    <option value="all">Withdrawals: Any</option>
                    <option value="yes">Pending Withdrawals</option>
                    <option value="no">None Pending</option>
                  </select>
                  <input
                    type="date"
                    className={inputClass}
                    value={filters.dateFrom}
                    onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value }))}
                    aria-label="Registered from date"
                  />
                  <input
                    type="date"
                    className={inputClass}
                    value={filters.dateTo}
                    onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value }))}
                    aria-label="Registered to date"
                  />
                  <select
                    className={inputClass}
                    value={filters.sortBy}
                    onChange={(e) => setFilters((p) => ({ ...p, sortBy: e.target.value as ClientDirectoryFilters['sortBy'] }))}
                  >
                    <option value="createdAt_desc">Newest Registered</option>
                    <option value="createdAt_asc">Oldest Registered</option>
                    <option value="name_asc">Name (A–Z)</option>
                    <option value="balance_desc">Highest Balance</option>
                    <option value="tasks_desc">Most Completed Tasks</option>
                  </select>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => void handleExportDirectoryCsv()} className={secondaryBtnClass}>
                      <Download className="w-4 h-4" /> Export CSV
                    </button>
                  </div>
                </div>

                {selectedBulkIds.length > 0 && hasPermission('manage_entitlements') && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-3 border-t border-white/[0.08]">
                    <span className="text-xs text-[#00D98B] font-medium">
                      {selectedBulkIds.length} client(s) selected
                    </span>
                    <input
                      className={`${inputClass} sm:max-w-sm`}
                      placeholder="Audit reason for bulk premium grant..."
                      value={bulkReason}
                      onChange={(e) => setBulkReason(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={busyId === 'bulk'}
                      onClick={() => void handleBulkGrantPremium()}
                      className={primaryBtnClass}
                    >
                      <Crown className="w-4 h-4" /> Grant Premium
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedBulkIds([])}
                      className={secondaryBtnClass}
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {filteredClients.length === 0 ? (
                <EmptyState
                  title="No matching clients"
                  description="Adjust your search query or filters to locate clients."
                />
              ) : (
                <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-[#94A3B8] border-b border-white/[0.08] bg-[#080F1B]/60">
                      <tr>
                        <th className="py-3 pl-4 pr-2 w-8"></th>
                        <th className="py-3 pr-4">Client</th>
                        <th className="py-3 pr-4">Verification</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 pr-4">Plan</th>
                        <th className="py-3 pr-4">Balances</th>
                        <th className="py-3 pr-4">Tasks</th>
                        <th className="py-3 pr-4">Registered</th>
                        <th className="py-3 pr-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {filteredClients.map((r) => (
                        <tr key={r.uid} className="hover:bg-white/[0.02]">
                          <td className="py-3 pl-4 pr-2">
                            <input
                              type="checkbox"
                              checked={selectedBulkIds.includes(r.uid)}
                              onChange={(e) =>
                                setSelectedBulkIds((prev) =>
                                  e.target.checked ? [...prev, r.uid] : prev.filter((id) => id !== r.uid)
                                )
                              }
                              className="accent-[#00D98B]"
                              aria-label={`Select ${r.fullName}`}
                            />
                          </td>
                          <td className="py-3 pr-4">
                            <button
                              type="button"
                              onClick={() => handleOpenClient(r.uid)}
                              className="text-left group cursor-pointer"
                            >
                              <p className="font-medium text-[#F8FAFC] group-hover:text-[#00D98B]">{r.fullName}</p>
                              <p className="text-xs text-[#94A3B8]">{r.email}</p>
                              <p className="text-[11px] text-[#64748B] font-mono">{r.uid.slice(0, 14)}...</p>
                            </button>
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            <span className={r.emailVerified ? 'text-[#00D98B]' : 'text-amber-300'}>
                              {r.emailVerified ? 'Verified' : 'Unverified'}
                            </span>
                            {r.requiresFurtherVerification && (
                              <span className="block text-[11px] text-amber-300">Flagged</span>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <StatusText status={r.accountStatus} />
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            {r.premiumActive ? (
                              <StatusBadge label="Premium" className="text-[#FBBF24]" />
                            ) : (
                              <span className="text-[#94A3B8] capitalize">{r.planType}</span>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-xs font-mono">
                            <span className="text-[#00D98B] block">{formatMoney(r.availableBalance, r.currency)}</span>
                            <span className="text-[#64748B] block">Pend: {formatMoney(r.pendingBalance, r.currency)}</span>
                          </td>
                          <td className="py-3 pr-4 text-xs text-[#CBD5E1]">{r.completedTasksCount}</td>
                          <td className="py-3 pr-4 text-xs text-[#94A3B8] whitespace-nowrap">
                            {formatDateTime(r.createdAt)}
                          </td>
                          <td className="py-3 pr-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenClient(r.uid)}
                              className="text-xs font-semibold text-[#00D98B] hover:underline cursor-pointer"
                            >
                              Open 360°
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* DUAL-APPROVAL QUEUE */}
          {tab === 'approvals' && (
            <div className="space-y-4">
              <p className="text-xs text-[#94A3B8]">
                High-risk wallet adjustments, reversals, assessment overrides, and deletion requests enforce dual approval: the requester can never approve their own request (enforced both in UI and Firestore security rules).
              </p>
              {approvals.length === 0 ? (
                <EmptyState
                  title="No approval requests"
                  description="Wallet adjustments and high-risk actions submitted from any Client 360° profile appear here."
                />
              ) : (
                <div className="space-y-3">
                  {approvals.map((req) => {
                    const check = canApproveRequest(
                      req,
                      actor.uid,
                      hasPermission('approve_high_risk_actions') || hasPermission('manage_wallets')
                    );
                    return (
                      <div key={req.id} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-5 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#F8FAFC] text-sm">
                              {formatStatusLabel(req.actionType)} — {req.targetClientName}
                            </p>
                            <p className="text-[#94A3B8]">
                              {req.targetClientEmail} · Requested by {req.requesterName} ({req.requesterRole}) · {formatDateTime(req.createdAt)}
                            </p>
                          </div>
                          <StatusText status={req.status} />
                        </div>
                        <p className="text-[#CBD5E1]">{req.payloadSummary}</p>
                        <p className="text-[#94A3B8]">Reason: {req.reason}</p>
                        {req.status === 'pending' && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-white/[0.06]">
                            <input
                              className={`${inputClass} sm:max-w-md`}
                              placeholder="Optional decision note..."
                              value={decisionNoteMap[req.id] || ''}
                              onChange={(e) => setDecisionNoteMap((p) => ({ ...p, [req.id]: e.target.value }))}
                            />
                            {!check.allowed ? (
                              <span className="text-amber-300 text-xs">{check.reason}</span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === req.id}
                                  onClick={() => void handleDecideApproval(req, 'approved')}
                                  className={primaryBtnClass}
                                >
                                  <CheckCircle2 className="w-4 h-4" /> Approve & Execute
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === req.id}
                                  onClick={() => void handleDecideApproval(req, 'rejected')}
                                  className={dangerBtnClass}
                                >
                                  <XCircle className="w-4 h-4" /> Reject
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        {req.approverName && (
                          <p className="text-[#64748B]">
                            Decided by {req.approverName} ({req.approverRole}) on {formatDateTime(req.decidedAt || req.updatedAt)}
                            {req.decisionNote ? ` · "${req.decisionNote}"` : ''}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* IMMUTABLE AUDIT LOGS */}
          {tab === 'audit' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  className={`${inputClass} sm:max-w-md`}
                  placeholder="Filter audit logs by actor, action, client ID, reason..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => void handleExportAuditCsv()} className={secondaryBtnClass}>
                    <Download className="w-4 h-4" /> Export CSV
                  </button>
                  <button type="button" onClick={() => window.print()} className={secondaryBtnClass}>
                    <Printer className="w-4 h-4" /> Print
                  </button>
                </div>
              </div>

              {filteredAuditLogs.length === 0 ? (
                <EmptyState title="No audit log entries" description="Administrative actions are logged immutably here." />
              ) : (
                <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[#94A3B8] border-b border-white/[0.08] bg-[#080F1B]/60">
                      <tr>
                        <th className="py-3 pl-4 pr-3">Timestamp</th>
                        <th className="py-3 pr-3">Actor</th>
                        <th className="py-3 pr-3">Action</th>
                        <th className="py-3 pr-3">Target</th>
                        <th className="py-3 pr-3">Reason</th>
                        <th className="py-3 pr-4">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {filteredAuditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-3 pl-4 pr-3 text-[#94A3B8] whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                          <td className="py-3 pr-3 text-[#F8FAFC]">{log.actorName}</td>
                          <td className="py-3 pr-3 font-mono text-[#00D98B]">{log.action}</td>
                          <td className="py-3 pr-3 text-[#CBD5E1]">{log.targetType}: {log.targetClientId || log.targetId}</td>
                          <td className="py-3 pr-3 text-[#CBD5E1]">{log.reason}</td>
                          <td className="py-3 pr-4 text-[#94A3B8] max-w-xs truncate">{log.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* WORKPLACE SETTINGS */}
          {tab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-5 max-w-3xl">
              <div>
                <h3 className="font-semibold text-[#F8FAFC]">Client Management Workplace Settings</h3>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Configure dual-approval financial thresholds, restriction reason categories, and data retention policies.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Single Admin Adjustment Limit (USD)</label>
                  <input
                    type="number"
                    className={inputClass}
                    value={settings.singleAdminAdjustmentLimit}
                    onChange={(e) => setSettings((p) => ({ ...p, singleAdminAdjustmentLimit: Number(e.target.value) || 0 }))}
                  />
                </div>
                <div>
                  <label className={labelClass}>High-Value Threshold (USD)</label>
                  <input
                    type="number"
                    className={inputClass}
                    value={settings.highValueAdjustmentThreshold}
                    onChange={(e) => setSettings((p) => ({ ...p, highValueAdjustmentThreshold: Number(e.target.value) || 0 }))}
                  />
                </div>
                <div>
                  <label className={labelClass}>Retention Policy (Months)</label>
                  <input
                    type="number"
                    className={inputClass}
                    value={settings.retentionPolicyMonths}
                    onChange={(e) => setSettings((p) => ({ ...p, retentionPolicyMonths: Number(e.target.value) || 84 }))}
                  />
                </div>
              </div>
              <div className="space-y-2 text-sm text-[#CBD5E1]">
                {[
                  { key: 'requireDualApprovalForWalletDebit', label: 'Require dual approval for wallet debits' },
                  { key: 'requireDualApprovalForReversal', label: 'Require dual approval for transaction reversals' },
                  { key: 'requireDualApprovalForDeletion', label: 'Require dual approval for account deletion requests' },
                  { key: 'requireDualApprovalForAssessmentOverride', label: 'Require dual approval for assessment score overrides' },
                ].map((opt) => (
                  <label key={opt.key} className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings[opt.key as keyof WorkplaceSettingsDoc])}
                      onChange={(e) => setSettings((p) => ({ ...p, [opt.key]: e.target.checked }))}
                      className="accent-[#00D98B]"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
              <div>
                <label className={labelClass}>Restriction Reason Categories (one per line)</label>
                <textarea
                  rows={5}
                  className={inputClass}
                  value={rawReasonsText}
                  onChange={(e) => setRawReasonsText(e.target.value)}
                />
              </div>
              <div>
                <label className={labelClass}>Reason for Settings Update</label>
                <input
                  className={inputClass}
                  placeholder="Optional audit note"
                  value={settingsReason}
                  onChange={(e) => setSettingsReason(e.target.value)}
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'settings' || !hasPermission('manage_settings')}
                className={primaryBtnClass}
              >
                Save Workplace Settings
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
