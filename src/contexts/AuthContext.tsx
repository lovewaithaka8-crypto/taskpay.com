import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import {
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  AccountStatus,
  OnboardingEvaluation,
  OnboardingSettings,
  PlatformSettings,
  PolicyAcceptance,
  SelfSignupAccountType,
  StaffProfile,
  StudentProfile,
  UserRecord,
  UserRole,
  Wallet,
} from '../lib/types';
import {
  DEFAULT_ONBOARDING_SETTINGS,
  fetchUserOnboardingEvaluation,
  loadOnboardingSettings,
} from '../lib/onboardingService';
import {
  PermissionKey,
  hasPermission as checkPermission,
  resolveEffectivePermissions,
} from '../lib/permissions';
import { makeReferralCode } from '../lib/validators';
import { logAuditEvent, recordReferralOnSignup } from '../lib/firestoreService';
import { triggerAutomatedEmail } from '../lib/emailNotificationClient';
import {
  buildPasswordResetActionSettings,
  buildVerificationActionSettings,
  readRuntimeEnvSiteUrl,
} from '../lib/authEmailUtils';
import { logClientSecurityEvent } from '../lib/clientManagementService';

export interface LoginResult {
  userDoc: UserRecord;
  staffDoc: StaffProfile | null;
  effectiveRole: UserRole;
  effectivePermissions: PermissionKey[];
  emailVerified: boolean;
  isRevokedStaff: boolean;
  needsOnboarding: boolean;
}

