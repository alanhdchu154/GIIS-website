'use strict';

const crypto = require('crypto');
const express = require('express');
const prisma = require('../lib/prisma');
const defaultMailer = require('../lib/mailer');
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const { runSelfStudyNudges } = require('../selfStudy/nudges');

function timingSafeMatch(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createInternalSelfStudyNudgesRouter({
  db = prisma,
  mailer = defaultMailer,
  env = process.env,
  clock = () => new Date(),
} = {}) {
  const router = express.Router();

  router.post('/self-study-nudges', asyncHandler(async (req, res) => {
    const expectedSecret = String(env.INTERNAL_CRON_SECRET || '').trim();
    if (!expectedSecret) {
      return res.status(503).json({
        error: 'INTERNAL_CRON_SECRET is not configured.',
        code: 'CRON_NOT_CONFIGURED',
      });
    }

    const provided = String(req.get('X-Internal-Cron-Secret') || '').trim();
    if (!timingSafeMatch(provided, expectedSecret)) {
      return res.status(401).json({
        error: 'Unauthorized cron request.',
        code: 'UNAUTHORIZED',
      });
    }

    const dryRun = Boolean(req.body && req.body.dryRun);
    const forceWeekly = Boolean(req.body && req.body.forceWeekly);

    const summary = await runSelfStudyNudges({
      db,
      mailer,
      now: clock(),
      dryRun,
      forceWeekly,
      env,
    });

    return res.json(summary);
  }));

  return router;
}

function createPublicUnsubscribeRouter({
  db = prisma,
  clock = () => new Date(),
} = {}) {
  const router = express.Router();

  router.get('/self-study-unsubscribe', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const rawToken = String(req.query?.token || '').trim();
    if (!rawToken || rawToken.length > 160) {
      return res.status(400).json({ error: 'Missing unsubscribe token.', code: 'INVALID_TOKEN' });
    }

    const now = clock();
    let updated = false;

    if (rawToken.startsWith('try:')) {
      const handoffToken = rawToken.slice(4);
      const found = await db.selfStudyTryHandoff.findUnique({ where: { token: handoffToken } });
      if (found) {
        await db.selfStudyTryHandoff.update({
          where: { token: handoffToken },
          data: { unsubscribedAt: found.unsubscribedAt || now },
        });
        updated = true;
      }
    } else {
      const pref = await db.selfStudyNudgePreference.findUnique({ where: { unsubscribeToken: rawToken } });
      if (pref) {
        await db.selfStudyNudgePreference.update({
          where: { orderId: pref.orderId },
          data: { unsubscribedAt: pref.unsubscribedAt || now },
        });
        updated = true;
      }
    }

    if (!updated) {
      return res.status(404).json({ error: 'Unsubscribe link not found.', code: 'TOKEN_NOT_FOUND' });
    }

    const wantsJson = req.accepts(['html', 'json']) === 'json';
    if (wantsJson) {
      return res.json({ ok: true, unsubscribed: true });
    }

    return res.status(200).type('html').send(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Unsubscribed · GIIS</title></head>' +
      '<body style="font-family:Inter,sans-serif;max-width:480px;margin:48px auto;padding:0 16px;color:#1a1d24">' +
      '<h1>You are unsubscribed / 已取消订阅</h1>' +
      '<p>You will no longer receive automated GIIS self-study reminders or weekly progress digests for this link.</p>' +
      '<p>您已退订 GIIS 自主学习复习提醒与每周家长摘要邮件。</p>' +
      '</body></html>'
    );
  }));

  return router;
}

const defaultRouter = createInternalSelfStudyNudgesRouter();
defaultRouter.createInternalSelfStudyNudgesRouter = createInternalSelfStudyNudgesRouter;
defaultRouter.createPublicUnsubscribeRouter = createPublicUnsubscribeRouter;

module.exports = defaultRouter;
