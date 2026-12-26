'use strict';

const express = require('express');
const cookieParser = require('cookie-parser');

const mockPrisma = {
  selfStudyExplanationCache: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
  },
  selfStudyEvent: {
    count: jest.fn(),
    create: jest.fn(),
  },
  misconceptionStatsDaily: {
    upsert: jest.fn(),
    findMany: jest.fn(),
  },
};

jest.mock('../lib/prisma', () => mockPrisma);

const { createSelfStudyRouter } = require('./self-study');
const telemetryRouter = require('./public-misconception-telemetry');

function makeTestApp(storeOverrides = {}) {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  const mockStore = {
    getSessionOrderId: jest.fn().mockResolvedValue('ord-test-1'),
    submitMicroCheck: jest.fn().mockResolvedValue({
      evaluation: { misconceptionId: 'alg1_rate_fixed_fee_swapped', passed: true, classification: 'slip' },
      mastery: { status: 'clearing', consecutiveCorrect: 1, intervalDays: 2 },
    }),
    getMisconceptionReviewQueue: jest.fn().mockResolvedValue({
      dueCount: 1,
      totalTracked: 1,
      items: [{ misconceptionId: 'alg1_rate_fixed_fee_swapped' }],
    }),
    submitMisconceptionReview: jest.fn().mockResolvedValue({
      misconceptionId: 'alg1_rate_fixed_fee_swapped',
      correct: true,
      mastery: { status: 'cleared', consecutiveCorrect: 2, intervalDays: 7 },
      queue: { dueCount: 0, items: [] },
    }),
    ...storeOverrides,
  };
  app.use('/api/self-study', createSelfStudyRouter({ store: mockStore, db: mockPrisma, env: { NODE_ENV: 'test' } }));
  app.use('/api/public', telemetryRouter);
  return { app, mockStore };
}

async function reqJson(app, method, url, body) {
  const server = app.listen(0);
  const port = server.address().port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${url}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (_) { json = null; }
    return { status: res.status, json };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('Learning Engine v2 Express routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.selfStudyExplanationCache.findUnique.mockResolvedValue(null);
    mockPrisma.selfStudyExplanationCache.upsert.mockResolvedValue({});
    mockPrisma.selfStudyEvent.count.mockResolvedValue(0);
    mockPrisma.misconceptionStatsDaily.upsert.mockResolvedValue({});
    mockPrisma.misconceptionStatsDaily.findMany.mockResolvedValue([]);
  });

  test('POST /api/self-study/micro-check/start & /submit', async () => {
    const { app } = makeTestApp();
    const start = await reqJson(app, 'POST', '/api/self-study/micro-check/start', {
      misconceptionId: 'alg1_rate_fixed_fee_swapped',
      itemId: 'q2',
      seed: 'rt-1',
    });
    expect(start.status).toBe(200);
    expect(start.json.misconceptionId).toBe('alg1_rate_fixed_fee_swapped');
    expect(start.json.choices).toHaveLength(2);
    expect(start.json.videoAnchor).toBeDefined();

    const submit = await reqJson(app, 'POST', '/api/self-study/micro-check/submit', {
      misconceptionId: 'alg1_rate_fixed_fee_swapped',
      answerIndex: start.json.expectedIndex,
      expectedIndex: start.json.expectedIndex,
      seed: 'rt-1',
    });
    expect(submit.status).toBe(200);
    expect(submit.json.evaluation.passed).toBe(true);
  });

  test('GET /api/self-study/review-queue & POST /api/self-study/review-queue/submit', async () => {
    const { app } = makeTestApp();
    const q = await reqJson(app, 'GET', '/api/self-study/review-queue');
    expect(q.status).toBe(200);
    expect(q.json.dueCount).toBe(1);

    const sub = await reqJson(app, 'POST', '/api/self-study/review-queue/submit', {
      misconceptionId: 'alg1_rate_fixed_fee_swapped',
      correct: true,
      seed: 'rev-2',
    });
    expect(sub.status).toBe(200);
    expect(sub.json.mastery.status).toBe('cleared');
  });

  test('POST /api/self-study/explain returns deterministic explanation + videoAnchor', async () => {
    const { app } = makeTestApp();
    const exp = await reqJson(app, 'POST', '/api/self-study/explain', {
      itemId: 'q2',
      misconceptionId: 'alg1_fixed_fee_multiplied',
      lang: 'en',
      style: 'counterexample',
    });
    expect(exp.status).toBe(200);
    expect(exp.json.source).toBe('deterministic');
    expect(exp.json.counterexample.length).toBeGreaterThan(5);
    expect(exp.json.guidingQuestion.length).toBeGreaterThan(5);
    expect(exp.json.videoAnchor).toBeDefined();
  });

  test('POST /api/public/misconception-telemetry & GET /api/public/misconception-stats', async () => {
    const { app } = makeTestApp();
    const bad = await reqJson(app, 'POST', '/api/public/misconception-telemetry', {
      event: 'trigger',
      itemId: 'q2',
      misconceptionId: 'alg1_fixed_fee_multiplied',
      email: 'pii@example.com',
    });
    expect(bad.status).toBe(400);

    const ok = await reqJson(app, 'POST', '/api/public/misconception-telemetry', {
      event: 'micro_check_passed',
      subject: 'algebra-1',
      itemId: 'q2',
      misconceptionId: 'alg1_fixed_fee_multiplied',
      lang: 'en',
    });
    expect(ok.status).toBe(204);
    expect(mockPrisma.misconceptionStatsDaily.upsert).toHaveBeenCalledTimes(1);

    mockPrisma.misconceptionStatsDaily.findMany.mockResolvedValue([
      {
        subject: 'algebra-1',
        itemId: 'q2',
        misconceptionId: 'alg1_fixed_fee_multiplied',
        triggerCount: 10,
        slipCount: 2,
        conceptCount: 8,
        microCheckShown: 6,
        microCheckPassed: 3,
        explainAnotherWayCount: 4,
      },
    ]);
    const stats = await reqJson(app, 'GET', '/api/public/misconception-stats?subject=algebra-1');
    expect(stats.status).toBe(200);
    expect(stats.json.items).toHaveLength(1);
    expect(stats.json.lowLiftAlerts).toHaveLength(1);
    expect(stats.json.lowLiftAlerts[0].explanationLift).toBe(0.5);
  });
});
