import React, { useEffect, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { ImagePlus, Save } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { ApplicationPortalSettings } from '../../lib/types';
import { uploadBrandingMedia } from '../../lib/storageService';
import { logAuditEvent } from '../../lib/firestoreService';
import {
  PageHeader,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function AdminPortalSettings() {
  const { firebaseUser } = useAuth();
  const { portalSettings, refreshSettings, pushToast } = usePlatform();
  const [form, setForm] = useState<ApplicationPortalSettings>(portalSettings);
  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<string | null>(null);

  useEffect(() => {
    setForm(portalSettings);
  }, [portalSettings]);

  const handleUpload = async (
    kind: 'logo' | 'favicon' | 'background' | 'dashboard_wallpaper',
    file?: File | null
  ) => {
    if (!file) return;
    setUploadingKind(kind);
    try {
      const url = await uploadBrandingMedia(file, kind);
      setForm((prev) => ({
        ...prev,
        logoUrl: kind === 'logo' ? url : prev.logoUrl,
        faviconUrl: kind === 'favicon' ? url : prev.faviconUrl,
        homepageBackgroundUrl: kind === 'background' ? url : prev.homepageBackgroundUrl,
        dashboardWallpaperUrl: kind === 'dashboard_wallpaper' ? url : prev.dashboardWallpaperUrl,
      }));
      pushToast(`${kind.replace(/_/g, ' ')} uploaded to Firebase Storage. Save to publish.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'platformSettings', 'portal'), {
        ...form,
        activationFeeKes: Number(form.activationFeeKes) || 50,
        withdrawalChargePercent: Number(form.withdrawalChargePercent) || 25,
        platformCommissionPercent: Number(form.platformCommissionPercent) || 10,
        adminReviewWindowMinutes: Number(form.adminReviewWindowMinutes) || 90,
        updatedAt: now,
        updatedBy: firebaseUser?.uid || '',
      });
      await logAuditEvent({
        action: 'portal_settings_updated',
        targetType: 'platformSettings',
        targetId: 'portal',
        details: `Updated portal toggles, branding, and ${form.adminReviewWindowMinutes}-min review window`,
      });
      await refreshSettings();
      pushToast('Application portal & branding settings published live.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Portal Controls & Brand Manager"
        subtitle="Manage registration toggles, commission rules, 90-minute review window, announcements, WhatsApp support, and Firebase Storage brand assets."
      />

      <form onSubmit={handleSave} className="space-y-6">
        {/* Application & Registration Toggles */}
        <section className="glass-panel rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="tp-card-title text-[#F8FAFC]">Application Portal Controls</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(
              [
                { key: 'registrationOpen', label: 'Public Registration Open' },
                { key: 'clientApplicationsOpen', label: 'Client Applications Open' },
                { key: 'workerApplicationsOpen', label: 'Worker Applications Open' },
                { key: 'agentApplicationsOpen', label: 'Agent Applications Open' },
                { key: 'activationRequired', label: 'Require KSh 50 Activation' },
                { key: 'announcementEnabled', label: 'Show Global Announcement Bar' },
              ] as const
            ).map((toggle) => (
              <label
                key={toggle.key}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#070E1A] border border-white/[0.08] px-4 py-3 text-sm text-[#E2E8F0] cursor-pointer"
              >
                <span>{toggle.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(form[toggle.key])}
                  onChange={(e) => setForm((prev) => ({ ...prev, [toggle.key]: e.target.checked }))}
                  className="accent-[#00D98B] w-4 h-4"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            <div>
              <label className={labelClass}>Activation fee (KES)</label>
              <input
                type="number"
                value={form.activationFeeKes}
                onChange={(e) => setForm((prev) => ({ ...prev, activationFeeKes: Number(e.target.value) }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Withdrawal deduction (%)</label>
              <input
                type="number"
                value={form.withdrawalChargePercent}
                onChange={(e) => setForm((prev) => ({ ...prev, withdrawalChargePercent: Number(e.target.value) }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Platform commission (%)</label>
              <input
                type="number"
                value={form.platformCommissionPercent}
                onChange={(e) => setForm((prev) => ({ ...prev, platformCommissionPercent: Number(e.target.value) }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Review window (minutes)</label>
              <input
                type="number"
                value={form.adminReviewWindowMinutes}
                onChange={(e) => setForm((prev) => ({ ...prev, adminReviewWindowMinutes: Number(e.target.value) }))}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Identity, Colors & Announcements */}
        <section className="glass-panel rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="tp-card-title text-[#F8FAFC]">Brand Identity, Colors & Contact Info</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Website name</label>
              <input
                value={form.websiteName}
                onChange={(e) => setForm((prev) => ({ ...prev, websiteName: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Tagline</label>
              <input
                value={form.tagline}
                onChange={(e) => setForm((prev) => ({ ...prev, tagline: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Primary accent color</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={form.brandAccentPrimary}
                  onChange={(e) => setForm((prev) => ({ ...prev, brandAccentPrimary: e.target.value }))}
                  className="h-10 w-12 rounded-lg bg-[#070E1A] border border-white/10 p-1 cursor-pointer"
                />
                <input
                  value={form.brandAccentPrimary}
                  onChange={(e) => setForm((prev) => ({ ...prev, brandAccentPrimary: e.target.value }))}
                  className={`${inputClass} flex-1`}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Secondary accent color</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={form.brandAccentSecondary}
                  onChange={(e) => setForm((prev) => ({ ...prev, brandAccentSecondary: e.target.value }))}
                  className="h-10 w-12 rounded-lg bg-[#070E1A] border border-white/10 p-1 cursor-pointer"
                />
                <input
                  value={form.brandAccentSecondary}
                  onChange={(e) => setForm((prev) => ({ ...prev, brandAccentSecondary: e.target.value }))}
                  className={`${inputClass} flex-1`}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Support email</label>
              <input
                value={form.supportEmail}
                onChange={(e) => setForm((prev) => ({ ...prev, supportEmail: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>WhatsApp support number</label>
              <input
                value={form.whatsappSupportNumber}
                onChange={(e) => setForm((prev) => ({ ...prev, whatsappSupportNumber: e.target.value }))}
                placeholder="+254 7XX XXX XXX"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Global announcement banner text</label>
            <input
              value={form.announcementText}
              onChange={(e) => setForm((prev) => ({ ...prev, announcementText: e.target.value }))}
              placeholder="Important platform notice displayed across public pages..."
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Footer notice</label>
            <input
              value={form.footerNote}
              onChange={(e) => setForm((prev) => ({ ...prev, footerNote: e.target.value }))}
              className={inputClass}
            />
          </div>
        </section>

        {/* Firebase Storage Asset Uploads */}
        <section className="glass-panel rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="tp-card-title text-[#F8FAFC]">Brand Media Assets (Firebase Storage)</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(
              [
                { kind: 'logo', label: 'Platform Logo', value: form.logoUrl },
                { kind: 'favicon', label: 'Website Favicon', value: form.faviconUrl },
                { kind: 'background', label: 'Homepage Background Image', value: form.homepageBackgroundUrl },
                { kind: 'dashboard_wallpaper', label: 'Dashboard Wallpaper', value: form.dashboardWallpaperUrl },
              ] as const
            ).map((asset) => (
              <div key={asset.kind} className="rounded-xl bg-[#070E1A] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#F8FAFC]">{asset.label}</p>
                  <label className={`${secondaryBtnClass} cursor-pointer text-xs`}>
                    <ImagePlus className="w-3.5 h-3.5" />
                    {uploadingKind === asset.kind ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept={asset.kind === 'favicon' ? 'image/*,.ico' : 'image/*'}
                      className="hidden"
                      onChange={(e) => void handleUpload(asset.kind, e.target.files?.[0])}
                    />
                  </label>
                </div>
                {asset.value ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={asset.value}
                      alt={asset.label}
                      className="h-12 w-16 rounded-lg object-cover border border-white/10"
                    />
                    <p className="text-[11px] text-[#94A3B8] truncate flex-1">{asset.value}</p>
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">Using default asset</p>
                )}
              </div>
            ))}
          </div>
        </section>

        <button type="submit" disabled={saving} className={primaryBtnClass}>
          <Save className="w-4 h-4" />
          {saving ? 'Saving & publishing...' : 'Publish Portal & Brand Settings'}
        </button>
      </form>
    </div>
  );
}
