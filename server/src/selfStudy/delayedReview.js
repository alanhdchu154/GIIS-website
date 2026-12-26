'use strict';

const { StudyError } = require('./payments');
const { viewCheck } = require('./independentCheck');
const { resolveMisconception } = require('./misconceptions');
const text = (en, zh) => ({ en, zh });
const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' });

const question = {
  id: 'keychains-rule-review-v1',
  prompt: text('A keychain maker charges $11 once for each order, plus $4 for each keychain. Which expression gives the total for k keychains?',
    '定制钥匙扣每笔订单一次收取 11 美元，每个钥匙扣另收 4 美元。哪个式子表示 k 个钥匙扣的总费用？'),
  options: [{ id: 'a', label: '4 + 11k' }, { id: 'b', label: '15k' }, { id: 'c', label: '11 + 4k' }],
};
const explanations = {
  a: text('4 + 11k swaps the fees. Keep $11 fixed and multiply the $4 unit price by k.',
    '4 + 11k 把费用对调了。11 美元保持固定，4 美元的单价乘以 k。'),
  b: text('15k repeats the one-time fee. Add $11 once, then add $4 for each keychain.',
    '15k 把一次性费用重复计入了。先加一次 11 美元，再按每个 4 美元计算。'),
  c: text('11 + 4k uses the $11 fee once and the $4 price for each keychain.',
    '11 + 4k 只计一次 11 美元费用，再按每个 4 美元计算。'),
};

const weeklyQuestion = {
  id: 'sticker-sheets-week-review-v1',
  prompt: text('A craft shop charges $7 once for each custom sticker order, plus $3 for each sheet of stickers. Which expression gives the total for s sheets?',
    '手工店每笔定制贴纸订单一次收取 7 美元，每版贴纸另收 3 美元。哪个式子表示 s 版贴纸的总费用？'),
  options: [{ id: 'a', label: '3 + 7s' }, { id: 'b', label: '7 + 3s' }, { id: 'c', label: '10s' }],
};
const weeklyExplanations = {
  a: text('3 + 7s swaps the fees. Keep $7 fixed and multiply $3 by the number of sheets.',
    '3 + 7s 把费用对调了。7 美元保持固定，用 3 美元乘以版数。'),
  b: text('7 + 3s adds the $7 fee once, then $3 for each sheet.',
    '7 + 3s 只计一次 7 美元费用，再按每版 3 美元计算。'),
  c: text('10s repeats the one-time fee. Add $7 once and $3 for each sheet.',
    '10s 把一次性费用重复计入了。先加一次 7 美元，再按每版 3 美元计算。'),
};

const daily = {
  days: 1, question, explanations, correct: 'c',
  distractors: {
    a: { misconceptionId: 'alg1_rate_fixed_fee_swapped', pinpoint: explanations.a },
    b: { misconceptionId: 'alg1_fixed_fee_multiplied', pinpoint: explanations.b },
  },
};
const weekly = {
  days: 7, question: weeklyQuestion, explanations: weeklyExplanations, correct: 'b',
  distractors: {
    a: { misconceptionId: 'alg1_rate_fixed_fee_swapped', pinpoint: weeklyExplanations.a },
    c: { misconceptionId: 'alg1_fixed_fee_multiplied', pinpoint: weeklyExplanations.c },
  },
};

const readingDailyExplanations = {
  a: text('“weighs 5 kilograms” gives the weight of 5 kg. $4 per kilogram is the rate.',
    '“weighs 5 kilograms” 表示重量 5 公斤。每公斤 4 美元是费率。'),
  b: text('4 is the rate in dollars per kilogram. The parcel weighs 5 kg.',
    '4 的单位是美元/公斤。包裹重 5 公斤。'),
  c: text('4 × 5 gives the delivery cost of $20. The weight is 5 kg.',
    '4 × 5 算出 20 美元的运费。重量为 5 公斤。'),
};
const readingDaily = {
  days: 1, correct: 'a',
  question: {
    id: 'read-units-day-review-v1',
    prompt: text('“Delivery costs $4 per kilogram. The parcel weighs 5 kilograms.” Which quantity is the parcel’s weight?',
      '读英文：“Delivery costs $4 per kilogram. The parcel weighs 5 kilograms.” 哪个量表示包裹的重量？'),
    options: [{ id: 'a', label: '5 kg' }, { id: 'b', label: '4 kg' }, { id: 'c', label: '20 kg' }],
  },
  explanations: readingDailyExplanations,
  distractors: {
    b: { misconceptionId: 'alg1_rate_as_quantity', pinpoint: readingDailyExplanations.b },
    c: { misconceptionId: 'alg1_total_cost_as_quantity', pinpoint: readingDailyExplanations.c },
  },
};

