import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  FileText,
  History,
  Inbox,
  LogOut,
  Mail,
  MailOpen,
  Paperclip,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  dangerBtnClass,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';
import {
  GmailActivityPanel,
  GmailSetupPanel,
  GmailTemplatesPanel,
} from '../../components/GmailControlPanels';
import {
  GMAIL_MODIFY_SCOPES,
  GMAIL_SCOPES,
  GmailAuthError,
  GmailLabel,
  GmailMessageSummary,
  GmailProfile,
  GmailScopeMode,
  GmailVacationSettings,
  archiveGmailMessage,
  clearCachedGmailToken,
  connectGmailAccount,
  createGmailDraft,
  createGmailLabel,
  deleteGmailMessage,
  getCachedGmailEmail,
  getCachedGmailScopeMode,
  getCachedGmailToken,
  getGmailProfile,
  getGmailVacationSettings,
  listGmailLabels,
  listGmailMessages,
  modifyGmailMessageLabels,
  sendGmailMessage,
  trashGmailMessage,
  unarchiveGmailMessage,
  updateGmailVacationSettings,
} from '../../lib/gmailService';
import { logAuditEvent } from '../../lib/firestoreService';

type CenterTab = 'inbox' | 'templates' | 'activity' | 'setup';

type PendingAction =
  | {
      kind: 'send';
      to: string;
      cc: string;
      subject: string;
      body: string;
      threadId?: string;
      inReplyTo?: string;
      references?: string;
    }
  | { kind: 'draft'; to: string; cc: string; subject: string; body: string; threadId?: string }
  | { kind: 'archive'; message: GmailMessageSummary }
  | { kind: 'unarchive'; message: GmailMessageSummary }
  | { kind: 'trash'; message: GmailMessageSummary }
  | { kind: 'delete'; message: GmailMessageSummary }
  | { kind: 'toggle_read'; message: GmailMessageSummary; markRead: boolean }
  | { kind: 'toggle_star'; message: GmailMessageSummary; star: boolean }
  | { kind: 'add_label'; message: GmailMessageSummary; label: GmailLabel }
  | { kind: 'create_label'; name: string }
  | { kind: 'vacation'; settings: GmailVacationSettings };

const SYSTEM_FOLDERS: { id: string; label: string; icon: React.ReactNode; queryOverride?: string }[] = [
  { id: 'INBOX', label: 'Inbox', icon: <Inbox className="w-4 h-4" /> },
  { id: 'STARRED', label: 'Starred', icon: <Star className="w-4 h-4" /> },
  { id: 'SENT', label: 'Sent', icon: <Send className="w-4 h-4" /> },
  { id: 'DRAFT', label: 'Drafts', icon: <MailOpen className="w-4 h-4" /> },
  { id: 'ARCHIVE', label: 'Archived', icon: <Archive className="w-4 h-4" />, queryOverride: '-in:inbox -in:trash -in:spam -in:drafts' },
  { id: 'TRASH', label: 'Trash', icon: <Trash2 className="w-4 h-4" /> },
];

