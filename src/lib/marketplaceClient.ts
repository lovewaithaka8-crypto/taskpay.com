import { auth } from './firebase';

export interface MarketplaceApiResponse {
  ok: boolean;
  status: number;
  adminUnavailable?: boolean;
  error?: string;
  rewardCredited?: boolean;
  alreadyCredited?: boolean;
  workerNetAmount?: number;
  platformFeeAmount?: number;
  transactionId?: string;
  declinedCount?: number;
  persistedServerSide?: boolean;
}

async function getBearerHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to continue.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function callAcceptProposalApi(params: {
  proposalId: string;
  feedback?: string;
}): Promise<MarketplaceApiResponse> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch('/api/marketplace/accept-proposal', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) {
      return {
        ok: true,
        status: res.status,
        declinedCount: typeof data['declinedCount'] === 'number' ? data['declinedCount'] : 0,
        persistedServerSide: true,
      };
    }
    return {
      ok: false,
      status: res.status,
      adminUnavailable: data['code'] === 'ADMIN_DB_UNAVAILABLE',
      error: typeof data['error'] === 'string' ? data['error'] : 'Could not accept proposal.',
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      adminUnavailable: true,
      error: err instanceof Error ? err.message : 'Network error.',
    };
  }
}

export async function callReviewWorkApi(params: {
  taskId: string;
  decision: 'approve' | 'correction' | 'under_admin_review' | 'cancel';
  notes?: string;
  submissionId?: string;
}): Promise<MarketplaceApiResponse> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch('/api/marketplace/review-work', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) {
      return {
        ok: true,
        status: res.status,
        rewardCredited: Boolean(data['rewardCredited']),
        alreadyCredited: Boolean(data['alreadyCredited']),
        workerNetAmount: typeof data['workerNetAmount'] === 'number' ? data['workerNetAmount'] : undefined,
        platformFeeAmount: typeof data['platformFeeAmount'] === 'number' ? data['platformFeeAmount'] : undefined,
        transactionId: typeof data['transactionId'] === 'string' ? data['transactionId'] : undefined,
        persistedServerSide: true,
      };
    }
    return {
      ok: false,
      status: res.status,
      adminUnavailable: data['code'] === 'ADMIN_DB_UNAVAILABLE',
      error: typeof data['error'] === 'string' ? data['error'] : 'Review action failed.',
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      adminUnavailable: true,
      error: err instanceof Error ? err.message : 'Network error.',
    };
  }
}
