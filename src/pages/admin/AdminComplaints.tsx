import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Lock,
  Plus,
  Search,
  Send,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { createNotification, logAuditEvent } from '../../lib/firestoreService';
import { logComplaintActivity } from '../../lib/communityService';
import {
  ClientComplaint,
  ComplaintActivity,
  ComplaintMessage,
  ComplaintPlatformSettings,
  ComplaintStatus,
  DEFAULT_COMPLAINT_CATEGORIES,
} from '../../lib/communityTypes';
import { StaffProfile } from '../../lib/types';
import { formatDateTime, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import { makeId } from '../../lib/validators';
import {
  EmptyState,
  MetricBlock,
  PageHeader,
  StatusBadge,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function AdminComplaints() {
  const { firebaseUser, userRecord, effectiveRole, isAdmin } = useAuth();
  const { pushToast } = usePlatform();

  const [tab, setTab] = useState<'queue' | 'categories'>('queue');
  const [complaints, setComplaints] = useState<ClientComplaint[]>([]);
  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [categories, setCategories] = useState<string[]>([...DEFAULT_COMPLAINT_CATEGORIES]);
  const [newCategory, setNewCategory] = useState('');
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [selected, setSelected] = useState<ClientComplaint | null>(null);
  const [messages, setMessages] = useState<ComplaintMessage[]>([]);
  const [activities, setActivities] = useState<ComplaintActivity[]>([]);

  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [resolutionText, setResolutionText] = useState('');
  const [busy, setBusy] = useState(false);

  const actorName = userRecord?.fullName || firebaseUser?.displayName || 'Support Staff';

  const loadData = async () => {
    setLoading(true);
    try {
      const [cSnap, cfgSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'clientComplaints'), limit(150))),
        getDoc(doc(db, 'platformSettings', 'complaints')),
        getDocs(query(collection(db, 'staffProfiles'), limit(100))),
      ]);
      const rows = cSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ClientComplaint, 'id'>) }))
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
      setComplaints(rows);
      setStaffList(
        sSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffProfile, 'id'>) } as StaffProfile))
          .filter((s) => s.active)
      );
      if (cfgSnap.exists()) {
        const cfg = cfgSnap.data() as ComplaintPlatformSettings;
        if (Array.isArray(cfg.categories) && cfg.categories.length > 0) {
          setCategories(cfg.categories);
        }
      }
      if (selected) {
        const match = rows.find((r) => r.id === selected.id) || null;
        setSelected(match);
      }
    } catch {
      pushToast('Failed to load complaints queue.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadThread = async (complaint: ClientComplaint) => {
    try {
      const [mSnap, aSnap] = await Promise.all([
        getDocs(query(collection(db, 'complaintMessages'), where('complaintId', '==', complaint.id), limit(150))),
        getDocs(query(collection(db, 'complaintActivity'), where('complaintId', '==', complaint.id), limit(150))),
      ]);
      setMessages(
        mSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ComplaintMessage, 'id'>) }))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      );
      setActivities(
        aSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ComplaintActivity, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch {
      setMessages([]);
      setActivities([]);
    }
  };

  const handleSelect = (complaint: ClientComplaint) => {
    setSelected(complaint);
    setResolutionText(complaint.resolutionSummary || '');
    setReplyText('');
    setIsInternalNote(false);
    void loadThread(complaint);
  };

  const handleAssign = async (staffUid: string) => {
    if (!selected) return;
    const member = staffList.find((s) => s.uid === staffUid);
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'clientComplaints', selected.id), {
        assignedToId: staffUid || '',
        assignedToName: member?.fullName || '',
        status: selected.status === 'new' && staffUid ? 'under_review' : selected.status,
        updatedAt: now,
      });
      await logComplaintActivity({
        complaintId: selected.id,
        clientId: selected.clientId,
        actorName,
        actorRole: effectiveRole,
        action: 'assigned',
        details: member ? `Assigned complaint to ${member.fullName}.` : 'Unassigned complaint.',
      });
      await logAuditEvent({
        action: 'complaint_assigned',
        targetType: 'clientComplaints',
        targetId: selected.id,
        details: member ? `${selected.reference} assigned to ${member.fullName}` : `${selected.reference} unassigned`,
        actorRole: effectiveRole,
      });
      await loadData();
      await loadThread(selected);
      pushToast(member ? `Assigned to ${member.fullName}.` : 'Assignment cleared.', 'success');
    } catch {
      pushToast('Failed to update assignment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusUpdate = async (status: ComplaintStatus, extra?: { resolutionSummary?: string }) => {
    if (!selected || !firebaseUser) return;
    if (status === 'resolved' && !(extra?.resolutionSummary || resolutionText).trim()) {
      pushToast('Provide a resolution summary before resolving this complaint.', 'error');
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const patch: Record<string, unknown> = { status, updatedAt: now };
      if (status === 'escalated') {
        patch.escalatedBy = firebaseUser.uid;
        patch.escalatedAt = now;
      }
      if (status === 'resolved') {
        patch.resolutionSummary = (extra?.resolutionSummary || resolutionText).trim().slice(0, 2000);
        patch.resolvedBy = firebaseUser.uid;
        patch.resolvedAt = now;
      }
      if (status === 'closed') {
        patch.closedAt = now;
      }

      await updateDoc(doc(db, 'clientComplaints', selected.id), patch);

      await logComplaintActivity({
        complaintId: selected.id,
        clientId: selected.clientId,
        actorName,
        actorRole: effectiveRole,
        action: `status_${status}`,
        details:
          status === 'resolved'
            ? `Resolved: ${(extra?.resolutionSummary || resolutionText).trim().slice(0, 300)}`
            : `Changed status to ${formatStatusLabel(status)}.`,
      });

      await createNotification({
        userId: selected.clientId,
        title: `Complaint ${selected.reference}: ${formatStatusLabel(status)}`,
        message:
          status === 'awaiting_client_response'
            ? 'Support requested additional information on your complaint. Open My Complaints to reply.'
            : status === 'resolved'
            ? `Your complaint has been resolved. Summary: ${(extra?.resolutionSummary || resolutionText).trim().slice(0, 200)}`
            : `Your complaint status has been updated to ${formatStatusLabel(status)}.`,
        category: 'support',
      });

      await logAuditEvent({
        action: `complaint_${status}`,
        targetType: 'clientComplaints',
        targetId: selected.id,
        details: `${selected.reference} moved to ${status}`,
        actorRole: effectiveRole,
      });

      await loadData();
      await loadThread(selected);
      pushToast(`Complaint marked ${formatStatusLabel(status)}.`, 'success');
    } catch {
      pushToast('Could not update complaint status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !firebaseUser || !replyText.trim()) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'complaintMessages', makeId('cmsg')), {
        complaintId: selected.id,
        clientId: selected.clientId,
        senderId: firebaseUser.uid,
        senderName: actorName.slice(0, 120),
        senderRole: effectiveRole,
        body: replyText.trim().slice(0, 3000),
        isInternal: isInternalNote,
        createdAt: now,
      });

      await updateDoc(doc(db, 'clientComplaints', selected.id), {
        updatedAt: now,
        ...(isInternalNote ? {} : selected.status === 'new' ? { status: 'under_review' } : {}),
      });

      await logComplaintActivity({
        complaintId: selected.id,
        clientId: selected.clientId,
        actorName,
        actorRole: effectiveRole,
        action: isInternalNote ? 'internal_note_added' : 'staff_replied',
        details: isInternalNote ? 'Added internal staff-only note.' : 'Sent response to client.',
      });

      if (!isInternalNote) {
        await createNotification({
          userId: selected.clientId,
          title: `New reply on complaint ${selected.reference}`,
          message: 'The TASKPAY Support Team responded to your complaint. View it under My Complaints.',
          category: 'support',
        });
      }

      setReplyText('');
      await loadThread(selected);
      await loadData();
      pushToast(isInternalNote ? 'Internal note saved (hidden from client).' : 'Reply sent to client.', 'success');
    } catch {
      pushToast('Failed to send message.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveCategories = async (next: string[]) => {
    if (!isAdmin) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'platformSettings', 'complaints'), {
        categories: next,
        updatedAt: new Date().toISOString(),
        updatedBy: firebaseUser?.uid || '',
      });
      setCategories(next);
      await logAuditEvent({
        action: 'complaint_categories_updated',
        targetType: 'platformSettings',
        targetId: 'complaints',
        details: `Updated complaint categories (${next.length} items)`,
        actorRole: effectiveRole,
      });
      pushToast('Complaint categories saved.', 'success');
    } catch {
      pushToast('Could not update categories.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filtered = complaints.filter((c) => {
    const matchStatus = statusFilter === 'all' || c.status === statusFilter;
    const matchCat = categoryFilter === 'all' || c.category === categoryFilter;
    const term = search.trim().toLowerCase();
    const matchTerm =
      !term ||
      c.reference.toLowerCase().includes(term) ||
      c.subject.toLowerCase().includes(term) ||
      c.clientName.toLowerCase().includes(term) ||
      c.clientEmail.toLowerCase().includes(term);
    return matchStatus && matchCat && matchTerm;
  });

  const openCount = complaints.filter((c) => !['resolved', 'closed'].includes(c.status)).length;
  const escalatedCount = complaints.filter((c) => c.status === 'escalated').length;
  const awaitingCount = complaints.filter((c) => c.status === 'awaiting_client_response').length;
  const resolvedCount = complaints.filter((c) => c.status === 'resolved' || c.status === 'closed').length;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Complaints & Support Management"
        subtitle="Manage private client complaints, assign staff, keep internal-only notes, escalate to administrators, and record resolutions."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Open Complaints" value={openCount} hint="Needs action" accent="blue" />
        <MetricBlock label="Escalated" value={escalatedCount} hint="Admin attention" accent="purple" />
        <MetricBlock label="Awaiting Client" value={awaitingCount} hint="Info requested" />
        <MetricBlock label="Resolved / Closed" value={resolvedCount} hint="Completed cases" accent="emerald" />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.08] pb-3">
        <button
          type="button"
          onClick={() => setTab('queue')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
            tab === 'queue' ? 'bg-[#00D98B] text-[#050A12]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          Complaints Queue ({complaints.length})
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === 'categories' ? 'bg-[#00D98B] text-[#050A12]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Categories & Settings
          </button>
        )}
      </div>

      {tab === 'categories' && isAdmin ? (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 max-w-2xl space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#F8FAFC]">Configurable Complaint Categories</h2>
            <p className="text-xs text-[#94A3B8] mt-1">
              Changes appear immediately on the homepage complaint form and client dashboard.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Add new category..."
              className={inputClass}
            />
            <button
              type="button"
              disabled={busy || !newCategory.trim()}
              onClick={() => {
                const trimmed = newCategory.trim();
                if (!trimmed || categories.includes(trimmed)) return;
                void saveCategories([...categories, trimmed]);
                setNewCategory('');
              }}
              className={`${primaryBtnClass} inline-flex items-center gap-1.5 whitespace-nowrap`}
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </div>
          <div className="divide-y divide-white/[0.06] border border-white/[0.08] rounded-xl">
            {categories.map((cat) => (
              <div key={cat} className="px-4 py-3 flex items-center justify-between text-sm text-[#E2E8F0]">
                <span>{cat}</span>
                <button
                  type="button"
                  disabled={categories.length <= 1 || busy}
                  onClick={() => void saveCategories(categories.filter((c) => c !== cat))}
                  className="text-rose-400 hover:text-rose-300 disabled:opacity-30 cursor-pointer"
                  aria-label={`Remove ${cat}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search TP-CMP-..., subject, client..."
                className={`${inputClass} pl-10`}
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputClass}>
              <option value="all">All statuses</option>
              <option value="new">New</option>
              <option value="under_review">Under Review</option>
              <option value="awaiting_client_response">Awaiting Client Response</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={inputClass}>
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <p className="text-sm text-[#94A3B8]">Loading complaints...</p>
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No complaints match your filters"
              description="Submitted client complaints appear here automatically for authorized support staff and administrators."
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <div className="xl:col-span-5 space-y-3 max-h-[780px] overflow-y-auto pr-1">
                {filtered.map((c) => {
                  const active = selected?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelect(c)}
                      className={`w-full text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0D1726] border-[#00D98B]/50'
                          : 'bg-[#0D1726]/80 border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <span className="font-mono text-xs text-[#38BDF8] font-semibold">{c.reference}</span>
                        <StatusBadge
                          label={formatStatusLabel(c.status)}
                          className={getStatusColorClass(c.status)}
                        />
                      </div>
                      <p className="text-sm font-semibold text-[#F8FAFC] line-clamp-1">{c.subject}</p>
                      <p className="text-xs text-[#94A3B8] mt-1 truncate">
                        {c.clientName} ({c.clientEmail}) · {c.category}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        {c.assignedToName ? `Assigned: ${c.assignedToName}` : 'Unassigned'} ·{' '}
                        {formatDateTime(c.updatedAt || c.createdAt)}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="xl:col-span-7">
                {!selected ? (
                  <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-10 text-center text-sm text-[#94A3B8]">
                    Select a complaint to inspect details, assign staff, add internal notes, or resolve.
                  </div>
                ) : (
                  <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden space-y-5 p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[#38BDF8] font-semibold">{selected.reference}</span>
                          <StatusBadge
                            label={formatStatusLabel(selected.status)}
                            className={getStatusColorClass(selected.status)}
                          />
                        </div>
                        <h2 className="text-lg font-bold text-[#F8FAFC]">{selected.subject}</h2>
                        <p className="text-xs text-[#94A3B8]">
                          From <strong className="text-[#F8FAFC]">{selected.clientName}</strong> ({selected.clientEmail}) ·{' '}
                          {selected.category}
                          {selected.relatedReference ? ` · Ref: ${selected.relatedReference}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-[#94A3B8]" />
                        <select
                          value={selected.assignedToId || ''}
                          onChange={(e) => void handleAssign(e.target.value)}
                          disabled={busy}
                          className="rounded-xl bg-[#070E1A] border border-white/[0.1] px-3 py-1.5 text-xs text-[#F8FAFC]"
                        >
                          <option value="">Unassigned</option>
                          {staffList.map((s) => (
                            <option key={s.uid} value={s.uid}>
                              {s.fullName} ({s.role.replace(/_/g, ' ')})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#070E1A] border border-white/[0.07] p-4 text-sm text-[#CBD5E1] space-y-2">
                      <p className="text-[11px] font-semibold text-[#94A3B8] uppercase">Original Complaint Details</p>
                      <p className="whitespace-pre-wrap leading-relaxed">{selected.details}</p>
                      {selected.attachmentUrl && (
                        <a
                          href={selected.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[#00D98B] hover:underline"
                        >
                          <FileUp className="w-3.5 h-3.5" />
                          {selected.attachmentName || 'View attachment'}
                        </a>
                      )}
                    </div>

                    {/* Quick workflow buttons */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatusUpdate('under_review')}
                        className={secondaryBtnClass}
                      >
                        Mark Under Review
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatusUpdate('awaiting_client_response')}
                        className={secondaryBtnClass}
                      >
                        Request Info from Client
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStatusUpdate('escalated')}
                        className="px-4 py-2 rounded-xl text-xs font-semibold border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Escalate to Admin
                      </button>
                    </div>

                    {/* Resolution control */}
                    <div className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 space-y-3">
                      <label className={labelClass}>Resolution Summary</label>
                      <textarea
                        value={resolutionText}
                        onChange={(e) => setResolutionText(e.target.value)}
                        rows={2}
                        placeholder="Summarize how this complaint was investigated and resolved..."
                        className={inputClass}
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleStatusUpdate('resolved', { resolutionSummary: resolutionText })}
                          className={`${primaryBtnClass} inline-flex items-center gap-1.5`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Resolve Complaint
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleStatusUpdate('closed')}
                          className={secondaryBtnClass}
                        >
                          Close Case
                        </button>
                      </div>
                    </div>

                    {/* Conversation thread including internal-only notes */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Messages & Internal Notes
                      </h3>
                      <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                        {messages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-xl p-3.5 text-xs border ${
                              m.isInternal
                                ? 'bg-amber-500/10 border-amber-500/30'
                                : m.senderId === selected.clientId
                                ? 'bg-[#070E1A] border-white/[0.08]'
                                : 'bg-[#38BDF8]/10 border-[#38BDF8]/25'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                                {m.isInternal && <Lock className="w-3 h-3 text-amber-300" />}
                                {m.senderName} ({m.isInternal ? 'Internal Staff Note' : m.senderRole})
                              </span>
                              <span className="text-[#94A3B8]">{formatDateTime(m.createdAt)}</span>
                            </div>
                            <p className="text-[#CBD5E1] whitespace-pre-wrap leading-relaxed">{m.body}</p>
                            {m.attachmentUrl && (
                              <a
                                href={m.attachmentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-[#38BDF8] hover:underline mt-2"
                              >
                                <FileUp className="w-3.5 h-3.5" />
                                {m.attachmentName || 'View attachment'}
                              </a>
                            )}
                          </div>
                        ))}
                      </div>

                      <form onSubmit={handleSendMessage} className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                        <label className="inline-flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isInternalNote}
                            onChange={(e) => setIsInternalNote(e.target.checked)}
                            className="accent-amber-400"
                          />
                          <span>Internal staff-only note (strictly hidden from client)</span>
                        </label>
                        <textarea
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          rows={3}
                          placeholder={
                            isInternalNote
                              ? 'Write an internal note for support staff and admins...'
                              : 'Write a reply visible to the client...'
                          }
                          className={inputClass}
                        />
                        <button
                          type="submit"
                          disabled={busy || !replyText.trim()}
                          className={`${primaryBtnClass} inline-flex items-center gap-2`}
                        >
                          <Send className="w-3.5 h-3.5" />
                          {isInternalNote ? 'Save Internal Note' : 'Send Client Reply'}
                        </button>
                      </form>
                    </div>

                    {/* Immutable Activity Timeline */}
                    <div className="space-y-2 pt-3 border-t border-white/[0.08]">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Activity Timeline
                      </h3>
                      <div className="space-y-1.5 max-h-[180px] overflow-y-auto text-xs">
                        {activities.map((a) => (
                          <div key={a.id} className="flex items-start justify-between gap-3 py-1.5 border-b border-white/[0.04]">
                            <p className="text-[#CBD5E1]">
                              <span className="font-semibold text-[#F8FAFC]">{a.actorName}</span> · {a.details}
                            </p>
                            <span className="text-[#64748B] whitespace-nowrap">{formatDateTime(a.createdAt)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
