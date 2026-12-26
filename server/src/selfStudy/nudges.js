'use strict';

const crypto = require('crypto');
const prisma = require('../lib/prisma');
const defaultMailer = require('../lib/mailer');
const { extractMasteryMap, buildMisconceptionReviewQueue } = require('./adaptiveEngine');
const { computeMasteryDelta, labelForMisconception } = require('./masteryDelta');
function frontendBaseUrl(env = process.env) { return String(env.FRONTEND_URL || env.PUBLIC_SITE_URL || 'https://genesisideas.school').replace(/\/+$/, ''); }

const HOURS_48_MS = 48 * 60 * 60 * 1000;

function hashRecipient(email) {
  return crypto.createHash('sha256').update(String(email || '').trim().toLowerCase()).digest('hex');
}

function utcDayKey(date) {
  return date.toISOString().slice(0, 10);
}

function chicagoWeekday(date) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'short',
  }).format(date);
}

function isoWeekKey(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

async function ensureOrderPreference(db, orderId) {
  const existing = await db.selfStudyNudgePreference.findUnique({ where: { orderId } });
  if (existing) return existing;
  const unsubscribeToken = crypto.randomBytes(18).toString('base64url');
  return db.selfStudyNudgePreference.create({
    data: {
      orderId,
      unsubscribeToken,
    },
  });
}

async function alreadyLogged(db, nudgeKey) {
  const found = await db.selfStudyNudgeLog.findUnique({ where: { nudgeKey } });
  return Boolean(found);
}

async function recordNudge(db, { nudgeKey, kind, email, status = 'sent', now }) {
  await db.selfStudyNudgeLog.create({
    data: {
      nudgeKey,
      kind,
      recipientHash: hashRecipient(email),
      status,
      sentAt: now,
    },
  });
}

/**
 * Automated recall & weekly parent digest runner (idempotent via SelfStudyNudgeLog).
 */
async function runSelfStudyNudges({
  db = prisma,
  mailer = defaultMailer,
  now = new Date(),
  dryRun = false,
  forceWeekly = false,
  env = process.env,
} = {}) {
  const current = now instanceof Date ? now : new Date(now);
  const nowIso = current.toISOString();
  const base = frontendBaseUrl(env);
  const apiBase = String(env.PUBLIC_API_BASE_URL || 'https://api.genesisideas.school').replace(/\/+$/, '');
  const dayKey = utcDayKey(current);
  const weekKey = isoWeekKey(current);
  const isSunday = forceWeekly || chicagoWeekday(current) === 'Sun';

  const counts = {
    try48h: 0,
    reviewDue: 0,
    weeklyDigest: 0,
    skipped: 0,
    failed: 0,
  };
  const actions = [];

  // (a) 48-hour check-in for opted-in free /try/* handoffs
  const cutoff48h = new Date(current.getTime() - HOURS_48_MS);
  const dueHandoffs = await db.selfStudyTryHandoff.findMany({
    where: {
      email: { not: null },
      unsubscribedAt: null,
      reminderSentAt: null,
      createdAt: { lte: cutoff48h },
      expiresAt: { gt: current },
    },
  });

  for (const row of dueHandoffs) {
    const nudgeKey = `handoff:${row.token}:48h`;
    if (await alreadyLogged(db, nudgeKey)) {
      counts.skipped += 1;
      continue;
    }

    const dueItems = (row.misconceptionIds || []).map((id) => ({
      misconceptionId: id,
      ...labelForMisconception(id),
    }));
    const returnUrl = `${base}/self-study/algebra?handoff=${encodeURIComponent(row.token)}`;
    const unsubscribeUrl = `${apiBase}/api/public/self-study-unsubscribe?token=${encodeURIComponent('try:' + row.token)}`;

    actions.push({ kind: 'try_48h_check', nudgeKey, targetId: row.token, dryRun });
    if (dryRun) {
      counts.try48h += 1;
      continue;
    }

    try {
      await mailer.sendSelfStudyReviewReminderEmail({
        email: row.email,
        lang: row.lang || 'en',
        dueItems,
        returnUrl,
        unsubscribeUrl,
        kind: 'try_48h_check',
      });
      await recordNudge(db, { nudgeKey, kind: 'try_48h_check', email: row.email, status: 'sent', now: current });
      await db.selfStudyTryHandoff.update({
        where: { token: row.token },
        data: { reminderSentAt: current },
      });
      counts.try48h += 1;
    } catch (err) {
      console.error('[nudges] try_48h_check failed:', err && err.message ? err.message : err);
      await recordNudge(db, { nudgeKey, kind: 'try_48h_check', email: row.email, status: 'failed', now: current }).catch(() => {});
      counts.failed += 1;
    }
  }

  // (b) Active SelfStudyOrder rows: due misconception review + (c) Sunday weekly parent digest
  const activeOrders = await db.selfStudyOrder.findMany({
    where: {
      status: 'active',
      purchaserEmail: { not: null },
    },
    include: {
      entitlement: true,
      progress: true,
    },
  });

  for (const order of activeOrders) {
    const ent = order.entitlement;
    if (!ent || ent.status !== 'active') continue;
    if (ent.expiresAt && new Date(ent.expiresAt) <= current) continue;
    if (!order.purchaserEmail) continue;

    const pref = await ensureOrderPreference(db, order.id);
    if (pref.unsubscribedAt) {
      counts.skipped += 1;
      continue;
    }

    const unsubscribeUrl = `${apiBase}/api/public/self-study-unsubscribe?token=${encodeURIComponent(pref.unsubscribeToken)}`;
    const returnUrl = `${base}/self-study/algebra`;

    // (b) Due misconception spaced-review reminder
    const masteryMap = extractMasteryMap(order.progress?.delayedReview);
    const queue = buildMisconceptionReviewQueue(masteryMap, nowIso);
    if (queue.dueCount > 0) {
      const nudgeKey = `order:${order.id}:review:${dayKey}`;
      if (await alreadyLogged(db, nudgeKey)) {
        counts.skipped += 1;
      } else {
        actions.push({ kind: 'review_due', nudgeKey, targetId: order.id, dueCount: queue.dueCount, dryRun });
        if (dryRun) {
          counts.reviewDue += 1;
        } else {
          try {
            const dueItems = (queue.items || []).map((item) => ({
              misconceptionId: item.misconceptionId,
              ...labelForMisconception(item.misconceptionId),
            }));
            await mailer.sendSelfStudyReviewReminderEmail({
              email: order.purchaserEmail,
              lang: 'en',
              dueItems,
              returnUrl,
              unsubscribeUrl,
              kind: 'review_due',
            });
            await recordNudge(db, { nudgeKey, kind: 'review_due', email: order.purchaserEmail, status: 'sent', now: current });
            counts.reviewDue += 1;
          } catch (err) {
            console.error('[nudges] review_due failed:', err && err.message ? err.message : err);
            await recordNudge(db, { nudgeKey, kind: 'review_due', email: order.purchaserEmail, status: 'failed', now: current }).catch(() => {});
            counts.failed += 1;
          }
        }
      }
    }

    // (c) Weekly parent progress digest (Sundays in America/Chicago, or forceWeekly)
    if (isSunday) {
      const weeklyKey = `order:${order.id}:weekly:${weekKey}`;
      if (await alreadyLogged(db, weeklyKey)) {
        counts.skipped += 1;
      } else {
        const masteryDelta = computeMasteryDelta(order.progress);
        actions.push({ kind: 'weekly_parent_digest', nudgeKey: weeklyKey, targetId: order.id, dryRun });
        if (dryRun) {
          counts.weeklyDigest += 1;
        } else {
          try {
            await mailer.sendSelfStudyWeeklyParentDigest({
              email: order.purchaserEmail,
              lang: 'en',
              masteryDelta,
              returnUrl: `${base}/self-study/algebra#report`,
              unsubscribeUrl,
            });
            await recordNudge(db, { nudgeKey: weeklyKey, kind: 'weekly_parent_digest', email: order.purchaserEmail, status: 'sent', now: current });
            counts.weeklyDigest += 1;
          } catch (err) {
            console.error('[nudges] weekly_parent_digest failed:', err && err.message ? err.message : err);
            await recordNudge(db, { nudgeKey: weeklyKey, kind: 'weekly_parent_digest', email: order.purchaserEmail, status: 'failed', now: current }).catch(() => {});
            counts.failed += 1;
          }
        }
      }
    }
  }

  return {
    dryRun: Boolean(dryRun),
    now: nowIso,
    counts,
    actions,
  };
}

module.exports = {
  runSelfStudyNudges,
  hashRecipient,
  isoWeekKey,
};
