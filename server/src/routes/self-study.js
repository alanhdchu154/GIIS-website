// Express router for the isolated Non-Credit Self-Study subsystem (/api/self-study).
// Node 20 + Express 4.21 (every async route wrapped with asyncHandler).
// Zero coupling to legacy tuition Student / ParentAccount / Subscription tables.
const express = require('express');
const Stripe = require('stripe');

const prisma = require('../lib/prisma');
const mailer = require('../lib/mailer');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { createPrismaSelfStudyStore } = require('../selfStudy/prismaStore');
const { buildAdaptiveMicroCheck } = require('../selfStudy/adaptiveEngine');
const { explainMisconception } = require('../selfStudy/explainer');
const { generateUnitPracticeItem } = require('../selfStudy/unitCatalog');
const { gradeAlgebraicExpression } = require('../selfStudy/algebraGrader');
const { resolveRule } = require('../lib/misconceptionService');
const { getVideoAnchor } = require('../selfStudy/videoAnchors');
const {
  PRODUCT_LINE,
  SESSION_COOKIE_NAME,
  StudyError,
  getOffer,
  getOfferCatalog,
  getOfferBySku,
  isSalesEnabled,
  normalizeEmail,
  generateSessionToken,
  isValidSessionToken,
  ownerHashOf,
} = require('../selfStudy/config');

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function setSessionCookie(res, token, env = process.env) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/self-study',
    maxAge: 365 * 24 * 60 * 60 * 1000,
  });
}

function resolveSessionToken(req, res, env = process.env) {
  const fromCookie = req.cookies?.[SESSION_COOKIE_NAME];
  if (isValidSessionToken(fromCookie)) return fromCookie;

  // Non-production test header fallback (never accepted in production)
  if (env.NODE_ENV !== 'production') {
    const fromHeader = req.headers['x-study-session'];
    if (isValidSessionToken(fromHeader)) return fromHeader;
  }

  const fresh = generateSessionToken();
  setSessionCookie(res, fresh, env);
  return fresh;
}

function frontendBaseUrl(env = process.env) {
  const raw = (env.FRONTEND_URL || env.CORS_ORIGIN || 'https://genesisideas.school').split(',')[0].trim();
  return raw.replace(/\/+$/, '') || 'https://genesisideas.school';
}

