import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleEmailOverview } from '../../server/emailCore.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  const url = new URL(req.url || '/', 'https://taskpaycom.vercel.app');
  const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
  const result = await handleEmailOverview(auth, {
    status: url.searchParams.get('status') || undefined,
    eventType: url.searchParams.get('eventType') || undefined,
    search: url.searchParams.get('search') || undefined,
  });
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result.body));
}
