import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { Search, Send, Store } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatMoney } from '../../lib/constants';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusText,
  dangerBtnClass,
  inputClass,
  labelClass,
  primaryBtnClass,
} from '../../components/UIPrimitives';

export function ClientBrowseTasksPage() {
  const { firebaseUser, userRecord } = useAuth();
  const { pushToast: rawPushToast } = usePlatform();
  const pushToast = useCallback(
    (type: 'success' | 'error' | 'info', message: string) => rawPushToast(message, type),
    [rawPushToast]
  );
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<Array<Record<string, any>>>([]);
  const [myProposals, setMyProposals] = useState<Array<Record<string, any>>>([]);
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<Record<string, any> | null>(null);
  const [proposalAmount, setProposalAmount] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!firebaseUser?.uid) return;
    setLoading(true);
    try {
      const [taskSnap, propSnap] = await Promise.all([
        getDocs(query(collection(db, 'marketplaceTasks'), where('status', '==', 'open'), limit(80))).catch(() => null),
        getDocs(query(collection(db, 'taskProposals'), where('workerId', '==', firebaseUser.uid), limit(80))).catch(() => null),
      ]);
      setTasks(taskSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []);
      setMyProposals(
        (propSnap?.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) })) || []).sort(
          (a: Record<string, any>, b: Record<string, any>) =>
            String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        )
      );
    } finally {
      setLoading(false);
    }
  }, [firebaseUser?.uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (t.clientId === firebaseUser?.uid) return false;
      if (!q) return true;
      return `${t.title || ''} ${t.description || ''} ${t.category || ''}`.toLowerCase().includes(q);
    });
  }, [tasks, search, firebaseUser?.uid]);

  const proposedTaskIds = useMemo(() => new Set(myProposals.map((p) => String(p.taskId))), [myProposals]);

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedTask) return;
    const amount = Number(proposalAmount);
    if (Number.isNaN(amount) || amount < 0 || !coverLetter.trim()) {
      pushToast('error', 'Enter a valid proposed amount and short cover note.');
      return;
    }
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'taskProposals'), {
        taskId: selectedTask.id,
        taskTitle: selectedTask.title || 'Marketplace Task',
        clientId: selectedTask.clientId,
        workerId: firebaseUser.uid,
        workerName: userRecord?.fullName || firebaseUser.displayName || 'Client',
        proposedAmount: Number(amount.toFixed(2)),
        coverLetter: coverLetter.trim().slice(0, 2000),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      pushToast('success', 'Proposal submitted.');
      setSelectedTask(null);
      setProposalAmount('');
      setCoverLetter('');
      await loadData();
    } catch {
      pushToast('error', 'Could not submit proposal. Ensure you are not applying to your own task.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawProposal = async (proposalId: string) => {
    try {
      await updateDoc(doc(db, 'taskProposals', proposalId), {
        status: 'withdrawn',
        updatedAt: new Date().toISOString(),
      });
      pushToast('success', 'Proposal withdrawn.');
      await loadData();
    } catch {
      pushToast('error', 'Could not withdraw proposal.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Browse Available Tasks"
        subtitle="Explore open marketplace tasks posted by other clients, submit proposals, and track your active bids."
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
        <input
          className={`${inputClass} pl-10`}
          placeholder="Search tasks by title or category..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <LoadingRows rows={4} />
      ) : (
        <>
          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={<Store className="w-8 h-8" />}
              title="No open tasks available"
              description="Check back soon for new open marketplace tasks posted on TASKPAY.COM."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTasks.map((task) => {
                const alreadyApplied = proposedTaskIds.has(task.id);
                return (
                  <div
                    key={task.id}
                    className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-[#F8FAFC]">{task.title || 'Untitled Task'}</h3>
                        <span className="font-mono text-sm font-bold text-[#00D98B] shrink-0">
                          {formatMoney(Number(task.budget || 0), task.currency || 'USD')}
                        </span>
                      </div>
                      <p className="text-xs text-[#94A3B8]">{task.category || 'General'} · Posted {formatDateTime(task.createdAt)}</p>
                      <p className="text-sm text-[#CBD5E1] line-clamp-3">{task.description || 'No description provided.'}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                      <StatusText status={task.status} />
                      <button
                        type="button"
                        disabled={alreadyApplied}
                        onClick={() => {
                          setSelectedTask(task);
                          setProposalAmount(String(task.budget || ''));
                        }}
                        className={primaryBtnClass}
                      >
                        <Send className="w-3.5 h-3.5" /> {alreadyApplied ? 'Proposal Sent' : 'Submit Proposal'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {myProposals.length > 0 && (
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
              <h2 className="font-semibold text-[#F8FAFC]">My Submitted Proposals ({myProposals.length})</h2>
              <div className="space-y-2.5">
                {myProposals.map((p) => (
                  <div key={p.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#F8FAFC] text-sm">{p.taskTitle || p.taskId}</p>
                      <p className="text-[#94A3B8]">Bid: {formatMoney(Number(p.proposedAmount || 0), 'USD')} · {formatDateTime(p.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusText status={p.status} />
                      {p.status === 'pending' && (
                        <button type="button" onClick={() => void handleWithdrawProposal(p.id)} className={dangerBtnClass}>
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title="Submit Proposal"
        subtitle={selectedTask ? String(selectedTask.title || '') : ''}
      >
        <form onSubmit={handleSubmitProposal} className="space-y-4">
          <div>
            <label className={labelClass}>Proposed Amount (USD)</label>
            <input
              type="number"
              step="0.01"
              min={0}
              className={inputClass}
              value={proposalAmount}
              onChange={(e) => setProposalAmount(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Cover Note / Approach</label>
            <textarea
              rows={4}
              className={inputClass}
              placeholder="Outline how you will complete this task accurately and on schedule..."
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              required
            />
          </div>
          <button type="submit" disabled={submitting} className={primaryBtnClass}>
            Send Proposal
          </button>
        </form>
      </Modal>
    </div>
  );
}