function createSelfStudyRouter({
  store,
  db = prisma,
  stripeClient,
  mailerClient = mailer,
  env = process.env,
} = {}) {
  const router = express.Router();
  const studyStore = store || createPrismaSelfStudyStore({ db, env });

  function getStripe() {
    if (stripeClient !== undefined) return stripeClient;
    return env.STRIPE_SECRET_KEY ? Stripe(env.STRIPE_SECRET_KEY) : null;
  }

  // Public-safe health & readiness check (no secrets)
  router.get('/health', asyncHandler(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const offer = getOffer(env);
    let dbOk = false;
    try {
      await db.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch (_) {
      dbOk = false;
    }
    res.json({
      ok: dbOk,
      salesEnabled: isSalesEnabled(env),
      sku: offer.sku,
      stripeConfigured: Boolean(getStripe()),
      priceConfigured: Boolean(offer.stripePriceId),
      mailerConfigured: Boolean(env.RESEND_EMAIL_API_KEY || env.RESEND_API_KEY),
      dbOk,
    });
  }));

  router.get('/state', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.getState(token);
    res.json(state);
  }));

  router.post('/trial', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.recordTrial(token);
    res.json(state);
  }));

  // Dedicated one-time Stripe Checkout (mode: 'payment'), fail-closed on SELF_STUDY_SALES_ENABLED === '1'
  router.post('/checkout', asyncHandler(async (req, res) => {
    if (!isSalesEnabled(env)) {
      return res.status(503).json({
        error: 'Non-credit self-study checkout is currently paused.',
        code: 'SELF_STUDY_SALES_PAUSED',
      });
    }
    if (req.body?.serviceIntent !== 'self-study') {
      return res.status(409).json({
        error: 'Self-study checkout requires serviceIntent="self-study".',
        code: 'SELF_STUDY_ONLY',
      });
    }

    const requestedSku = req.body?.sku;
    const offer = requestedSku ? getOfferBySku(requestedSku, env) : getOffer(env);
    if (!offer) {
      return res.status(400).json({ error: 'Unknown self-study offer SKU.', code: 'UNKNOWN_SKU' });
    }
    const stripe = getStripe();
    if (!stripe || !offer.stripePriceId) {
      return res.status(503).json({
        error: 'Self-study checkout is not configured.',
        code: 'CHECKOUT_UNAVAILABLE',
      });
    }

    const token = resolveSessionToken(req, res, env);
    const ownerHash = ownerHashOf(token);
    const normalizedEmail = req.body?.email ? normalizeEmail(req.body.email) : null;
    if (req.body?.email && !normalizedEmail) {
      throw new StudyError(400, 'INVALID_EMAIL', 'Please enter a valid email address.');
    }

    const order = await studyStore.createOrReusePendingOrder(token);
    const sharedMeta = {
      product_line: PRODUCT_LINE,
      self_study_order_id: order.id,
      self_study_sku: offer.sku,
      self_study_owner_hash: ownerHash,
    };

    const base = frontendBaseUrl(env);
    const attemptKey = Math.floor(Date.now() / 60000);
    const session = await stripe.checkout.sessions.create(
      {
        mode: offer.billingMode === 'subscription' ? 'subscription' : 'payment',
        line_items: [{ price: offer.stripePriceId, quantity: 1 }],
        customer_creation: 'if_required',
        ...(normalizedEmail ? { customer_email: normalizedEmail } : {}),
        metadata: sharedMeta,
        payment_intent_data: {
          metadata: sharedMeta,
        },
        success_url: `${base}/self-study/algebra?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/self-study/algebra?checkout=cancelled`,
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      },
      {
        idempotencyKey: `selfstudy-checkout:${order.id}:${attemptKey}`,
      }
    );

    await studyStore.saveCheckoutSessionId(order.id, session.id);
    return res.json({ url: session.url, orderId: order.id, sessionId: session.id });
  }));

  // ── Learning Progression (active entitlement required; stays online when sales paused) ──

  router.post('/lesson', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.completeLesson(token, req.body?.lessonId);
    res.json(state);
  }));

  router.post('/diagnostic', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.diagnose(token, req.body?.answers);
    res.json(state);
  }));

  router.post('/remediation', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.remediate(token, req.body?.stage, req.body?.answer);
    res.json(state);
  }));

  router.post('/independent-check', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.submitIndependentCheck(token, req.body?.questionId, req.body?.answer);
    res.json(state);
  }));

  router.post('/delayed-review', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.submitDelayedReview(token, req.body?.questionId, req.body?.answer);
    res.json(state);
  }));

  router.post('/weekly-review', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.submitWeeklyReview(token, req.body?.questionId, req.body?.answer);
    res.json(state);
  }));

  // ── Adaptive Misconception Micro-Checks, Spaced Repetition & Layer-4 Explainer ─

  router.post('/micro-check/start', asyncHandler(async (req, res) => {
    resolveSessionToken(req, res, env);
    const { misconceptionId, itemId, seed } = req.body || {};
    if (!misconceptionId || typeof misconceptionId !== 'string') {
      throw new StudyError(400, 'INVALID_MICRO_CHECK', 'misconceptionId is required.');
    }
    try {
      const check = buildAdaptiveMicroCheck({
        misconceptionId,
        itemId: itemId || 'adhoc',
        seed: seed || `mc-${Date.now()}`,
      });
      res.json(check);
    } catch (err) {
      throw new StudyError(400, 'INVALID_MICRO_CHECK', err.message);
    }
  }));

  router.post('/micro-check/submit', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const { misconceptionId, answerIndex, expectedIndex, reflection, seed } = req.body || {};
    const result = await studyStore.submitMicroCheck(token, {
      misconceptionId,
      answerIndex: Number(answerIndex),
      expectedIndex: Number(expectedIndex),
      reflection: reflection || null,
      seed: seed || 'mc-1',
    });
    res.json(result);
  }));

  router.get('/review-queue', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const queue = await studyStore.getMisconceptionReviewQueue(token);
    res.json(queue);
  }));

  router.post('/review-queue/submit', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const { misconceptionId, correct, answerIndex, expectedIndex, seed } = req.body || {};
    const result = await studyStore.submitMisconceptionReview(token, {
      misconceptionId,
      correct,
      answerIndex: answerIndex !== undefined ? Number(answerIndex) : undefined,
      expectedIndex: expectedIndex !== undefined ? Number(expectedIndex) : undefined,
      seed: seed || 'rev',
    });
    res.json(result);
  }));

  router.post('/explain', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const {
      itemId,
      misconceptionId,
      stepBroken,
      stepsIntact,
      studentAttempt,
      lang,
      style,
    } = req.body || {};
    if (!misconceptionId || typeof misconceptionId !== 'string') {
      throw new StudyError(400, 'INVALID_EXPLAIN_REQUEST', 'misconceptionId is required.');
    }
    const orderId = typeof studyStore.getSessionOrderId === 'function'
      ? await studyStore.getSessionOrderId(token)
      : null;
    try {
      const explanation = await explainMisconception({
        prisma: db,
        orderId,
        itemId: itemId || 'generic',
        misconceptionId,
        stepBroken: stepBroken || null,
        stepsIntact: Array.isArray(stepsIntact) ? stepsIntact : null,
        studentAttempt: typeof studentAttempt === 'string' ? studentAttempt : null,
        lang: lang === 'zh' ? 'zh' : 'en',
        style: style || 'counterexample',
        env,
      });
      res.json(explanation);
    } catch (err) {
      throw new StudyError(400, 'INVALID_EXPLAIN_REQUEST', err.message);
    }
  }));

  router.post('/assignment', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.submitAssessment(token, 'assignment', req.body?.answers);
    res.json(state);
  }));

  router.post('/exam', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.submitAssessment(token, 'exam', req.body?.answers);
    res.json(state);
  }));

  // ── Learner Device Handoff & Optional Offline Recovery Card ─────────────────

  router.post('/handoff/apply', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.applyTryHandoff(token, req.body?.token);
    res.json(state);
  }));

  router.post('/handoff', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const result = await studyStore.createHandoff(token);
    res.json(result);
  }));

  router.post('/redeem', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.redeemHandoff(token, req.body?.code);
    res.json(state);
  }));

  router.post('/recovery-card', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const result = await studyStore.issueRecoveryCard(token);
    res.json(result);
  }));

  router.post('/recover', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const state = await studyStore.recoverWithCard(token, req.body?.code);
    res.json(state);
  }));

  // ── Cross-Device Email Recovery (15-min single-use magic link via mailer.js) ─

  router.post('/recovery/start', asyncHandler(async (req, res) => {
    const token = resolveSessionToken(req, res, env);
    const email = req.body?.email;
    const lang = req.body?.lang === 'zh' ? 'zh' : 'en';

    const result = await studyStore.startEmailRecovery(token, email);
    if (result.sent && result.rawToken) {
      const verifyUrl = `${frontendBaseUrl(env)}/self-study/recover?token=${result.rawToken}`;
      await mailerClient.sendSelfStudyRecoveryEmail({
        email: result.email,
        verifyUrl,
        expiresMinutes: result.expiresMinutes,
        lang,
      });
    }

    // Always return generic 200 to prevent email enumeration
    res.json({
      ok: true,
      message: 'If an active self-study purchase matches this email, a recovery link has been sent.',
    });
  }));

  router.post('/recovery/confirm', asyncHandler(async (req, res) => {
    // Always ensure the confirming browser holds an HttpOnly giis_ss_session cookie
    const token = resolveSessionToken(req, res, env);
    setSessionCookie(res, token, env);
    const state = await studyStore.confirmEmailRecovery(token, req.body?.token);
    res.json(state);
  }));


  // ── Multi-Unit Algebra I Catalog & Practice (Gap 3) ─────────────────────────

  router.get('/units', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const fromCookie = req.cookies?.[SESSION_COOKIE_NAME];
    const fromHeader = env.NODE_ENV !== 'production' ? req.headers['x-study-session'] : null;
    const existingToken = isValidSessionToken(fromCookie)
      ? fromCookie
      : isValidSessionToken(fromHeader)
        ? fromHeader
        : null;
    const catalog = await studyStore.getUnitsCatalog(existingToken);
    res.json(catalog);
  }));

  router.get('/units/:unitSlug/practice', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const payload = generateUnitPracticeItem(req.params.unitSlug, {
      seed: req.query?.seed,
      misconceptionId: req.query?.misconceptionId,
    });
    if (!payload) {
      return res.status(404).json({ error: 'Unknown Algebra I unit.', code: 'UNIT_NOT_FOUND' });
    }
    return res.json(payload);
  }));

  // ── Multi-SKU Offers & 100% Tuition Credit (Gap 5) ──────────────────────────

  router.get('/offers', asyncHandler(async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      salesEnabled: isSalesEnabled(env),
      offers: getOfferCatalog(env),
    });
  }));

  router.get('/tuition-credit', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const token = resolveSessionToken(req, res, env);
    const credit = await studyStore.getOrIssueTuitionCredit(token);
    res.json(credit);
  }));

  // ── Open-Ended Algebraic Equivalence Grader (Gap 5) ─────────────────────────

  router.post('/grade-expression', asyncHandler(async (req, res) => {
    const studentInput = req.body?.studentInput;
    const expectedExpression = req.body?.expectedExpression;
    if (typeof studentInput !== 'string' || typeof expectedExpression !== 'string') {
      return res.status(400).json({
        error: 'studentInput and expectedExpression strings are required.',
        code: 'INVALID_EXPRESSION_PAYLOAD',
      });
    }
    const result = gradeAlgebraicExpression(studentInput, expectedExpression, {
      variables: req.body?.variables,
      knownDistractors: req.body?.knownDistractors,
    });
    if (!result.ok) {
      return res.status(400).json({ error: result.parseError, code: 'INVALID_EXPECTED_EXPRESSION' });
    }
    if (result.detectedMisconceptionId) {
      const rule = resolveRule(result.detectedMisconceptionId);
      const anchor = getVideoAnchor(result.detectedMisconceptionId);
      result.misconception = rule || null;
      result.videoAnchor = anchor || null;
    }
    return res.json(result);
  }));

  // ── Public Non-Credit Receipt Verification ──────────────────────────────────

  router.get('/verify/:code', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const receipt = await studyStore.verifyReceipt(req.params.code);
    if (!receipt) {
      return res.status(404).json({ error: 'Receipt not found', code: 'RECEIPT_NOT_FOUND' });
    }
    return res.json(receipt);
  }));

  // Scoped error handler for StudyError
  router.use((err, _req, res, next) => {
    if (err instanceof StudyError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    return next(err);
  });

  return router;
}

function createAdminSelfStudyRouter({ store, db = prisma, env = process.env } = {}) {
  const router = express.Router();
  const studyStore = store || createPrismaSelfStudyStore({ db, env });

  router.get('/metrics', authenticate, requireAdmin, asyncHandler(async (req, res) => {
    const metrics = await studyStore.getMetrics(req.query?.month);
    res.json(metrics);
  }));

  return router;
}

const defaultRouter = createSelfStudyRouter();
defaultRouter.createSelfStudyRouter = createSelfStudyRouter;
defaultRouter.createAdminSelfStudyRouter = createAdminSelfStudyRouter;

module.exports = defaultRouter;
