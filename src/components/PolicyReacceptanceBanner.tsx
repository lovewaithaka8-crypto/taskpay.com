import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileCheck2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePlatform } from '../contexts/PlatformContext';
import { PlatformPolicy } from '../lib/types';
import {
  getPendingReacceptancePolicies,
  recordPolicyAcceptances,
} from '../lib/policyAcceptanceService';
import { Modal, primaryBtnClass } from './UIPrimitives';

/**
 * Notifies signed-in students when required or materially updated policies have
 * not yet been explicitly accepted for the current published version.
 * Never auto-accepts on behalf of the user.
 */
export function PolicyReacceptanceBanner() {
  const { firebaseUser, isStaff } = useAuth();
  const { pushToast } = usePlatform();

  const [pendingPolicies, setPendingPolicies] = useState<PlatformPolicy[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [checkedSlugs, setCheckedSlugs] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!firebaseUser || isStaff) return;
    let active = true;
    void getPendingReacceptancePolicies(firebaseUser.uid)
      .then((list) => {
        if (active) setPendingPolicies(list);
      })
      .catch(() => {
        // Non-blocking check
      });
    return () => {
      active = false;
    };
  }, [firebaseUser, isStaff]);

  if (!firebaseUser || isStaff || pendingPolicies.length === 0) return null;

  const allChecked = pendingPolicies.every((p) => Boolean(checkedSlugs[p.slug]));

  const handleConfirm = async () => {
    if (!allChecked) {
      pushToast('Please review and tick each updated policy before confirming.', 'error');
      return;
    }
    setBusy(true);
    try {
      await recordPolicyAcceptances({
        userId: firebaseUser.uid,
        policies: pendingPolicies,
        source: 'reacceptance',
      });
      setPendingPolicies([]);
      setCheckedSlugs({});
      setModalOpen(false);
      pushToast('Your policy acceptance has been recorded.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not record acceptance.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="bg-[#8B5CF6]/12 border-b border-[#8B5CF6]/25 px-4 sm:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#E9D5FF] no-print">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#C4B5FD] shrink-0 mt-0.5" />
          <p>
            Please review and confirm your acceptance of{' '}
            <strong className="text-white">{pendingPolicies.length}</strong> required platform{' '}
            {pendingPolicies.length === 1 ? 'policy' : 'policies'} (including latest published version).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7c4ce8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          Review & Accept
        </button>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Review Required Platform Policies"
        subtitle="Open and read each document below, then explicitly confirm your acceptance to record versioned consent."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          {pendingPolicies.map((policy) => (
            <div
              key={policy.slug}
              className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] text-[#38BDF8] mr-2">
                    {policy.policyId}
                  </span>
                  <span className="text-[11px] text-[#64748B]">Version {policy.version}</span>
                  <h3 className="text-sm font-bold text-[#F8FAFC] mt-0.5">{policy.title}</h3>
                </div>
                <Link
                  to={`/legal/${policy.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#00D98B] hover:underline whitespace-nowrap"
                >
                  Open & Read ↗
                </Link>
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">{policy.summary}</p>
              <label className="flex items-start gap-2 text-xs text-[#CBD5E1] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(checkedSlugs[policy.slug])}
                  onChange={(e) =>
                    setCheckedSlugs((prev) => ({ ...prev, [policy.slug]: e.target.checked }))
                  }
                  className="mt-0.5 accent-[#00D98B]"
                />
                <span>
                  I have read and agree to <strong>{policy.title}</strong> (v{policy.version}).
                </span>
              </label>
            </div>
          ))}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Remind Me Later
            </button>
            <button
              type="button"
              disabled={!allChecked || busy}
              onClick={() => void handleConfirm()}
              className={primaryBtnClass}
            >
              {busy ? 'Recording...' : 'Confirm Explicit Acceptance'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
