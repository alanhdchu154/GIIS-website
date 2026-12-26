// Shared configuration & pure helpers for the isolated Non-Credit Self-Study subsystem.
// Node 20 compatible — zero dependencies on legacy tuition/academic tables.
const { createHash, createHmac, randomBytes } = require('crypto');

const PRODUCT_LINE = 'self_study_non_credit';
const SESSION_COOKIE_NAME = 'giis_ss_session';
const SCHOOL_TIMEZONE = 'America/Chicago';
const RECOVERY_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const HANDOFF_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

class StudyError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.name = 'StudyError';
    this.status = status;
    this.code = code;
  }
}


const OFFER_CATALOG = Object.freeze([
  Object.freeze({
    sku: 'practice-algebra-i-noncredit',
    nameEn: 'Algebra I — 14-Day Sprint Pass',
    nameZh: '代数 I — 14 天冲刺自习卡',
    title: 'Algebra I — Non-Credit Self-Study Practice',
    currency: 'usd',
    defaultAmountCents: 2900,
    billingMode: 'payment',
    accessDays: 14,
    seats: 1,
    tuitionCreditEligible: true,
    stripePriceEnvKey: 'STRIPE_PRICE_SELF_STUDY_ALGEBRA_I',
  }),
  Object.freeze({
    sku: 'practice-algebra-i-full',
    nameEn: 'Algebra I — Complete 5-Unit Mastery Pass',
    nameZh: '代数 I — 完整 5 单元精通通行证',
    title: 'Algebra I — Complete 5-Unit Non-Credit Self-Study',
    currency: 'usd',
    defaultAmountCents: 5900,
    billingMode: 'payment',
    accessDays: 90,
    seats: 1,
    tuitionCreditEligible: true,
    stripePriceEnvKey: 'STRIPE_PRICE_SELF_STUDY_ALGEBRA_I_FULL',
  }),
  Object.freeze({
    sku: 'practice-math-monthly',
    nameEn: 'All-Math Adaptive Coach (Up to 2 Sibling Seats)',
    nameZh: '全科数学自适应教练（月订 · 最多 2 名手足席位）',
    title: 'GIIS All-Math Adaptive Coach — Non-Credit Monthly',
    currency: 'usd',
    defaultAmountCents: 2400,
    billingMode: 'subscription',
    accessDays: 30,
    seats: 2,
    tuitionCreditEligible: true,
    stripePriceEnvKey: 'STRIPE_PRICE_SELF_STUDY_MATH_MONTHLY',
  }),
]);

function getOfferCatalog(env = process.env) {
  const salesEnabled = isSalesEnabled(env);
  return OFFER_CATALOG.map((item) => {
    let amountCents = item.defaultAmountCents;
    let accessDays = item.accessDays;
    if (item.sku === 'practice-algebra-i-noncredit') {
      const parsedCents = Number(env.SELF_STUDY_AMOUNT_CENTS);
      if (Number.isFinite(parsedCents) && parsedCents > 0) amountCents = Math.round(parsedCents);
      accessDays = getAccessDays(env);
    }
    const stripePriceId = (env[item.stripePriceEnvKey] || '').trim() || null;
    return {
      sku: item.sku,
      nameEn: item.nameEn,
      nameZh: item.nameZh,
      title: item.title,
      currency: item.currency,
      amountCents,
      billingMode: item.billingMode,
      accessDays,
      seats: item.seats,
      tuitionCreditCents: item.tuitionCreditEligible ? amountCents : 0,
      stripePriceId,
      salesEnabled,
    };
  });
}

function getOfferBySku(sku, env = process.env) {
  const catalog = getOfferCatalog(env);
  if (!sku) return catalog[0];
  return catalog.find((o) => o.sku === String(sku).trim()) || null;
}

