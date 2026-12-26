import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDocs, limit, query, updateDoc } from 'firebase/firestore';
import { AlertTriangle, CheckCircle2, ShieldAlert, UserCheck } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate } from '../../lib/constants';
import { AccountStatus, StudentProfile } from '../../lib/types';
import { createNotification, logAuditEvent } from '../../lib/firestoreService';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  PageHeader,
  StatusText,
  dangerBtnClass,
  primaryBtnClass,
} from '../../components/UIPrimitives';

export function VerificationOfficerDashboard() {
  const { hasPermission, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState('');

  const canVerify = hasPermission('verify_students');
  const canSuspend = hasPermission('suspend_accounts');

  const load = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'studentProfiles'), limit(250)));
      setStudents(
        snap.docs
          .map((d) => d.data() as StudentProfile)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateStatus = async (student: StudentProfile, status: AccountStatus) => {
    setBusyUid(student.uid);
    try {
      const now = new Date().toISOString();
      await Promise.all([
        updateDoc(doc(db, 'studentProfiles', student.uid), {
          accountStatus: status,
          updatedAt: now,
        }),
        updateDoc(doc(db, 'users', student.uid), {
          accountStatus: status,
          updatedAt: now,
        }),
      ]);
      await createNotification({
        userId: student.uid,
        title: status === 'active' ? 'Account Verified & Approved' : 'Account Suspended',
        message:
          status === 'active'
            ? 'Your student registration has been verified. You now have access to assignments and video campaigns.'
            : 'Your student account was flagged and suspended pending compliance review.',
        category: 'account',
      });
      await logAuditEvent({
        action: `verification_${status}`,
        targetType: 'studentProfiles',
        targetId: student.uid,
        details: `Verification Officer marked ${student.email} as ${status}`,
        actorRole: effectiveRole,
      });
      pushToast(`Marked ${student.fullName} as ${status.replace('_', ' ')}.`, 'success');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusyUid('');
    }
  };

  const pending = students.filter((s) => s.accountStatus === 'pending_approval');
  const activeCount = students.filter((s) => s.accountStatus === 'active').length;
  const suspendedCount = students.filter((s) => s.accountStatus === 'suspended').length;

  // Detect duplicate referral cluster or missing contact info indicators
  const referralCounts: Record<string, number> = {};
  students.forEach((s) => {
    if (s.referredByCode) {
      referralCounts[s.referredByCode] = (referralCounts[s.referredByCode] || 0) + 1;
    }
  });
  const suspicious = students.filter(
    (s) =>
      !s.phone ||
      s.phone.trim().length < 7 ||
      (s.referredByCode && (referralCounts[s.referredByCode] || 0) >= 5)
  );

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Student Verification Workplace"
        subtitle="Review registration details, verify legitimate student accounts, and flag or suspend suspicious registrations."
        action={
          <Link
            to="/staff/students"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D1726] border border-white/[0.1] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#00D98B]/50 whitespace-nowrap"
          >
            <UserCheck className="w-4 h-4 text-[#00D98B]" />
            Full Student Directory
          </Link>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Pending Verification" value={pending.length} hint="Awaiting approval" accent="blue" />
        <MetricBlock label="Verified Active" value={activeCount} hint="Approved students" accent="emerald" />
        <MetricBlock label="Suspended" value={suspendedCount} hint="Restricted accounts" />
        <MetricBlock label="Suspicious Indicators" value={suspicious.length} hint="Missing phone / high ref cluster" accent="purple" />
      </div>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#00D98B]" />
          <h2 className="text-base font-bold text-[#F8FAFC]">
            Pending Student Registrations ({pending.length})
          </h2>
        </div>
        {pending.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Verification queue clear"
              description="All student registrations have been reviewed."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Student</th>
                  <th className="px-5 py-3 font-medium">Phone / Country</th>
                  <th className="px-5 py-3 font-medium">Institution</th>
                  <th className="px-5 py-3 font-medium">Registered</th>
                  <th className="px-5 py-3 font-medium">Indicators</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {pending.map((s) => {
                  const missingPhone = !s.phone || s.phone.trim().length < 7;
                  const refCluster = s.referredByCode && (referralCounts[s.referredByCode] || 0) >= 5;
                  return (
                    <tr key={s.uid}>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-medium text-[#F8FAFC]">{s.fullName}</p>
                        <p className="text-[#94A3B8]">{s.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">
                        <p>{s.phone || 'Missing'}</p>
                        <p className="text-[#94A3B8]">{s.country || '—'}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#94A3B8]">{s.institution || '—'}</td>
                      <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                        {formatDate(s.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {missingPhone || refCluster ? (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {missingPhone ? 'Missing phone' : 'Ref cluster'}
                          </span>
                        ) : (
                          <span className="text-[#00D98B]">Clean</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canVerify && (
                            <button
                              type="button"
                              disabled={busyUid === s.uid}
                              onClick={() => void updateStatus(s, 'active')}
                              className={`${primaryBtnClass} py-1.5 px-3 text-xs`}
                            >
                              Approve
                            </button>
                          )}
                          {canSuspend && (
                            <button
                              type="button"
                              disabled={busyUid === s.uid}
                              onClick={() => void updateStatus(s, 'suspended')}
                              className={`${dangerBtnClass} py-1.5 px-3 text-xs`}
                            >
                              Flag / Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-400" />
          <h2 className="text-base font-bold text-[#F8FAFC]">
            Suspicious Indicators Watchlist ({suspicious.length})
          </h2>
        </div>
        {suspicious.length === 0 ? (
          <p className="px-6 py-8 text-xs text-[#94A3B8]">
            No accounts currently trigger missing-phone or referral-cluster flags.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06] text-xs">
            {suspicious.slice(0, 12).map((s) => (
              <div key={s.uid} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-[#F8FAFC]">{s.fullName} — {s.email}</p>
                  <p className="text-[#94A3B8] mt-0.5">
                    {!s.phone || s.phone.trim().length < 7 ? 'Missing or incomplete phone number' : `High referral cluster (${s.referredByCode})`}
                  </p>
                </div>
                <StatusText status={s.accountStatus} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
