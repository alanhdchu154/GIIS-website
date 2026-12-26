'use strict';

// Multi-Unit Algebra I Catalog (5 Core Units) bridged to real GIIS main-school
// course metadata in server/prisma/courses/math/algebra-i.json (zero fabricated URLs).
const path = require('path');
const algebraICourse = require(path.join(__dirname, '../../prisma/courses/math/algebra-i.json'));
const {
  ITEM_TEMPLATES,
  MISCONCEPTION_RULES,
  generateItem,
  generateItemForMisconception,
} = require('./itemBank');
const { getVideoAnchor } = require('./videoAnchors');

const MODULE_BY_ORDER = new Map(
  (algebraICourse.modules || []).map((m) => [Number(m.order), m])
);

function mapSchoolModules(orders) {
  return orders
    .map((order) => MODULE_BY_ORDER.get(order))
    .filter(Boolean)
    .map((m) => ({
      order: m.order,
      code: 'alg1-m' + String(m.order).padStart(2, '0'),
      title: m.title,
      titleZh: m.titleZh || m.title,
      videoUrl: m.video2Url || m.videoUrl,
      portalUrl: m.videoUrl,
      videoNote: m.video2Note || m.videoNote || '',
      readingUrl: m.readingUrl || null,
    }));
}

function primaryVideoFor(orders, fallbackAnchorId) {
  const mods = mapSchoolModules(orders);
  const ytMod = mods.find((m) => typeof m.videoUrl === 'string' && m.videoUrl.includes('youtube.com'));
  if (ytMod) {
    return {
      url: ytMod.videoUrl,
      portalUrl: ytMod.portalUrl,
      title: ytMod.title,
      titleZh: ytMod.titleZh,
      note: ytMod.videoNote,
      moduleCode: ytMod.code,
    };
  }
  const anchor = fallbackAnchorId ? getVideoAnchor(fallbackAnchorId) : null;
  if (anchor) {
    return {
      url: anchor.url,
      portalUrl: mods[0]?.portalUrl || 'https://genesisideas.school/learn',
      title: anchor.title,
      titleZh: mods[0]?.titleZh || anchor.title,
      note: anchor.label?.en || '',
      moduleCode: anchor.lessonCode,
    };
  }
  return {
    url: mods[0]?.portalUrl || 'https://genesisideas.school/learn',
    portalUrl: mods[0]?.portalUrl || 'https://genesisideas.school/learn',
    title: mods[0]?.title || 'Algebra I',
    titleZh: mods[0]?.titleZh || '代数 I',
    note: mods[0]?.videoNote || '',
    moduleCode: mods[0]?.code || 'alg1-m01',
  };
}

