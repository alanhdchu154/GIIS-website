'use strict';

// An original practice unit. No dependency on school course, assessment or transcript data.
const text = (en, zh) => ({ en, zh });
const dollars = text('US dollars', '美元');
const hours = text('hours', '小时');
const posters = text('posters', '张');
const passScore = 80;

const lessons = [
  {
    id: 'l1',
    title: text('Build a price rule', '写出费用公式'),
    body: text(
      'A bike shop charges $4 once, then $3 per hour. Only the hourly part grows. For h hours, plan A costs 4 + 3h dollars.',
      '租自行车先付一次 4 美元的起步价，再按每小时 3 美元计费。只有按小时算的部分会增加。租 h 小时，方案 A 的总费用是 4 + 3h 美元。'
    ),
    example: text(
      'For 2 hours, multiply first. The time costs 3 × 2 = $6. Add the $4 fee once to get $10. Multiplying (4 + 3) by 2 would charge the fee twice.',
      '租 2 小时，先算时间费用 3 × 2 = 6 美元，再加一次 4 美元起步价，共 10 美元。如果算成 (4 + 3) × 2，就多收了一次起步价。'
    ),
    check: text(
      'Your friend says a 3-hour ride will cost $21. What should the bill be, and why?',
      '朋友说租 3 小时要 21 美元。你算出多少钱？差别在哪里？'
    ),
    reveal: text(
      'It costs 4 + 3 × 3 = $13. Your friend counted three starting fees. The two extra fees explain the $8 difference.',
      '实际是 4 + 3 × 3 = 13 美元。朋友算了三次起步价，多出的两次刚好是 8 美元。'
    ),
  },
  {
    id: 'l2',
    title: text('Stay within a budget', '算出预算能用多久'),
    body: text(
      'Plan A rents bikes by the whole hour. Subtract the $4 fee from your budget, then divide by $3 per hour. Keep only the hours you can pay for in full.',
      '方案 A 只按整小时出租。先从预算中扣掉 4 美元起步价，再除以每小时 3 美元。只能选付得起的整小时数。'
    ),
    example: text(
      'With $24, you have $20 left for riding. For 6 hours you pay 4 + 3 × 6 = $22, leaving $2. For 7 hours you would need $25, so rounding up would break the budget.',
      '预算 24 美元，扣掉起步价还剩 20 美元。租 6 小时共 4 + 3 × 6 = 22 美元，剩 2 美元。租 7 小时要 25 美元，向上取整就会超支。'
    ),
    check: text(
      'You have $15. How many whole hours can you ride? Check the next hour too.',
      '你有 15 美元，最多能租几个整小时？再多租一小时会怎样？'
    ),
    reveal: text(
      'You can ride for 3 hours at $13 and have $2 left. A 4-hour ride costs $16, which is $1 over budget.',
      '租 3 小时要 13 美元，还剩 2 美元。租 4 小时要 16 美元，超出预算 1 美元。'
    ),
  },
  {
    id: 'l3',
    title: text('Find the break-even point', '找出两种方案的交点'),
    body: text(
      'Plan A costs $4 plus $3 per hour. Plan B costs $10 plus $1.50 per hour. B starts $6 higher but saves $1.50 each hour. When those savings cover $6, the prices meet.',
      '方案 A 起步价 4 美元，每小时 3 美元。方案 B 起步价 10 美元，每小时 1.50 美元。B 一开始多付 6 美元，每小时却能省 1.50 美元。省下的钱抵掉 6 美元时，两种方案就一样贵。'
    ),
    example: text(
      'The prices meet after 6 ÷ 1.50 = 4 hours. Check both totals. A costs 4 + 3 × 4 = $16 and B costs 10 + 1.50 × 4 = $16. Choose A below 4 hours and B above 4 hours.',
      '6 ÷ 1.50 = 4 小时，此时两种方案一样贵。代入检查，A 是 4 + 3 × 4 = 16 美元，B 是 10 + 1.50 × 4 = 16 美元。少于 4 小时选 A，超过 4 小时选 B。'
    ),
    check: text(
      'Which plan would you choose for 6 hours? How much would you save?',
      '租 6 小时，你会选哪种方案？能省多少钱？'
    ),
    reveal: text(
      'Choose B. It costs $19 compared with $22 for A. The two hours past the break-even point save 2 × $1.50 = $3.',
      '选 B。B 要 19 美元，A 要 22 美元。超过交点的两小时共省 2 × 1.50 = 3 美元。'
    ),
  },
];

