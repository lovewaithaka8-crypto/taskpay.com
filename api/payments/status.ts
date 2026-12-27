import type { IncomingMessage, ServerResponse } from 'node:http';
import { handlePaymentStatus } from '../../server/paystackCore.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
  const result = await handlePaymentStatus(auth);
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result.body));
}
