'use strict';

const fs = require('fs');
const path = require('path');

const {
  CONCEPT_NODES,
  MISCONCEPTION_RULES,
  ITEM_TEMPLATES,
  generateItem,
  generateItemForMisconception,
} = require('./itemBank');

const {
  buildAdaptiveMicroCheck,
  evaluateMicroCheck,
  updateMisconceptionMastery,
  buildMisconceptionReviewQueue,
  extractMasteryMap,
  mergeMasteryIntoDelayedReview,
} = require('./adaptiveEngine');

const {
  MAX_LLM_CALLS_PER_ORDER_PER_DAY,
  explainMisconception,
  resetMemoryRateLimitForTest,
} = require('./explainer');

const { VIDEO_ANCHORS, getVideoAnchor, attachVideoAnchor } = require('./videoAnchors');
const { viewDelayedReview, recordDelayedReview } = require('./delayedReview');
const { classify } = require('./diagnostic');
const { recordRemediation } = require('./remediation');
const { recordCheck } = require('./independentCheck');
const { computeMisconceptionStats } = require('../routes/public-misconception-telemetry');
const funnelRouter = require('../routes/public-self-study-funnel');

describe('Module 1: Parameterized Item Bank & Misconception Rules', () => {
  test('defines all 13 Algebra I misconceptions and 6 concept nodes', () => {
    expect(Object.keys(MISCONCEPTION_RULES).length).toBeGreaterThanOrEqual(25);
    expect(Object.keys(CONCEPT_NODES).length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(ITEM_TEMPLATES).length).toBeGreaterThanOrEqual(11);

    const requiredIds = [
      'alg1_rate_as_quantity',
      'alg1_fixed_fee_as_quantity',
      'alg1_billing_basis_mismatch',
      'alg1_total_cost_as_quantity',
      'alg1_fixed_fee_multiplied',
      'alg1_rate_fixed_fee_swapped',
      'alg1_budget_round_up_over_limit',
      'alg1_budget_forgot_fixed_fee',
      'alg1_budget_undercount_leftover',
      'alg1_compare_fixed_diff_as_answer',
      'alg1_compare_rate_or_off_by_one',
      'alg1_order_of_operations_left_to_right',
      'alg1_fixed_fee_grows_with_qty',
    ];
    for (const id of requiredIds) {
      expect(MISCONCEPTION_RULES[id]).toBeDefined();
      expect(MISCONCEPTION_RULES[id].bilingualLabel.en.length).toBeGreaterThan(3);
      expect(MISCONCEPTION_RULES[id].bilingualLabel.zh.length).toBeGreaterThan(2);
    }
  });

  test('generateItem is deterministic for identical seeds and varies across seeds', () => {
    const a1 = generateItem('check_budget', 'seed-alpha-1');
    const a2 = generateItem('check_budget', 'seed-alpha-1');
    const b1 = generateItem('check_budget', 'seed-beta-99');

    expect(a1).toEqual(a2);
    expect(a1.prompt.en).not.toEqual(b1.prompt.en);
  });

  test('all templates generate strictly distinct choices and valid parallel arrays across 20 seeds', () => {
    for (const templateId of Object.keys(ITEM_TEMPLATES)) {
      for (let s = 1; s <= 20; s += 1) {
        const item = generateItem(templateId, `t-${s}`);
        expect(item.choices.length).toBeGreaterThanOrEqual(3);
        expect(item.misconceptions).toHaveLength(item.choices.length);
        expect(item.help).toHaveLength(item.choices.length);
        expect(item.key).toBeGreaterThanOrEqual(0);
        expect(item.key).toBeLessThan(item.choices.length);
        expect(item.misconceptions[item.key]).toBeNull();

        const labelsEn = item.choices.map((c) => c.en);
        expect(new Set(labelsEn).size).toBe(labelsEn.length);
      }
    }
  });

  test('generateItemForMisconception targets every single one of the 13 misconceptions', () => {
    for (const id of Object.keys(MISCONCEPTION_RULES)) {
      const item = generateItemForMisconception(id, `target-${id}`);
      expect(item.targetMisconceptionId).toBe(id);
      expect(item.misconceptions).toContain(id);
      expect(item.videoAnchor).toBeDefined();
      expect(item.videoAnchor.misconceptionId).toBe(id);
    }
  });
});

