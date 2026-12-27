const express = require('express');
const prisma = require('../lib/prisma');

const router = express.Router();

const ALLOWED_EVENTS = Object.freeze([
  'page_view',
  'diagnostic_start',
  'diagnostic_complete',
  'report_view',
  'followup_complete',
  'local_save_enabled',
  'day2_return',
  'day7_return',
]);

const ALLOWED_LANGS = Object.freeze(['zh', 'en']);

const ALLOWED_SOURCES = Object.freeze([
  'direct',
  'transfer-en',
  'transfer-zh',
  'guide-en',
  'guide-zh',
  'home',
  'courses',
  'yt',
  'yt-shorts',
  'microwave',
  'pizza',
  'percent',
  'other',
]);

const EVENT_SET = new Set(ALLOWED_EVENTS);
const LANG_SET = new Set(ALLOWED_LANGS);
const SOURCE_SET = new Set(ALLOWED_SOURCES);
const ALLOWED_KEYS = new Set(['event', 'lang', 'source']);

function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

// Zero-PII anonymous daily funnel counter for /try/algebra/.
// Never stores or logs IP, user-agent, cookies, email, student ID, or answers.
router.post('/', async (req, res, next) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Invalid funnel payload' });
    }

    const keys = Object.keys(body);
    if (keys.some((key) => !ALLOWED_KEYS.has(key))) {
      return res.status(400).json({ error: 'Unexpected fields in funnel payload' });
    }

    const { event, lang } = body;
    const rawSource = body.source;
    const source = rawSource === undefined || rawSource === '' ? 'direct' : rawSource;

    if (typeof event !== 'string' || !EVENT_SET.has(event)) {
      return res.status(400).json({ error: 'Invalid event' });
    }
    if (typeof lang !== 'string' || !LANG_SET.has(lang)) {
      return res.status(400).json({ error: 'Invalid lang' });
    }
    if (typeof source !== 'string' || !SOURCE_SET.has(source)) {
      return res.status(400).json({ error: 'Invalid source' });
    }

    const day = utcDay();
    await prisma.selfStudyFunnelDaily.upsert({
      where: {
        day_event_lang_source: { day, event, lang, source },
      },
      create: { day, event, lang, source, count: 1 },
      update: { count: { increment: 1 } },
    });

    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

router.ALLOWED_EVENTS = ALLOWED_EVENTS;
router.ALLOWED_LANGS = ALLOWED_LANGS;
router.ALLOWED_SOURCES = ALLOWED_SOURCES;
router.utcDay = utcDay;

module.exports = router;
