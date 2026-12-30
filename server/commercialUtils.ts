export type RegistrationStatus = 'open' | 'closed' | 'suspended' | 'invitation_only';
export type RegistrationMode = 'free' | 'paid';

export type PremiumEnforcementStage =
  | 'during_registration'
  | 'after_registration'
  | 'before_workspace'
  | 'before_posting_tasks'
  | 'before_submitting_proposals'
  | 'before_premium_features'
  | 'after_free_period'
  | 'manual';

export type WithdrawalFeeType = 'percentage' | 'fixed' | 'combined';

export interface CurrencyWithdrawalFeeRule {
  feeType: WithdrawalFeeType;
  percentageFee: number;
  fixedFee: number;
  minFee: number;
  maxFee: number; // 0 = uncapped
  minWithdrawal: number;
  maxWithdrawal: number;
}

export interface CommercialControlSettings {
  // 1. Registration Control
  registrationStatus: RegistrationStatus;
  registrationMode: RegistrationMode;
  activationFeeKes: number;
  activationCurrency: 'KES';
  registrationSuspensionMessage: string;

  // 2. Premium Management & Payment Enforcement
  premiumEnabled: boolean;
  premiumIsFree: boolean;
  premiumPriceKes: number;
  premiumCurrency: 'KES' | 'NGN' | 'GHS' | 'ZAR';
  premiumDurationDays: number;
  premiumAutoRenewEnabled: boolean;
  enforcementStage: PremiumEnforcementStage;
  freePeriodDays: number;
  manualEnforcementNote: string;

  // 3. Withdrawal Fee Management (mandatory 25% by default; reducible to 0)
  withdrawalFeeMandatoryDefault: boolean;
  withdrawalFeeType: WithdrawalFeeType;
  withdrawalPercentageFee: number;
  withdrawalFixedFee: number;
  withdrawalMinFee: number;
  withdrawalMaxFee: number; // 0 = uncapped
  minWithdrawalAmount: number;
  maxWithdrawalAmount: number;
  currencyFees: Record<string, CurrencyWithdrawalFeeRule>;

  // 4. Global Free Access Controls
  globalFreeRegistration: boolean;
  globalFreePremium: boolean;
  globalFreePremiumExpiresAt: string | null;

  // Metadata
  updatedAt?: string;
  updatedBy?: string;
  updatedByEmail?: string;
}

export const DEFAULT_COMMERCIAL_SETTINGS: CommercialControlSettings = {
  registrationStatus: 'open',
  registrationMode: 'paid',
  activationFeeKes: 50,
  activationCurrency: 'KES',
  registrationSuspensionMessage: 'New registrations are temporarily paused. Please check back soon.',

  premiumEnabled: false,
  premiumIsFree: false,
  premiumPriceKes: 500,
  premiumCurrency: 'KES',
  premiumDurationDays: 30,
  premiumAutoRenewEnabled: false,
  enforcementStage: 'before_workspace',
  freePeriodDays: 7,
  manualEnforcementNote: '',

  withdrawalFeeMandatoryDefault: true,
  withdrawalFeeType: 'percentage',
  withdrawalPercentageFee: 25,
  withdrawalFixedFee: 0,
  withdrawalMinFee: 0,
  withdrawalMaxFee: 0,
  minWithdrawalAmount: 100,
  maxWithdrawalAmount: 150000,
  currencyFees: {},

  globalFreeRegistration: false,
  globalFreePremium: false,
  globalFreePremiumExpiresAt: null,
};

export interface CommercialWithdrawalBreakdown {
  requestedAmount: number;
  currency: string;
  feeType: WithdrawalFeeType;
  percentageFee: number;
  fixedFee: number;
  rawFee: number;
  appliedFee: number;
  payableAmount: number;
  minWithdrawal: number;
  maxWithdrawal: number;
  effectivePercent: number;
  isZeroFee: boolean;
}

/**
 * Computes exact withdrawal fee using Commercial Control rules (including currency overrides and 0% waivers).
 */
