import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { History } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime } from '../../lib/constants';
import { ClientActivityEvent } from '../../lib/clientManagementTypes';
import { EmptyState, LoadingRows, PageHeader } from '../../components/UIPrimitives';

export function ClientActivityPage() {
  const { firebaseUser } = useAuth();
  const [events, setEvents] = useState<ClientActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    let active = true;
    (async () => {
      try {
        // Strictly queries only client-visible events owned by this client (also enforced by Firestore rules)
        const snap = await getDocs(
          query(
            collection(db, 'clientActivityEvents'),
            where('clientId', '==', uid),
            where('visibleToClient', '==', true),
            limit(100)
          )
        );
        if (active) {
          setEvents(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<ClientActivityEvent, 'id'>) }))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        }
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity History"
        subtitle="Chronological log of your own account updates, profile edits, payments, and milestone actions."
      />

      {loading ? (
        <LoadingRows rows={5} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<History className="w-8 h-8" />}
          title="No activity recorded yet"
          description="Your account updates, wallet adjustments, and membership milestones will appear here as they happen."
        />
      ) : (
        <div className="space-y-2.5">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-semibold text-[#F8FAFC] text-sm">{ev.action}</p>
                <p className="text-[#CBD5E1] mt-0.5">{ev.description}</p>
                <p className="text-[#64748B] mt-1 capitalize">Category: {ev.category}</p>
              </div>
              <span className="text-[#64748B] whitespace-nowrap">{formatDateTime(ev.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
