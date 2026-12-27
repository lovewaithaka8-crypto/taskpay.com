import { App, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

export interface AdminConfigStatus {
  projectId: string;
  firestoreDatabaseId: string;
  hasServiceAccountEmail: boolean;
  hasServiceAccountKey: boolean;
  hasAdminFirestoreAccess: boolean;
  missingVars: string[];
}

export function getAdminConfigStatus(): AdminConfigStatus {
  const projectId = (process.env['FIREBASE_PROJECT_ID'] || firebaseConfig.projectId || '').trim();
  const firestoreDatabaseId = (firebaseConfig.firestoreDatabaseId || '').trim();
  const clientEmail = (process.env['FIREBASE_CLIENT_EMAIL'] || '').trim();
  const privateKey = (process.env['FIREBASE_PRIVATE_KEY'] || '').trim();

  const missingVars: string[] = [];
  if (!process.env['FIREBASE_PROJECT_ID']) missingVars.push('FIREBASE_PROJECT_ID');
  if (!clientEmail) missingVars.push('FIREBASE_CLIENT_EMAIL');
  if (!privateKey) missingVars.push('FIREBASE_PRIVATE_KEY');

  return {
    projectId,
    firestoreDatabaseId,
    hasServiceAccountEmail: Boolean(clientEmail),
    hasServiceAccountKey: Boolean(privateKey),
    hasAdminFirestoreAccess: Boolean(projectId && clientEmail && privateKey),
    missingVars,
  };
}

let cachedAdminApp: App | null = null;
let cachedAdminAuth: Auth | null = null;
let cachedAdminDb: Firestore | null = null;

function ensureAdminApp(): App {
  if (cachedAdminApp) return cachedAdminApp;
  if (getApps().length > 0) {
    cachedAdminApp = getApp();
    return cachedAdminApp;
  }

  const projectId = (process.env['FIREBASE_PROJECT_ID'] || firebaseConfig.projectId || '').trim();
  const clientEmail = (process.env['FIREBASE_CLIENT_EMAIL'] || '').trim();
  const rawPrivateKey = (process.env['FIREBASE_PRIVATE_KEY'] || '').trim();

  if (projectId && clientEmail && rawPrivateKey) {
    const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
    cachedAdminApp = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
  } else {
    // Verifying Firebase ID tokens works with projectId alone (zero IAM required)
    cachedAdminApp = initializeApp({ projectId });
  }

  return cachedAdminApp;
}

export function getAdminAuth(): Auth {
  if (!cachedAdminAuth) {
    cachedAdminAuth = getAuth(ensureAdminApp());
  }
  return cachedAdminAuth;
}

/**
 * Returns Firestore Admin instance only when service account credentials are configured.
 */
export function getAdminDbOrNull(): Firestore | null {
  const status = getAdminConfigStatus();
  if (!status.hasAdminFirestoreAccess) {
    return null;
  }
  if (!cachedAdminDb) {
    const app = ensureAdminApp();
    cachedAdminDb =
      status.firestoreDatabaseId && status.firestoreDatabaseId !== '(default)'
        ? getFirestore(app, status.firestoreDatabaseId)
        : getFirestore(app);
  }
  return cachedAdminDb;
}
