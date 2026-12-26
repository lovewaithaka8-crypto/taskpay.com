import { PaymentGatewayConfig, ExchangeRateRecord, CurrencySettingsDoc } from './types';

export const BASE_ACCOUNTING_CURRENCY = 'USD';
export const BASE_ACCOUNTING_SYMBOL = '$';

export const SUPPORTED_CURRENCY_CATALOG: Array<{
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  notes: string;
}> = [
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2, notes: 'Primary platform accounting currency' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KES', decimals: 2, notes: 'Safaricom M-Pesa, Airtel KE, Equity, KCB' },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'UGX', decimals: 0, notes: 'Regional mobile money & bank settlements' },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TZS', decimals: 0, notes: 'Regional mobile money settlements' },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', decimals: 2, notes: 'Paystack & Flutterwave supported channel' },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', decimals: 2, notes: 'Paystack & Flutterwave supported channel' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', decimals: 2, notes: 'Paystack & Flutterwave supported channel' },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2, notes: 'PayPal & international cards' },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2, notes: 'PayPal & international cards' },
];

export const DEFAULT_CURRENCY_SETTINGS: CurrencySettingsDoc = {
  primaryCurrency: 'USD',
  currencySymbol: '$',
  collectionsEnabled: true,
  withdrawalsEnabled: true,
  supportedCurrencies: ['USD', 'KES', 'UGX', 'TZS', 'NGN', 'GHS', 'ZAR', 'EUR', 'GBP'],
  defaultConversionSpreadPercent: 1.5,
  highValuePayoutThresholdUsd: 100,
  requireDualApprovalAboveUsd: 250,
  exchangeRateSource: 'Manual Super Admin Verified Rate',
};

/**
 * Extensible default provider catalog for all 7 confirmed TASKPAY.COM gateways.
 * NOTE: None of these are marked live_active until real merchant credentials,
 * country eligibility, and live webhook verification are completed.
 */
