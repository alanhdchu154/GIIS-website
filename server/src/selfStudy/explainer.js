'use strict';

const { MISCONCEPTION_RULES } = require('./itemBank');
const { MISCONCEPTIONS } = require('./misconceptions');
const { getVideoAnchor } = require('./videoAnchors');

const MAX_LLM_CALLS_PER_ORDER_PER_DAY = 12;
const ALLOWED_LANGS = new Set(['en', 'zh']);
const ALLOWED_STYLES = new Set(['counterexample', 'visual', 'step-by-step']);

// In-memory safety guard when running without a DB SelfStudyEvent counter
const memoryRateMap = new Map();

function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function resolveRule(misconceptionId) {
  const rule = MISCONCEPTION_RULES[misconceptionId] || MISCONCEPTIONS[misconceptionId];
  if (!rule) {
    throw new Error(`Unknown misconceptionId: ${misconceptionId}`);
  }
  return rule;
}

function buildCacheKey({ itemId, misconceptionId, lang, style }) {
  return `${String(itemId || 'generic').trim()}::${misconceptionId}::${lang}::${style}`;
}

function buildDeterministicExplanation({ rule, lang, style, stepBroken, stepsIntact, studentAttempt }) {
  const isZh = lang === 'zh';
  const baseCounter = rule.altCounterexample?.[lang] || rule.pinpointExplanation?.[lang] || '';
  const baseQuestion = rule.altGuidingQuestion?.[lang]
    || rule.microCheck?.prompt?.[lang]
    || (isZh ? '你能把你的答案代回题目条件验证一次吗？' : 'Can you plug your answer back into the problem condition to verify?');

  let counterexample = baseCounter;
  if (style === 'visual') {
    counterexample = isZh
      ? `【图解拆步】先画一条“固定费 + 每次累加”的价目条：${baseCounter}`
      : `[Visual check] Picture a receipt with two separate lines (one-time fee vs. repeating rate): ${baseCounter}`;
  } else if (style === 'step-by-step') {
    const intactNote = Array.isArray(stepsIntact) && stepsIntact.length > 0
      ? (isZh ? `（已做对：${stepsIntact.join('、')}；断点：${stepBroken || rule.stepBroken}）` : `(Intact: ${stepsIntact.join(', ')}; broke at: ${stepBroken || rule.stepBroken}) `)
      : '';
    counterexample = `${intactNote}${baseCounter}`;
  }

  if (studentAttempt && typeof studentAttempt === 'string' && studentAttempt.trim()) {
    const attemptSnippet = studentAttempt.trim().slice(0, 60);
    counterexample = isZh
      ? `针对你的思路「${attemptSnippet}」：${counterexample}`
      : `For your attempt "${attemptSnippet}": ${counterexample}`;
  }

  return {
    counterexample,
    guidingQuestion: baseQuestion,
    classifiedMisconceptionId: rule.misconceptionId,
  };
}

async function isOverDailyLlmCap({ prisma, orderId, now }) {
  if (!orderId) return false;
  const day = utcDay(now);
  const memKey = `${orderId}::${day}`;
  const memCount = memoryRateMap.get(memKey) || 0;
  if (memCount >= MAX_LLM_CALLS_PER_ORDER_PER_DAY) return true;

  if (prisma?.selfStudyEvent?.count) {
    const startOfDay = new Date(`${day}T00:00:00.000Z`);
    const dbCount = await prisma.selfStudyEvent.count({
      where: {
        orderId,
        type: 'layer4_llm_explain',
        createdAt: { gte: startOfDay },
      },
    });
    if (dbCount >= MAX_LLM_CALLS_PER_ORDER_PER_DAY) {
      memoryRateMap.set(memKey, dbCount);
      return true;
    }
  }
  return false;
}