const RAW_UNITS = [
  {
    unitSlug: 'linear-word-problems',
    order: 1,
    title: {
      en: 'Unit 1 · Linear Cost Rules, Budgets & Break-Even',
      zh: '第 1 单元 · 线性费用规则、预算上限与同价点',
    },
    summary: {
      en: 'Turn word problems into b + m×x rules, check whole-unit budgets, and find break-even quantities.',
      zh: '把应用题写成 b + m×x 规则，求预算内的最大整数数量，并比较两个方案的同价点。',
    },
    schoolModuleOrders: [1, 2, 10],
    fallbackAnchorId: 'alg1_rate_as_quantity',
    templateIds: ['read_quantities', 'write_rule', 'check_budget', 'compare_plans', 'order_of_operations', 'rate_concept'],
    misconceptionIds: [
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
    ],
    lessons: [
      { id: 'linear-rule', title: { en: 'Fixed Fee + Rate × Quantity', zh: '固定费 + 单价 × 数量' }, minutes: 8 },
      { id: 'constraints', title: { en: 'Whole-Unit Budget Constraints', zh: '整数预算上限检验' }, minutes: 8 },
      { id: 'compare-plans', title: { en: 'Comparing Plans & Break-Even', zh: '方案比较与同价点' }, minutes: 10 },
    ],
    openExpressionPrompt: {
      prompt: {
        en: 'A bike shop charges a $5 helmet fee plus $3 per hour (h). Write an expression for the total cost.',
        zh: '单车店收 5 美元一次性头盔费，外加每小时（h）3 美元。请写出总费用的代数式。',
      },
      expectedExpression: '5 + 3h',
      variables: ['h'],
    },
  },
  {
    unitSlug: 'solving-linear-equations',
    order: 2,
    title: {
      en: 'Unit 2 · Solving Linear Equations & Distribution',
      zh: '第 2 单元 · 一元一次方程、移项与分配律',
    },
    summary: {
      en: 'Master one-step, two-step, and multi-step equations without sign-flip, distribution, or partial-division errors.',
      zh: '掌握一步、两步与含括号多步方程，彻底避开移项忘变号、分配律漏乘与漏除常数项。',
    },
    schoolModuleOrders: [4, 5],
    fallbackAnchorId: 'alg1_sign_not_flipped_across_equals',
    templateIds: ['solving_linear_equations'],
    misconceptionIds: [
      'alg1_sign_not_flipped_across_equals',
      'alg1_distribution_second_term_missed',
      'alg1_divided_only_one_term',
    ],
    lessons: [
      {
        id: 'eq-balance-inverse',
        title: { en: 'Balance Scale & Inverse Operations', zh: '等式天平与两边逆运算' },
        minutes: 8,
        summary: {
          en: 'Undo addition/subtraction first, then multiplication/division, applying every operation to both full sides.',
          zh: '先消加减常数、再除系数，每一步都必须作用在等号左右两边整体上。',
        },
      },
      {
        id: 'eq-distribution',
        title: { en: 'Distributing Across Parentheses', zh: '括号分配律：每一项都要乘到' },
        minutes: 9,
        summary: {
          en: 'Expand a(x + c) = ax + ac before combining like terms — never leave the second term unmultiplied.',
          zh: '展开 a(x + c) = ax + ac 再合并同类项，绝不漏乘括号里的第二项。',
        },
      },
      {
        id: 'eq-check-substitution',
        title: { en: '5-Second Back-Substitution Check', zh: '5 秒代回原方程验算' },
        minutes: 6,
        summary: {
          en: 'Plug your solved x back into the original equation to catch sign errors instantly.',
          zh: '把解出的 x 代回原方程左右两边，一秒抓出移项符号错误。',
        },
      },
    ],
    openExpressionPrompt: {
      prompt: {
        en: 'Expand 2(x + 3) into an equivalent expression without parentheses.',
        zh: '把 2(x + 3) 展开成不含括号的等价代数式。',
      },
      expectedExpression: '2x + 6',
      variables: ['x'],
      knownDistractors: [
        { expression: '2x + 3', misconceptionId: 'alg1_distribution_second_term_missed' },
      ],
    },
  },
  {
    unitSlug: 'slope-and-intercepts',
    order: 3,
    title: {
      en: 'Unit 3 · Slope, Rate of Change & y-Intercept',
      zh: '第 3 单元 · 斜率、变化率与 y 截距',
    },
    summary: {
      en: 'Compute slope accurately as rise/run (Δy/Δx), keep point subtraction order consistent, and read y = mx + b.',
      zh: '准确计算斜率 Δy/Δx、保持分子分母相减顺序一致，并区分 y = mx + b 中的斜率与截距。',
    },
    schoolModuleOrders: [9, 8, 10],
    fallbackAnchorId: 'alg1_slope_run_over_rise',
    templateIds: ['slope_and_intercepts'],
    misconceptionIds: [
      'alg1_slope_run_over_rise',
      'alg1_slope_sign_order_swapped',
      'alg1_slope_intercept_swapped',
    ],
    lessons: [
      {
        id: 'slope-rise-run',
        title: { en: 'Rise Over Run (Δy / Δx)', zh: '纵变比横变（Δy / Δx）' },
        minutes: 8,
        summary: {
          en: 'Vertical change always goes in the numerator and horizontal change in the denominator.',
          zh: 'y 的变化量永远放分子，x 的变化量永远放分母。',
        },
      },
      {
        id: 'slope-two-points',
        title: { en: 'Keeping Point Order Consistent', zh: '两点公式的减法顺序一致性' },
        minutes: 8,
        summary: {
          en: 'Pick Point 2 minus Point 1 in BOTH top and bottom so positive/negative signs never flip.',
          zh: '分子分母都用点 2 减点 1（或都用点 1 减点 2），斜率符号才不会出错。',
        },
      },
      {
        id: 'slope-intercept-form',
        title: { en: 'Reading y = mx + b on Graphs', zh: '在图像上读懂 y = mx + b' },
        minutes: 8,
        summary: {
          en: 'm is the per-unit step (slope) and b is where the line crosses the y-axis (x = 0).',
          zh: 'm 是每增加 1 单位 x 带来的变化量，b 是直线与 y 轴的交点（x = 0）。',
        },
      },
    ],
    openExpressionPrompt: {
      prompt: {
        en: 'Write the linear expression in x for a line with slope 4 and y-intercept 7.',
        zh: '一条直线斜率为 4、y 截距为 7，请写出关于 x 的线性表达式。',
      },
      expectedExpression: '4x + 7',
      variables: ['x'],
      knownDistractors: [
        { expression: '7x + 4', misconceptionId: 'alg1_slope_intercept_swapped' },
      ],
    },
  },
  {
    unitSlug: 'systems-of-equations',
    order: 4,
    title: {
      en: 'Unit 4 · Systems of Linear Equations',
      zh: '第 4 单元 · 二元一次方程组（代入与消元）',
    },
    summary: {
      en: 'Solve two linear equations simultaneously by substitution or elimination and verify the full ordered pair (x, y).',
      zh: '用代入法与加减消元法求解二元一次方程组，并养成代回求完整解 (x, y) 的习惯。',
    },
    schoolModuleOrders: [11],
    fallbackAnchorId: 'alg1_elimination_sign_error',
    templateIds: ['systems_of_equations'],
    misconceptionIds: [
      'alg1_system_solved_only_one_var',
      'alg1_elimination_sign_error',
      'alg1_substitution_into_same_eq',
    ],
    lessons: [
      {
        id: 'sys-intersection',
        title: { en: 'What (x, y) Means Visually', zh: '方程组的解 = 两条直线的交点 (x, y)' },
        minutes: 7,
        summary: {
          en: 'A solution must satisfy BOTH equations at once — finding x alone is only halfway.',
          zh: '一组解必须同时满足两条方程，只算出 x 才完成一半。',
        },
      },
      {
        id: 'sys-substitution',
        title: { en: 'Substitution Into the OTHER Equation', zh: '代入法：代入另一条方程' },
        minutes: 9,
        summary: {
          en: 'Isolate one variable in Equation 1 and substitute into Equation 2 (never back into Equation 1).',
          zh: '从方程 1 解出一个未知数后，一定要代入方程 2，绝不代回方程 1。',
        },
      },
      {
        id: 'sys-elimination',
        title: { en: 'Elimination & Sign Discipline', zh: '加减消元与符号纪律' },
        minutes: 9,
        summary: {
          en: 'Add equations for opposite signs, subtract every term for matching signs, then back-substitute.',
          zh: '异号相加、同号相减（右边常数一起减），解出后再代回求第二个未知数。',
        },
      },
    ],
  },
  {
    unitSlug: 'linear-inequalities',
    order: 5,
    title: {
      en: 'Unit 5 · Linear Inequalities & Sign-Flip Rules',
      zh: '第 5 单元 · 一元一次不等式与负数变号',
    },
    summary: {
      en: 'Solve inequalities confidently, flip the sign when dividing by a negative, and test boundary points.',
      zh: '熟练解一元一次不等式，牢记同除负数翻号规则，并用测试点验证边界与方向。',
    },
    schoolModuleOrders: [6],
    fallbackAnchorId: 'alg1_inequality_forgot_negative_flip',
    templateIds: ['linear_inequalities'],
    misconceptionIds: [
      'alg1_inequality_forgot_negative_flip',
      'alg1_inequality_strict_vs_inclusive',
      'alg1_inequality_boundary_wrong_side',
    ],
    lessons: [
      {
        id: 'ineq-symbols',
        title: { en: 'Strict (<, >) vs. Inclusive (≤, ≥)', zh: '严格不等号与含等号边界' },
        minutes: 7,
        summary: {
          en: 'Translate "at least", "at most", "more than", and "fewer than" accurately onto the number line.',
          zh: '把“至少 / 最多 / 多于 / 少于”准确翻译成不等号与数轴空心/实心点。',
        },
      },
      {
        id: 'ineq-negative-flip',
        title: { en: 'Why Dividing by a Negative Flips the Sign', zh: '为什么同除负数必须翻转不等号' },
        minutes: 8,
        summary: {
          en: 'Since 2 < 5 flips to -2 > -5, multiplying or dividing by a negative reverses order on the number line.',
          zh: '就像 2 < 5 取相反数变成 -2 > -5，同乘或同除负数会反转数轴顺序。',
        },
      },
      {
        id: 'ineq-test-point',
        title: { en: 'Test-Point Verification (Try x = 0)', zh: '测试点验证法（代入 x = 0）' },
        minutes: 6,
        summary: {
          en: 'Plug one easy point into the original inequality to guarantee you shaded the right side.',
          zh: '挑一个简单数字代回原不等式，确保解区间方向万无一失。',
        },
      },
    ],
  },
];

