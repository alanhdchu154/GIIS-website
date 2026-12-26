'use strict';

const { MISCONCEPTION_RULES } = require('./itemBank');
const { MISCONCEPTIONS } = require('./misconceptions');
const { extractMasteryMap } = require('./adaptiveEngine');

function labelForMisconception(id) {
  const rule = MISCONCEPTION_RULES[id] || MISCONCEPTIONS[id];
  return {
    labelEn: rule?.bilingualLabel?.en || id,
    labelZh: rule?.bilingualLabel?.zh || id,
  };
}

function toScoreSummary(correct, total) {
  const c = Number(correct);
  const t = Number(total);
  if (!Number.isFinite(c) || !Number.isFinite(t) || t <= 0) return null;
  return {
    correct: c,
    total: t,
    percent: Math.round((c / t) * 100),
  };
}

function extractDiagnosticScore(diagnostic) {
  if (!diagnostic || typeof diagnostic !== 'object') return null;
  if (Number.isFinite(diagnostic.scoreCorrect) && Number.isFinite(diagnostic.scoreTotal)) {
    return toScoreSummary(diagnostic.scoreCorrect, diagnostic.scoreTotal);
  }
  if (Array.isArray(diagnostic.items) && diagnostic.items.length > 0) {
    const correct = diagnostic.items.filter((x) => x && x.correct).length;
    return toScoreSummary(correct, diagnostic.items.length);
  }
  if (Array.isArray(diagnostic.results) && diagnostic.results.length > 0) {
    const correct = diagnostic.results.filter((x) => x && x.correct).length;
    return toScoreSummary(correct, diagnostic.results.length);
  }
  return null;
}

function extractCheckScore(section) {
  if (!section || typeof section !== 'object') return null;
  if (Number.isFinite(section.correct) && Number.isFinite(section.total)) {
    return toScoreSummary(section.correct, section.total);
  }
  if (Number.isFinite(section.score) && Number.isFinite(section.total)) {
    return toScoreSummary(section.score, section.total);
  }
  if (section.answers && typeof section.answers === 'object') {
    const vals = Object.values(section.answers);
    if (vals.length > 0) {
      const correct = vals.filter((v) => v && v.correct).length;
      return toScoreSummary(correct, vals.length);
    }
  }
  return null;
}

function extractDiagnosedIds(progress) {
  const ids = new Set();
  const masteryMap = extractMasteryMap(progress?.delayedReview);
  for (const id of Object.keys(masteryMap)) {
    if (id) ids.add(id);
  }
  const diag = progress?.diagnostic;
  if (diag && typeof diag === 'object') {
    if (Array.isArray(diag.misconceptionIds)) {
      for (const id of diag.misconceptionIds) if (id) ids.add(id);
    }
    if (Array.isArray(diag.items)) {
      for (const item of diag.items) {
        if (item?.misconceptionId) ids.add(item.misconceptionId);
      }
    }
    if (Array.isArray(diag.results)) {
      for (const item of diag.results) {
        if (item?.misconceptionId) ids.add(item.misconceptionId);
      }
    }
    if (diag.misconceptionMap && Array.isArray(diag.misconceptionMap.clusters)) {
      for (const c of diag.misconceptionMap.clusters) {
        if (c?.misconceptionId) ids.add(c.misconceptionId);
      }
    }
  }
  const handoffIds = progress?.delayedReview?.handoffMeta?.misconceptionIds;
  if (Array.isArray(handoffIds)) {
    for (const id of handoffIds) if (id) ids.add(id);
  }
  return ids;
}

/**
 * Computes quantified Before vs. After mastery proof metrics from SelfStudyProgress.
 */
function computeMasteryDelta(progress) {
  const masteryMap = extractMasteryMap(progress?.delayedReview);
  const diagnosedIds = extractDiagnosedIds(progress);

  let clearedCount = 0;
  let clearingCount = 0;
  let activeCount = 0;
  const clearedItems = [];

  for (const id of diagnosedIds) {
    const entry = masteryMap[id];
    const status = entry?.status || 'active';
    if (status === 'cleared') {
      clearedCount += 1;
      const labels = labelForMisconception(id);
      clearedItems.push({
        misconceptionId: id,
        labelEn: labels.labelEn,
        labelZh: labels.labelZh,
        clearedAt: entry?.clearedAt || entry?.updatedAt || null,
      });
    } else if (status === 'clearing') {
      clearingCount += 1;
    } else {
      activeCount += 1;
    }
  }

  const initialIndependentScore =
    extractDiagnosticScore(progress?.diagnostic) ||
    toScoreSummary(
      progress?.delayedReview?.handoffMeta?.scoreCorrect,
      progress?.delayedReview?.handoffMeta?.scoreTotal
    );

  const latestIndependentScore =
    extractCheckScore(progress?.exam) ||
    extractCheckScore(progress?.delayedReview) ||
    extractCheckScore(progress?.independentCheck) ||
    null;

  const hasScoreGain =
    Boolean(initialIndependentScore && latestIndependentScore) &&
    latestIndependentScore.percent > initialIndependentScore.percent;

  return {
    initialMisconceptionCount: diagnosedIds.size,
    clearedCount,
    activeCount,
    clearingCount,
    initialIndependentScore,
    latestIndependentScore,
    clearedItems,
    hasImprovement: clearedCount > 0 || clearingCount > 0 || hasScoreGain,
  };
}

module.exports = {
  computeMasteryDelta,
  labelForMisconception,
};
