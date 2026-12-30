import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { UploadCloud } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { uploadBrandingMedia } from '../../lib/storageService';
import { logAuditEvent } from '../../lib/firestoreService';
import { LegalSettings, PlatformSettings, Testimonial } from '../../lib/types';
import { PageHeader, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function AdminSettings() {
  const { isSuperAdmin, effectiveRole } = useAuth();
  const { settings, legal, refreshSettings, pushToast } = usePlatform();

  const [tab, setTab] = useState<'general' | 'legal' | 'testimonials'>('general');
  const [form, setForm] = useState<PlatformSettings>(settings);
  const [legalForm, setLegalForm] = useState<LegalSettings>(legal);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    setLegalForm(legal);
  }, [legal]);

  useEffect(() => {
    if (tab !== 'testimonials') return;
    void getDocs(collection(db, 'testimonials')).then((snap) => {
      setTestimonials(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Testimonial, 'id'>) })));
    });
  }, [tab]);

  const handleUploadBrand = async (kind: 'logo' | 'background', file: File | undefined) => {
    if (!file || !isSuperAdmin) return;
    setBusy(true);
    try {
      const url = await uploadBrandingMedia(file, kind);
      setForm((prev) => ({
        ...prev,
        ...(kind === 'logo' ? { logoUrl: url } : { backgroundUrl: url }),
      }));
      pushToast(`${kind === 'logo' ? 'Logo' : 'Background'} uploaded. Save Configuration to apply.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      pushToast('Only the Super Admin can modify platform configuration.', 'error');
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'platformSettings', 'public'), { ...form, updatedAt: now });
      await logAuditEvent({
        action: 'platform_settings_updated',
        targetType: 'platformSettings',
        targetId: 'public',
        details: `Currency=${form.currency}, manualApproval=${form.manualApprovalRequired}`,
        actorRole: effectiveRole,
      });
      await refreshSettings();
      pushToast('Platform configuration saved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLegal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'platformSettings', 'legal'), {
        ...legalForm,
        updatedAt: new Date().toISOString(),
      });
      await logAuditEvent({
        action: 'legal_policies_updated',
        targetType: 'platformSettings',
        targetId: 'legal',
        details: 'Updated public legal pages',
        actorRole: effectiveRole,
      });
      await refreshSettings();
      pushToast('Legal policies updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save policies.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <PageHeader
        title="Platform Configuration"
        subtitle="Manage branding, logo and background uploads, currency, registration approval, withdrawal limits, referrals, legal pages, and testimonial approvals."
      />

      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {[
          { key: 'general', label: 'Branding & Limits' },
          { key: 'legal', label: 'Legal Pages' },
          { key: 'testimonials', label: 'Testimonials Moderation' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-4 py-2 rounded-xl text-sm font-medium cursor-pointer ${
              tab === t.key ? 'bg-[#00D98B]/15 text-[#00D98B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <form onSubmit={handleSaveGeneral} className="space-y-6">
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-5">
            <h2 className="text-base font-bold text-[#F8FAFC]">Brand Identity</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Website Name</label>
                <input value={form.siteName} onChange={(e) => setForm({ ...form, siteName: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Currency</label>
                <input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Slogan</label>
              <input value={form.slogan} onChange={(e) => setForm({ ...form, slogan: e.target.value })} className={inputClass} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Platform Logo (upload from device)</label>
                <label className={`${secondaryBtnClass} w-full`}>
                  <UploadCloud className="w-4 h-4" /> Upload Logo Image
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleUploadBrand('logo', e.target.files?.[0])} />
                </label>
                {form.logoUrl && <p className="text-[11px] text-[#00D98B] mt-1 truncate">Logo uploaded</p>}
              </div>
              <div>
                <label className={labelClass}>Website Background Image (upload from device)</label>
                <label className={`${secondaryBtnClass} w-full`}>
                  <UploadCloud className="w-4 h-4" /> Upload Background
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleUploadBrand('background', e.target.files?.[0])} />
                </label>
                {form.backgroundUrl && <p className="text-[11px] text-[#00D98B] mt-1 truncate">Background uploaded</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Support Email</label>
                <input value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Support Phone</label>
                <input value={form.supportPhone} onChange={(e) => setForm({ ...form, supportPhone: e.target.value })} className={inputClass} />
              </div>
            </div>
          </div>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#F8FAFC]">Availability & Controls</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#CBD5E1]">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={form.registrationEnabled} onChange={(e) => setForm({ ...form, registrationEnabled: e.target.checked })} className="accent-[#00D98B]" />
                Allow new client registrations
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={form.manualApprovalRequired} onChange={(e) => setForm({ ...form, manualApprovalRequired: e.target.checked })} className="accent-[#00D98B]" />
                Require manual admin approval
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={form.assignmentsEnabled} onChange={(e) => setForm({ ...form, assignmentsEnabled: e.target.checked })} className="accent-[#00D98B]" />
                Assignments marketplace enabled
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={form.videosEnabled} onChange={(e) => setForm({ ...form, videosEnabled: e.target.checked })} className="accent-[#00D98B]" />
                Video campaigns enabled
              </label>
            </div>
          </div>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#F8FAFC]">Withdrawals, Uploads & Referrals</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Min Withdrawal ({form.currency})</label>
                <input type="number" value={form.minWithdrawalAmount} onChange={(e) => setForm({ ...form, minWithdrawalAmount: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Max Withdrawal ({form.currency})</label>
                <input type="number" value={form.maxWithdrawalAmount} onChange={(e) => setForm({ ...form, maxWithdrawalAmount: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Withdrawal Fee ({form.currency})</label>
                <input type="number" value={form.withdrawalFee} onChange={(e) => setForm({ ...form, withdrawalFee: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Daily Limit ({form.currency})</label>
                <input type="number" value={form.dailyWithdrawalLimit} onChange={(e) => setForm({ ...form, dailyWithdrawalLimit: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Referral Commission ({form.currency})</label>
                <input type="number" value={form.referralCommission} onChange={(e) => setForm({ ...form, referralCommission: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Max File Upload (MB)</label>
                <input type="number" min="1" max="50" value={form.maxUploadSizeMb} onChange={(e) => setForm({ ...form, maxUploadSizeMb: Number(e.target.value) })} className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Withdrawal Processing Time Label</label>
              <input value={form.withdrawalProcessingTime} onChange={(e) => setForm({ ...form, withdrawalProcessingTime: e.target.value })} className={inputClass} />
            </div>
          </div>

          <button type="submit" disabled={busy || !isSuperAdmin} className={primaryBtnClass}>
            {busy ? 'Saving...' : 'Save Platform Configuration'}
          </button>
        </form>
      )}

      {tab === 'legal' && (
        <form onSubmit={handleSaveLegal} className="space-y-5">
          {(
            [
              { key: 'terms', label: 'Terms and Conditions' },
              { key: 'privacy', label: 'Privacy Policy' },
              { key: 'guidelines', label: 'Client Guidelines' },
              { key: 'assignmentPolicy', label: 'Assignment Policy' },
              { key: 'videoPolicy', label: 'Video Watching Policy' },
              { key: 'paymentPolicy', label: 'Payment and Withdrawal Policy' },
              { key: 'referralPolicy', label: 'Referral Policy' },
            ] as const
          ).map((docDef) => (
            <div key={docDef.key} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6">
              <label className={labelClass}>{docDef.label}</label>
              <textarea
                rows={6}
                value={legalForm[docDef.key] || ''}
                onChange={(e) => setLegalForm({ ...legalForm, [docDef.key]: e.target.value })}
                className={inputClass}
              />
            </div>
          ))}
          <button type="submit" disabled={busy || !isSuperAdmin} className={primaryBtnClass}>
            {busy ? 'Saving...' : 'Save All Legal Policies'}
          </button>
        </form>
      )}

      {tab === 'testimonials' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06]">
          {testimonials.length === 0 ? (
            <p className="p-8 text-sm text-[#94A3B8]">No client testimonials submitted yet. Moderate public Client Reviews from the Client Reviews page.</p>
          ) : (
            testimonials.map((t) => (
              <div key={t.id} className="p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-[#CBD5E1]">“{t.quote}”</p>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    {t.authorName} {t.institution ? `· ${t.institution}` : ''} ·{' '}
                    <span className={t.approved ? 'text-[#00D98B]' : 'text-amber-400'}>
                      {t.approved ? 'Published' : 'Pending Approval'}
                    </span>
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'testimonials', t.id), { approved: !t.approved });
                      setTestimonials((prev) => prev.map((x) => (x.id === t.id ? { ...x, approved: !t.approved } : x)));
                      pushToast('Testimonial visibility updated.', 'success');
                    }}
                    className={secondaryBtnClass}
                  >
                    {t.approved ? 'Unpublish' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'testimonials', t.id));
                      setTestimonials((prev) => prev.filter((x) => x.id !== t.id));
                    }}
                    className="text-xs text-rose-400 px-3 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