const UNIT_CATALOG = Object.freeze(
  RAW_UNITS.map((u) => {
    const schoolModules = mapSchoolModules(u.schoolModuleOrders);
    const primaryVideo = primaryVideoFor(u.schoolModuleOrders, u.fallbackAnchorId);
    const videoAnchors = u.misconceptionIds
      .map((id) => getVideoAnchor(id))
      .filter(Boolean);
    return Object.freeze({
      ...u,
      schoolModules,
      primaryVideo,
      videoUrl: primaryVideo.url,
      videoAnchors,
    });
  })
);

const UNIT_BY_SLUG = Object.freeze(
  Object.fromEntries(UNIT_CATALOG.map((u) => [u.unitSlug, u]))
);

function listUnits() {
  return UNIT_CATALOG;
}

function getUnit(unitSlug) {
  return UNIT_BY_SLUG[String(unitSlug || '').trim()] || null;
}

function computeUnitMastery(unit, progress = null) {
  const completedLessons = new Set(progress?.completedLessons || []);
  const masteryMap = progress?.delayedReview?.misconceptionMastery || {};
  const totalLessons = unit.lessons.length;
  const lessonsDone = unit.lessons.filter((l) => completedLessons.has(l.id)).length;

  let tracked = 0;
  let cleared = 0;
  let active = 0;
  for (const id of unit.misconceptionIds) {
    const rec = masteryMap[id];
    if (!rec) continue;
    tracked += 1;
    if (rec.status === 'cleared') cleared += 1;
    else active += 1;
  }

  let status = 'not_started';
  if (cleared > 0 && active === 0 && (lessonsDone === totalLessons || cleared >= Math.min(2, unit.misconceptionIds.length))) {
    status = 'mastered';
  } else if (lessonsDone > 0 || tracked > 0) {
    status = 'in_progress';
  }

  return {
    lessonsDone,
    totalLessons,
    misconceptionsTotal: unit.misconceptionIds.length,
    misconceptionsTracked: tracked,
    misconceptionsCleared: cleared,
    misconceptionsActive: active,
    status,
  };
}

