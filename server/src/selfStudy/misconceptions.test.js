'use strict';

const { MISCONCEPTIONS, STEP_ORDER } = require('./misconceptions');
const { classify, diagnosticView, DIAGNOSTIC_META, questions } = require('./diagnostic');
const { viewRemediation, recordRemediation, REMEDIATION_DEFINITIONS } = require('./remediation');
const { viewCheck, recordCheck, CHECK_DEFINITIONS } = require('./independentCheck');
const {
  viewDelayedReview,
  recordDelayedReview,
  viewWeeklyReview,
  recordWeeklyReview,
  REVIEW_DEFINITIONS,
} = require('./delayedReview');

const VALID_STEPS = new Set(['read_quantities', 'write_rule', 'compute', 'compare']);

function assertValidMisconception(m) {
  expect(m).toBeTruthy();
  expect(typeof m.misconceptionId).toBe('string');
  expect(MISCONCEPTIONS[m.misconceptionId]).toBeDefined();
  expect(m.subject).toBe('algebra-1');
  expect(typeof m.skillId).toBe('number');
  expect(typeof m.bilingualLabel?.en).toBe('string');
  expect(m.bilingualLabel.en.length).toBeGreaterThan(3);
  expect(typeof m.bilingualLabel?.zh).toBe('string');
  expect(m.bilingualLabel.zh.length).toBeGreaterThan(2);
  expect(typeof m.pinpointExplanation?.en).toBe('string');
  expect(m.pinpointExplanation.en.length).toBeGreaterThan(5);
  expect(typeof m.pinpointExplanation?.zh).toBe('string');
  expect(m.pinpointExplanation.zh.length).toBeGreaterThan(4);
  expect(VALID_STEPS.has(m.stepBroken)).toBe(true);
  expect(Array.isArray(m.stepsIntact)).toBe(true);
  for (const s of m.stepsIntact) expect(VALID_STEPS.has(s)).toBe(true);
  expect(typeof m.microCheck?.prompt?.en).toBe('string');
  expect(typeof m.microCheck?.prompt?.zh).toBe('string');
  expect(typeof m.microCheck?.expected?.en).toBe('string');
  expect(typeof m.microCheck?.expected?.zh).toBe('string');
}

