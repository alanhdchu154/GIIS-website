'use strict';

const express = require('express');
const prisma = require('../lib/prisma');
const { MISCONCEPTION_RULES } = require('../selfStudy/itemBank');
const { MISCONCEPTIONS } = require('../selfStudy/misconceptions');

const router = express.Router();
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const ALLOWED_EVENTS = Object.freeze([
  'trigger',
  'reflection_slip',
  'reflection_concept',
  'micro_check_shown',
  'micro_check_passed',
  'explain_another_way',
  'explain_layer4_shown',
  'explain_layer4_passed',
]);

const ALLOWED_SUBJECTS = Object.freeze(['algebra-1', 'pre-algebra', 'geometry', 'algebra-2']);
const ALLOWED_LANGS = Object.freeze(['en', 'zh']);
const EVENT_TO_FIELD = Object.freeze({
  trigger: 'triggerCount',
  reflection_slip: 'slipCount',
  reflection_concept: 'conceptCount',
  micro_check_shown: 'microCheckShown',
  micro_check_passed: 'microCheckPassed',
  explain_another_way: 'explainAnotherWayCount',
  explain_layer4_shown: 'explainLayer4Shown',
  explain_layer4_passed: 'explainLayer4Passed',
});
const ALLOWED_KEYS = new Set(['event', 'subject', 'itemId', 'misconceptionId', 'lang']);

const LOW_LIFT_THRESHOLD = 0.60;
const LOW_LIFT_MIN_SAMPLES = 5;

function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function isValidMisconceptionId(id) {
  return typeof id === 'string' && Boolean(MISCONCEPTION_RULES[id] || MISCONCEPTIONS[id]);
}

function computeMisconceptionStats(rows) {
  const byKey = new Map();
  for (const row of rows) {
    const key = `${row.subject}::${row.itemId}::${row.misconceptionId}`;
    const cur = byKey.get(key) || {
      subject: row.subject,
      itemId: row.itemId,
      misconceptionId: row.misconceptionId,
      triggerCount: 0,
      slipCount: 0,
      conceptCount: 0,
      microCheckShown: 0,
      microCheckPassed: 0,
      explainAnotherWayCount: 0,
      explainLayer4Shown: 0,
      explainLayer4Passed: 0,
    };
    cur.triggerCount += row.triggerCount || 0;
    cur.slipCount += row.slipCount || 0;
    cur.conceptCount += row.conceptCount || 0;
    cur.microCheckShown += row.microCheckShown || 0;
    cur.microCheckPassed += row.microCheckPassed || 0;
    cur.explainAnotherWayCount += row.explainAnotherWayCount || 0;
    cur.explainLayer4Shown += row.explainLayer4Shown || 0;
    cur.explainLayer4Passed += row.explainLayer4Passed || 0;
    byKey.set(key, cur);
  }

  const items = [];
  const lowLiftAlerts = [];

  for (const entry of byKey.values()) {
    const reflectionTotal = entry.slipCount + entry.conceptCount;
    const layer4Lift = entry.explainLayer4Shown > 0
      ? Number((entry.explainLayer4Passed / entry.explainLayer4Shown).toFixed(4))
      : null;
    const explanationLift = entry.microCheckShown > 0
      ? Number((entry.microCheckPassed / entry.microCheckShown).toFixed(4))
      : null;
    const slipRatio = reflectionTotal > 0
      ? Number((entry.slipCount / reflectionTotal).toFixed(4))
      : null;
    const conceptRatio = reflectionTotal > 0
      ? Number((entry.conceptCount / reflectionTotal).toFixed(4))
      : null;

    const stat = {
      ...entry,
      explanationLift,
      layer4Lift,
      slipRatio,
      conceptRatio,
    };
    items.push(stat);

    if (
      entry.microCheckShown >= LOW_LIFT_MIN_SAMPLES &&
      explanationLift !== null &&
      explanationLift < LOW_LIFT_THRESHOLD
    ) {
      lowLiftAlerts.push({
        subject: entry.subject,
        itemId: entry.itemId,
        misconceptionId: entry.misconceptionId,
        microCheckShown: entry.microCheckShown,
        microCheckPassed: entry.microCheckPassed,
        explanationLift,
      });
    }
  }

  items.sort((a, b) => b.triggerCount - a.triggerCount);
  lowLiftAlerts.sort((a, b) => a.explanationLift - b.explanationLift);

  return { items, lowLiftAlerts };
}

router.post('/misconception-telemetry', asyncHandler(async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Invalid telemetry payload' });
  }
  const keys = Object.keys(body);
  if (keys.some((k) => !ALLOWED_KEYS.has(k))) {
    return res.status(400).json({ error: 'Unexpected fields in telemetry payload' });
  }

  const { event, misconceptionId } = body;
  const subject = body.subject || 'algebra-1';
  const lang = body.lang || 'en';
  const itemId = typeof body.itemId === 'string' ? body.itemId.trim().slice(0, 80) : '';

  if (typeof event !== 'string' || !EVENT_TO_FIELD[event]) {
    return res.status(400).json({ error: 'Invalid event' });
  }
  if (!ALLOWED_SUBJECTS.includes(subject)) {
    return res.status(400).json({ error: 'Invalid subject' });
  }
  if (!ALLOWED_LANGS.includes(lang)) {
    return res.status(400).json({ error: 'Invalid lang' });
  }
  if (!itemId || !/^[a-zA-Z0-9._:-]+$/.test(itemId)) {
    return res.status(400).json({ error: 'Invalid itemId' });
  }
  if (!isValidMisconceptionId(misconceptionId)) {
    return res.status(400).json({ error: 'Invalid misconceptionId' });
  }

  const day = utcDay();
  const field = EVENT_TO_FIELD[event];

  await prisma.misconceptionStatsDaily.upsert({
    where: {
      day_subject_itemId_misconceptionId_lang: {
        day,
        subject,
        itemId,
        misconceptionId,
        lang,
      },
    },
    create: {
      day,
      subject,
      itemId,
      misconceptionId,
      lang,
      [field]: 1,
    },
    update: {
      [field]: { increment: 1 },
    },
  });

  return res.status(204).end();
}));

router.get('/misconception-stats', asyncHandler(async (req, res) => {
  const subject = req.query?.subject;
  const rawDays = Number(req.query?.days || 30);
  const days = Number.isFinite(rawDays) ? Math.min(Math.max(Math.floor(rawDays), 1), 365) : 30;
  const cutoff = utcDay(new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000));

  const where = { day: { gte: cutoff } };
  if (subject && ALLOWED_SUBJECTS.includes(subject)) {
    where.subject = subject;
  }

  const rows = await prisma.misconceptionStatsDaily.findMany({ where });
  const { items, lowLiftAlerts } = computeMisconceptionStats(rows);

  return res.json({
    days,
    since: cutoff,
    subject: where.subject || 'all',
    thresholds: {
      lowLiftThreshold: LOW_LIFT_THRESHOLD,
      minSamples: LOW_LIFT_MIN_SAMPLES,
    },
    items,
    lowLiftAlerts,
  });
}));

router.ALLOWED_EVENTS = ALLOWED_EVENTS;
router.ALLOWED_SUBJECTS = ALLOWED_SUBJECTS;
router.ALLOWED_LANGS = ALLOWED_LANGS;
router.computeMisconceptionStats = computeMisconceptionStats;
router.utcDay = utcDay;

module.exports = router;
