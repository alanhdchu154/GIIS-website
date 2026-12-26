'use strict';

const { StudyError } = require('./payments');
const { resolveMisconception, buildMisconceptionSummary } = require('./misconceptions');

const text = (en, zh) => ({ en, zh });
const version = 'linear-cost-v1';
const passage = 'A skating rink charges $8 to enter and $3 per hour. Lee skates for 2 hours.';
const choices = labels => labels.map((label, index) => ({ id: 'abc'[index], label }));
const sharedChoices = values => choices(values.map(value => text(value, value)));
const questions = [
  { id: 'arithmetic', prompt: text('Calculate 5 + 3 × 2.', '计算 5 + 3 × 2。'), options: sharedChoices(['16', '11', '13']) },
  { id: 'rate', prompt: text('Each order has a $7 booking fee. Tickets cost $2 each. Which part of the total grows when you add tickets?',
    '每单收 7 美元订票费，每张票 2 美元。买更多张票时，总价中的哪一部分会增加？'),
  options: choices([text('The booking fee', '订票费'), text('The subtotal for all tickets', '所有票的票价小计'), text('Both parts', '两部分都会增加')]) },
  { id: 'reading', passage, prompt: text('How long does Lee skate?', 'Lee 滑了几个小时？'),
    options: sharedChoices(['8', '3', '2']) },
  { id: 'expression', passage, prompt: text('Which expression gives the total cost for h hours?', '哪个式子表示滑 h 小时的总费用？'),
    options: sharedChoices(['8 + 3h', '3 + 8h', '11h']) },
];

const DIAGNOSTIC_META = {
  arithmetic: {
    correct: 'b',
    step: 'compute',
    distractors: {
      a: {
        misconceptionId: 'alg1_order_of_operations_left_to_right',
        pinpoint: text(
          '16 comes from adding 5 + 3 = 8 first and then multiplying by 2; multiply 3 × 2 = 6 before adding 5.',
          '16 是先算了 5 + 3 = 8 再乘 2；应先算乘法 3 × 2 = 6，再加 5 得 11。'
        ),
      },
      c: {
        misconceptionId: 'alg1_wrong_term_multiplied',
        pinpoint: text(
          '13 comes from multiplying 5 × 2 = 10 and adding 3; the × 2 belongs to 3, not 5.',
          '13 是算成了 5 × 2 + 3；× 2 属于 3，而不是 5，应先算 3 × 2 = 6 再加 5。'
        ),
      },
    },
  },
  rate: {
    correct: 'b',
    step: 'write_rule',
    distractors: {
      a: {
        misconceptionId: 'alg1_rate_fixed_fee_swapped',
        pinpoint: text(
          'The $7 booking fee is charged once per order and stays fixed; only the $2-per-ticket subtotal grows when you add tickets.',
          '7 美元订票费每单只收一次、保持不变；只有按张计价的票价小计会随张数增加。'
        ),
      },
      c: {
        misconceptionId: 'alg1_fixed_fee_multiplied',
        pinpoint: text(
          'Choosing “both parts” treats the one-time $7 booking fee as if it repeated for every ticket.',
          '选“两部分都会增加”等于把一次性的 7 美元订票费也按每张票重复计算了。'
        ),
      },
    },
  },
  reading: {
    correct: 'c',
    step: 'read_quantities',
    distractors: {
      a: {
        misconceptionId: 'alg1_fixed_fee_as_quantity',
        pinpoint: text(
          '$8 is the one-time entry fee in dollars; “skates for 2 hours” gives the duration of 2 hours.',
          '8 美元是一次性入场费（单位是美元）；“skates for 2 hours” 才表示滑了 2 小时。'
        ),
      },
      b: {
        misconceptionId: 'alg1_rate_as_quantity',
        pinpoint: text(
          '$3 per hour is the hourly rate, not the length of time; “skates for 2 hours” gives 2 hours.',
          '每小时 3 美元是费率，不是滑行时长；“skates for 2 hours” 才给出 2 小时。'
        ),
      },
    },
  },
  expression: {
    correct: 'a',
    step: 'write_rule',
    distractors: {
      b: {
        misconceptionId: 'alg1_rate_fixed_fee_swapped',
        pinpoint: text(
          '3 + 8h swaps the $8 one-time entry fee and the $3 hourly rate; keep $8 fixed and multiply $3 by h (8 + 3h).',
          '3 + 8h 把 8 美元入场费和每小时 3 美元的费率写反了；8 美元只付一次，应为 8 + 3h。'
        ),
      },
      c: {
        misconceptionId: 'alg1_fixed_fee_multiplied',
        pinpoint: text(
          '11h adds $8 + $3 first and multiplies both by h, charging the $8 entry fee every hour instead of once.',
          '11h 把 8 + 3 合在一起乘以 h，等于每小时都重复收一次 8 美元入场费，应为 8 + 3h。'
        ),
      },
    },
  },
};

