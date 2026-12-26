import {
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from './firebase';

export type GmailScopeMode = 'modify' | 'full';

/**
 * Recommended default scopes using gmail.modify (read, compose, send, archive, Trash).
 * Excludes permanent deletion (mail.google.com) unless explicitly enabled by Super Admin.
 */
export const GMAIL_MODIFY_SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.settings.basic',
] as const;

/**
 * Full configured Gmail OAuth scopes (includes restricted mail.google.com for permanent delete).
 */
export const GMAIL_SCOPES = [
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.addons.current.action.compose',
  'https://www.googleapis.com/auth/gmail.addons.current.message.action',
  'https://www.googleapis.com/auth/gmail.addons.current.message.metadata',
  'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.insert',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.metadata',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/gmail.settings.sharing',
] as const;

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

// Strictly in-memory token storage (never localStorage, sessionStorage, or database)
let cachedGmailAccessToken: string | null = null;
let cachedGmailEmail: string | null = null;
let cachedGmailScopeMode: GmailScopeMode = 'modify';

// Automatically wipe in-memory token when the user signs out
onAuthStateChanged(auth, (fbUser) => {
  if (!fbUser) {
    cachedGmailAccessToken = null;
    cachedGmailEmail = null;
    cachedGmailScopeMode = 'modify';
  }
});

export class GmailAuthError extends Error {
  constructor(message = 'Your Gmail session expired. Please reconnect with Google.') {
    super(message);
    this.name = 'GmailAuthError';
  }
}

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId: string;
}

export interface GmailLabel {
  id: string;
  name: string;
  type: 'system' | 'user';
  messagesTotal?: number;
  messagesUnread?: number;
}

export interface GmailMessageHeader {
  name: string;
  value: string;
}

export interface GmailMessagePart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailMessageHeader[];
  body?: {
    size?: number;
    data?: string;
    attachmentId?: string;
  };
  parts?: GmailMessagePart[];
}

export interface GmailMessageRaw {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailMessagePart;
  sizeEstimate?: number;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  labelIds: string[];
  snippet: string;
  from: string;
  to: string;
  cc: string;
  subject: string;
  date: string;
  internalDateMs: number;
  messageIdHeader: string;
  referencesHeader: string;
  isUnread: boolean;
  isStarred: boolean;
  bodyText: string;
  attachmentNames: string[];
}

export interface GmailVacationSettings {
  enableAutoReply: boolean;
  responseSubject?: string;
  responseBodyPlainText?: string;
  restrictToContacts?: boolean;
  restrictToDomain?: boolean;
}

export function getCachedGmailToken(): string | null {
  return cachedGmailAccessToken;
}

export function getCachedGmailEmail(): string | null {
  return cachedGmailEmail;
}

export function getCachedGmailScopeMode(): GmailScopeMode {
  return cachedGmailScopeMode;
}

export function clearCachedGmailToken(): void {
  cachedGmailAccessToken = null;
  cachedGmailEmail = null;
  cachedGmailScopeMode = 'modify';
}

function buildGmailProvider(
  loginHint?: string | null,
  scopeMode: GmailScopeMode = 'modify'
): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  const scopes = scopeMode === 'full' ? GMAIL_SCOPES : GMAIL_MODIFY_SCOPES;
  for (const scope of scopes) {
    provider.addScope(scope);
  }
  const params: Record<string, string> = {
    prompt: 'consent select_account',
  };
  if (loginHint) {
    params.login_hint = loginHint;
  }
  provider.setCustomParameters(params);
  return provider;
}

/**
 * Prompts the user for explicit Google OAuth consent for Gmail access.
 * Defaults to least-privilege `gmail.modify` (no permanent delete).
 */
export async function connectGmailAccount(
  scopeMode: GmailScopeMode = 'modify'
): Promise<{ accessToken: string; email: string; scopeMode: GmailScopeMode }> {
  const currentUser = auth.currentUser;
  const provider = buildGmailProvider(currentUser?.email, scopeMode);

  let result;
  if (currentUser) {
    const hasGoogle = currentUser.providerData.some((p) => p.providerId === 'google.com');
    if (hasGoogle) {
      result = await reauthenticateWithPopup(currentUser, provider);
    } else {
      try {
        result = await linkWithPopup(currentUser, provider);
      } catch (err: unknown) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code: unknown }).code)
            : '';
        if (code === 'auth/credential-already-in-use' || code === 'auth/provider-already-linked') {
          result = await signInWithPopup(auth, provider);
        } else {
          throw err;
        }
      }
    }
  } else {
    result = await signInWithPopup(auth, provider);
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken;
  if (!accessToken) {
    throw new Error('Google did not return a Gmail access token. Please try connecting again.');
  }

  cachedGmailAccessToken = accessToken;
  cachedGmailScopeMode = scopeMode;

  try {
    const profile = await getGmailProfile(accessToken);
    cachedGmailEmail = profile.emailAddress || result.user.email || '';
  } catch {
    cachedGmailEmail = result.user.email || '';
  }

  return {
    accessToken,
    email: cachedGmailEmail,
    scopeMode,
  };
}