export const DEFAULT_PAYMENT_GATEWAYS: PaymentGatewayConfig[] = [
  {
    id: 'mpesa',
    name: 'Safaricom M-Pesa',
    providerType: 'mobile_money',
    collectionsEnabled: true,
    withdrawalsEnabled: true,
    supportedCountries: ['Kenya'],
    supportedCurrencies: ['KES'],
    settlementCurrencies: ['KES'],
    integrationStatus: 'awaiting_configuration',
    environment: 'sandbox',
    accountStatus: 'pending_verification',
    collectionFeePercent: 0,
    collectionFeeFixedUsd: 0,
    withdrawalFeePercent: 0,
    withdrawalFeeFixedUsd: 0.25,
    conversionFeePercent: 1.5,
    minCollectionUsd: 1,
    maxCollectionUsd: 1000,
    minWithdrawalUsd: 5,
    maxWithdrawalUsd: 500,
    apiDocumentationUrl: 'https://developer.safaricom.co.ke/apis/GettingStarted',
    capabilitiesNote: 'Safaricom Daraja STK Push collections (KES) and B2C disbursements (subject to Paybill/Till business account approval).',
    requiredEnvKeys: ['MPESA_CONSUMER_KEY', 'MPESA_CONSUMER_SECRET', 'MPESA_SHORTCODE', 'MPESA_PASSKEY', 'MPESA_B2C_INITIATOR'],
  },
  {
    id: 'airtel_money',
    name: 'Airtel Money',
    providerType: 'mobile_money',
    collectionsEnabled: true,
    withdrawalsEnabled: true,
    supportedCountries: ['Kenya', 'Uganda', 'Tanzania', 'Rwanda'],
    supportedCurrencies: ['KES', 'UGX', 'TZS'],
    settlementCurrencies: ['KES', 'UGX', 'TZS'],
    integrationStatus: 'awaiting_configuration',
    environment: 'sandbox',
    accountStatus: 'pending_verification',
    collectionFeePercent: 0,
    collectionFeeFixedUsd: 0,
    withdrawalFeePercent: 0,
    withdrawalFeeFixedUsd: 0.25,
    conversionFeePercent: 1.5,
    minCollectionUsd: 1,
    maxCollectionUsd: 1000,
    minWithdrawalUsd: 5,
    maxWithdrawalUsd: 500,
    apiDocumentationUrl: 'https://developers.airtel.africa/',
    capabilitiesNote: 'Official Airtel Money API. Verify country-specific collection and disbursement permissions before live activation.',
    requiredEnvKeys: ['AIRTEL_CLIENT_ID', 'AIRTEL_CLIENT_SECRET', 'AIRTEL_PIN_ENCRYPTED'],
  },
  {
    id: 'paystack',
    name: 'Paystack',
    providerType: 'aggregator',
    collectionsEnabled: true,
    withdrawalsEnabled: false,
    supportedCountries: ['Kenya', 'Nigeria', 'Ghana', 'South Africa'],
    supportedCurrencies: ['KES', 'NGN', 'GHS', 'ZAR', 'USD'],
    settlementCurrencies: ['KES', 'NGN', 'GHS', 'ZAR', 'USD'],
    integrationStatus: 'awaiting_configuration',
    environment: 'sandbox',
    accountStatus: 'pending_verification',
    collectionFeePercent: 1.5,
    collectionFeeFixedUsd: 0,
    withdrawalFeePercent: 0.5,
    withdrawalFeeFixedUsd: 0.2,
    conversionFeePercent: 1.5,
    minCollectionUsd: 1,
    maxCollectionUsd: 2500,
    minWithdrawalUsd: 5,
    maxWithdrawalUsd: 500,
    apiDocumentationUrl: 'https://paystack.com/docs/api/',
    capabilitiesNote: 'Supports card & mobile money collections including M-Pesa in Kenya. Verify transfer/payout eligibility per country before enabling withdrawals.',
    requiredEnvKeys: ['PAYSTACK_SECRET_KEY', 'PAYSTACK_WEBHOOK_SECRET'],
  },
  {
    id: 'flutterwave',
    name: 'Flutterwave',
    providerType: 'aggregator',
    collectionsEnabled: true,
    withdrawalsEnabled: false,
    supportedCountries: ['Kenya', 'Uganda', 'Tanzania', 'Rwanda', 'Nigeria', 'Ghana', 'South Africa'],
    supportedCurrencies: ['KES', 'UGX', 'TZS', 'NGN', 'GHS', 'ZAR', 'USD', 'GBP', 'EUR'],
    settlementCurrencies: ['USD', 'KES', 'NGN', 'GHS'],
    integrationStatus: 'awaiting_configuration',
    environment: 'sandbox',
    accountStatus: 'pending_verification',
    collectionFeePercent: 2.9,
    collectionFeeFixedUsd: 0,
    withdrawalFeePercent: 1.0,
    withdrawalFeeFixedUsd: 0.25,
    conversionFeePercent: 1.5,
    minCollectionUsd: 1,
    maxCollectionUsd: 5000,
    minWithdrawalUsd: 5,
    maxWithdrawalUsd: 1000,
    apiDocumentationUrl: 'https://developer.flutterwave.com/docs',
    capabilitiesNote: 'Kenyan M-Pesa collections use KES. Verify payout transfer approval and settlement currencies before activating withdrawals.',
    requiredEnvKeys: ['FLUTTERWAVE_SECRET_KEY', 'FLUTTERWAVE_WEBHOOK_HASH'],
  },
  {
    id: 'paypal',
    name: 'PayPal',
    providerType: 'global_wallet',
    collectionsEnabled: true,
    withdrawalsEnabled: true,
    supportedCountries: ['Kenya', 'United States', 'United Kingdom', 'Canada', 'South Africa', 'Global Eligible'],
    supportedCurrencies: ['USD', 'EUR', 'GBP'],
    settlementCurrencies: ['USD', 'EUR', 'GBP'],
    integrationStatus: 'awaiting_configuration',
    environment: 'sandbox',
    accountStatus: 'pending_verification',
    collectionFeePercent: 3.49,
    collectionFeeFixedUsd: 0.49,
    withdrawalFeePercent: 2.0,
    withdrawalFeeFixedUsd: 0,
    conversionFeePercent: 0,
    minCollectionUsd: 1,
    maxCollectionUsd: 10000,
    minWithdrawalUsd: 5,
    maxWithdrawalUsd: 2000,
    apiDocumentationUrl: 'https://developer.paypal.com/payouts/supported-features',
    capabilitiesNote: 'Official PayPal REST API. Separate controls for international collections and Payouts API. Verify business account country eligibility before live use.',
    requiredEnvKeys: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID'],
  },
  {
    id: 'equity_bank',
    name: 'Equity Bank',
    providerType: 'bank',
    collectionsEnabled: false,
    withdrawalsEnabled: true,
    supportedCountries: ['Kenya', 'Uganda', 'Tanzania', 'Rwanda'],
    supportedCurrencies: ['KES', 'USD'],
    settlementCurrencies: ['KES', 'USD'],
    integrationStatus: 'awaiting_configuration',
    environment: 'sandbox',
    accountStatus: 'pending_verification',
    collectionFeePercent: 0,
    collectionFeeFixedUsd: 0,
    withdrawalFeePercent: 0,
    withdrawalFeeFixedUsd: 0.5,
    conversionFeePercent: 1.5,
    minCollectionUsd: 10,
    maxCollectionUsd: 20000,
    minWithdrawalUsd: 10,
    maxWithdrawalUsd: 5000,
    apiDocumentationUrl: 'https://developers.equitybankgroup.com/',
    capabilitiesNote: 'Requires approved merchant agreement and Jenga API onboarding. Currently supports manual bank reference reconciliation only.',
    requiredEnvKeys: ['EQUITY_API_KEY', 'EQUITY_MERCHANT_CODE', 'EQUITY_PRIVATE_KEY'],
  },
  {
    id: 'kcb_bank',
    name: 'KCB Bank',
    providerType: 'bank',
    collectionsEnabled: false,
    withdrawalsEnabled: true,
    supportedCountries: ['Kenya', 'Uganda', 'Tanzania', 'Rwanda'],
    supportedCurrencies: ['KES', 'USD'],
    settlementCurrencies: ['KES', 'USD'],
    integrationStatus: 'awaiting_configuration',
    environment: 'sandbox',
    accountStatus: 'pending_verification',
    collectionFeePercent: 0,
    collectionFeeFixedUsd: 0,
    withdrawalFeePercent: 0,
    withdrawalFeeFixedUsd: 0.5,
    conversionFeePercent: 1.5,
    minCollectionUsd: 10,
    maxCollectionUsd: 20000,
    minWithdrawalUsd: 10,
    maxWithdrawalUsd: 5000,
    apiDocumentationUrl: 'https://developer.buni.kcbgroup.com/',
    capabilitiesNote: 'Requires KCB Buni merchant approval. Currently supports manual bank reference tracking and statement reconciliation only.',
    requiredEnvKeys: ['KCB_CONSUMER_KEY', 'KCB_CONSUMER_SECRET', 'KCB_ACCOUNT_NUMBER'],
  },
];

