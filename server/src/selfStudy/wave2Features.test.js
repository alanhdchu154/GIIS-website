'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const http = require('http');

const algebraICourse = require('../../prisma/courses/math/algebra-i.json');
const {
  UNIT_CATALOG,
  listUnits,
  getUnit,
  buildUnitsCatalogResponse,
  generateUnitPracticeItem,
} = require('./unitCatalog');
const {
  CONCEPT_NODES,
  MISCONCEPTION_RULES,
  ITEM_TEMPLATES,
  generateItem,
  generateItemForMisconception,
} = require('./itemBank');
const { VIDEO_ANCHORS, getVideoAnchor } = require('./videoAnchors');
const {
  OFFER_CATALOG,
  getOfferCatalog,
  getOfferBySku,
  getOffer,
} = require('./offer');
const {
  parseExpression,
  gradeAlgebraicExpression,
} = require('./algebraGrader');
const {
  buildUnifiedMisconceptionSummary,
  diagnoseModuleQuizAttempt,
} = require('../lib/misconceptionService');
const { createSelfStudyRouter } = require('../routes/self-study');
const { createPublicTuitionCreditRouter } = require('../routes/public-tuition-credit');
const telemetryRouter = require('../routes/public-misconception-telemetry');

describe('Wave 2 — Gap 3: 5-Unit Algebra I Catalog, Real Video Bridge & Shared Misconception Service', () => {
  test('exposes all 5 core Algebra I units with real URLs from algebra-i.json or verified videoAnchors', () => {
    const units = listUnits();
    expect(units).toHaveLength(5);
    expect(units.map((u) => u.unitSlug)).toEqual([
      'linear-word-problems',
      'solving-linear-equations',
      'slope-and-intercepts',
      'systems-of-equations',
      'linear-inequalities',
    ]);

    const realModuleUrls = new Set(
      (algebraICourse.modules || [])
        .flatMap((m) => [m.videoUrl, m.video2Url])
        .filter(Boolean)
    );
    const realAnchorUrls = new Set(
      Object.values(VIDEO_ANCHORS).map((a) => a.url)
    );

    for (const unit of units) {
      expect(unit.title.en).toBeTruthy();
      expect(unit.title.zh).toBeTruthy();
      expect(unit.lessons.length).toBeGreaterThanOrEqual(3);
      expect(unit.misconceptionIds.length).toBeGreaterThanOrEqual(3);
      expect(realModuleUrls.has(unit.videoUrl) || realAnchorUrls.has(unit.videoUrl)).toBe(true);
      expect(unit.schoolModules.length).toBeGreaterThanOrEqual(1);
    }
  });

  test('all 12 new unit misconceptions have rules, video anchors, and deterministic parameterized generation', () => {
    const newMisconceptions = [
      'alg1_sign_not_flipped_across_equals',
      'alg1_distribution_second_term_missed',
      'alg1_divided_only_one_term',
      'alg1_slope_run_over_rise',
      'alg1_slope_sign_order_swapped',
      'alg1_slope_intercept_swapped',
      'alg1_system_solved_only_one_var',
      'alg1_elimination_sign_error',
      'alg1_substitution_into_same_eq',
      'alg1_inequality_forgot_negative_flip',
      'alg1_inequality_strict_vs_inclusive',
      'alg1_inequality_boundary_wrong_side',
    ];

    expect(Object.keys(CONCEPT_NODES).length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(MISCONCEPTION_RULES).length).toBeGreaterThanOrEqual(25);
    expect(Object.keys(ITEM_TEMPLATES).length).toBeGreaterThanOrEqual(11);

    for (const id of newMisconceptions) {
      expect(MISCONCEPTION_RULES[id]).toBeTruthy();
      expect(getVideoAnchor(id)).toBeTruthy();
      const itemA = generateItemForMisconception(id, 'wave2-seed-42');
      const itemB = generateItemForMisconception(id, 'wave2-seed-42');
      expect(itemA.prompt.en).toBe(itemB.prompt.en);
      expect(itemA.choices.length).toBeGreaterThanOrEqual(3);
      expect(itemA.videoAnchor?.url).toContain('https://www.youtube.com/watch?v=');
    }
  });

  test('generateUnitPracticeItem works for every unit and rejects unknown unit slugs', () => {
    for (const unit of UNIT_CATALOG) {
      const practice = generateUnitPracticeItem(unit.unitSlug, { seed: 'practice-seed-1' });
      expect(practice).toBeTruthy();
      expect(practice.unitSlug).toBe(unit.unitSlug);
      expect(practice.item.prompt.en).toBeTruthy();
      expect(practice.item.choices.length).toBeGreaterThanOrEqual(3);
    }
    expect(generateUnitPracticeItem('non-existent-unit')).toBeNull();
    expect(getUnit('non-existent-unit')).toBeNull();
  });

  test('shared misconceptionService handles main-school ModuleQuizAttempt-shaped inputs without Prisma coupling', () => {
    const summary = diagnoseModuleQuizAttempt({
      courseSlug: 'algebra-i',
      moduleId: 9,
      score: 2,
      total: 4,
      answers: [
        { questionId: 'm9-q1', isCorrect: true },
        { questionId: 'm9-q2', isCorrect: true },
        {
          questionId: 'm9-q3',
          isCorrect: false,
          selectedChoice: '1/3',
          correctChoice: '3',
          misconceptionId: 'alg1_slope_run_over_rise',
        },
        {
          questionId: 'm9-q4',
          isCorrect: false,
          selectedChoice: 'x > -3',
          correctChoice: 'x < -3',
          misconceptionId: 'alg1_inequality_forgot_negative_flip',
        },
      ],
    });

    expect(summary.source).toBe('main_school');
    expect(summary.accuracyPct).toBe(50);
    expect(summary.diagnosedCount).toBe(2);
    expect(summary.uniqueMisconceptions).toBe(2);
    expect(summary.affectedConcepts.length).toBe(2);
    expect(summary.items[0].videoAnchor?.url).toContain('R948Tsyq4vA');
    expect(summary.items[1].bilingualLabel.zh).toContain('翻转不等号');

    const clean = buildUnifiedMisconceptionSummary({ score: 3, total: 3, answers: [] });
    expect(clean.diagnosedCount).toBe(0);
    expect(clean.summaryText.en).toContain('No active misconceptions');
  });
});