// Keep each prompt usable on its own, including when reviewing one missed item.
const assessments = {
  assignment: [
    {
      id: 'a1', unit: dollars, expected: 18,
      prompt: text(
        'Kayak plan A charges $6 once and $4 per hour. What is the total for 3 hours?',
        '皮划艇方案 A 起步价 6 美元，每小时 4 美元。租 3 小时共多少钱？'
      ),
      explain: text('You paid the $6 fee once and $4 for each of 3 hours.', '你只算了一次 6 美元起步价，再加上 3 小时的费用，每小时 4 美元。'),
      retry: text('Review lesson 1. Multiply the $4 rate by 3, then add the $6 fee once.', '回看第 1 课。先把每小时的 4 美元乘以 3，再加一次 6 美元起步价。'),
    },
    {
      id: 'a2', unit: hours, expected: 5,
      prompt: text(
        'You have $29. With plan A at $6 plus $4 per hour, how many whole hours can you rent at most?',
        '预算 29 美元。方案 A 起步价 6 美元，每小时 4 美元，最多能租几个整小时？'
      ),
      explain: text('Your rental costs $26. The $3 left cannot pay for another hour.', '共花 26 美元，剩下的 3 美元不够再租一小时。'),
      retry: text('Review lesson 2. Subtract $6 before dividing by 4. Check whether one more whole hour fits.', '回看第 2 课。先减去 6 美元，再除以 4。试算再多租一小时是否超支。'),
    },
    {
      id: 'a3', unit: hours, expected: 6,
      prompt: text(
        'A costs $6 plus $4 per hour. B costs $18 plus $2 per hour. At how many hours do they cost the same?',
        'A 起步价 6 美元，每小时 4 美元。B 起步价 18 美元，每小时 2 美元。租几小时，两种方案的总费用相同？'
      ),
      explain: text('The $2 hourly savings on B cover its extra $12 fee. Both bills are $30.', 'B 每小时省 2 美元，正好抵掉多付的 12 美元起步价。两者都要 30 美元。'),
      retry: text('Review lesson 3. Divide the difference in starting fees by the difference in hourly rates.', '回看第 3 课。用起步价之差除以每小时费用之差。'),
    },
    {
      id: 'a4', unit: dollars, expected: 34,
      prompt: text(
        'For 8 hours, compare A ($6 plus $4 per hour) with B ($18 plus $2 per hour). What is the lower total?',
        '租 8 小时。A 起步价 6 美元，每小时 4 美元。B 起步价 18 美元，每小时 2 美元。选便宜的方案共需多少钱？'
      ),
      explain: text('B costs less. At 8 hours, its lower hourly rate more than offsets its higher starting fee.', 'B 更省钱。租 8 小时，按小时省下的钱已超过多付的起步价。'),
      retry: text('Calculate 6 + 4 × 8 and 18 + 2 × 8. Enter the smaller bill, not the difference.', '分别算出 6 + 4 × 8 和 18 + 2 × 8。填较小的总费用，不要填差额。'),
    },
    {
      id: 'a5', unit: dollars, expected: 4,
      prompt: text(
        'For a shorter 4-hour rental, how much would you save by switching from B ($18 plus $2 per hour) to A ($6 plus $4 per hour)?',
        '改租 4 小时。B 起步价 18 美元，每小时 2 美元。A 起步价 6 美元，每小时 4 美元。从 B 换成 A 可以省多少钱？'
      ),
      explain: text('For a short trip A wins. Compare B at $26 with A at $22.', '这次时间短，A 更省钱。B 共 26 美元，A 共 22 美元。'),
      retry: text('Use 4 hours for both bills. Subtract the new bill for A from the original bill for B.', '两种方案都按 4 小时算。用原方案 B 的总费用减去新方案 A 的总费用。'),
    },
  ],
  exam: [
    {
      id: 'e1', unit: posters, expected: 21,
      prompt: text(
        'Printer A charges $9 per order plus $1.50 per poster. The bill is $40.50. How many posters were printed?',
        '印刷店 A 每单收 9 美元制版费，每张海报另收 1.50 美元。账单共 40.50 美元，印了几张海报？'
      ),
      explain: text('After removing the setup fee, $31.50 pays for posters at $1.50 each.', '去掉制版费后，31.50 美元全部用来印海报，每张 1.50 美元。'),
      retry: text('Undo the price rule. Take $9 off the bill, then divide the remainder by $1.50.', '把费用公式倒过来算。先从账单中减去 9 美元，再把剩下的金额除以 1.50。'),
    },
    {
      id: 'e2', unit: posters, expected: 22,
      prompt: text(
        'Printer B charges $21 per order plus $0.75 per poster. How many whole posters can you buy at most with $38?',
        '印刷店 B 每单收 21 美元制版费，每张海报另收 0.75 美元。预算 38 美元，最多能印几张完整的海报？'
      ),
      explain: text('The bill is $37.50. One more poster would raise it to $38.25.', '这笔订单共 37.50 美元。再加一张就要 38.25 美元。'),
      retry: text('Review lesson 2. Allow for setup first. Divide the remaining dollars by 0.75 and round down.', '回看第 2 课。先扣掉制版费，剩下的钱除以 0.75，再向下取整。'),
    },
    {
      id: 'e3', unit: posters, expected: 16,
      prompt: text(
        'A charges $9 plus $1.50 per poster. B charges $21 plus $0.75 per poster. For how many posters would the bills match?',
        'A 收 9 美元制版费，每张 1.50 美元。B 收 21 美元制版费，每张 0.75 美元。印多少张，两家总价相同？'
      ),
      explain: text('Both bills reach $33. The lower unit price has covered B’s higher setup fee exactly.', '两家都是 33 美元。B 每张省下的钱正好抵掉了多付的制版费。'),
      retry: text('Review lesson 3. B saves $0.75 per poster. How many posters cover the extra setup cost?', '回看第 3 课。每张省 0.75 美元，要印多少张才能抵掉制版费之差？'),
    },
    {
      id: 'e4', unit: dollars, expected: 35.25,
      prompt: text(
        'For 19 posters, which bill is lower? Enter that total in dollars, including cents. A charges $9 plus $1.50 each. B charges $21 plus $0.75 each.',
        '印 19 张海报，A 收 9 美元制版费，每张 1.50 美元。B 收 21 美元制版费，每张 0.75 美元。填较低的总价，以美元为单位，保留到美分。'
      ),
      explain: text('B wins. Its printing charge is $14.25 before setup. A would cost $37.50 in total.', '选 B。B 的印刷费是 14.25 美元，另加制版费。A 的总价是 37.50 美元。'),
      retry: text('Calculate both totals for 19 copies. Include each setup fee once and keep the cents.', '按 19 张分别算两家的总价。每家只加一次制版费，保留小数部分。'),
    },
    {
      id: 'e5', unit: dollars, expected: 3,
      prompt: text(
        'For 20 posters, A charges $9 plus $1.50 each and B charges $21 plus $0.75 each. What one-time discount would make A match B?',
        '印 20 张海报，A 收 9 美元制版费，每张 1.50 美元。B 收 21 美元制版费，每张 0.75 美元。A 整单减免多少美元，才能跟 B 同价？'
      ),
      explain: text('A would charge $39 and B would charge $36. The discount covers the gap once per order.', 'A 收 39 美元，B 收 36 美元。整单只需减去一次差额。'),
      retry: text('Start again with 20 copies. Subtract B’s full bill from A’s full bill to find the flat discount.', '这次按 20 张重新算。用 A 的整单总价减去 B 的整单总价，求出应减免的金额。'),
    },
  ],
};

