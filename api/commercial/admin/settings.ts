import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleAdminGetCommercialControl, handleAdminSaveCommercialSettings } from '../../../server/commercialCore.js';

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
  if (req.method === 'GET') {
    const result = await handleAdminGetCommercialControl(auth);
    res.statusCode = result.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(result.body));
    return;
  }
  if (req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const result = await handleAdminSaveCommercialSettings(auth, body);
      res.statusCode = result.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(result.body));
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Invalid JSON request body.' }));
    }
    return;
  }
  res.statusCode = 405;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: 'Method not allowed' }));
}
