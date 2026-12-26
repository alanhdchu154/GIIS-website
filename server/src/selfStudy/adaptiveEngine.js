'use strict';

const { MISCONCEPTION_RULES, generateItemForMisconception, seededRng } = require('./itemBank');
const { MISCONCEPTIONS } = require('./misconceptions');
const { getVideoAnchor } = require('./videoAnchors');

const text = (en, zh) => ({ en, zh });
const DAY_MS = 24 * 60 * 60 * 1000;

function resolveRule(misconceptionId) {
  const rule = MISCONCEPTION_RULES[misconceptionId] || MISCONCEPTIONS[misconceptionId];
  if (!rule) {
    throw new Error(`Unknown misconceptionId: ${misconceptionId}`);
  }
  return rule;
}

function buildAdaptiveMicroCheck({ misconceptionId, itemId = 'adhoc', seed = 'mc-1' }) {
  const rule = resolveRule(misconceptionId);
  const rng = seededRng(`microcheck::${misconceptionId}::${itemId}::${seed}`);

  // Build a crisp 10-second 2-choice or 3-choice counterexample verification check
  const n1 = 2 + Math.floor(rng() * 5); // 2..6
  const n2 = n1 + 2 + Math.floor(rng() * 4); // strictly > n1
  const qty = 3 + Math.floor(rng() * 4); // 3..6

  let prompt;
  let correctChoice;
  let wrongChoice;
  let counterexample;

  switch (misconceptionId) {
    case 'alg1_rate_as_quantity':
    case 'alg1_fixed_fee_as_quantity':
    case 'alg1_total_cost_as_quantity': {
      prompt = text(
        `Quick 10s check: "$ ${n2} entry fee plus $${n1} per hour for ${qty} hours." Which number is the duration?`.replace('$ ', '$'),
        `10 秒微测：“入场费 ${n2} 美元，每小时 ${n1} 美元，共 ${qty} 小时。” 哪个数字表示时长？`
      );
      correctChoice = text(`${qty} hours`, `${qty} 小时`);
      wrongChoice = misconceptionId === 'alg1_rate_as_quantity'
        ? text(`${n1} hours`, `${n1} 小时`)
        : misconceptionId === 'alg1_fixed_fee_as_quantity'
          ? text(`${n2} hours`, `${n2} 小时`)
          : text(`${n1 * qty} hours`, `${n1 * qty} 小时`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
    case 'alg1_billing_basis_mismatch': {
      const billed = qty + 2;
      const unbilled = qty;
      prompt = text(
        `Quick 10s check: A room bills per BOOKED hour. You booked ${billed} hours and used ${unbilled} hours. Which number is billed?`,
        `10 秒微测：房间按“预订”小时计费。你预订了 ${billed} 小时、实际用了 ${unbilled} 小时。账单按哪个数算？`
      );
      correctChoice = text(`${billed} booked hours`, `${billed} 小时（预订）`);
      wrongChoice = text(`${unbilled} used hours`, `${unbilled} 小时（实际使用）`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
    case 'alg1_fixed_fee_multiplied':
    case 'alg1_fixed_fee_grows_with_qty': {
      prompt = text(
        `Quick 10s check: With a $${n2} one-time fee plus $${n1} per ticket, how many times do you pay $${n2} when buying ${qty} tickets?`,
        `10 秒微测：一次性费用 ${n2} 美元加每张票 ${n1} 美元，买 ${qty} 张票时 ${n2} 美元要付几次？`
      );
      correctChoice = text('Once (only at the start)', '只付 1 次（一开始付一次）');
      wrongChoice = text(`${qty} times (once per ticket)`, `付 ${qty} 次（每张票都付一次）`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
    case 'alg1_rate_fixed_fee_swapped': {
      prompt = text(
        `Quick 10s check: For "$${n2} unlock fee plus $${n1} per hour," which number gets multiplied by hours h?`,
        `10 秒微测：“${n2} 美元开锁费加每小时 ${n1} 美元”，哪个数要乘以小时数 h？`
      );
      correctChoice = text(`${n1} (the per-hour rate)`, `${n1}（每小时单价）`);
      wrongChoice = text(`${n2} (the one-time unlock fee)`, `${n2}（一次性开锁费）`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
    case 'alg1_budget_round_up_over_limit': {
      const left = n1 * qty + (n1 - 1);
      prompt = text(
        `Quick 10s check: You have $${left} left for $${n1} passes (${left} ÷ ${n1} = ${(left / n1).toFixed(2)}). What is the most you can afford?`,
        `10 秒微测：还剩 ${left} 美元买 ${n1} 美元一张的票（${left} ÷ ${n1} = ${(left / n1).toFixed(2)}），最多能买几张？`
      );
      correctChoice = text(`${qty} passes ($${n1 * qty} ≤ $${left})`, `${qty} 张（${n1 * qty} ≤ ${left} 美元）`);
      wrongChoice = text(`${qty + 1} passes ($${n1 * (qty + 1)} > $${left})`, `${qty + 1} 张（${n1 * (qty + 1)} > ${left} 美元）`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
    case 'alg1_budget_forgot_fixed_fee': {
      const budget = n2 + n1 * qty;
      prompt = text(
        `Quick 10s check: Budget is $${budget}, entry fee is $${n2}, rides cost $${n1} each. How much is left for rides after entry?`,
        `10 秒微测：预算 ${budget} 美元，入场费 ${n2} 美元，每个项目 ${n1} 美元。付完入场费还剩多少钱玩项目？`
      );
      correctChoice = text(`$${budget - n2} (deduct entry first)`, `${budget - n2} 美元（先扣入场费）`);
      wrongChoice = text(`$${budget} (divide full budget)`, `${budget} 美元（直接用总预算除）`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
    case 'alg1_budget_undercount_leftover': {
      const leftover = n1 + 1;
      prompt = text(
        `Quick 10s check: After buying ${qty} items you have $${leftover} left and each item costs $${n1}. Can you afford 1 more?`,
        `10 秒微测：买了 ${qty} 个后还剩 ${leftover} 美元，每个 ${n1} 美元，还能再买 1 个吗？`
      );
      correctChoice = text(`Yes — ${qty + 1} items fit in budget`, `可以——买 ${qty + 1} 个仍在预算内`);
      wrongChoice = text(`No — stop at ${qty} items`, `不行——只能停在 ${qty} 个`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
    case 'alg1_compare_fixed_diff_as_answer':
    case 'alg1_compare_rate_or_off_by_one': {
      const gap = n1 * qty;
      prompt = text(
        `Quick 10s check: Plan B costs $${gap} more upfront but saves $${n1} per visit. How many visits earn back the $${gap} gap?`,
        `10 秒微测：方案 B 起步贵 ${gap} 美元，但每次省 ${n1} 美元。几次能省回这 ${gap} 美元？`
      );
      correctChoice = text(`${qty} visits (${gap} ÷ ${n1})`, `${qty} 次（${gap} ÷ ${n1}）`);
      wrongChoice = misconceptionId === 'alg1_compare_fixed_diff_as_answer'
        ? text(`${gap} visits (upfront gap)`, `${gap} 次（直接用起步差额）`)
        : text(`${qty + 1} visits`, `${qty + 1} 次`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
    case 'alg1_order_of_operations_left_to_right':
    default: {
      const correctVal = n2 + n1 * qty;
      const wrongVal = (n2 + n1) * qty;
      prompt = text(
        `Quick 10s check: In ${n2} + ${n1} × ${qty}, multiply first then add. What is the result?`,
        `10 秒微测：在 ${n2} + ${n1} × ${qty} 中先乘后加，结果是多少？`
      );
      correctChoice = text(`${correctVal} (${n2} + ${n1 * qty})`, `${correctVal}（${n2} + ${n1 * qty}）`);
      wrongChoice = text(`${wrongVal} ((${n2} + ${n1}) × ${qty})`, `${wrongVal}（(${n2} + ${n1}) × ${qty}）`);
      counterexample = rule.altCounterexample || rule.pinpointExplanation;
      break;
    }
  }

  const flip = rng() > 0.5;
  const choices = flip ? [wrongChoice, correctChoice] : [correctChoice, wrongChoice];
  const expectedIndex = flip ? 1 : 0;
  const videoAnchor = getVideoAnchor(misconceptionId);

  return {
    id: `mc_${misconceptionId}_${String(seed)}`,
    misconceptionId,
    sourceItemId: String(itemId),
    seed: String(seed),
    prompt,
    choices,
    expectedIndex,
    counterexample,
    stepBroken: rule.stepBroken,
    stepsIntact: rule.stepsIntact,
    ...(videoAnchor ? { videoAnchor } : {}),
  };
}

function evaluateMicroCheck({ misconceptionId, answerIndex, expectedIndex, reflection = null }) {
  resolveRule(misconceptionId);
  if (!Number.isInteger(answerIndex) || answerIndex < 0) {
    throw new Error('answerIndex must be a non-negative integer');
  }
  if (!Number.isInteger(expectedIndex) || expectedIndex < 0) {
    throw new Error('expectedIndex must be a non-negative integer');
  }
  const passed = answerIndex === expectedIndex;
  const normalizedReflection = typeof reflection === 'string' ? reflection : null;
  const classification = passed || normalizedReflection === 'slip' ? 'slip' : 'concept_gap';
  const videoAnchor = getVideoAnchor(misconceptionId);

  return {
    misconceptionId,
    passed,
    classification,
    confirmedConceptGap: classification === 'concept_gap',
    reflection: normalizedReflection,
    nextAction: classification === 'concept_gap'
      ? 'schedule_day1_review_and_explain'
      : 'continue_with_light_verification',
    ...(videoAnchor ? { videoAnchor } : {}),
  };
}

function updateMisconceptionMastery(masteryMap, { misconceptionId, correct, nowIso, seed = 'default' }) {
  resolveRule(misconceptionId);
  const nowDate = nowIso ? new Date(nowIso) : new Date();
  if (Number.isNaN(nowDate.getTime())) {
    throw new Error(`Invalid nowIso: ${nowIso}`);
  }
  const base = masteryMap && typeof masteryMap === 'object' ? { ...masteryMap } : {};
  const prev = base[misconceptionId] || {
    misconceptionId,
    status: 'active',
    consecutiveCorrect: 0,
    intervalDays: 1,
    nextReviewAt: nowDate.toISOString(),
    attempts: 0,
    lastSeed: null,
    lastOutcome: null,
    updatedAt: null,
  };

  const seedStr = String(seed);
  const isFreshSeed = !prev.lastSeed || prev.lastSeed !== seedStr;

  let consecutiveCorrect;
  let status;
  let intervalDays;

  if (!correct) {
    consecutiveCorrect = 0;
    status = 'active';
    intervalDays = 1;
  } else if (prev.consecutiveCorrect === 0) {
    consecutiveCorrect = 1;
    status = 'clearing';
    intervalDays = 2;
  } else if (isFreshSeed) {
    consecutiveCorrect = prev.consecutiveCorrect + 1;
    status = 'cleared';
    intervalDays = 7;
  } else {
    // Replaying the exact same seed cannot advance to cleared; stay clearing until a fresh transfer succeeds.
    consecutiveCorrect = prev.consecutiveCorrect;
    status = prev.status === 'cleared' ? 'cleared' : 'clearing';
    intervalDays = status === 'cleared' ? 7 : 2;
  }

  const nextReviewAt = new Date(nowDate.getTime() + intervalDays * DAY_MS).toISOString();

  base[misconceptionId] = {
    misconceptionId,
    status,
    consecutiveCorrect,
    intervalDays,
    nextReviewAt,
    attempts: prev.attempts + 1,
    lastSeed: seedStr,
    lastOutcome: correct ? 'correct' : 'incorrect',
    updatedAt: nowDate.toISOString(),
  };

  return base;
}

const STATUS_PRIORITY = { active: 0, clearing: 1, cleared: 2 };

function buildMisconceptionReviewQueue(masteryMap, nowIso) {
  const nowDate = nowIso ? new Date(nowIso) : new Date();
  const nowMs = nowDate.getTime();
  const dayTag = nowDate.toISOString().slice(0, 10);
  const entries = masteryMap && typeof masteryMap === 'object' ? Object.values(masteryMap) : [];

  const summary = {
    totalTracked: entries.length,
    activeCount: entries.filter((e) => e.status === 'active').length,
    clearingCount: entries.filter((e) => e.status === 'clearing').length,
    clearedCount: entries.filter((e) => e.status === 'cleared').length,
  };

  const dueEntries = entries
    .filter((e) => {
      if (!e || !e.misconceptionId || !MISCONCEPTION_RULES[e.misconceptionId]) return false;
      const dueMs = new Date(e.nextReviewAt).getTime();
      return Number.isFinite(dueMs) && dueMs <= nowMs;
    })
    .sort((a, b) => {
      const pa = STATUS_PRIORITY[a.status] ?? 9;
      const pb = STATUS_PRIORITY[b.status] ?? 9;
      if (pa !== pb) return pa - pb;
      return new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime();
    });

  const items = dueEntries.map((entry) => {
    let freshSeed = `${entry.misconceptionId}:rev:${entry.attempts + 1}:${dayTag}`;
    if (freshSeed === entry.lastSeed) {
      freshSeed = `${freshSeed}:alt`;
    }
    const item = generateItemForMisconception(entry.misconceptionId, freshSeed);
    const videoAnchor = getVideoAnchor(entry.misconceptionId);
    return {
      misconceptionId: entry.misconceptionId,
      mastery: entry,
      item,
      ...(videoAnchor ? { videoAnchor } : {}),
    };
  });

  return {
    dueCount: items.length,
    ...summary,
    items,
  };
}

function extractMasteryMap(delayedReviewJson) {
  if (!delayedReviewJson || typeof delayedReviewJson !== 'object') return {};
  if (delayedReviewJson.misconceptionMastery && typeof delayedReviewJson.misconceptionMastery === 'object') {
    return { ...delayedReviewJson.misconceptionMastery };
  }
  return {};
}

function mergeMasteryIntoDelayedReview(delayedReviewJson, masteryMap) {
  const base = delayedReviewJson && typeof delayedReviewJson === 'object' ? { ...delayedReviewJson } : {};
  return {
    ...base,
    misconceptionMastery: masteryMap,
  };
}

module.exports = {
  buildAdaptiveMicroCheck,
  evaluateMicroCheck,
  updateMisconceptionMastery,
  buildMisconceptionReviewQueue,
  extractMasteryMap,
  mergeMasteryIntoDelayedReview,
};