export function computeCommercialWithdrawalFee(
  requestedAmountRaw: number,
  currencyRaw: string = 'KES',
  settings: CommercialControlSettings = DEFAULT_COMMERCIAL_SETTINGS
): CommercialWithdrawalBreakdown {
  const currency = String(currencyRaw || 'KES').toUpperCase();
  const override = settings.currencyFees?.[currency];

  const rule: CurrencyWithdrawalFeeRule = override
    ? {
        feeType: override.feeType || settings.withdrawalFeeType,
        percentageFee: clampNumber(override.percentageFee, 0, 90, settings.withdrawalPercentageFee),
        fixedFee: clampNumber(override.fixedFee, 0, 1_000_000, 0),
        minFee: clampNumber(override.minFee, 0, 1_000_000, 0),
        maxFee: clampNumber(override.maxFee, 0, 1_000_000, 0),
        minWithdrawal: clampNumber(override.minWithdrawal, 1, 10_000_000, settings.minWithdrawalAmount),
        maxWithdrawal: clampNumber(override.maxWithdrawal, 1, 100_000_000, settings.maxWithdrawalAmount),
      }
    : {
        feeType: settings.withdrawalFeeType,
        percentageFee: clampNumber(settings.withdrawalPercentageFee, 0, 90, 25),
        fixedFee: clampNumber(settings.withdrawalFixedFee, 0, 1_000_000, 0),
        minFee: clampNumber(settings.withdrawalMinFee, 0, 1_000_000, 0),
        maxFee: clampNumber(settings.withdrawalMaxFee, 0, 1_000_000, 0),
        minWithdrawal: clampNumber(settings.minWithdrawalAmount, 1, 10_000_000, 100),
        maxWithdrawal: clampNumber(settings.maxWithdrawalAmount, 1, 100_000_000, 150000),
      };

  const amount = Number(requestedAmountRaw);
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      requestedAmount: 0,
      currency,
      feeType: rule.feeType,
      percentageFee: rule.percentageFee,
      fixedFee: rule.fixedFee,
      rawFee: 0,
      appliedFee: 0,
      payableAmount: 0,
      minWithdrawal: rule.minWithdrawal,
      maxWithdrawal: rule.maxWithdrawal,
      effectivePercent: 0,
      isZeroFee: true,
    };
  }

  const roundedAmount = Number(amount.toFixed(2));
  let rawFee = 0;
  if (rule.feeType === 'percentage') {
    rawFee = (roundedAmount * rule.percentageFee) / 100;
  } else if (rule.feeType === 'fixed') {
    rawFee = rule.fixedFee;
  } else {
    rawFee = (roundedAmount * rule.percentageFee) / 100 + rule.fixedFee;
  }

  let applied = rawFee;
  // Respect min/max fee bounds only when fee rules are non-zero (admin setting fee to 0 stays strictly 0!)
  const zeroByConfig =
    (rule.feeType === 'percentage' && rule.percentageFee === 0) ||
    (rule.feeType === 'fixed' && rule.fixedFee === 0) ||
    (rule.feeType === 'combined' && rule.percentageFee === 0 && rule.fixedFee === 0);

  if (zeroByConfig) {
    applied = 0;
  } else {
    if (rule.minFee > 0 && applied < rule.minFee) applied = rule.minFee;
    if (rule.maxFee > 0 && applied > rule.maxFee) applied = rule.maxFee;
  }

  if (applied > roundedAmount) applied = roundedAmount;
  const finalFee = Number(applied.toFixed(2));
  const payableAmount = Number(Math.max(0, roundedAmount - finalFee).toFixed(2));
  const effectivePercent = roundedAmount > 0 ? Number(((finalFee / roundedAmount) * 100).toFixed(2)) : 0;

  return {
    requestedAmount: roundedAmount,
    currency,
    feeType: rule.feeType,
    percentageFee: rule.percentageFee,
    fixedFee: rule.fixedFee,
    rawFee: Number(rawFee.toFixed(2)),
    appliedFee: finalFee,
    payableAmount,
    minWithdrawal: rule.minWithdrawal,
    maxWithdrawal: rule.maxWithdrawal,
    effectivePercent,
    isZeroFee: finalFee === 0,
  };
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.min(max, Math.max(min, n)).toFixed(2));
}

export interface CommercialSettingChange {
  field: string;
  previousValue: unknown;
  newValue: unknown;
}

/**
 * Produces an immutable field-by-field diff of commercial setting changes for audit logging.
 */
