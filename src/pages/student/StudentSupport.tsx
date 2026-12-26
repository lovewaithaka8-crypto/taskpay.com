import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime } from '../../lib/constants';
import { SupportMessage, SupportTicket } from '../../lib/types';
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

export function StudentSupport() {
  const { firebaseUser, userRecord } = useAuth();
  const { pushToast } = usePlatform();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [openCreate, setOpenCreate] = useState(false);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Assignments');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');

  const loadTickets = async () => {
    if (!firebaseUser?.uid) return;
    try {
      const snap = await getDocs(
        query(collection(db, 'supportTickets'), where('studentId', '==', firebaseUser.uid), limit(50))
      );
      setTickets(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTickets();
  }, [firebaseUser?.uid]);

  const openThread = async (ticket: SupportTicket) => {
    setActiveTicket(ticket);
    try {
      const snap = await getDocs(
        query(collection(db, 'supportMessages'), where('ticketId', '==', ticket.id), limit(100))
      );
      setMessages(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportMessage, 'id'>) }))
          .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
      );
    } catch {
      setMessages([]);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userRecord) return;
    setBusy(true);
    try {
      const ticketId = makeId('tkt');
      const now = new Date().toISOString();
      await setDoc(doc(db, 'supportTickets', ticketId), {
        studentId: firebaseUser.uid,
        studentName: userRecord.fullName.slice(0, 120),
        studentEmail: userRecord.email.slice(0, 200),
        subject: subject.trim().slice(0, 200),
        category,
        status: 'open',
        priority,
        lastMessagePreview: body.trim().slice(0, 280),
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'supportMessages', makeId('smsg')), {
        ticketId,
        senderId: firebaseUser.uid,
        senderName: userRecord.fullName.slice(0, 120),
        senderRole: 'student',
        body: body.trim().slice(0, 3000),
        createdAt: now,
      });
      setSubject('');
      setBody('');
      setOpenCreate(false);
      pushToast('Support ticket submitted.', 'success');
      await loadTickets();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to create ticket.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !firebaseUser || !userRecord || !replyText.trim()) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const msgId = makeId('smsg');
      const newMsg: SupportMessage = {
        id: msgId,
        ticketId: activeTicket.id,
        senderId: firebaseUser.uid,
        senderName: userRecord.fullName.slice(0, 120),
        senderRole: 'student',
        body: replyText.trim().slice(0, 3000),
        createdAt: now,
      };
      await setDoc(doc(db, 'supportMessages', msgId), {
        ticketId: newMsg.ticketId,
        senderId: newMsg.senderId,
        senderName: newMsg.senderName,
        senderRole: newMsg.senderRole,
        body: newMsg.body,
        createdAt: newMsg.createdAt,
      });
      await updateDoc(doc(db, 'supportTickets', activeTicket.id), {
        lastMessagePreview: newMsg.body.slice(0, 280),
        updatedAt: now,
      });
      setMessages((prev) => [...prev, newMsg]);
      setReplyText('');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to send reply.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Support Centre"
        subtitle="Open a ticket for account approvals, assignment reviews, video verifications, or withdrawal inquiries."
        action={
          <button type="button" onClick={() => setOpenCreate(true)} className={primaryBtnClass}>
            New Support Ticket
          </button>
        }
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No support tickets yet"
          description="Need help with an assignment, video session, or payout? Create a support ticket to reach our team."
          action={
            <button type="button" onClick={() => setOpenCreate(true)} className={primaryBtnClass}>
              Create Ticket
            </button>
          }
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden divide-y divide-white/[0.06]">
          {tickets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => void openThread(t)}
              className="w-full text-left px-6 py-4 hover:bg-white/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold text-[#F8FAFC]">{t.subject}</p>
                <p className="text-xs text-[#94A3B8] mt-0.5 line-clamp-1">
                  {t.category} · {t.lastMessagePreview || 'No messages yet'}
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

      <Modal open={openCreate} onClose={() => setOpenCreate(false)} title="New Support Ticket">
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <div>
            <label className={labelClass}>Subject</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                <option>Assignments</option>
                <option>Video Campaigns</option>
                <option>Wallet & Withdrawals</option>
                <option>Account Verification</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as 'low' | 'normal' | 'high')} className={inputClass}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Message</label>
            <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} required />
          </div>
          <button type="submit" disabled={busy} className={primaryBtnClass}>
            {busy ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title={activeTicket?.subject || 'Ticket'}
        subtitle={activeTicket ? `${activeTicket.category} · ${activeTicket.status.replace('_', ' ')}` : ''}
      >
        <div className="space-y-4">
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl p-3.5 text-sm ${
                  m.senderRole === 'student'
                    ? 'bg-[#080F1B] border border-white/[0.08]'
                    : 'bg-[#00D98B]/10 border border-[#00D98B]/20'
                }`}
              >
                <p className="text-xs text-[#94A3B8] mb-1">
                  <strong className="text-[#F8FAFC]">{m.senderName}</strong> · {formatDateTime(m.createdAt)}
                </p>
                <p className="text-[#CBD5E1] whitespace-pre-wrap">{m.body}</p>
              </div>
            ))}
          </div>

          {activeTicket && activeTicket.status !== 'closed' && (
            <form onSubmit={handleSendReply} className="space-y-3 pt-3 border-t border-white/[0.08]">
              <textarea
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                className={inputClass}
                required
              />
              <button type="submit" disabled={busy} className={primaryBtnClass}>
                Send Reply
              </button>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