describe('Module 2: Adaptive Micro-Check & Misconception-Level Spaced Repetition', () => {
  test('buildAdaptiveMicroCheck + evaluateMicroCheck separates slip from confirmed concept_gap', () => {
    const mc = buildAdaptiveMicroCheck({
      misconceptionId: 'alg1_rate_fixed_fee_swapped',
      itemId: 'q2',
      seed: 'check-1',
    });
    expect(mc.choices).toHaveLength(2);
    expect(mc.videoAnchor).toBeDefined();

    const wrongIdx = mc.expectedIndex === 0 ? 1 : 0;
    const passEval = evaluateMicroCheck({
      misconceptionId: mc.misconceptionId,
      answerIndex: mc.expectedIndex,
      expectedIndex: mc.expectedIndex,
    });
    expect(passEval.passed).toBe(true);
    expect(passEval.classification).toBe('slip');

    const gapEval = evaluateMicroCheck({
      misconceptionId: mc.misconceptionId,
      answerIndex: wrongIdx,
      expectedIndex: mc.expectedIndex,
      reflection: 'concept',
    });
    expect(gapEval.passed).toBe(false);
    expect(gapEval.classification).toBe('concept_gap');
    expect(gapEval.confirmedConceptGap).toBe(true);

    const selfSlipEval = evaluateMicroCheck({
      misconceptionId: mc.misconceptionId,
      answerIndex: wrongIdx,
      expectedIndex: mc.expectedIndex,
      reflection: 'slip',
    });
    expect(selfSlipEval.classification).toBe('slip');
  });

  test('updateMisconceptionMastery requires 2 consecutive correct transfers on fresh seeds to clear', () => {
    const t0 = '2026-12-26T12:00:00.000Z';
    const t1 = '2026-12-27T12:00:00.000Z';
    const t2 = '2026-12-29T12:00:00.000Z';

    // Miss -> active, 1 day
    let map = updateMisconceptionMastery({}, {
      misconceptionId: 'alg1_fixed_fee_multiplied',
      correct: false,
      nowIso: t0,
      seed: 's0',
    });
    expect(map.alg1_fixed_fee_multiplied.status).toBe('active');
    expect(map.alg1_fixed_fee_multiplied.intervalDays).toBe(1);
    expect(map.alg1_fixed_fee_multiplied.consecutiveCorrect).toBe(0);

    // 1st correct -> clearing, 2 days
    map = updateMisconceptionMastery(map, {
      misconceptionId: 'alg1_fixed_fee_multiplied',
      correct: true,
      nowIso: t1,
      seed: 's1',
    });
    expect(map.alg1_fixed_fee_multiplied.status).toBe('clearing');
    expect(map.alg1_fixed_fee_multiplied.intervalDays).toBe(2);
    expect(map.alg1_fixed_fee_multiplied.consecutiveCorrect).toBe(1);

    // Same seed replay does NOT advance to cleared
    map = updateMisconceptionMastery(map, {
      misconceptionId: 'alg1_fixed_fee_multiplied',
      correct: true,
      nowIso: t2,
      seed: 's1',
    });
    expect(map.alg1_fixed_fee_multiplied.status).toBe('clearing');

    // 2nd consecutive correct on fresh seed -> cleared, 7 days
    map = updateMisconceptionMastery(map, {
      misconceptionId: 'alg1_fixed_fee_multiplied',
      correct: true,
      nowIso: t2,
      seed: 's2-fresh',
    });
    expect(map.alg1_fixed_fee_multiplied.status).toBe('cleared');
    expect(map.alg1_fixed_fee_multiplied.intervalDays).toBe(7);
    expect(map.alg1_fixed_fee_multiplied.consecutiveCorrect).toBe(2);
  });

  test('buildMisconceptionReviewQueue prioritizes active gaps before clearing and uses fresh seeds', () => {
    let map = updateMisconceptionMastery({}, {
      misconceptionId: 'alg1_budget_forgot_fixed_fee',
      correct: true,
      nowIso: '2026-12-20T12:00:00.000Z',
      seed: 'seed-a',
    });
    map = updateMisconceptionMastery(map, {
      misconceptionId: 'alg1_rate_as_quantity',
      correct: false,
      nowIso: '2026-12-21T12:00:00.000Z',
      seed: 'seed-b',
    });

    const queue = buildMisconceptionReviewQueue(map, '2026-12-26T12:00:00.000Z');
    expect(queue.dueCount).toBe(2);
    expect(queue.items[0].misconceptionId).toBe('alg1_rate_as_quantity'); // active first
    expect(queue.items[1].misconceptionId).toBe('alg1_budget_forgot_fixed_fee'); // clearing second
    expect(queue.items[0].item.seed).not.toBe('seed-b');
    expect(queue.items[0].item.misconceptions).toContain('alg1_rate_as_quantity');
  });

  test('delayedReview persistence of misconceptionMastery is backwards-compatible with legacy review', () => {
    const t0 = new Date('2026-12-25T15:00:00.000Z');
    const diag = classify({ arithmetic: 'b', rate: 'a', reading: 'c', expression: 'b' });
    let rem = recordRemediation(diag, null, 'initial', 'b', t0);
    rem = recordRemediation(diag, rem, 'retry', 'a', t0);
    const check = recordCheck(diag, rem, null, 'badges-rule-v1', 'a', t0);
    const now = new Date('2026-12-26T15:00:00.000Z');

    const mastery = updateMisconceptionMastery({}, {
      misconceptionId: 'alg1_rate_fixed_fee_swapped',
      correct: false,
      nowIso: now.toISOString(),
      seed: 's1',
    });
    const merged = mergeMasteryIntoDelayedReview(null, mastery);
    expect(extractMasteryMap(merged)).toEqual(mastery);

    // Legacy daily review should still be "due" (not "unknown")
    const viewBefore = viewDelayedReview(diag, rem, check, merged, now);
    expect(viewBefore.status).toBe('due');

    // Recording legacy review preserves misconceptionMastery
    const recorded = recordDelayedReview(diag, rem, check, merged, viewBefore.question.id, 'b', now);
    expect(recorded.questionId).toBe(viewBefore.question.id);
    expect(extractMasteryMap(recorded)).toEqual(mastery);
  });
});

