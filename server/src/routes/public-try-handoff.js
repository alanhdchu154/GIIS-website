'use strict';

const crypto = require('crypto');
const express = require('express');
const prisma = require('../lib/prisma');
const defaultMailer = require('../lib/mailer');
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const { MISCONCEPTION_RULES } = require('../selfStudy/itemBank');
const { MISCONCEPTIONS } = require('../selfStudy/misconceptions');
const { getVideoAnchor } = require('../selfStudy/videoAnchors');
function frontendBaseUrl(env = process.env) { return String(env.FRONTEND_URL || env.PUBLIC_SITE_URL || 'https://genesisideas.school').replace(/\/+$/, ''); }

const KNOWN_MISCONCEPTION_IDS = new Set([
  ...Object.keys(MISCONCEPTION_RULES || {}),
  ...Object.keys(MISCONCEPTIONS || {}),
]);

const ALLOWED_SUBJECTS = new Set(['algebra-i']);
const ALLOWED_SOURCES = new Set([
  'direct',
  'transfer-en',
  'transfer-zh',
  'guide-en',
  'guide-zh',
  'home',
  'courses',
  'yt',
  'yt-shorts',
  'other',
]);

const HANDOFF_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeLang(raw) {
  const s = String(raw || 'en').trim().toLowerCase();
  return s.startsWith('zh') ? 'zh' : 'en';
}

function normalizeSource(raw) {
  const s = String(raw || 'direct').trim().toLowerCase();
  return ALLOWED_SOURCES.has(s) ? s : 'other';
}

function normalizeOptionalEmail(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return { value: null, valid: true };
  const cleaned = String(raw).trim().toLowerCase();
  if (cleaned.length > 254 || !EMAIL_RE.test(cleaned)) {
    return { value: null, valid: false };
  }
  return { value: cleaned, valid: true };
}

function normalizeOptionalInt(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 100) return null;
  return n;
}

function resolveVideoAnchors(ids) {
  const seen = new Set();
  const out = [];
  for (const id of ids || []) {
    if (seen.has(id)) continue;
    seen.add(id);
    const anchor = getVideoAnchor(id);
    if (anchor) out.push(anchor);
  }
  return out;
}

function createPublicTryHandoffRouter({
  db = prisma,
  mailer = defaultMailer,
  env = process.env,
  clock = () => new Date(),
} = {}) {
  const router = express.Router();

  router.post('/try-handoff', asyncHandler(async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const subject = String(body.subject || 'algebra-i').trim().toLowerCase();
    if (!ALLOWED_SUBJECTS.has(subject)) {
      return res.status(400).json({ error: 'Unsupported subject.', code: 'INVALID_SUBJECT' });
    }

    const rawIds = Array.isArray(body.misconceptionIds) ? body.misconceptionIds : [];
    const misconceptionIds = [];
    for (const rawId of rawIds) {
      const id = String(rawId || '').trim();
      if (!KNOWN_MISCONCEPTION_IDS.has(id)) {
        return res.status(400).json({ error: `Unknown misconceptionId: ${id}`, code: 'INVALID_MISCONCEPTION_ID' });
      }
      if (!misconceptionIds.includes(id)) misconceptionIds.push(id);
    }

    const { value: email, valid: emailValid } = normalizeOptionalEmail(body.email);
    if (!emailValid) {
      return res.status(400).json({ error: 'Please enter a valid email address.', code: 'INVALID_EMAIL' });
    }

    const lang = normalizeLang(body.lang);
    const source = normalizeSource(body.source);
    const scoreCorrect = normalizeOptionalInt(body.scoreCorrect);
    const scoreTotal = normalizeOptionalInt(body.scoreTotal);
    const now = clock();
    const expiresAt = new Date(now.getTime() + HANDOFF_TTL_MS);
    const token = crypto.randomBytes(18).toString('base64url');

    await db.selfStudyTryHandoff.create({
      data: {
        token,
        subject,
        lang,
        source,
        misconceptionIds,
        scoreCorrect,
        scoreTotal,
        email,
        expiresAt,
      },
    });

    const videoAnchors = resolveVideoAnchors(misconceptionIds);
    const handoffPath = `/self-study/algebra?handoff=${encodeURIComponent(token)}`;
    const base = frontendBaseUrl(env);
    const apiBase = String(env.PUBLIC_API_BASE_URL || 'https://api.genesisideas.school').replace(/\/+$/, '');
    const fullHandoffUrl = `${base}${handoffPath}`;
    const unsubscribeUrl = `${apiBase}/api/public/self-study-unsubscribe?token=${encodeURIComponent('try:' + token)}`;

    let emailSent = false;
    if (email && mailer && typeof mailer.sendTryMisconceptionReportEmail === 'function') {
      try {
        const result = await mailer.sendTryMisconceptionReportEmail({
          email,
          lang,
          misconceptionIds,
          scoreCorrect,
          scoreTotal,
          videoAnchors,
          handoffUrl: fullHandoffUrl,
          unsubscribeUrl,
        });
        emailSent = Boolean(result && !result.skipped);
      } catch (err) {
        console.error('[try-handoff] report email failed:', err && err.message ? err.message : err);
      }
    }

    return res.status(201).json({
      token,
      handoffUrl: handoffPath,
      videoAnchors,
      emailSent,
    });
  }));

  router.get('/try-handoff/:token', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const token = String(req.params.token || '').trim();
    if (!token || token.length > 128) {
      return res.status(404).json({ error: 'Handoff token not found.', code: 'HANDOFF_NOT_FOUND' });
    }

    const row = await db.selfStudyTryHandoff.findUnique({ where: { token } });
    if (!row || new Date(row.expiresAt) <= clock()) {
      return res.status(404).json({ error: 'Handoff token not found or expired.', code: 'HANDOFF_NOT_FOUND' });
    }

    // Strict non-PII response: NEVER return email!
    return res.json({
      token: row.token,
      subject: row.subject,
      lang: row.lang,
      misconceptionIds: row.misconceptionIds || [],
      scoreCorrect: row.scoreCorrect,
      scoreTotal: row.scoreTotal,
      videoAnchors: resolveVideoAnchors(row.misconceptionIds || []),
      claimed: Boolean(row.claimedOrderId),
      expiresAt: new Date(row.expiresAt).toISOString(),
    });
  }));

  return router;
}

const defaultRouter = createPublicTryHandoffRouter();
defaultRouter.createPublicTryHandoffRouter = createPublicTryHandoffRouter;

module.exports = defaultRouter;
