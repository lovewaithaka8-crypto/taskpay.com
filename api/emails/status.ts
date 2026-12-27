import type { IncomingMessage, ServerResponse } from 'node:http';
import { getEmailProviderStatus } from '../../server/emailCore.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  const s = getEmailProviderStatus();
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      provider: s.provider,
      readyToSend: s.readyToSend,
      readyForWebhooks: s.readyForWebhooks,
    })
  );
}