const readingWeeklyExplanations = {
  a: text('2 is the rate in dollars per minute. The ride lasts 9 minutes.',
    '2 的单位是美元/分钟。骑行持续 9 分钟。'),
  b: text('2 × 9 gives the cost of $18. The ride lasts 9 minutes.',
    '2 × 9 算出 18 美元的费用。骑行持续 9 分钟。'),
  c: text('“lasts 9 minutes” gives the duration of 9 min. $2 per minute is the rate.',
    '“lasts 9 minutes” 表示时长 9 分钟。每分钟 2 美元是费率。'),
};
const readingWeekly = {
  days: 7, correct: 'c',
  question: {
    id: 'read-units-week-review-v1',
    prompt: text('“An electric scooter costs $2 per minute. The ride lasts 9 minutes.” Which quantity describes the length of the ride?',
      '读英文：“An electric scooter costs $2 per minute. The ride lasts 9 minutes.” 哪个量表示骑行的时长？'),
    options: [{ id: 'a', label: '2 min' }, { id: 'b', label: '18 min' }, { id: 'c', label: '9 min' }],
  },
  explanations: readingWeeklyExplanations,
  distractors: {
    a: { misconceptionId: 'alg1_rate_as_quantity', pinpoint: readingWeeklyExplanations.a },
    b: { misconceptionId: 'alg1_total_cost_as_quantity', pinpoint: readingWeeklyExplanations.b },
  },
};

function definitionFor(definition, first) {
  if (first?.route === 'separate-fees') return definition;
  if (first?.route === 'read-problem') return definition === weekly ? readingWeekly : readingDaily;
  return null;
}

function localDay(date) {
  const parts = calendar.formatToParts(date);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-');
}

function dayAfter(recordedAt, days) {
  if (typeof recordedAt !== 'string') return null;
  const date = new Date(recordedAt);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== recordedAt) return null;
  // Increment the local calendar date rather than a fixed number of hours.
  const [year, month, day] = localDay(date).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function viewReview(definition, first, remediation, check, saved, now) {
  const chosen = definitionFor(definition, first);
  if (!chosen) return null;
  const initial = viewCheck(first, remediation, check);
  if (!initial) return null;
  if (!initial.result) {
    return definition === weekly ? { status: 'unsubmitted', dueDate: null, question: null, result: null } : null;
  }
  // Both reviews are anchored to the same recorded first response. A missed
  // next-day exercise does not delay or stand in for the week-later response.
  const dueDate = dayAfter(check.recordedAt, definition.days);
  const { question, explanations, correct, distractors } = chosen;
  const legacySaved = saved && typeof saved === 'object' && typeof saved.questionId === 'string' ? saved : null;
  if (!dueDate || (legacySaved && legacySaved.questionId !== question.id)) {
    return { status: 'unknown', dueDate: null, question: null, result: null };
  }
  if (legacySaved) {
    const outcome = legacySaved.answer === null ? 'skipped' : legacySaved.answer === correct ? 'correct' : 'incorrect';
    const distractor = outcome === 'incorrect' && distractors[legacySaved.answer] ? distractors[legacySaved.answer] : null;
    const misconception = distractor ? resolveMisconception(distractor.misconceptionId, distractor.pinpoint) : null;
    return { status: 'completed', dueDate, question, result: { firstAnswer: legacySaved.answer, outcome,
      recordedAt: legacySaved.recordedAt, feedback: legacySaved.answer === null ? null : explanations[legacySaved.answer], misconception } };
  }
  if (localDay(now) < dueDate) return { status: 'scheduled', dueDate, question: null, result: null };
  return { status: 'due', dueDate, question, result: null };
}

function recordReview(definition, first, remediation, check, saved, questionId, answer, now) {
  const chosen = definitionFor(definition, first) || definition;
  if (questionId !== chosen.question.id || ![null, 'a', 'b', 'c'].includes(answer)) {
    throw new StudyError(400, 'INVALID_REVIEW_RESPONSE');
  }
  const current = viewReview(definition, first, remediation, check, saved, now);
  if (current?.status === 'completed') return saved;
  if (current?.status !== 'due') throw new StudyError(409, 'REVIEW_NOT_AVAILABLE');
  const extraMastery = saved && typeof saved === 'object' && saved.misconceptionMastery
    ? { misconceptionMastery: saved.misconceptionMastery }
    : {};
  return { ...extraMastery, questionId, answer, recordedAt: now.toISOString() };
}

const viewDelayedReview = (...args) => viewReview(daily, ...args);
const recordDelayedReview = (...args) => recordReview(daily, ...args);
const viewWeeklyReview = (...args) => viewReview(weekly, ...args);
const recordWeeklyReview = (...args) => recordReview(weekly, ...args);

module.exports = {
  viewDelayedReview,
  recordDelayedReview,
  viewWeeklyReview,
  recordWeeklyReview,
  REVIEW_DEFINITIONS: { daily, weekly, readingDaily, readingWeekly },
};
