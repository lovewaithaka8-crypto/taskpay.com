import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import {
  CheckCircle2,
  ExternalLink,
  History,
  Lock,
  Mail,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { DEFAULT_EMAIL_TEMPLATES, formatDateTime } from '../lib/constants';
import { AuditLog } from '../lib/types';
import {
  GMAIL_MODIFY_SCOPES,
  GMAIL_SCOPES,
  GmailProfile,
  GmailScopeMode,
} from '../lib/gmailService';
import { logAuditEvent } from '../lib/firestoreService';
import {
  EmptyState,
  LoadingRows,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from './UIPrimitives';

const TEMPLATE_LABELS: Record<string, string> = {
  welcome: 'Welcome Email',
  email_verification: 'Email Verification',
  password_reset: 'Password Reset',
  account_approved: 'Account Approved',
  account_suspended: 'Account Suspended',
  assignment_submitted: 'Assignment Submitted',
  assignment_approved: 'Assignment Approved',
  assignment_rejected: 'Assignment Update',
  video_reward: 'Video Reward Credited',
  withdrawal_requested: 'Withdrawal Requested',
  withdrawal_paid: 'Withdrawal Paid',
  staff_invitation: 'Staff Invitation',
};

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? `{{${key}}}`);
}

export function GmailTemplatesPanel({
  canEditTemplates,
  canSendEmail,
  mailboxConnected,
  effectiveRole,
  onUseTemplate,
  onNotify,
}: {
  canEditTemplates: boolean;
  canSendEmail: boolean;
  mailboxConnected: boolean;
  effectiveRole: string;
  onUseTemplate: (payload: { to: string; subject: string; body: string }) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [templates, setTemplates] = useState<Record<string, { subject: string; body: string }>>(
    DEFAULT_EMAIL_TEMPLATES
  );
  const [selectedKey, setSelectedKey] = useState<string>('welcome');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');

  // Quick dispatch variables for real preview / send
  const [recipientEmail, setRecipientEmail] = useState('');
  const [vars, setVars] = useState<Record<string, string>>({
    name: '',
    title: '',
    amount: '',
    reference: '',
    role: '',
    method: '',
    feedback: '',
  });

  useEffect(() => {
    const loadTemplates = async () => {
      try {
        const snap = await getDoc(doc(db, 'platformSettings', 'legal'));
        if (snap.exists()) {
          const data = snap.data() as {
            emailTemplates?: Record<string, { subject: string; body: string }>;
          };
          if (data.emailTemplates && typeof data.emailTemplates === 'object') {
            setTemplates({ ...DEFAULT_EMAIL_TEMPLATES, ...data.emailTemplates });
          }
        }
      } catch {
        // Fallback to built-in default templates
      } finally {
        setLoading(false);
      }
    };
    void loadTemplates();
  }, []);

  useEffect(() => {
    const tpl = templates[selectedKey] || DEFAULT_EMAIL_TEMPLATES[selectedKey];
    if (tpl) {
      setEditSubject(tpl.subject);
      setEditBody(tpl.body);
    }
  }, [selectedKey, templates]);

  const detectedVars = useMemo(() => {
    const matches = new Set<string>();
    const combined = `${editSubject}\n${editBody}`;
    let m: RegExpExecArray | null;
    const re = /\{\{(\w+)\}\}/g;
    while ((m = re.exec(combined)) !== null) {
      matches.add(m[1]);
    }
    return Array.from(matches);
  }, [editSubject, editBody]);

  const previewSubject = renderTemplate(editSubject, vars);
  const previewBody = renderTemplate(editBody, vars);

  const handleSaveTemplate = async () => {
    if (!canEditTemplates) return;
    setSaving(true);
    try {
      const updated = {
        ...templates,
        [selectedKey]: {
          subject: editSubject.trim() || DEFAULT_EMAIL_TEMPLATES[selectedKey]?.subject || '',
          body: editBody,
        },
      };
      await setDoc(
        doc(db, 'platformSettings', 'legal'),
        { emailTemplates: updated, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      setTemplates(updated);
      await logAuditEvent({
        action: 'gmail_template_updated',
        targetType: 'gmail',
        targetId: selectedKey,
        details: `Updated automated email template: ${TEMPLATE_LABELS[selectedKey] || selectedKey}`,
        actorRole: effectiveRole,
      });
      onNotify(`Saved template "${TEMPLATE_LABELS[selectedKey] || selectedKey}".`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to save template. Verify permissions.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <aside className="lg:col-span-4 xl:col-span-3 bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-3 space-y-1">
        <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
          Operational Templates
        </p>
        {Object.keys(DEFAULT_EMAIL_TEMPLATES).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSelectedKey(key)}
            className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
              selectedKey === key
                ? 'bg-[#00D98B]/15 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {TEMPLATE_LABELS[key] || key}
          </button>
        ))}
      </aside>

      <div className="lg:col-span-8 xl:col-span-9 space-y-5">
        <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="tp-card-title text-[#F8FAFC]">
                {TEMPLATE_LABELS[selectedKey] || selectedKey}
              </h2>
              <p className="text-[13px] text-[#94A3B8] mt-0.5">
                Use placeholders such as <code className="text-[#38BDF8]">{'{{name}}'}</code> to
                personalize automated messages before dispatching via your connected Gmail account.
              </p>
            </div>
            {canEditTemplates && (
              <button
                type="button"
                onClick={() => void handleSaveTemplate()}
                disabled={saving}
                className={secondaryBtnClass}
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Template'}
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label className={labelClass}>Subject</label>
              <input
                type="text"
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                readOnly={!canEditTemplates}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Plain-Text Body</label>
              <textarea
                rows={6}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                readOnly={!canEditTemplates}
                className={inputClass}
              />
            </div>
          </div>
        </div>

        <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[16px] font-bold text-[#F8FAFC]">Preview & Dispatch via Gmail</h3>
              <p className="text-[13px] text-[#94A3B8] mt-0.5">
                Populate recipient details to open this message in the Composer and confirm before
                sending.
              </p>
            </div>
            <button
              type="button"
              disabled={!mailboxConnected || !canSendEmail}
              onClick={() =>
                onUseTemplate({
                  to: recipientEmail.trim(),
                  subject: previewSubject,
                  body: previewBody,
                })
              }
              className={primaryBtnClass}
            >
              <Send className="w-4 h-4" />
              Use in Composer
            </button>
          </div>

          {!mailboxConnected && (
            <p className="text-[13px] text-amber-300">
              Connect your Gmail account in the Inbox or Setup tab before dispatching emails.
            </p>
          )}
          {mailboxConnected && !canSendEmail && (
            <p className="text-[13px] text-amber-300">
              Your role does not currently have the Send Gmail Messages permission.
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Recipient Email</label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="student@example.com"
                className={inputClass}
              />
            </div>
            {detectedVars.map((v) => (
              <div key={v}>
                <label className={labelClass}>Value for {`{{${v}}}`}</label>
                <input
                  type="text"
                  value={vars[v] || ''}
                  onChange={(e) => setVars((prev) => ({ ...prev, [v]: e.target.value }))}
                  placeholder={`Enter ${v}`}
                  className={inputClass}
                />
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-4 space-y-2">
            <p className="text-[12px] text-[#64748B]">
              Rendered subject: <span className="text-[#F8FAFC] font-medium">{previewSubject}</span>
            </p>
            <div className="text-[13px] text-[#CBD5E1] whitespace-pre-wrap leading-relaxed">
              {previewBody}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GmailActivityPanel({
  profile,
  connectedEmail,
  canViewAllLogs,
  userUid,
}: {
  profile: GmailProfile | null;
  connectedEmail: string;
  canViewAllLogs: boolean;
  userUid?: string;
}) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadLogs = async () => {
      if (!userUid) return;
      try {
        const q = canViewAllLogs
          ? query(collection(db, 'auditLogs'), where('targetType', '==', 'gmail'), limit(40))
          : query(
              collection(db, 'auditLogs'),
              where('actorId', '==', userUid),
              where('targetType', '==', 'gmail'),
              limit(25)
            );
        const snap = await getDocs(q);
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setLogs(items);
      } catch {
        setLogs([]);
      } finally {
        setLoading(false);
      }
    };
    void loadLogs();
  }, [canViewAllLogs, userUid]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-5">
          <p className="text-[13px] text-[#94A3B8]">Connected Mailbox</p>
          <p className="text-[16px] font-bold text-[#F8FAFC] mt-1 truncate">
            {connectedEmail || 'Not connected'}
          </p>
        </div>
        <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-5">
          <p className="text-[13px] text-[#94A3B8]">Total Messages</p>
          <p className="num-currency text-[24px] font-bold text-[#00D98B] mt-1">
            {profile ? profile.messagesTotal.toLocaleString() : '—'}
          </p>
        </div>
        <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-5">
          <p className="text-[13px] text-[#94A3B8]">Total Threads</p>
          <p className="num-currency text-[24px] font-bold text-[#38BDF8] mt-1">
            {profile ? profile.threadsTotal.toLocaleString() : '—'}
          </p>
        </div>
      </div>

      <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center gap-2">
          <History className="w-4 h-4 text-[#38BDF8]" />
          <h2 className="text-[15px] font-bold text-[#F8FAFC]">Gmail Operations Audit Trail</h2>
        </div>

        {loading ? (
          <div className="p-5">
            <LoadingRows rows={4} />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Mail className="w-8 h-8" />}
              title="No Gmail activity recorded yet"
              description="Sending, archiving, trashing, template updates, and connection actions are logged here as permanent metadata records."
            />
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {logs.map((entry) => (
              <div key={entry.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#F8FAFC]">
                    {entry.action.replace(/_/g, ' ')}
                  </p>
                  <p className="text-[12px] text-[#94A3B8] truncate mt-0.5">
                    {entry.actorEmail || entry.actorRole}
                    {entry.details ? ` · ${entry.details}` : ''}
                  </p>
                </div>
                <span className="text-[12px] text-[#64748B] whitespace-nowrap shrink-0">
                  {formatDateTime(entry.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const SETUP_STEPS = [
  'Create or select your Google Cloud project in Google Cloud Console.',
  'Enable the Gmail API for the project.',
  'Configure the OAuth consent screen and add authorized test or production users.',
  'Create OAuth 2.0 Web Application credentials and register authorized TASKPAY.COM URLs.',
  'Configure Google Cloud Pub/Sub only if you later enable real-time push notifications.',
  'Complete Google restricted-scope verification and security assessment before public launch if processing restricted mail content server-side.',
];

export function GmailSetupPanel({
  scopeMode,
  selectedScopeMode,
  onSelectScopeMode,
  mailboxConnected,
  canManageConnection,
  onOpenAutoReply,
}: {
  scopeMode: GmailScopeMode;
  selectedScopeMode: GmailScopeMode;
  onSelectScopeMode: (mode: GmailScopeMode) => void;
  mailboxConnected: boolean;
  canManageConnection: boolean;
  onOpenAutoReply: () => void;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
            <div>
              <h2 className="tp-card-title text-[#F8FAFC]">Permission Scope Posture</h2>
              <p className="text-[13px] text-[#94A3B8] mt-1 leading-relaxed">
                Start with <strong className="text-[#F8FAFC]">gmail.modify</strong> (read, send,
                archive, and move to Trash). Only enable full{' '}
                <strong className="text-[#F8FAFC]">mail.google.com</strong> access for permanent
                deletion if your project has completed Google&apos;s restricted-scope requirements.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <label
              className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                selectedScopeMode === 'modify'
                  ? 'bg-[#00D98B]/10 border-[#00D98B]/40'
                  : 'bg-[#080F1B] border-white/[0.08] hover:border-white/20'
              } ${!canManageConnection ? 'opacity-60 pointer-events-none' : ''}`}
            >
              <input
                type="radio"
                name="gmail-scope-mode"
                checked={selectedScopeMode === 'modify'}
                onChange={() => onSelectScopeMode('modify')}
                className="mt-1 accent-[#00D98B]"
              />
              <div>
                <p className="text-[14px] font-semibold text-[#F8FAFC]">
                  Standard Mode — gmail.modify (Recommended)
                </p>
                <p className="text-[12px] text-[#94A3B8] mt-0.5">
                  Grants {GMAIL_MODIFY_SCOPES.length} scopes for reading, composing, sending,
                  archiving, organizing labels, auto-replies, and moving messages to Trash. Permanent
                  deletion is disabled.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
                selectedScopeMode === 'full'
                  ? 'bg-amber-500/10 border-amber-500/40'
                  : 'bg-[#080F1B] border-white/[0.08] hover:border-white/20'
              } ${!canManageConnection ? 'opacity-60 pointer-events-none' : ''}`}
            >
              <input
                type="radio"
                name="gmail-scope-mode"
                checked={selectedScopeMode === 'full'}
                onChange={() => onSelectScopeMode('full')}
                className="mt-1 accent-amber-400"
              />
              <div>
                <p className="text-[14px] font-semibold text-[#F8FAFC]">
                  Full Restricted Mode — mail.google.com
                </p>
                <p className="text-[12px] text-[#94A3B8] mt-0.5">
                  Grants all {GMAIL_SCOPES.length} configured scopes including permanent message
                  deletion. Requires additional Google restricted-scope authorization and
                  verification for public launch.
                </p>
              </div>
            </label>
          </div>

          {mailboxConnected && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#080F1B] border border-white/[0.07] px-4 py-3 text-[13px]">
              <span className="text-[#CBD5E1]">
                Active session scope:{' '}
                <strong className={scopeMode === 'full' ? 'text-amber-300' : 'text-[#00D98B]'}>
                  {scopeMode === 'full' ? 'Full (mail.google.com)' : 'Standard (gmail.modify)'}
                </strong>
              </span>
              {canManageConnection && (
                <button type="button" onClick={onOpenAutoReply} className={secondaryBtnClass}>
                  Configure Auto-Reply
                </button>
              )}
            </div>
          )}
        </div>

        <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-6 space-y-3">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#38BDF8] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-[15px] font-bold text-[#F8FAFC]">Security Safeguards</h3>
              <ul className="mt-2 space-y-1.5 text-[13px] text-[#94A3B8] list-disc pl-5">
                <li>TASKPAY.COM never asks for or stores a Gmail password.</li>
                <li>OAuth 2.0 tokens remain strictly in browser memory for the active session.</li>
                <li>Every send, reply, archive, label, Trash, or delete action requires confirmation.</li>
                <li>Audit logs record action metadata only—never raw email bodies or credentials.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="tp-card-title text-[#F8FAFC]">Google Cloud Setup Checklist</h2>
            <p className="text-[13px] text-[#94A3B8] mt-1">
              Required steps for production verification in Google Cloud Console:
            </p>
          </div>
        </div>

        <ol className="space-y-2.5 text-[13px] text-[#CBD5E1]">
          {SETUP_STEPS.map((step, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#00D98B] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>

        <div className="pt-3 border-t border-white/[0.07] space-y-2 text-[12px]">
          <p className="font-semibold text-[#94A3B8]">Official Google Documentation</p>
          <a
            href="https://developers.google.com/workspace/gmail/api/auth/scopes"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[#38BDF8] hover:underline"
          >
            Gmail API OAuth Scopes <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://developers.google.com/workspace/guides/configure-oauth-consent"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[#38BDF8] hover:underline"
          >
            Configure OAuth Consent Screen <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-[#38BDF8] hover:underline"
          >
            Restricted Scope Verification <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