interface AuthContextValue {
  firebaseUser: User | null;
  userRecord: UserRecord | null;
  studentProfile: StudentProfile | null;
  staffProfile: StaffProfile | null;
  wallet: Wallet | null;
  authReady: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isStaff: boolean;
  isRevokedStaff: boolean;
  effectiveRole: UserRole;
  effectivePermissions: PermissionKey[];
  hasPermission: (key?: PermissionKey) => boolean;
  signInWithGoogle: (
    referralCode?: string,
    settings?: PlatformSettings,
    rememberMe?: boolean
  ) => Promise<LoginResult>;
  registerWithEmail: (params: {
    fullName: string;
    email: string;
    phone: string;
    country: string;
    password: string;
    accountType?: SelfSignupAccountType;
    referralCode?: string;
    settings: PlatformSettings;
  }) => Promise<void>;
  loginWithEmail: (
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<LoginResult>;
  sendVerification: () => Promise<void>;
  refreshAuthProfile: () => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  onboardingSettings: OnboardingSettings;
  onboardingStatus: OnboardingEvaluation | null;
  onboardingAcceptances: PolicyAcceptance[];
  onboardingLoading: boolean;
  needsOnboarding: boolean;
  refreshOnboardingStatus: (
    overrideUser?: User | null,
    overrideUserDoc?: UserRecord | null,
    overrideStudentDoc?: StudentProfile | null,
    overrideStaffDoc?: StaffProfile | null
  ) => Promise<OnboardingEvaluation | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STAFF_ROLES: UserRole[] = [
  'super_admin',
  'admin',
  'assignment_manager',
  'assignment_reviewer',
  'video_campaign_manager',
  'video_reviewer',
  'finance_officer',
  'support_agent',
  'verification_officer',
  'compliance_officer',
];

function computeRoleState(
  fbUser: User,
  staffDoc: StaffProfile | null,
  userDoc?: UserRecord | null
) {
  const email = (fbUser.email || '').toLowerCase();
  const isBootstrap =
    fbUser.emailVerified && email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase();
  const isRevokedStaff = Boolean(staffDoc && !staffDoc.active && !isBootstrap);

  const activeStaffRole: UserRole | null = isBootstrap
    ? 'super_admin'
    : staffDoc?.active && fbUser.emailVerified
    ? staffDoc.role
    : null;

  const nonStaffRole: UserRole =
    userDoc?.role === 'agent' ||
    userDoc?.role === 'client' ||
    userDoc?.role === 'worker'
      ? userDoc.role
      : userDoc?.accountType === 'client' || userDoc?.accountType === 'worker'
      ? userDoc.accountType
      : 'student';

  const effectiveRole: UserRole = activeStaffRole || nonStaffRole;
  const effectivePermissions = resolveEffectivePermissions(
    effectiveRole,
    isBootstrap ? undefined : staffDoc?.permissions
  );

  return {
    isBootstrap,
    isRevokedStaff,
    effectiveRole,
    effectivePermissions,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userRecord, setUserRecord] = useState<UserRecord | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [onboardingSettings, setOnboardingSettings] = useState<OnboardingSettings>(
    DEFAULT_ONBOARDING_SETTINGS
  );
  const [onboardingStatus, setOnboardingStatus] = useState<OnboardingEvaluation | null>(null);
  const [onboardingAcceptances, setOnboardingAcceptances] = useState<PolicyAcceptance[]>([]);
  const [onboardingLoading, setOnboardingLoading] = useState(true);

  const refreshOnboardingStatus = useCallback(
    async (
      overrideUser?: User | null,
      overrideUserDoc?: UserRecord | null,
      overrideStudentDoc?: StudentProfile | null,
      overrideStaffDoc?: StaffProfile | null
    ): Promise<OnboardingEvaluation | null> => {
      const targetUser = overrideUser !== undefined ? overrideUser : auth.currentUser;
      if (!targetUser) {
        setOnboardingStatus(null);
        setOnboardingAcceptances([]);
        setOnboardingLoading(false);
        return null;
      }

      setOnboardingLoading(true);
      try {
        const targetUserDoc = overrideUserDoc !== undefined ? overrideUserDoc : userRecord;
        const targetStudentDoc =
          overrideStudentDoc !== undefined ? overrideStudentDoc : studentProfile;
        const targetStaffDoc = overrideStaffDoc !== undefined ? overrideStaffDoc : staffProfile;

        const [obSettings, publicSnap] = await Promise.all([
          loadOnboardingSettings(),
          getDoc(doc(db, 'platformSettings', 'public')).catch(() => null),
        ]);

        const platformManualApprovalRequired =
          publicSnap && publicSnap.exists()
            ? publicSnap.data()?.['manualApprovalRequired'] === true
            : false;

        const roleState = computeRoleState(targetUser, targetStaffDoc, targetUserDoc);
        const isClientAccount = roleState.effectiveRole === 'client';

        if (!isClientAccount) {
          const nonClientEval = await fetchUserOnboardingEvaluation({
            uid: targetUser.uid,
            firebaseEmailVerified: targetUser.emailVerified,
            userRecord: targetUserDoc,
            studentProfile: targetStudentDoc,
            settings: obSettings,
            platformManualApprovalRequired,
            effectiveRole: roleState.effectiveRole,
          });
          setOnboardingSettings(obSettings);
          setOnboardingStatus(nonClientEval.evaluation);
          setOnboardingAcceptances([]);
          return nonClientEval.evaluation;
        }

        const { evaluation, acceptances } = await fetchUserOnboardingEvaluation({
          uid: targetUser.uid,
          firebaseEmailVerified: targetUser.emailVerified,
          userRecord: targetUserDoc,
          studentProfile: targetStudentDoc,
          settings: obSettings,
          platformManualApprovalRequired,
          effectiveRole: roleState.effectiveRole,
        });

        setOnboardingSettings(obSettings);
        setOnboardingStatus(evaluation);
        setOnboardingAcceptances(acceptances);
        return evaluation;
      } catch (err) {
        console.warn('Onboarding status check warning:', err);
        return null;
      } finally {
        setOnboardingLoading(false);
      }
    },
    [userRecord, studentProfile, staffProfile]
  );

  const ensureUserRecords = useCallback(
    async (
      fbUser: User,
      extra?: {
        fullName?: string;
        phone?: string;
        country?: string;
        accountType?: SelfSignupAccountType;
        referralCode?: string;
        settings?: PlatformSettings;
      }
    ): Promise<{
      userDoc: UserRecord;
      studentDoc: StudentProfile | null;
      staffDoc: StaffProfile | null;
      walletDoc: Wallet | null;
    }> => {
      const now = new Date().toISOString();
      const email = (fbUser.email || '').toLowerCase();
      const isBootstrap =
        fbUser.emailVerified && email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase();
      const name = (extra?.fullName || fbUser.displayName || email.split('@')[0] || 'User').slice(0, 120);

      let userDoc: UserRecord | null = null;
      try {
        const uSnap = await getDoc(doc(db, 'users', fbUser.uid));
        if (uSnap.exists()) {
          userDoc = uSnap.data() as UserRecord;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
      }

      const initialStatus: AccountStatus = isBootstrap
        ? 'active'
        : extra?.settings?.manualApprovalRequired === false
        ? 'active'
        : 'pending_approval';

      if (!userDoc) {
        const safeAccountType: SelfSignupAccountType =
          extra?.accountType === 'client' || extra?.accountType === 'worker'
            ? extra.accountType
            : 'student';
        // Never allow self-assigning super_admin, admin, agent, or staff roles on client signup
        const newRole: UserRole = isBootstrap ? 'super_admin' : safeAccountType;
        userDoc = {
          uid: fbUser.uid,
          email: email.slice(0, 200),
          fullName: name,
          phone: (extra?.phone || '').slice(0, 40),
          country: (extra?.country || '').slice(0, 80),
          role: newRole,
          accountType: isBootstrap ? 'student' : safeAccountType,
          accountStatus: initialStatus,
          emailVerified: fbUser.emailVerified,
          photoUrl: (fbUser.photoURL || '').slice(0, 500),
          createdAt: now,
          updatedAt: now,
        };
        try {
          await setDoc(doc(db, 'users', fbUser.uid), userDoc);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
        }
      } else if (userDoc.emailVerified !== fbUser.emailVerified) {
        try {
          await updateDoc(doc(db, 'users', fbUser.uid), {
            emailVerified: fbUser.emailVerified,
            updatedAt: now,
          });
          userDoc = { ...userDoc, emailVerified: fbUser.emailVerified, updatedAt: now };
          if (fbUser.emailVerified) {
            void logClientSecurityEvent({
              clientId: fbUser.uid,
              eventType: 'verification_resent',
              summary: 'Email address verified via Firebase Authentication.',
              severity: 'info',
              actor: { uid: fbUser.uid, fullName: name, role: userDoc.role },
            }).catch(() => undefined);
          }
        } catch {
          // Non-blocking sync
        }
      }

      // Load trusted staffProfile (never trust client-supplied role)
      let staffDoc: StaffProfile | null = null;
      try {
        const stSnap = await getDoc(doc(db, 'staffProfiles', fbUser.uid));
        if (stSnap.exists()) {
          staffDoc = stSnap.data() as StaffProfile;
        } else if (isBootstrap) {
          const newStaff: StaffProfile = {
            uid: fbUser.uid,
            email,
            fullName: name,
            role: 'super_admin',
            active: true,
            createdAt: now,
            updatedAt: now,
          };
          await setDoc(doc(db, 'staffProfiles', fbUser.uid), newStaff);
          staffDoc = newStaff;
        }
      } catch {
        // Regular students have no staff profile
      }

      // Ensure studentProfile & wallet exist for student accounts
      let studentDoc: StudentProfile | null = null;
      try {
        const sSnap = await getDoc(doc(db, 'studentProfiles', fbUser.uid));
        if (sSnap.exists()) {
          studentDoc = sSnap.data() as StudentProfile;
        } else {
          const refCode = makeReferralCode(name, fbUser.uid);
          const newStudent: StudentProfile = {
            uid: fbUser.uid,
            fullName: name,
            email: email.slice(0, 200),
            phone: (extra?.phone || '').slice(0, 40),
            country: (extra?.country || '').slice(0, 80),
            accountStatus: userDoc.accountStatus,
            referralCode: refCode,
            referredByCode: (extra?.referralCode || '').trim().toUpperCase().slice(0, 32),
            createdAt: now,
            updatedAt: now,
          };
          await setDoc(doc(db, 'studentProfiles', fbUser.uid), newStudent);
          studentDoc = newStudent;

          try {
            await setDoc(doc(db, 'referralCodes', refCode), {
              code: refCode,
              ownerId: fbUser.uid,
              createdAt: now,
            });
          } catch {
            // Code already exists or skipped
          }

          if (extra?.referralCode && extra?.settings) {
            await recordReferralOnSignup({
              newUserId: fbUser.uid,
              newUserName: name,
              newUserEmail: email,
              referralCodeUsed: extra.referralCode,
              settings: extra.settings,
            });
          }
        }
      } catch (err) {
        console.warn('Student profile sync warning:', err);
      }

      let walletDoc: Wallet | null = null;
      try {
        const wSnap = await getDoc(doc(db, 'wallets', fbUser.uid));
        if (wSnap.exists()) {
          walletDoc = wSnap.data() as Wallet;
        } else {
          const newWallet: Wallet = {
            studentId: fbUser.uid,
            currency: extra?.settings?.currency || 'KES',
            availableBalance: 0,
            pendingBalance: 0,
            totalEarned: 0,
            totalWithdrawn: 0,
            updatedAt: now,
          };
          await setDoc(doc(db, 'wallets', fbUser.uid), newWallet);
          walletDoc = newWallet;
        }
      } catch (err) {
        console.warn('Wallet sync warning:', err);
      }

      return { userDoc, studentDoc, staffDoc, walletDoc };
    },
    []
  );

  const loadForUser = useCallback(
    async (fbUser: User | null) => {
      if (!fbUser) {
        setFirebaseUser(null);
        setUserRecord(null);
        setStudentProfile(null);
        setStaffProfile(null);
        setWallet(null);
        setOnboardingStatus(null);
        setOnboardingAcceptances([]);
        setOnboardingLoading(false);
        return;
      }
      setFirebaseUser(fbUser);
      setOnboardingLoading(true);
      try {
        const { userDoc, studentDoc, staffDoc, walletDoc } = await ensureUserRecords(fbUser);
        setUserRecord(userDoc);
        setStudentProfile(studentDoc);
        setStaffProfile(staffDoc);
        setWallet(walletDoc);
        await refreshOnboardingStatus(fbUser, userDoc, studentDoc, staffDoc);
      } catch (err) {
        console.error('Failed loading user records:', err);
        setOnboardingLoading(false);
      }
    },
    [ensureUserRecords, refreshOnboardingStatus]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      await loadForUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, [loadForUser]);

  const applyPersistence = async (rememberMe: boolean) => {
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
    } catch {
      // Fallback to Firebase default persistence if browser blocks session storage
    }
  };

  const signInWithGoogle = useCallback(
    async (
      referralCode?: string,
      settings?: PlatformSettings,
      rememberMe = true
    ): Promise<LoginResult> => {
      await applyPersistence(rememberMe);
      const cred = await signInWithPopup(auth, googleProvider);
      const { userDoc, studentDoc, staffDoc, walletDoc } = await ensureUserRecords(cred.user, {
        referralCode,
        settings,
      });
      setFirebaseUser(cred.user);
      setUserRecord(userDoc);
      setStudentProfile(studentDoc);
      setStaffProfile(staffDoc);
      setWallet(walletDoc);
      const evalRes = await refreshOnboardingStatus(cred.user, userDoc, studentDoc, staffDoc);
      const roleState = computeRoleState(cred.user, staffDoc, userDoc);
      const isClientAccount = roleState.effectiveRole === 'client';
      await logAuditEvent({
        action: 'user_login_google',
        targetType: 'users',
        targetId: cred.user.uid,
        details: `Signed in via Google (${roleState.effectiveRole})`,
        actorRole: roleState.effectiveRole,
      });
      void triggerAutomatedEmail({
        eventType: 'account.new_login_detected',
        entityId: cred.user.uid,
        discriminator: 'google',
      });
      return {
        userDoc,
        staffDoc,
        effectiveRole: roleState.effectiveRole,
        effectivePermissions: roleState.effectivePermissions,
        emailVerified: cred.user.emailVerified,
        isRevokedStaff: roleState.isRevokedStaff,
        needsOnboarding: Boolean(isClientAccount && evalRes && !evalRes.canAccessWorkplace),
      };
    },
    [ensureUserRecords]
  );

  const registerWithEmail = useCallback(
    async (params: {
      fullName: string;
      email: string;
      phone: string;
      country: string;
      password: string;
      accountType?: SelfSignupAccountType;
      referralCode?: string;
      settings: PlatformSettings;
    }) => {
      const safeType: SelfSignupAccountType =
        params.accountType === 'client' || params.accountType === 'worker'
          ? params.accountType
          : 'student';
      const cred = await createUserWithEmailAndPassword(auth, params.email, params.password);
      await updateProfile(cred.user, { displayName: params.fullName });
      try {
        const actionSettings = buildVerificationActionSettings(
          readRuntimeEnvSiteUrl(),
          typeof window !== 'undefined' ? window.location.origin : ''
        );
        await sendEmailVerification(cred.user, actionSettings);
      } catch {
        // Verification email may be retried on /verify-email
      }
      const { userDoc, studentDoc, staffDoc, walletDoc } = await ensureUserRecords(cred.user, {
        fullName: params.fullName,
        phone: params.phone,
        country: params.country,
        accountType: safeType,
        referralCode: params.referralCode,
        settings: params.settings,
      });
      setFirebaseUser(cred.user);
      setUserRecord(userDoc);
      setStudentProfile(studentDoc);
      setStaffProfile(staffDoc);
      setWallet(walletDoc);
      await refreshOnboardingStatus(cred.user, userDoc, studentDoc, staffDoc);
      await logAuditEvent({
        action: `${safeType}_registered`,
        targetType: 'users',
        targetId: cred.user.uid,
        details: `Account registered via email/password (${safeType})`,
        actorRole: safeType,
      });
      void logClientSecurityEvent({
        clientId: cred.user.uid,
        eventType: 'verification_resent',
        summary: 'Initial verification email requested at registration via Firebase Authentication.',
        severity: 'info',
        actor: { uid: cred.user.uid, fullName: params.fullName, role: safeType },
      }).catch(() => undefined);
      void triggerAutomatedEmail({
        eventType: 'account.registered',
        entityId: cred.user.uid,
      });
    },
    [ensureUserRecords]
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string, rememberMe = true): Promise<LoginResult> => {
      await applyPersistence(rememberMe);
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const { userDoc, studentDoc, staffDoc, walletDoc } = await ensureUserRecords(cred.user);
      setFirebaseUser(cred.user);
      setUserRecord(userDoc);
      setStudentProfile(studentDoc);
      setStaffProfile(staffDoc);
      setWallet(walletDoc);
      const evalRes = await refreshOnboardingStatus(cred.user, userDoc, studentDoc, staffDoc);
      const roleState = computeRoleState(cred.user, staffDoc, userDoc);
      const isClientAccount = roleState.effectiveRole === 'client';
      await logAuditEvent({
        action: 'user_login_email',
        targetType: 'users',
        targetId: cred.user.uid,
        details: `Signed in via Email/Password (${roleState.effectiveRole})`,
        actorRole: roleState.effectiveRole,
      });
      void triggerAutomatedEmail({
        eventType: 'account.new_login_detected',
        entityId: cred.user.uid,
        discriminator: 'email',
      });
      return {
        userDoc,
        staffDoc,
        effectiveRole: roleState.effectiveRole,
        effectivePermissions: roleState.effectivePermissions,
        emailVerified: cred.user.emailVerified,
        isRevokedStaff: roleState.isRevokedStaff,
        needsOnboarding: Boolean(isClientAccount && evalRes && !evalRes.canAccessWorkplace),
      };
    },
    [ensureUserRecords]
  );

  const sendVerification = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Not signed in');
    const actionSettings = buildVerificationActionSettings(
      readRuntimeEnvSiteUrl(),
      typeof window !== 'undefined' ? window.location.origin : ''
    );
    await sendEmailVerification(auth.currentUser, actionSettings);
    void logClientSecurityEvent({
      clientId: auth.currentUser.uid,
      eventType: 'verification_resent',
      summary: 'Verification email requested via Firebase Authentication.',
      severity: 'info',
      actor: {
        uid: auth.currentUser.uid,
        fullName: auth.currentUser.displayName || 'Client',
        role: userRecord?.role || 'student',
      },
    }).catch(() => undefined);
  }, [userRecord?.role]);

  const refreshAuthProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await reload(auth.currentUser);
    await loadForUser(auth.currentUser);
  }, [loadForUser]);

  const sendResetEmail = useCallback(async (email: string) => {
    const actionSettings = buildPasswordResetActionSettings(
      readRuntimeEnvSiteUrl(),
      typeof window !== 'undefined' ? window.location.origin : ''
    );
    await sendPasswordResetEmail(auth, email, actionSettings);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setFirebaseUser(null);
    setUserRecord(null);
    setStudentProfile(null);
    setStaffProfile(null);
    setWallet(null);
    setOnboardingStatus(null);
    setOnboardingAcceptances([]);
    setOnboardingLoading(false);
  }, []);

  const roleState = firebaseUser
    ? computeRoleState(firebaseUser, staffProfile, userRecord)
    : {
        isBootstrap: false,
        isRevokedStaff: false,
        effectiveRole: 'student' as UserRole,
        effectivePermissions: [] as PermissionKey[],
      };

  const { effectiveRole, effectivePermissions, isRevokedStaff } = roleState;
  const isStaff = STAFF_ROLES.includes(effectiveRole);
  const isAdmin = effectiveRole === 'super_admin' || effectiveRole === 'admin';
  const isSuperAdmin = effectiveRole === 'super_admin';
  const needsOnboarding = Boolean(
    firebaseUser &&
      effectiveRole === 'client' &&
      onboardingSettings.enabled &&
      onboardingStatus &&
      !onboardingStatus.canAccessWorkplace
  );

  const hasPermission = useCallback(
    (key?: PermissionKey) => checkPermission(effectiveRole, effectivePermissions, key),
    [effectiveRole, effectivePermissions]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userRecord,
        studentProfile,
        staffProfile,
        wallet,
        authReady,
        isAdmin,
        isSuperAdmin,
        isStaff,
        isRevokedStaff,
        effectiveRole,
        effectivePermissions,
        hasPermission,
        signInWithGoogle,
        registerWithEmail,
        loginWithEmail,
        sendVerification,
        refreshAuthProfile,
        sendResetEmail,
        logout,
        onboardingSettings,
        onboardingStatus,
        onboardingAcceptances,
        onboardingLoading,
        needsOnboarding,
        refreshOnboardingStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

