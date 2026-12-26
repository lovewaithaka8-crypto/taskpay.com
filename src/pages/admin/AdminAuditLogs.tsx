import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatDateTime } from '../../lib/constants';
import { AuditLog } from '../../lib/types';
import { EmptyState, LoadingRows, PageHeader } from '../../components/UIPrimitives';

export function AdminAuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(query(collection(db, 'auditLogs'), limit(200)));
        if (!active) return;
        setLogs(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        subtitle="Permanent, immutable trail of logins, approvals, reward credits, withdrawals, role changes, and setting updates. Editing or deletion is blocked at the database rule layer."
      />

      {loading ? (
        <LoadingRows rows={6} />
      ) : logs.length === 0 ? (
        <EmptyState title="No audit logs yet" description="Platform actions will automatically populate this permanent log." />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Timestamp</th>
                  <th className="px-5 py-3.5 font-medium">Actor</th>
                  <th className="px-5 py-3.5 font-medium">Action</th>
                  <th className="px-5 py-3.5 font-medium">Target</th>
                  <th className="px-5 py-3.5 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-3 text-xs text-[#94A3B8] font-mono tabular-nums whitespace-nowrap">
                      {formatDateTime(l.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-xs">
                      <p className="text-[#F8FAFC]">{l.actorEmail || l.actorId}</p>
                      <p className="text-[#64748B]">{l.actorRole || 'user'}</p>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-[#00D98B]">{l.action}</td>
                    <td className="px-5 py-3 text-xs text-[#CBD5E1] font-mono">
                      {l.targetType}{l.targetId ? ` / ${l.targetId}` : ''}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#94A3B8] max-w-xs truncate">{l.details || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
