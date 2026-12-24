'use strict';

const { StudyError } = require('./payments');
const text = (en, zh) => ({ en, zh });
const version = 'fixed-fee-v1';

const question = {
  prompt: text('Printing costs $9 per order plus $2 per poster. Which rule gives the total for n posters?',
    '印刷每单收 9 美元，每张海报另收 2 美元。哪个式子能算出 n 张海报的总费用？'),
  options: [{ id: 'a', label: '9 + 2n' }, { id: 'b', label: '2 + 9n' }, { id: 'c', label: '11n' }],
};
const foundation = {
  prompt: text('An order has a $9 starting fee and $2 for each poster. Before adding any posters, what is the total?',
    '一笔订单有 9 美元的起始费用，每张海报另收 2 美元。还没有添加海报时，总费用是多少？'),
  options: [{ id: 'a', label: '$0' }, { id: 'b', label: '$2' }, { id: 'c', label: '$9' }],
};
const hints = {
  b: text('The $9 is paid once per order. The $2 repeats for each poster. Which number should multiply n?',
    '9 美元每单只付一次，2 美元才是每张海报的费用。哪个数字应该乘以 n？'),
  c: text('11n would charge both fees again for every poster. Keep the one-time fee outside the multiplication.',
    '11n 会把两种费用都按张数重复收取。一次性的费用应该放在乘法之外。'),
};
const ruleExplanation = text('The total is 9 + 2n: $9 once, then $2 for each poster.',
  '总费用是 9 + 2n：先付一次 9 美元，再按每张 2 美元计算。');
const foundationExplanation = text('At zero posters the per-poster part is $2 × 0 = $0. The $9 order fee remains.',
  '印 0 张时，按张数收费的部分是 2 × 0 = 0 美元。9 美元的订购费仍然要付。');

const fixedFee = { version, question, foundation, hints, ruleExplanation, foundationExplanation };
const readingUnits = {
  version: 'read-units-v1',
  example: text('Worked example: “Rina paddles for 4 hours at $5 per hour.” Underline “for 4 hours” (duration = 4 hours). “$5 per hour” is the rate, not the duration. Read each number together with its unit.',
    '例题：“Rina paddles for 4 hours at $5 per hour.” 划出 “for 4 hours”（时长 = 4 小时）。“$5 per hour” 是每小时的价格。读数字时要一起读它的单位。'),
  question: {
    prompt: text('“A bike rental costs $7 per hour. Sam rents a bike for 3 hours.” How long does Sam rent the bike?',
      '读英文：“A bike rental costs $7 per hour. Sam rents a bike for 3 hours.” Sam 租了多长时间？'),
    options: [{ id: 'a', label: '3 h' }, { id: 'b', label: '7 h' }, { id: 'c', label: '21 h' }],
  },
  foundation: {
    prompt: text('“Maya practises for 2 hours.” Which quantity is the duration?',
      '读英文：“Maya practises for 2 hours.” 哪个量表示时长？'),
    options: [{ id: 'a', label: '2 $' }, { id: 'b', label: '2 $/h' }, { id: 'c', label: '2 h' }],
  },
  hints: {
    b: text('“$7 per hour” gives the price for one hour. Look for the phrase “for ... hours” to find the duration.',
      '“$7 per hour” 给出每小时的价格。找 “for ... hours” 这一短语，辨认时长。'),
    c: text('7 × 3 gives dollars, not hours. Look for the number describing how long Sam rents the bike.',
      '7 × 3 算出的是美元。找出描述 Sam 租了多久的数字。'),
  },
  ruleExplanation: text('“for 3 hours” gives a duration of 3 h. The 7 has units of dollars per hour ($/h).',
    '“for 3 hours” 表示时长 3 小时。7 的单位是美元/小时（$/h）。'),
  foundationExplanation: text('“for 2 hours” is a duration of 2 h. Dollars ($) measure money, and dollars per hour ($/h) measure a rate.',
    '“for 2 hours” 表示时长 2 小时。美元（$）衡量金额，美元/小时（$/h）衡量费率。'),
};

function definitionFor(first) {
  if (first?.version !== 'linear-cost-v1') return null;
  if (first.route === 'separate-fees') return fixedFee;
  if (first.route === 'read-problem') return readingUnits;
  return null;
}

function viewRemediation(first, saved) {
  const definition = definitionFor(first);
  if (!definition) return null;
  const { version, question, foundation, hints, ruleExplanation, foundationExplanation, example } = definition;
  const history = saved?.version === version ? saved.history : [];
  const last = history.at(-1);
  let stage = 'initial';
  let outcome = null;
  let feedback = null;
  if (last) {
    if (last.answer === null) {
      stage = 'done';
      outcome = 'skipped';
      feedback = text('No response was recorded for this step. You can continue to the course.',
        '这一步未作答。你可以继续上课。');
    } else if (last.stage === 'foundation') {
      stage = 'done';
      outcome = last.answer === 'c' ? 'foundation-correct' : 'foundation-missed';
      feedback = foundationExplanation;
    } else if (last.answer === 'a') {
      stage = 'done';
      outcome = last.stage === 'initial' ? 'correct' : 'after-hint';
      feedback = ruleExplanation;
    } else {
      stage = last.stage === 'initial' ? 'retry' : 'foundation';
      feedback = hints[last.answer];
    }
  }
  // The family report needs the recorded response outcomes, without exposing
  // the selected options or grading key for a question that is still open.
  const attempts = saved && saved.version !== version ? null : history.map(({ stage, answer }) => ({
    stage, outcome: answer === null ? 'skipped' : answer === (stage === 'foundation' ? 'c' : 'a') ? 'correct' : 'incorrect',
  }));
  return { version, stage, outcome, feedback, attempts, ...(example ? { example } : {}),
    question: stage === 'done' ? null : stage === 'foundation' ? foundation : question };
}

function advanceRemediation(first, saved, stage, answer) {
  const definition = definitionFor(first);
  if (!definition) throw new StudyError(409, 'PRACTICE_NOT_ASSIGNED');
  const { version } = definition;
  if (!['initial', 'retry', 'foundation'].includes(stage) ||
      ![null, 'a', 'b', 'c'].includes(answer)) throw new StudyError(400, 'INVALID_PRACTICE_RESPONSE');
  const history = saved?.version === version ? saved.history : [];
  const current = viewRemediation(first, saved);
  if (current.stage !== stage) {
    // A retry after an ambiguous response or another tab must never consume another step.
    if (history.some(entry => entry.stage === stage)) return saved;
    throw new StudyError(409, 'PRACTICE_STEP_CHANGED');
  }
  return { version, history: [...history, { stage, answer }] };
}

module.exports = { viewRemediation, advanceRemediation };
