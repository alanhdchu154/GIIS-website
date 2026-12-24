#!/usr/bin/env node
// Read-only CLI summary for SelfStudyFunnelDaily (zero-PII anonymous daily counts).
// Usage:
//   node scripts/self-study-funnel-report.js
//   node scripts/self-study-funnel-report.js --days=7
//   node scripts/self-study-funnel-report.js --days=30 --json
require('../lib/resolveDatabaseUrl');
const prisma = require('../src/lib/prisma');
const { ALLOWED_EVENTS } = require('../src/routes/public-self-study-funnel');

function parseArgs(argv) {
  let days = 14;
  let json = false;
  for (const arg of argv) {
    if (arg === '--json') json = true;
    else if (arg.startsWith('--days=')) {
      const n = Number(arg.slice('--days='.length));
      if (Number.isInteger(n) && n > 0 && n <= 365) days = n;
    }
  }
  return { days, json };
}

function sinceUtcDay(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

function pad(val, width, right = false) {
  const s = String(val);
  return right ? s.padStart(width) : s.padEnd(width);
}

async function main() {
  const { days, json } = parseArgs(process.argv.slice(2));
  const sinceDay = sinceUtcDay(days);

  const rows = await prisma.selfStudyFunnelDaily.findMany({
    where: { day: { gte: sinceDay } },
    orderBy: [{ day: 'asc' }, { event: 'asc' }, { lang: 'asc' }, { source: 'asc' }],
  });

  if (json) {
    console.log(JSON.stringify({ sinceDay, days, rows }, null, 2));
    return;
  }

  console.log(`Self-Study Anonymous Daily Funnel (UTC >= ${sinceDay}, last ${days} days)`);
  if (rows.length === 0) {
    console.log('No funnel counts recorded in this window.');
    return;
  }

  const byDay = new Map();
  const byLang = new Map();
  const bySource = new Map();

  for (const r of rows) {
    if (!byDay.has(r.day)) byDay.set(r.day, {});
    byDay.get(r.day)[r.event] = (byDay.get(r.day)[r.event] || 0) + r.count;

    if (!byLang.has(r.lang)) byLang.set(r.lang, {});
    byLang.get(r.lang)[r.event] = (byLang.get(r.lang)[r.event] || 0) + r.count;

    if (!bySource.has(r.source)) bySource.set(r.source, {});
    bySource.get(r.source)[r.event] = (bySource.get(r.source)[r.event] || 0) + r.count;
  }

  const shortHeaders = {
    page_view: 'views',
    diagnostic_start: 'start',
    diagnostic_complete: 'done',
    report_view: 'report',
    followup_complete: 'extra',
    local_save_enabled: 'saved',
    day2_return: 'day2',
    day7_return: 'day7',
  };

  const cols = ALLOWED_EVENTS;
  const header = pad('UTC Day', 12) + cols.map((e) => pad(shortHeaders[e], 8, true)).join('');
  console.log(header);
  console.log('-'.repeat(header.length));

  const totals = {};
  for (const [day, counts] of byDay.entries()) {
    const line = pad(day, 12) + cols.map((e) => {
      const c = counts[e] || 0;
      totals[e] = (totals[e] || 0) + c;
      return pad(c, 8, true);
    }).join('');
    console.log(line);
  }
  console.log('-'.repeat(header.length));
  console.log(pad('TOTAL', 12) + cols.map((e) => pad(totals[e] || 0, 8, true)).join(''));

  console.log('\nBy Language:');
  for (const [lang, counts] of byLang.entries()) {
    console.log(pad(lang, 12) + cols.map((e) => pad(counts[e] || 0, 8, true)).join(''));
  }

  console.log('\nBy Source:');
  for (const [source, counts] of bySource.entries()) {
    console.log(pad(source, 12) + cols.map((e) => pad(counts[e] || 0, 8, true)).join(''));
  }
}

main()
  .catch((err) => {
    console.error('[self-study-funnel-report] failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
