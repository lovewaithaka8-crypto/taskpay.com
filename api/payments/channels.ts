import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleGetPaymentChannels } from '../../server/paystackInfra.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  const url = new URL(req.url || '/', 'http://localhost');
  const result = await handleGetPaymentChannels(url.searchParams.get('country') || 'KE');
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result.body));
}
