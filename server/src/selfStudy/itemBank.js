'use strict';

const { getVideoAnchor } = require('./videoAnchors');

const text = (en, zh) => ({ en, zh });

// Deterministic FNV-1a + Mulberry32 PRNG (pure JS, zero external deps).
function hashSeed(seed) {
  const str = String(seed === undefined || seed === null ? 'giis-default-seed' : seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function seededRng(seed) {
  let a = hashSeed(seed);
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffleWithRng(rng, items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const CONCEPT_NODES = Object.freeze({
  alg1_order_of_operations: {
    id: 'alg1_order_of_operations',
    subject: 'algebra-1',
    skillId: 0,
    title: text('Order of operations (multiply before add)', '运算顺序（先乘后加）'),
    prerequisites: [],
  },
  alg1_linear_rate_concept: {
    id: 'alg1_linear_rate_concept',
    subject: 'algebra-1',
    skillId: 1,
    title: text('Fixed fee vs. per-unit rate change', '固定费与每单位变化量'),
    prerequisites: ['alg1_order_of_operations'],
  },
  alg1_read_quantities: {
    id: 'alg1_read_quantities',
    subject: 'algebra-1',
    skillId: 0,
    title: text('Read quantities, units, and billing basis', '读出数量、单位与计费基准'),
    prerequisites: [],
  },
  alg1_write_rule: {
    id: 'alg1_write_rule',
    subject: 'algebra-1',
    skillId: 1,
    title: text('Write a linear cost rule (b + m × x)', '写出线性费用规则（b + m × x）'),
    prerequisites: ['alg1_read_quantities', 'alg1_linear_rate_concept'],
  },
  alg1_check_budget: {
    id: 'alg1_check_budget',
    subject: 'algebra-1',
    skillId: 2,
    title: text('Solve a whole-unit budget constraint', '在预算上限内求最大整数数量'),
    prerequisites: ['alg1_write_rule', 'alg1_order_of_operations'],
  },
  alg1_compare_plans: {
    id: 'alg1_compare_plans',
    subject: 'algebra-1',
    skillId: 3,
    title: text('Compare two linear plans & break-even point', '比较两个方案并找同价点'),
    prerequisites: ['alg1_write_rule', 'alg1_check_budget'],
  },
  alg1_solving_equations: {
    id: 'alg1_solving_equations',
    subject: 'algebra-1',
    unitSlug: 'solving-linear-equations',
    skillId: 4,
    title: text('Solve one- & two-step linear equations with distribution', '解一元一次方程与分配律'),
    prerequisites: ['alg1_order_of_operations'],
  },
  alg1_slope_intercepts: {
    id: 'alg1_slope_intercepts',
    subject: 'algebra-1',
    unitSlug: 'slope-and-intercepts',
    skillId: 5,
    title: text('Compute slope (rise/run) and identify y-intercept', '计算斜率与识别 y 截距'),
    prerequisites: ['alg1_linear_rate_concept'],
  },
  alg1_systems_equations: {
    id: 'alg1_systems_equations',
    subject: 'algebra-1',
    unitSlug: 'systems-of-equations',
    skillId: 6,
    title: text('Solve systems of linear equations by substitution or elimination', '用代入法或消元法解二元一次方程组'),
    prerequisites: ['alg1_solving_equations', 'alg1_compare_plans'],
  },
  alg1_linear_inequalities: {
    id: 'alg1_linear_inequalities',
    subject: 'algebra-1',
    unitSlug: 'linear-inequalities',
    skillId: 7,
    title: text('Solve linear inequalities & negative-division sign flip', '解一元一次不等式与负数变号规则'),
    prerequisites: ['alg1_solving_equations'],
  },
});

const MISCONCEPTION_RULES = Object.freeze({
  alg1_rate_as_quantity: {
    misconceptionId: 'alg1_rate_as_quantity',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_read_quantities',
    skillId: 0,
    bilingualLabel: text('Rate confused with quantity', '把单价当成数量'),
    distractorRule: 'Picks the per-unit dollar rate (m) instead of the counted quantity (x).',
    pinpointExplanation: text(
      'That number is the dollar rate per unit, not the duration or count being measured.',
      '这个数字是每单位的价格费率（美元），而不是题目问的时长或数量。'
    ),
    stepBroken: 'read_quantities',
    stepsIntact: [],
    microCheck: {
      prompt: text('In "$6 per hour for 4 hours," which number is the duration?', '在“每小时 6 美元、共 4 小时”里，哪个数字表示时长？'),
      expected: text('4 hours ($6/hour is the rate).', '4 小时（6 美元/小时是单价）。'),
    },
    altCounterexample: text(
      'If a bus ticket is $3 per ride and you take 5 rides, saying you took "3 rides" swaps the price tag with the trip count.',
      '如果公交每次 3 美元、坐了 5 次，说“坐了 3 次”就是把价签当成了次数。'
    ),
    altGuidingQuestion: text(
      'Which number in the sentence carries the time or count unit instead of a dollar sign?',
      '句子里哪一个数字带的是时长或个数单位，而不是美元符号？'
    ),
  },
  alg1_fixed_fee_as_quantity: {
    misconceptionId: 'alg1_fixed_fee_as_quantity',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_read_quantities',
    skillId: 0,
    bilingualLabel: text('One-time fee confused with quantity', '把固定费当成数量'),
    distractorRule: 'Picks the one-time flat dollar fee (b) instead of the duration/count (x).',
    pinpointExplanation: text(
      'That number is the one-time dollar entry or setup fee, not the quantity or time.',
      '这个数字是一次性固定费用（美元），而不是时长或数量。'
    ),
    stepBroken: 'read_quantities',
    stepsIntact: [],
    microCheck: {
      prompt: text('In "$9 entry fee and 3 hours of skating," which number has the unit "hours"?', '在“入场费 9 美元、滑了 3 小时”里，哪个数字的单位是“小时”？'),
      expected: text('3 hours ($9 is dollars).', '3 小时（9 是美元）。'),
    },
    altCounterexample: text(
      'Paying a $10 museum entry ticket does not mean you stayed 10 hours—dollars measure cost, not time.',
      '买 10 美元博物馆门票不代表待了 10 小时——美元量的是费用，不是时间。'
    ),
    altGuidingQuestion: text(
      'If you underline the unit the question asks for, which number sits right next to that unit?',
      '把题目问的单位画出来，哪个数字紧挨着这个单位？'
    ),
  },
  alg1_billing_basis_mismatch: {
    misconceptionId: 'alg1_billing_basis_mismatch',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_read_quantities',
    skillId: 0,
    bilingualLabel: text('Wrong billing basis (booked vs. used)', '计费基准看反（预订 vs. 实际使用）'),
    distractorRule: 'Distinguishes count/time from dollars, but picks the unbilled count instead of the billed basis.',
    pinpointExplanation: text(
      'You separated count from dollars, but picked the unbilled quantity instead of what the pricing rule actually bills.',
      '你已经分清了数量和美元，但选成了不计费的那个数量，而不是规则实际按其收费的基准。'
    ),
    stepBroken: 'read_quantities',
    stepsIntact: [],
    microCheck: {
      prompt: text('A room bills per booked hour: you booked 5 hours and used 3. Which number gets billed?', '房间按预订小时收费：预订 5 小时、实际用 3 小时，按哪个收费？'),
      expected: text('5 booked hours.', '按预订的 5 小时收费。'),
    },
    altCounterexample: text(
      'If a cinema charges per reserved seat and you reserve 6 seats but 4 friends show up, the receipt still bills 6 seats.',
      '如果影院按预订座位收费，你订了 6 个座但只来了 4 个人，账单仍按 6 个座算。'
    ),
    altGuidingQuestion: text(
      'Re-read the pricing sentence: does it say "per booked" or "per used"?',
      '回看收费那句话：它写的是按“预订”算，还是按“实际使用”算？'
    ),
  },
  alg1_total_cost_as_quantity: {
    misconceptionId: 'alg1_total_cost_as_quantity',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_read_quantities',
    skillId: 0,
    bilingualLabel: text('Computed total confused with input quantity', '把算出的总价当成原始数量'),
    distractorRule: 'Multiplies m × x and attaches the quantity unit instead of reading x.',
    pinpointExplanation: text(
      'Multiplying rate by quantity produces total dollars, not the original input quantity.',
      '单价乘以数量算出的是总费用（美元），不是题目问的原始数量或时长。'
    ),
    stepBroken: 'read_quantities',
    stepsIntact: [],
    microCheck: {
      prompt: text('In "$4 per kg for 5 kg," is 4 × 5 = 20 measured in kg or dollars?', '在“每公斤 4 美元、重 5 公斤”里，4 × 5 = 20 的单位是公斤还是美元？'),
      expected: text('Dollars ($20). The weight is 5 kg.', '美元（20 美元）。重量是 5 公斤。'),
    },
    altCounterexample: text(
      'If apples cost $2 each and you buy 6 apples, $12 is the bill—you did not carry 12 apples home.',
      '苹果每个 2 美元、买 6 个，12 美元是账单金额，你并没有拎 12 个苹果回家。'
    ),
    altGuidingQuestion: text(
      'Before doing any multiplication, what quantity is already stated directly in the story?',
      '在还没做任何乘法之前，题干里直接给出的原始数量是多少？'
    ),
  },
  alg1_fixed_fee_multiplied: {
    misconceptionId: 'alg1_fixed_fee_multiplied',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_write_rule',
    skillId: 1,
    bilingualLabel: text('One-time fee multiplied by quantity', '把固定费也乘了数量'),
    distractorRule: 'Reads b and m accurately, then writes (b + m) × x, charging the flat fee on every unit.',
    pinpointExplanation: text(
      'Putting the one-time fee inside the parentheses charges that flat fee on every single unit.',
      '把固定费放进括号里一起乘以数量，等于每增加一个单位都重收一次固定费。'
    ),
    stepBroken: 'write_rule',
    stepsIntact: ['read_quantities'],
    microCheck: {
      prompt: text('With a $7 setup fee plus $3 per shirt, how many times do you pay $7 for 4 shirts?', '7 美元开版费加每件 3 美元，买 4 件时 7 美元要付几次？'),
      expected: text('Once ($7 + 3 × 4 = $19, not 10 × 4 = $40).', '只付 1 次（7 + 3 × 4 = 19 美元，不是 10 × 4 = 40）。'),
    },
    altCounterexample: text(
      'If a delivery app charges a $5 delivery fee plus $4 per taco, ordering 3 tacos costs $5 + $12 = $17—the driver does not charge three delivery fees.',
      '外卖配送费 5 美元、每个玉米饼 4 美元，点 3 个一共 5 + 12 = 17 美元——骑手不会收三次配送费。'
    ),
    altGuidingQuestion: text(
      'Which dollar amount repeats for every new unit, and which one stays outside the multiplication?',
      '哪一笔钱会随数量重复出现，哪一笔钱只付一次、必须留在乘法外面？'
    ),
  },
  alg1_rate_fixed_fee_swapped: {
    misconceptionId: 'alg1_rate_fixed_fee_swapped',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_write_rule',
    skillId: 1,
    bilingualLabel: text('Fixed fee and per-unit rate swapped', '固定费与单价对调'),
    distractorRule: 'Uses linear structure a + b × x, but attaches x to the flat fee (m + b × x).',
    pinpointExplanation: text(
      'You built the right linear shape, but attached the variable to the one-time fee instead of the per-unit rate.',
      '线性结构是对的，但把变量乘到了固定费上，把固定费和每单位单价对调了。'
    ),
    stepBroken: 'write_rule',
    stepsIntact: ['read_quantities'],
    microCheck: {
      prompt: text('For "$8 unlock fee plus $2 per hour," which number gets multiplied by h?', '“8 美元开锁费加每小时 2 美元”，哪个数要乘以 h？'),
      expected: text('2 (the hourly rate): 8 + 2 × h.', '2（每小时单价）：8 + 2 × h。'),
    },
    altCounterexample: text(
      'Test h = 2 hours on "$8 unlock + $2/hr": the real bill is $8 + $4 = $12, whereas 2 + 8×2 gives $18.',
      '把 h = 2 小时代入“8 美元开锁 + 每小时 2 美元”：真实账单是 8 + 4 = 12 美元，而 2 + 8×2 会算出 18 美元。'
    ),
    altGuidingQuestion: text(
      'If the quantity is 0, which number should still be on the bill by itself?',
      '如果数量是 0，账单上单独留下来的应该是哪一个数字？'
    ),
  },
  alg1_budget_round_up_over_limit: {
    misconceptionId: 'alg1_budget_round_up_over_limit',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_check_budget',
    skillId: 2,
    bilingualLabel: text('Rounded up remainder over budget', '有余数时向上取整超出预算'),
    distractorRule: 'Deducts fixed fee (B - b), divides by m, and rounds UP, exceeding budget B.',
    pinpointExplanation: text(
      'Rounding up adds one more unit than your remaining dollars can cover, pushing the total past the budget.',
      '把余数向上取整会多买一个单位，导致总价超过预算上限。'
    ),
    stepBroken: 'compute',
    stepsIntact: ['read_quantities', 'write_rule'],
    microCheck: {
      prompt: text('You have $11 left for $3 tickets (11 ÷ 3 = 3.67). Can you afford 3 or 4 tickets?', '还剩 11 美元买 3 美元一张的票（11 ÷ 3 = 3.67），最多能买 3 张还是 4 张？'),
      expected: text('3 tickets (4 tickets cost $12, over budget).', '3 张（4 张要 12 美元，超预算了）。'),
    },
    altCounterexample: text(
      'With $10 left at a $4 snack stand, $10 ÷ $4 = 2.5 snacks—the cashier will not hand you 3 snacks for $10.',
      '口袋剩 10 美元、每份小吃 4 美元，10 ÷ 4 = 2.5——收银员不会让你用 10 美元拿走 3 份。'
    ),
    altGuidingQuestion: text(
      'Plug your chosen count back into the cost rule: is the total less than or equal to the budget?',
      '把你选的数量代回总价公式：算出来的总费用有没有超过预算？'
    ),
  },
  alg1_budget_forgot_fixed_fee: {
    misconceptionId: 'alg1_budget_forgot_fixed_fee',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_check_budget',
    skillId: 2,
    bilingualLabel: text('Divided total budget without deducting fixed fee', '没先扣固定费就直接除'),
    distractorRule: 'Computes floor(B / m) without subtracting one-time fee b first.',
    pinpointExplanation: text(
      'Dividing the full budget by the per-unit rate skips paying the mandatory one-time fee first.',
      '直接拿总预算除以单价，漏掉了必须先扣掉的一次性固定费。'
    ),
    stepBroken: 'write_rule',
    stepsIntact: ['read_quantities'],
    microCheck: {
      prompt: text('Budget is $20, entry fee is $5, rides are $3 each. How much money is left for rides after entry?', '预算 20 美元，入场费 5 美元，每个项目 3 美元。入场后还剩多少钱玩项目？'),
      expected: text('$15 (20 - 5), which pays for 5 rides.', '还剩 15 美元（20 - 5），够玩 5 个项目。'),
    },
    altCounterexample: text(
      'If you walk into a bowling alley with $25 and shoe rental is $7, you only have $18 left for games—not all $25.',
      '带 25 美元去保龄球馆、租鞋要 7 美元，真正能用来打球的钱只有 18 美元，不是 25 美元。'
    ),
    altGuidingQuestion: text(
      'After paying the one-time fee at the door, how many dollars actually remain for the per-unit rate?',
      '进门先把一次性固定费付掉之后，真正剩下可以按单价花的钱是多少？'
    ),
  },
  alg1_budget_undercount_leftover: {
    misconceptionId: 'alg1_budget_undercount_leftover',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_check_budget',
    skillId: 2,
    bilingualLabel: text('Stopped short with enough left for one more', '少算一次（余款还够再买一次）'),
    distractorRule: 'Deducts fixed fee but stops 1 unit short when leftover dollars still cover another unit.',
    pinpointExplanation: text(
      'That count stays under budget, but your leftover money is still enough to afford one more full unit.',
      '这个数量虽然没超预算，但剩下的钱还足够再多买 1 个完整单位。'
    ),
    stepBroken: 'compute',
    stepsIntact: ['read_quantities', 'write_rule'],
    microCheck: {
      prompt: text('After buying 3 passes you have $5 left and each pass costs $4. Can you buy 1 more?', '买了 3 张后还剩 5 美元，每张 4 美元，还能再买 1 张吗？'),
      expected: text('Yes—4 passes still fit within the budget.', '可以，买 4 张依然在预算内。'),
    },
    altCounterexample: text(
      'If you have $14 left for $4 notebooks, buying 2 leaves $6 in your pocket—still enough for a 3rd notebook.',
      '剩 14 美元买 4 美元的本子，只买 2 本口袋还剩 6 美元，明明还够买第 3 本。'
    ),
    altGuidingQuestion: text(
      'Subtract your total cost from the budget: is the leftover cash at least as large as one unit price?',
      '用预算减去你算出的总价：剩下的钱还够不够再付一次单价？'
    ),
  },
  alg1_compare_fixed_diff_as_answer: {
    misconceptionId: 'alg1_compare_fixed_diff_as_answer',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_compare_plans',
    skillId: 3,
    bilingualLabel: text('Used starting-fee gap as break-even count', '把起步差额直接当成同价次数'),
    distractorRule: 'Computes upfront fee gap |b2 - b1| without dividing by per-unit savings |m1 - m2|.',
    pinpointExplanation: text(
      'That number is the dollar gap in starting fees, not the number of units needed to earn that gap back.',
      '这个数字是两个方案起步固定费的美元差额，还没除以每次省下的单价差。'
    ),
    stepBroken: 'compare',
    stepsIntact: ['read_quantities', 'write_rule'],
    microCheck: {
      prompt: text('Plan B costs $12 more upfront but saves $3 per visit. How many visits earn back $12?', '方案 B 起步贵 12 美元，但每次省 3 美元，几次能省回 12 美元？'),
      expected: text('12 ÷ 3 = 4 visits (not 12).', '12 ÷ 3 = 4 次（不是 12 次）。'),
    },
    altCounterexample: text(
      'Paying $10 for a discount card that saves $2 per coffee breaks even in 5 coffees, not 10 coffees.',
      '花 10 美元买会员卡、每杯咖啡省 2 美元，喝 5 杯就回本了，不需要喝 10 杯。'
    ),
    altGuidingQuestion: text(
      'How many dollars do you save on each single unit, and how many of those savings add up to the upfront gap?',
      '每多用 1 个单位能省下几美元？需要省几次才能补平起步差价？'
    ),
  },
  alg1_compare_rate_or_off_by_one: {
    misconceptionId: 'alg1_compare_rate_or_off_by_one',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_compare_plans',
    skillId: 3,
    bilingualLabel: text('Break-even count off by one or confused with rate gap', '同价次数算偏（未代入两边验算）'),
    distractorRule: 'Miscomputes |b2 - b1| / |m1 - m2| by ±1 or stops at |m1 - m2| without checking both totals.',
    pinpointExplanation: text(
      'Plugging this count into both plans gives two different totals—the break-even count must make both plans equal.',
      '把这个次数分别代入两个方案，两边总价并不相等——同价点必须让两边算出同一个金额。'
    ),
    stepBroken: 'compare',
    stepsIntact: ['read_quantities', 'write_rule'],
    microCheck: {
      prompt: text('Plan A: 5×n, Plan B: 6 + 3×n. Check n = 3: do both plans give the same total?', '方案 A：5×n，方案 B：6 + 3×n。代入 n = 3，两边总价一样吗？'),
      expected: text('Yes: 5×3 = $15 and 6 + 3×3 = $15.', '一样：5×3 = 15 美元，6 + 3×3 = 15 美元。'),
    },
    altCounterexample: text(
      'If Plan A is $6×n and Plan B is $8 + $4×n, testing n = 5 gives $30 vs. $28—only n = 4 makes both equal $24.',
      '方案 A 是 6×n、方案 B 是 8 + 4×n，试 n = 5 会得到 30 和 28 美元，只有 n = 4 时两边都是 24 美元。'
    ),
    altGuidingQuestion: text(
      'Plug your answer into Plan A and Plan B separately—do both sides produce the exact same dollar total?',
      '把你的答案分别代入方案 A 和方案 B：两边算出来的总价完全一样吗？'
    ),
  },
  alg1_order_of_operations_left_to_right: {
    misconceptionId: 'alg1_order_of_operations_left_to_right',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_order_of_operations',
    skillId: 0,
    bilingualLabel: text('Added before multiplying (left-to-right)', '从左到右先加后乘'),
    distractorRule: 'Evaluates a + b × c as (a + b) × c instead of a + (b × c).',
    pinpointExplanation: text(
      'Adding before multiplying turns a + b × c into (a + b) × c. Multiply the rate term first, then add the fixed fee.',
      '从左到右先算加法会把 a + b × c 算成 (a + b) × c。应先算乘法，再加上固定项。'
    ),
    stepBroken: 'compute',
    stepsIntact: ['read_quantities', 'write_rule'],
    microCheck: {
      prompt: text('In 4 + 3 × 2, which operation comes first?', '在 4 + 3 × 2 中，哪一步运算先算？'),
      expected: text('3 × 2 = 6 first, then 4 + 6 = 10.', '先算 3 × 2 = 6，再算 4 + 6 = 10。'),
    },
    altCounterexample: text(
      'A $5 entry fee plus 2 rides at $3 each is $5 + $6 = $11, never ($5 + $3) × 2 = $16.',
      '5 美元门票加 2 次每次 3 美元的项目是 5 + 6 = 11 美元，绝不是 (5 + 3) × 2 = 16 美元。'
    ),
    altGuidingQuestion: text(
      'Which two numbers are joined by the multiplication sign so they must be computed before adding?',
      '哪两个数字被乘号连在一起，必须先算出乘积再做加法？'
    ),
  },
  alg1_fixed_fee_grows_with_qty: {
    misconceptionId: 'alg1_fixed_fee_grows_with_qty',
    subject: 'algebra-1',
    conceptNodeId: 'alg1_linear_rate_concept',
    skillId: 1,
    bilingualLabel: text('Treated one-time fee as growing with quantity', '把一次性固定费当成随数量增长'),
    distractorRule: 'Assumes adding 1 more unit increases the bill by b + m instead of just m.',
    pinpointExplanation: text(
      'Adding one more unit only adds one more per-unit charge (m); the one-time fee was already paid once at the start.',
      '每多增加 1 个单位，总价只增加一个单价（m）；一次性固定费一开始已经付过，不会再加一次。'
    ),
    stepBroken: 'write_rule',
    stepsIntact: ['read_quantities'],
    microCheck: {
      prompt: text('A bike costs $6 to unlock plus $2/hour. How much more is a 4-hour ride than a 3-hour ride?', '单车开锁 6 美元、每小时 2 美元。骑 4 小时比骑 3 小时多花多少？'),
      expected: text('$2 more (only 1 extra hour; the $6 unlock fee does not repeat).', '多花 2 美元（只多了 1 小时，6 美元开锁费不重复收）。'),
    },
    altCounterexample: text(
      'Going from 2 hours to 3 hours at a skate rink ($10 entry + $3/hr) goes from $16 to $19—a jump of $3, not $13.',
      '滑冰场门票 10 美元、每小时 3 美元，从 2 小时变成 3 小时是从 16 美元变成 19 美元——只多 3 美元，不是 13 美元。'
    ),
    altGuidingQuestion: text(
      'When you add 1 more unit, do you pay the entry fee a second time or only the per-unit rate?',
      '多加 1 个单位时，入场固定费会再收第二次，还是只多付一次单价？'
    ),
  },
  alg1_sign_not_flipped_across_equals: {
    misconceptionId: 'alg1_sign_not_flipped_across_equals',
    subject: 'algebra-1',
    unitSlug: 'solving-linear-equations',
    conceptNodeId: 'alg1_solving_equations',
    skillId: 4,
    bilingualLabel: text('Sign not flipped across equals', '移项忘记变号'),
    distractorRule: 'Adds the constant to the other side instead of subtracting (or vice versa).',
    pinpointExplanation: text(
      'To undo +b on the left side, subtract b from BOTH sides — moving a term across "=" reverses its sign.',
      '要消掉左边的 +b，必须等式两边同时减去 b——跨过等号移项时正负号必须反过来。'
    ),
    stepBroken: text('Undoing the constant term on both sides', '在等式两边做常数项的逆运算'),
    stepsIntact: [text('Identified the variable term to isolate', '已识别要孤立的变量项')],
    microCheck: {
      prompt: text('In x + 7 = 15, what is the first operation on both sides?', '在 x + 7 = 15 中，两边第一步应该做什么运算？'),
      expected: text('Subtract 7 from both sides -> x = 8', '两边同时减 7 -> x = 8'),
    },
  },
  alg1_distribution_second_term_missed: {
    misconceptionId: 'alg1_distribution_second_term_missed',
    subject: 'algebra-1',
    unitSlug: 'solving-linear-equations',
    conceptNodeId: 'alg1_solving_equations',
    skillId: 4,
    bilingualLabel: text('Distribution missed second term', '分配律漏乘括号第二项'),
    distractorRule: 'Expands a(x + c) as ax + c instead of ax + ac.',
    pinpointExplanation: text(
      'The outside multiplier must multiply EVERY term inside the parentheses: a(x + c) = ax + ac, not ax + c.',
      '括号外面的系数必须乘进括号里的每一项：a(x + c) = ax + ac，不能只乘 x 而漏掉 c。'
    ),
    stepBroken: text('Distributing the factor across all terms inside parentheses', '将括号外的系数分配到括号内每一项'),
    stepsIntact: [text('Multiplied the outside factor by the variable term', '已把括号外系数乘到变量项')],
    microCheck: {
      prompt: text('Expand 3(x + 4). What is the constant term?', '展开 3(x + 4)，常数项是多少？'),
      expected: text('3 × 4 = 12, so 3x + 12', '3 × 4 = 12，所以是 3x + 12'),
    },
  },
  alg1_divided_only_one_term: {
    misconceptionId: 'alg1_divided_only_one_term',
    subject: 'algebra-1',
    unitSlug: 'solving-linear-equations',
    conceptNodeId: 'alg1_solving_equations',
    skillId: 4,
    bilingualLabel: text('Divided only one term by coefficient', '两边同除系数时漏除常数项'),
    distractorRule: 'Divides ax and RHS by a while leaving +b untouched.',
    pinpointExplanation: text(
      'Either subtract the constant first before dividing, or divide EVERY term on both sides by the coefficient.',
      '要么先减掉常数项再除以系数，要么把等式两边的每一项都一起除以系数。'
    ),
    stepBroken: text('Isolating the variable term before dividing by the coefficient', '先孤立变量项再同除系数'),
    stepsIntact: [text('Recognized the coefficient multiplying x', '已识别 x 前面的系数')],
    microCheck: {
      prompt: text('In 2x + 6 = 14, if you divide everything by 2 first, what do you get?', '在 2x + 6 = 14 中，如果先整体除以 2 会得到什么？'),
      expected: text('x + 3 = 7, so x = 4', 'x + 3 = 7，所以 x = 4'),
    },
  },
  alg1_slope_run_over_rise: {
    misconceptionId: 'alg1_slope_run_over_rise',
    subject: 'algebra-1',
    unitSlug: 'slope-and-intercepts',
    conceptNodeId: 'alg1_slope_intercepts',
    skillId: 5,
    bilingualLabel: text('Slope inverted (run over rise)', '斜率颠倒成 Δx / Δy'),
    distractorRule: 'Computes (x2 - x1) / (y2 - y1) instead of (y2 - y1) / (x2 - x1).',
    pinpointExplanation: text(
      'Slope is always vertical rise divided by horizontal run: (y₂ - y₁) / (x₂ - x₁). Put y-change on top.',
      '斜率永远是“纵变除以横变”：(y₂ - y₁) / (x₂ - x₁)，y 的变化必须在分子。'
    ),
    stepBroken: text('Placing Δy in the numerator and Δx in the denominator', '把 Δy 放分子、Δx 放分母'),
    stepsIntact: [text('Computed both coordinate differences accurately', '已正确算出坐标差值')],
    microCheck: {
      prompt: text('From (1, 2) to (3, 10), what is Δy and what is Δx?', '从 (1, 2) 到 (3, 10)，Δy 和 Δx 分别是多少？'),
      expected: text('Δy = 8, Δx = 2, so slope = 8/2 = 4', 'Δy = 8，Δx = 2，所以斜率 = 8/2 = 4'),
    },
  },
  alg1_slope_sign_order_swapped: {
    misconceptionId: 'alg1_slope_sign_order_swapped',
    subject: 'algebra-1',
    unitSlug: 'slope-and-intercepts',
    conceptNodeId: 'alg1_slope_intercepts',
    skillId: 5,
    bilingualLabel: text('Swapped point order in slope formula', '斜率公式分子分母减法顺序不一致'),
    distractorRule: 'Uses (y2 - y1) / (x1 - x2), flipping the sign of the slope.',
    pinpointExplanation: text(
      'Start from the SAME point in both numerator and denominator: if the top is y₂ - y₁, the bottom must be x₂ - x₁.',
      '分子和分母必须从同一个点开始减：如果分子是 y₂ - y₁，分母就必须是 x₂ - x₁。'
    ),
    stepBroken: text('Matching subtraction order between numerator and denominator', '保持分子与分母的相减顺序一致'),
    stepsIntact: [text('Put y-difference over x-difference', '已将 y 差放分子、x 差放分母')],
    microCheck: {
      prompt: text('If a line rises as x increases from left to right, is the slope positive or negative?', '直线从左往右上升时，斜率是正还是负？'),
      expected: text('Positive', '正数'),
    },
  },
  alg1_slope_intercept_swapped: {
    misconceptionId: 'alg1_slope_intercept_swapped',
    subject: 'algebra-1',
    unitSlug: 'slope-and-intercepts',
    conceptNodeId: 'alg1_slope_intercepts',
    skillId: 5,
    bilingualLabel: text('Swapped slope and y-intercept', '把斜率 m 和截距 b 对调'),
    distractorRule: 'Reads b as the slope and m as the y-intercept in y = mx + b.',
    pinpointExplanation: text(
      'In y = mx + b, the number multiplying x is the slope m (rate of change), and the standalone constant b is the y-intercept (value when x = 0).',
      '在 y = mx + b 中，乘在 x 前面的 m 是斜率（变化率），单独的常数 b 才是 y 截距（x = 0 时的值）。'
    ),
    stepBroken: text('Distinguishing the coefficient of x from the constant term', '区分 x 的系数与常数项'),
    stepsIntact: [text('Read both numerical parameters from the equation', '已读出方程中的两个数值参数')],
    microCheck: {
      prompt: text('In y = 3x + 7, what is y when x = 0?', '在 y = 3x + 7 中，当 x = 0 时 y 是多少？'),
      expected: text('y = 7 (that is the y-intercept b)', 'y = 7（这就是 y 截距 b）'),
    },
  },
  alg1_system_solved_only_one_var: {
    misconceptionId: 'alg1_system_solved_only_one_var',
    subject: 'algebra-1',
    unitSlug: 'systems-of-equations',
    conceptNodeId: 'alg1_systems_equations',
    skillId: 6,
    bilingualLabel: text('Stopped after solving only one variable', '方程组只解出一个未知数就停下'),
    distractorRule: 'Finds x correctly but forgets to substitute back to compute y (or uses x for both).',
    pinpointExplanation: text(
      'Finding x is only half the solution — plug x back into either original equation to get the matching y for the ordered pair (x, y).',
      '算出 x 只完成了一半——把 x 代回任意一条原方程，算出对应的 y 才是完整解 (x, y)。'
    ),
    stepBroken: text('Back-substituting to find the second coordinate', '代回原方程求出第二个未知数'),
    stepsIntact: [text('Eliminated one variable and solved for x', '已成功消元并解出 x')],
    microCheck: {
      prompt: text('If x = 4 and x + y = 10, what is the full ordered pair (x, y)?', '如果 x = 4 且 x + y = 10，完整解 (x, y) 是什么？'),
      expected: text('(4, 6)', '(4, 6)'),
    },
  },
  alg1_elimination_sign_error: {
    misconceptionId: 'alg1_elimination_sign_error',
    subject: 'algebra-1',
    unitSlug: 'systems-of-equations',
    conceptNodeId: 'alg1_systems_equations',
    skillId: 6,
    bilingualLabel: text('Elimination sign error when combining equations', '加减消元时正负号出错'),
    distractorRule: 'Adds instead of subtracts matching-sign terms, or forgets to subtract the right-hand constant.',
    pinpointExplanation: text(
      'Opposite signs (+y and -y) cancel when you ADD equations; same signs (+y and +y) cancel when you SUBTRACT every term — including the right-hand side.',
      '异号项（+y 和 -y）相加消元；同号项（+y 和 +y）相减消元，而且等号右边的常数也必须一起相减。'
    ),
    stepBroken: text('Applying addition or subtraction consistently across every term', '对等式两边每一项一致地做加减消元'),
    stepsIntact: [text('Aligned like terms vertically', '已把同类项对齐')],
    microCheck: {
      prompt: text('To cancel +y and -y in two equations, should you add or subtract the equations?', '两条方程里分别是 +y 和 -y，应该相加还是相减来消元？'),
      expected: text('Add the equations (+y + (-y) = 0)', '相加（+y + (-y) = 0）'),
    },
  },
  alg1_substitution_into_same_eq: {
    misconceptionId: 'alg1_substitution_into_same_eq',
    subject: 'algebra-1',
    unitSlug: 'systems-of-equations',
    conceptNodeId: 'alg1_systems_equations',
    skillId: 6,
    bilingualLabel: text('Substituted back into the same equation', '代入法代回同一条原方程'),
    distractorRule: 'Substitutes an expression derived from Equation 1 back into Equation 1 instead of Equation 2.',
    pinpointExplanation: text(
      'Substituting into the same equation always collapses to 0 = 0. Always plug the expression from Equation 1 into Equation 2.',
      '代回同一条方程一定会化简成 0 = 0。一定要把从方程 1 变形出的表达式代入方程 2。'
    ),
    stepBroken: text('Substituting into the second (unused) equation', '代入另一条尚未使用的方程'),
    stepsIntact: [text('Isolated one variable cleanly in Equation 1', '已从方程 1 清晰解出一个变量')],
    microCheck: {
      prompt: text('If you isolate y from Equation 1, which equation do you substitute y into?', '如果从方程 1 解出 y，下一步要代进哪条方程？'),
      expected: text('Equation 2', '方程 2'),
    },
  },
  alg1_inequality_forgot_negative_flip: {
    misconceptionId: 'alg1_inequality_forgot_negative_flip',
    subject: 'algebra-1',
    unitSlug: 'linear-inequalities',
    conceptNodeId: 'alg1_linear_inequalities',
    skillId: 7,
    bilingualLabel: text('Forgot to flip inequality sign on negative division', '同除负数时忘记翻转不等号'),
    distractorRule: 'Divides both sides of -ax > c by -a without reversing > to <.',
    pinpointExplanation: text(
      'Multiplying or dividing both sides of an inequality by a NEGATIVE number reverses the direction of the inequality sign (e.g., > becomes <).',
      '不等式两边同时乘以或除以一个负数时，不等号方向必须翻转（例如 > 变成 <）。'
    ),
    stepBroken: text('Reversing the inequality direction when dividing by a negative', '除以负数时翻转不等号方向'),
    stepsIntact: [text('Divided the boundary number accurately', '已正确算出边界数值')],
    microCheck: {
      prompt: text('Solve -2x > 6. Does x = -4 make -2(-4) > 6 true?', '解 -2x > 6：把 x = -4 代入 -2(-4) > 6 成立吗？'),
      expected: text('Yes, 8 > 6 is true, so x < -3 (sign flipped!)', '成立，8 > 6，所以是 x < -3（不等号翻转！）'),
    },
  },
  alg1_inequality_strict_vs_inclusive: {
    misconceptionId: 'alg1_inequality_strict_vs_inclusive',
    subject: 'algebra-1',
    unitSlug: 'linear-inequalities',
    conceptNodeId: 'alg1_linear_inequalities',
    skillId: 7,
    bilingualLabel: text('Confused strict (<, >) with inclusive (≤, ≥)', '混淆严格不等号（<, >）与含等号（≤, ≥）'),
    distractorRule: 'Uses > instead of ≥ for "at least" or < instead of ≤ for "at most".',
    pinpointExplanation: text(
      '"At least" (≥) and "at most" (≤) INCLUDE the boundary value; "more than" (>) and "fewer than" (<) EXCLUDE it.',
      '“至少(≥)”和“最多(≤)”包含边界值本身；“多于(>)”和“少于(<)”不包含边界值。'
    ),
    stepBroken: text('Checking whether the exact boundary value satisfies the condition', '检验边界值本身是否满足条件'),
    stepsIntact: [text('Found the correct boundary number and direction', '已找对边界数值与方向')],
    microCheck: {
      prompt: text('If a bag can hold at most 15 lb, is exactly 15 lb allowed?', '如果包最多装 15 磅，刚好 15 磅允许吗？'),
      expected: text('Yes -> w ≤ 15', '允许 -> w ≤ 15'),
    },
  },
  alg1_inequality_boundary_wrong_side: {
    misconceptionId: 'alg1_inequality_boundary_wrong_side',
    subject: 'algebra-1',
    unitSlug: 'linear-inequalities',
    conceptNodeId: 'alg1_linear_inequalities',
    skillId: 7,
    bilingualLabel: text('Shaded or chose wrong side of inequality boundary', '选错不等式边界的解区间方向'),
    distractorRule: 'Solves the boundary correctly but picks the opposite ray without testing a sample point.',
    pinpointExplanation: text(
      'Always test an easy number (like x = 0) in the original inequality to confirm which side of the boundary belongs to the solution.',
      '把一个简单测试数（例如 x = 0）代回原不等式，立刻就能确认解在边界的哪一侧。'
    ),
    stepBroken: text('Verifying the solution ray with a test point', '用测试点验证解区间方向'),
    stepsIntact: [text('Calculated the boundary value accurately', '已正确算出边界值')],
    microCheck: {
      prompt: text('For x - 3 > 5, does x = 0 work or does x = 10 work?', '对于 x - 3 > 5，是 x = 0 成立还是 x = 10 成立？'),
      expected: text('x = 10 works (7 > 5), so x > 8', 'x = 10 成立（7 > 5），所以是 x > 8'),
    },
  },
});

const SCENARIOS = [
  { nameEn: 'scooter rental', nameZh: '滑板车租赁', feeEn: 'unlock fee', feeZh: '开锁费', unitEn: 'hour', unitsEn: 'hours', unitZh: '小时', varName: 'h' },
  { nameEn: 'skating rink', nameZh: '滑冰场', feeEn: 'entry fee', feeZh: '入场费', unitEn: 'hour', unitsEn: 'hours', unitZh: '小时', varName: 'h' },
  { nameEn: 'print shop', nameZh: '打印店', feeEn: 'setup fee', feeZh: '开版费', unitEn: 'poster', unitsEn: 'posters', unitZh: '张海报', varName: 'n' },
  { nameEn: 'kayak dock', nameZh: '皮划艇码头', feeEn: 'launch fee', feeZh: '下水费', unitEn: 'hour', unitsEn: 'hours', unitZh: '小时', varName: 'h' },
  { nameEn: 'bowling alley', nameZh: '保龄球馆', feeEn: 'shoe rental fee', feeZh: '租鞋费', unitEn: 'game', unitsEn: 'games', unitZh: '局', varName: 'g' },
  { nameEn: 'maker lab', nameZh: '创客工坊', feeEn: 'bench fee', feeZh: '工位费', unitEn: 'kit', unitsEn: 'kits', unitZh: '套材料', varName: 'k' },
];

const BILLING_SCENARIOS = [
  { itemEn: 'study room', itemZh: '自习室', unitEn: 'hours', unitZh: '小时', basisAEn: 'booked', basisAZh: '预订', basisBEn: 'used', basisBZh: '实际使用' },
  { itemEn: 'music studio', itemZh: '录音棚', unitEn: 'hours', unitZh: '小时', basisAEn: 'reserved', basisAZh: '预约', basisBEn: 'recorded', basisBZh: '实际录制' },
  { itemEn: 'workshop table', itemZh: '手工课座位', unitEn: 'seats', unitZh: '个座位', basisAEn: 'reserved', basisAZh: '预订', basisBEn: 'filled', basisBZh: '实际到场' },
  { itemEn: 'bowling lanes', itemZh: '保龄球道', unitEn: 'lanes', unitZh: '条球道', basisAEn: 'booked', basisAZh: '预订', basisBEn: 'played', basisBZh: '实际使用' },
];

function finalizeGeneratedItem({
  templateId,
  seed,
  skillId,
  conceptNodeId,
  prompt,
  entries,
  primaryMisconceptionId,
  rng,
}) {
  // Verify every choice label is strictly distinct (EN & ZH)
  const seenEn = new Set();
  for (const e of entries) {
    if (seenEn.has(e.label.en)) {
      throw new Error(`Duplicate choice generated for ${templateId} (seed=${seed}): ${e.label.en}`);
    }
    seenEn.add(e.label.en);
  }
  const shuffled = shuffleWithRng(rng, entries);
  const key = shuffled.findIndex((e) => e.isCorrect);
  const choices = shuffled.map((e) => e.label);
  const misconceptions = shuffled.map((e) => (e.isCorrect ? null : e.misconceptionId));
  const help = shuffled.map((e) => (e.isCorrect ? text('', '') : e.help));
  const rule = MISCONCEPTION_RULES[primaryMisconceptionId] || MISCONCEPTION_RULES[misconceptions.find(Boolean)];
  const videoAnchor = getVideoAnchor(rule.misconceptionId);

  return {
    id: `${templateId}_${hashSeed(seed).toString(36)}`,
    templateId,
    seed: String(seed),
    subject: 'algebra-1',
    conceptNodeId,
    skillId,
    prompt,
    choices,
    key,
    misconceptions,
    help,
    pinpointExplanation: rule.pinpointExplanation,
    stepBroken: rule.stepBroken,
    stepsIntact: rule.stepsIntact,
    microCheck: rule.microCheck,
    ...(videoAnchor ? { videoAnchor } : {}),
  };
}

const ITEM_TEMPLATES = Object.freeze({
  read_quantities: {
    id: 'read_quantities',
    skillId: 0,
    conceptNodeId: 'alg1_read_quantities',
    misconceptions: ['alg1_rate_as_quantity', 'alg1_fixed_fee_as_quantity', 'alg1_total_cost_as_quantity'],
    generate(rng, seed) {
      const sc = pick(rng, SCENARIOS);
      const m = randInt(rng, 2, 6);
      let b = randInt(rng, 5, 14);
      while (b === m) b += 1;
      let x = randInt(rng, 2, 7);
      while (x === m || x === b || m * x === b || m * x === m || m * x === x) x += 1;
      const total = m * x;
      const prompt = text(
        `A ${sc.nameEn} charges a $${b} ${sc.feeEn} plus $${m} per ${sc.unitEn}. Maya pays for ${x} ${sc.unitsEn}. Which value is the quantity (${sc.unitsEn})?`,
        `${sc.nameZh}收取 ${b} 美元${sc.feeZh}，另加每${sc.unitZh} ${m} 美元。Maya 购买了 ${x} ${sc.unitZh}。哪个数值表示数量（${sc.unitZh}）？`
      );
      const entries = [
        { isCorrect: true, label: text(`${x} ${sc.unitsEn}`, `${x} ${sc.unitZh}`), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text(`${m} ${sc.unitsEn}`, `${m} ${sc.unitZh}`),
          misconceptionId: 'alg1_rate_as_quantity',
          help: text(`$${m} is the rate per ${sc.unitEn}, not the quantity.`, `${m} 美元是每${sc.unitZh}的单价，不是数量。`),
        },
        {
          isCorrect: false,
          label: text(`${b} ${sc.unitsEn}`, `${b} ${sc.unitZh}`),
          misconceptionId: 'alg1_fixed_fee_as_quantity',
          help: text(`$${b} is the one-time ${sc.feeEn} in dollars, not ${sc.unitsEn}.`, `${b} 美元是一次性${sc.feeZh}，不是${sc.unitZh}。`),
        },
        {
          isCorrect: false,
          label: text(`${total} ${sc.unitsEn}`, `${total} ${sc.unitZh}`),
          misconceptionId: 'alg1_total_cost_as_quantity',
          help: text(`${m} × ${x} = $${total} is a dollar cost, not ${sc.unitsEn}.`, `${m} × ${x} = ${total} 是费用（美元），不是${sc.unitZh}。`),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'read_quantities',
        seed,
        skillId: 0,
        conceptNodeId: 'alg1_read_quantities',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_rate_as_quantity',
        rng,
      });
    },
  },

  read_quantities_billing_basis: {
    id: 'read_quantities_billing_basis',
    skillId: 0,
    conceptNodeId: 'alg1_read_quantities',
    misconceptions: ['alg1_billing_basis_mismatch', 'alg1_rate_as_quantity'],
    generate(rng, seed) {
      const sc = pick(rng, BILLING_SCENARIOS);
      const m = randInt(rng, 3, 8);
      let billed = randInt(rng, 4, 9);
      while (billed === m) billed += 1;
      let unbilled = randInt(rng, 2, billed - 1);
      if (unbilled === m) unbilled = billed + 2;
      const billFirst = rng() > 0.5;
      const billedLabelEn = billFirst ? sc.basisAEn : sc.basisBEn;
      const billedLabelZh = billFirst ? sc.basisAZh : sc.basisBZh;
      const unbilledLabelEn = billFirst ? sc.basisBEn : sc.basisAEn;
      const unbilledLabelZh = billFirst ? sc.basisBZh : sc.basisAZh;

      const prompt = text(
        `A ${sc.itemEn} charges $${m} per ${billedLabelEn} unit. A group has ${billed} ${billedLabelEn} ${sc.unitEn} and ${unbilled} ${unbilledLabelEn} ${sc.unitEn}. Which count goes into the bill?`,
        `${sc.itemZh}按“${billedLabelZh}”每单位 ${m} 美元收费。某组有 ${billed} ${sc.unitZh}（${billedLabelZh}）和 ${unbilled} ${sc.unitZh}（${unbilledLabelZh}）。账单应按哪个数计算？`
      );
      const entries = [
        { isCorrect: true, label: text(`${billed} ${sc.unitEn}`, `${billed} ${sc.unitZh}`), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text(`${unbilled} ${sc.unitEn}`, `${unbilled} ${sc.unitZh}`),
          misconceptionId: 'alg1_billing_basis_mismatch',
          help: text(`${unbilled} is the ${unbilledLabelEn} count, but the rule bills per ${billedLabelEn} count.`, `${unbilled} 是${unbilledLabelZh}的数量，但规则按${billedLabelZh}收费。`),
        },
        {
          isCorrect: false,
          label: text(`${m} ${sc.unitEn}`, `${m} ${sc.unitZh}`),
          misconceptionId: 'alg1_rate_as_quantity',
          help: text(`$${m} is the dollar rate per unit, not a count of ${sc.unitEn}.`, `${m} 美元是单价，不是${sc.unitZh}数。`),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'read_quantities_billing_basis',
        seed,
        skillId: 0,
        conceptNodeId: 'alg1_read_quantities',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_billing_basis_mismatch',
        rng,
      });
    },
  },

  write_rule: {
    id: 'write_rule',
    skillId: 1,
    conceptNodeId: 'alg1_write_rule',
    misconceptions: ['alg1_fixed_fee_multiplied', 'alg1_rate_fixed_fee_swapped'],
    generate(rng, seed) {
      const sc = pick(rng, SCENARIOS);
      const b = randInt(rng, 5, 14);
      let m = randInt(rng, 2, 7);
      while (m === b) m += 1;
      const v = sc.varName;
      const prompt = text(
        `A ${sc.nameEn} charges a one-time $${b} ${sc.feeEn} plus $${m} per ${sc.unitEn}. Which rule gives the total cost for ${v} ${sc.unitsEn}?`,
        `${sc.nameZh}收取一次性 ${b} 美元${sc.feeZh}，另加每${sc.unitZh} ${m} 美元。哪个式子表示 ${v} ${sc.unitZh}的总费用？`
      );
      const entries = [
        { isCorrect: true, label: text(`${b} + ${m} × ${v}`, `${b} + ${m} × ${v}`), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text(`(${b} + ${m}) × ${v}`, `(${b} + ${m}) × ${v}`),
          misconceptionId: 'alg1_fixed_fee_multiplied',
          help: text(`This multiplies the one-time $${b} ${sc.feeEn} by every ${sc.unitEn}.`, `这会把一次性 ${b} 美元${sc.feeZh}每${sc.unitZh}都重收一次。`),
        },
        {
          isCorrect: false,
          label: text(`${m} + ${b} × ${v}`, `${m} + ${b} × ${v}`),
          misconceptionId: 'alg1_rate_fixed_fee_swapped',
          help: text(`This swaps the one-time $${b} fee and the $${m} per-${sc.unitEn} rate.`, `这把一次性 ${b} 美元固定费和每${sc.unitZh} ${m} 美元单价对调了。`),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'write_rule',
        seed,
        skillId: 1,
        conceptNodeId: 'alg1_write_rule',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_rate_fixed_fee_swapped',
        rng,
      });
    },
  },

  check_budget: {
    id: 'check_budget',
    skillId: 2,
    conceptNodeId: 'alg1_check_budget',
    misconceptions: [
      'alg1_budget_round_up_over_limit',
      'alg1_budget_forgot_fixed_fee',
      'alg1_budget_undercount_leftover',
    ],
    generate(rng, seed) {
      const sc = pick(rng, SCENARIOS);
      const m = randInt(rng, 3, 6);
      const b = m * 2 + randInt(rng, 1, m - 1); // guarantees floor(B / m) >= k + 2
      const k = randInt(rng, 3, 7);
      const rem = randInt(rng, 1, m - 1);
      const budget = b + m * k + rem;
      const forgotFixed = Math.floor(budget / m); // >= k + 2, strictly distinct from k+1, k, k-1
      const prompt = text(
        `A ${sc.nameEn} costs $${b} upfront plus $${m} per ${sc.unitEn}. With a $${budget} budget, what is the maximum whole number of ${sc.unitsEn} you can afford?`,
        `${sc.nameZh}固定费 ${b} 美元，另加每${sc.unitZh} ${m} 美元。预算 ${budget} 美元，最多能买多少个完整${sc.unitZh}？`
      );
      const entries = [
        { isCorrect: true, label: text(`${k}`, `${k}`), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text(`${k + 1}`, `${k + 1}`),
          misconceptionId: 'alg1_budget_round_up_over_limit',
          help: text(`${k + 1} costs $${b + m * (k + 1)}, which exceeds the $${budget} budget.`, `${k + 1} 需要 ${b + m * (k + 1)} 美元，超过了 ${budget} 美元预算。`),
        },
        {
          isCorrect: false,
          label: text(`${forgotFixed}`, `${forgotFixed}`),
          misconceptionId: 'alg1_budget_forgot_fixed_fee',
          help: text(`Dividing $${budget} ÷ $${m} skips paying the $${b} upfront fee first.`, `直接拿 ${budget} ÷ ${m} 漏掉了先扣 ${b} 美元固定费。`),
        },
        {
          isCorrect: false,
          label: text(`${k - 1}`, `${k - 1}`),
          misconceptionId: 'alg1_budget_undercount_leftover',
          help: text(`${k - 1} leaves $${budget - (b + m * (k - 1))}—enough to afford 1 more ${sc.unitEn}.`, `买 ${k - 1} 个还剩 ${budget - (b + m * (k - 1))} 美元，还够再买 1 个。`),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'check_budget',
        seed,
        skillId: 2,
        conceptNodeId: 'alg1_check_budget',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_budget_round_up_over_limit',
        rng,
      });
    },
  },

  compare_plans: {
    id: 'compare_plans',
    skillId: 3,
    conceptNodeId: 'alg1_compare_plans',
    misconceptions: ['alg1_compare_fixed_diff_as_answer', 'alg1_compare_rate_or_off_by_one'],
    generate(rng, seed) {
      const sc = pick(rng, SCENARIOS);
      const mDiff = randInt(rng, 2, 4);
      const k = randInt(rng, 3, 6);
      const bDiff = mDiff * k; // >= 6, strictly > k and strictly > k + 1 since mDiff >= 2, k >= 3
      const m2 = randInt(rng, 2, 5);
      const m1 = m2 + mDiff;
      const b1 = 0;
      const b2 = bDiff;
      const offByOne = k + 1;

      const prompt = text(
        `Plan A charges $${m1} per ${sc.unitEn} with no upfront fee. Plan B charges a $${b2} ${sc.feeEn} plus $${m2} per ${sc.unitEn}. At how many ${sc.unitsEn} do both plans cost the same?`,
        `方案 A 无固定费、每${sc.unitZh} ${m1} 美元；方案 B 收 ${b2} 美元${sc.feeZh}加每${sc.unitZh} ${m2} 美元。多少${sc.unitZh}时两方案总价相同？`
      );
      const entries = [
        { isCorrect: true, label: text(`${k}`, `${k}`), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text(`${bDiff}`, `${bDiff}`),
          misconceptionId: 'alg1_compare_fixed_diff_as_answer',
          help: text(`$${bDiff} is the upfront fee gap; divide by the $${mDiff} saved per ${sc.unitEn}.`, `${bDiff} 美元是起步差额，还要除以每${sc.unitZh}省下的 ${mDiff} 美元。`),
        },
        {
          isCorrect: false,
          label: text(`${offByOne}`, `${offByOne}`),
          misconceptionId: 'alg1_compare_rate_or_off_by_one',
          help: text(`At ${offByOne}, Plan A is $${b1 + m1 * offByOne} while Plan B is $${b2 + m2 * offByOne}.`, `代入 ${offByOne}，方案 A 为 ${b1 + m1 * offByOne} 美元，方案 B 为 ${b2 + m2 * offByOne} 美元，不相等。`),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'compare_plans',
        seed,
        skillId: 3,
        conceptNodeId: 'alg1_compare_plans',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_compare_fixed_diff_as_answer',
        rng,
      });
    },
  },

  order_of_operations: {
    id: 'order_of_operations',
    skillId: 0,
    conceptNodeId: 'alg1_order_of_operations',
    misconceptions: ['alg1_order_of_operations_left_to_right', 'alg1_rate_fixed_fee_swapped'],
    generate(rng, seed) {
      const a = randInt(rng, 4, 11);
      let b = randInt(rng, 2, 6);
      while (b === a) b += 1;
      const c = randInt(rng, 2, 5);
      const correct = a + b * c;
      const leftToRight = (a + b) * c;
      const swapped = b + a * c;

      const prompt = text(
        `Evaluate: ${a} + ${b} × ${c}`,
        `计算：${a} + ${b} × ${c}`
      );
      const entries = [
        { isCorrect: true, label: text(String(correct), String(correct)), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text(String(leftToRight), String(leftToRight)),
          misconceptionId: 'alg1_order_of_operations_left_to_right',
          help: text(`You added ${a} + ${b} first. Multiply ${b} × ${c} = ${b * c} before adding ${a}.`, `你先算了 ${a} + ${b}。应先算乘法 ${b} × ${c} = ${b * c}，再加 ${a}。`),
        },
        {
          isCorrect: false,
          label: text(String(swapped), String(swapped)),
          misconceptionId: 'alg1_rate_fixed_fee_swapped',
          help: text(`That multiplies ${a} by ${c} instead of multiplying ${b} by ${c}.`, `这把 ${c} 乘到了 ${a} 上，而不是乘在 ${b} 上。`),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'order_of_operations',
        seed,
        skillId: 0,
        conceptNodeId: 'alg1_order_of_operations',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_order_of_operations_left_to_right',
        rng,
      });
    },
  },

  rate_concept: {
    id: 'rate_concept',
    skillId: 1,
    conceptNodeId: 'alg1_linear_rate_concept',
    misconceptions: ['alg1_fixed_fee_grows_with_qty', 'alg1_rate_fixed_fee_swapped'],
    generate(rng, seed) {
      const sc = pick(rng, SCENARIOS);
      const b = randInt(rng, 5, 12);
      let m = randInt(rng, 2, 6);
      while (m === b) m += 1;
      const x1 = randInt(rng, 2, 5);
      const x2 = x1 + 1;

      const prompt = text(
        `A ${sc.nameEn} charges a one-time $${b} ${sc.feeEn} plus $${m} per ${sc.unitEn}. How much more does ${x2} ${sc.unitsEn} cost than ${x1} ${sc.unitsEn}?`,
        `${sc.nameZh}收取一次性 ${b} 美元${sc.feeZh}加每${sc.unitZh} ${m} 美元。买 ${x2} ${sc.unitZh}比买 ${x1} ${sc.unitZh}多花多少钱？`
      );
      const entries = [
        { isCorrect: true, label: text(`$${m}`, `${m} 美元`), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text(`$${b + m}`, `${b + m} 美元`),
          misconceptionId: 'alg1_fixed_fee_grows_with_qty',
          help: text(`The one-time $${b} fee is paid once—adding 1 ${sc.unitEn} only adds $${m}.`, `一次性 ${b} 美元只付一次，多买 1 ${sc.unitZh}只多花 ${m} 美元。`),
        },
        {
          isCorrect: false,
          label: text(`$${b}`, `${b} 美元`),
          misconceptionId: 'alg1_rate_fixed_fee_swapped',
          help: text(`$${b} is the one-time ${sc.feeEn}, not the per-${sc.unitEn} increase.`, `${b} 美元是一次性${sc.feeZh}，不是每${sc.unitZh}的增量。`),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'rate_concept',
        seed,
        skillId: 1,
        conceptNodeId: 'alg1_linear_rate_concept',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_fixed_fee_grows_with_qty',
        rng,
      });
    },
  },
  solving_linear_equations: {
    id: 'solving_linear_equations',
    unitSlug: 'solving-linear-equations',
    skillId: 4,
    conceptNodeId: 'alg1_solving_equations',
    misconceptions: ['alg1_sign_not_flipped_across_equals', 'alg1_distribution_second_term_missed', 'alg1_divided_only_one_term'],
    generate(rng, seed) {
      const a = randInt(rng, 2, 5);
      const c = randInt(rng, 2, 6);
      const xAns = randInt(rng, 3, 9);
      const rhs = a * (xAns + c);
      const usedVals = new Set([xAns]);
      const takeDistinct = (cand) => { let v = cand; while (usedVals.has(v)) v += 1; usedVals.add(v); return v; };
      const signWrong = takeDistinct(Math.round((rhs + a * c) / a));
      const distWrong = takeDistinct(xAns + c * (a - 1));
      const divWrong = takeDistinct(Math.round(rhs / a) + c);

      const prompt = text(
        'Solve for x: ' + a + '(x + ' + c + ') = ' + rhs,
        '求解 x：' + a + '(x + ' + c + ') = ' + rhs
      );
      const entries = [
        { isCorrect: true, label: text('x = ' + xAns, 'x = ' + xAns), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text('x = ' + signWrong, 'x = ' + signWrong),
          misconceptionId: 'alg1_sign_not_flipped_across_equals',
          help: text('Subtract ' + (a * c) + ' from ' + rhs + ' (do not add it) to undo +' + (a * c) + '.', '消掉 +' + (a * c) + ' 时要两边同时减 ' + (a * c) + '，不能加。'),
        },
        {
          isCorrect: false,
          label: text('x = ' + distWrong, 'x = ' + distWrong),
          misconceptionId: 'alg1_distribution_second_term_missed',
          help: text('Multiply ' + a + ' by BOTH x and ' + c + ': ' + a + '(x + ' + c + ') = ' + a + 'x + ' + (a * c) + '.', a + ' 必须同时乘进 x 和 ' + c + '：' + a + '(x + ' + c + ') = ' + a + 'x + ' + (a * c) + '。'),
        },
        {
          isCorrect: false,
          label: text('x = ' + divWrong, 'x = ' + divWrong),
          misconceptionId: 'alg1_divided_only_one_term',
          help: text('After dividing both sides by ' + a + ', you get x + ' + c + ' = ' + (xAns + c) + ', then subtract ' + c + '.', '两边除以 ' + a + ' 后得到 x + ' + c + ' = ' + (xAns + c) + '，再减去 ' + c + '。'),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'solving_linear_equations',
        seed,
        skillId: 4,
        conceptNodeId: 'alg1_solving_equations',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_distribution_second_term_missed',
        rng,
      });
    },
  },

  slope_and_intercepts: {
    id: 'slope_and_intercepts',
    unitSlug: 'slope-and-intercepts',
    skillId: 5,
    conceptNodeId: 'alg1_slope_intercepts',
    misconceptions: ['alg1_slope_run_over_rise', 'alg1_slope_sign_order_swapped', 'alg1_slope_intercept_swapped'],
    generate(rng, seed) {
      const m = randInt(rng, 2, 5);
      const x1 = randInt(rng, 1, 4);
      const dx = randInt(rng, 2, 4);
      const x2 = x1 + dx;
      const b = randInt(rng, 1, 6);
      const y1 = m * x1 + b;
      const y2 = m * x2 + b;
      const interceptDistractor = b === m ? b + 3 : b;

      const prompt = text(
        'A line passes through (' + x1 + ', ' + y1 + ') and (' + x2 + ', ' + y2 + '). What is its slope m?',
        '一条直线经过 (' + x1 + ', ' + y1 + ') 和 (' + x2 + ', ' + y2 + ')，它的斜率 m 是多少？'
      );
      const entries = [
        { isCorrect: true, label: text(String(m), String(m)), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text('1/' + m, '1/' + m),
          misconceptionId: 'alg1_slope_run_over_rise',
          help: text('Slope is rise over run: (' + y2 + ' - ' + y1 + ') / (' + x2 + ' - ' + x1 + ') = ' + (y2 - y1) + '/' + dx + ' = ' + m + '.', '斜率是 Δy/Δx = (' + y2 + ' - ' + y1 + ') / (' + x2 + ' - ' + x1 + ') = ' + m + '，不是 Δx/Δy。'),
        },
        {
          isCorrect: false,
          label: text('-' + m, '-' + m),
          misconceptionId: 'alg1_slope_sign_order_swapped',
          help: text('As x goes from ' + x1 + ' to ' + x2 + ', y rises from ' + y1 + ' to ' + y2 + ', so the slope is positive (' + m + ').', 'x 增大时 y 也增大，斜率为正（' + m + '），分子分母减法顺序要一致。'),
        },
        {
          isCorrect: false,
          label: text(String(interceptDistractor), String(interceptDistractor)),
          misconceptionId: 'alg1_slope_intercept_swapped',
          help: text('That is the y-intercept b, not the slope m.', '那是 y 截距 b，不是斜率 m。'),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'slope_and_intercepts',
        seed,
        skillId: 5,
        conceptNodeId: 'alg1_slope_intercepts',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_slope_run_over_rise',
        rng,
      });
    },
  },

  systems_of_equations: {
    id: 'systems_of_equations',
    unitSlug: 'systems-of-equations',
    skillId: 6,
    conceptNodeId: 'alg1_systems_equations',
    misconceptions: ['alg1_system_solved_only_one_var', 'alg1_elimination_sign_error', 'alg1_substitution_into_same_eq'],
    generate(rng, seed) {
      const xAns = randInt(rng, 4, 9);
      const yAns = randInt(rng, 1, xAns - 2);
      const sum = xAns + yAns;
      const diff = xAns - yAns;

      const prompt = text(
        'Solve the system: x + y = ' + sum + ' and x - y = ' + diff + '. What is the ordered pair (x, y)?',
        '解方程组：x + y = ' + sum + ' 且 x - y = ' + diff + '，解 (x, y) 是什么？'
      );
      const entries = [
        { isCorrect: true, label: text('(' + xAns + ', ' + yAns + ')', '(' + xAns + ', ' + yAns + ')'), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text('(' + xAns + ', ' + xAns + ')', '(' + xAns + ', ' + xAns + ')'),
          misconceptionId: 'alg1_system_solved_only_one_var',
          help: text('After finding x = ' + xAns + ', substitute into x + y = ' + sum + ' to get y = ' + yAns + '.', '算出 x = ' + xAns + ' 后，代回 x + y = ' + sum + ' 得 y = ' + yAns + '。'),
        },
        {
          isCorrect: false,
          label: text('(' + yAns + ', ' + xAns + ')', '(' + yAns + ', ' + xAns + ')'),
          misconceptionId: 'alg1_elimination_sign_error',
          help: text('Add the two equations: 2x = ' + (sum + diff) + ', so x = ' + xAns + ' (larger than y since x - y = ' + diff + ').', '两式相加得 2x = ' + (sum + diff) + '，所以 x = ' + xAns + '、y = ' + yAns + '。'),
        },
        {
          isCorrect: false,
          label: text('Infinitely many solutions (0 = 0)', '无穷多组解（0 = 0）'),
          misconceptionId: 'alg1_substitution_into_same_eq',
          help: text('0 = 0 only happens if you substitute into the SAME equation. Substitute into the OTHER equation.', '只有代回同一条原方程才会得到 0 = 0，请代入另一条方程。'),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'systems_of_equations',
        seed,
        skillId: 6,
        conceptNodeId: 'alg1_systems_equations',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_elimination_sign_error',
        rng,
      });
    },
  },

  linear_inequalities: {
    id: 'linear_inequalities',
    unitSlug: 'linear-inequalities',
    skillId: 7,
    conceptNodeId: 'alg1_linear_inequalities',
    misconceptions: ['alg1_inequality_forgot_negative_flip', 'alg1_inequality_strict_vs_inclusive', 'alg1_inequality_boundary_wrong_side'],
    generate(rng, seed) {
      const k = randInt(rng, 2, 5);
      const bound = randInt(rng, 2, 7);
      const rhs = k * bound;

      const prompt = text(
        'Solve the inequality: -' + k + 'x > ' + rhs,
        '解不等式：-' + k + 'x > ' + rhs
      );
      const entries = [
        { isCorrect: true, label: text('x < -' + bound, 'x < -' + bound), misconceptionId: null, help: text('', '') },
        {
          isCorrect: false,
          label: text('x > -' + bound, 'x > -' + bound),
          misconceptionId: 'alg1_inequality_forgot_negative_flip',
          help: text('Dividing both sides by -' + k + ' reverses ">" into "<", giving x < -' + bound + '.', '两边同除以负数 -' + k + ' 时，">" 必须翻转为 "<"，得到 x < -' + bound + '。'),
        },
        {
          isCorrect: false,
          label: text('x ≤ -' + bound, 'x ≤ -' + bound),
          misconceptionId: 'alg1_inequality_strict_vs_inclusive',
          help: text('The original inequality is strict (>), so the boundary -' + bound + ' is NOT included.', '原不等式是严格大于（>），边界 -' + bound + ' 不包含在解里。'),
        },
        {
          isCorrect: false,
          label: text('x > ' + bound, 'x > ' + bound),
          misconceptionId: 'alg1_inequality_boundary_wrong_side',
          help: text('Check x = ' + (bound + 1) + ': -' + k + '(' + (bound + 1) + ') = -' + (k * (bound + 1)) + ', which is NOT greater than ' + rhs + '.', '代入 x = ' + (bound + 1) + ' 验证：-' + k + '(' + (bound + 1) + ') 不大于 ' + rhs + '。'),
        },
      ];
      return finalizeGeneratedItem({
        templateId: 'linear_inequalities',
        seed,
        skillId: 7,
        conceptNodeId: 'alg1_linear_inequalities',
        prompt,
        entries,
        primaryMisconceptionId: 'alg1_inequality_forgot_negative_flip',
        rng,
      });
    },
  },
});

const MISCONCEPTION_TO_TEMPLATE = Object.freeze({
  alg1_rate_as_quantity: 'read_quantities',
  alg1_fixed_fee_as_quantity: 'read_quantities',
  alg1_total_cost_as_quantity: 'read_quantities',
  alg1_billing_basis_mismatch: 'read_quantities_billing_basis',
  alg1_fixed_fee_multiplied: 'write_rule',
  alg1_rate_fixed_fee_swapped: 'write_rule',
  alg1_budget_round_up_over_limit: 'check_budget',
  alg1_budget_forgot_fixed_fee: 'check_budget',
  alg1_budget_undercount_leftover: 'check_budget',
  alg1_compare_fixed_diff_as_answer: 'compare_plans',
  alg1_compare_rate_or_off_by_one: 'compare_plans',
  alg1_order_of_operations_left_to_right: 'order_of_operations',
  alg1_fixed_fee_grows_with_qty: 'rate_concept',
  alg1_sign_not_flipped_across_equals: 'solving_linear_equations',
  alg1_distribution_second_term_missed: 'solving_linear_equations',
  alg1_divided_only_one_term: 'solving_linear_equations',
  alg1_slope_run_over_rise: 'slope_and_intercepts',
  alg1_slope_sign_order_swapped: 'slope_and_intercepts',
  alg1_slope_intercept_swapped: 'slope_and_intercepts',
  alg1_system_solved_only_one_var: 'systems_of_equations',
  alg1_elimination_sign_error: 'systems_of_equations',
  alg1_substitution_into_same_eq: 'systems_of_equations',
  alg1_inequality_forgot_negative_flip: 'linear_inequalities',
  alg1_inequality_strict_vs_inclusive: 'linear_inequalities',
  alg1_inequality_boundary_wrong_side: 'linear_inequalities',
});

function generateItem(templateId, seed = 'default') {
  const tpl = ITEM_TEMPLATES[templateId];
  if (!tpl) {
    throw new Error(`Unknown item templateId: ${templateId}`);
  }
  const rng = seededRng(`${templateId}::${seed}`);
  return tpl.generate(rng, seed);
}

function generateItemForMisconception(misconceptionId, seed = 'default') {
  if (!MISCONCEPTION_RULES[misconceptionId]) {
    throw new Error(`Unknown misconceptionId: ${misconceptionId}`);
  }
  const templateId = MISCONCEPTION_TO_TEMPLATE[misconceptionId];
  const item = generateItem(templateId, seed);
  const rule = MISCONCEPTION_RULES[misconceptionId];
  const videoAnchor = getVideoAnchor(misconceptionId);
  return {
    ...item,
    targetMisconceptionId: misconceptionId,
    pinpointExplanation: rule.pinpointExplanation,
    stepBroken: rule.stepBroken,
    stepsIntact: rule.stepsIntact,
    microCheck: rule.microCheck,
    ...(videoAnchor ? { videoAnchor } : {}),
  };
}

module.exports = {
  CONCEPT_NODES,
  MISCONCEPTION_RULES,
  ITEM_TEMPLATES,
  MISCONCEPTION_TO_TEMPLATE,
  seededRng,
  generateItem,
  generateItemForMisconception,
};
