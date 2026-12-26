import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  Copy,
  Edit3,
  Lock,
  Mail,
  MessageCircle,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { ROLE_LABELS, STAFF_ROLE_OPTIONS, formatDate, formatMoney } from '../../lib/constants';
import {
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  PermissionKey,
  ROLE_DESCRIPTIONS,
  generateInviteToken,
  getDefaultRolePermissions,
  resolveEffectivePermissions,
} from '../../lib/permissions';
import { StaffInvitation, StaffProfile, StaffRole, UserRecord } from '../../lib/types';
import { logAuditEvent } from '../../lib/firestoreService';
import {
  EmptyState,
  LoadingRows,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

const EXPIRATION_OPTIONS = [
  { days: 1, label: '1 day' },
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
];

const RESTRICTED_GOVERNANCE_KEYS: PermissionKey[] = ['manage_staff', 'manage_policies', 'manage_settings'];

function GroupedPermissionsPicker({
  role,
  selected,
  onToggle,
  onSelectAllGroup,
}: {
  role: StaffRole;
  selected: PermissionKey[];
  onToggle: (key: PermissionKey) => void;
  onSelectAllGroup: (keys: PermissionKey[], enable: boolean) => void;
}) {
  const isSuper = role === 'super_admin';
  const hasDelegatedGovernance =
    !isSuper && RESTRICTED_GOVERNANCE_KEYS.some((k) => selected.includes(k));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-[#94A3B8]">
          Granular Permissions (
          {isSuper
            ? `All ${ALL_PERMISSIONS.length} permissions granted`
            : `${selected.length} of ${ALL_PERMISSIONS.length} selected`}
          )
        </p>
      </div>

      {hasDelegatedGovernance && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            You have delegated restricted governance permissions (Staff Management, Legal Policies, or Platform Settings) to a non-Super-Admin account. Verify this individual is fully authorized.
          </span>
        </div>
      )}

      <div className="space-y-4">
        {PERMISSION_GROUPS.map((group) => {
          const perms = ALL_PERMISSIONS.filter((p) => p.group === group);
          const groupKeys = perms.map((p) => p.key);
          const allChecked = isSuper || groupKeys.every((k) => selected.includes(k));

          return (
            <div
              key={group}
              className="rounded-xl bg-[#080F1B]/80 border border-white/[0.07] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-semibold text-[#F8FAFC]">{group}</h4>
                  {group === 'Restricted Governance' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-300">
                      <Lock className="w-3 h-3" />
                      Super Admin Controlled
                    </span>
                  )}
                </div>
                {!isSuper && (
                  <button
                    type="button"
                    onClick={() => onSelectAllGroup(groupKeys, !allChecked)}
                    className="text-[11px] text-[#38BDF8] hover:underline cursor-pointer"
                  >
                    {allChecked ? 'Clear group' : 'Select group'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {perms.map((perm) => {
                  const checked = isSuper || selected.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                        isSuper ? 'cursor-default opacity-85' : 'cursor-pointer'
                      } ${
                        checked
                          ? perm.restricted
                            ? 'bg-amber-500/8 border-amber-500/30 text-[#F8FAFC]'
                            : 'bg-[#00D98B]/8 border-[#00D98B]/30 text-[#F8FAFC]'
                          : 'bg-[#0D1726]/60 border-white/[0.06] text-[#94A3B8]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isSuper}
                        onChange={() => onToggle(perm.key)}
                        className="mt-0.5 accent-[#00D98B]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium leading-tight">{perm.label}</span>
                          {perm.restricted && (
                            <span className="text-[10px] text-amber-300/90 font-medium">Restricted</span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">{perm.description}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminStaff() {
  const { firebaseUser, isSuperAdmin, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();

  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [invites, setInvites] = useState<StaffInvitation[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>('assignment_reviewer');
  const [invitePerms, setInvitePerms] = useState<PermissionKey[]>(
    getDefaultRolePermissions('assignment_reviewer')
  );
  const [inviteApprovalLimit, setInviteApprovalLimit] = useState('');
  const [expiryDays, setExpiryDays] = useState(7);
  const [customExpiryDate, setCustomExpiryDate] = useState('');
  const [busy, setBusy] = useState(false);

  // Edit active staff modal state
  const [editingStaff, setEditingStaff] = useState<StaffProfile | null>(null);
  const [editRole, setEditRole] = useState<StaffRole>('assignment_reviewer');
  const [editPerms, setEditPerms] = useState<PermissionKey[]>([]);
  const [editApprovalLimit, setEditApprovalLimit] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  const load = async () => {
    try {
      const [sSnap, iSnap, uSnap] = await Promise.all([
        getDocs(collection(db, 'staffProfiles')),
        getDocs(collection(db, 'staffInvitations')),
        getDocs(collection(db, 'users')),
      ]);
      setStaff(sSnap.docs.map((d) => d.data() as StaffProfile));
      setInvites(
        iSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffInvitation, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
      setUsers(uSnap.docs.map((d) => d.data() as UserRecord));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRoleChange = (nextRole: StaffRole) => {
    setInviteRole(nextRole);
    setInvitePerms(getDefaultRolePermissions(nextRole));
  };

  const togglePerm = (
    list: PermissionKey[],
    setter: (next: PermissionKey[]) => void,
    key: PermissionKey
  ) => {
    if (list.includes(key)) {
      setter(list.filter((k) => k !== key));
    } else {
      setter([...list, key]);
    }
  };

  const setGroupPerms = (
    list: PermissionKey[],
    setter: (next: PermissionKey[]) => void,
    keys: PermissionKey[],
    enable: boolean
  ) => {
    if (enable) {
      setter(Array.from(new Set([...list, ...keys])));
    } else {
      setter(list.filter((k) => !keys.includes(k)));
    }
  };

  const parseLimit = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0) return null;
    return Number(num.toFixed(2));
  };

  const computeExpiryDate = (): Date => {
    if (customExpiryDate) {
      const parsed = new Date(`${customExpiryDate}T23:59:59`);
      if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > Date.now()) {
        return parsed;
      }
    }
    return new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);
  };

  const getInviteUrl = (inv: StaffInvitation) => {
    const tokenKey = inv.token || inv.id;
    return `${window.location.origin}/staff-invitation/${encodeURIComponent(tokenKey)}`;
  };

  const handleAssignStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || !firebaseUser) {
      pushToast('Only the Super Admin can invite or promote staff members.', 'error');
      return;
    }
    setBusy(true);
    try {
      const cleanEmail = inviteEmail.trim().toLowerCase();
      const cleanName = inviteName.trim().slice(0, 120);
      const now = new Date().toISOString();
      const existingUser = users.find((u) => u.email.toLowerCase() === cleanEmail);
      const parsedLimit = inviteRole === 'super_admin' ? null : parseLimit(inviteApprovalLimit);
      const finalPerms =
        inviteRole === 'super_admin' ? ALL_PERMISSIONS.map((p) => p.key) : invitePerms;

      if (existingUser) {
        await setDoc(doc(db, 'staffProfiles', existingUser.uid), {
          uid: existingUser.uid,
          email: existingUser.email,
          fullName: cleanName || existingUser.fullName,
          role: inviteRole,
          permissions: finalPerms,
          ...(parsedLimit !== null ? { paymentApprovalLimit: parsedLimit } : {}),
          active: true,
          invitedBy: firebaseUser.uid,
          createdAt: now,
          updatedAt: now,
        });
        await updateDoc(doc(db, 'users', existingUser.uid), {
          role: inviteRole,
          permissions: finalPerms,
          invitedBy: firebaseUser.uid,
          accountStatus: 'active',
          updatedAt: now,
        });
        await logAuditEvent({
          action: 'staff_role_assigned',
          targetType: 'staffProfiles',
          targetId: existingUser.uid,
          details: `Assigned ${inviteRole} (${finalPerms.length} perms${parsedLimit !== null ? `, limit=$${parsedLimit}` : ''}) to ${existingUser.email}`,
          actorRole: effectiveRole,
        });
        pushToast(`Assigned ${ROLE_LABELS[inviteRole]} role to ${existingUser.email}.`, 'success');
      } else {
        const token = generateInviteToken();
        const expiresAtDate = computeExpiryDate();
        await setDoc(doc(db, 'staffInvitations', token), {
          email: cleanEmail,
          fullName: cleanName,
          role: inviteRole,
          permissions: finalPerms,
          ...(parsedLimit !== null ? { paymentApprovalLimit: parsedLimit } : {}),
          token,
          expiresAt: expiresAtDate.toISOString(),
          expiresAtMs: expiresAtDate.getTime(),
          status: 'pending',
          invitedBy: firebaseUser.uid,
          createdAt: now,
        });
        await logAuditEvent({
          action: 'staff_invitation_created',
          targetType: 'staffInvitations',
          targetId: token,
          details: `Invited ${cleanEmail} as ${inviteRole} (${finalPerms.length} perms${parsedLimit !== null ? `, limit=$${parsedLimit}` : ''})`,
          actorRole: effectiveRole,
        });
        pushToast('Secure staff invitation created. Copy or share the link below.', 'success');
      }
      setInviteEmail('');
      setInviteName('');
      setInviteApprovalLimit('');
      setCustomExpiryDate('');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save staff member.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const copyInviteLink = async (inv: StaffInvitation) => {
    const url = getInviteUrl(inv);
    try {
      await navigator.clipboard.writeText(url);
      pushToast('Staff invitation link copied to clipboard.', 'success');
    } catch {
      pushToast('Could not copy automatically. Please copy the link manually.', 'error');
    }
  };

  const handleExtendInvite = async (inv: StaffInvitation) => {
    if (!isSuperAdmin) return;
    try {
      const now = new Date().toISOString();
      const nextExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await updateDoc(doc(db, 'staffInvitations', inv.id), {
        expiresAt: nextExpiry.toISOString(),
        expiresAtMs: nextExpiry.getTime(),
        resentAt: now,
      });
      await logAuditEvent({
        action: 'staff_invitation_resent',
        targetType: 'staffInvitations',
        targetId: inv.id,
        details: `Extended invitation expiry for ${inv.email} by 7 days`,
        actorRole: effectiveRole,
      });
      pushToast(`Extended invitation for ${inv.email} by 7 days.`, 'success');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to extend invitation.', 'error');
    }
  };

  const handleRevokeInvite = async (inv: StaffInvitation) => {
    if (!isSuperAdmin) return;
    try {
      await updateDoc(doc(db, 'staffInvitations', inv.id), {
        status: 'revoked',
      });
      await logAuditEvent({
        action: 'staff_invitation_revoked',
        targetType: 'staffInvitations',
        targetId: inv.id,
        details: `Revoked invitation for ${inv.email}`,
        actorRole: effectiveRole,
      });
      pushToast(`Revoked invitation for ${inv.email}.`, 'info');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to revoke invitation.', 'error');
    }
  };

  const openEditStaff = (sp: StaffProfile) => {
    if (sp.role === 'super_admin') return;
    setEditingStaff(sp);
    setEditRole(sp.role);
    setEditPerms(resolveEffectivePermissions(sp.role, sp.permissions));
    setEditApprovalLimit(
      typeof sp.paymentApprovalLimit === 'number' && sp.paymentApprovalLimit > 0
        ? String(sp.paymentApprovalLimit)
        : ''
    );
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || !editingStaff) return;
    setEditBusy(true);
    try {
      const now = new Date().toISOString();
      const finalPerms =
        editRole === 'super_admin' ? ALL_PERMISSIONS.map((p) => p.key) : editPerms;
      const parsedLimit = editRole === 'super_admin' ? 0 : parseLimit(editApprovalLimit) ?? 0;

      await updateDoc(doc(db, 'staffProfiles', editingStaff.uid), {
        role: editRole,
        permissions: finalPerms,
        paymentApprovalLimit: parsedLimit,
        updatedAt: now,
      });
      await updateDoc(doc(db, 'users', editingStaff.uid), {
        role: editRole,
        permissions: finalPerms,
        updatedAt: now,
      });
      await logAuditEvent({
        action: 'staff_permissions_updated',
        targetType: 'staffProfiles',
        targetId: editingStaff.uid,
        details: `Updated ${editingStaff.email} to ${editRole} (${finalPerms.length} perms, limit=$${parsedLimit})`,
        actorRole: effectiveRole,
      });
      pushToast(`Updated role, permissions, and limits for ${editingStaff.email}.`, 'success');
      setEditingStaff(null);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update staff member.', 'error');
    } finally {
      setEditBusy(false);
    }
  };

  const toggleStaffActive = async (sp: StaffProfile) => {
    if (!isSuperAdmin) return;
    if (sp.role === 'super_admin') {
      pushToast('Super Admin profile cannot be deactivated here.', 'error');
      return;
    }
    try {
      await updateDoc(doc(db, 'staffProfiles', sp.uid), {
        active: !sp.active,
        updatedAt: new Date().toISOString(),
      });
      await logAuditEvent({
        action: sp.active ? 'staff_deactivated' : 'staff_reactivated',
        targetType: 'staffProfiles',
        targetId: sp.uid,
        details: sp.email,
        actorRole: effectiveRole,
      });
      pushToast(`Staff access ${sp.active ? 'revoked' : 'restored'}.`, 'info');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const pendingOrOtherInvites = invites.filter((i) => i.status !== 'accepted');
  const completedInvites = invites.filter((i) => i.status === 'accepted');

  return (
    <div className="space-y-8">
      <PageHeader
        title="Staff & Role Management"
        subtitle="Manage the 10-role staff hierarchy, 31 granular permissions across 6 groups, and USD payment approval limits. Staff sign in exclusively at /staff/login."
      />

      {isSuperAdmin && (
        <form
          onSubmit={handleAssignStaff}
          className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-bold text-[#F8FAFC]">
              Create Staff Invitation or Assign Role
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1">
              New email addresses receive a unique, expiring single-use link to /staff-invitation/:token. Existing accounts receive their verified role immediately.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Full Name</label>
              <input
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Jane Doe"
                className={inputClass}
                required
              />
            </div>
            <div>
              <label className={labelClass}>Email Address</label>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="staff@taskpay.com"
                className={inputClass}
                required
              />
            </div>
            <div>
              <label className={labelClass}>Assigned Role</label>
              <select
                value={inviteRole}
                onChange={(e) => handleRoleChange(e.target.value as StaffRole)}
                className={inputClass}
              >
                {STAFF_ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            {inviteRole !== 'super_admin' && (
              <div>
                <label className={labelClass}>Payment Approval Limit (USD, optional)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={inviteApprovalLimit}
                  onChange={(e) => setInviteApprovalLimit(e.target.value)}
                  placeholder="0 or blank = no per-tx cap"
                  className={`${inputClass} font-mono`}
                />
                <p className="text-[11px] text-[#64748B] mt-1">
                  Recommended for Finance Officers & Admins approving payouts.
                </p>
              </div>
            )}
            <div>
              <label className={labelClass}>Preset Expiry</label>
              <select
                value={expiryDays}
                onChange={(e) => {
                  setExpiryDays(Number(e.target.value));
                  setCustomExpiryDate('');
                }}
                className={inputClass}
              >
                {EXPIRATION_OPTIONS.map((opt) => (
                  <option key={opt.days} value={opt.days}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Or Specific Expiry Date</label>
              <input
                type="date"
                value={customExpiryDate}
                onChange={(e) => setCustomExpiryDate(e.target.value)}
                min={new Date().toISOString().slice(0, 10)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] px-4 py-3 text-xs text-[#CBD5E1]">
            <span className="font-semibold text-[#38BDF8]">{ROLE_LABELS[inviteRole]}: </span>
            {ROLE_DESCRIPTIONS[inviteRole]}
          </div>

          {inviteRole === 'super_admin' && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Super Admin grants unrestricted control over staff invitations, platform configuration, financial approvals, and legal policies. Only invite fully trusted owners.
              </span>
            </div>
          )}

          <GroupedPermissionsPicker
            role={inviteRole}
            selected={invitePerms}
            onToggle={(key) => togglePerm(invitePerms, setInvitePerms, key)}
            onSelectAllGroup={(keys, enable) => setGroupPerms(invitePerms, setInvitePerms, keys, enable)}
          />

          <button type="submit" disabled={busy} className={primaryBtnClass}>
            {busy ? 'Creating...' : 'Generate Invitation / Assign Role'}
          </button>
        </form>
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : (
        <div className="space-y-6">
          {/* Active & Existing Staff */}
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08]">
              <h2 className="text-base font-bold text-[#F8FAFC]">Active & Existing Staff</h2>
            </div>
            {staff.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No staff profiles recorded"
                  description="Staff accounts created or invited by the Super Admin will appear here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                      <th className="px-5 py-3 font-medium">Name / Email</th>
                      <th className="px-5 py-3 font-medium">Role</th>
                      <th className="px-5 py-3 font-medium">Permissions</th>
                      <th className="px-5 py-3 font-medium">Approval Limit</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {staff.map((sp) => {
                      const effPerms = resolveEffectivePermissions(sp.role, sp.permissions);
                      return (
                        <tr key={sp.uid}>
                          <td className="px-5 py-3.5 text-xs">
                            <p className="font-medium text-[#F8FAFC]">{sp.fullName}</p>
                            <p className="text-[#94A3B8]">{sp.email}</p>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-[#38BDF8]">
                            {ROLE_LABELS[sp.role]}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">
                            {sp.role === 'super_admin'
                              ? 'Full access'
                              : `${effPerms.length} / ${ALL_PERMISSIONS.length}`}
                          </td>
                          <td className="px-5 py-3.5 text-xs font-mono tabular-nums text-[#CBD5E1]">
                            {sp.role === 'super_admin'
                              ? 'Unlimited'
                              : sp.paymentApprovalLimit && sp.paymentApprovalLimit > 0
                              ? formatMoney(sp.paymentApprovalLimit, 'USD')
                              : '—'}
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusText status={sp.active ? 'active' : 'suspended'} />
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {isSuperAdmin && sp.role !== 'super_admin' && (
                              <div className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => openEditStaff(sp)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-white cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void toggleStaffActive(sp)}
                                  className="text-xs font-medium text-[#94A3B8] hover:text-rose-400 cursor-pointer"
                                >
                                  {sp.active ? 'Revoke' : 'Restore'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pending, Expired & Revoked Invitations */}
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08]">
              <h2 className="text-base font-bold text-[#F8FAFC]">
                Pending, Expired & Revoked Invitations ({pendingOrOtherInvites.length})
              </h2>
            </div>
            {pendingOrOtherInvites.length === 0 ? (
              <p className="px-6 py-8 text-xs text-[#94A3B8]">
                No pending or revoked invitations.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] text-xs">
                {pendingOrOtherInvites.map((inv) => {
                  const isExpired =
                    inv.status === 'pending' &&
                    Boolean(
                      (inv.expiresAtMs && Date.now() > inv.expiresAtMs) ||
                        (inv.expiresAt && new Date(inv.expiresAt).getTime() < Date.now())
                    );
                  const url = getInviteUrl(inv);
                  const shareText = encodeURIComponent(
                    `You have been invited to join the TASKPAY.COM Staff Portal as ${ROLE_LABELS[inv.role]}. Complete your secure registration here: ${url}`
                  );
                  const mailSubject = encodeURIComponent(
                    `Invitation to TASKPAY.COM Staff Portal (${ROLE_LABELS[inv.role]})`
                  );

                  return (
                    <div
                      key={inv.id}
                      className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#F8FAFC] truncate">
                          {inv.fullName ? `${inv.fullName} — ` : ''}
                          {inv.email}
                        </p>
                        <p className="text-[#94A3B8] mt-0.5">
                          {ROLE_LABELS[inv.role]}
                          {inv.paymentApprovalLimit && inv.paymentApprovalLimit > 0 ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono text-[#00D98B]">
                                Limit {formatMoney(inv.paymentApprovalLimit, 'USD')}
                              </span>
                            </>
                          ) : null}
                          <span aria-hidden="true"> · </span>
                          Invited {formatDate(inv.createdAt)}
                          {inv.expiresAt && (
                            <>
                              <span aria-hidden="true"> · </span>
                              Expires {formatDate(inv.expiresAt)}
                            </>
                          )}
                          {inv.resentAt && (
                            <>
                              <span aria-hidden="true"> · </span>
                              Extended {formatDate(inv.resentAt)}
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <StatusText status={isExpired ? 'expired' : inv.status} />
                        {inv.status === 'pending' && !isExpired && (
                          <>
                            <button
                              type="button"
                              onClick={() => void copyInviteLink(inv)}
                              className="inline-flex items-center gap-1 text-[#38BDF8] hover:text-white cursor-pointer whitespace-nowrap"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copy Link
                            </button>
                            <a
                              href={`https://wa.me/?text=${shareText}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#00D98B] hover:text-white whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                            <a
                              href={`mailto:${encodeURIComponent(inv.email)}?subject=${mailSubject}&body=${shareText}`}
                              className="inline-flex items-center gap-1 text-[#C4B5FD] hover:text-white whitespace-nowrap"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              Email
                            </a>
                          </>
                        )}
                        {isSuperAdmin && inv.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleExtendInvite(inv)}
                              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Extend 7d
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRevokeInvite(inv)}
                              className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Revoke
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Completed Staff Registrations */}
          {completedInvites.length > 0 && (
            <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-white/[0.08]">
                <h2 className="text-base font-bold text-[#F8FAFC]">
                  Completed Staff Registrations ({completedInvites.length})
                </h2>
              </div>
              <div className="divide-y divide-white/[0.06] text-xs">
                {completedInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#F8FAFC] truncate">
                        {inv.fullName ? `${inv.fullName} — ` : ''}
                        {inv.email}
                      </p>
                      <p className="text-[#94A3B8] mt-0.5">
                        {ROLE_LABELS[inv.role]}
                        <span aria-hidden="true"> · </span>
                        Accepted {formatDate(inv.acceptedAt || inv.createdAt)}
                      </p>
                    </div>
                    <StatusText status="completed" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edit Staff Role, Limits & Permissions Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStaffEdit}
            className="w-full max-w-4xl bg-[#0D1726] border border-white/[0.1] rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-[#F8FAFC]">Edit Staff Role, Limits & Permissions</h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">{editingStaff.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/5 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Role</label>
                <select
                  value={editRole}
                  onChange={(e) => {
                    const r = e.target.value as StaffRole;
                    setEditRole(r);
                    setEditPerms(getDefaultRolePermissions(r));
                  }}
                  className={inputClass}
                >
                  {STAFF_ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              {editRole !== 'super_admin' && (
                <div>
                  <label className={labelClass}>Payment Approval Limit (USD)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editApprovalLimit}
                    onChange={(e) => setEditApprovalLimit(e.target.value)}
                    placeholder="0 or blank = no per-tx cap"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] px-4 py-3 text-xs text-[#CBD5E1]">
              <span className="font-semibold text-[#38BDF8]">{ROLE_LABELS[editRole]}: </span>
              {ROLE_DESCRIPTIONS[editRole]}
            </div>

            <GroupedPermissionsPicker
              role={editRole}
              selected={editPerms}
              onToggle={(key) => togglePerm(editPerms, setEditPerms, key)}
              onSelectAllGroup={(keys, enable) => setGroupPerms(editPerms, setEditPerms, keys, enable)}
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className={secondaryBtnClass}
              >
                Cancel
              </button>
              <button type="submit" disabled={editBusy} className={primaryBtnClass}>
                {editBusy ? 'Saving...' : 'Save Role & Permissions'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
