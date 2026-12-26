'use strict';

// Verified second-level Algebra I video anchors keyed by misconceptionId.
// Sourced from published YouTube captions & timestamps (/workspace/giis-backend-v2/video-anchors.json).
const VIDEO_ANCHORS = Object.freeze({
  "alg1_rate_as_quantity": {
    "misconceptionId": "alg1_rate_as_quantity",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=41s",
    "lessonCode": "alg1-m04",
    "title": "Algebra I — Module 4: Solving One-Step & Two-Step Equations",
    "label": {
      "en": "Hours are the quantity; $5 per hour is the rate",
      "zh": "小时数才是数量；每小时 5 美元是费率"
    },
    "startSec": 41,
    "endSec": 66,
    "match": "direct-concept"
  },
  "alg1_fixed_fee_as_quantity": {
    "misconceptionId": "alg1_fixed_fee_as_quantity",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=33s",
    "lessonCode": "alg1-m04",
    "title": "Algebra I — Module 4: Solving One-Step & Two-Step Equations",
    "label": {
      "en": "The $10 tip is a one-time dollar amount, not the hours worked",
      "zh": "10 美元小费是一次性金额，不是工作小时数"
    },
    "startSec": 33,
    "endSec": 61,
    "match": "direct-concept"
  },
  "alg1_billing_basis_mismatch": {
    "misconceptionId": "alg1_billing_basis_mismatch",
    "videoId": "xUxspucPUio",
    "youtubeId": "xUxspucPUio",
    "url": "https://www.youtube.com/watch?v=xUxspucPUio&t=189s",
    "lessonCode": "alg1-m02",
    "title": "Algebra I — Module 2: Order of Operations",
    "label": {
      "en": "The minutes used are the billed quantity multiplied by the per-minute rate",
      "zh": "实际使用的分钟数才是计费数量，再乘以每分钟费率"
    },
    "startSec": 189,
    "endSec": 213,
    "match": "broader-concept"
  },
  "alg1_total_cost_as_quantity": {
    "misconceptionId": "alg1_total_cost_as_quantity",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=487s",
    "lessonCode": "alg1-m04",
    "title": "Algebra I — Module 4: Solving One-Step & Two-Step Equations",
    "label": {
      "en": "The solution is 7 hours, not $7; the dollar total is the cost, not the hours",
      "zh": "答案是 7 小时，不是 7 美元；美元总额是费用，不是小时数"
    },
    "startSec": 487,
    "endSec": 516,
    "match": "direct-concept"
  },
  "alg1_fixed_fee_multiplied": {
    "misconceptionId": "alg1_fixed_fee_multiplied",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=33s",
    "lessonCode": "alg1-m04",
    "title": "Algebra I — Module 4: Solving One-Step & Two-Step Equations",
    "label": {
      "en": "The one-time tip is added once, not once per hour",
      "zh": "一次性小费只加一次，不是每小时都加"
    },
    "startSec": 33,
    "endSec": 66,
    "match": "direct-concept"
  },
  "alg1_rate_fixed_fee_swapped": {
    "misconceptionId": "alg1_rate_fixed_fee_swapped",
    "videoId": "xUxspucPUio",
    "youtubeId": "xUxspucPUio",
    "url": "https://www.youtube.com/watch?v=xUxspucPUio&t=189s",
    "lessonCode": "alg1-m02",
    "title": "Algebra I — Module 2: Order of Operations",
    "label": {
      "en": "Keep the $20 monthly fee fixed and multiply the per-minute rate by minutes",
      "zh": "20 美元月费保持固定，用每分钟费率乘以分钟数"
    },
    "startSec": 189,
    "endSec": 213,
    "match": "corrective-structure"
  },
  "alg1_budget_round_up_over_limit": {
    "misconceptionId": "alg1_budget_round_up_over_limit",
    "videoId": "VNkzlhcaMxo",
    "youtubeId": "VNkzlhcaMxo",
    "url": "https://www.youtube.com/watch?v=VNkzlhcaMxo&t=24s",
    "lessonCode": "alg1-m06",
    "title": "Algebra I — Module 6: Inequalities & Interval Notation",
    "label": {
      "en": "A budget is an at-most limit: 4x ≤ 50, not a rounded-up count",
      "zh": "预算是“最多”限制：4x ≤ 50，不能把余数向上取整"
    },
    "startSec": 24,
    "endSec": 49,
    "match": "broader-concept"
  },
  "alg1_budget_forgot_fixed_fee": {
    "misconceptionId": "alg1_budget_forgot_fixed_fee",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=487s",
    "lessonCode": "alg1-m04",
    "title": "Algebra I — Module 4: Solving One-Step & Two-Step Equations",
    "label": {
      "en": "Subtract the one-time $10 tip before dividing by the $5 hourly rate",
      "zh": "先减去一次性的 10 美元小费，再除以每小时 5 美元"
    },
    "startSec": 487,
    "endSec": 516,
    "match": "direct-concept"
  },
  "alg1_budget_undercount_leftover": {
    "misconceptionId": "alg1_budget_undercount_leftover",
    "videoId": "VNkzlhcaMxo",
    "youtubeId": "VNkzlhcaMxo",
    "url": "https://www.youtube.com/watch?v=VNkzlhcaMxo&t=24s",
    "lessonCode": "alg1-m06",
    "title": "Algebra I — Module 6: Inequalities & Interval Notation",
    "label": {
      "en": "Budget answers are a range under a limit, not a single stopped-short count",
      "zh": "预算答案是不超过上限的范围，而不是少算一次后停下"
    },
    "startSec": 24,
    "endSec": 49,
    "match": "broader-concept"
  },
  "alg1_compare_fixed_diff_as_answer": {
    "misconceptionId": "alg1_compare_fixed_diff_as_answer",
    "videoId": "Qo-l5LF1amA",
    "youtubeId": "Qo-l5LF1amA",
    "url": "https://www.youtube.com/watch?v=Qo-l5LF1amA&t=8s",
    "lessonCode": "short-a-two-plans",
    "title": "Why the \"No-Fee\" Plan Quietly Costs You More #Shorts",
    "label": {
      "en": "The plans meet at 3⅓ hours, not at the $10 upfront difference",
      "zh": "两个方案在 3⅓ 小时处同价，而不是在 10 美元起步差额处"
    },
    "startSec": 8,
    "endSec": 35,
    "match": "direct-concept"
  },
  "alg1_compare_rate_or_off_by_one": {
    "misconceptionId": "alg1_compare_rate_or_off_by_one",
    "videoId": "Qo-l5LF1amA",
    "youtubeId": "Qo-l5LF1amA",
    "url": "https://www.youtube.com/watch?v=Qo-l5LF1amA&t=17s",
    "lessonCode": "short-a-two-plans",
    "title": "Why the \"No-Fee\" Plan Quietly Costs You More #Shorts",
    "label": {
      "en": "Check both plan totals at the crossing, then compare after it",
      "zh": "在交点核对两边总价，再比较交点之后谁更贵"
    },
    "startSec": 17,
    "endSec": 39,
    "match": "direct-concept"
  },
  "alg1_order_of_operations_left_to_right": {
    "misconceptionId": "alg1_order_of_operations_left_to_right",
    "videoId": "xUxspucPUio",
    "youtubeId": "xUxspucPUio",
    "url": "https://www.youtube.com/watch?v=xUxspucPUio&t=115s",
    "lessonCode": "alg1-m02",
    "title": "Algebra I — Module 2: Order of Operations",
    "label": {
      "en": "Do not read left to right: multiply before adding",
      "zh": "不要从左到右先加后乘：先乘后加"
    },
    "startSec": 115,
    "endSec": 136,
    "match": "direct-concept"
  },
  "alg1_fixed_fee_grows_with_qty": {
    "misconceptionId": "alg1_fixed_fee_grows_with_qty",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=33s",
    "lessonCode": "alg1-m04",
    "title": "Algebra I — Module 4: Solving One-Step & Two-Step Equations",
    "label": {
      "en": "The one-time tip stays fixed; it is not charged again for each hour",
      "zh": "一次性小费保持不变，不会随每一小时再收一次"
    },
    "startSec": 33,
    "endSec": 66,
    "match": "direct-concept"
  },
  "alg1_sign_not_flipped_across_equals": {
    "misconceptionId": "alg1_sign_not_flipped_across_equals",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=62s",
    "lessonCode": "alg1-m04",
    "title": "Algebra I — Module 4: Solving One-Step & Two-Step Equations",
    "label": {
      "en": "Undo addition with subtraction on both sides so the equation stays balanced",
      "zh": "移项本质是等式两边同时做逆运算，加变减、减变加"
    },
    "startSec": 62,
    "endSec": 95,
    "match": "direct-concept"
  },
  "alg1_distribution_second_term_missed": {
    "misconceptionId": "alg1_distribution_second_term_missed",
    "videoId": "0uCslW40VHQ",
    "youtubeId": "0uCslW40VHQ",
    "url": "https://www.youtube.com/watch?v=0uCslW40VHQ&t=0s",
    "lessonCode": "alg1-m01",
    "title": "Algebra I — Module 1 & 5: Expressions & Multi-Step Distribution",
    "label": {
      "en": "Multiply the outside factor by EVERY term inside the parentheses",
      "zh": "括号外面的系数要乘进括号里的每一项，不能漏掉常数项"
    },
    "startSec": 0,
    "endSec": 60,
    "match": "broader-concept"
  },
  "alg1_divided_only_one_term": {
    "misconceptionId": "alg1_divided_only_one_term",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=120s",
    "lessonCode": "alg1-m04",
    "title": "Algebra I — Module 4: Solving One-Step & Two-Step Equations",
    "label": {
      "en": "Divide both entire sides of the equation by the coefficient",
      "zh": "系数相除时必须把等式两边的整条式子都一起除"
    },
    "startSec": 120,
    "endSec": 155,
    "match": "direct-concept"
  },
  "alg1_slope_run_over_rise": {
    "misconceptionId": "alg1_slope_run_over_rise",
    "videoId": "R948Tsyq4vA",
    "youtubeId": "R948Tsyq4vA",
    "url": "https://www.youtube.com/watch?v=R948Tsyq4vA&t=0s",
    "lessonCode": "alg1-m09",
    "title": "Algebra I — Module 9: Slope & Rate of Change",
    "label": {
      "en": "Slope is rise over run: vertical change Δy divided by horizontal change Δx",
      "zh": "斜率是纵变比横变（Δy / Δx），不是 Δx / Δy"
    },
    "startSec": 0,
    "endSec": 65,
    "match": "direct-concept"
  },
  "alg1_slope_sign_order_swapped": {
    "misconceptionId": "alg1_slope_sign_order_swapped",
    "videoId": "R948Tsyq4vA",
    "youtubeId": "R948Tsyq4vA",
    "url": "https://www.youtube.com/watch?v=R948Tsyq4vA&t=65s",
    "lessonCode": "alg1-m09",
    "title": "Algebra I — Module 9: Slope & Rate of Change",
    "label": {
      "en": "Keep the same point order in numerator (y2 - y1) and denominator (x2 - x1)",
      "zh": "分子和分母减法顺序必须一致，否则斜率正负号会反掉"
    },
    "startSec": 65,
    "endSec": 120,
    "match": "direct-concept"
  },
  "alg1_slope_intercept_swapped": {
    "misconceptionId": "alg1_slope_intercept_swapped",
    "videoId": "SSNA9gaAOVc",
    "youtubeId": "SSNA9gaAOVc",
    "url": "https://www.youtube.com/watch?v=SSNA9gaAOVc&t=0s",
    "lessonCode": "alg1-m08",
    "title": "Algebra I — Module 8: Graphing Linear Functions",
    "label": {
      "en": "In y = mx + b, m multiplies x (slope) and b is the y-intercept",
      "zh": "在 y = mx + b 里，乘着 x 的 m 是斜率，常数 b 才是 y 截距"
    },
    "startSec": 0,
    "endSec": 60,
    "match": "direct-concept"
  },
  "alg1_system_solved_only_one_var": {
    "misconceptionId": "alg1_system_solved_only_one_var",
    "videoId": "nok99JOhcjo",
    "youtubeId": "nok99JOhcjo",
    "url": "https://www.youtube.com/watch?v=nok99JOhcjo&t=0s",
    "lessonCode": "alg1-m11",
    "title": "Algebra I — Module 11: Systems of Linear Equations",
    "label": {
      "en": "A system solution is an ordered pair (x, y) — substitute back to find the second variable",
      "zh": "方程组的解是完整的坐标对 (x, y)，算出一个后必须代回求另一个"
    },
    "startSec": 0,
    "endSec": 65,
    "match": "direct-concept"
  },
  "alg1_elimination_sign_error": {
    "misconceptionId": "alg1_elimination_sign_error",
    "videoId": "nok99JOhcjo",
    "youtubeId": "nok99JOhcjo",
    "url": "https://www.youtube.com/watch?v=nok99JOhcjo&t=65s",
    "lessonCode": "alg1-m11",
    "title": "Algebra I — Module 11: Systems of Linear Equations",
    "label": {
      "en": "Add equations when signs are opposite; subtract every term when signs match",
      "zh": "消元时异号相加、同号相减，减法要对右边常数一起变号"
    },
    "startSec": 65,
    "endSec": 125,
    "match": "direct-concept"
  },
  "alg1_substitution_into_same_eq": {
    "misconceptionId": "alg1_substitution_into_same_eq",
    "videoId": "nok99JOhcjo",
    "youtubeId": "nok99JOhcjo",
    "url": "https://www.youtube.com/watch?v=nok99JOhcjo&t=125s",
    "lessonCode": "alg1-m11",
    "title": "Algebra I — Module 11: Systems of Linear Equations",
    "label": {
      "en": "Substitute your isolated variable into the OTHER equation, not the same one",
      "zh": "把解出来的表达式代入另一条方程，代回原方程只会得到 0 = 0"
    },
    "startSec": 125,
    "endSec": 180,
    "match": "direct-concept"
  },
  "alg1_inequality_forgot_negative_flip": {
    "misconceptionId": "alg1_inequality_forgot_negative_flip",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=120s",
    "lessonCode": "alg1-m06",
    "title": "Algebra I — Module 6: Inequalities & Interval Notation",
    "label": {
      "en": "Multiplying or dividing an inequality by a negative number reverses the sign",
      "zh": "不等式两边同乘或同除负数时，不等号方向必须翻转"
    },
    "startSec": 120,
    "endSec": 160,
    "match": "broader-concept"
  },
  "alg1_inequality_strict_vs_inclusive": {
    "misconceptionId": "alg1_inequality_strict_vs_inclusive",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=160s",
    "lessonCode": "alg1-m06",
    "title": "Algebra I — Module 6: Inequalities & Interval Notation",
    "label": {
      "en": "At least (>=) and at most (<=) include the boundary; strictly greater (>) excludes it",
      "zh": "“至少(≥) / 最多(≤)”包含边界值，“大于(>) / 小于(<)”不包含边界值"
    },
    "startSec": 160,
    "endSec": 195,
    "match": "broader-concept"
  },
  "alg1_inequality_boundary_wrong_side": {
    "misconceptionId": "alg1_inequality_boundary_wrong_side",
    "videoId": "GPYIE5QAt48",
    "youtubeId": "GPYIE5QAt48",
    "url": "https://www.youtube.com/watch?v=GPYIE5QAt48&t=195s",
    "lessonCode": "alg1-m06",
    "title": "Algebra I — Module 6: Inequalities & Interval Notation",
    "label": {
      "en": "Plug a test point (like 0) into the original inequality to confirm which side works",
      "zh": "把测试点（例如 0）代回原不等式验证，就能立刻确认解在边界哪一侧"
    },
    "startSec": 195,
    "endSec": 230,
    "match": "broader-concept"
  }
});

