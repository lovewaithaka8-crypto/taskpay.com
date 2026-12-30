import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleGetBanks } from '../../server/paystackInfra.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  const url = new URL(req.url || '/', 'http://localhost');
  const result = await handleGetBanks(
    url.searchParams.get('country') || 'KE',
    url.searchParams.get('currency') || undefined
  );
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result.body));
}