export interface FxConversionPreview {
  usdAmount: number;
  destinationCurrency: string;
  exchangeRate: number;
  rateSource: string;
  providerFeeUsd: number;
  conversionFeeUsd: number;
  totalFeeUsd: number;
  netUsdAmount: number;
  estimatedDestinationAmount: number;
  hasConversion: boolean;
}

/**
 * Finds the active exchange rate for converting USD -> targetCurrency.
 * Returns null if no trusted rate has been configured in Firestore.
 */
export function findExchangeRate(
  rates: ExchangeRateRecord[],
  targetCurrency: string
): ExchangeRateRecord | null {
  const code = targetCurrency.toUpperCase();
  if (code === BASE_ACCOUNTING_CURRENCY) {
    return {
      id: 'USD_USD',
      baseCurrency: 'USD',
      quoteCurrency: 'USD',
      rate: 1,
      source: 'Base Accounting Currency (1:1)',
      status: 'active',
      updatedAt: new Date().toISOString(),
    };
  }
  const active = rates
    .filter(
      (r) =>
        r.status === 'active' &&
        r.baseCurrency.toUpperCase() === 'USD' &&
        r.quoteCurrency.toUpperCase() === code &&
        r.rate > 0
    )
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return active[0] || null;
}

/**
 * Calculates a transparent withdrawal preview showing fees, conversion charges,
 * exchange rate, and estimated amount the student receives in destination currency.
 */
export function calculateWithdrawalPreview(params: {
  usdAmount: number;
  gateway: PaymentGatewayConfig | undefined;
  destinationCurrency: string;
  rateRecord: ExchangeRateRecord | null;
  globalWithdrawalFeeUsd?: number;
  globalSpreadPercent?: number;
}): FxConversionPreview {
  const usd = Math.max(0, Number(params.usdAmount) || 0);
  const code = (params.destinationCurrency || 'USD').toUpperCase();
  const hasConversion = code !== BASE_ACCOUNTING_CURRENCY;

  const pctFee = params.gateway ? params.gateway.withdrawalFeePercent / 100 : 0;
  const fixedFee = params.gateway
    ? params.gateway.withdrawalFeeFixedUsd
    : params.globalWithdrawalFeeUsd || 0;
  const providerFeeUsd = Number((usd * pctFee + fixedFee).toFixed(2));

  const convPct = hasConversion
    ? (params.gateway?.conversionFeePercent ?? params.globalSpreadPercent ?? 0) / 100
    : 0;
  const conversionFeeUsd = hasConversion ? Number((usd * convPct).toFixed(2)) : 0;
  const totalFeeUsd = Number((providerFeeUsd + conversionFeeUsd).toFixed(2));
  const netUsdAmount = Math.max(0, Number((usd - totalFeeUsd).toFixed(2)));

  const exchangeRate = hasConversion ? (params.rateRecord?.rate || 0) : 1;
  const estimatedDestinationAmount =
    hasConversion && exchangeRate > 0
      ? Number((netUsdAmount * exchangeRate).toFixed(code === 'UGX' || code === 'TZS' ? 0 : 2))
      : netUsdAmount;

  return {
    usdAmount: usd,
    destinationCurrency: code,
    exchangeRate,
    rateSource: params.rateRecord?.source || (hasConversion ? 'Rate not configured yet' : 'Base Currency (USD)'),
    providerFeeUsd,
    conversionFeeUsd,
    totalFeeUsd,
    netUsdAmount,
    estimatedDestinationAmount,
    hasConversion,
  };
}
