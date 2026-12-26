import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { DEFAULT_EMAIL_TEMPLATES, formatDateTime } from '../../lib/constants';
import { AppNotification, UserRecord } from '../../lib/types';
import { createNotification, logAuditEvent } from '../../lib/firestoreService';
import { EmptyState, LoadingRows, PageHeader, inputClass, labelClass, primaryBtnClass } from '../../components/UIPrimitives';

type AudienceMode = 'all' | 'active_students' | 'pending_approval' | 'specific_student';

export function AdminNotifications() {
  const { effectiveRole } = useAuth();
  const { legal, pushToast } = usePlatform();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [students, setStudents] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [audienceMode, setAudienceMode] = useState<AudienceMode>('all');
  const [specificStudentId, setSpecificStudentId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('announcement');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [notifRes, studentRes] = await Promise.allSettled([
        getDocs(query(collection(db, 'notifications'), limit(100))),
        getDocs(query(collection(db, 'users'), where('role', '==', 'student'), limit(300))),
      ]);
      if (notifRes.status === 'fulfilled') {
        setItems(
          notifRes.value.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      }
      if (studentRes.status === 'fulfilled') {
        const list = studentRes.value.docs
          .map((d) => ({ uid: d.id, ...(d.data() as Omit<UserRecord, 'uid'>) }))
          .sort((a, b) => (a.fullName || a.email || '').localeCompare(b.fullName || b.email || ''));
        setStudents(list);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const activeStudents = students.filter((s) => s.accountStatus === 'active');
  const pendingStudents = students.filter((s) => s.accountStatus === 'pending_approval');

  const resolveStudentLabel = (uid: string) => {
    if (uid === 'all') return 'All Students';
    const match = students.find((s) => s.uid === uid);
    return match ? `${match.fullName || 'Student'} (${match.email})` : uid;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    if (!cleanTitle || !cleanMessage) return;

    setBusy(true);
    try {
      if (audienceMode === 'all') {
        await createNotification({
          userId: 'all',
          title: cleanTitle,
          message: cleanMessage,
          category,
        });
        await logAuditEvent({
          action: 'notification_broadcast',
          targetType: 'notifications',
          targetId: 'all',
          details: cleanTitle,
          actorRole: effectiveRole,
        });
        pushToast('Broadcast notification sent to all students.', 'success');
      } else if (audienceMode === 'specific_student') {
        if (!specificStudentId) {
          pushToast('Please select a student recipient.', 'error');
          setBusy(false);
          return;
        }
        await createNotification({
          userId: specificStudentId,
          title: cleanTitle,
          message: cleanMessage,
          category,
        });
        await logAuditEvent({
          action: 'notification_sent',
          targetType: 'notifications',
          targetId: specificStudentId,
          details: cleanTitle,
          actorRole: effectiveRole,
        });
        pushToast('Notification sent to selected student.', 'success');
      } else {
        const recipients = audienceMode === 'active_students' ? activeStudents : pendingStudents;
        if (recipients.length === 0) {
          pushToast('No students currently match that audience group.', 'info');
          setBusy(false);
          return;
        }
        const results = await Promise.allSettled(
          recipients.map((student) =>
            createNotification({
              userId: student.uid,
              title: cleanTitle,
              message: cleanMessage,
              category,
            })
          )
        );
        const sentCount = results.filter((r) => r.status === 'fulfilled').length;
        await logAuditEvent({
          action: 'notification_group_sent',
          targetType: 'notifications',
          targetId: audienceMode,
          details: `${cleanTitle} (${sentCount}/${recipients.length} delivered)`,
          actorRole: effectiveRole,
        });
        pushToast(`Notification sent to ${sentCount} of ${recipients.length} students.`, 'success');
      }

      setTitle('');
      setMessage('');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to send notification.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const templates = legal.emailTemplates || DEFAULT_EMAIL_TEMPLATES;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Notifications Management"
        subtitle="Send platform announcements to all students, specific account groups, or individual learners, and review email templates."
      />

      <form onSubmit={handleSend} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#F8FAFC]">Send Announcement</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Audience</label>
            <select
              value={audienceMode}
              onChange={(e) => setAudienceMode(e.target.value as AudienceMode)}
              className={inputClass}
            >
              <option value="all">All Students (Broadcast)</option>
              <option value="active_students">Active Approved Students ({activeStudents.length})</option>
              <option value="pending_approval">Pending Approval Students ({pendingStudents.length})</option>
              <option value="specific_student">Specific Student</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
              <option value="announcement">Announcement</option>
              <option value="assignment">Assignment</option>
              <option value="video">Video Campaign</option>
              <option value="wallet">Wallet</option>
              <option value="withdrawal">Withdrawal</option>
              <option value="account">Account</option>
            </select>
          </div>
        </div>

        {audienceMode === 'specific_student' && (
          <div>
            <label className={labelClass}>Select Student</label>
            <select
              value={specificStudentId}
              onChange={(e) => setSpecificStudentId(e.target.value)}
              className={inputClass}
              required
            >
              <option value="">Choose a student...</option>
              {students.map((s) => (
                <option key={s.uid} value={s.uid}>
                  {s.fullName || 'Student'} — {s.email} ({s.accountStatus.replace('_', ' ')})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className={labelClass}>Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} placeholder="e.g. New assignments published" required />
        </div>
        <div>
          <label className={labelClass}>Message</label>
          <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={inputClass} placeholder="Write a clear, concise update for recipients..." required />
        </div>
        <button type="submit" disabled={busy} className={primaryBtnClass}>
          {busy ? 'Sending...' : 'Send Notification'}
        </button>
      </form>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08]">
          <h2 className="text-base font-bold text-[#F8FAFC]">Recent Sent Notifications</h2>
        </div>
        {loading ? (
          <div className="p-6"><LoadingRows rows={3} /></div>
        ) : items.length === 0 ? (
          <div className="p-6"><EmptyState title="No notifications sent" description="Broadcasts and system notices appear here." /></div>
        ) : (
          <div className="divide-y divide-white/[0.06] text-xs">
            {items.slice(0, 30).map((n) => (
              <div key={n.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#F8FAFC]">{n.title}</p>
                  <p className="text-[#94A3B8] mt-0.5">{n.message}</p>
                </div>
                <div className="text-[#64748B] tabular-nums whitespace-nowrap">
                  {resolveStudentLabel(n.userId)} · {formatDateTime(n.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#F8FAFC]">Branded Automated Email Templates</h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            Automated outbound delivery requires connecting a transactional email provider (such as Resend or SendGrid) in your backend functions environment. Editable templates live in Configuration → Legal & Templates.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {Object.entries(templates).map(([key, tpl]) => (
            <div key={key} className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-4">
              <p className="font-mono text-[#00D98B] mb-1">{key.replace(/_/g, ' ')}</p>
              <p className="font-semibold text-[#F8FAFC]">{tpl.subject}</p>
              <p className="text-[#94A3B8] mt-1 whitespace-pre-wrap line-clamp-3">{tpl.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
