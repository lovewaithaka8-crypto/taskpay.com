import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime } from '../../lib/constants';
import { AppNotification } from '../../lib/types';
import { safeMarkNotificationRead } from '../../lib/firestoreService';
import { EmptyState, LoadingRows, PageHeader } from '../../components/UIPrimitives';

export function StudentNotifications() {
  const { firebaseUser } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    let active = true;
    async function load() {
      try {
        const [mineSnap, allSnap] = await Promise.all([
          getDocs(query(collection(db, 'notifications'), where('userId', '==', firebaseUser!.uid), limit(50))),
          getDocs(query(collection(db, 'notifications'), where('userId', '==', 'all'), limit(25))),
        ]);
        if (!active) return;
        const map = new Map<string, AppNotification>();
        [...mineSnap.docs, ...allSnap.docs].forEach((d) => {
          map.set(d.id, { id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) });
        });
        setItems(
          Array.from(map.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const markRead = async (n: AppNotification) => {
    if (n.read || n.userId === 'all') return;
    try {
      await safeMarkNotificationRead(n.id);
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    } catch {
      // Handled inside helper
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Account updates, submission decisions, video review confirmations, and administrative announcements."
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" description="You are all caught up." />
      ) : (
        <div className="divide-y divide-white/[0.07] bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                n.read ? 'opacity-75' : 'bg-[#00D98B]/[0.03]'
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-[#F8FAFC]">{n.title}</p>
                <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed">{n.message}</p>
                <p className="text-xs text-[#64748B] mt-2 tabular-nums">
                  {n.category} · {formatDateTime(n.createdAt)}
                </p>
              </div>
              {!n.read && n.userId !== 'all' && (
                <button
                  type="button"
                  onClick={() => void markRead(n)}
                  className="text-xs font-medium text-[#00D98B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
