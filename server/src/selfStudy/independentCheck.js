'use strict';

const { StudyError } = require('./payments');
const { viewRemediation } = require('./remediation');
const { resolveMisconception } = require('./misconceptions');
const text = (en, zh) => ({ en, zh });

const question = {
  id: 'badges-rule-v1',
  prompt: text('A badge maker charges $12 once for each order, plus $5 for each badge. Which expression gives the total for b badges?',
    '定制徽章每笔订单一次收取 12 美元，另按每枚徽章收取 5 美元。哪个式子表示 b 枚徽章的总费用？'),
  options: [{ id: 'a', label: '17b' }, { id: 'b', label: '12 + 5b' }, { id: 'c', label: '5 + 12b' }],
};
const explanations = {
  a: text('17b charges the $12 fee for every badge. Pay $12 once, then $5 for each badge: 12 + 5b.',
    '17b 把 12 美元的费用按每枚重复计入了。只付一次 12 美元，再按每枚 5 美元计算：12 + 5b。'),
  b: text('12 + 5b keeps the $12 fee fixed and multiplies $5 by the number of badges.',
    '12 + 5b 保留固定的 12 美元费用，再用 5 美元乘以徽章数量。'),
  c: text('5 + 12b swaps the one-time fee and the unit price. Pay $12 once, then $5 for each badge: 12 + 5b.',
    '5 + 12b 把一次性费用与单价对调了。只付一次 12 美元，再按每枚 5 美元计算：12 + 5b。'),
};

const feeCheck = {
  question,
  explanations,
  correct: 'b',
  distractors: {
    a: { misconceptionId: 'alg1_fixed_fee_multiplied', pinpoint: explanations.a },
    c: { misconceptionId: 'alg1_rate_fixed_fee_swapped', pinpoint: explanations.c },
  },
};

const unitsExplanations = {
  a: text('18 is the rate in dollars per hour. “lasts 6 hours” gives the duration of 6 h.',
    '18 是以美元/小时计的费率。“lasts 6 hours” 表示时长 6 小时。'),
  b: text('Correct: “lasts 6 hours” describes the duration. $18 per hour is the rate.',
    '答对了：“lasts 6 hours” 描述时长。每小时 18 美元是费率。'),
  c: text('18 × 6 gives a cost of $108. “lasts 6 hours” tells you the duration of 6 h.',
    '18 × 6 算出 108 美元的费用。“lasts 6 hours” 表示时长 6 小时。'),
};

const unitsCheck = {
  question: {
    id: 'read-units-check-v1',
    prompt: text('“A study room costs $18 per hour. The booking lasts 6 hours.” Which quantity tells you the length of the booking?',
      '读英文：“A study room costs $18 per hour. The booking lasts 6 hours.” 哪个量表示预订的时长？'),
    options: [{ id: 'a', label: '18 h' }, { id: 'b', label: '6 h' }, { id: 'c', label: '108 h' }],
  },
  correct: 'b',
  explanations: unitsExplanations,
  distractors: {
    a: { misconceptionId: 'alg1_rate_as_quantity', pinpoint: unitsExplanations.a },
    c: { misconceptionId: 'alg1_total_cost_as_quantity', pinpoint: unitsExplanations.c },
  },
};

const definitionFor = first => first?.route === 'read-problem' ? unitsCheck : feeCheck;

function viewCheck(first, remediation, saved) {
  if (viewRemediation(first, remediation)?.stage !== 'done') return null;
  const { question, explanations, correct, distractors } = definitionFor(first);
  if (!saved) return { question, result: null };
  if (saved.questionId !== question.id) return null;
  const outcome = saved.answer === null ? 'skipped' : saved.answer === correct ? 'correct' : 'incorrect';
  const date = new Date(saved.recordedAt);
  const recordedAt = typeof saved.recordedAt === 'string' && Number.isFinite(date.getTime()) &&
    date.toISOString() === saved.recordedAt ? saved.recordedAt : null;
  const distractor = outcome === 'incorrect' && distractors[saved.answer] ? distractors[saved.answer] : null;
  const misconception = distractor ? resolveMisconception(distractor.misconceptionId, distractor.pinpoint) : null;
  return { question, result: { firstAnswer: saved.answer, outcome, recordedAt,
    feedback: saved.answer === null ? null : explanations[saved.answer], misconception } };
}

function recordCheck(first, remediation, saved, questionId, answer, now) {
  const { question } = definitionFor(first);
  if (questionId !== question.id || ![null, 'a', 'b', 'c'].includes(answer)) {
    throw new StudyError(400, 'INVALID_CHECK_RESPONSE');
  }
  if (!viewCheck(first, remediation, saved)) throw new StudyError(409, 'CHECK_NOT_AVAILABLE');
  // Keep the first valid response even if a later request contains a different answer.
  return saved || { questionId, answer, recordedAt: now.toISOString() };
}

module.exports = { viewCheck, recordCheck, CHECK_DEFINITIONS: { feeCheck, unitsCheck } };