function buildUnitsCatalogResponse(progress = null) {
  return {
    courseSlug: algebraICourse.slug || 'algebra-i',
    courseTitle: {
      en: algebraICourse.name || 'Algebra I',
      zh: algebraICourse.nameZh || '代数 I',
    },
    totalUnits: UNIT_CATALOG.length,
    units: UNIT_CATALOG.map((u) => ({
      unitSlug: u.unitSlug,
      order: u.order,
      title: u.title,
      summary: u.summary,
      videoUrl: u.videoUrl,
      primaryVideo: u.primaryVideo,
      schoolModules: u.schoolModules,
      lessons: u.lessons,
      misconceptionIds: u.misconceptionIds,
      templateIds: u.templateIds,
      openExpressionPrompt: u.openExpressionPrompt || null,
      mastery: computeUnitMastery(u, progress),
    })),
  };
}

function generateUnitPracticeItem(unitSlug, { seed, misconceptionId } = {}) {
  const unit = getUnit(unitSlug);
  if (!unit) return null;
  const effectiveSeed = seed ? String(seed) : 'unit-' + unitSlug + '-' + Date.now();

  if (misconceptionId && unit.misconceptionIds.includes(misconceptionId) && MISCONCEPTION_RULES[misconceptionId]) {
    const item = generateItemForMisconception(misconceptionId, effectiveSeed);
    return {
      unitSlug: unit.unitSlug,
      unitTitle: unit.title,
      videoUrl: unit.videoUrl,
      item,
      openExpressionPrompt: unit.openExpressionPrompt || null,
    };
  }

  // Deterministically pick one of the unit's templates from the seed
  const templates = unit.templateIds.filter((t) => Boolean(ITEM_TEMPLATES[t]));
  let hash = 0;
  for (let i = 0; i < effectiveSeed.length; i += 1) {
    hash = ((hash * 31) + effectiveSeed.charCodeAt(i)) >>> 0;
  }
  const tplId = templates[hash % templates.length];
  const item = generateItem(tplId, effectiveSeed);
  const anchor = item.primaryMisconceptionId ? getVideoAnchor(item.primaryMisconceptionId) : null;

  return {
    unitSlug: unit.unitSlug,
    unitTitle: unit.title,
    videoUrl: unit.videoUrl,
    item: {
      ...item,
      ...(anchor ? { videoAnchor: anchor } : {}),
    },
    openExpressionPrompt: unit.openExpressionPrompt || null,
  };
}

module.exports = {
  UNIT_CATALOG,
  UNIT_BY_SLUG,
  listUnits,
  getUnit,
  computeUnitMastery,
  buildUnitsCatalogResponse,
  generateUnitPracticeItem,
};
