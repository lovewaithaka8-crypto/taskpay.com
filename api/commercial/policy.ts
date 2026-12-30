import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleGetPublicCommercialPolicy } from '../../server/commercialCore.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  const result = await handleGetPublicCommercialPolicy();
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result.body));
}
