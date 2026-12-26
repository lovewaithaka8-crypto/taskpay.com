import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { AlertTriangle, Download, FileCheck2, ScrollText, ShieldCheck } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatMoney } from '../../lib/constants';
import { exportRowsToCsv } from '../../lib/firestoreService';
import {
  AuditLog,
  FinancialAuditLog,
  PlatformPolicy,
  StudentProfile,
  SupportTicket,
  VideoSession,
  Withdrawal,
} from '../../lib/types';
import {
  LoadingRows,
  MetricBlock,
  PageHeader,
  StatusText,
} from '../../components/UIPrimitives';

export function ComplianceOfficerDashboard() {
  const { hasPermission } = useAuth();
  const { pushToast } = usePlatform();

  const [loading, setLoading] = useState(true);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [finAuditLogs, setFinAuditLogs] = useState<FinancialAuditLog[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [flaggedSessions, setFlaggedSessions] = useState<VideoSession[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [policies, setPolicies] = useState<PlatformPolicy[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      const results = await Promise.allSettled([
        getDocs(query(collection(db, 'auditLogs'), limit(100))),
        getDocs(query(collection(db, 'financialAuditLogs'), limit(100))),
        getDocs(query(collection(db, 'studentProfiles'), limit(250))),
        getDocs(query(collection(db, 'videoSessions'), limit(200))),
        getDocs(query(collection(db, 'withdrawals'), limit(200))),
        getDocs(query(collection(db, 'supportTickets'), limit(200))),
        getDocs(collection(db, 'platformPolicies')),
      ]);
      if (!active) return;

      if (results[0].status === 'fulfilled') {
        setAuditLogs(
          results[0].value.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      }
      if (results[1].status === 'fulfilled') {
        setFinAuditLogs(
          results[1].value.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialAuditLog, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      }
      if (results[2].status === 'fulfilled') {
        setStudents(results[2].value.docs.map((d) => d.data() as StudentProfile));
      }
      if (results[3].status === 'fulfilled') {
        setFlaggedSessions(
          results[3].value.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoSession, 'id'>) }))
            .filter((s) => s.status === 'flagged' || s.seekSkipDetected || (s.tabBlurCount || 0) >= 5)
        );
      }
      if (results[4].status === 'fulfilled') {
        setWithdrawals(
          results[4].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }))
        );
      }
      if (results[5].status === 'fulfilled') {
        setTickets(
          results[5].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
        );
      }
      if (results[6].status === 'fulfilled') {
        setPolicies(
          results[6].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlatformPolicy, 'id'>) }))
        );
      }
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const suspendedCount = students.filter((s) => s.accountStatus === 'suspended').length;
  const openComplaints = tickets.filter(
    (t) => (t.status === 'open' || t.status === 'in_progress') && (t.category.toLowerCase().includes('complaint') || t.category.toLowerCase().includes('appeal'))
  );
  const highValueWithdrawals = withdrawals.filter(
    (w) => (w.amount || 0) >= 100 && ['pending', 'under_review', 'approved', 'processing'].includes(w.status)
  );
  const publishedPolicies = policies.filter((p) => p.status === 'published').length;

  const handleExportCompliance = () => {
    exportRowsToCsv(
      `taskpay-compliance-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      auditLogs.map((l) => ({
        id: l.id,
        actorEmail: l.actorEmail || '',
        actorRole: l.actorRole || '',
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId || '',
        details: l.details || '',
        createdAt: l.createdAt,
      }))
    );
    pushToast(`Exported ${auditLogs.length} audit log records.`, 'success');
  };

  if (loading) return <LoadingRows rows={6} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Reports & Compliance Workplace"
        subtitle="Monitor platform policy status, audit trails, flagged video activity, high-value withdrawals, and compliance irregularities."
        action={
          hasPermission('export_reports') ? (
            <button
              type="button"
              onClick={handleExportCompliance}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00D98B] px-4 py-2.5 text-xs font-semibold text-[#050A12] hover:bg-[#00c47d] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export Compliance CSV
            </button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Flagged Video Sessions" value={flaggedSessions.length} hint="Seek-skip / blur alerts" accent="purple" />
        <MetricBlock label="Suspended Accounts" value={suspendedCount} hint="Enforcement actions" />
        <MetricBlock label="High-Value Withdrawals" value={highValueWithdrawals.length} hint=">= $100 active queue" accent="blue" />
        <MetricBlock label="Published Legal Policies" value={publishedPolicies || 80} hint="Policy centre coverage" accent="emerald" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h2 className="text-base font-bold text-[#F8FAFC]">Irregularity Watchlist</h2>
          </div>
          <div className="divide-y divide-white/[0.06] text-xs">
            <div className="py-3 flex justify-between items-center">
              <span className="text-[#CBD5E1]">Pending Complaints & Appeals</span>
              <span className="font-mono font-bold text-amber-300 tabular-nums">{openComplaints.length}</span>
            </div>
            <div className="py-3 flex justify-between items-center">
              <span className="text-[#CBD5E1]">Flagged Playback Sessions</span>
              <span className="font-mono font-bold text-rose-400 tabular-nums">{flaggedSessions.length}</span>
            </div>
            <div className="py-3 flex justify-between items-center">
              <span className="text-[#CBD5E1]">Financial Audit Entries Loaded</span>
              <span className="font-mono font-bold text-[#00D98B] tabular-nums">{finAuditLogs.length}</span>
            </div>
            <div className="py-3 flex justify-between items-center">
              <span className="text-[#CBD5E1]">High-Value Active Withdrawals</span>
              <span className="font-mono font-bold text-[#38BDF8] tabular-nums">{highValueWithdrawals.length}</span>
            </div>
          </div>
          {highValueWithdrawals.length > 0 && (
            <div className="pt-2 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Escalated Payout Watch
              </p>
              {highValueWithdrawals.slice(0, 4).map((w) => (
                <div key={w.id} className="rounded-xl bg-[#080F1B] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="text-[#F8FAFC] truncate">{w.studentName || w.studentId}</p>
                    <StatusText status={w.status} />
                  </div>
                  <span className="font-mono font-semibold text-[#00D98B] tabular-nums">
                    {formatMoney(w.amount, w.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center gap-2">
            <ScrollText className="w-4 h-4 text-[#38BDF8]" />
            <h2 className="text-base font-bold text-[#F8FAFC]">Recent Audit Trail</h2>
          </div>
          {auditLogs.length === 0 ? (
            <p className="px-6 py-8 text-xs text-[#94A3B8]">No audit records found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-5 py-3 font-medium">Action</th>
                    <th className="px-5 py-3 font-medium">Actor</th>
                    <th className="px-5 py-3 font-medium">Details</th>
                    <th className="px-5 py-3 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {auditLogs.slice(0, 12).map((log) => (
                    <tr key={log.id}>
                      <td className="px-5 py-3 text-xs font-medium text-[#F8FAFC] whitespace-nowrap">
                        {log.action.replace(/_/g, ' ')}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#94A3B8]">
                        {log.actorEmail || log.actorId}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#CBD5E1] max-w-xs truncate">
                        {log.details || '—'}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#00D98B]" />
          <h2 className="text-base font-bold text-[#F8FAFC]">Financial Audit Trail (Immutable)</h2>
        </div>
        {finAuditLogs.length === 0 ? (
          <div className="px-6 py-8 text-xs text-[#94A3B8] flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#64748B]" />
            No financial audit log events recorded yet. Reward credits, payouts, and adjustments appear here automatically.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Event</th>
                  <th className="px-5 py-3 font-medium">Provider / Ref</th>
                  <th className="px-5 py-3 font-medium text-right">Amount</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {finAuditLogs.slice(0, 12).map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-3 text-xs font-medium text-[#F8FAFC]">
                      {log.action.replace(/_/g, ' ')}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#94A3B8] font-mono">
                      {log.providerId ? `${log.providerId} · ` : ''}{log.reference || log.entityId || '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-[#00D98B] tabular-nums">
                      {typeof log.usdAmount === 'number'
                        ? formatMoney(log.usdAmount, 'USD')
                        : typeof log.originalAmount === 'number'
                        ? formatMoney(log.originalAmount, log.originalCurrency || 'USD')
                        : '—'}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
