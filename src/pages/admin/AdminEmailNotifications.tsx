import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  MailCheck,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatStatusLabel } from '../../lib/constants';
import {
  fetchEmailOverview,
  previewEmailTemplate,
  processEmailRetryQueueNow,
  retryEmailById,
  saveEmailSystemSettings,
  saveEmailTemplateOverride,
  sendAdminTestEmail,
} from '../../lib/emailNotificationClient';
import type {
  EmailDeliveryLogRecord,
  EmailNotificationRecord,
  EmailProviderStatusRecord,
  EmailSystemSettingsRecord,
  EmailTemplateCatalogEntry,
  EmailTemplateRecord,
} from '../../lib/types';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  Modal,
  PageHeader,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

type TabKey = 'activity' | 'templates' | 'settings';

function getEmailStatusTone(status: string): string {
  switch (status) {
    case 'delivered':
      return 'text-[#00D98B]';
    case 'sent_to_provider':
      return 'text-[#38BDF8]';
    case 'queued':
    case 'processing':
    case 'retry_scheduled':
      return 'text-amber-400';
    case 'failed':
    case 'bounced':
      return 'text-rose-400';
    default:
      return 'text-[#94A3B8]';
  }
}

export function AdminEmailNotifications() {
  const { firebaseUser, isSuperAdmin, hasPermission } = useAuth();
  const { pushToast } = usePlatform();
  const canEditConfig = isSuperAdmin || hasPermission('manage_settings');

  const [tab, setTab] = useState<TabKey>('activity');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [providerStatus, setProviderStatus] = useState<EmailProviderStatusRecord | null>(null);
  const [settings, setSettings] = useState<EmailSystemSettingsRecord>({
    senderName: 'TASKPAY Notifications',
    senderEmail: '',
    supportEmail: 'sswastasksorg@gmail.com',
    autoNotificationsEnabled: true,
    maxRetries: 5,
    retryBaseMinutes: 1,
    adminAlertEmails: ['sswastasksorg@gmail.com'],
  });
  const [adminEmailsInput, setAdminEmailsInput] = useState('sswastasksorg@gmail.com');
  const [metrics, setMetrics] = useState({
    totalSent: 0,
    delivered: 0,
    pending: 0,
    failed: 0,
    retryScheduled: 0,
    todayActivity: 0,
  });
  const [notifications, setNotifications] = useState<EmailNotificationRecord[]>([]);
  const [logs, setLogs] = useState<EmailDeliveryLogRecord[]>([]);
  const [catalog, setCatalog] = useState<EmailTemplateCatalogEntry[]>([]);
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [eventFilter, setEventFilter] = useState('all');

  // Inspect modal
  const [selectedNotif, setSelectedNotif] = useState<EmailNotificationRecord | null>(null);
  const [busyId, setBusyId] = useState('');

  // Template editor
  const [catFilter, setCatFilter] = useState('all');
  const [tplSearch, setTplSearch] = useState('');
  const [editingEntry, setEditingEntry] = useState<EmailTemplateCatalogEntry | null>(null);
  const [tplSubject, setTplSubject] = useState('');
  const [tplHeading, setTplHeading] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplCtaLabel, setTplCtaLabel] = useState('');
  const [tplCtaPath, setTplCtaPath] = useState('');
  const [tplActive, setTplActive] = useState(true);
  const [previewData, setPreviewData] = useState<{ subject: string; html: string; text: string } | null>(null);
  const [previewMode, setPreviewMode] = useState<'html' | 'text'>('html');
  const [savingTpl, setSavingTpl] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadData = useCallback(
    async (quiet = false) => {
      if (quiet) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetchEmailOverview({
          status: statusFilter,
          eventType: eventFilter,
          search,
        });
        if (!res.ok) {
          pushToast(String(res.data['error'] || 'Unable to load email control centre.'), 'error');
          return;
        }
        const ps = res.data['providerStatus'] as EmailProviderStatusRecord | undefined;
        const st = res.data['settings'] as EmailSystemSettingsRecord | undefined;
        const m = res.data['metrics'] as typeof metrics | undefined;
        if (ps) setProviderStatus(ps);
        if (st) {
          setSettings(st);
          setAdminEmailsInput((st.adminAlertEmails || []).join(', '));
        }
        if (m) setMetrics(m);
        setNotifications((res.data['notifications'] as EmailNotificationRecord[]) || []);
        setLogs((res.data['logs'] as EmailDeliveryLogRecord[]) || []);
        const cat = (res.data['catalog'] as EmailTemplateCatalogEntry[]) || [];
        setCatalog(cat);
        setTemplates((res.data['templates'] as EmailTemplateRecord[]) || []);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, eventFilter, search, pushToast]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const openTemplateEditor = (entry: EmailTemplateCatalogEntry) => {
    const existing = templates.find((t) => t.eventType === entry.eventType);
    setEditingEntry(entry);
    setTplSubject(existing?.subject || entry.defaultSubject);
    setTplHeading(existing?.heading || entry.defaultHeading);
    setTplBody(existing?.body || entry.defaultBody);
    setTplCtaLabel(existing?.ctaLabel || entry.defaultCtaLabel);
    setTplCtaPath(existing?.ctaPath || entry.defaultCtaPath);
    setTplActive(entry.mandatory ? true : existing ? existing.active : true);
    setPreviewData(null);
    setPreviewMode('html');
  };

  const handlePreviewTemplate = async () => {
    if (!editingEntry) return;
    const res = await previewEmailTemplate({
      eventType: editingEntry.eventType,
      subject: tplSubject,
      heading: tplHeading,
      body: tplBody,
      ctaLabel: tplCtaLabel,
      ctaPath: tplCtaPath,
    });
    if (res.ok && res.data.preview) {
      setPreviewData({
        subject: res.data.preview.subject,
        html: res.data.preview.html,
        text: res.data.preview.text,
      });
    } else {
      pushToast(res.data.error || 'Could not generate preview.', 'error');
    }
  };

  const handleSaveTemplate = async () => {
    if (!editingEntry) return;
    setSavingTpl(true);
    try {
      const res = await saveEmailTemplateOverride({
        eventType: editingEntry.eventType,
        subject: tplSubject,
        heading: tplHeading,
        body: tplBody,
        ctaLabel: tplCtaLabel,
        ctaPath: tplCtaPath,
        active: editingEntry.mandatory ? true : tplActive,
      });
      if (!res.ok) {
        pushToast(String(res.data['error'] || 'Failed saving template.'), 'error');
        return;
      }
      pushToast(`Saved template for ${editingEntry.label}.`, 'success');
      await loadData(true);
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSendTest = async (eventType: string) => {
    setSendingTest(true);
    try {
      const res = await sendAdminTestEmail(eventType);
      if (res.ok) {
        pushToast(`Test email accepted by provider for ${firebaseUser?.email}.`, 'success');
        await loadData(true);
      } else {
        pushToast(String(res.data['error'] || 'Test email could not be sent.'), 'error');
      }
    } finally {
      setSendingTest(false);
    }
  };

  const handleRetryOne = async (eventId: string) => {
    setBusyId(eventId);
    try {
      const res = await retryEmailById(eventId);
      if (res.ok) {
        pushToast('Retry accepted by email provider.', 'success');
      } else {
        pushToast(String(res.data['error'] || 'Retry failed.'), 'error');
      }
      await loadData(true);
    } finally {
      setBusyId('');
    }
  };

  const handleProcessRetryQueue = async () => {
    setBusyId('queue_all');
    try {
      const res = await processEmailRetryQueueNow();
      if (res.ok) {
        const count = Number(res.data['processedCount'] || 0);
        pushToast(`Processed ${count} due retry item(s).`, 'success');
      } else {
        pushToast(String(res.data['error'] || 'Queue processing failed.'), 'error');
      }
      await loadData(true);
    } finally {
      setBusyId('');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const parsedEmails = adminEmailsInput
        .split(/[\s,;]+/)
        .map((x) => x.trim())
        .filter(Boolean);
      const res = await saveEmailSystemSettings({
        senderName: settings.senderName,
        senderEmail: settings.senderEmail,
        supportEmail: settings.supportEmail,
        autoNotificationsEnabled: settings.autoNotificationsEnabled,
        maxRetries: Number(settings.maxRetries),
        retryBaseMinutes: Number(settings.retryBaseMinutes),
        adminAlertEmails: parsedEmails,
      });
      if (res.ok) {
        pushToast('Email notification settings saved.', 'success');
        await loadData(true);
      } else {
        pushToast(String(res.data['error'] || 'Could not save settings.'), 'error');
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredCatalog = catalog.filter((entry) => {
    if (catFilter !== 'all' && entry.category !== catFilter) return false;
    if (tplSearch.trim()) {
      const q = tplSearch.trim().toLowerCase();
      return (
        entry.label.toLowerCase().includes(q) ||
        entry.eventType.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selectedLogs = selectedNotif
    ? logs.filter((l) => l.eventId === selectedNotif.eventId)
    : [];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Email Notification Control Centre"
        subtitle="Server-side automated email engine powered by Resend API with idempotent queueing, retry backoff, and webhook-verified delivery statuses."
        action={
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={sendingTest}
              onClick={() => void handleSendTest('submission.approved')}
              className={primaryBtnClass}
            >
              <Send className="w-4 h-4" />
              {sendingTest ? 'Sending Test...' : 'Send Test Email'}
            </button>
            <button
              type="button"
              disabled={busyId === 'queue_all'}
              onClick={() => void handleProcessRetryQueue()}
              className={secondaryBtnClass}
            >
              <RotateCcw className="w-4 h-4" />
              {busyId === 'queue_all' ? 'Processing...' : 'Process Retries'}
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadData(true)}
              className={secondaryBtnClass}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        }
      />

      {/* Honest Provider Readiness Notice */}
      {providerStatus && (!providerStatus.readyToSend || !providerStatus.readyForWebhooks) && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-5 flex flex-col sm:flex-row sm:items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-amber-100 leading-relaxed">
            <p className="font-semibold text-sm text-amber-300">
              Server Configuration Required for Live Delivery
            </p>
            <p>
              Emails are never simulated or marked delivered manually. Configure the missing server environment variables below to activate live sending and verified delivery tracking:
            </p>
            <p className="font-mono text-amber-200 pt-1">
              {providerStatus.missingEnvVars.join(' · ') || 'RESEND_API_KEY · RESEND_FROM_EMAIL · RESEND_WEBHOOK_SECRET'}
            </p>
          </div>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <MetricBlock label="Total Sent" value={metrics.totalSent} accent="blue" />
        <MetricBlock label="Delivered (Webhook)" value={metrics.delivered} accent="emerald" />
        <MetricBlock label="Pending / Queued" value={metrics.pending} accent="default" />
        <MetricBlock label="Retry Scheduled" value={metrics.retryScheduled} accent="purple" />
        <MetricBlock label="Failed / Bounced" value={metrics.failed} accent="default" />
        <MetricBlock label="Today's Activity" value={metrics.todayActivity} accent="blue" />
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {[
          { key: 'activity' as TabKey, label: `Email Activity (${notifications.length})`, icon: <MailCheck className="w-4 h-4" /> },
          { key: 'templates' as TabKey, label: `Templates (${catalog.length})`, icon: <Eye className="w-4 h-4" /> },
          { key: 'settings' as TabKey, label: 'System Configuration', icon: <Settings2 className="w-4 h-4" /> },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              tab === item.key
                ? 'bg-[#00D98B]/15 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Email Activity & Logs */}
      {tab === 'activity' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by recipient email, subject, or event key..."
                className={`${inputClass} pl-10`}
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputClass}>
              <option value="all">All delivery statuses</option>
              <option value="queued">Queued</option>
              <option value="processing">Processing</option>
              <option value="sent_to_provider">Sent to Provider</option>
              <option value="delivered">Delivered (Webhook)</option>
              <option value="retry_scheduled">Retry Scheduled</option>
              <option value="bounced">Bounced</option>
              <option value="failed">Failed</option>
            </select>
            <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)} className={inputClass}>
              <option value="all">All categories</option>
              <option value="task.">Task Events</option>
              <option value="submission.">Submission Events</option>
              <option value="payment.">Payment & Wallet Events</option>
              <option value="account.">Account & Security Events</option>
              <option value="client.">Client Events</option>
              <option value="admin.">Admin & Staff Alerts</option>
            </select>
          </div>

          {loading ? (
            <LoadingRows rows={5} />
          ) : notifications.length === 0 ? (
            <EmptyState
              title="No automated emails recorded yet"
              description="Triggered task, submission, account, and verified Paystack payment emails will appear here with real provider delivery statuses."
            />
          ) : (
            <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                      <th className="px-5 py-3.5 font-medium">Recipient</th>
                      <th className="px-5 py-3.5 font-medium">Event</th>
                      <th className="px-5 py-3.5 font-medium">Subject</th>
                      <th className="px-5 py-3.5 font-medium">Status</th>
                      <th className="px-5 py-3.5 font-medium">Attempts</th>
                      <th className="px-5 py-3.5 font-medium">Recorded</th>
                      <th className="px-5 py-3.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {notifications.map((n) => {
                      const canRetry = n.status === 'failed' || n.status === 'retry_scheduled';
                      return (
                        <tr key={n.id} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-3.5 text-xs">
                            <p className="font-medium text-[#F8FAFC]">{n.recipientEmail}</p>
                            {n.recipientName && <p className="text-[#64748B]">{n.recipientName}</p>}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-[11px] text-[#38BDF8] whitespace-nowrap">
                            {n.eventType}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-[#CBD5E1] max-w-[260px] truncate">
                            {n.subject}
                          </td>
                          <td className={`px-5 py-3.5 text-xs font-semibold whitespace-nowrap ${getEmailStatusTone(n.status)}`}>
                            {formatStatusLabel(n.status)}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">
                            {n.attempts}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                            {formatDateTime(n.createdAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-3">
                            {canRetry && (
                              <button
                                type="button"
                                disabled={busyId === n.eventId}
                                onClick={() => void handleRetryOne(n.eventId)}
                                className="text-xs font-medium text-amber-300 hover:underline cursor-pointer"
                              >
                                {busyId === n.eventId ? 'Retrying...' : 'Retry'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedNotif(n)}
                              className="text-xs font-medium text-[#00D98B] hover:underline cursor-pointer"
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Template Catalog & Editor */}
      {tab === 'templates' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={tplSearch}
                onChange={(e) => setTplSearch(e.target.value)}
                placeholder="Search template name or event key..."
                className={`${inputClass} pl-10`}
              />
            </div>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={inputClass}>
              <option value="all">All 6 Categories</option>
              <option value="task">Task Notifications</option>
              <option value="submission">Submission Notifications</option>
              <option value="payment">Payment & Wallet</option>
              <option value="account">Account & Security</option>
              <option value="client">Client Notifications</option>
              <option value="admin">Admin & Staff Alerts</option>
            </select>
          </div>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                    <th className="px-5 py-3.5 font-medium">Template</th>
                    <th className="px-5 py-3.5 font-medium">Category</th>
                    <th className="px-5 py-3.5 font-medium">Policy</th>
                    <th className="px-5 py-3.5 font-medium">State</th>
                    <th className="px-5 py-3.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredCatalog.map((entry) => {
                    const custom = templates.find((t) => t.eventType === entry.eventType);
                    const isActive = entry.mandatory ? true : custom ? custom.active : true;
                    return (
                      <tr key={entry.eventType} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-[#F8FAFC]">{entry.label}</p>
                          <p className="text-xs font-mono text-[#64748B]">{entry.eventType}</p>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#94A3B8]">{entry.categoryLabel}</td>
                        <td className="px-5 py-3.5 text-xs">
                          {entry.mandatory ? (
                            <span className="inline-flex items-center gap-1 text-[#00D98B] font-medium">
                              <Lock className="w-3.5 h-3.5" /> Mandatory
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">Optional</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold">
                          <span className={isActive ? 'text-[#00D98B]' : 'text-[#64748B]'}>
                            {isActive ? (custom ? 'Active (Custom)' : 'Active (Default)') : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openTemplateEditor(entry)}
                            className="text-xs font-medium text-[#38BDF8] hover:underline cursor-pointer"
                          >
                            Edit & Preview
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: System Configuration */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSaveSettings} className="lg:col-span-2 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#F8FAFC]">Automated Notification Settings</h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                API keys and webhook secrets are stored strictly in server environment variables and are never saved in Firestore.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Sender Display Name</label>
                <input
                  value={settings.senderName}
                  onChange={(e) => setSettings((p) => ({ ...p, senderName: e.target.value }))}
                  className={inputClass}
                  disabled={!canEditConfig}
                />
              </div>
              <div>
                <label className={labelClass}>Verified Sender Email</label>
                <input
                  type="email"
                  value={settings.senderEmail}
                  onChange={(e) => setSettings((p) => ({ ...p, senderEmail: e.target.value }))}
                  placeholder="notifications@yourdomain.com"
                  className={inputClass}
                  disabled={!canEditConfig}
                />
              </div>
              <div>
                <label className={labelClass}>Support Reply-To Email</label>
                <input
                  type="email"
                  value={settings.supportEmail}
                  onChange={(e) => setSettings((p) => ({ ...p, supportEmail: e.target.value }))}
                  className={inputClass}
                  disabled={!canEditConfig}
                />
              </div>
              <div>
                <label className={labelClass}>Max Retry Attempts</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={settings.maxRetries}
                  onChange={(e) => setSettings((p) => ({ ...p, maxRetries: Number(e.target.value) }))}
                  className={inputClass}
                  disabled={!canEditConfig}
                />
              </div>
              <div>
                <label className={labelClass}>Base Retry Delay (Minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={settings.retryBaseMinutes}
                  onChange={(e) => setSettings((p) => ({ ...p, retryBaseMinutes: Number(e.target.value) }))}
                  className={inputClass}
                  disabled={!canEditConfig}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Authorized Admin Alert Email Addresses (comma-separated)</label>
              <textarea
                rows={2}
                value={adminEmailsInput}
                onChange={(e) => setAdminEmailsInput(e.target.value)}
                placeholder="sswastasksorg@gmail.com, finance@yourdomain.com"
                className={inputClass}
                disabled={!canEditConfig}
              />
            </div>

            <label className="flex items-center gap-3 text-sm text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoNotificationsEnabled}
                onChange={(e) => setSettings((p) => ({ ...p, autoNotificationsEnabled: e.target.checked }))}
                disabled={!canEditConfig}
                className="w-4 h-4 accent-[#00D98B]"
              />
              <span>
                Enable optional automated notifications (mandatory security, payment, and transactional alerts always remain active)
              </span>
            </label>

            {canEditConfig && (
              <button type="submit" disabled={savingSettings} className={primaryBtnClass}>
                <Save className="w-4 h-4" />
                {savingSettings ? 'Saving...' : 'Save Configuration'}
              </button>
            )}
          </form>

          {/* Read-only Environment Status Checklist */}
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#00D98B]" />
              <h2 className="text-base font-bold text-[#F8FAFC]">Provider Status</h2>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Read-only server readiness flags. Secret values are never exposed to the browser.
            </p>
            {providerStatus ? (
              <ul className="space-y-3 text-xs">
                {[
                  { label: 'RESEND_API_KEY', ok: providerStatus.resendApiKeyConfigured },
                  { label: 'RESEND_FROM_EMAIL', ok: providerStatus.resendFromEmailConfigured },
                  { label: 'RESEND_WEBHOOK_SECRET', ok: providerStatus.resendWebhookSecretConfigured },
                  { label: 'Firebase Admin SDK', ok: providerStatus.firebaseAdminFirestoreConfigured },
                  { label: 'APP_BASE_URL', ok: providerStatus.appBaseUrlConfigured },
                ].map((row) => (
                  <li key={row.label} className="flex items-center justify-between border-b border-white/[0.06] pb-2">
                    <span className="font-mono text-[#CBD5E1]">{row.label}</span>
                    <span className={`inline-flex items-center gap-1 font-semibold ${row.ok ? 'text-[#00D98B]' : 'text-amber-400'}`}>
                      {row.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                      {row.ok ? 'Configured' : 'Missing'}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#64748B]">Loading readiness status...</p>
            )}
            <div className="pt-2 text-[11px] text-[#94A3B8] space-y-1">
              <p className="font-semibold text-[#CBD5E1]">Resend Webhook Endpoint</p>
              <p className="font-mono text-[#38BDF8] break-all">/api/webhooks/resend</p>
              <p>Subscribe to: email.sent, email.delivered, email.bounced, email.complained, email.delivery_delayed.</p>
            </div>
          </div>
        </div>
      )}

      {/* Email Details & Delivery History Modal */}
      <Modal
        open={Boolean(selectedNotif)}
        onClose={() => setSelectedNotif(null)}
        title="Email Delivery Details"
        subtitle={selectedNotif ? `${selectedNotif.eventType} · ${selectedNotif.recipientEmail}` : ''}
        maxWidth="max-w-2xl"
      >
        {selectedNotif && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#080F1B] border border-white/[0.07] p-4">
              <div>
                <p className="text-[#64748B]">Current Status</p>
                <p className={`font-semibold mt-0.5 ${getEmailStatusTone(selectedNotif.status)}`}>
                  {formatStatusLabel(selectedNotif.status)}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Provider Message ID</p>
                <p className="font-mono text-[#CBD5E1] mt-0.5 break-all">
                  {selectedNotif.providerMessageId || 'Not yet accepted'}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Attempts</p>
                <p className="text-[#F8FAFC] mt-0.5 tabular-nums">{selectedNotif.attempts}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Last Webhook Event</p>
                <p className="text-[#38BDF8] font-mono mt-0.5">{selectedNotif.lastWebhookEvent || 'None received'}</p>
              </div>
              {selectedNotif.lastError && (
                <div className="col-span-2 pt-2 border-t border-white/[0.07]">
                  <p className="text-rose-400 font-semibold">Latest Error</p>
                  <p className="text-rose-200 mt-0.5">{selectedNotif.lastError}</p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-[#F8FAFC]">Immutable Delivery Log History</p>
              {selectedLogs.length === 0 ? (
                <p className="text-[#94A3B8]">No delivery log entries found for this record.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] max-h-60 overflow-y-auto">
                  {selectedLogs.map((log) => (
                    <div key={log.id} className="px-4 py-2.5 flex items-start justify-between gap-4">
                      <div className="space-y-0.5 min-w-0">
                        <p className={`font-semibold ${getEmailStatusTone(log.status)}`}>
                          {formatStatusLabel(log.status)} · Attempt {log.attempt} · {log.source}
                        </p>
                        {log.error && <p className="text-rose-300 break-words">{log.error}</p>}
                      </div>
                      <span className="text-[#64748B] tabular-nums whitespace-nowrap">{formatDateTime(log.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(selectedNotif.status === 'failed' || selectedNotif.status === 'retry_scheduled') && (
              <button
                type="button"
                disabled={busyId === selectedNotif.eventId}
                onClick={() => void handleRetryOne(selectedNotif.eventId)}
                className={primaryBtnClass}
              >
                <RotateCcw className="w-4 h-4" />
                {busyId === selectedNotif.eventId ? 'Retrying...' : 'Retry Delivery Now'}
              </button>
            )}
          </div>
        )}
      </Modal>

      {/* Template Editor & Safe Sandboxed Preview Modal */}
      <Modal
        open={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        title={editingEntry?.label || 'Edit Template'}
        subtitle={editingEntry ? `${editingEntry.eventType} · ${editingEntry.categoryLabel}` : ''}
        maxWidth="max-w-4xl"
      >
        {editingEntry && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-3">
                <div>
                  <label className={labelClass}>Email Subject</label>
                  <input value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} className={inputClass} disabled={!canEditConfig} />
                </div>
                <div>
                  <label className={labelClass}>Heading</label>
                  <input value={tplHeading} onChange={(e) => setTplHeading(e.target.value)} className={inputClass} disabled={!canEditConfig} />
                </div>
                <div>
                  <label className={labelClass}>Body Message (supports {'{{taskTitle}}'}, {'{{amount}}'}, {'{{reference}}'}, {'{{reason}}'}, {'{{details}}'})</label>
                  <textarea rows={5} value={tplBody} onChange={(e) => setTplBody(e.target.value)} className={inputClass} disabled={!canEditConfig} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>CTA Label</label>
                    <input value={tplCtaLabel} onChange={(e) => setTplCtaLabel(e.target.value)} className={inputClass} disabled={!canEditConfig} />
                  </div>
                  <div>
                    <label className={labelClass}>CTA Path / URL</label>
                    <input value={tplCtaPath} onChange={(e) => setTplCtaPath(e.target.value)} className={inputClass} disabled={!canEditConfig} />
                  </div>
                </div>
                <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={editingEntry.mandatory ? true : tplActive}
                    disabled={editingEntry.mandatory || !canEditConfig}
                    onChange={(e) => setTplActive(e.target.checked)}
                    className="w-4 h-4 accent-[#00D98B]"
                  />
                  {editingEntry.mandatory
                    ? 'Mandatory notification (locked active)'
                    : 'Active (send automatically when event occurs)'}
                </label>
                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button type="button" onClick={() => void handlePreviewTemplate()} className={secondaryBtnClass}>
                    <Eye className="w-4 h-4" /> Preview Safely
                  </button>
                  {canEditConfig && (
                    <button type="button" disabled={savingTpl} onClick={() => void handleSaveTemplate()} className={primaryBtnClass}>
                      <Save className="w-4 h-4" /> {savingTpl ? 'Saving...' : 'Save Template'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={sendingTest}
                    onClick={() => void handleSendTest(editingEntry.eventType)}
                    className={secondaryBtnClass}
                  >
                    <Send className="w-4 h-4" /> Test to My Email
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#F8FAFC]">Sandboxed Preview</p>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('html')}
                      className={`cursor-pointer ${previewMode === 'html' ? 'text-[#00D98B] font-semibold' : 'text-[#94A3B8]'}`}
                    >
                      HTML
                    </button>
                    <span className="text-[#475569]">·</span>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('text')}
                      className={`cursor-pointer ${previewMode === 'text' ? 'text-[#00D98B] font-semibold' : 'text-[#94A3B8]'}`}
                    >
                      Plain Text
                    </button>
                  </div>
                </div>
                {previewData ? (
                  previewMode === 'html' ? (
                    <iframe
                      title="Email Template Safe Preview"
                      sandbox=""
                      srcDoc={previewData.html}
                      className="w-full h-[420px] rounded-xl border border-white/[0.08] bg-[#050A12]"
                    />
                  ) : (
                    <pre className="w-full h-[420px] overflow-auto rounded-xl border border-white/[0.08] bg-[#080F1B] p-4 text-xs text-[#CBD5E1] whitespace-pre-wrap font-mono">
                      {previewData.text}
                    </pre>
                  )
                ) : (
                  <div className="h-[420px] rounded-xl border border-dashed border-white/[0.12] bg-[#080F1B] flex items-center justify-center p-6 text-center text-xs text-[#94A3B8]">
                    Click "Preview Safely" to render this template inside a sandboxed frame with escaped sample variables.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