export function computeCommercialSettingsDiff(
  prev: Partial<CommercialControlSettings>,
  next: Partial<CommercialControlSettings>
): CommercialSettingChange[] {
  const ignore = new Set(['updatedAt', 'updatedBy', 'updatedByEmail']);
  const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(next)])).filter((k) => !ignore.has(k));
  const changes: CommercialSettingChange[] = [];
  for (const k of keys) {
    const pVal = (prev as Record<string, unknown>)[k];
    const nVal = (next as Record<string, unknown>)[k];
    if (JSON.stringify(pVal) !== JSON.stringify(nVal)) {
      changes.push({ field: k, previousValue: pVal ?? null, newValue: nVal ?? null });
    }
  }
  return changes;
}

export interface CommercialAccessEvalInput {
  settings: CommercialControlSettings;
  action:
    | 'register'
    | 'enter_workspace'
    | 'post_task'
    | 'submit_proposal'
    | 'access_premium';
  hasInvitation?: boolean;
  userCreatedAtIso?: string;
  workplaceActivated?: boolean;
  hasActivePremium?: boolean;
  hasFreeRegistrationGrant?: boolean;
  hasFreePremiumGrant?: boolean;
  nowMs?: number;
}

export interface CommercialAccessDecision {
  allowed: boolean;
  paymentRequired: boolean;
  reason?: string;
  amountDue?: number;
  currency?: string;
  chargeType?: 'activation' | 'premium';
}

/**
 * Server-side evaluator for TASKPAY registration, activation, premium, and free-access enforcement.
 */
export function evaluateCommercialAccess(input: CommercialAccessEvalInput): CommercialAccessDecision {
  const { settings, action } = input;
  const nowMs = input.nowMs ?? Date.now();

  if (action === 'register') {
    if (settings.registrationStatus === 'closed') {
      return { allowed: false, paymentRequired: false, reason: 'Public registration is currently closed.' };
    }
    if (settings.registrationStatus === 'suspended') {
      return {
        allowed: false,
        paymentRequired: false,
        reason: settings.registrationSuspensionMessage || 'New registrations are temporarily suspended.',
      };
    }
    if (settings.registrationStatus === 'invitation_only' && !input.hasInvitation) {
      return {
        allowed: false,
        paymentRequired: false,
        reason: 'Registration currently requires an official invitation link.',
      };
    }
    const freeReg =
      settings.registrationMode === 'free' ||
      settings.globalFreeRegistration ||
      Boolean(input.hasFreeRegistrationGrant);
    return {
      allowed: true,
      paymentRequired: !freeReg && settings.activationFeeKes > 0,
      amountDue: freeReg ? 0 : settings.activationFeeKes,
      currency: settings.activationCurrency,
      chargeType: freeReg ? undefined : 'activation',
    };
  }

  // Global free premium expiry check
  const globalPromoActive =
    settings.globalFreePremium &&
    (!settings.globalFreePremiumExpiresAt || Date.parse(settings.globalFreePremiumExpiresAt) > nowMs);

  const premiumSatisfied =
    !settings.premiumEnabled ||
    settings.premiumIsFree ||
    globalPromoActive ||
    Boolean(input.hasFreePremiumGrant) ||
    Boolean(input.hasActivePremium);

  if (action === 'enter_workspace') {
    const activationRequired =
      settings.registrationMode === 'paid' &&
      !settings.globalFreeRegistration &&
      !input.hasFreeRegistrationGrant &&
      settings.activationFeeKes > 0;
    if (activationRequired && !input.workplaceActivated) {
      return {
        allowed: false,
        paymentRequired: true,
        chargeType: 'activation',
        amountDue: settings.activationFeeKes,
        currency: settings.activationCurrency,
        reason: 'Workplace activation fee is required before entering your workspace.',
      };
    }
    if (
      ['during_registration', 'after_registration', 'before_workspace'].includes(settings.enforcementStage) &&
      !premiumSatisfied
    ) {
      return {
        allowed: false,
        paymentRequired: true,
        chargeType: 'premium',
        amountDue: settings.premiumPriceKes,
        currency: settings.premiumCurrency,
        reason: 'Active premium subscription is required to enter the workspace.',
      };
    }
    if (settings.enforcementStage === 'after_free_period' && !premiumSatisfied && input.userCreatedAtIso) {
      const createdMs = Date.parse(input.userCreatedAtIso);
      const freeWindowMs = Math.max(0, settings.freePeriodDays) * 24 * 60 * 60 * 1000;
      if (Number.isFinite(createdMs) && nowMs - createdMs > freeWindowMs) {
        return {
          allowed: false,
          paymentRequired: true,
          chargeType: 'premium',
          amountDue: settings.premiumPriceKes,
          currency: settings.premiumCurrency,
          reason: `Your ${settings.freePeriodDays}-day free period has ended. Upgrade to Premium to continue.`,
        };
      }
    }
    return { allowed: true, paymentRequired: false };
  }

  if (action === 'post_task' && settings.enforcementStage === 'before_posting_tasks' && !premiumSatisfied) {
    return {
      allowed: false,
      paymentRequired: true,
      chargeType: 'premium',
      amountDue: settings.premiumPriceKes,
      currency: settings.premiumCurrency,
      reason: 'Premium access is required before posting tasks.',
    };
  }

  if (action === 'submit_proposal' && settings.enforcementStage === 'before_submitting_proposals' && !premiumSatisfied) {
    return {
      allowed: false,
      paymentRequired: true,
      chargeType: 'premium',
      amountDue: settings.premiumPriceKes,
      currency: settings.premiumCurrency,
      reason: 'Premium access is required before submitting proposals.',
    };
  }

  if (action === 'access_premium' && !premiumSatisfied) {
    return {
      allowed: false,
      paymentRequired: true,
      chargeType: 'premium',
      amountDue: settings.premiumPriceKes,
      currency: settings.premiumCurrency,
      reason: 'An active TASKPAY Premium plan is required for this feature.',
    };
  }

  return { allowed: true, paymentRequired: false };
}