describe('Wave 2 — Gap 5: Multi-SKU Offers, Tuition Credit, Pure-JS Algebra Grader & Layer-4 Lift', () => {
  test('OFFER_CATALOG exposes 3 SKUs while keeping default getOffer() backwards-compatible', () => {
    expect(OFFER_CATALOG).toHaveLength(3);
    const catalog = getOfferCatalog({ SELF_STUDY_SALES_ENABLED: '0' });
    expect(catalog.map((o) => o.sku)).toEqual([
      'practice-algebra-i-noncredit',
      'practice-algebra-i-full',
      'practice-math-monthly',
    ]);
    expect(catalog[0]).toMatchObject({ amountCents: 2900, billingMode: 'payment', accessDays: 14, seats: 1, tuitionCreditCents: 2900, salesEnabled: false });
    expect(catalog[1]).toMatchObject({ amountCents: 5900, billingMode: 'payment', accessDays: 90, seats: 1, tuitionCreditCents: 5900 });
    expect(catalog[2]).toMatchObject({ amountCents: 2400, billingMode: 'subscription', accessDays: 30, seats: 2, tuitionCreditCents: 2400 });

    const def = getOffer({});
    expect(def.sku).toBe('practice-algebra-i-noncredit');
    expect(def.amountCents).toBe(2900);
    expect(getOfferBySku('practice-algebra-i-full', {}).amountCents).toBe(5900);
    expect(getOfferBySku('does-not-exist', {})).toBeNull();
  });

  test('pure-JS recursive-descent algebraGrader uses ZERO eval/Function and handles equivalence + misconceptions', () => {
    const source = fs.readFileSync(path.join(__dirname, 'algebraGrader.js'), 'utf8');
    expect(source).not.toMatch(/\beval\s*\(/);
    expect(source).not.toMatch(/new\s+Function\s*\(/);

    // Commutativity & implicit multiplication
    expect(gradeAlgebraicExpression('3h + 8', '8 + 3h').isCorrect).toBe(true);
    expect(gradeAlgebraicExpression('8 + 3 * h', '8 + 3h').isCorrect).toBe(true);
    expect(gradeAlgebraicExpression('C = 3h + 8', '8 + 3h').isCorrect).toBe(true);

    // Distribution & unicode operators
    expect(gradeAlgebraicExpression('2(x+3)', '2x + 6').isCorrect).toBe(true);
    expect(gradeAlgebraicExpression('2·x + 6', '2(x+3)').isCorrect).toBe(true);
    expect(gradeAlgebraicExpression('10 − 2x', '-2x + 10').isCorrect).toBe(true);

    // Fractions / decimals
    expect(gradeAlgebraicExpression('x/2 + 1.5', '0.5x + 3/2').isCorrect).toBe(true);

    // Misconception detection from open-ended input
    const swapped = gradeAlgebraicExpression('3 + 5h', '5 + 3h');
    expect(swapped.isCorrect).toBe(false);
    expect(swapped.detectedMisconceptionId).toBe('alg1_rate_fixed_fee_swapped');

    const multiplied = gradeAlgebraicExpression('(5 + 3)h', '5 + 3h');
    expect(multiplied.isCorrect).toBe(false);
    expect(multiplied.detectedMisconceptionId).toBe('alg1_fixed_fee_multiplied');

    const multipliedSimplified = gradeAlgebraicExpression('8h', '5 + 3h');
    expect(multipliedSimplified.isCorrect).toBe(false);
    expect(multipliedSimplified.detectedMisconceptionId).toBe('alg1_fixed_fee_multiplied');

    const explicitDistractor = gradeAlgebraicExpression('2x + 3', '2x + 6', {
      variables: ['x'],
      knownDistractors: [{ expression: '2x + 3', misconceptionId: 'alg1_distribution_second_term_missed' }],
    });
    expect(explicitDistractor.isCorrect).toBe(false);
    expect(explicitDistractor.detectedMisconceptionId).toBe('alg1_distribution_second_term_missed');

    // Malformed / unsafe input rejected cleanly without throwing
    expect(parseExpression('process.exit(1)').ok).toBe(false);
    const bad = gradeAlgebraicExpression('2 + * 3x', '2x + 3');
    expect(bad.ok).toBe(true);
    expect(bad.isCorrect).toBe(false);
    expect(bad.parseError).toBeTruthy();
  });

  test('telemetry computeMisconceptionStats includes explain_layer4_shown, explain_layer4_passed, and layer4Lift', () => {
    expect(telemetryRouter.ALLOWED_EVENTS).toContain('explain_layer4_shown');
    expect(telemetryRouter.ALLOWED_EVENTS).toContain('explain_layer4_passed');

    const { items } = telemetryRouter.computeMisconceptionStats([
      {
        subject: 'algebra-1',
        itemId: 'd2',
        misconceptionId: 'alg1_rate_fixed_fee_swapped',
        triggerCount: 10,
        slipCount: 2,
        conceptCount: 8,
        microCheckShown: 10,
        microCheckPassed: 8,
        explainAnotherWayCount: 4,
        explainLayer4Shown: 4,
        explainLayer4Passed: 3,
      },
    ]);

    expect(items).toHaveLength(1);
    expect(items[0].explainLayer4Shown).toBe(4);
    expect(items[0].explainLayer4Passed).toBe(3);
    expect(items[0].layer4Lift).toBe(0.75);
    expect(items[0].explanationLift).toBe(0.8);
  });

  test('SelfStudyTuitionCredit Prisma model has ZERO coupling to academic/tuition tables', () => {
    const schema = fs.readFileSync(path.join(__dirname, '../../prisma/schema.prisma'), 'utf8');
    const forbidden = ['Student', 'StudentAccount', 'Enrollment', 'ParentAccount', 'Subscription', 'Application', 'ApplicationEvent'];
    const match = schema.match(/model SelfStudyTuitionCredit \{[\s\S]*?\n\}/);
    expect(match).toBeTruthy();
    const body = match[0];
    expect(body).not.toContain('@relation');
    for (const table of forbidden) {
      expect(body).not.toMatch(new RegExp(`\\b${table}\\b`));
    }
    expect(schema).toContain('explainLayer4Shown');
    expect(schema).toContain('explainLayer4Passed');
  });

  test('HTTP routes: /units, /units/:slug/practice, /offers, /tuition-credit, /grade-expression & public verify', async () => {
    const mockStore = {
      getUnitsCatalog: jest.fn(async () => buildUnitsCatalogResponse(null)),
      getOrIssueTuitionCredit: jest.fn(async () => ({
        code: 'GIIS-CREDIT-AB12CD',
        amountCents: 2900,
        status: 'active',
        valid: true,
        expiresAt: new Date('2027-12-26T00:00:00.000Z').toISOString(),
        redeemedAt: null,
      })),
      verifyTuitionCredit: jest.fn(async (code) => {
        if (String(code).toUpperCase() === 'GIIS-CREDIT-AB12CD') {
          return {
            valid: true,
            code: 'GIIS-CREDIT-AB12CD',
            amountCents: 2900,
            status: 'active',
            expiresAt: new Date('2027-12-26T00:00:00.000Z').toISOString(),
            redeemedAt: null,
          };
        }
        return null;
      }),
    };

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/api/self-study', createSelfStudyRouter({ store: mockStore, env: { SELF_STUDY_SALES_ENABLED: '0' } }));
    app.use('/api/public', createPublicTuitionCreditRouter({ store: mockStore }));

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;

    try {
      const unitsRes = await fetch(base + '/api/self-study/units');
      expect(unitsRes.status).toBe(200);
      expect((await unitsRes.json()).totalUnits).toBe(5);

      const practiceRes = await fetch(base + '/api/self-study/units/slope-and-intercepts/practice?seed=test-99');
      expect(practiceRes.status).toBe(200);
      const practiceBody = await practiceRes.json();
      expect(practiceBody.unitSlug).toBe('slope-and-intercepts');
      expect(practiceBody.item.choices.length).toBeGreaterThanOrEqual(3);

      const badUnitRes = await fetch(base + '/api/self-study/units/unknown-unit/practice');
      expect(badUnitRes.status).toBe(404);

      const offersRes = await fetch(base + '/api/self-study/offers');
      expect(offersRes.status).toBe(200);
      const offersBody = await offersRes.json();
      expect(offersBody.salesEnabled).toBe(false);
      expect(offersBody.offers).toHaveLength(3);

      const creditRes = await fetch(base + '/api/self-study/tuition-credit');
      expect(creditRes.status).toBe(200);
      const creditBody = await creditRes.json();
      expect(creditBody.code).toBe('GIIS-CREDIT-AB12CD');
      expect(creditBody.amountCents).toBe(2900);

      const verifyOk = await fetch(base + '/api/public/tuition-credit/verify/giis-credit-ab12cd');
      expect(verifyOk.status).toBe(200);
      const verifyBody = await verifyOk.json();
      expect(verifyBody.valid).toBe(true);
      expect(verifyBody.amountCents).toBe(2900);

      const verify404 = await fetch(base + '/api/public/tuition-credit/verify/GIIS-CREDIT-NOPE');
      expect(verify404.status).toBe(404);

      const gradeOk = await fetch(base + '/api/self-study/grade-expression', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentInput: '3h + 5', expectedExpression: '5 + 3h' }),
      });
      expect(gradeOk.status).toBe(200);
      expect((await gradeOk.json()).isCorrect).toBe(true);

      const gradeWrong = await fetch(base + '/api/self-study/grade-expression', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentInput: '3 + 5h', expectedExpression: '5 + 3h' }),
      });
      expect(gradeWrong.status).toBe(200);
      const gradeWrongBody = await gradeWrong.json();
      expect(gradeWrongBody.isCorrect).toBe(false);
      expect(gradeWrongBody.detectedMisconceptionId).toBe('alg1_rate_fixed_fee_swapped');
      expect(gradeWrongBody.videoAnchor?.url).toContain('youtube.com');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
