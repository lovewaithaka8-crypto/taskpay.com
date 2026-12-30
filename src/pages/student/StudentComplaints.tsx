import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FileUp, MessageSquare, Plus, Send, ShieldAlert, X } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import {
  ClientComplaint,
  ComplaintMessage,
  ComplaintPlatformSettings,
  DEFAULT_COMPLAINT_CATEGORIES,
} from '../../lib/communityTypes';
import { generateReference } from '../../lib/videoAssessmentUtils';
import { logComplaintActivity } from '../../lib/communityService';
import { uploadComplaintAttachment } from '../../lib/storageService';
import { formatDateTime, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import { makeId } from '../../lib/validators';
import {
  EmptyState,
  PageHeader,
  StatusBadge,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function StudentComplaints() {
  const { firebaseUser, userRecord } = useAuth();
  const { pushToast } = usePlatform();

  const [complaints, setComplaints] = useState<ClientComplaint[]>([]);
  const [categories, setCategories] = useState<string[]>([...DEFAULT_COMPLAINT_CATEGORIES]);
  const [selected, setSelected] = useState<ClientComplaint | null>(null);
  const [messages, setMessages] = useState<ComplaintMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');

  // New complaint modal
  const [createOpen, setCreateOpen] = useState(false);
  const [category, setCategory] = useState<string>(DEFAULT_COMPLAINT_CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [relatedReference, setRelatedReference] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [replyFile, setReplyFile] = useState<File | null>(null);
  const [sendingReply, setSendingReply] = useState(false);

  const loadComplaints = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [cSnap, cfgSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'clientComplaints'),
            where('clientId', '==', firebaseUser.uid),
            limit(50)
          )
        ),
        getDoc(doc(db, 'platformSettings', 'complaints')),
      ]);
      const rows = cSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ClientComplaint, 'id'>) }))
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
      setComplaints(rows);
      if (cfgSnap.exists()) {
        const cfg = cfgSnap.data() as ComplaintPlatformSettings;
        if (Array.isArray(cfg.categories) && cfg.categories.length > 0) {
          setCategories(cfg.categories);
          setCategory((prev) => (cfg.categories.includes(prev) ? prev : cfg.categories[0]));
        }
      }
      if (selected) {
        const updated = rows.find((r) => r.id === selected.id) || null;
        setSelected(updated);
      }
    } catch {
      pushToast('Could not load your complaints right now.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadComplaints();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser?.uid]);

  const loadMessages = async (complaint: ClientComplaint) => {
    if (!firebaseUser) return;
    try {
      // Strictly query non-internal messages belonging to this client
      const q = query(
        collection(db, 'complaintMessages'),
        where('complaintId', '==', complaint.id),
        where('clientId', '==', firebaseUser.uid),
        where('isInternal', '==', false),
        orderBy('createdAt', 'asc'),
        limit(100)
      );
      const snap = await getDocs(q);
      setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ComplaintMessage, 'id'>) })));
    } catch {
      // Fallback without orderBy in case composite index is still building
      try {
        const snap = await getDocs(
          query(
            collection(db, 'complaintMessages'),
            where('complaintId', '==', complaint.id),
            where('clientId', '==', firebaseUser.uid),
            where('isInternal', '==', false),
            limit(100)
          )
        );
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ComplaintMessage, 'id'>) }))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setMessages(rows);
      } catch {
        setMessages([]);
      }
    }
  };

  const handleSelect = (complaint: ClientComplaint) => {
    setSelected(complaint);
    setReplyText('');
    setReplyFile(null);
    void loadMessages(complaint);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (subject.trim().length < 4 || details.trim().length < 15) {
      pushToast('Please provide a clear subject and complaint description (at least 15 characters).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const id = makeId('cmp');
      const reference = generateReference('TP-CMP');
      const now = new Date().toISOString();
      const clientName = userRecord?.fullName || firebaseUser.displayName || 'Client';
      const clientEmail = userRecord?.email || firebaseUser.email || '';

      let attachmentUrl: string | undefined;
      let attachmentName: string | undefined;
      if (attachmentFile) {
        const uploaded = await uploadComplaintAttachment(firebaseUser.uid, id, attachmentFile);
        attachmentUrl = uploaded.url;
        attachmentName = uploaded.name;
      }

      const payload: Omit<ClientComplaint, 'id'> = {
        reference,
        clientId: firebaseUser.uid,
        clientName: clientName.slice(0, 120),
        clientEmail: clientEmail.slice(0, 160),
        category: category.slice(0, 80),
        subject: subject.trim().slice(0, 160),
        details: details.trim().slice(0, 3000),
        ...(relatedReference.trim() ? { relatedReference: relatedReference.trim().slice(0, 100) } : {}),
        ...(attachmentUrl ? { attachmentUrl, attachmentName } : {}),
        status: 'new',
        createdAt: now,
        updatedAt: now,
      };

      await setDoc(doc(db, 'clientComplaints', id), payload);

      await setDoc(doc(db, 'complaintMessages', makeId('cmsg')), {
        complaintId: id,
        clientId: firebaseUser.uid,
        senderId: firebaseUser.uid,
        senderName: clientName.slice(0, 120),
        senderRole: 'client',
        body: details.trim().slice(0, 3000),
        isInternal: false,
        ...(attachmentUrl ? { attachmentUrl, attachmentName } : {}),
        createdAt: now,
      });

      await logComplaintActivity({
        complaintId: id,
        clientId: firebaseUser.uid,
        actorName: clientName,
        actorRole: 'client',
        action: 'complaint_submitted',
        details: `Submitted complaint ${reference} under "${category}".`,
      });

      pushToast(`Complaint submitted. Reference: ${reference}`, 'success');
      setSubject('');
      setDetails('');
      setRelatedReference('');
      setAttachmentFile(null);
      setCreateOpen(false);
      await loadComplaints();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to submit complaint.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selected) return;
    if (!replyText.trim() && !replyFile) {
      pushToast('Enter a reply or attach supporting evidence.', 'error');
      return;
    }

    setSendingReply(true);
    try {
      const now = new Date().toISOString();
      const clientName = userRecord?.fullName || firebaseUser.displayName || 'Client';
      let attachmentUrl: string | undefined;
      let attachmentName: string | undefined;
      if (replyFile) {
        const uploaded = await uploadComplaintAttachment(firebaseUser.uid, selected.id, replyFile);
        attachmentUrl = uploaded.url;
        attachmentName = uploaded.name;
      }

      const messageBody = replyText.trim() || `Uploaded supporting file: ${attachmentName || 'evidence'}`;
      await setDoc(doc(db, 'complaintMessages', makeId('cmsg')), {
        complaintId: selected.id,
        clientId: firebaseUser.uid,
        senderId: firebaseUser.uid,
        senderName: clientName.slice(0, 120),
        senderRole: 'client',
        body: messageBody.slice(0, 2500),
        isInternal: false,
        ...(attachmentUrl ? { attachmentUrl, attachmentName } : {}),
        createdAt: now,
      });

      const nextStatus = selected.status === 'awaiting_client_response' ? 'under_review' : selected.status;
      await updateDoc(doc(db, 'clientComplaints', selected.id), {
        status: nextStatus,
        updatedAt: now,
      });

      await logComplaintActivity({
        complaintId: selected.id,
        clientId: firebaseUser.uid,
        actorName: clientName,
        actorRole: 'client',
        action: 'client_replied',
        details: attachmentName ? `Client replied with attachment (${attachmentName}).` : 'Client replied to complaint.',
      });

      setReplyText('');
      setReplyFile(null);
      await loadMessages(selected);
      await loadComplaints();
      pushToast('Your response has been sent to the Support Team.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not send reply.', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const filtered = complaints.filter((c) => statusFilter === 'all' || c.status === statusFilter);

  return (
    <div className="space-y-8">
      <PageHeader
        title="My Complaints"
        subtitle="Track private complaints submitted to the TASKPAY Support Team, review responses, and upload additional evidence."
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className={`${primaryBtnClass} inline-flex items-center gap-2`}
          >
            <Plus className="w-4 h-4" />
            Submit a Complaint
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {['all', 'new', 'under_review', 'awaiting_client_response', 'escalated', 'resolved', 'closed'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              statusFilter === s
                ? 'bg-[#00D98B] text-[#050A12]'
                : 'bg-[#0D1726] border border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {s === 'all' ? 'All Complaints' : formatStatusLabel(s)}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[#94A3B8]">Loading your complaints...</p>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No complaints found"
          description="You have not submitted any private complaints matching this filter. If you experience a concern with a payment, task, or account, submit a complaint anytime."
          action={
            <button type="button" onClick={() => setCreateOpen(true)} className={primaryBtnClass}>
              Submit a Complaint
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Complaint list */}
          <div className="lg:col-span-5 space-y-3">
            {filtered.map((c) => {
              const active = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelect(c)}
                  className={`w-full text-left rounded-2xl p-5 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0D1726] border-[#00D98B]/50'
                      : 'bg-[#0D1726]/80 border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="font-mono text-xs text-[#38BDF8] font-semibold">{c.reference}</span>
                    <StatusBadge label={formatStatusLabel(c.status)} className={getStatusColorClass(c.status)} />
                  </div>
                  <p className="text-sm font-semibold text-[#F8FAFC] line-clamp-1">{c.subject}</p>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    {c.category} · Updated {formatDateTime(c.updatedAt || c.createdAt)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Complaint detail thread */}
          <div className="lg:col-span-7">
            {!selected ? (
              <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-10 text-center text-sm text-[#94A3B8]">
                <MessageSquare className="w-8 h-8 text-[#64748B] mx-auto mb-3" />
                Select a complaint to view status updates, replies, and resolution details.
              </div>
            ) : (
              <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col">
                <div className="p-6 border-b border-white/[0.08] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#38BDF8] font-semibold">{selected.reference}</span>
                    <StatusBadge
                      label={formatStatusLabel(selected.status)}
                      className={getStatusColorClass(selected.status)}
                    />
                  </div>
                  <h2 className="text-lg font-bold text-[#F8FAFC]">{selected.subject}</h2>
                  <p className="text-xs text-[#94A3B8]">
                    Category: <span className="text-[#E2E8F0]">{selected.category}</span>
                    {selected.relatedReference && (
                      <>
                        {' · '}Related Ref: <span className="font-mono text-[#E2E8F0]">{selected.relatedReference}</span>
                      </>
                    )}
                    {' · '}Submitted {formatDateTime(selected.createdAt)}
                  </p>
                  {selected.attachmentUrl && (
                    <a
                      href={selected.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-[#00D98B] hover:underline pt-1"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      {selected.attachmentName || 'View attached file'}
                    </a>
                  )}
                </div>

                {selected.resolutionSummary && (
                  <div className="mx-6 mt-5 rounded-xl bg-[#00D98B]/10 border border-[#00D98B]/25 p-4 text-xs text-[#E2E8F0]">
                    <p className="font-semibold text-[#00D98B] mb-1">Resolution Summary</p>
                    <p className="leading-relaxed">{selected.resolutionSummary}</p>
                    {selected.resolvedAt && (
                      <p className="text-[#94A3B8] mt-1.5">Resolved {formatDateTime(selected.resolvedAt)}</p>
                    )}
                  </div>
                )}

                <div className="p-6 space-y-4 max-h-[420px] overflow-y-auto">
                  {messages.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">{selected.details}</p>
                  ) : (
                    messages.map((m) => {
                      const isClient = m.senderId === firebaseUser?.uid;
                      return (
                        <div
                          key={m.id}
                          className={`rounded-xl p-4 text-sm border ${
                            isClient
                              ? 'bg-[#070E1A] border-white/[0.08] ml-6'
                              : 'bg-[#38BDF8]/10 border-[#38BDF8]/25 mr-6'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8] mb-1.5">
                            <span className="font-semibold text-[#F8FAFC]">
                              {isClient ? 'You' : `${m.senderName} (Support Team)`}
                            </span>
                            <span>{formatDateTime(m.createdAt)}</span>
                          </div>
                          <p className="text-[#CBD5E1] whitespace-pre-wrap leading-relaxed">{m.body}</p>
                          {m.attachmentUrl && (
                            <a
                              href={m.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs text-[#38BDF8] hover:underline mt-2"
                            >
                              <FileUp className="w-3.5 h-3.5" />
                              {m.attachmentName || 'View attachment'}
                            </a>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {selected.status !== 'closed' ? (
                  <form onSubmit={handleReply} className="p-5 border-t border-white/[0.08] space-y-3 bg-[#080F1B]">
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      rows={3}
                      placeholder="Write a reply or provide requested details..."
                      className={inputClass}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer">
                        <FileUp className="w-4 h-4 text-[#38BDF8]" />
                        <span>{replyFile ? replyFile.name : 'Attach additional evidence (max 10 MB)'}</span>
                        <input
                          type="file"
                          className="hidden"
                          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.txt"
                          onChange={(e) => setReplyFile(e.target.files?.[0] || null)}
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={sendingReply}
                        className={`${primaryBtnClass} inline-flex items-center gap-2`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        {sendingReply ? 'Sending...' : 'Send Reply'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="p-4 border-t border-white/[0.08] text-xs text-[#94A3B8] bg-[#080F1B]">
                    This complaint is closed. Submit a new complaint if you need further assistance.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Complaint Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-[#0D1726] border border-white/[0.1] rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#00D98B]" />
                <h2 className="text-base font-bold text-[#F8FAFC]">Submit a Private Complaint</h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Related transaction / task ref (optional)</label>
                  <input
                    value={relatedReference}
                    onChange={(e) => setRelatedReference(e.target.value)}
                    placeholder="e.g. TP-PAY-... or task ID"
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>Subject</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your concern"
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Details</label>
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  rows={4}
                  placeholder="Describe what happened, dates, amounts, or any error message you encountered..."
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Attachment / Evidence (optional, max 10 MB)</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.txt"
                  onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                  className={inputClass}
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCreateOpen(false)} className={secondaryBtnClass}>
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className={primaryBtnClass}>
                  {submitting ? 'Submitting...' : 'Submit Complaint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
