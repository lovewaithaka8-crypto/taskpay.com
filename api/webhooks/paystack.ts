import type { IncomingMessage, ServerResponse } from 'node:http';
import { handlePaystackWebhook } from '../../server/paystackCore.js';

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

  const paystackSig =
    typeof req.headers['paystack-signature'] === 'string'
      ? req.headers['paystack-signature']
      : undefined;
  const legacySig =
    typeof req.headers['x-paystack-signature'] === 'string'
      ? req.headers['x-paystack-signature']
      : undefined;

  const result = await handlePaystackWebhook(rawBody, {
    paystackSignatureHeader: paystackSig,
    legacySignatureHeader: legacySig,
    asyncDispatch: false,
  });

  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result.body));
}