async function recordLlmUsage({ prisma, orderId, cacheKey, now }) {
  if (!orderId) return;
  const day = utcDay(now);
  const memKey = `${orderId}::${day}`;
  memoryRateMap.set(memKey, (memoryRateMap.get(memKey) || 0) + 1);
  if (prisma?.selfStudyEvent?.create) {
    try {
      await prisma.selfStudyEvent.create({
        data: {
          orderId,
          type: 'layer4_llm_explain',
          payloadDigest: cacheKey.slice(0, 120),
          metadata: { cacheKey, day },
        },
      });
    } catch (_) {
      // Non-fatal telemetry logging
    }
  }
}

async function callConstrainedLlm({
  rule,
  itemId,
  stepBroken,
  stepsIntact,
  studentAttempt,
  lang,
  style,
  env,
  fetchImpl,
}) {
  const useXai = Boolean(env.XAI_API_KEY);
  const apiKey = env.XAI_API_KEY || env.OPENAI_API_KEY;
  if (!apiKey || typeof fetchImpl !== 'function') return null;

  const endpoint = useXai
    ? (env.XAI_API_BASE || 'https://api.x.ai/v1/chat/completions')
    : (env.OPENAI_API_BASE || 'https://api.openai.com/v1/chat/completions');
  const model = useXai
    ? (env.XAI_EXPLAIN_MODEL || 'grok-3-mini')
    : (env.OPENAI_EXPLAIN_MODEL || 'gpt-4o-mini');

  const systemPrompt = [
    'You are GIIS Layer-4 Constrained Math Explainer.',
    'You MUST stay strictly locked to the provided misconceptionId, stepBroken, and stepsIntact.',
    'Do NOT write a long lecture. Return ONLY valid JSON with exact keys:',
    '{"counterexample":"<1 short everyday counterexample, <= 240 chars>","guidingQuestion":"<1 short guiding question, <= 180 chars>","classifiedMisconceptionId":"<valid misconceptionId>"}',
    `Respond in ${lang === 'zh' ? 'Simplified Chinese' : 'English'}. Style: ${style}.`,
  ].join(' ');

  const userPayload = JSON.stringify({
    itemId,
    misconceptionId: rule.misconceptionId,
    stepBroken: stepBroken || rule.stepBroken,
    stepsIntact: Array.isArray(stepsIntact) ? stepsIntact : rule.stepsIntact,
    distractorRule: rule.distractorRule,
    studentAttempt: studentAttempt ? String(studentAttempt).slice(0, 120) : null,
  });

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 260,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPayload },
        ],
      }),
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res || !res.ok) return null;
    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content;
    if (typeof rawContent !== 'string') return null;
    const parsed = JSON.parse(rawContent);
    if (
      typeof parsed?.counterexample !== 'string' ||
      parsed.counterexample.trim().length < 8 ||
      parsed.counterexample.length > 400 ||
      typeof parsed?.guidingQuestion !== 'string' ||
      parsed.guidingQuestion.trim().length < 6 ||
      parsed.guidingQuestion.length > 300
    ) {
      return null;
    }
    const candidateId = parsed.classifiedMisconceptionId;
    const classifiedMisconceptionId = (candidateId && (MISCONCEPTION_RULES[candidateId] || MISCONCEPTIONS[candidateId]))
      ? candidateId
      : rule.misconceptionId;

    return {
      counterexample: parsed.counterexample.trim(),
      guidingQuestion: parsed.guidingQuestion.trim(),
      classifiedMisconceptionId,
    };
  } catch (_) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function explainMisconception({
  prisma,
  orderId = null,
  itemId = 'generic',
  misconceptionId,
  stepBroken = null,
  stepsIntact = null,
  studentAttempt = null,
  lang = 'en',
  style = 'counterexample',
  env = process.env,
  fetchImpl = global.fetch,
  now = new Date(),
}) {
  const rule = resolveRule(misconceptionId);
  const normLang = ALLOWED_LANGS.has(lang) ? lang : 'en';
  const normStyle = ALLOWED_STYLES.has(style) ? style : 'counterexample';
  const normItemId = String(itemId || 'generic').trim().slice(0, 80) || 'generic';
  const hasCustomAttempt = typeof studentAttempt === 'string' && studentAttempt.trim().length > 0;
  const cacheKey = buildCacheKey({
    itemId: normItemId,
    misconceptionId: rule.misconceptionId,
    lang: normLang,
    style: normStyle,
  });
  const videoAnchor = getVideoAnchor(rule.misconceptionId);

  // 1. Check Postgres cache first (skip cache only if custom open-ended studentAttempt is passed)
  if (!hasCustomAttempt && prisma?.selfStudyExplanationCache?.findUnique) {
    const cached = await prisma.selfStudyExplanationCache.findUnique({ where: { cacheKey } });
    if (cached) {
      if (prisma.selfStudyExplanationCache.update) {
        await prisma.selfStudyExplanationCache.update({
          where: { cacheKey },
          data: { hitCount: { increment: 1 } },
        });
      }
      return {
        cacheKey,
        itemId: cached.itemId,
        misconceptionId: cached.misconceptionId,
        lang: cached.lang,
        style: cached.style,
        counterexample: cached.counterexample,
        guidingQuestion: cached.guidingQuestion,
        classifiedMisconceptionId: cached.classifiedMisconceptionId || cached.misconceptionId,
        source: cached.source,
        cacheHit: true,
        rateLimited: false,
        hitCount: (cached.hitCount || 0) + 1,
        ...(videoAnchor ? { videoAnchor } : {}),
      };
    }
  }

  // 2. Check per-order daily LLM cost cap
  const rateLimited = await isOverDailyLlmCap({ prisma, orderId, now });

  // 3. Try constrained Layer-4 LLM if key is configured and under cap
  let generated = null;
  let source = 'deterministic';
  if (!rateLimited && (env.XAI_API_KEY || env.OPENAI_API_KEY)) {
    generated = await callConstrainedLlm({
      rule,
      itemId: normItemId,
      stepBroken,
      stepsIntact,
      studentAttempt,
      lang: normLang,
      style: normStyle,
      env,
      fetchImpl,
    });
    if (generated) {
      source = 'llm';
      await recordLlmUsage({ prisma, orderId, cacheKey, now });
    }
  }

  // 4. Deterministic zero-cost fallback
  if (!generated) {
    generated = buildDeterministicExplanation({
      rule,
      lang: normLang,
      style: normStyle,
      stepBroken,
      stepsIntact,
      studentAttempt,
    });
    source = 'deterministic';
  }

  // 5. Write back to Postgres cache (for standard reusable keys)
  if (!hasCustomAttempt && prisma?.selfStudyExplanationCache?.upsert) {
    await prisma.selfStudyExplanationCache.upsert({
      where: { cacheKey },
      create: {
        cacheKey,
        itemId: normItemId,
        misconceptionId: rule.misconceptionId,
        lang: normLang,
        style: normStyle,
        counterexample: generated.counterexample,
        guidingQuestion: generated.guidingQuestion,
        classifiedMisconceptionId: generated.classifiedMisconceptionId,
        source,
        hitCount: 1,
      },
      update: {
        counterexample: generated.counterexample,
        guidingQuestion: generated.guidingQuestion,
        classifiedMisconceptionId: generated.classifiedMisconceptionId,
        source,
        hitCount: { increment: 1 },
      },
    });
  }

  return {
    cacheKey,
    itemId: normItemId,
    misconceptionId: rule.misconceptionId,
    lang: normLang,
    style: normStyle,
    counterexample: generated.counterexample,
    guidingQuestion: generated.guidingQuestion,
    classifiedMisconceptionId: generated.classifiedMisconceptionId,
    source,
    cacheHit: false,
    rateLimited,
    hitCount: 1,
    ...(videoAnchor ? { videoAnchor } : {}),
  };
}

function resetMemoryRateLimitForTest() {
  memoryRateMap.clear();
}

module.exports = {
  MAX_LLM_CALLS_PER_ORDER_PER_DAY,
  buildCacheKey,
  explainMisconception,
  resetMemoryRateLimitForTest,
};