export function sanitizeCommercialSettingsInput(
  raw: Record<string, unknown>,
  base: CommercialControlSettings = DEFAULT_COMMERCIAL_SETTINGS
): CommercialControlSettings {
  const validRegStatuses: RegistrationStatus[] = ['open', 'closed', 'suspended', 'invitation_only'];
  const validRegModes: RegistrationMode[] = ['free', 'paid'];
  const validStages: PremiumEnforcementStage[] = [
    'during_registration',
    'after_registration',
    'before_workspace',
    'before_posting_tasks',
    'before_submitting_proposals',
    'before_premium_features',
    'after_free_period',
    'manual',
  ];
  const validFeeTypes: WithdrawalFeeType[] = ['percentage', 'fixed', 'combined'];
  const validPremiumCurrencies: Array<'KES' | 'NGN' | 'GHS' | 'ZAR'> = ['KES', 'NGN', 'GHS', 'ZAR'];

  const regStatus = validRegStatuses.includes(raw['registrationStatus'] as RegistrationStatus)
    ? (raw['registrationStatus'] as RegistrationStatus)
    : base.registrationStatus;
  const regMode = validRegModes.includes(raw['registrationMode'] as RegistrationMode)
    ? (raw['registrationMode'] as RegistrationMode)
    : base.registrationMode;
  const stage = validStages.includes(raw['enforcementStage'] as PremiumEnforcementStage)
    ? (raw['enforcementStage'] as PremiumEnforcementStage)
    : base.enforcementStage;
  const feeType = validFeeTypes.includes(raw['withdrawalFeeType'] as WithdrawalFeeType)
    ? (raw['withdrawalFeeType'] as WithdrawalFeeType)
    : base.withdrawalFeeType;
  const premCurr = validPremiumCurrencies.includes(raw['premiumCurrency'] as 'KES' | 'NGN' | 'GHS' | 'ZAR')
    ? (raw['premiumCurrency'] as 'KES' | 'NGN' | 'GHS' | 'ZAR')
    : base.premiumCurrency;

  const currencyFees: Record<string, CurrencyWithdrawalFeeRule> = { ...base.currencyFees };
  if (raw['currencyFees'] && typeof raw['currencyFees'] === 'object' && !Array.isArray(raw['currencyFees'])) {
    for (const [k, v] of Object.entries(raw['currencyFees'] as Record<string, unknown>)) {
      const code = k.toUpperCase().slice(0, 5);
      if (!/^[A-Z]{3}$/.test(code) || !v || typeof v !== 'object') continue;
      const rv = v as Record<string, unknown>;
      const prevRule = currencyFees[code] || {
        feeType,
        percentageFee: 25,
        fixedFee: 0,
        minFee: 0,
        maxFee: 0,
        minWithdrawal: 100,
        maxWithdrawal: 150000,
      };
      const minW = clampNumber(rv['minWithdrawal'], 1, 10_000_000, prevRule.minWithdrawal);
      const maxW = Math.max(minW, clampNumber(rv['maxWithdrawal'], 1, 100_000_000, prevRule.maxWithdrawal));
      currencyFees[code] = {
        feeType: validFeeTypes.includes(rv['feeType'] as WithdrawalFeeType)
          ? (rv['feeType'] as WithdrawalFeeType)
          : prevRule.feeType,
        percentageFee: clampNumber(rv['percentageFee'], 0, 90, prevRule.percentageFee),
        fixedFee: clampNumber(rv['fixedFee'], 0, 1_000_000, prevRule.fixedFee),
        minFee: clampNumber(rv['minFee'], 0, 1_000_000, prevRule.minFee),
        maxFee: clampNumber(rv['maxFee'], 0, 1_000_000, prevRule.maxFee),
        minWithdrawal: minW,
        maxWithdrawal: maxW,
      };
    }
  }

  const minWithdrawalAmount = clampNumber(raw['minWithdrawalAmount'], 1, 10_000_000, base.minWithdrawalAmount);
  const maxWithdrawalAmount = Math.max(
    minWithdrawalAmount,
    clampNumber(raw['maxWithdrawalAmount'], 1, 100_000_000, base.maxWithdrawalAmount)
  );

  const expiryRaw = raw['globalFreePremiumExpiresAt'];
  const globalFreePremiumExpiresAt =
    typeof expiryRaw === 'string' && expiryRaw.trim() && Number.isFinite(Date.parse(expiryRaw))
      ? new Date(expiryRaw).toISOString()
      : expiryRaw === null || expiryRaw === ''
      ? null
      : base.globalFreePremiumExpiresAt;

  return {
    registrationStatus: regStatus,
    registrationMode: regMode,
    activationFeeKes: clampNumber(raw['activationFeeKes'], 0, 1_000_000, base.activationFeeKes),
    activationCurrency: 'KES',
    registrationSuspensionMessage: String(
      raw['registrationSuspensionMessage'] ?? base.registrationSuspensionMessage
    )
      .trim()
      .slice(0, 300),

    premiumEnabled: typeof raw['premiumEnabled'] === 'boolean' ? raw['premiumEnabled'] : base.premiumEnabled,
    premiumIsFree: typeof raw['premiumIsFree'] === 'boolean' ? raw['premiumIsFree'] : base.premiumIsFree,
    premiumPriceKes: clampNumber(raw['premiumPriceKes'], 0, 1_000_000, base.premiumPriceKes),
    premiumCurrency: premCurr,
    premiumDurationDays: Math.floor(clampNumber(raw['premiumDurationDays'], 1, 3650, base.premiumDurationDays)),
    premiumAutoRenewEnabled:
      typeof raw['premiumAutoRenewEnabled'] === 'boolean'
        ? raw['premiumAutoRenewEnabled']
        : base.premiumAutoRenewEnabled,
    enforcementStage: stage,
    freePeriodDays: Math.floor(clampNumber(raw['freePeriodDays'], 0, 365, base.freePeriodDays)),
    manualEnforcementNote: String(raw['manualEnforcementNote'] ?? base.manualEnforcementNote).trim().slice(0, 300),

    withdrawalFeeMandatoryDefault:
      typeof raw['withdrawalFeeMandatoryDefault'] === 'boolean'
        ? raw['withdrawalFeeMandatoryDefault']
        : base.withdrawalFeeMandatoryDefault,
    withdrawalFeeType: feeType,
    withdrawalPercentageFee: clampNumber(raw['withdrawalPercentageFee'], 0, 90, base.withdrawalPercentageFee),
    withdrawalFixedFee: clampNumber(raw['withdrawalFixedFee'], 0, 1_000_000, base.withdrawalFixedFee),
    withdrawalMinFee: clampNumber(raw['withdrawalMinFee'], 0, 1_000_000, base.withdrawalMinFee),
    withdrawalMaxFee: clampNumber(raw['withdrawalMaxFee'], 0, 1_000_000, base.withdrawalMaxFee),
    minWithdrawalAmount,
    maxWithdrawalAmount,
    currencyFees,

    globalFreeRegistration:
      typeof raw['globalFreeRegistration'] === 'boolean'
        ? raw['globalFreeRegistration']
        : base.globalFreeRegistration,
    globalFreePremium:
      typeof raw['globalFreePremium'] === 'boolean' ? raw['globalFreePremium'] : base.globalFreePremium,
    globalFreePremiumExpiresAt,
  };
}
