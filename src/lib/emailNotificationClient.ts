import { auth } from './firebase';

async function getIdTokenOrNull(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Fires an authenticated, non-blocking email notification trigger to the server.
 * Never throws and never breaks primary task, submission, or auth workflows.
 */
export async function triggerAutomatedEmail(params: {
  eventType: string;
  entityId?: string;
  discriminator?: string;
}): Promise<void> {
  try {
    const token = await getIdTokenOrNull();
    if (!token) return;
    await fetch('/api/emails/trigger', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
  } catch {
    // Intentionally non-blocking: email issues must never interrupt platform workflows
  }
}

async function authorizedJsonRequest<T = Record<string, unknown>>(
  url: string,
  options: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const token = await getIdTokenOrNull();
  if (!token) {
    return {
      ok: false,
      status: 401,
      data: { error: 'Sign in with an authorized account first.' } as T,
    };
  }
  const resp = await fetch(url, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let data: T;
  try {
    data = (await resp.json()) as T;
  } catch {
    data = {} as T;
  }
  return { ok: resp.ok, status: resp.status, data };
}

export async function fetchEmailOverview(filters?: {
  status?: string;
  eventType?: string;
  search?: string;
}) {
  const qs = new URLSearchParams();
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.eventType && filters.eventType !== 'all') qs.set('eventType', filters.eventType);
  if (filters?.search?.trim()) qs.set('search', filters.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return authorizedJsonRequest<Record<string, unknown>>(`/api/emails/overview${suffix}`);
}

export async function retryEmailById(eventId: string) {
  return authorizedJsonRequest<Record<string, unknown>>('/api/emails/admin/retry', {
    method: 'POST',
    body: { eventId },
  });
}

export async function processEmailRetryQueueNow() {
  return authorizedJsonRequest<Record<string, unknown>>('/api/emails/retry-queue', {
    method: 'POST',
  });
}

export async function saveEmailTemplateOverride(payload: {
  eventType: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaPath: string;
  active: boolean;
}) {
  return authorizedJsonRequest<Record<string, unknown>>('/api/emails/admin/templates', {
    method: 'POST',
    body: payload,
  });
}

export async function previewEmailTemplate(payload: {
  eventType: string;
  subject?: string;
  heading?: string;
  body?: string;
  ctaLabel?: string;
  ctaPath?: string;
}) {
  return authorizedJsonRequest<{
    ok?: boolean;
    error?: string;
    preview?: { subject: string; heading: string; html: string; text: string; ctaUrl: string };
  }>('/api/emails/admin/preview', {
    method: 'POST',
    body: payload,
  });
}

export async function sendAdminTestEmail(eventType: string) {
  return authorizedJsonRequest<Record<string, unknown>>('/api/emails/admin/test', {
    method: 'POST',
    body: { eventType },
  });
}

export async function saveEmailSystemSettings(payload: {
  senderName: string;
  senderEmail: string;
  supportEmail: string;
  autoNotificationsEnabled: boolean;
  maxRetries: number;
  retryBaseMinutes: number;
  adminAlertEmails: string[];
}) {
  return authorizedJsonRequest<Record<string, unknown>>('/api/emails/admin/settings', {
    method: 'POST',
    body: payload,
  });
}
