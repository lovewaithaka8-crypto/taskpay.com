import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleResendWebhook } from '../../server/emailCore.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const rawBody = Buffer.concat(chunks);

  const svixId = req.headers['svix-id'] ?? req.headers['webhook-id'];
  const svixTs = req.headers['svix-timestamp'] ?? req.headers['webhook-timestamp'];
  const svixSig = req.headers['svix-signature'] ?? req.headers['webhook-signature'];

  const result = await handleResendWebhook(rawBody, {
    svixId: typeof svixId === 'string' ? svixId : undefined,
    svixTimestamp: typeof svixTs === 'string' ? svixTs : undefined,
    svixSignature: typeof svixSig === 'string' ? svixSig : undefined,
  });

  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result.body));
}