async function gmailFetch<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 401) {
    clearCachedGmailToken();
    throw new GmailAuthError();
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error?: { message?: string } }).error?.message || `Gmail request failed (${res.status})`)
        : `Gmail request failed (${res.status})`;
    throw new Error(message);
  }

  return data as T;
}

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeaderWord(text: string): string {
  if (/^[\x20-\x7E]*$/.test(text)) {
    return text.replace(/[\r\n]+/g, ' ');
  }
  const bytes = new TextEncoder().encode(text.replace(/[\r\n]+/g, ' '));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function htmlToPlainText(html: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
    return (doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return '';
  }
}

function extractBodyAndAttachments(payload?: GmailMessagePart): {
  bodyText: string;
  attachmentNames: string[];
} {
  let plainText = '';
  let htmlFallback = '';
  const attachmentNames: string[] = [];

  const walk = (part?: GmailMessagePart) => {
    if (!part) return;
    if (part.filename && part.filename.trim().length > 0) {
      attachmentNames.push(part.filename.trim());
    }
    const mime = (part.mimeType || '').toLowerCase();
    if (part.body?.data && !part.filename) {
      if (mime === 'text/plain' && !plainText) {
        plainText = decodeBase64Url(part.body.data);
      } else if (mime === 'text/html' && !htmlFallback) {
        htmlFallback = decodeBase64Url(part.body.data);
      }
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);

  const bodyText = plainText.trim()
    ? plainText.trim()
    : htmlFallback
    ? htmlToPlainText(htmlFallback)
    : '';

  return { bodyText, attachmentNames };
}

function getHeader(headers: GmailMessageHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  return headers.find((h) => h.name.toLowerCase() === target)?.value || '';
}

export function parseGmailMessage(raw: GmailMessageRaw): GmailMessageSummary {
  const headers = raw.payload?.headers;
  const labelIds = raw.labelIds || [];
  const { bodyText, attachmentNames } = extractBodyAndAttachments(raw.payload);
  const internalDateMs = Number(raw.internalDate || 0) || 0;

  return {
    id: raw.id,
    threadId: raw.threadId,
    labelIds,
    snippet: (raw.snippet || '').trim(),
    from: getHeader(headers, 'From') || 'Unknown sender',
    to: getHeader(headers, 'To'),
    cc: getHeader(headers, 'Cc'),
    subject: getHeader(headers, 'Subject') || '(No subject)',
    date: getHeader(headers, 'Date') || (internalDateMs ? new Date(internalDateMs).toLocaleString() : ''),
    internalDateMs,
    messageIdHeader: getHeader(headers, 'Message-ID'),
    referencesHeader: getHeader(headers, 'References'),
    isUnread: labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
    bodyText: bodyText || (raw.snippet || '').trim(),
    attachmentNames,
  };
}

function buildRawRfc2822(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
  inReplyTo?: string;
  references?: string;
}): string {
  const lines: string[] = [
    `To: ${sanitizeHeaderValue(params.to)}`,
  ];
  if (params.cc && params.cc.trim()) {
    lines.push(`Cc: ${sanitizeHeaderValue(params.cc)}`);
  }
  lines.push(`Subject: ${encodeMimeHeaderWord(params.subject)}`);
  if (params.inReplyTo && params.inReplyTo.trim()) {
    lines.push(`In-Reply-To: ${sanitizeHeaderValue(params.inReplyTo)}`);
  }
  if (params.references && params.references.trim()) {
    lines.push(`References: ${sanitizeHeaderValue(params.references)}`);
  }
  lines.push('MIME-Version: 1.0');
  lines.push('Content-Type: text/plain; charset="UTF-8"');
  lines.push('Content-Transfer-Encoding: 8bit');
  lines.push('');
  lines.push(params.body.replace(/\r?\n/g, '\r\n'));

  return encodeBase64Url(lines.join('\r\n'));
}

export async function getGmailProfile(accessToken: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>('/profile', accessToken);
}

export async function listGmailLabels(accessToken: string): Promise<GmailLabel[]> {
  const res = await gmailFetch<{ labels?: GmailLabel[] }>('/labels', accessToken);
  return res.labels || [];
}

export async function createGmailLabel(accessToken: string, name: string): Promise<GmailLabel> {
  return gmailFetch<GmailLabel>('/labels', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      name: name.trim(),
      labelListVisibility: 'labelShow',
      messageListVisibility: 'show',
    }),
  });
}

