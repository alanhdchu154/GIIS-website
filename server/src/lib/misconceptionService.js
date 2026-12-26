'use strict';

// Shared bilingual Misconception Diagnosis Service.
// Reusable by BOTH /api/self-study and main-school routes (e.g. parent-data.js / courses.js)
// without any Prisma schema FK coupling.
const { CONCEPT_NODES, MISCONCEPTION_RULES } = require('../selfStudy/itemBank');
const { MISCONCEPTIONS } = require('../selfStudy/misconceptions');
const { getVideoAnchor } = require('../selfStudy/videoAnchors');

function resolveRule(misconceptionId) {
  if (!misconceptionId) return null;
  const fromBank = MISCONCEPTION_RULES[misconceptionId];
  if (fromBank) {
    return {
      misconceptionId: fromBank.misconceptionId,
      conceptNodeId: fromBank.conceptNodeId || null,
      unitSlug: fromBank.unitSlug || 'linear-word-problems',
      bilingualLabel: fromBank.bilingualLabel,
      pinpointExplanation: fromBank.pinpointExplanation,
      stepBroken: fromBank.stepBroken,
      stepsIntact: fromBank.stepsIntact || [],
      microCheck: fromBank.microCheck || null,
    };
  }
  const fromLegacy = MISCONCEPTIONS[misconceptionId];
  if (fromLegacy) {
    return {
      misconceptionId: fromLegacy.misconceptionId,
      conceptNodeId: null,
      unitSlug: 'linear-word-problems',
      bilingualLabel: fromLegacy.bilingualLabel,
      pinpointExplanation: fromLegacy.pinpointExplanation,
      stepBroken: fromLegacy.stepBroken,
      stepsIntact: fromLegacy.stepsIntact || [],
      microCheck: fromLegacy.microCheck || null,
    };
  }
  return null;
}

/**
 * Normalize a quiz attempt (either Self-Study diagnostic/quiz OR main-school ModuleQuizAttempt-shaped object)
 * into a unified bilingual Misconception Map summary.
 *
 * @param {object} attempt
 * @param {string} [attempt.source] - 'self_study' | 'main_school'
 * @param {string} [attempt.courseSlug]
 * @param {string|number} [attempt.moduleId]
 * @param {number} [attempt.score]
 * @param {number} [attempt.total]
 * @param {Array<object>} [attempt.answers] - [{ questionId, isCorrect, selectedChoice, correctChoice, misconceptionId, prompt }]
 */
function buildUnifiedMisconceptionSummary(attempt = {}) {
  const answers = Array.isArray(attempt.answers) ? attempt.answers : [];
  const totalQuestions = Number.isFinite(attempt.total) ? attempt.total : answers.length;
  const correctCount = Number.isFinite(attempt.score)
    ? attempt.score
    : answers.filter((a) => a && a.isCorrect === true).length;

  const diagnosedItems = [];
  const countsByMisconception = new Map();
  const conceptIds = new Set();

  for (let i = 0; i < answers.length; i += 1) {
    const ans = answers[i];
    if (!ans || ans.isCorrect === true) continue;
    const misconceptionId = ans.misconceptionId || ans.misconception?.misconceptionId || null;
    if (!misconceptionId) continue;

    const rule = resolveRule(misconceptionId);
    const videoAnchor = getVideoAnchor(misconceptionId);
    if (rule?.conceptNodeId) conceptIds.add(rule.conceptNodeId);

    countsByMisconception.set(misconceptionId, (countsByMisconception.get(misconceptionId) || 0) + 1);
    diagnosedItems.push({
      questionId: ans.questionId || 'q-' + (i + 1),
      prompt: ans.prompt || null,
      selectedChoice: ans.selectedChoice ?? null,
      correctChoice: ans.correctChoice ?? null,
      misconceptionId,
      unitSlug: rule?.unitSlug || 'linear-word-problems',
      conceptNodeId: rule?.conceptNodeId || null,
      bilingualLabel: rule?.bilingualLabel || { en: misconceptionId, zh: misconceptionId },
      pinpointExplanation: rule?.pinpointExplanation || null,
      stepBroken: rule?.stepBroken || null,
      stepsIntact: rule?.stepsIntact || [],
      microCheck: rule?.microCheck || null,
      videoAnchor: videoAnchor || null,
    });
  }

  const topMisconceptions = Array.from(countsByMisconception.entries())
    .map(([id, count]) => {
      const rule = resolveRule(id);
      return {
        misconceptionId: id,
        count,
        unitSlug: rule?.unitSlug || 'linear-word-problems',
        bilingualLabel: rule?.bilingualLabel || { en: id, zh: id },
        videoAnchor: getVideoAnchor(id) || null,
      };
    })
    .sort((a, b) => b.count - a.count);

  const affectedConcepts = Array.from(conceptIds)
    .map((cid) => CONCEPT_NODES[cid])
    .filter(Boolean)
    .map((c) => ({ id: c.id, title: c.title, unitSlug: c.unitSlug || 'linear-word-problems' }));

  const accuracyPct = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : null;

  return {
    source: attempt.source || 'self_study',
    courseSlug: attempt.courseSlug || 'algebra-i',
    moduleId: attempt.moduleId ?? null,
    score: correctCount,
    total: totalQuestions,
    accuracyPct,
    diagnosedCount: diagnosedItems.length,
    uniqueMisconceptions: topMisconceptions.length,
    topMisconceptions,
    affectedConcepts,
    items: diagnosedItems,
    summaryText: diagnosedItems.length === 0
      ? {
          en: 'No active misconceptions detected on this attempt.',
          zh: '本次作答未检出活跃错因。',
        }
      : {
          en: 'Detected ' + topMisconceptions.length + ' focus misconception(s) across ' + diagnosedItems.length + ' missed item(s).',
          zh: '在 ' + diagnosedItems.length + ' 道错题中定位出 ' + topMisconceptions.length + ' 类核心错因。',
        },
  };
}

/**
 * Convenience adapter for main-school ModuleQuizAttempt records
 * (e.g. { id, moduleId, courseSlug, score, total, answers: [...] }).
 */
function diagnoseModuleQuizAttempt(moduleQuizAttempt) {
  return buildUnifiedMisconceptionSummary({
    ...moduleQuizAttempt,
    source: 'main_school',
  });
}

module.exports = {
  resolveRule,
  buildUnifiedMisconceptionSummary,
  diagnoseModuleQuizAttempt,
};