describe('Module 3: Constrained Layer-4 Hybrid Explainer & Cache', () => {
  beforeEach(() => {
    resetMemoryRateLimitForTest();
  });

  test('cache miss writes deterministic fallback to Postgres cache, then cache hit increments hitCount', async () => {
    const store = new Map();
    const mockPrisma = {
      selfStudyExplanationCache: {
        findUnique: jest.fn(async ({ where }) => (store.has(where.cacheKey) ? { ...store.get(where.cacheKey) } : null)),
        upsert: jest.fn(async ({ where, create }) => {
          store.set(where.cacheKey, { ...create });
          return create;
        }),
        update: jest.fn(async ({ where }) => {
          const cur = store.get(where.cacheKey);
          cur.hitCount += 1;
          return cur;
        }),
      },
    };

    const first = await explainMisconception({
      prisma: mockPrisma,
      itemId: 'q2',
      misconceptionId: 'alg1_fixed_fee_multiplied',
      lang: 'zh',
      style: 'counterexample',
      env: {},
    });
    expect(first.source).toBe('deterministic');
    expect(first.cacheHit).toBe(false);
    expect(first.counterexample.length).toBeGreaterThan(5);
    expect(first.videoAnchor).toBeDefined();
    expect(mockPrisma.selfStudyExplanationCache.upsert).toHaveBeenCalledTimes(1);

    const second = await explainMisconception({
      prisma: mockPrisma,
      itemId: 'q2',
      misconceptionId: 'alg1_fixed_fee_multiplied',
      lang: 'zh',
      style: 'counterexample',
      env: {},
    });
    expect(second.cacheHit).toBe(true);
    expect(second.hitCount).toBe(2);
    expect(mockPrisma.selfStudyExplanationCache.update).toHaveBeenCalledTimes(1);
  });

  test('uses constrained LLM when key is configured and enforces per-order daily cap', async () => {
    const mockFetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              counterexample: 'A $6 entry fee + $2/hr for 3 hours is $6 + $6 = $12, not $24.',
              guidingQuestion: 'How many times do you pay the entry fee at the door?',
              classifiedMisconceptionId: 'alg1_fixed_fee_multiplied',
            }),
          },
        }],
      }),
    }));

    const res = await explainMisconception({
      prisma: {
        selfStudyExplanationCache: {
          findUnique: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({}),
        },
        selfStudyEvent: {
          count: jest.fn().mockResolvedValue(0),
          create: jest.fn().mockResolvedValue({}),
        },
      },
      orderId: 'ord-1',
      itemId: 'q5',
      misconceptionId: 'alg1_fixed_fee_multiplied',
      lang: 'en',
      env: { XAI_API_KEY: 'test-key' },
      fetchImpl: mockFetch,
    });
    expect(res.source).toBe('llm');
    expect(res.rateLimited).toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // When DB event count hits cap, falls back to deterministic without calling LLM
    const capped = await explainMisconception({
      prisma: {
        selfStudyExplanationCache: {
          findUnique: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({}),
        },
        selfStudyEvent: {
          count: jest.fn().mockResolvedValue(MAX_LLM_CALLS_PER_ORDER_PER_DAY),
        },
      },
      orderId: 'ord-capped',
      itemId: 'q5',
      misconceptionId: 'alg1_fixed_fee_multiplied',
      lang: 'en',
      env: { XAI_API_KEY: 'test-key' },
      fetchImpl: mockFetch,
    });
    expect(capped.source).toBe('deterministic');
    expect(capped.rateLimited).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