export async function listGmailMessages(
  accessToken: string,
  options: {
    labelIds?: string[];
    q?: string;
    maxResults?: number;
    pageToken?: string;
  } = {}
): Promise<{ messages: GmailMessageSummary[]; nextPageToken?: string; resultSizeEstimate: number }> {
  const params = new URLSearchParams();
  params.set('maxResults', String(options.maxResults ?? 20));
  if (options.q && options.q.trim()) {
    params.set('q', options.q.trim());
  }
  if (options.pageToken) {
    params.set('pageToken', options.pageToken);
  }
  for (const labelId of options.labelIds || []) {
    params.append('labelIds', labelId);
  }

  const listRes = await gmailFetch<{
    messages?: { id: string; threadId: string }[];
    nextPageToken?: string;
    resultSizeEstimate?: number;
  }>(`/messages?${params.toString()}`, accessToken);

  const refs = listRes.messages || [];
  if (refs.length === 0) {
    return {
      messages: [],
      nextPageToken: listRes.nextPageToken,
      resultSizeEstimate: listRes.resultSizeEstimate || 0,
    };
  }

  const rawMessages = await Promise.all(
    refs.map((r) =>
      gmailFetch<GmailMessageRaw>(`/messages/${encodeURIComponent(r.id)}?format=full`, accessToken)
    )
  );

  return {
    messages: rawMessages.map(parseGmailMessage),
    nextPageToken: listRes.nextPageToken,
    resultSizeEstimate: listRes.resultSizeEstimate || rawMessages.length,
  };
}

export async function sendGmailMessage(
  accessToken: string,
  params: {
    to: string;
    cc?: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
    references?: string;
  }
): Promise<{ id: string; threadId: string }> {
  const raw = buildRawRfc2822(params);
  return gmailFetch<{ id: string; threadId: string }>('/messages/send', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      raw,
      ...(params.threadId ? { threadId: params.threadId } : {}),
    }),
  });
}

export async function createGmailDraft(
  accessToken: string,
  params: {
    to: string;
    cc?: string;
    subject: string;
    body: string;
    threadId?: string;
  }
): Promise<{ id: string }> {
  const raw = buildRawRfc2822(params);
  return gmailFetch<{ id: string }>('/drafts', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      message: {
        raw,
        ...(params.threadId ? { threadId: params.threadId } : {}),
      },
    }),
  });
}

export async function modifyGmailMessageLabels(
  accessToken: string,
  messageId: string,
  body: { addLabelIds?: string[]; removeLabelIds?: string[] }
): Promise<GmailMessageRaw> {
  return gmailFetch<GmailMessageRaw>(
    `/messages/${encodeURIComponent(messageId)}/modify`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function archiveGmailMessage(
  accessToken: string,
  messageId: string
): Promise<GmailMessageRaw> {
  return modifyGmailMessageLabels(accessToken, messageId, {
    removeLabelIds: ['INBOX'],
  });
}

export async function unarchiveGmailMessage(
  accessToken: string,
  messageId: string
): Promise<GmailMessageRaw> {
  return modifyGmailMessageLabels(accessToken, messageId, {
    addLabelIds: ['INBOX'],
  });
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(`/messages/${encodeURIComponent(messageId)}/trash`, accessToken, {
    method: 'POST',
  });
}

export async function deleteGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(`/messages/${encodeURIComponent(messageId)}`, accessToken, {
    method: 'DELETE',
  });
}

export async function getGmailVacationSettings(
  accessToken: string
): Promise<GmailVacationSettings> {
  return gmailFetch<GmailVacationSettings>('/settings/vacation', accessToken);
}

export async function updateGmailVacationSettings(
  accessToken: string,
  settings: GmailVacationSettings
): Promise<GmailVacationSettings> {
  return gmailFetch<GmailVacationSettings>('/settings/vacation', accessToken, {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