const lessons = {
  calculate: {
    title: text('Work out the hourly total first', '先算按小时收费的部分'),
    reason: text('The number-only question suggests starting with the order of operations.', '单纯算式这题显示，可以先练运算顺序。'),
    exercise: text('A game room charges $6 once and $2 per hour. For 4 hours, multiply 2 × 4 first. Then add the $6 fee once. Try it again for 5 hours.',
      '游戏室一次收 6 美元，每小时再收 2 美元。算 4 小时的费用时，先算 2 × 4，再加一次 6 美元。然后自己算 5 小时。'),
  },
  'read-problem': {
    title: text('Find the hours in an English problem', '从英文应用题找出小时数'),
    reason: text('The calculation was correct. The reading response suggests practising quantity and units.', '算式答对了。英文读题这题显示，可以先练从句子辨认数量和单位。'),
    exercise: text('“Rina paddles for 4 hours.” Circle the number next to “hours”. In “$5 per hour”, the 5 is a rate. Label the two numbers with their units.',
      '读 “Rina paddles for 4 hours.” 圈出 “hours” 旁的数字。在 “$5 per hour” 中，5 是费率。为这两个数字分别标上单位。'),
  },
  'separate-fees': {
    title: text('Separate the fixed fee from the rate', '分开固定费用与费率'),
    reason: text('The fee or expression response suggests practising which part of the total grows with quantity.',
      '费用或列式这题显示，可以先练总价中哪一部分会随数量增加。'),
    exercise: text('Printing starts at $9, plus $2 per poster. Write the cost for zero, one and three posters. Notice which amount stays at $9, then write a rule for n posters.',
      '印刷先收 9 美元，每张再收 2 美元。分别写出印 0、1、3 张的费用。找出一直是 9 美元的部分，再写出 n 张的费用式。'),
  },
  'apply-rule': {
    title: text('Use a price rule in a new situation', '在新情境中运用费用公式'),
    reason: text('All four responses were correct on this check. Try applying the rule to a different situation.', '这次诊断四题都答对了。可以把费用公式用在不同的情境中。'),
    exercise: text('A kayak rental starts at $5 and adds $4 for each whole hour. Write a rule, then work out how many whole hours $22 can buy. Check the next hour against the budget.',
      '皮划艇起步价 5 美元，每个整小时再收 4 美元。先列式，再算 22 美元最多能租几个整小时。最后检查多租一小时是否超出预算。'),
  },
};

function evaluateDiagnosticItems(answers) {
  if (!answers || typeof answers !== 'object') return [];
  return questions.map(q => {
    const meta = DIAGNOSTIC_META[q.id];
    const selectedOptionId = answers[q.id];
    const selectedOpt = q.options.find(opt => opt.id === selectedOptionId);
    const correctOpt = q.options.find(opt => opt.id === meta.correct);
    const correct = selectedOptionId === meta.correct;
    const distractor = !correct && selectedOptionId ? meta.distractors[selectedOptionId] : null;
    return {
      questionId: q.id,
      prompt: q.prompt,
      passage: q.passage || null,
      step: meta.step,
      selectedOptionId: selectedOptionId || null,
      selectedLabel: selectedOpt ? selectedOpt.label : null,
      correctOptionId: meta.correct,
      correctLabel: correctOpt ? correctOpt.label : null,
      correct,
      misconception: distractor ? resolveMisconception(distractor.misconceptionId, distractor.pinpoint) : null,
    };
  });
}

function classify(answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers) ||
      Object.keys(answers).some(id => !questions.some(q => q.id === id))) throw new StudyError(400, 'INVALID_DIAGNOSTIC');
  if (questions.some(q => !Object.hasOwn(answers, q.id) || answers[q.id] === '')) {
    throw new StudyError(400, 'DIAGNOSTIC_INCOMPLETE');
  }
  if (questions.some(q => !q.options.some(option => option.id === answers[q.id]))) throw new StudyError(400, 'INVALID_DIAGNOSTIC');
  let route = 'apply-rule';
  if (answers.arithmetic !== 'b') route = 'calculate';
  else if (answers.reading !== 'c') route = 'read-problem';
  else if (answers.rate !== 'b' || answers.expression !== 'a') route = 'separate-fees';
  return { version, route, answers: Object.fromEntries(questions.map(q => [q.id, answers[q.id]])) };
}

function diagnosticView(first) {
  if (first?.version === version && lessons[first.route]) {
    const items = evaluateDiagnosticItems(first.answers);
    const misconceptionSummary = buildMisconceptionSummary(items);
    const result = {
      version: first.version,
      route: first.route,
      next: lessons[first.route],
      answers: first.answers || null,
      items,
      misconceptionSummary,
    };
    return { questions, result };
  }
  return { questions, result: null };
}

module.exports = { classify, diagnosticView, DIAGNOSTIC_META, questions };