describe('Module 4 Hook & Module 5 Telemetry + Schema Isolation', () => {
  test('all 13 misconceptions have verified video anchors with valid YouTube timestamp URLs', () => {
    expect(Object.keys(VIDEO_ANCHORS).length).toBeGreaterThanOrEqual(25);
    for (const id of Object.keys(MISCONCEPTION_RULES)) {
      const anchor = getVideoAnchor(id);
      expect(anchor).toBeTruthy();
      expect(anchor.url).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=.*&t=\d+s$/);
      expect(anchor.endSec).toBeGreaterThan(anchor.startSec);
    }
    const attached = attachVideoAnchor({ ok: true }, 'alg1_rate_as_quantity');
    expect(attached.videoAnchor.videoId).toBeTruthy();
  });

  test('funnel allowlist includes yt and yt-shorts alongside existing sources', () => {
    expect(funnelRouter.ALLOWED_SOURCES).toContain('yt');
    expect(funnelRouter.ALLOWED_SOURCES).toContain('yt-shorts');
    expect(funnelRouter.ALLOWED_SOURCES).toContain('direct');
  });

  test('computeMisconceptionStats calculates Explanation Lift and lowLiftAlerts accurately', () => {
    const { items, lowLiftAlerts } = computeMisconceptionStats([
      {
        subject: 'algebra-1',
        itemId: 'q2',
        misconceptionId: 'alg1_fixed_fee_multiplied',
        triggerCount: 12,
        slipCount: 3,
        conceptCount: 9,
        microCheckShown: 10,
        microCheckPassed: 4, // 0.40 < 0.60 with >= 5 samples -> alert!
        explainAnotherWayCount: 5,
      },
      {
        subject: 'algebra-1',
        itemId: 'q3',
        misconceptionId: 'alg1_budget_round_up_over_limit',
        triggerCount: 8,
        slipCount: 4,
        conceptCount: 4,
        microCheckShown: 8,
        microCheckPassed: 7, // 0.875 >= 0.60 -> healthy
        explainAnotherWayCount: 1,
      },
      {
        subject: 'algebra-1',
        itemId: 'q1',
        misconceptionId: 'alg1_rate_as_quantity',
        triggerCount: 3,
        slipCount: 1,
        conceptCount: 2,
        microCheckShown: 3,
        microCheckPassed: 1, // < 5 samples -> no alert yet
        explainAnotherWayCount: 0,
      },
    ]);

    expect(items).toHaveLength(3);
    const q2 = items.find((i) => i.itemId === 'q2');
    expect(q2.explanationLift).toBe(0.4);
    expect(q2.slipRatio).toBe(0.25);
    expect(q2.conceptRatio).toBe(0.75);

    expect(lowLiftAlerts).toHaveLength(1);
    expect(lowLiftAlerts[0].itemId).toBe('q2');
    expect(lowLiftAlerts[0].explanationLift).toBe(0.4);
  });

  test('new Prisma models have zero coupling to academic/tuition tables', () => {
    const schema = fs.readFileSync(path.join(__dirname, '../../prisma/schema.prisma'), 'utf8');
    const forbidden = ['Student', 'StudentAccount', 'Enrollment', 'ParentAccount', 'Subscription', 'Application', 'ApplicationEvent'];

    for (const modelName of ['SelfStudyExplanationCache', 'MisconceptionStatsDaily']) {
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
