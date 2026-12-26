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