const publicItems = items => items.map(({ id, prompt, unit }) => ({ id, prompt, unit }));
const publicCourse = {
  id: 'practical-algebra-v1',
  title: text('Which plan costs less?', '哪种方案更省钱？'),
  rules: text(
    'Non-credit practice. Each part needs at least 4 out of 5. Retry until you pass. Your first passing score counts for each part. The assignment is worth 40% and the final check 60%.',
    '本练习不计学分。每部分 5 题，至少答对 4 题才通过。未通过可重试，各部分以首次通过的成绩为准。作业占 40%，结课测验占 60%。'
  ),
  lessons,
  assignment: publicItems(assessments.assignment),
  exam: publicItems(assessments.exam),
};

function numericAnswer(value) {
  const input = typeof value === 'number' ? String(value) : value;
  if (typeof input !== 'string' || input.length > 32 ||
      !/^(?:[0-9]{1,8}(?:\.[0-9]{1,2})?|\.[0-9]{1,2})$/.test(input.trim())) {
    throw new TypeError('Use a non-negative number with at most two decimal places.');
  }
  return Number(input);
}

function grade(kind, answers) {
  if (kind !== 'assignment' && kind !== 'exam') throw new TypeError('Unknown assessment.');
  const items = assessments[kind];
  if (!answers || typeof answers !== 'object' || Array.isArray(answers) ||
      Reflect.ownKeys(answers).length !== items.length) {
    throw new TypeError('Submit exactly one answer per question.');
  }
  const feedback = items.map(({ id, expected, explain, retry }) => {
    const answer = Object.getOwnPropertyDescriptor(answers, id)?.value;
    const correct = numericAnswer(answer) === expected;
    return { id, correct, hint: correct ? explain : retry };
  });
  const score = 100 * feedback.filter(item => item.correct).length / items.length;
  return { score, passed: score >= passScore, feedback };
}

const { UNIT_CATALOG, listUnits, getUnit, buildUnitsCatalogResponse, generateUnitPracticeItem } = require('./unitCatalog');

module.exports = {
  UNIT_CATALOG,
  listUnits,
  getUnit,
  buildUnitsCatalogResponse,
  generateUnitPracticeItem, publicCourse, grade };