function GoogleGlyph() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function AdminGmail() {
  const { effectiveRole, firebaseUser, isSuperAdmin, isAdmin, hasPermission } = useAuth();
  const { pushToast: showToast } = usePlatform();

  // Granular email permissions (preserve backward compatibility for legacy staff profiles with manage_support)
  const canViewInbox = isSuperAdmin || hasPermission('gmail_view_inbox') || hasPermission('manage_support');
  const canSendEmail = isSuperAdmin || hasPermission('gmail_send_email') || hasPermission('manage_support');
  const canManageLabels = isSuperAdmin || hasPermission('gmail_manage_labels') || hasPermission('manage_support');
  const canTrash = isSuperAdmin || hasPermission('gmail_trash_messages');
  const canEditTemplates = isSuperAdmin || hasPermission('gmail_manage_templates') || hasPermission('manage_settings');
  const canManageConnection = isSuperAdmin || hasPermission('gmail_manage_connection');
  const canViewAllLogs = isSuperAdmin || isAdmin || hasPermission('view_audit_logs');

  const [activeTab, setActiveTab] = useState<CenterTab>('inbox');

  const [accessToken, setAccessToken] = useState<string | null>(() => getCachedGmailToken());
  const [connectedEmail, setConnectedEmail] = useState<string>(() => getCachedGmailEmail() || '');
  const [activeScopeMode, setActiveScopeMode] = useState<GmailScopeMode>(() =>
    getCachedGmailScopeMode()
  );
  const [desiredScopeMode, setDesiredScopeMode] = useState<GmailScopeMode>('modify');
  const [profile, setProfile] = useState<GmailProfile | null>(null);
  const [connecting, setConnecting] = useState(false);

  const [labels, setLabels] = useState<GmailLabel[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string>('INBOX');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');

  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessageSummary | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Compose & reply state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeCc, setComposeCc] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [replyContext, setReplyContext] = useState<{
    threadId?: string;
    inReplyTo?: string;
    references?: string;
  }>({});

  // Label creation modal
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');

  // Vacation settings modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [vacationLoading, setVacationLoading] = useState(false);
  const [vacationForm, setVacationForm] = useState<GmailVacationSettings>({
    enableAutoReply: false,
    responseSubject: '',
    responseBodyPlainText: '',
    restrictToContacts: false,
    restrictToDomain: false,
  });

  // Mandatory confirmation modal for all mutating/destructive operations
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [executing, setExecuting] = useState(false);

  const userLabels = useMemo(
    () => labels.filter((l) => l.type === 'user').sort((a, b) => a.name.localeCompare(b.name)),
    [labels]
  );

  const handleAuthError = useCallback(
    (err: unknown) => {
      if (err instanceof GmailAuthError) {
        clearCachedGmailToken();
        setAccessToken(null);
        setConnectedEmail('');
        setActiveScopeMode('modify');
        setProfile(null);
        setMessages([]);
        setSelectedMessage(null);
        setErrorMsg(err.message);
        showToast('Gmail authorization expired. Please reconnect with Google.', 'error');
        return true;
      }
      return false;
    },
    [showToast]
  );

  const loadMailbox = useCallback(
    async (token: string, folder: string, query: string, pageToken?: string, append = false) => {
      if (!canViewInbox) return;
      setLoadingList(true);
      setErrorMsg('');
      try {
        const folderMeta = SYSTEM_FOLDERS.find((f) => f.id === folder);
        const effectiveQuery = query || folderMeta?.queryOverride || undefined;
        const labelIds = effectiveQuery ? undefined : [folder];

        const res = await listGmailMessages(token, {
          labelIds,
          q: effectiveQuery,
          maxResults: 20,
          pageToken,
        });
        setMessages((prev) => (append ? [...prev, ...res.messages] : res.messages));
        setNextPageToken(res.nextPageToken);
        if (!append && res.messages.length === 0) {
          setSelectedMessage(null);
        }
      } catch (err) {
        if (!handleAuthError(err)) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load Gmail messages.');
        }
      } finally {
        setLoadingList(false);
      }
    },
    [canViewInbox, handleAuthError]
  );

  const loadMeta = useCallback(
    async (token: string) => {
      try {
        const [prof, lbls] = await Promise.all([getGmailProfile(token), listGmailLabels(token)]);
        setProfile(prof);
        setConnectedEmail(prof.emailAddress);
        setLabels(lbls);
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError]
  );

  useEffect(() => {
    if (!accessToken) return;
    void loadMeta(accessToken);
  }, [accessToken, loadMeta]);

  useEffect(() => {
    if (!accessToken || !canViewInbox) return;
    void loadMailbox(accessToken, selectedFolder, activeQuery);
  }, [accessToken, selectedFolder, activeQuery, canViewInbox, loadMailbox]);

  const handleConnect = async () => {
    const modeToUse: GmailScopeMode = canManageConnection ? desiredScopeMode : 'modify';
    setConnecting(true);
    setErrorMsg('');
    try {
      const { accessToken: token, email, scopeMode } = await connectGmailAccount(modeToUse);
      setAccessToken(token);
      setConnectedEmail(email);
      setActiveScopeMode(scopeMode);
      showToast(`Connected Gmail account ${email || ''}`.trim(), 'success');
      await logAuditEvent({
        action: 'gmail_connected',
        targetType: 'gmail',
        details: `Connected (${scopeMode}) mailbox: ${email || firebaseUser?.email || 'authorized user'}`,
        actorRole: effectiveRole,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google authorization was cancelled.';
      setErrorMsg(message);
      showToast(message, 'error');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearCachedGmailToken();
    setAccessToken(null);
    setConnectedEmail('');
    setActiveScopeMode('modify');
    setProfile(null);
    setLabels([]);
    setMessages([]);
    setSelectedMessage(null);
    setNextPageToken(undefined);
    setActiveQuery('');
    setSearchInput('');
    showToast('Disconnected Gmail session from memory.', 'info');
  };

  const openComposeNew = () => {
    setComposeTo('');
    setComposeCc('');
    setComposeSubject('');
    setComposeBody('');
    setReplyContext({});
    setComposeOpen(true);
  };

  const openReply = (msg: GmailMessageSummary) => {
    const replySubject = /^re:/i.test(msg.subject) ? msg.subject : `Re: ${msg.subject}`;
    setComposeTo(msg.from);
    setComposeCc('');
    setComposeSubject(replySubject);
    setComposeBody('');
    setReplyContext({
      threadId: msg.threadId,
      inReplyTo: msg.messageIdHeader || undefined,
      references:
        [msg.referencesHeader, msg.messageIdHeader].filter(Boolean).join(' ').trim() || undefined,
    });
    setComposeOpen(true);
  };

  const openTemplateInComposer = (payload: { to: string; subject: string; body: string }) => {
    setComposeTo(payload.to);
    setComposeCc('');
    setComposeSubject(payload.subject);
    setComposeBody(payload.body);
    setReplyContext({});
    setComposeOpen(true);
  };

  const openSettingsModal = async () => {
    if (!accessToken || !canManageConnection) return;
    setSettingsOpen(true);
    setVacationLoading(true);
    try {
      const data = await getGmailVacationSettings(accessToken);
      setVacationForm({
        enableAutoReply: Boolean(data.enableAutoReply),
        responseSubject: data.responseSubject || '',
        responseBodyPlainText: data.responseBodyPlainText || '',
        restrictToContacts: Boolean(data.restrictToContacts),
        restrictToDomain: Boolean(data.restrictToDomain),
      });
    } catch (err) {
      if (!handleAuthError(err)) {
        showToast(err instanceof Error ? err.message : 'Unable to load Gmail settings.', 'error');
      }
      setSettingsOpen(false);
    } finally {
      setVacationLoading(false);
    }
  };

  const executePendingAction = async () => {
    if (!pendingAction || !accessToken) return;
    setExecuting(true);
    try {
      switch (pendingAction.kind) {
        case 'send': {
          const sent = await sendGmailMessage(accessToken, {
            to: pendingAction.to,
            cc: pendingAction.cc,
            subject: pendingAction.subject,
            body: pendingAction.body,
            threadId: pendingAction.threadId,
            inReplyTo: pendingAction.inReplyTo,
            references: pendingAction.references,
          });
          await logAuditEvent({
            action: pendingAction.threadId ? 'gmail_reply_sent' : 'gmail_message_sent',
            targetType: 'gmail',
            targetId: sent.id,
            details: `To: ${pendingAction.to.slice(0, 120)} | Subject: ${pendingAction.subject.slice(0, 120)}`,
            actorRole: effectiveRole,
          });
          showToast('Email sent via Gmail.', 'success');
          setComposeOpen(false);
          if (canViewInbox) void loadMailbox(accessToken, selectedFolder, activeQuery);
          break;
        }
        case 'draft': {
          const draft = await createGmailDraft(accessToken, {
            to: pendingAction.to,
            cc: pendingAction.cc,
            subject: pendingAction.subject,
            body: pendingAction.body,
            threadId: pendingAction.threadId,
          });
          await logAuditEvent({
            action: 'gmail_draft_saved',
            targetType: 'gmail',
            targetId: draft.id,
            details: `Draft subject: ${pendingAction.subject.slice(0, 120)}`,
            actorRole: effectiveRole,
          });
          showToast('Draft saved to Gmail.', 'success');
          setComposeOpen(false);
          if (selectedFolder === 'DRAFT' && canViewInbox) {
            void loadMailbox(accessToken, selectedFolder, activeQuery);
          }
          break;
        }
        case 'archive': {
          await archiveGmailMessage(accessToken, pendingAction.message.id);
          await logAuditEvent({
            action: 'gmail_message_archived',
            targetType: 'gmail',
            targetId: pendingAction.message.id,
            details: `Archived: ${pendingAction.message.subject.slice(0, 120)}`,
            actorRole: effectiveRole,
          });
          setMessages((prev) => prev.filter((m) => m.id !== pendingAction.message.id));
          if (selectedMessage?.id === pendingAction.message.id) setSelectedMessage(null);
          showToast('Message archived.', 'success');
          break;
        }
        case 'unarchive': {
          await unarchiveGmailMessage(accessToken, pendingAction.message.id);
          await logAuditEvent({
            action: 'gmail_message_unarchived',
            targetType: 'gmail',
            targetId: pendingAction.message.id,
            details: `Moved to Inbox: ${pendingAction.message.subject.slice(0, 120)}`,
            actorRole: effectiveRole,
          });
          setMessages((prev) => prev.filter((m) => m.id !== pendingAction.message.id));
          if (selectedMessage?.id === pendingAction.message.id) setSelectedMessage(null);
          showToast('Moved message back to Inbox.', 'success');
          break;
        }
        case 'trash': {
          await trashGmailMessage(accessToken, pendingAction.message.id);
          await logAuditEvent({
            action: 'gmail_message_trashed',
            targetType: 'gmail',
            targetId: pendingAction.message.id,
            details: `Subject: ${pendingAction.message.subject.slice(0, 120)}`,
            actorRole: effectiveRole,
          });
          setMessages((prev) => prev.filter((m) => m.id !== pendingAction.message.id));
          if (selectedMessage?.id === pendingAction.message.id) setSelectedMessage(null);
          showToast('Moved message to Trash.', 'success');
          break;
        }
        case 'delete': {
          await deleteGmailMessage(accessToken, pendingAction.message.id);
          await logAuditEvent({
            action: 'gmail_message_deleted',
            targetType: 'gmail',
            targetId: pendingAction.message.id,
            details: `Permanently deleted: ${pendingAction.message.subject.slice(0, 120)}`,
            actorRole: effectiveRole,
          });
          setMessages((prev) => prev.filter((m) => m.id !== pendingAction.message.id));
          if (selectedMessage?.id === pendingAction.message.id) setSelectedMessage(null);
          showToast('Message permanently deleted.', 'success');
          break;
        }
        case 'toggle_read': {
          await modifyGmailMessageLabels(accessToken, pendingAction.message.id, {
            addLabelIds: pendingAction.markRead ? [] : ['UNREAD'],
            removeLabelIds: pendingAction.markRead ? ['UNREAD'] : [],
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === pendingAction.message.id
                ? {
                    ...m,
                    isUnread: !pendingAction.markRead,
                    labelIds: pendingAction.markRead
                      ? m.labelIds.filter((l) => l !== 'UNREAD')
                      : Array.from(new Set([...m.labelIds, 'UNREAD'])),
                  }
                : m
            )
          );
          if (selectedMessage?.id === pendingAction.message.id) {
            setSelectedMessage({
              ...selectedMessage,
              isUnread: !pendingAction.markRead,
              labelIds: pendingAction.markRead
                ? selectedMessage.labelIds.filter((l) => l !== 'UNREAD')
                : Array.from(new Set([...selectedMessage.labelIds, 'UNREAD'])),
            });
          }
          showToast(pendingAction.markRead ? 'Marked as read.' : 'Marked as unread.', 'success');
          break;
        }
        case 'toggle_star': {
          await modifyGmailMessageLabels(accessToken, pendingAction.message.id, {
            addLabelIds: pendingAction.star ? ['STARRED'] : [],
            removeLabelIds: pendingAction.star ? [] : ['STARRED'],
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === pendingAction.message.id
                ? {
                    ...m,
                    isStarred: pendingAction.star,
                    labelIds: pendingAction.star
                      ? Array.from(new Set([...m.labelIds, 'STARRED']))
                      : m.labelIds.filter((l) => l !== 'STARRED'),
                  }
                : m
            )
          );
          if (selectedMessage?.id === pendingAction.message.id) {
            setSelectedMessage({
              ...selectedMessage,
              isStarred: pendingAction.star,
              labelIds: pendingAction.star
                ? Array.from(new Set([...selectedMessage.labelIds, 'STARRED']))
                : selectedMessage.labelIds.filter((l) => l !== 'STARRED'),
            });
          }
          showToast(pendingAction.star ? 'Added star.' : 'Removed star.', 'success');
          break;
        }
        case 'add_label': {
          await modifyGmailMessageLabels(accessToken, pendingAction.message.id, {
            addLabelIds: [pendingAction.label.id],
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === pendingAction.message.id
                ? { ...m, labelIds: Array.from(new Set([...m.labelIds, pendingAction.label.id])) }
                : m
            )
          );
          if (selectedMessage?.id === pendingAction.message.id) {
            setSelectedMessage({
              ...selectedMessage,
              labelIds: Array.from(new Set([...selectedMessage.labelIds, pendingAction.label.id])),
            });
          }
          showToast(`Applied label "${pendingAction.label.name}".`, 'success');
          break;
        }
        case 'create_label': {
          const created = await createGmailLabel(accessToken, pendingAction.name);
          setLabels((prev) => [...prev, created]);
          setNewLabelName('');
          setLabelModalOpen(false);
          showToast(`Created label "${created.name}".`, 'success');
          break;
        }
        case 'vacation': {
          await updateGmailVacationSettings(accessToken, pendingAction.settings);
          await logAuditEvent({
            action: 'gmail_vacation_updated',
            targetType: 'gmail',
            details: `Auto-reply ${pendingAction.settings.enableAutoReply ? 'enabled' : 'disabled'}`,
            actorRole: effectiveRole,
          });
          setSettingsOpen(false);
          showToast('Gmail auto-responder settings updated.', 'success');
          break;
        }
      }
      setPendingAction(null);
    } catch (err) {
      if (!handleAuthError(err)) {
        showToast(err instanceof Error ? err.message : 'Gmail action failed.', 'error');
      }
      setPendingAction(null);
    } finally {
      setExecuting(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
  };

  const requestSendConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTo.trim() || !composeSubject.trim() || !composeBody.trim()) {
      showToast('Recipient, subject, and message body are required.', 'error');
      return;
    }
    setPendingAction({
      kind: 'send',
      to: composeTo.trim(),
      cc: composeCc.trim(),
      subject: composeSubject.trim(),
      body: composeBody,
      threadId: replyContext.threadId,
      inReplyTo: replyContext.inReplyTo,
      references: replyContext.references,
    });
  };

  const allowPermanentDelete = isSuperAdmin && activeScopeMode === 'full';

  const tabs: { id: CenterTab; label: string; icon: React.ReactNode }[] = [
    { id: 'inbox', label: 'Inbox', icon: <Inbox className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates & Send', icon: <FileText className="w-4 h-4" /> },
    { id: 'activity', label: 'Activity Log', icon: <History className="w-4 h-4" /> },
    { id: 'setup', label: 'Setup & Permissions', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  const renderTabs = () => (
    <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => setActiveTab(tab.id)}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
            activeTab === tab.id
              ? 'bg-[#00D98B]/15 text-[#00D98B] border border-[#00D98B]/30'
              : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04] border border-transparent'
          }`}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gmail Control Centre"
        subtitle={
          accessToken && connectedEmail
            ? `Connected via OAuth 2.0: ${connectedEmail} · ${
                activeScopeMode === 'full' ? 'Full Access (Restricted)' : 'Standard (gmail.modify)'
              }`
            : 'Official Google OAuth 2.0 mailbox centre for TASKPAY.COM communications, templates, and role-based email controls.'
        }
        action={
          accessToken ? (
            <>
              {canSendEmail && (
                <button type="button" onClick={openComposeNew} className={primaryBtnClass}>
                  <Plus className="w-4 h-4" />
                  Compose
                </button>
              )}
              {canViewInbox && (
                <button
                  type="button"
                  onClick={() => void loadMailbox(accessToken, selectedFolder, activeQuery)}
                  className={secondaryBtnClass}
                  disabled={loadingList}
                >
                  <RefreshCw className={`w-4 h-4 ${loadingList ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              )}
              {canManageConnection && (
                <button type="button" onClick={() => void openSettingsModal()} className={secondaryBtnClass}>
                  <Settings2 className="w-4 h-4" />
                  Auto-Reply
                </button>
              )}
              <button type="button" onClick={handleDisconnect} className={secondaryBtnClass}>
                <LogOut className="w-4 h-4" />
                Disconnect
              </button>
            </>
          ) : undefined
        }
      />

      {renderTabs()}

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {activeTab === 'templates' && (
        <GmailTemplatesPanel
          canEditTemplates={canEditTemplates}
          canSendEmail={canSendEmail}
          mailboxConnected={Boolean(accessToken)}
          effectiveRole={effectiveRole}
          onUseTemplate={openTemplateInComposer}
          onNotify={showToast}
        />
      )}

      {activeTab === 'activity' && (
        <GmailActivityPanel
          profile={profile}
          connectedEmail={connectedEmail}
          canViewAllLogs={canViewAllLogs}
          userUid={firebaseUser?.uid}
        />
      )}

      {activeTab === 'setup' && (
        <GmailSetupPanel
          scopeMode={activeScopeMode}
          selectedScopeMode={desiredScopeMode}
          onSelectScopeMode={setDesiredScopeMode}
          mailboxConnected={Boolean(accessToken)}
          canManageConnection={canManageConnection}
          onOpenAutoReply={() => void openSettingsModal()}
        />
      )}

      {activeTab === 'inbox' && !accessToken && (
        <div className="bg-[#0D1726]/85 backdrop-blur-md border border-white/[0.08] rounded-2xl p-8 sm:p-10 max-w-2xl space-y-6">
          <div className="w-12 h-12 rounded-2xl bg-[#00D98B]/12 border border-[#00D98B]/25 flex items-center justify-center">
            <Mail className="w-6 h-6 text-[#00D98B]" />
          </div>
          <div>
            <h2 className="tp-card-title text-[#F8FAFC] mb-2">Connect Authorized Gmail Account</h2>
            <p className="text-[15px] text-[#94A3B8] leading-relaxed">
              Authorize via Google&apos;s official OAuth 2.0 screen. TASKPAY.COM never asks for your
              Gmail password and keeps access tokens strictly in browser memory for this session.
            </p>
          </div>

          <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-4 space-y-2.5 text-[13px] text-[#CBD5E1]">
            <p className="font-semibold text-[#F8FAFC]">
              Selected permission mode:{' '}
              <span className={desiredScopeMode === 'full' ? 'text-amber-300' : 'text-[#00D98B]'}>
                {desiredScopeMode === 'full'
                  ? `Full Access (${GMAIL_SCOPES.length} scopes, includes permanent delete)`
                  : `Standard gmail.modify (${GMAIL_MODIFY_SCOPES.length} scopes, recommended)`}
              </span>
            </p>
            <p className="text-[#94A3B8] leading-relaxed">
              Standard <strong className="text-[#F8FAFC]">gmail.modify</strong> supports reading,
              sending, replying, archiving, labeling, auto-replies, and moving messages to Trash
              without granting permanent deletion.
            </p>
            {canManageConnection && (
              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className="text-[12px] font-medium text-[#38BDF8] hover:underline cursor-pointer"
              >
                Adjust scope mode or view Google Cloud setup checklist
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleConnect()}
            disabled={connecting}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-white px-5 py-2.5 text-[14px] font-semibold text-[#1F1F1F] hover:bg-slate-100 disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
          >
            <GoogleGlyph />
            {connecting ? 'Waiting for Google authorization...' : 'Sign in with Google'}
          </button>
        </div>
      )}

      {activeTab === 'inbox' && accessToken && !canViewInbox && (
        <EmptyState
          icon={<ShieldCheck className="w-8 h-8" />}
          title="Inbox Read Access Restricted"
          description="Your role does not include the View Gmail Inbox permission. You can still use authorized modules assigned by the Super Admin."
        />
      )}

      {activeTab === 'inbox' && accessToken && canViewInbox && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Folders & Labels */}
          <aside className="lg:col-span-3 xl:col-span-2 bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-3 space-y-4">
            <div className="space-y-1">
              {SYSTEM_FOLDERS.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    setActiveQuery('');
                    setSearchInput('');
                    setSelectedFolder(folder.id);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
                    selectedFolder === folder.id && !activeQuery
                      ? 'bg-[#00D98B]/15 text-[#00D98B]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                  }`}
                >
                  {folder.icon}
                  <span className="truncate">{folder.label}</span>
                </button>
              ))}
            </div>

            <div className="border-t border-white/[0.07] pt-3 space-y-1">
              <div className="flex items-center justify-between px-3 mb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Labels
                </span>
                {canManageLabels && (
                  <button
                    type="button"
                    onClick={() => setLabelModalOpen(true)}
                    className="text-[#94A3B8] hover:text-[#00D98B] p-0.5 cursor-pointer"
                    aria-label="Create label"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {userLabels.length === 0 ? (
                <p className="px-3 py-1 text-[12px] text-[#64748B]">No custom labels</p>
              ) : (
                userLabels.map((lbl) => (
                  <button
                    key={lbl.id}
                    type="button"
                    onClick={() => {
                      setActiveQuery('');
                      setSearchInput('');
                      setSelectedFolder(lbl.id);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors cursor-pointer ${
                      selectedFolder === lbl.id && !activeQuery
                        ? 'bg-[#38BDF8]/15 text-[#38BDF8]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{lbl.name}</span>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Message List */}
          <section className="lg:col-span-4 xl:col-span-4 bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col">
            <form onSubmit={handleSearchSubmit} className="p-3 border-b border-white/[0.07] flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search Gmail..."
                  className="w-full rounded-xl bg-[#080F1B] border border-white/[0.09] pl-9 pr-3 py-2 text-[13px] text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00D98B] focus:outline-none"
                />
              </div>
              <button type="submit" className={secondaryBtnClass}>
                Go
              </button>
            </form>

            {activeQuery && (
              <div className="px-4 py-2 bg-[#38BDF8]/10 border-b border-[#38BDF8]/20 flex items-center justify-between text-[12px] text-[#BAE6FD]">
                <span className="truncate">Search: &quot;{activeQuery}&quot;</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuery('');
                    setSearchInput('');
                  }}
                  className="underline hover:text-white shrink-0 ml-2 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="divide-y divide-white/[0.06] max-h-[68vh] overflow-y-auto">
              {loadingList && messages.length === 0 ? (
                <div className="p-4">
                  <LoadingRows rows={6} />
                </div>
              ) : messages.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Mail className="w-8 h-8" />}
                    title="No messages found"
                    description={
                      activeQuery
                        ? 'No emails matched your search query.'
                        : 'This folder currently contains no emails.'
                    }
                  />
                </div>
              ) : (
                messages.map((msg) => {
                  const isSelected = selectedMessage?.id === msg.id;
                  return (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => setSelectedMessage(msg)}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#00D98B]/10 border-l-2 border-[#00D98B]'
                          : 'hover:bg-white/[0.03] border-l-2 border-transparent'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <p
                          className={`text-[13px] truncate ${
                            msg.isUnread ? 'font-bold text-[#F8FAFC]' : 'font-medium text-[#CBD5E1]'
                          }`}
                        >
                          {msg.from}
                        </p>
                        {msg.isStarred && (
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0 mt-0.5" />
                        )}
                      </div>
                      <p
                        className={`text-[13px] truncate ${
                          msg.isUnread ? 'font-semibold text-[#00D98B]' : 'text-[#E2E8F0]'
                        }`}
                      >
                        {msg.subject}
                      </p>
                      <p className="text-[12px] text-[#94A3B8] truncate mt-0.5">{msg.snippet}</p>
                      <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-[#64748B]">
                        <span className="truncate">{msg.date}</span>
                        {msg.attachmentNames.length > 0 && (
                          <span className="inline-flex items-center gap-1 shrink-0 text-[#94A3B8]">
                            <Paperclip className="w-3 h-3" />
                            {msg.attachmentNames.length}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {nextPageToken && (
              <div className="p-3 border-t border-white/[0.07]">
                <button
                  type="button"
                  onClick={() =>
                    void loadMailbox(accessToken, selectedFolder, activeQuery, nextPageToken, true)
                  }
                  disabled={loadingList}
                  className={`${secondaryBtnClass} w-full`}
                >
                  {loadingList ? 'Loading...' : 'Load older messages'}
                </button>
              </div>
            )}
          </section>

          {/* Message Reader */}
          <section className="lg:col-span-5 xl:col-span-6 bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl min-h-[420px] flex flex-col">
            {!selectedMessage ? (
              <div className="flex-1 flex items-center justify-center p-8">
                <EmptyState
                  icon={<MailOpen className="w-9 h-9" />}
                  title="Select a message"
                  description="Choose an email from the list to read its content, reply, archive, organize labels, or move it to Trash."
                />
              </div>
            ) : (
              <>
                <div className="px-6 py-5 border-b border-white/[0.08] space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="tp-card-title text-[#F8FAFC] break-words">
                      {selectedMessage.subject}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canSendEmail && (
                        <button
                          type="button"
                          onClick={() => openReply(selectedMessage)}
                          className={primaryBtnClass}
                        >
                          <Reply className="w-4 h-4" />
                          Reply
                        </button>
                      )}
                      {canManageLabels && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                kind: 'toggle_star',
                                message: selectedMessage,
                                star: !selectedMessage.isStarred,
                              })
                            }
                            className={secondaryBtnClass}
                            title={selectedMessage.isStarred ? 'Remove star' : 'Add star'}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                selectedMessage.isStarred ? 'text-amber-400 fill-amber-400' : ''
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                kind: 'toggle_read',
                                message: selectedMessage,
                                markRead: selectedMessage.isUnread,
                              })
                            }
                            className={secondaryBtnClass}
                          >
                            {selectedMessage.isUnread ? 'Mark read' : 'Mark unread'}
                          </button>
                          {selectedFolder === 'ARCHIVE' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({ kind: 'unarchive', message: selectedMessage })
                              }
                              className={secondaryBtnClass}
                            >
                              <Inbox className="w-4 h-4" />
                              Move to Inbox
                            </button>
                          ) : selectedMessage.labelIds.includes('INBOX') ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({ kind: 'archive', message: selectedMessage })
                              }
                              className={secondaryBtnClass}
                            >
                              <Archive className="w-4 h-4" />
                              Archive
                            </button>
                          ) : null}
                        </>
                      )}
                      {selectedFolder === 'TRASH'
                        ? allowPermanentDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({ kind: 'delete', message: selectedMessage })
                              }
                              className={dangerBtnClass}
                            >
                              <Trash2 className="w-4 h-4" />
                              Delete Forever
                            </button>
                          )
                        : canTrash && (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({ kind: 'trash', message: selectedMessage })
                              }
                              className={dangerBtnClass}
                            >
                              <Trash2 className="w-4 h-4" />
                              Trash
                            </button>
                          )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[13px] text-[#94A3B8]">
                    <p className="truncate">
                      <span className="text-[#64748B]">From: </span>
                      <span className="text-[#F8FAFC]">{selectedMessage.from}</span>
                    </p>
                    <p className="truncate sm:text-right">
                      <span className="text-[#64748B]">Date: </span>
                      {selectedMessage.date}
                    </p>
                    {selectedMessage.to && (
                      <p className="truncate sm:col-span-2">
                        <span className="text-[#64748B]">To: </span>
                        {selectedMessage.to}
                      </p>
                    )}
                    {selectedMessage.cc && (
                      <p className="truncate sm:col-span-2">
                        <span className="text-[#64748B]">Cc: </span>
                        {selectedMessage.cc}
                      </p>
                    )}
                  </div>

                  {canManageLabels && userLabels.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] text-[#64748B]">Apply label:</span>
                      {userLabels
                        .filter((l) => !selectedMessage.labelIds.includes(l.id))
                        .slice(0, 5)
                        .map((lbl) => (
                          <button
                            key={lbl.id}
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                kind: 'add_label',
                                message: selectedMessage,
                                label: lbl,
                              })
                            }
                            className="rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-1 text-[11px] text-[#CBD5E1] cursor-pointer"
                          >
                            + {lbl.name}
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <div className="p-6 flex-1 overflow-y-auto space-y-5">
                  <div className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[#E2E8F0] font-body">
                    {selectedMessage.bodyText || '(Empty message body)'}
                  </div>

                  {selectedMessage.attachmentNames.length > 0 && (
                    <div className="pt-4 border-t border-white/[0.08]">
                      <p className="text-[12px] font-semibold text-[#94A3B8] mb-2">
                        Attachments ({selectedMessage.attachmentNames.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {selectedMessage.attachmentNames.map((name, idx) => (
                          <div
                            key={`${name}-${idx}`}
                            className="inline-flex items-center gap-2 rounded-xl bg-[#080F1B] border border-white/[0.08] px-3 py-1.5 text-[12px] text-[#CBD5E1]"
                          >
                            <Paperclip className="w-3.5 h-3.5 text-[#38BDF8]" />
                            <span>{name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Compose / Reply Modal */}
      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title={replyContext.threadId ? 'Reply to Message' : 'Compose New Email'}
        subtitle="Review recipient and content carefully. You will confirm once more before sending."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={requestSendConfirm} className="space-y-4">
          <div>
            <label className={labelClass}>To</label>
            <input
              type="text"
              value={composeTo}
              onChange={(e) => setComposeTo(e.target.value)}
              placeholder="recipient@example.com"
              className={inputClass}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Cc (optional)</label>
            <input
              type="text"
              value={composeCc}
              onChange={(e) => setComposeCc(e.target.value)}
              placeholder="copy@example.com"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Subject</label>
            <input
              type="text"
              value={composeSubject}
              onChange={(e) => setComposeSubject(e.target.value)}
              placeholder="Email subject"
              className={inputClass}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Message</label>
            <textarea
              value={composeBody}
              onChange={(e) => setComposeBody(e.target.value)}
              rows={8}
              placeholder="Write your message..."
              className={inputClass}
              required
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                if (!composeSubject.trim() && !composeBody.trim()) {
                  showToast('Enter a subject or message before saving a draft.', 'error');
                  return;
                }
                setPendingAction({
                  kind: 'draft',
                  to: composeTo.trim(),
                  cc: composeCc.trim(),
                  subject: composeSubject.trim() || '(No subject)',
                  body: composeBody,
                  threadId: replyContext.threadId,
                });
              }}
              className={secondaryBtnClass}
            >
              Save Draft
            </button>
            <button type="submit" className={primaryBtnClass}>
              <Send className="w-4 h-4" />
              Review & Send
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Label Modal */}
      <Modal
        open={labelModalOpen}
        onClose={() => setLabelModalOpen(false)}
        title="Create Gmail Label"
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newLabelName.trim()) return;
            setPendingAction({ kind: 'create_label', name: newLabelName.trim() });
          }}
          className="space-y-4"
        >
          <div>
            <label className={labelClass}>Label name</label>
            <input
              type="text"
              value={newLabelName}
              onChange={(e) => setNewLabelName(e.target.value)}
              placeholder="e.g. Support-Escalated"
              className={inputClass}
              required
            />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setLabelModalOpen(false)} className={secondaryBtnClass}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnClass}>
              Continue
            </button>
          </div>
        </form>
      </Modal>

      {/* Vacation Auto-Responder Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Gmail Vacation Auto-Responder"
        subtitle="Manage automatic reply settings on the connected Google mailbox."
        maxWidth="max-w-lg"
      >
        {vacationLoading ? (
          <LoadingRows rows={3} />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPendingAction({ kind: 'vacation', settings: vacationForm });
            }}
            className="space-y-4"
          >
            <label className="flex items-center gap-3 cursor-pointer text-sm text-[#F8FAFC]">
              <input
                type="checkbox"
                checked={vacationForm.enableAutoReply}
                onChange={(e) =>
                  setVacationForm((prev) => ({ ...prev, enableAutoReply: e.target.checked }))
                }
                className="w-4 h-4 accent-[#00D98B]"
              />
              Enable automatic reply
            </label>
            <div>
              <label className={labelClass}>Subject</label>
              <input
                type="text"
                value={vacationForm.responseSubject || ''}
                onChange={(e) =>
                  setVacationForm((prev) => ({ ...prev, responseSubject: e.target.value }))
                }
                className={inputClass}
                placeholder="Out of office"
              />
            </div>
            <div>
              <label className={labelClass}>Plain-text message</label>
              <textarea
                rows={5}
                value={vacationForm.responseBodyPlainText || ''}
                onChange={(e) =>
                  setVacationForm((prev) => ({ ...prev, responseBodyPlainText: e.target.value }))
                }
                className={inputClass}
                placeholder="Thank you for reaching out..."
              />
            </div>
            <label className="flex items-center gap-3 cursor-pointer text-sm text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={Boolean(vacationForm.restrictToContacts)}
                onChange={(e) =>
                  setVacationForm((prev) => ({ ...prev, restrictToContacts: e.target.checked }))
                }
                className="w-4 h-4 accent-[#00D98B]"
              />
              Only send replies to people in my Contacts
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setSettingsOpen(false)} className={secondaryBtnClass}>
                Cancel
              </button>
              <button type="submit" className={primaryBtnClass}>
                Review & Save
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Mandatory Confirmation Modal for every mutating/destructive Gmail action */}
      <Modal
        open={Boolean(pendingAction)}
        onClose={() => !executing && setPendingAction(null)}
        title={
          pendingAction?.kind === 'send'
            ? 'Confirm Sending Email'
            : pendingAction?.kind === 'draft'
            ? 'Confirm Saving Draft'
            : pendingAction?.kind === 'archive'
            ? 'Archive Email?'
            : pendingAction?.kind === 'unarchive'
            ? 'Move Email to Inbox?'
            : pendingAction?.kind === 'trash'
            ? 'Move Email to Trash?'
            : pendingAction?.kind === 'delete'
            ? 'Permanently Delete Email?'
            : pendingAction?.kind === 'toggle_read'
            ? 'Confirm Status Change'
            : pendingAction?.kind === 'toggle_star'
            ? 'Confirm Star Update'
            : pendingAction?.kind === 'add_label'
            ? 'Confirm Applying Label'
            : pendingAction?.kind === 'create_label'
            ? 'Confirm Creating Label'
            : 'Confirm Auto-Responder Update'
        }
        maxWidth="max-w-md"
      >
        {pendingAction && (
          <div className="space-y-4">
            {pendingAction.kind === 'delete' && (
              <div className="flex items-start gap-3 rounded-xl bg-rose-500/10 border border-rose-500/25 p-3.5 text-sm text-rose-200">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <p>This permanently deletes the email from Gmail and cannot be undone.</p>
              </div>
            )}

            <div className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 text-[13px] text-[#CBD5E1] space-y-1.5">
              {pendingAction.kind === 'send' && (
                <>
                  <p>
                    <span className="text-[#64748B]">To:</span> {pendingAction.to}
                  </p>
                  {pendingAction.cc && (
                    <p>
                      <span className="text-[#64748B]">Cc:</span> {pendingAction.cc}
                    </p>
                  )}
                  <p>
                    <span className="text-[#64748B]">Subject:</span> {pendingAction.subject}
                  </p>
                  <p className="pt-2 text-[#94A3B8] line-clamp-4 whitespace-pre-wrap">
                    {pendingAction.body}
                  </p>
                </>
              )}
              {pendingAction.kind === 'draft' && (
                <>
                  <p>
                    <span className="text-[#64748B]">To:</span> {pendingAction.to || '(none)'}
                  </p>
                  <p>
                    <span className="text-[#64748B]">Subject:</span> {pendingAction.subject}
                  </p>
                </>
              )}
              {(pendingAction.kind === 'archive' ||
                pendingAction.kind === 'unarchive' ||
                pendingAction.kind === 'trash' ||
                pendingAction.kind === 'delete') && (
                <>
                  <p>
                    <span className="text-[#64748B]">From:</span> {pendingAction.message.from}
                  </p>
                  <p>
                    <span className="text-[#64748B]">Subject:</span> {pendingAction.message.subject}
                  </p>
                </>
              )}
              {pendingAction.kind === 'toggle_read' && (
                <p>
                  Mark &quot;{pendingAction.message.subject}&quot; as{' '}
                  <strong>{pendingAction.markRead ? 'read' : 'unread'}</strong>?
                </p>
              )}
              {pendingAction.kind === 'toggle_star' && (
                <p>
                  {pendingAction.star ? 'Star' : 'Unstar'} &quot;{pendingAction.message.subject}&quot;?
                </p>
              )}
              {pendingAction.kind === 'add_label' && (
                <p>
                  Apply label <strong>{pendingAction.label.name}</strong> to &quot;
                  {pendingAction.message.subject}&quot;?
                </p>
              )}
              {pendingAction.kind === 'create_label' && (
                <p>
                  Create a new Gmail label named <strong>{pendingAction.name}</strong>?
                </p>
              )}
              {pendingAction.kind === 'vacation' && (
                <p>
                  Turn Gmail auto-responder{' '}
                  <strong>{pendingAction.settings.enableAutoReply ? 'ON' : 'OFF'}</strong> with
                  subject &quot;{pendingAction.settings.responseSubject || '(none)'}&quot;?
                </p>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={executing}
                onClick={() => setPendingAction(null)}
                className={secondaryBtnClass}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executing}
                onClick={() => void executePendingAction()}
                className={
                  pendingAction.kind === 'delete' || pendingAction.kind === 'trash'
                    ? dangerBtnClass
                    : primaryBtnClass
                }
              >
                <Check className="w-4 h-4" />
                {executing ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