function getOffer(env = process.env) {
  const parsedCents = Number(env.SELF_STUDY_AMOUNT_CENTS);
  const amountCents = Number.isFinite(parsedCents) && parsedCents > 0 ? Math.round(parsedCents) : 2900;
  return {
    sku: 'practice-algebra-i-noncredit',
    title: 'Algebra I — Non-Credit Self-Study Practice',
    currency: 'usd',
    amountCents,
    accessDays: getAccessDays(env),
    stripePriceId: (env.STRIPE_PRICE_SELF_STUDY_ALGEBRA_I || '').trim() || null,
  };
}

/** Fail-closed sales kill switch: ONLY explicit "1" enables new checkouts. */
function isSalesEnabled(env = process.env) {
  return String(env.SELF_STUDY_SALES_ENABLED || '').trim() === '1';
}

function getAccessDays(env = process.env) {
  if (env.SELF_STUDY_ACCESS_DAYS === undefined || env.SELF_STUDY_ACCESS_DAYS === '') {
    return 14;
  }
  const n = Number(env.SELF_STUDY_ACCESS_DAYS);
  if (!Number.isFinite(n) || n <= 0) return 0; // 0 = perpetual
  return Math.floor(n);
}

function computeExpiresAt(paidAt, env = process.env) {
  const days = getAccessDays(env);
  if (!days) return null;
  const base = paidAt instanceof Date ? paidAt : new Date(paidAt);
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

function sha256(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function normalizeEmail(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return null;
  return normalized;
}

function getEmailPepper(env = process.env) {
  const pepper = (env.SELF_STUDY_EMAIL_PEPPER || env.JWT_SECRET || '').trim();
  if (pepper) return pepper;
  if (env.NODE_ENV === 'production') {
    throw new StudyError(500, 'EMAIL_PEPPER_NOT_CONFIGURED', 'Email pepper is not configured');
  }
  return 'giis-self-study-dev-pepper';
}

function hmacEmail(email, env = process.env) {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new StudyError(400, 'INVALID_EMAIL', 'Please enter a valid email address.');
  return createHmac('sha256', getEmailPepper(env)).update(normalized).digest('hex');
}

function generateSessionToken() {
  return randomBytes(32).toString('hex');
}

function isValidSessionToken(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

function ownerHashOf(token) {
  if (!isValidSessionToken(token)) {
    throw new StudyError(401, 'INVALID_SESSION', 'Invalid self-study session.');
  }
  return sha256(token);
}

const monthFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: SCHOOL_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
});

function monthOf(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const parts = monthFormatter.formatToParts(d);
  return ['year', 'month'].map((type) => parts.find((p) => p.type === type).value).join('-');
}

function isEntitlementActive(order, now = new Date()) {
  if (!order) return false;
  if (!['active', 'completed'].includes(order.status)) return false;
  const ent = order.entitlement;
  if (!ent || ent.status !== 'active') return false;
  if (ent.expiresAt && new Date(ent.expiresAt) <= now) return false;
  return true;
}

function isEntitlementExpired(order, now = new Date()) {
  if (!order) return false;
  if (!['active', 'completed'].includes(order.status)) return false;
  const ent = order.entitlement;
  if (!ent) return false;
  if (ent.status === 'expired') return true;
  if (ent.status === 'active' && ent.expiresAt && new Date(ent.expiresAt) <= now) return true;
  return false;
}

function stripeId(value) {
  return typeof value === 'string' ? value : value?.id || null;
}

module.exports = {
  PRODUCT_LINE,
  SESSION_COOKIE_NAME,
  SCHOOL_TIMEZONE,
  RECOVERY_TOKEN_TTL_MS,
  HANDOFF_CODE_TTL_MS,
  StudyError,
  OFFER_CATALOG,
  getOfferCatalog,
  getOfferBySku,
  getOffer,
  isSalesEnabled,
  getAccessDays,
  computeExpiresAt,
  sha256,
  normalizeEmail,
  getEmailPepper,
  hmacEmail,
  generateSessionToken,
  isValidSessionToken,
  ownerHashOf,
  monthOf,
  isEntitlementActive,
  isEntitlementExpired,
  stripeId,
};
