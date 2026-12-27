import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Flag, MessageSquare, Paperclip, PlusCircle, Send } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { ConnectConversation, ConnectMessage } from '../../lib/types';
import { uploadMarketplaceAttachment } from '../../lib/storageService';
import { formatDateTime } from '../../lib/constants';
import {
  EmptyState,
  PageHeader,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function TaskpayConnectPage() {
  const { firebaseUser, userRecord, effectiveRole, isAdmin, isStaff } = useAuth();
  const { pushToast } = usePlatform();

  const [conversations, setConversations] = useState<ConnectConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConnectMessage[]>([]);
  const [body, setBody] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [sending, setSending] = useState(false);

  // New conversation modal
  const [showNew, setShowNew] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newCategory, setNewCategory] = useState<ConnectConversation['category']>('support');
  const [newParticipantUid, setNewParticipantUid] = useState('');
  const [newFirstMsg, setNewFirstMsg] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    const convQuery =
      isAdmin || isStaff
        ? query(collection(db, 'connectConversations'), orderBy('updatedAt', 'desc'))
        : query(
            collection(db, 'connectConversations'),
            where('participantIds', 'array-contains', firebaseUser.uid)
          );

    const unsub = onSnapshot(
      convQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ConnectConversation, 'id'>) }))
          .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
        setConversations(list);
        setSelectedId((prev) => prev || list[0]?.id || null);
      },
      () => {
        // Silently degrade if no conversations yet
      }
    );
    return unsub;
  }, [firebaseUser, isAdmin, isStaff]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    const msgQuery = query(
      collection(db, 'connectMessages'),
      where('conversationId', '==', selectedId)
    );
    const unsub = onSnapshot(msgQuery, (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ConnectMessage, 'id'>) }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      setMessages(list);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    });
    return unsub;
  }, [selectedId]);

  const selectedConv = conversations.find((c) => c.id === selectedId) || null;

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userRecord || !newSubject.trim() || !newFirstMsg.trim()) {
      pushToast('Enter a subject and initial message.', 'error');
      return;
    }
    try {
      const now = new Date().toISOString();
      const participantIds = [firebaseUser.uid];
      const participantNames: Record<string, string> = { [firebaseUser.uid]: userRecord.fullName };
      const extraUid = newParticipantUid.trim();
      if (extraUid && extraUid !== firebaseUser.uid) {
        participantIds.push(extraUid);
        participantNames[extraUid] = extraUid.slice(0, 8);
      }

      const convRef = await addDoc(collection(db, 'connectConversations'), {
        subject: newSubject.trim(),
        category: newCategory,
        participantIds,
        participantNames,
        participantRoles: { [firebaseUser.uid]: effectiveRole },
        lastMessagePreview: newFirstMsg.trim().slice(0, 120),
        lastMessageAt: now,
        lastSenderId: firebaseUser.uid,
        flagged: false,
        createdBy: firebaseUser.uid,
        createdAt: now,
        updatedAt: now,
      });

      await addDoc(collection(db, 'connectMessages'), {
        conversationId: convRef.id,
        senderId: firebaseUser.uid,
        senderName: userRecord.fullName,
        senderRole: effectiveRole,
        body: newFirstMsg.trim(),
        createdAt: now,
      });

      setShowNew(false);
      setNewSubject('');
      setNewParticipantUid('');
      setNewFirstMsg('');
      setSelectedId(convRef.id);
      pushToast('Conversation started.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start conversation.', 'error');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userRecord || !selectedConv || (!body.trim() && !attachment)) return;
    setSending(true);
    try {
      let attachmentUrl = '';
      let attachmentName = '';
      if (attachment) {
        const up = await uploadMarketplaceAttachment('connect', selectedConv.id, attachment);
        attachmentUrl = up.url;
        attachmentName = up.name;
      }
      const now = new Date().toISOString();
      const text = body.trim() || `Shared attachment: ${attachmentName}`;
      await addDoc(collection(db, 'connectMessages'), {
        conversationId: selectedConv.id,
        senderId: firebaseUser.uid,
        senderName: userRecord.fullName,
        senderRole: effectiveRole,
        body: text,
        attachmentUrl: attachmentUrl || undefined,
        attachmentName: attachmentName || undefined,
        createdAt: now,
      });
      await updateDoc(doc(db, 'connectConversations', selectedConv.id), {
        lastMessagePreview: text.slice(0, 120),
        lastMessageAt: now,
        lastSenderId: firebaseUser.uid,
        updatedAt: now,
      });
      setBody('');
      setAttachment(null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleToggleFlag = async () => {
    if (!selectedConv || !isAdmin) return;
    try {
      await updateDoc(doc(db, 'connectConversations', selectedConv.id), {
        flagged: !selectedConv.flagged,
        updatedAt: new Date().toISOString(),
      });
      pushToast(selectedConv.flagged ? 'Conversation flag removed.' : 'Conversation flagged for moderation.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update flag.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="TASKPAY CONNECT"
        subtitle="Real-time participant-scoped messaging between clients, workers, agents, and authorized administrators."
        action={
          <button type="button" onClick={() => setShowNew((v) => !v)} className={primaryBtnClass}>
            <PlusCircle className="w-4 h-4" />
            New Conversation
          </button>
        }
      />

      {showNew && (
        <form onSubmit={handleCreateConversation} className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="tp-card-title text-[#F8FAFC]">Start New Conversation</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Subject</label>
              <input value={newSubject} onChange={(e) => setNewSubject(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as ConnectConversation['category'])}
                className={inputClass}
              >
                <option value="support">Support</option>
                <option value="task">Task Discussion</option>
                <option value="agent">Agent Assistance</option>
                <option value="admin">Admin Inquiry</option>
                <option value="general">General</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Other participant UID (optional)</label>
              <input
                value={newParticipantUid}
                onChange={(e) => setNewParticipantUid(e.target.value)}
                placeholder="Leave blank for Support/Admin"
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Message</label>
            <textarea
              rows={3}
              value={newFirstMsg}
              onChange={(e) => setNewFirstMsg(e.target.value)}
              className={inputClass}
              required
            />
          </div>
          <div className="flex gap-3">
            <button type="submit" className={primaryBtnClass}>Create Thread</button>
            <button type="button" onClick={() => setShowNew(false)} className={secondaryBtnClass}>Cancel</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[520px]">
        {/* Thread list */}
        <div className="lg:col-span-4 glass-panel rounded-2xl p-4 space-y-2 overflow-y-auto max-h-[600px]">
          <p className="text-xs font-semibold text-[#94A3B8] px-2 mb-2">
            Conversations ({conversations.length})
          </p>
          {conversations.length === 0 ? (
            <EmptyState
              title="No messages yet"
              description="Start a TASKPAY CONNECT conversation with support, an assigned client, or worker."
            />
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left rounded-xl p-3 transition-colors cursor-pointer ${
                  c.id === selectedId
                    ? 'bg-[#00D98B]/12 border border-[#00D98B]/30'
                    : 'hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#F8FAFC] truncate">{c.subject}</p>
                  {c.flagged && <Flag className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                </div>
                <p className="text-xs text-[#94A3B8] truncate mt-0.5">{c.lastMessagePreview || 'No messages yet'}</p>
                <p className="text-[11px] text-[#64748B] mt-1 capitalize">{c.category} · {formatDateTime(c.lastMessageAt || c.createdAt)}</p>
              </button>
            ))
          )}
        </div>

        {/* Active conversation */}
        <div className="lg:col-span-8 glass-panel rounded-2xl flex flex-col max-h-[600px]">
          {!selectedConv ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#94A3B8]">
              <MessageSquare className="w-5 h-5 mr-2 text-[#00D98B]" /> Select or start a conversation
            </div>
          ) : (
            <>
              <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#F8FAFC]">{selectedConv.subject}</h2>
                  <p className="text-xs text-[#94A3B8] capitalize">
                    {selectedConv.category} · {selectedConv.participantIds.length} participant(s)
                  </p>
                </div>
                {isAdmin && (
                  <button type="button" onClick={() => void handleToggleFlag()} className={secondaryBtnClass}>
                    <Flag className={`w-4 h-4 ${selectedConv.flagged ? 'text-rose-400' : ''}`} />
                    {selectedConv.flagged ? 'Unflag' : 'Flag'}
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {messages.map((m) => {
                  const mine = m.senderId === firebaseUser?.uid;
                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm ${
                          mine
                            ? 'bg-[#00D98B]/15 border border-[#00D98B]/30 text-[#F8FAFC]'
                            : 'bg-[#0D1726] border border-white/[0.08] text-[#E2E8F0]'
                        }`}
                      >
                        <p className="text-[11px] font-semibold text-[#94A3B8] mb-1">
                          {m.senderName} · {m.senderRole}
                        </p>
                        <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        {m.attachmentUrl && (
                          <a
                            href={m.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block mt-2 text-xs text-[#38BDF8] hover:underline"
                          >
                            Attachment: {m.attachmentName || 'Download'}
                          </a>
                        )}
                      </div>
                      <span className="text-[10px] text-[#64748B] mt-1">{formatDateTime(m.createdAt)}</span>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSend} className="p-4 border-t border-white/[0.08] flex items-center gap-2">
                <label className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer" title="Attach file">
                  <Paperclip className="w-4 h-4" />
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                  />
                </label>
                <input
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={attachment ? `Attached: ${attachment.name} — add note...` : 'Write a message...'}
                  className={`${inputClass} flex-1`}
                />
                <button type="submit" disabled={sending} className={primaryBtnClass}>
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