describe('Self-Study Misconception-Driven Learning (Layers 1-3)', () => {
  test('100% distractor coverage across diagnostic, remediation, independentCheck, and delayedReview', () => {
    // 1. Diagnostic
    for (const q of questions) {
      const meta = DIAGNOSTIC_META[q.id];
      expect(meta).toBeDefined();
      const wrongOptions = q.options.filter(o => o.id !== meta.correct);
      expect(wrongOptions.length).toBeGreaterThan(0);
      for (const opt of wrongOptions) {
        const d = meta.distractors[opt.id];
        expect(d).toBeDefined();
        expect(MISCONCEPTIONS[d.misconceptionId]).toBeDefined();
        expect(d.pinpoint?.en).toBeTruthy();
        expect(d.pinpoint?.zh).toBeTruthy();
      }
    }

    // 2. Remediation (main + foundation)
    for (const def of Object.values(REMEDIATION_DEFINITIONS)) {
      for (const opt of def.question.options.filter(o => o.id !== 'a')) {
        expect(MISCONCEPTIONS[def.distractors.main[opt.id].misconceptionId]).toBeDefined();
      }
      for (const opt of def.foundation.options.filter(o => o.id !== 'c')) {
        expect(MISCONCEPTIONS[def.distractors.foundation[opt.id].misconceptionId]).toBeDefined();
      }
    }

    // 3. Independent checks
    for (const def of Object.values(CHECK_DEFINITIONS)) {
      for (const opt of def.question.options.filter(o => o.id !== def.correct)) {
        expect(MISCONCEPTIONS[def.distractors[opt.id].misconceptionId]).toBeDefined();
      }
    }

    // 4. Delayed & weekly reviews
    for (const def of Object.values(REVIEW_DEFINITIONS)) {
      for (const opt of def.question.options.filter(o => o.id !== def.correct)) {
        expect(MISCONCEPTIONS[def.distractors[opt.id].misconceptionId]).toBeDefined();
      }
    }
  });

  test('diagnosticView preserves backwards-compatible shape and never leaks keys before submission', () => {
    const before = diagnosticView(null);
    expect(before.result).toBeNull();
    expect(before.questions).toHaveLength(4);
    for (const q of before.questions) {
      expect(q.correctOptionId).toBeUndefined();
      expect(q.distractors).toBeUndefined();
    }
  });

  test('diagnosticView groups shared root misconceptions and identifies intact steps', () => {
    // Student gets arithmetic (b) and reading (c) RIGHT, misses rate (c) and expression (c) with the same misconception
    const first = classify({ arithmetic: 'b', rate: 'c', reading: 'c', expression: 'c' });
    expect(first.route).toBe('separate-fees');

    const view = diagnosticView(first);
    expect(view.result.version).toBe('linear-cost-v1');
    expect(view.result.route).toBe('separate-fees');
    expect(view.result.next.title.en).toContain('Separate the fixed fee');
    expect(view.result.items).toHaveLength(4);

    const missedItems = view.result.items.filter(i => !i.correct);
    expect(missedItems).toHaveLength(2);
    for (const item of missedItems) {
      assertValidMisconception(item.misconception);
      expect(item.misconception.misconceptionId).toBe('alg1_fixed_fee_multiplied');
    }

    const summary = view.result.misconceptionSummary;
    expect(summary.totalItems).toBe(4);
    expect(summary.correctCount).toBe(2);
    expect(summary.missedCount).toBe(2);
    expect(summary.strengths.map(s => s.questionId)).toEqual(['arithmetic', 'reading']);
    expect(summary.intactSteps).toEqual(['read_quantities', 'compute']);
    expect(summary.brokenSteps).toEqual(['write_rule']);
    expect(summary.groupedMisconceptions).toHaveLength(1);
    expect(summary.groupedMisconceptions[0].misconceptionId).toBe('alg1_fixed_fee_multiplied');
    expect(summary.groupedMisconceptions[0].items.map(i => i.questionId)).toEqual(['rate', 'expression']);
  });

  test('diagnosticView reports all steps intact when all 4 answers are correct', () => {
    const first = classify({ arithmetic: 'b', rate: 'b', reading: 'c', expression: 'a' });
    const view = diagnosticView(first);
    expect(view.result.route).toBe('apply-rule');
    expect(view.result.misconceptionSummary.correctCount).toBe(4);
    expect(view.result.misconceptionSummary.missedCount).toBe(0);
    expect(view.result.misconceptionSummary.intactSteps).toEqual(STEP_ORDER);
    expect(view.result.misconceptionSummary.groupedMisconceptions).toEqual([]);
  });

  test('remediation, independentCheck, and delayed/weekly reviews attach misconception on wrong answer only', () => {
    const now = new Date('2026-12-25T15:00:00.000Z');
    const first = classify({ arithmetic: 'b', rate: 'a', reading: 'c', expression: 'b' });

    // Remediation wrong answer -> misconception attached
    let remSaved = recordRemediation(first, null, 'initial', 'b', now);
    let remView = viewRemediation(first, remSaved);
    expect(remView.stage).toBe('retry');
    assertValidMisconception(remView.misconception);
    expect(remView.misconception.misconceptionId).toBe('alg1_rate_fixed_fee_swapped');

    // Remediation retry correct -> done, no misconception
    remSaved = recordRemediation(first, remSaved, 'retry', 'a', now);
    remView = viewRemediation(first, remSaved);
    expect(remView.stage).toBe('done');
    expect(remView.misconception).toBeNull();

    // Independent check wrong answer ('a' = 17b -> alg1_fixed_fee_multiplied)
    const checkSaved = recordCheck(first, remSaved, null, 'badges-rule-v1', 'a', now);
    const checkView = viewCheck(first, remSaved, checkSaved);
    expect(checkView.result.outcome).toBe('incorrect');
    assertValidMisconception(checkView.result.misconception);
    expect(checkView.result.misconception.misconceptionId).toBe('alg1_fixed_fee_multiplied');

    // Next-day review wrong answer ('a' = 4 + 11k -> alg1_rate_fixed_fee_swapped)
    const nextDay = new Date('2026-12-26T15:00:00.000Z');
    const dailySaved = recordDelayedReview(first, remSaved, checkSaved, null, 'keychains-rule-review-v1', 'a', nextDay);
    const dailyView = viewDelayedReview(first, remSaved, checkSaved, dailySaved, nextDay);
    expect(dailyView.result.outcome).toBe('incorrect');
    assertValidMisconception(dailyView.result.misconception);
    expect(dailyView.result.misconception.misconceptionId).toBe('alg1_rate_fixed_fee_swapped');

    // Week-later review correct answer ('b' = 7 + 3s -> null misconception)
    const nextWeek = new Date('2027-01-01T15:00:00.000Z');
    const weeklySaved = recordWeeklyReview(first, remSaved, checkSaved, null, 'sticker-sheets-week-review-v1', 'b', nextWeek);
    const weeklyView = viewWeeklyReview(first, remSaved, checkSaved, weeklySaved, nextWeek);
    expect(weeklyView.result.outcome).toBe('correct');
    expect(weeklyView.result.misconception).toBeNull();
  });
});
