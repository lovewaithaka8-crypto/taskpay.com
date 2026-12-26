import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, Trash2, Edit3 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { ASSIGNMENT_CATEGORIES, formatDate, formatMoney } from '../../lib/constants';
import { Assignment, AssignmentStatus } from '../../lib/types';
import { makeId } from '../../lib/validators';
import { uploadValidatedDocument } from '../../lib/storageService';
import { logAuditEvent } from '../../lib/firestoreService';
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

export function AdminAssignments() {
  const { firebaseUser, effectiveRole } = useAuth();
  const { settings, pushToast } = usePlatform();

  const [items, setItems] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [category, setCategory] = useState(ASSIGNMENT_CATEGORIES[0]);
  const [rewardAmount, setRewardAmount] = useState('250');
  const [deadline, setDeadline] = useState('');
  const [maxSubmissions, setMaxSubmissions] = useState('25');
  const [status, setStatus] = useState<AssignmentStatus>('open');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const snap = await getDocs(collection(db, 'assignments'));
      setItems(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setRequirements('');
    setCategory(ASSIGNMENT_CATEGORIES[0]);
    setRewardAmount('250');
    setDeadline('');
    setMaxSubmissions('25');
    setStatus('open');
    setAttachmentFile(null);
    setModalOpen(true);
  };

  const openEdit = (a: Assignment) => {
    setEditing(a);
    setTitle(a.title);
    setDescription(a.description);
    setRequirements(a.requirements || '');
    setCategory(a.category);
    setRewardAmount(String(a.rewardAmount));
    setDeadline(a.deadline || '');
    setMaxSubmissions(String(a.maxSubmissions || 0));
    setStatus(a.status);
    setAttachmentFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setBusy(true);
    try {
      const id = editing?.id || makeId('asgn');
      let attachmentUrl = editing?.attachmentUrl || '';
      let attachmentName = editing?.attachmentName || '';
      if (attachmentFile) {
        const up = await uploadValidatedDocument(
          `assignments/${id}`,
          attachmentFile,
          settings.maxUploadSizeMb || 10
        );
        attachmentUrl = up.url;
        attachmentName = up.name;
      }

      const now = new Date().toISOString();
      const payload = {
        title: title.trim().slice(0, 160),
        description: description.trim().slice(0, 4000),
        requirements: requirements.trim().slice(0, 2000),
        category,
        rewardAmount: Math.max(0, Number(rewardAmount) || 0),
        currency: settings.currency,
        deadline: deadline || '',
        maxSubmissions: Math.max(0, Number(maxSubmissions) || 0),
        submissionCount: editing?.submissionCount || 0,
        attachmentUrl,
        attachmentName,
        status,
        createdBy: editing?.createdBy || firebaseUser.uid,
        createdAt: editing?.createdAt || now,
        updatedAt: now,
      };

      if (editing) {
        await updateDoc(doc(db, 'assignments', id), payload);
        await logAuditEvent({
          action: 'assignment_updated',
          targetType: 'assignments',
          targetId: id,
          details: `Updated "${payload.title}" (${payload.status})`,
          actorRole: effectiveRole,
        });
        pushToast('Assignment updated.', 'success');
      } else {
        await setDoc(doc(db, 'assignments', id), payload);
        await logAuditEvent({
          action: 'assignment_created',
          targetType: 'assignments',
          targetId: id,
          details: `Created "${payload.title}" (${payload.currency} ${payload.rewardAmount})`,
          actorRole: effectiveRole,
        });
        pushToast('Assignment published.', 'success');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save assignment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (a: Assignment) => {
    try {
      await deleteDoc(doc(db, 'assignments', a.id));
      await logAuditEvent({
        action: 'assignment_deleted',
        targetType: 'assignments',
        targetId: a.id,
        details: `Deleted "${a.title}"`,
        actorRole: effectiveRole,
      });
      pushToast('Assignment removed.', 'info');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Only admins can delete assignments.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Assignment Management"
        subtitle="Create, edit, publish, pause, or archive digital tasks and upload briefing attachments."
        action={
          <button type="button" onClick={openNew} className={primaryBtnClass}>
            <Plus className="w-4 h-4" />
            Create Assignment
          </button>
        }
      />

      {loading ? (
        <LoadingRows rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No assignments created yet"
          description="Publish your first assignment so registered students can reserve and submit work."
          action={
            <button type="button" onClick={openNew} className={primaryBtnClass}>
              Create First Assignment
            </button>
          }
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Title / Category</th>
                  <th className="px-5 py-3.5 font-medium">Deadline</th>
                  <th className="px-5 py-3.5 font-medium">Submissions</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Reward</th>
                  <th className="px-5 py-3.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {items.map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#F8FAFC]">{a.title}</p>
                      <p className="text-xs text-[#94A3B8]">{a.category}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">{formatDate(a.deadline)}</td>
                    <td className="px-5 py-3.5 text-xs text-[#CBD5E1] tabular-nums">
                      {a.submissionCount || 0}{a.maxSubmissions ? ` / ${a.maxSubmissions}` : ''}
                    </td>
                    <td className="px-5 py-3.5"><StatusText status={a.status} /></td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#00D98B] tabular-nums whitespace-nowrap">
                      {formatMoney(a.rewardAmount, a.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(a)}
                        className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                        aria-label="Edit assignment"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(a)}
                        className="p-1.5 text-[#94A3B8] hover:text-rose-400 cursor-pointer ml-1"
                        aria-label="Delete assignment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Assignment' : 'Create Assignment'} maxWidth="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Assignment Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                {ASSIGNMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as AssignmentStatus)} className={inputClass}>
                <option value="draft">Draft</option>
                <option value="open">Open</option>
                <option value="paused">Paused</option>
                <option value="closed">Closed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Reward ({settings.currency})</label>
              <input type="number" min="0" step="0.01" value={rewardAmount} onChange={(e) => setRewardAmount(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Deadline</label>
              <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Max Submissions (0 = unlimited)</label>
              <input type="number" min="0" value={maxSubmissions} onChange={(e) => setMaxSubmissions(e.target.value)} className={inputClass} />
            </div>
          </div>
          <div>
            <label className={labelClass}>Description</label>
            <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} required />
          </div>
          <div>
            <label className={labelClass}>Requirements & Grading Notes</label>
            <textarea rows={3} value={requirements} onChange={(e) => setRequirements(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Briefing Attachment (PDF/DOC/DOCX/JPG/PNG, optional)</label>
            <input type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} className="text-xs text-[#94A3B8]" />
          </div>
          <button type="submit" disabled={busy} className={primaryBtnClass}>
            {busy ? 'Saving...' : editing ? 'Save Changes' : 'Publish Assignment'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
