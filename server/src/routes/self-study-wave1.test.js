'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const { createPublicTryHandoffRouter } = require('./public-try-handoff');
const {
  createInternalSelfStudyNudgesRouter,
  createPublicUnsubscribeRouter,
} = require('./internal-self-study-nudges');
const { runSelfStudyNudges, hashRecipient } = require('../selfStudy/nudges');
const { computeMasteryDelta } = require('../selfStudy/masteryDelta');

function startServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function reqJson(baseUrl, method, urlPath, body, headers = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed, headers: res.headers };
}

function createFakeDb() {
  const handoffs = new Map();
  const nudgeLogs = new Map();
  const nudgePrefs = new Map();
  const orders = [];

  return {
    _handoffs: handoffs,
    _nudgeLogs: nudgeLogs,
    _nudgePrefs: nudgePrefs,
    _orders: orders,
    selfStudyTryHandoff: {
      create: async ({ data }) => {
        const row = {
          createdAt: new Date(),
          unsubscribedAt: null,
          reminderSentAt: null,
          claimedOrderId: null,
          ...data,
        };
        handoffs.set(row.token, row);
        return row;
      },
      findUnique: async ({ where }) => handoffs.get(where.token) || null,
      findMany: async ({ where }) => {
        const out = [];
        for (const row of handoffs.values()) {
          if (where.email?.not === null && !row.email) continue;
          if (where.unsubscribedAt === null && row.unsubscribedAt) continue;
          if (where.reminderSentAt === null && row.reminderSentAt) continue;
          if (where.createdAt?.lte && new Date(row.createdAt) > where.createdAt.lte) continue;
          if (where.expiresAt?.gt && new Date(row.expiresAt) <= where.expiresAt.gt) continue;
          out.push(row);
        }
        return out;
      },
      update: async ({ where, data }) => {
        const row = handoffs.get(where.token);
        if (!row) throw new Error('Not found');
        Object.assign(row, data);
        return row;
      },
    },
    selfStudyNudgeLog: {
      findUnique: async ({ where }) => nudgeLogs.get(where.nudgeKey) || null,
      create: async ({ data }) => {
        if (nudgeLogs.has(data.nudgeKey)) throw new Error('Unique constraint');
        nudgeLogs.set(data.nudgeKey, data);
        return data;
      },
    },
    selfStudyNudgePreference: {
      findUnique: async ({ where }) => {
        if (where.orderId) return nudgePrefs.get(where.orderId) || null;
        if (where.unsubscribeToken) {
          for (const pref of nudgePrefs.values()) {
            if (pref.unsubscribeToken === where.unsubscribeToken) return pref;
          }
        }
        return null;
      },
      create: async ({ data }) => {
        const row = { unsubscribedAt: null, ...data };
        nudgePrefs.set(row.orderId, row);
        return row;
      },
      update: async ({ where, data }) => {
        const row = nudgePrefs.get(where.orderId);
        if (!row) throw new Error('Not found');
        Object.assign(row, data);
        return row;
      },
    },
    selfStudyOrder: {
      findMany: async () => orders,
    },
  };
}

describe('Wave 1: Schema Isolation Contract', () => {
  test('new Wave 1 Prisma models have zero @relation and zero academic/tuition coupling', () => {
    const schema = fs.readFileSync(path.join(__dirname, '../../prisma/schema.prisma'), 'utf8');
    const forbidden = [
      'Student',
      'StudentAccount',
      'Enrollment',
      'ParentAccount',
      'Subscription',
      'Application',
      'ApplicationEvent',
    ];

    for (const modelName of ['SelfStudyTryHandoff', 'SelfStudyNudgeLog', 'SelfStudyNudgePreference']) {
      const match = schema.match(new RegExp(`model ${modelName} \\{[\\s\\S]*?\\n\\}`));
      expect(match).toBeTruthy();
      const body = match[0];
      expect(body).not.toContain('@relation');
      for (const table of forbidden) {
        expect(body).not.toMatch(new RegExp(`\\b${table}\\b`));
      }
    }
  });
});

