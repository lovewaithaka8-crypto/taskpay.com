import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleAdminManualVerify,
  handleAdminReviewWithdrawal,
  handleInitializeActivation,
  handlePaymentStatus,
  handlePaystackWebhook,
  handleRequestWithdrawal,
  handleVerifyActivation,
} from './server/paystackCore.js';
import {
  handleAdminInitiateRefund,
  handleAdminWalletAdjust,
  handleEnsurePaystackCustomer,
  handleFinanceOverview,
  handleGetBanks,
  handleGetMyDva,
  handleGetPaymentChannels,
  handleInitializeDeposit,
  handleRequeryDva,
  handleRequestDva,
  handleRunReconciliation,
  handleVerifyDeposit,
} from './server/paystackInfra.js';
import {
  handleAdminCreateAccessGrant,
  handleAdminGetCommercialControl,
  handleAdminManagePremium,
  handleAdminRevokeAccessGrant,
  handleAdminSaveCommercialSettings,
  handleGetPublicCommercialPolicy,
  handleInitializePremiumCheckout,
  handleVerifyPremiumCheckout,
  handleWithdrawalFeePreview,
} from './server/commercialCore.js';
import {
  getEmailProviderStatus,
  handleEmailAdminPreview,
  handleEmailAdminRetry,
  handleEmailAdminSaveSettings,
  handleEmailAdminSaveTemplate,
  handleEmailAdminSendTest,
  handleEmailOverview,
  handleProcessEmailTrigger,
  handleProcessRetryQueue,
  handleResendWebhook,
} from './server/emailCore.js';
import {
  handleAcceptProposal,
  handleMarketplaceStatus,
  handleReviewWork,
} from './server/marketplaceCore.js';
import { handleGetOnboardingStatus } from './server/onboardingGuard.js';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env['NODE_ENV'] === 'production';
const port = Number(process.env['PORT']) || 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Capture exact raw body for Paystack webhook HMAC-SHA512 signature validation
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = Buffer.from(buf);
      },
    })
  );

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'taskpay-api' });
  });

  // Server-evaluated client onboarding compliance status
  app.get('/api/onboarding/status', async (req: Request, res: Response) => {
    const result = await handleGetOnboardingStatus(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  // Payment config & admin integration status
  app.get('/api/payments/status', async (req: Request, res: Response) => {
    const result = await handlePaymentStatus(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  // Initialize one-time KSh 50 workplace activation checkout
  app.post('/api/payments/initialize-activation', async (req: Request, res: Response) => {
    const result = await handleInitializeActivation(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Verify activation payment server-side and unlock workplace
  app.post('/api/payments/verify-activation', async (req: Request, res: Response) => {
    const result = await handleVerifyActivation(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Admin manual payment verification
  app.post('/api/payments/admin/verify', async (req: Request, res: Response) => {
    const result = await handleAdminManualVerify(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Student KES withdrawal request with 25% charge
  app.post('/api/payments/withdrawals/request', async (req: Request, res: Response) => {
    const result = await handleRequestWithdrawal(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Super Admin approve / reject / initiate Paystack transfer
  app.post('/api/payments/withdrawals/review', async (req: Request, res: Response) => {
    const result = await handleAdminReviewWithdrawal(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Supported country/currency payment channels (honest merchant capability matrix)
  app.get('/api/payments/channels', async (req: Request, res: Response) => {
    const country = typeof req.query['country'] === 'string' ? req.query['country'] : 'KE';
    const result = await handleGetPaymentChannels(country);
    res.status(result.status).json(result.body);
  });

  // Live supported banks list from Paystack
  app.get('/api/payments/banks', async (req: Request, res: Response) => {
    const country = typeof req.query['country'] === 'string' ? req.query['country'] : 'KE';
    const currency = typeof req.query['currency'] === 'string' ? req.query['currency'] : undefined;
    const result = await handleGetBanks(country, currency);
    res.status(result.status).json(result.body);
  });

  // Paystack customer creation (requires explicit consent)
  app.post('/api/payments/customer/ensure', async (req: Request, res: Response) => {
    const result = await handleEnsurePaystackCustomer(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Unified wallet deposits (M-PESA STK Push + Hosted Checkout)
  app.post('/api/payments/deposits/initialize', async (req: Request, res: Response) => {
    const result = await handleInitializeDeposit(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/deposits/verify', async (req: Request, res: Response) => {
    const result = await handleVerifyDeposit(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Dedicated Virtual Accounts (strictly NGN / approved merchants only)
  app.get('/api/payments/dva/me', async (req: Request, res: Response) => {
    const result = await handleGetMyDva(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/dva/request', async (req: Request, res: Response) => {
    const result = await handleRequestDva(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/dva/requery', async (req: Request, res: Response) => {
    const result = await handleRequeryDva(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Finance Control Centre admin APIs
  app.get('/api/payments/admin/overview', async (req: Request, res: Response) => {
    const result = await handleFinanceOverview(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/admin/refunds/initiate', async (req: Request, res: Response) => {
    const result = await handleAdminInitiateRefund(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/admin/wallet-adjust', async (req: Request, res: Response) => {
    const result = await handleAdminWalletAdjust(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/payments/admin/reconcile', async (req: Request, res: Response) => {
    const result = await handleRunReconciliation(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  // TASKPAY Commercial Control (Registration, Premium, Enforcement, Withdrawal Fees, Free Access Grants)
  app.get('/api/commercial/policy', async (_req: Request, res: Response) => {
    const result = await handleGetPublicCommercialPolicy();
    res.status(result.status).json(result.body);
  });

  app.post('/api/commercial/withdrawal-preview', async (req: Request, res: Response) => {
    const result = await handleWithdrawalFeePreview(req.body);
    res.status(result.status).json(result.body);
  });

  app.get('/api/commercial/admin/settings', async (req: Request, res: Response) => {
    const result = await handleAdminGetCommercialControl(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  app.post('/api/commercial/admin/settings', async (req: Request, res: Response) => {
    const result = await handleAdminSaveCommercialSettings(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/commercial/admin/grants', async (req: Request, res: Response) => {
    const result = await handleAdminCreateAccessGrant(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/commercial/admin/grants/revoke', async (req: Request, res: Response) => {
    const result = await handleAdminRevokeAccessGrant(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/commercial/admin/premium/manage', async (req: Request, res: Response) => {
    const result = await handleAdminManagePremium(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/commercial/premium/initialize', async (req: Request, res: Response) => {
    const result = await handleInitializePremiumCheckout(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  app.post('/api/commercial/premium/verify', async (req: Request, res: Response) => {
    const result = await handleVerifyPremiumCheckout(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Paystack webhook handler (supports both /api/webhooks/paystack and legacy /api/payments/webhook)
  const webhookRouteHandler = async (req: RawBodyRequest, res: Response) => {
    const raw = req.rawBody ?? Buffer.alloc(0);
    const paystackSig = req.headers['paystack-signature'];
    const legacySig = req.headers['x-paystack-signature'];
    const result = await handlePaystackWebhook(raw, {
      paystackSignatureHeader: typeof paystackSig === 'string' ? paystackSig : undefined,
      legacySignatureHeader: typeof legacySig === 'string' ? legacySig : undefined,
      asyncDispatch: true,
    });
    res.status(result.status).json(result.body);
  };

  app.post('/api/webhooks/paystack', webhookRouteHandler);
  app.post('/api/payments/webhook', webhookRouteHandler);

  // Automated Email Notification Engine API
  app.get('/api/emails/status', (_req: Request, res: Response) => {
    const s = getEmailProviderStatus();
    res.json({
      provider: s.provider,
      readyToSend: s.readyToSend,
      readyForWebhooks: s.readyForWebhooks,
    });
  });

  app.get('/api/emails/overview', async (req: Request, res: Response) => {
    const result = await handleEmailOverview(req.headers.authorization, {
      status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
      eventType: typeof req.query['eventType'] === 'string' ? req.query['eventType'] : undefined,
      search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
    });
    res.status(result.status).json(result.body);
  });

  app.post('/api/emails/trigger', async (req: Request, res: Response) => {
    const result = await handleProcessEmailTrigger(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/emails/retry-queue', async (req: Request, res: Response) => {
    const result = await handleProcessRetryQueue(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  app.post('/api/emails/admin/retry', async (req: Request, res: Response) => {
    const result = await handleEmailAdminRetry(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/emails/admin/templates', async (req: Request, res: Response) => {
    const result = await handleEmailAdminSaveTemplate(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/emails/admin/preview', async (req: Request, res: Response) => {
    const result = await handleEmailAdminPreview(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/emails/admin/test', async (req: Request, res: Response) => {
    const result = await handleEmailAdminSendTest(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/emails/admin/settings', async (req: Request, res: Response) => {
    const result = await handleEmailAdminSaveSettings(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Resend delivery webhook handler (verifies Svix HMAC-SHA256 against exact raw bytes)
  app.post('/api/webhooks/resend', async (req: RawBodyRequest, res: Response) => {
    const raw = req.rawBody ?? Buffer.alloc(0);
    const svixId = req.headers['svix-id'] ?? req.headers['webhook-id'];
    const svixTs = req.headers['svix-timestamp'] ?? req.headers['webhook-timestamp'];
    const svixSig = req.headers['svix-signature'] ?? req.headers['webhook-signature'];
    const result = await handleResendWebhook(raw, {
      svixId: typeof svixId === 'string' ? svixId : undefined,
      svixTimestamp: typeof svixTs === 'string' ? svixTs : undefined,
      svixSignature: typeof svixSig === 'string' ? svixSig : undefined,
    });
    res.status(result.status).json(result.body);
  });

  // Marketplace lifecycle server routes (token-verified, atomic wallet credits)
  app.get('/api/marketplace/status', async (_req: Request, res: Response) => {
    const result = await handleMarketplaceStatus();
    res.status(result.status).json(result.body);
  });

  app.post('/api/marketplace/accept-proposal', async (req: Request, res: Response) => {
    const result = await handleAcceptProposal(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/marketplace/review-work', async (req: Request, res: Response) => {
    const result = await handleReviewWork(req.headers.authorization, req.body);
    res.status(result.status).json(result.body);
  });

  // Unknown API route fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Safe error handler (never leaks stack traces)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[TASKPAY API]', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const hmrDisabled = process.env['DISABLE_HMR'] === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`TASKPAY.COM server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed starting server:', err);
  process.exit(1);
});
