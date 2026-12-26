import React, { useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Download, Printer } from 'lucide-react';
import { db } from '../../lib/firebase';
import { usePlatform } from '../../contexts/PlatformContext';
import { exportRowsToCsv } from '../../lib/firestoreService';
import { PageHeader, inputClass, labelClass, secondaryBtnClass } from '../../components/UIPrimitives';

const REPORT_DEFS = [
  { key: 'students', label: 'Student Registrations', collection: 'studentProfiles' },
  { key: 'users', label: 'User Activity & Roles', collection: 'users' },
  { key: 'submissions', label: 'Assignment Submissions', collection: 'assignmentSubmissions' },
  { key: 'assignments', label: 'Assignments Catalogue', collection: 'assignments' },
  { key: 'video_completions', label: 'Video Participation & Reviews', collection: 'videoCompletions' },
  { key: 'videos', label: 'Video Campaigns', collection: 'videoCampaigns' },
  { key: 'transactions', label: 'Wallet Transactions Ledger', collection: 'walletTransactions' },
  { key: 'withdrawals', label: 'Withdrawals & Payouts', collection: 'withdrawals' },
  { key: 'referrals', label: 'Referral Tracking', collection: 'referrals' },
  { key: 'audit_logs', label: 'Staff & Admin Audit Activity', collection: 'auditLogs' },
];

export function AdminReports() {
  const { pushToast } = usePlatform();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const handleExport = async (key: string, collName: string) => {
    setBusyKey(key);
    try {
      const snap = await getDocs(collection(db, collName));
      let rows: Record<string, unknown>[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Record<string, unknown>),
      }));
      if (fromDate) {
        rows = rows.filter((r) => String(r.createdAt || '') >= fromDate);
      }
      if (toDate) {
        rows = rows.filter((r) => String(r.createdAt || '') <= `${toDate}T23:59:59Z`);
      }
      if (rows.length === 0) {
        pushToast('No records found for the selected date range.', 'info');
      } else {
        exportRowsToCsv(`taskpay_${key}_${new Date().toISOString().slice(0, 10)}.csv`, rows);
        pushToast(`Exported ${rows.length} rows to CSV.`, 'success');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Reports & Exports"
        subtitle="Export real Firestore collection snapshots to CSV or print filtered summaries."
        action={
          <button type="button" onClick={() => window.print()} className={`${secondaryBtnClass} no-print`}>
            <Printer className="w-4 h-4" />
            Print Page
          </button>
        }
      />

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>From Date (optional)</label>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>To Date (optional)</label>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputClass} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {REPORT_DEFS.map((r) => (
          <div key={r.key} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#F8FAFC]">{r.label}</h3>
              <p className="text-xs text-[#64748B] font-mono mt-0.5">{r.collection}</p>
            </div>
            <button
              type="button"
              disabled={busyKey === r.key}
              onClick={() => void handleExport(r.key, r.collection)}
              className={secondaryBtnClass}
            >
              <Download className="w-4 h-4" />
              {busyKey === r.key ? 'Exporting...' : 'CSV'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
