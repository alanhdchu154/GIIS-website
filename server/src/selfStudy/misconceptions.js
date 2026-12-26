'use strict';

const { attachVideoAnchor } = require('./videoAnchors');

const text = (en, zh) => ({ en, zh });

const STEP_ORDER = ['read_quantities', 'write_rule', 'compute'];

const MISCONCEPTIONS = {
  alg1_rate_as_quantity: {
    misconceptionId: 'alg1_rate_as_quantity',
    subject: 'algebra-1',
    skillId: 0,
    bilingualLabel: text('Per-unit rate confused with quantity', '把每单位单价当成了数量／时长'),
    distractorRule: 'Picks the per-unit dollar rate (m) instead of the counted quantity or duration (x).',
    pinpointExplanation: text(
      'This number is the dollar rate per unit, not the duration or quantity being counted.',
      '这个数字是每单位的价格费率，而不是题目问的时长或数量。'
    ),
    stepBroken: 'read_quantities',
    stepsIntact: [],
    microCheck: {
      prompt: text(
        'In “$5 per hour for 3 hours,” which number is the duration?',
        '在“每小时 5 美元，共 3 小时”中，哪个数字表示时长？'
      ),
      expected: text('3 hours ($5/hour is the rate).', '3 小时（5 美元/小时是费率）。'),
    },
  },
  alg1_fixed_fee_as_quantity: {
    misconceptionId: 'alg1_fixed_fee_as_quantity',
    subject: 'algebra-1',
    skillId: 0,
    bilingualLabel: text('One-time fee confused with quantity', '把一次性固定费当成了数量／时长'),
    distractorRule: 'Picks the one-time flat dollar fee (b) instead of the duration or quantity (x).',
    pinpointExplanation: text(
      'This number is the one-time entry or order fee in dollars, not the duration or quantity.',
      '这个数字是一次性固定费用（美元），而不是时长或数量。'
    ),
    stepBroken: 'read_quantities',
    stepsIntact: [],
    microCheck: {
      prompt: text(
        'In “$10 to enter and 4 hours of skating,” which number has the unit “hours”?',
        '在“入场费 10 美元、滑了 4 小时”中，哪个数字的单位是“小时”？'
      ),
      expected: text('4 hours ($10 is dollars).', '4 小时（10 是美元）。'),
    },
  },
  alg1_total_cost_as_quantity: {
    misconceptionId: 'alg1_total_cost_as_quantity',
    subject: 'algebra-1',
    skillId: 0,
    bilingualLabel: text('Computed total confused with input quantity', '把算出的总价当成了原始数量／时长'),
    distractorRule: 'Multiplies m × x and attaches the quantity unit instead of reading x.',
    pinpointExplanation: text(
      'Multiplying the rate by the duration gives a dollar cost, not the original duration or weight.',
      '用单价乘以数量算出的是总费用（美元），而不是原来的时长或重量。'
    ),
    stepBroken: 'read_quantities',
    stepsIntact: [],
    microCheck: {
      prompt: text(
        'In “$6 per hour for 5 hours,” does 6 × 5 = 30 measure hours or dollars?',
        '在“每小时 6 美元、共 5 小时”中，6 × 5 = 30 的单位是小时还是美元？'
      ),
      expected: text('Dollars ($30 cost). The duration is 5 hours.', '美元（总费用 30 美元）。时长是 5 小时。'),
    },
  },
  alg1_fixed_fee_multiplied: {
    misconceptionId: 'alg1_fixed_fee_multiplied',
    subject: 'algebra-1',
    skillId: 1,
    bilingualLabel: text('One-time fee multiplied by quantity', '把一次性固定费也乘上了数量'),
    distractorRule: 'Reads b and m accurately, then writes (b + m)x, charging the flat fee on every unit.',
    pinpointExplanation: text(
      'This combines the one-time fee with the per-unit rate and charges the flat fee on every single unit.',
      '这会把一次性固定费和单价合在一起乘以数量，等于每增加一个单位就多收一次固定费。'
    ),
    stepBroken: 'write_rule',
    stepsIntact: ['read_quantities'],
    microCheck: {
      prompt: text(
        'With a $9 order fee plus $2 per poster, how many times do you pay $9 when ordering 4 posters?',
        '每单收 9 美元固定费、每张海报 2 美元，买 4 张海报时 9 美元要付几次？'
      ),
      expected: text('Once ($9 + $2 × 4 = $17).', '只付 1 次（9 + 2 × 4 = 17 美元）。'),
    },
  },
  alg1_rate_fixed_fee_swapped: {
    misconceptionId: 'alg1_rate_fixed_fee_swapped',
    subject: 'algebra-1',
    skillId: 1,
    bilingualLabel: text('One-time fee and per-unit rate swapped', '把固定费和每单位单价写反了'),
    distractorRule: 'Reads b and m accurately, then writes m + b × x instead of b + m × x.',
    pinpointExplanation: text(
      'This swaps the one-time fee and the repeating per-unit rate, multiplying the flat fee by the variable instead.',
      '这里把一次性固定费和按单位重复收取的单价对调了，错把固定费乘上了变量。'
    ),
    stepBroken: 'write_rule',
    stepsIntact: ['read_quantities'],
    microCheck: {
      prompt: text(
        'In “$8 to enter plus $3 per hour,” which number multiplies h?',
        '在“入场费 8 美元，另加每小时 3 美元”中，哪个数字应该乘以 h？'
      ),
      expected: text('3 multiplies h (8 + 3h), because $3 repeats each hour.', '3 乘以 h（8 + 3h），因为每小时重复收 3 美元。'),
    },
  },
  alg1_fixed_fee_dropped: {
    misconceptionId: 'alg1_fixed_fee_dropped',
    subject: 'algebra-1',
    skillId: 1,
    bilingualLabel: text('One-time starting fee dropped at zero units', '数量为 0 时漏掉了固定起始费用'),
    distractorRule: 'Drops the fixed fee b when x = 0, treating the total as $0 instead of b.',
    pinpointExplanation: text(
      'When the quantity is 0, the per-unit part is $0, but the one-time starting fee still applies.',
      '数量为 0 时，按件计费的部分是 0 美元，但一次性起始费用仍然存在。'
    ),
    stepBroken: 'write_rule',
    stepsIntact: ['read_quantities'],
    microCheck: {
      prompt: text(
        'If an order has a $9 starting fee + $2 per poster, what is 9 + 2 × 0?',
        '如果每单起始费 9 美元 + 每张 2 美元，9 + 2 × 0 等于多少？'
      ),
      expected: text('$9 (the $9 starting fee remains).', '9 美元（9 美元起始费仍在）。'),
    },
  },
  alg1_order_of_operations_left_to_right: {
    misconceptionId: 'alg1_order_of_operations_left_to_right',
    subject: 'algebra-1',
    skillId: 2,
    bilingualLabel: text('Added before multiplying (left-to-right)', '从左到右先加后乘（运算顺序错误）'),
    distractorRule: 'Evaluates b + m × x as (b + m) × x from left to right instead of multiplying m × x first.',
    pinpointExplanation: text(
      'This adds the first two numbers before multiplying; multiply the rate by the quantity before adding the fixed fee.',
      '这是从左到右先做了加法再乘；应先算乘法，最后再加固定数。'
    ),
    stepBroken: 'compute',
    stepsIntact: ['read_quantities', 'write_rule'],
    microCheck: {
      prompt: text(
        'Compute 4 + 2 × 5 by multiplying first.',
        '先算乘法，再计算 4 + 2 × 5。'
      ),
      expected: text('2 × 5 = 10, then 4 + 10 = 14.', '先算 2 × 5 = 10，再算 4 + 10 = 14。'),
    },
  },
  alg1_wrong_term_multiplied: {
    misconceptionId: 'alg1_wrong_term_multiplied',
    subject: 'algebra-1',
    skillId: 2,
    bilingualLabel: text('Multiplied the fixed number instead of the rate', '把固定数乘上了倍数，而不是把单价乘上倍数'),
    distractorRule: 'Evaluates b + m × x as b × x + m, pairing the multiplier with the standalone addend.',
    pinpointExplanation: text(
      'This multiplies the standalone number instead of the number attached to the × sign.',
      '这里错把前面单独加的数拿去相乘了，应把紧邻乘号的两个数先相乘。'
    ),
    stepBroken: 'compute',
    stepsIntact: ['read_quantities', 'write_rule'],
    microCheck: {
      prompt: text(
        'In 6 + 4 × 3, which two numbers multiply together first?',
        '在 6 + 4 × 3 中，哪两个数应该先相乘？'
      ),
      expected: text('4 × 3 = 12, then 6 + 12 = 18.', '先算 4 × 3 = 12，再算 6 + 12 = 18。'),
    },
  },
};