function formatTimestampUrl(anchor) {
  if (!anchor) return null;
  if (anchor.url) return anchor.url;
  if (anchor.youtubeId || anchor.videoId) {
    const vid = anchor.youtubeId || anchor.videoId;
    const start = Number.isFinite(anchor.startSec) ? Math.max(0, Math.floor(anchor.startSec)) : 0;
    return `https://www.youtube.com/watch?v=${vid}&t=${start}s`;
  }
  return null;
}

function getVideoAnchor(misconceptionId) {
  if (!misconceptionId || typeof misconceptionId !== 'string') return null;
  const raw = VIDEO_ANCHORS[misconceptionId];
  if (!raw) return null;
  const startSec = Math.max(0, Math.floor(Number(raw.startSec) || 0));
  const endSec = Math.max(startSec, Math.floor(Number(raw.endSec) || startSec + 30));
  return {
    misconceptionId,
    videoId: raw.videoId || raw.youtubeId || null,
    youtubeId: raw.youtubeId || raw.videoId || null,
    lessonCode: raw.lessonCode || null,
    title: raw.title || null,
    label: raw.label || null,
    startSec,
    endSec,
    durationSec: Math.max(1, endSec - startSec),
    url: formatTimestampUrl({ ...raw, startSec }),
    match: raw.match || null,
  };
}

function attachVideoAnchor(payload, misconceptionId) {
  if (!payload || typeof payload !== 'object') return payload;
  const id = misconceptionId || payload.misconceptionId || payload.classifiedMisconceptionId || null;
  const videoAnchor = getVideoAnchor(id);
  if (!videoAnchor) return payload;
  return { ...payload, videoAnchor };
}

module.exports = {
  VIDEO_ANCHORS,
  getVideoAnchor,
  attachVideoAnchor,
};
