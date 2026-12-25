'use strict';

// These are optional contrasts after a recorded response, never graded items.
// Keep v1 rows immutable: reopening a prior result must not swap its story or choices.
const phases = [
  ['badges-rule-v1', [
    ['a kite workshop', 'kites', '只风筝', 'the whole class', '全班', 'kite', '只风筝', 11, 3, [0, 2]],
    ['a pottery studio', 'cups', '个杯子', 'the whole session', '整场活动', 'cup', '个杯子', 2, 7, [1, 0]],
  ]],
  ['keychains-rule-review-v1', [
    ['a wildlife park', 'visitors', '名访客', 'the whole group', '整组', 'visitor', '名访客', 4, 13, [2, 1]],
    ['a music festival', 'bands', '支乐队', 'the entire event', '整场活动', 'band', '支乐队', 15, 6, [0, 1]],
  ]],
  ['sticker-sheets-week-review-v1', [
    ['a robot race', 'robots', '台机器人', 'the whole team', '全队', 'robot', '台机器人', 5, 12, [2, 0]],
    ['a taco truck', 'tacos', '份玉米饼', 'the whole order', '整笔订单', 'taco', '份玉米饼', 14, 4, [1, 2]],
  ]],
];

function makeContrast(questionId, recordedAt) {
  const phase = phases.findIndex(([id]) => id === questionId);
  if (phase < 0 || typeof recordedAt !== 'string') return null;
  const time = Date.parse(recordedAt);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== recordedAt) return null;

  // Three separate base-six digits of the immutable first response select
  // one of two contexts and one of three billing rules per review. No new storage.
  const version = Math.abs(Math.floor(time / (6 ** phase))) % 6;
  const mode = version % 3;
  const [venue, units, counters, group, shared, unit, count, a, b, keys] =
    phases[phase][1][Math.floor(version / 3)];
  const once = 'once for ' + group;
  const each = 'for each ' + unit;
  const story = 'At ' + venue + ', the bill is $' + a + ' ' + (mode === 0 ? once : each)
    + ' plus $' + b + ' ' + (mode === 1 ? once : each) + '.';
  const fee = [a, b, 0][mode];
  const rate = a + b - fee;
  const options = Array.from({ length: 3 }, (_, i) => {
    const fixed = i === keys[0] ? a : i === keys[1] ? b : 0;
    const reason = fixed === fee ? 'correct' : fee === 0 ? 'once' : fixed === 0 ? 'repeat' : 'swap';
    return { label: fixed + ' + ' + (a + b - fixed) + ' × n', reason };
  });
  const total = fee + 2 * rate;
  return {
    story,
    ask: {
      en: 'Which expression gives the cost in dollars for n ' + units + '?',
      zh: '共 n ' + counters + '，哪个式子表示总费用（美元）？',
    },
    options,
    explain: {
      en: (fee ? 'Pay $' + fee + ' just once for ' + group + '. ' : 'Both fees apply to every ' + unit + '. ')
        + 'For two ' + units + ', the cost is ' + fee + ' + ' + rate + ' × 2 = $' + total + '.',
      zh: (fee ? shared + '只付一次 ' + fee + ' 美元。' : '每' + count + '都要付这两笔费用。')
        + '两' + counters + '共 ' + fee + ' + ' + rate + ' × 2 = ' + total + ' 美元。',
    },
  };
}

module.exports = { makeContrast };
