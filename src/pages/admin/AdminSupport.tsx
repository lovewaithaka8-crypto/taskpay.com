import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime } from '../../lib/constants';
import { ContactMessage, SupportMessage, SupportTicket, TicketStatus } from '../../lib/types';
import { makeId } from '../../lib/validators';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
} from '../../components/UIPrimitives';

export function AdminSupport() {
  const { firebaseUser, userRecord, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [contactMsgs, setContactMsgs] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [nextStatus, setNextStatus] = useState<TicketStatus>('in_progress');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [tSnap, cSnap] = await Promise.all([
        getDocs(collection(db, 'supportTickets')),
        getDocs(collection(db, 'contactMessages')),
      ]);
      setTickets(
        tSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
      setContactMsgs(
        cSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ContactMessage, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openTicket = async (t: SupportTicket) => {
    setActiveTicket(t);
    setNextStatus(t.status);
    try {
      const snap = await getDocs(query(collection(db, 'supportMessages'), where('ticketId', '==', t.id)));
      setMessages(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportMessage, 'id'>) }))
          .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
      );
    } catch {
      setMessages([]);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !firebaseUser || !userRecord) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      if (replyText.trim()) {
        const msgId = makeId('smsg');
        const msg: SupportMessage = {
          id: msgId,
          ticketId: activeTicket.id,
          senderId: firebaseUser.uid,
          senderName: userRecord.fullName.slice(0, 120),
          senderRole: effectiveRole,
          body: replyText.trim().slice(0, 3000),
          createdAt: now,
        };
        await setDoc(doc(db, 'supportMessages', msgId), {
          ticketId: msg.ticketId,
          senderId: msg.senderId,
          senderName: msg.senderName,
          senderRole: msg.senderRole,
          body: msg.body,
          createdAt: msg.createdAt,
        });
        setMessages((prev) => [...prev, msg]);
      }

      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        status: nextStatus,
        assignedTo: firebaseUser.uid,
        ...(replyText.trim() ? { lastMessagePreview: replyText.trim().slice(0, 280) } : {}),
        updatedAt: now,
      });
      setReplyText('');
      pushToast('Support ticket updated.', 'success');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Support Management"
        subtitle="Respond to student support tickets and public contact form inquiries."
      />

      {loading ? (
        <LoadingRows rows={5} />
      ) : (
        <div className="space-y-6">
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08]">
              <h2 className="text-base font-bold text-[#F8FAFC]">Student Support Tickets</h2>
            </div>
            {tickets.length === 0 ? (
              <div className="p-6"><EmptyState title="No support tickets" description="Student support requests will appear here." /></div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {tickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void openTicket(t)}
                    className="w-full text-left px-6 py-4 hover:bg-white/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#F8FAFC]">{t.subject}</p>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        {t.studentName || t.studentEmail} · {t.category} · Priority: {t.priority}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <StatusText status={t.status} />
                      <span className="text-xs text-[#64748B] tabular-nums">{formatDateTime(t.createdAt)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08]">
              <h2 className="text-base font-bold text-[#F8FAFC]">Public Contact Messages</h2>
            </div>
            {contactMsgs.length === 0 ? (
              <div className="p-6"><EmptyState title="No contact inquiries yet" description="Messages submitted on the public Contact page appear here." /></div>
            ) : (
              <div className="divide-y divide-white/[0.06] text-xs">
                {contactMsgs.map((m) => (
                  <div key={m.id} className="px-6 py-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-[#F8FAFC]">{m.subject}</p>
                      <span className="text-[#64748B] tabular-nums">{formatDateTime(m.createdAt)}</span>
                    </div>
                    <p className="text-[#38BDF8]">{m.name} ({m.email})</p>
                    <p className="text-[#94A3B8] whitespace-pre-wrap">{m.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={Boolean(activeTicket)} onClose={() => setActiveTicket(null)} title={activeTicket?.subject || 'Ticket'}>
        <div className="space-y-4">
          <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div key={m.id} className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3.5 text-sm">
                <p className="text-xs text-[#94A3B8] mb-1">
                  <strong className="text-[#F8FAFC]">{m.senderName}</strong> ({m.senderRole}) · {formatDateTime(m.createdAt)}
                </p>
                <p className="text-[#CBD5E1] whitespace-pre-wrap">{m.body}</p>
              </div>
            ))}
          </div>
          <form onSubmit={handleReply} className="space-y-3 pt-3 border-t border-white/[0.08]">
            <div>
              <label className={labelClass}>Ticket Status</label>
              <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as TicketStatus)} className={inputClass}>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Reply (optional if only changing status)</label>
              <textarea rows={3} value={replyText} onChange={(e) => setReplyText(e.target.value)} className={inputClass} />
            </div>
            <button type="submit" disabled={busy} className={primaryBtnClass}>
              {busy ? 'Saving...' : 'Update Ticket'}
            </button>
          </form>
        </div>
      </Modal>
    </div>
  );
}
