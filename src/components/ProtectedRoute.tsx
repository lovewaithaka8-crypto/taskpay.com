import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { PermissionKey } from '../lib/permissions';
import { UserRole } from '../lib/types';
import { primaryBtnClass, secondaryBtnClass } from './UIPrimitives';

export function ProtectedRoute({
  children,
  requireStaff = false,
  requireActivated = false,
  requireOnboarding = false,
  allowedRoles,
  requiredPermission,
  loginPath,
}: {
  children: React.ReactNode;
  requireStaff?: boolean;
  requireActivated?: boolean;
  requireOnboarding?: boolean;
  allowedRoles?: UserRole[];
  requiredPermission?: PermissionKey;
  loginPath?: string;
}) {
  const {
    authReady,
    firebaseUser,
    userRecord,
    isStaff,
    isRevokedStaff,
    effectiveRole,
    hasPermission,
    logout,
    onboardingLoading,
    needsOnboarding,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const shouldEnforceOnboarding =
    requireOnboarding && effectiveRole === 'client' && !requireStaff;
  const [activationCheckDone, setActivationCheckDone] = useState(!requireActivated);
  const [activationRequired, setActivationRequired] = useState(true);

  useEffect(() => {
    if (!requireActivated || !authReady || !firebaseUser || isStaff) {
      setActivationCheckDone(true);
      return;
    }
    let active = true;
    getDoc(doc(db, 'platformSettings', 'payments'))
      .then((snap) => {
        if (!active) return;
        if (snap.exists() && typeof snap.data()?.['activationRequired'] === 'boolean') {
          setActivationRequired(Boolean(snap.data()?.['activationRequired']));
        } else {
          setActivationRequired(true);
        }
        setActivationCheckDone(true);
      })
      .catch(() => {
        if (!active) return;
        setActivationRequired(true);
        setActivationCheckDone(true);
      });
    return () => {
      active = false;
    };
  }, [requireActivated, authReady, firebaseUser, isStaff]);

  const resolvedLoginPath = loginPath || (requireStaff ? '/staff/login' : '/login');

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#050A12] flex items-center justify-center">
        <div className="text-sm text-[#94A3B8]">Checking session...</div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <Navigate
        to={resolvedLoginPath}
        state={{ from: `${location.pathname}${location.search}` }}
        replace
      />
    );
  }

  const handleSignOut = async () => {
    await logout();
    navigate(requireStaff ? '/staff/login' : '/', { replace: true });
  };

  // Deny suspended, restricted, rejected, or deactivated accounts from every protected workspace
  const blockedStatus = userRecord?.accountStatus;
  if (
    blockedStatus === 'suspended' ||
    blockedStatus === 'restricted' ||
    blockedStatus === 'rejected' ||
    blockedStatus === 'deactivated'
  ) {
    const statusTitle =
      blockedStatus === 'suspended'
        ? 'Account Suspended'
        : blockedStatus === 'restricted'
        ? 'Account Restricted'
        : blockedStatus === 'rejected'
        ? 'Application Not Approved'
        : 'Account Deactivated';
    const statusMessage =
      blockedStatus === 'restricted' && userRecord?.restrictedReason
        ? userRecord.restrictedReason
        : blockedStatus === 'rejected' && userRecord?.rejectionReason
        ? userRecord.rejectionReason
        : blockedStatus === 'suspended'
        ? 'Your TASKPAY.COM account is currently suspended. Contact platform support if you believe this is an error.'
        : 'Your TASKPAY.COM account does not currently have active workspace access. Contact platform support for assistance.';

    return (
      <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#0D1726] border border-white/10 rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold mb-2">{statusTitle}</h1>
          <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">{statusMessage}</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link to="/contact" className={secondaryBtnClass}>
              Contact Support
            </Link>
            <button type="button" onClick={() => void handleSignOut()} className={primaryBtnClass}>
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Deny revoked staff accounts from admin workspaces
  if (requireStaff && isRevokedStaff) {
    return (
      <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#0D1726] border border-white/10 rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold mb-2">Staff Access Revoked</h1>
          <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">
            Your staff access has been revoked by the Super Admin. You can no longer access administrative workspaces.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link to="/" className={secondaryBtnClass}>
              Back to Home
            </Link>
            <button type="button" onClick={() => void handleSignOut()} className={primaryBtnClass}>
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (requireStaff && !isStaff) {
    return (
      <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#0D1726] border border-white/10 rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold mb-2">Access Restricted</h1>
          <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">
            This portal requires an active, email-verified staff or administrator role assigned by the Super Admin.
          </p>
          <Link to="/dashboard" className={primaryBtnClass}>
            Return to Student Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const roleAllowed = !allowedRoles || allowedRoles.includes(effectiveRole);
  const permAllowed = !requiredPermission || hasPermission(requiredPermission);

  // Enforce mandatory onboarding strictly for CLIENT accounts before Client Workplace access
  if (shouldEnforceOnboarding) {
    if (onboardingLoading) {
      return (
        <div className="min-h-screen bg-[#050A12] flex items-center justify-center">
          <div className="text-sm text-[#94A3B8]">Checking client account verification...</div>
        </div>
      );
    }
    if (needsOnboarding && location.pathname !== '/onboarding') {
      return (
        <Navigate
          to="/onboarding"
          state={{ from: `${location.pathname}${location.search}` }}
          replace
        />
      );
    }
  }

  if (requireActivated && !isStaff) {
    if (!activationCheckDone) {
      return (
        <div className="min-h-screen bg-[#050A12] flex items-center justify-center">
          <div className="text-sm text-[#94A3B8]">Checking workplace activation...</div>
        </div>
      );
    }
    if (activationRequired && userRecord?.workplaceActivated !== true) {
      return <Navigate to="/activate-workplace" replace />;
    }
  }

  if (!roleAllowed || !permAllowed) {
    return (
      <div className="bg-[#0D1726] border border-white/10 rounded-2xl p-8 text-center max-w-lg mx-auto my-12">
        <h2 className="text-lg font-bold text-[#F8FAFC] mb-2">Module Not Authorized</h2>
        <p className="text-sm text-[#94A3B8] leading-relaxed">
          Your assigned role and permissions do not allow access to this workspace module.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

