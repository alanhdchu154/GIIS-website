'use strict';

const { StudyError } = require('./payments');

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
  const result = first?.version === version && lessons[first.route]
    ? { version: first.version, route: first.route, next: lessons[first.route] } : null;
  return { questions, result };
}

module.exports = { classify, diagnosticView };