function resolveMisconception(misconceptionId, itemPinpoint) {
  const entry = MISCONCEPTIONS[misconceptionId];
  if (!entry) throw new Error(`Unknown misconceptionId: ${misconceptionId}`);
  return attachVideoAnchor({
    misconceptionId: entry.misconceptionId,
    subject: entry.subject,
    skillId: entry.skillId,
    bilingualLabel: entry.bilingualLabel,
    distractorRule: entry.distractorRule,
    pinpointExplanation: itemPinpoint || entry.pinpointExplanation,
    stepBroken: entry.stepBroken,
    stepsIntact: [...entry.stepsIntact],
    microCheck: entry.microCheck,
  }, entry.misconceptionId);
}

function buildMisconceptionSummary(items) {
  const list = Array.isArray(items) ? items : [];
  const strengths = [];
  const brokenSteps = new Set();
  const intactSet = new Set();
  const grouped = new Map();

  for (const item of list) {
    if (item.correct) {
      strengths.push({
        questionId: item.questionId,
        prompt: item.prompt,
        step: item.step,
      });
      if (item.step) intactSet.add(item.step);
    } else if (item.misconception) {
      const m = item.misconception;
      brokenSteps.add(m.stepBroken);
      for (const s of m.stepsIntact) intactSet.add(s);
      if (!grouped.has(m.misconceptionId)) {
        grouped.set(m.misconceptionId, {
          misconceptionId: m.misconceptionId,
          bilingualLabel: m.bilingualLabel,
          stepBroken: m.stepBroken,
          stepsIntact: [...m.stepsIntact],
          microCheck: m.microCheck,
          items: [],
        });
      }
      grouped.get(m.misconceptionId).items.push({
        questionId: item.questionId,
        prompt: item.prompt,
        selectedOptionId: item.selectedOptionId,
        selectedLabel: item.selectedLabel,
        correctLabel: item.correctLabel,
        pinpointExplanation: m.pinpointExplanation,
      });
    }
  }

  const intactSteps = STEP_ORDER.filter(step => intactSet.has(step) && !brokenSteps.has(step));
  const brokenStepList = STEP_ORDER.filter(step => brokenSteps.has(step));

  return {
    totalItems: list.length,
    correctCount: strengths.length,
    missedCount: list.length - strengths.length,
    intactSteps,
    brokenSteps: brokenStepList,
    strengths,
    groupedMisconceptions: Array.from(grouped.values()),
  };
}

module.exports = {
  STEP_ORDER,
  MISCONCEPTIONS,
  resolveMisconception,
  buildMisconceptionSummary,
};
