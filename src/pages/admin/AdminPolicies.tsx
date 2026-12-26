import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, setDoc, writeBatch } from 'firebase/firestore';
import {
  Archive,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  History,
  Plus,
  Search,
  Send,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import {
  DEFAULT_PLATFORM_POLICIES,
  POLICY_CATEGORIES,
  POLICY_CATEGORY_MAP,
  loadAdminPolicies,
} from '../../lib/policies';
import { DEFAULT_LEGAL_REVIEW_NOTE, parsePolicyContent } from '../../lib/policyTypes';
import {
  PlatformPolicy,
  PolicyCategoryKey,
  PolicyStatus,
  PolicyVersionEntry,
} from '../../lib/types';
import { logAuditEvent } from '../../lib/firestoreService';
import { formatDate, formatDateTime } from '../../lib/constants';
import { sanitizeId } from '../../lib/validators';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

interface PolicyDraftForm {
  policyId: string;
  title: string;
  slug: string;
  category: PolicyCategoryKey;
  summary: string;
  content: string;
  version: string;
  status: PolicyStatus;
  effectiveDate: string;
  requiresReacceptance: boolean;
  legalReviewNote: string;
  revisionNote: string;
}

const EMPTY_FORM: PolicyDraftForm = {
  policyId: '',
  title: '',
  slug: '',
  category: 'general',
  summary: '',
  content: `1. Introduction\nDescribe the purpose of this policy.\n\n2. Scope of Application\nDefine who and which workflows this policy governs.\n\n3. Obligations and Conditions\nOutline clear rules, rights, and procedures.`,
  version: '1.0',
  status: 'draft',
  effectiveDate: new Date().toISOString().slice(0, 10),
  requiresReacceptance: false,
  legalReviewNote: DEFAULT_LEGAL_REVIEW_NOTE,
  revisionNote: '',
};

export function AdminPolicies() {
  const { firebaseUser, isAdmin, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();

  const [policies, setPolicies] = useState<PlatformPolicy[]>([]);
  const [storedSlugs, setStoredSlugs] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<PolicyCategoryKey | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PolicyStatus | 'all'>('all');

  // Editor modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingOriginal, setEditingOriginal] = useState<PlatformPolicy | null>(null);
  const [form, setForm] = useState<PolicyDraftForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Preview & Version History modals
  const [previewPolicy, setPreviewPolicy] = useState<{
    title: string;
    policyId: string;
    version: string;
    content: string;
    summary: string;
  } | null>(null);
  const [historyPolicy, setHistoryPolicy] = useState<PlatformPolicy | null>(null);

  const reload = async () => {
    setLoading(true);
    try {
      const result = await loadAdminPolicies();
      setPolicies(result.policies);
      setStoredSlugs(result.storedSlugs);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load policies.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return policies.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.policyId.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
      );
    });
  }, [policies, search, categoryFilter, statusFilter]);

  const unseededCount = useMemo(
    () => DEFAULT_PLATFORM_POLICIES.filter((b) => !storedSlugs.has(b.slug)).length,
    [storedSlugs]
  );

  const handleSeedAllDefaults = async () => {
    if (!isAdmin || !firebaseUser) return;
    setSeeding(true);
    try {
      const toSeed = DEFAULT_PLATFORM_POLICIES.filter((p) => !storedSlugs.has(p.slug));
      if (toSeed.length === 0) {
        pushToast('All 80 baseline policies are already stored in Firestore.', 'info');
        return;
      }
      const now = new Date().toISOString();
      // Batch in chunks of 40 for safe Firestore limits
      for (let i = 0; i < toSeed.length; i += 40) {
        const batch = writeBatch(db);
        const slice = toSeed.slice(i, i + 40);
        for (const p of slice) {
          const ref = doc(db, 'platformPolicies', p.slug);
          batch.set(ref, {
            policyId: p.policyId,
            title: p.title,
            slug: p.slug,
            category: p.category,
            summary: p.summary,
            content: p.content,
            version: p.version,
            status: 'published',
            effectiveDate: p.effectiveDate,
            lastUpdated: p.lastUpdated,
            relatedSlugs: p.relatedSlugs || [],
            requiresReacceptance: Boolean(p.requiresReacceptance),
            legalReviewNote: p.legalReviewNote || DEFAULT_LEGAL_REVIEW_NOTE,
            versionHistory: p.versionHistory || [],
            createdAt: now,
            updatedAt: now,
            createdBy: firebaseUser.uid,
            updatedBy: firebaseUser.uid,
          });
        }
        await batch.commit();
      }
      await logAuditEvent({
        action: 'policies_initialized',
        targetType: 'platformPolicies',
        targetId: 'bulk_seed',
        details: `Initialized ${toSeed.length} baseline legal policies in Firestore`,
        actorRole: effectiveRole,
      });
      pushToast(`Synced ${toSeed.length} policies into Firestore.`, 'success');
      await reload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not sync policies.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const openCreateModal = () => {
    setEditingOriginal(null);
    setForm({
      ...EMPTY_FORM,
      policyId: `TP-CUS-${String(policies.length + 1).padStart(3, '0')}`,
      effectiveDate: new Date().toISOString().slice(0, 10),
    });
    setEditorOpen(true);
  };

  const openEditModal = (policy: PlatformPolicy) => {
    setEditingOriginal(policy);
    setForm({
      policyId: policy.policyId,
      title: policy.title,
      slug: policy.slug,
      category: policy.category,
      summary: policy.summary,
      content: policy.content,
      version: policy.version,
      status: policy.status,
      effectiveDate: policy.effectiveDate.slice(0, 10),
      requiresReacceptance: Boolean(policy.requiresReacceptance),
      legalReviewNote: policy.legalReviewNote || DEFAULT_LEGAL_REVIEW_NOTE,
      revisionNote: '',
    });
    setEditorOpen(true);
  };

  const handleSavePolicy = async (targetStatus?: PolicyStatus) => {
    if (!isAdmin || !firebaseUser) {
      pushToast('Only authorised administrators can manage policies.', 'error');
      return;
    }
    const cleanTitle = form.title.trim();
    const cleanSlug = sanitizeId(
      (form.slug.trim() || cleanTitle)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    );
    if (!cleanTitle || !cleanSlug || !form.policyId.trim() || !form.content.trim()) {
      pushToast('Policy ID, title, slug, and content are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const finalStatus = targetStatus || form.status;

      const prevHistory: PolicyVersionEntry[] = editingOriginal?.versionHistory
        ? [...editingOriginal.versionHistory]
        : [];
      const newEntry: PolicyVersionEntry = {
        version: form.version.trim() || '1.0',
        updatedAt: now,
        updatedBy: firebaseUser.email || firebaseUser.uid,
        note: form.revisionNote.trim() || `Saved with status ${finalStatus}`,
        content: form.content.trim(),
      };
      const nextHistory = [newEntry, ...prevHistory].slice(0, 25);

      await setDoc(doc(db, 'platformPolicies', cleanSlug), {
        policyId: form.policyId.trim().slice(0, 40),
        title: cleanTitle.slice(0, 200),
        slug: cleanSlug,
        category: form.category,
        summary: form.summary.trim().slice(0, 600),
        content: form.content.trim().slice(0, 60000),
        version: (form.version.trim() || '1.0').slice(0, 24),
        status: finalStatus,
        effectiveDate: form.effectiveDate || today,
        lastUpdated: today,
        relatedSlugs: editingOriginal?.relatedSlugs || [],
        requiresReacceptance: form.requiresReacceptance,
        legalReviewNote: form.legalReviewNote.trim().slice(0, 600),
        versionHistory: nextHistory,
        createdAt: editingOriginal?.createdAt || now,
        updatedAt: now,
        createdBy: editingOriginal?.createdBy || firebaseUser.uid,
        updatedBy: firebaseUser.uid,
      });

      await logAuditEvent({
        action: editingOriginal ? 'policy_updated' : 'policy_created',
        targetType: 'platformPolicies',
        targetId: cleanSlug,
        details: `${form.policyId} v${form.version} (${finalStatus}) — ${form.revisionNote.trim() || cleanTitle}`,
        actorRole: effectiveRole,
      });

      pushToast(`Policy saved (${finalStatus}).`, 'success');
      setEditorOpen(false);
      await reload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save policy.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const quickUpdateStatus = async (policy: PlatformPolicy, nextStatus: PolicyStatus) => {
    if (!isAdmin || !firebaseUser) return;
    try {
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      await setDoc(doc(db, 'platformPolicies', policy.slug), {
        policyId: policy.policyId,
        title: policy.title,
        slug: policy.slug,
        category: policy.category,
        summary: policy.summary,
        content: policy.content,
        version: policy.version,
        status: nextStatus,
        effectiveDate: policy.effectiveDate,
        lastUpdated: today,
        relatedSlugs: policy.relatedSlugs || [],
        requiresReacceptance: Boolean(policy.requiresReacceptance),
        legalReviewNote: policy.legalReviewNote || DEFAULT_LEGAL_REVIEW_NOTE,
        versionHistory: [
          {
            version: policy.version,
            updatedAt: now,
            updatedBy: firebaseUser.email || firebaseUser.uid,
            note: `Status changed to ${nextStatus}`,
            content: policy.content,
          },
          ...(policy.versionHistory || []),
        ].slice(0, 25),
        createdAt: policy.createdAt || now,
        updatedAt: now,
        createdBy: policy.createdBy || firebaseUser.uid,
        updatedBy: firebaseUser.uid,
      });
      await logAuditEvent({
        action: `policy_${nextStatus}`,
        targetType: 'platformPolicies',
        targetId: policy.slug,
        details: `${policy.policyId} moved to ${nextStatus}`,
        actorRole: effectiveRole,
      });
      pushToast(`${policy.policyId} updated to ${nextStatus}.`, 'success');
      await reload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update policy status.', 'error');
    }
  };

  return (
    <div className="space-y-7">
      <PageHeader
        title="Legal & Policies Management"
        subtitle="Create, edit, draft, preview, publish, archive, and version all platform legal policies stored in Firestore."
        action={
          <div className="flex flex-wrap gap-2.5">
            {unseededCount > 0 && (
              <button
                type="button"
                onClick={() => void handleSeedAllDefaults()}
                disabled={seeding}
                className={secondaryBtnClass}
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Syncing...' : `Sync ${unseededCount} Baseline to DB`}
              </button>
            )}
            <button type="button" onClick={openCreateModal} className={primaryBtnClass}>
              <Plus className="w-4 h-4" />
              New Policy
            </button>
          </div>
        }
      />

      {/* Search & Filters */}
      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Policy ID, title, or slug..."
            className={`${inputClass} pl-10`}
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as PolicyCategoryKey | 'all')}
            className={inputClass}
          >
            <option value="all">All Categories</option>
            {POLICY_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.code}. {c.shortLabel}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PolicyStatus | 'all')}
            className={inputClass}
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Policies Table */}
      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <p className="text-sm font-bold text-[#F8FAFC]">
            Platform Policies ({filtered.length} shown)
          </p>
          <Link
            to="/legal"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:underline"
          >
            View Public Directory
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="p-6">
            <LoadingRows rows={5} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching policies"
              description="Adjust your filters or create a new policy document."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Policy ID</th>
                  <th className="px-5 py-3 font-medium">Title & Category</th>
                  <th className="px-5 py-3 font-medium">Version</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Updated</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((p) => {
                  const cat = POLICY_CATEGORY_MAP[p.category];
                  const isStored = storedSlugs.has(p.slug);
                  return (
                    <tr key={p.slug} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 font-mono text-[#38BDF8] whitespace-nowrap">
                        {p.policyId}
                        {!isStored && (
                          <span className="block text-[10px] font-sans text-[#64748B]">
                            Baseline
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#F8FAFC]">{p.title}</p>
                        <p className="text-[#94A3B8] mt-0.5">
                          {cat?.code}. {cat?.shortLabel}
                          {p.requiresReacceptance && (
                            <span className="ml-2 text-amber-300">· Reacceptance</span>
                          )}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-[#CBD5E1] whitespace-nowrap">
                        v{p.version}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <StatusText status={p.status === 'published' ? 'active' : p.status} />
                      </td>
                      <td className="px-5 py-3.5 text-[#94A3B8] whitespace-nowrap">
                        {formatDate(p.lastUpdated)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPolicy({
                                title: p.title,
                                policyId: p.policyId,
                                version: p.version,
                                summary: p.summary,
                                content: p.content,
                              })
                            }
                            className="text-[#94A3B8] hover:text-white cursor-pointer"
                            title="Preview"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryPolicy(p)}
                            className="text-[#94A3B8] hover:text-[#C4B5FD] cursor-pointer"
                            title="Version history"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="inline-flex items-center gap-1 text-[#38BDF8] hover:text-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          {p.status !== 'published' ? (
                            <button
                              type="button"
                              onClick={() => void quickUpdateStatus(p, 'published')}
                              className="inline-flex items-center gap-1 text-[#00D98B] hover:text-white cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Publish
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void quickUpdateStatus(p, 'archived')}
                              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 cursor-pointer"
                              title="Archive policy"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingOriginal ? `Edit ${editingOriginal.policyId}` : 'Create New Policy'}
        subtitle="Use numbered headings (e.g. '1. Introduction') and blank lines between sections for automatic Table of Contents generation."
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Policy ID</label>
              <input
                value={form.policyId}
                onChange={(e) => setForm({ ...form, policyId: e.target.value })}
                placeholder="TP-GEN-001"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Version</label>
              <input
                value={form.version}
                onChange={(e) => setForm({ ...form, version: e.target.value })}
                placeholder="1.1"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Effective Date</label>
              <input
                type="date"
                value={form.effectiveDate}
                onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Official Title</label>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>URL Slug</label>
              <input
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                disabled={Boolean(editingOriginal)}
                placeholder="my-policy-slug"
                className={`${inputClass} ${editingOriginal ? 'opacity-65 cursor-not-allowed' : ''}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Category</label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as PolicyCategoryKey })
                }
                className={inputClass}
              >
                {POLICY_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.code}. {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Publication Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as PolicyStatus })}
                className={inputClass}
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass}>Summary (displayed on directory cards)</label>
            <textarea
              rows={2}
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Policy Content</label>
            <textarea
              rows={12}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className={`${inputClass} font-mono text-xs leading-relaxed`}
            />
          </div>

          <div>
            <label className={labelClass}>Revision Note (saved to version history & audit log)</label>
            <input
              value={form.revisionNote}
              onChange={(e) => setForm({ ...form, revisionNote: e.target.value })}
              placeholder="e.g. Clarified withdrawal verification requirements"
              className={inputClass}
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={form.requiresReacceptance}
              onChange={(e) => setForm({ ...form, requiresReacceptance: e.target.checked })}
              className="mt-0.5 accent-[#00D98B]"
            />
            <span>
              Prompt students to explicitly review and accept this version before continuing (use for material changes).
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() =>
                setPreviewPolicy({
                  title: form.title || 'Untitled Policy',
                  policyId: form.policyId || 'PREVIEW',
                  version: form.version || '1.0',
                  summary: form.summary,
                  content: form.content,
                })
              }
              className={secondaryBtnClass}
            >
              <Eye className="w-4 h-4" />
              Preview
            </button>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSavePolicy('draft')}
                className={secondaryBtnClass}
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSavePolicy('published')}
                className={primaryBtnClass}
              >
                {saving ? 'Saving...' : 'Save & Publish'}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewPolicy)}
        onClose={() => setPreviewPolicy(null)}
        title={previewPolicy ? `${previewPolicy.title} (${previewPolicy.policyId})` : ''}
        subtitle={previewPolicy ? `Preview · Version ${previewPolicy.version}` : ''}
        maxWidth="max-w-3xl"
      >
        {previewPolicy && (
          <div className="space-y-6">
            {previewPolicy.summary && (
              <p className="text-sm text-[#94A3B8] italic">{previewPolicy.summary}</p>
            )}
            {parsePolicyContent(previewPolicy.content).map((sec) => (
              <div key={sec.id} className="space-y-2">
                <h3 className="text-base font-bold text-[#F8FAFC]">
                  {sec.number}. {sec.heading}
                </h3>
                {sec.paragraphs.map((p, i) => (
                  <p key={i} className="text-xs leading-relaxed text-[#CBD5E1]">
                    {p}
                  </p>
                ))}
                {sec.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-xs text-[#CBD5E1]">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Version History Modal */}
      <Modal
        open={Boolean(historyPolicy)}
        onClose={() => setHistoryPolicy(null)}
        title={historyPolicy ? `Version History — ${historyPolicy.policyId}` : ''}
        subtitle={historyPolicy?.title}
        maxWidth="max-w-2xl"
      >
        {historyPolicy && (
          <div className="space-y-3">
            {(historyPolicy.versionHistory || []).length === 0 ? (
              <p className="text-xs text-[#94A3B8]">No prior version history recorded yet.</p>
            ) : (
              (historyPolicy.versionHistory || []).map((entry, idx) => (
                <div
                  key={`${entry.version}-${idx}`}
                  className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#00D98B]">
                      Version {entry.version}
                    </span>
                    <span className="text-[#64748B]">{formatDateTime(entry.updatedAt)}</span>
                  </div>
                  <p className="text-xs text-[#CBD5E1]">{entry.note || 'Updated policy document'}</p>
                  <p className="text-[11px] text-[#64748B]">By: {entry.updatedBy}</p>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