describe('Wave 1 Gap 1: /api/public/try-handoff round-trip & zero email leak', () => {
  test('creates handoff, emails report with 30s video anchors, and GET never leaks email', async () => {
    const db = createFakeDb();
    const sentEmails = [];
    const mailer = {
      sendTryMisconceptionReportEmail: async (args) => {
        sentEmails.push(args);
        return { id: 'msg-1' };
      },
    };
    const now = new Date('2026-12-26T15:00:00.000Z');
    const app = express();
    app.use(express.json());
    app.use('/api/public', createPublicTryHandoffRouter({ db, mailer, clock: () => now }));
    const { server, baseUrl } = await startServer(app);

    try {
      // Invalid misconceptionId rejected
      const badId = await reqJson(baseUrl, 'POST', '/api/public/try-handoff', {
        subject: 'algebra-i',
        misconceptionIds: ['nonexistent_bug_id'],
      });
      expect(badId.status).toBe(400);
      expect(badId.body.code).toBe('INVALID_MISCONCEPTION_ID');

      // Invalid email rejected
      const badEmail = await reqJson(baseUrl, 'POST', '/api/public/try-handoff', {
        subject: 'algebra-i',
        misconceptionIds: ['alg1_rate_fixed_fee_swapped'],
        email: 'not-an-email',
      });
      expect(badEmail.status).toBe(400);
      expect(badEmail.body.code).toBe('INVALID_EMAIL');

      // Valid handoff with email
      const created = await reqJson(baseUrl, 'POST', '/api/public/try-handoff', {
        subject: 'algebra-i',
        lang: 'zh-CN',
        source: 'yt-shorts',
        misconceptionIds: ['alg1_rate_fixed_fee_swapped', 'alg1_budget_forgot_fixed_fee'],
        scoreCorrect: 1,
        scoreTotal: 3,
        email: 'Parent@Example.COM',
      });
      expect(created.status).toBe(201);
      expect(created.body.token).toBeTruthy();
      expect(created.body.handoffUrl).toBe(`/self-study/algebra?handoff=${created.body.token}`);
      expect(created.body.videoAnchors.length).toBeGreaterThanOrEqual(1);
      expect(created.body.emailSent).toBe(true);
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0].email).toBe('parent@example.com');
      expect(sentEmails[0].lang).toBe('zh');
      expect(sentEmails[0].unsubscribeUrl).toContain(`try%3A${created.body.token}`);

      // GET returns non-PII summary and NEVER returns email
      const fetched = await reqJson(baseUrl, 'GET', `/api/public/try-handoff/${created.body.token}`);
      expect(fetched.status).toBe(200);
      expect(fetched.body.misconceptionIds).toEqual(['alg1_rate_fixed_fee_swapped', 'alg1_budget_forgot_fixed_fee']);
      expect(fetched.body.scoreCorrect).toBe(1);
      expect(fetched.body.scoreTotal).toBe(3);
      expect(fetched.body.videoAnchors.length).toBeGreaterThanOrEqual(1);
      expect(fetched.body.email).toBeUndefined();
      expect(JSON.stringify(fetched.body)).not.toContain('parent@example.com');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('Wave 1 Gap 2: Automated nudges idempotency, unsubscribe & cron secret guard', () => {
  test('runSelfStudyNudges sends 48h try check, due review, and Sunday weekly digest idempotently', async () => {
    const db = createFakeDb();
    const sentReminders = [];
    const sentDigests = [];
    const mailer = {
      sendSelfStudyReviewReminderEmail: async (args) => { sentReminders.push(args); return { id: 'r1' }; },
      sendSelfStudyWeeklyParentDigest: async (args) => { sentDigests.push(args); return { id: 'd1' }; },
    };

    // Sunday 2026-12-27 15:00 UTC (9:00 AM America/Chicago)
    const sunday = new Date('2026-12-27T15:00:00.000Z');
    const threeDaysAgo = new Date(sunday.getTime() - 72 * 3600 * 1000);
    const inThirtyDays = new Date(sunday.getTime() + 30 * 86400 * 1000);

    await db.selfStudyTryHandoff.create({
      data: {
        token: 'try_tok_48h',
        subject: 'algebra-i',
        lang: 'en',
        source: 'direct',
        misconceptionIds: ['alg1_rate_fixed_fee_swapped'],
        email: 'try-parent@example.com',
        createdAt: threeDaysAgo,
        expiresAt: inThirtyDays,
      },
    });

    db._orders.push({
      id: 'ord_active_1',
      status: 'active',
      purchaserEmail: 'paid-parent@example.com',
      entitlement: { status: 'active', expiresAt: inThirtyDays },
      progress: {
        diagnostic: { scoreCorrect: 1, scoreTotal: 3, misconceptionIds: ['alg1_rate_fixed_fee_swapped', 'alg1_fixed_fee_multiplied'] },
        independentCheck: { correct: 3, total: 3 },
        delayedReview: {
          misconceptionMastery: {
            alg1_rate_fixed_fee_swapped: {
              misconceptionId: 'alg1_rate_fixed_fee_swapped',
              status: 'active',
              consecutiveCorrect: 0,
              nextReviewAt: threeDaysAgo.toISOString(),
            },
            alg1_fixed_fee_multiplied: {
              misconceptionId: 'alg1_fixed_fee_multiplied',
              status: 'cleared',
              consecutiveCorrect: 2,
              clearedAt: threeDaysAgo.toISOString(),
              nextReviewAt: inThirtyDays.toISOString(),
            },
          },
        },
      },
    });

    // Dry-run does not send or log
    const dry = await runSelfStudyNudges({ db, mailer, now: sunday, dryRun: true });
    expect(dry.counts).toEqual({ try48h: 1, reviewDue: 1, weeklyDigest: 1, skipped: 0, failed: 0 });
    expect(sentReminders).toHaveLength(0);
    expect(sentDigests).toHaveLength(0);
    expect(db._nudgeLogs.size).toBe(0);

    // Live run sends all 3
    const live1 = await runSelfStudyNudges({ db, mailer, now: sunday, dryRun: false });
    expect(live1.counts).toEqual({ try48h: 1, reviewDue: 1, weeklyDigest: 1, skipped: 0, failed: 0 });
    expect(sentReminders).toHaveLength(2);
    expect(sentDigests).toHaveLength(1);
    expect(db._nudgeLogs.size).toBe(3);

    // Recipient hash stores zero plaintext PII
    for (const log of db._nudgeLogs.values()) {
      expect(log.recipientHash).not.toContain('@');
      expect(log.recipientHash).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(db._nudgeLogs.get('handoff:try_tok_48h:48h').recipientHash).toBe(hashRecipient('try-parent@example.com'));

    // Re-running same day is 100% idempotent (0 new emails)
    const live2 = await runSelfStudyNudges({ db, mailer, now: sunday, dryRun: false });
    expect(live2.counts.try48h).toBe(0);
    expect(live2.counts.reviewDue).toBe(0);
    expect(live2.counts.weeklyDigest).toBe(0);
    expect(sentReminders).toHaveLength(2);
    expect(sentDigests).toHaveLength(1);
  });

  test('cron endpoint enforces X-Internal-Cron-Secret and unsubscribe route marks opt-out', async () => {
    const db = createFakeDb();
    await db.selfStudyTryHandoff.create({
      data: {
        token: 'tok_unsub',
        subject: 'algebra-i',
        email: 'u@example.com',
        expiresAt: new Date('2027-01-26T00:00:00.000Z'),
      },
    });
    await db.selfStudyNudgePreference.create({
      data: { orderId: 'ord_u1', unsubscribeToken: 'pref_unsub_1' },
    });

    const app = express();
    app.use(express.json());
    app.use('/api/internal/cron', createInternalSelfStudyNudgesRouter({
      db,
      env: { INTERNAL_CRON_SECRET: 'super-secret-cron-token-123' },
      clock: () => new Date('2026-12-26T15:00:00.000Z'),
    }));
    app.use('/api/internal/cron-unset', createInternalSelfStudyNudgesRouter({
      db,
      env: {},
    }));
    app.use('/api/public', createPublicUnsubscribeRouter({ db }));

    const { server, baseUrl } = await startServer(app);
    try {
      const unset = await reqJson(baseUrl, 'POST', '/api/internal/cron-unset/self-study-nudges', {});
      expect(unset.status).toBe(503);

      const noAuth = await reqJson(baseUrl, 'POST', '/api/internal/cron/self-study-nudges', {});
      expect(noAuth.status).toBe(401);

      const badAuth = await reqJson(baseUrl, 'POST', '/api/internal/cron/self-study-nudges', {}, {
        'X-Internal-Cron-Secret': 'wrong-secret',
      });
      expect(badAuth.status).toBe(401);

      const ok = await reqJson(baseUrl, 'POST', '/api/internal/cron/self-study-nudges', { dryRun: true }, {
        'X-Internal-Cron-Secret': 'super-secret-cron-token-123',
      });
      expect(ok.status).toBe(200);
      expect(ok.body.dryRun).toBe(true);

      // Unsubscribe try handoff
      const unsubTry = await reqJson(baseUrl, 'GET', '/api/public/self-study-unsubscribe?token=try:tok_unsub');
      expect(unsubTry.status).toBe(200);
      expect(db._handoffs.get('tok_unsub').unsubscribedAt).toBeTruthy();

      // Unsubscribe paid order
      const unsubOrd = await reqJson(baseUrl, 'GET', '/api/public/self-study-unsubscribe?token=pref_unsub_1');
      expect(unsubOrd.status).toBe(200);
      expect(db._nudgePrefs.get('ord_u1').unsubscribedAt).toBeTruthy();
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('Wave 1 Gap 4: computeMasteryDelta', () => {
  test('quantifies Before vs. After misconceptions and independent check improvement', () => {
    const delta = computeMasteryDelta({
      diagnostic: {
        scoreCorrect: 1,
        scoreTotal: 3,
        misconceptionIds: ['alg1_rate_fixed_fee_swapped', 'alg1_fixed_fee_multiplied', 'alg1_budget_forgot_fixed_fee'],
      },
      independentCheck: { correct: 3, total: 3 },
      delayedReview: {
        misconceptionMastery: {
          alg1_rate_fixed_fee_swapped: { status: 'cleared', clearedAt: '2026-12-26T12:00:00.000Z' },
          alg1_fixed_fee_multiplied: { status: 'clearing' },
          alg1_budget_forgot_fixed_fee: { status: 'active' },
        },
      },
    });

    expect(delta.initialMisconceptionCount).toBe(3);
    expect(delta.clearedCount).toBe(1);
    expect(delta.clearingCount).toBe(1);
    expect(delta.activeCount).toBe(1);
    expect(delta.initialIndependentScore).toEqual({ correct: 1, total: 3, percent: 33 });
    expect(delta.latestIndependentScore).toEqual({ correct: 3, total: 3, percent: 100 });
    expect(delta.clearedItems).toHaveLength(1);
    expect(delta.clearedItems[0].misconceptionId).toBe('alg1_rate_fixed_fee_swapped');
    expect(delta.clearedItems[0].labelEn).toBeTruthy();
    expect(delta.clearedItems[0].labelZh).toBeTruthy();
    expect(delta.hasImprovement).toBe(true);
  });
});
