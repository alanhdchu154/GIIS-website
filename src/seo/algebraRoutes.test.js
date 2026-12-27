import fs from 'fs';
import { runInNewContext } from 'vm';

// Four diagnostic routes on /try/algebra/, keyed by nextSkill():
// 0 read the quantity, 1 write the rule, 2 check a budget (apply the rule), 3 compare two plans (all correct).
const markup = fs.readFileSync('public/try/algebra/index.html', 'utf8');
const script = new DOMParser().parseFromString(markup, 'text/html').querySelector('script').textContent;
const KEY = 'giis.algebra.free-review.v1';
const hasZh = s => /[\u4e00-\u9fff]/.test(s);
const hasEn = s => /[A-Za-z]{3,}/.test(s);

function memoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return { store, api: {
    getItem: name => (store.has(name) ? store.get(name) : null),
    setItem: (name, value) => store.set(name, String(value)),
    removeItem: name => store.delete(name),
  } };
}

function open({ hash = '#try-en', storage = memoryStorage() } = {}) {
  const doc = new DOMParser().parseFromString(markup, 'text/html');
  const context = {
    document: doc,
    window: { addEventListener: jest.fn(), scrollTo: jest.fn() },
    location: { hash, search: '' },
    navigator: { locks: { request: async (_n, action) => action() } },
    localStorage: storage.api,
  };
  runInNewContext(script + '\n;globalThis.__api={questions,practice,reviewQuestion,remediationFor,nextSkill,' +
    'setLang:v=>{lang=v},setSaved:v=>{saved=v}};', context);
  const act = name => doc.querySelector('[data-act="' + name + '"]').click();
  const choose = i => doc.querySelector('[data-choice="' + i + '"]').click();
  return { doc, api: context.__api, act, choose, storage };
}

// Guided answers correct; transfer answers chosen per route.
const ROUTE_ANSWERS = {
  0: [2, 2, 0, 0, 0, 1],
  1: [2, 2, 0, 2, 1, 1],
  2: [2, 2, 0, 2, 0, 0],
  3: [2, 2, 0, 2, 0, 1],
};

function reachReport(route, opts) {
  const page = open(opts);
  const a = ROUTE_ANSWERS[route];
  for (let i = 0; i < 6; i++) {
    page.choose(a[i]);
    page.act('submit');
    if (i < 3) page.act('next');
  }
  expect(page.doc.querySelector('#summary')).not.toBeNull();
  return page;
}

const daysAgo = n => new Date(Date.now() - n * 86400000).toISOString();

describe('all four diagnostic routes have complete bilingual remediation, follow-up and delayed review', () => {
  test.each([0, 1, 2, 3])('route %i resolves to its own follow-up with guided remediation in both languages', route => {
    const page = reachReport(route);
    const { api, doc, act } = page;
    const answers = ROUTE_ANSWERS[route];
    expect(api.nextSkill(answers)).toBe(route);
    act('extra');
    const panel = doc.querySelector('#remediation');
    expect(panel).not.toBeNull();
    const follow = api.practice()[route];
    expect(doc.querySelector('.passage').textContent).toBe(follow.story);
    const en = { title: panel.querySelector('h2').textContent, steps: [...panel.querySelectorAll('p')].map(p => p.textContent) };
    doc.getElementById('lang').click();
    const zhPanel = doc.querySelector('#remediation');
    const zh = { title: zhPanel.querySelector('h2').textContent, steps: [...zhPanel.querySelectorAll('p')].map(p => p.textContent) };
    expect(en.steps.length).toBeGreaterThanOrEqual(3);
    expect(zh.steps).toHaveLength(en.steps.length);
    expect(hasZh(zh.title)).toBe(true);
    for (const s of en.steps) { expect(s.trim()).not.toBe(''); expect(hasEn(s)).toBe(true); }
    for (const s of zh.steps) { expect(s.trim()).not.toBe(''); expect(hasZh(s)).toBe(true); }
    expect(zh.title).not.toBe(en.title);
    zh.steps.forEach((s, i) => expect(s).not.toBe(en.steps[i]));
    // Follow-up explanation exists in both languages.
    api.setLang('en'); const enExplain = api.practice()[route].explain;
    api.setLang('zh-CN'); const zhExplain = api.practice()[route].explain;
    expect(hasEn(enExplain)).toBe(true);
    expect(hasZh(zhExplain)).toBe(true);
  });

  test('remediation titles are distinct across the four routes', () => {
    const { api } = open();
    api.setLang('en');
    const titles = [0, 1, 2, 3].map(r => api.remediationFor(r, ROUTE_ANSWERS[r]).title);
    expect(new Set(titles).size).toBe(4);
  });

  test.each([[2, 0, 'This time the answer was 5'], [2, 2, 'This time the answer was 6'],
    [1, 1, '(8 + 2) × n'], [1, 2, '2 + 8 × n']])(
    'route %i explains the specific wrong choice %i', (route, choice, needle) => {
      const answers = [...ROUTE_ANSWERS[route]];
      answers[route + 3] = choice;
      const { api } = open();
      api.setLang('en');
      expect(api.remediationFor(route, answers).steps[0]).toContain(needle);
      api.setLang('zh-CN');
      expect(hasZh(api.remediationFor(route, answers).steps[0])).toBe(true);
    });

  test.each([[2, 0], [2, 2], [1, 1], [1, 2]])('report advice for route %i names mistake %i', (route, choice) => {
    const answers = [...ROUTE_ANSWERS[route]];
    answers[route + 3] = choice;
    const page = open();
    for (let i = 0; i < 6; i++) { page.choose(answers[i]); page.act('submit'); if (i < 3) page.act('next'); }
    const { api } = page;
    api.setLang('en');
    const expected = api.remediationFor(route, answers).steps[0];
    page.doc.getElementById('lang').click();
    page.doc.getElementById('lang').click();
    expect(page.doc.querySelector('#advice').textContent).toContain(expected);
  });

  test.each([0, 1, 2, 3])('route %i has distinct day-2 and day-7 reviews in both languages (new version 3 records)', route => {
    const { api } = open();
    api.setSaved({ version: 3, answers: ROUTE_ANSWERS[route], completedAt: daysAgo(8), reviews: {} });
    const d2 = api.reviewQuestion(1), d7 = api.reviewQuestion(7);
    expect(d2.story).not.toBe(d7.story);
    for (const q of [d2, d7]) {
      expect(q.choices).toHaveLength(3);
      expect(new Set(q.choices).size).toBe(3);
      expect([0, 1, 2]).toContain(q.key);
      api.setLang('en'); const en = api.reviewQuestion(q === d2 ? 1 : 7);
      expect(hasEn(en.ask)).toBe(true); expect(hasEn(en.explain)).toBe(true);
      api.setLang('zh-CN'); const zh = api.reviewQuestion(q === d2 ? 1 : 7);
      expect(hasZh(zh.ask)).toBe(true); expect(hasZh(zh.explain)).toBe(true);
    }
    api.setLang('en');
    const stories = [0, 1, 2, 3].flatMap(r => {
      api.setSaved({ version: 3, answers: ROUTE_ANSWERS[r], completedAt: daysAgo(8), reviews: {} });
      return [api.reviewQuestion(1).story, api.reviewQuestion(7).story];
    });
    expect(new Set(stories).size).toBe(8);
  });
});

describe('math correctness of every item on routes 2 and 3', () => {
  const budget = (total, fixed, rate) => Math.floor((total - fixed) / rate);
  function items(route) {
    const { api } = open();
    api.setLang('en');
    api.setSaved({ version: 3, answers: ROUTE_ANSWERS[route], completedAt: daysAgo(8), reviews: {} });
    return { base: api.questions()[route + 3], follow: api.practice()[route], day2: api.reviewQuestion(1), day7: api.reviewQuestion(7) };
  }

  test('route 2 budget items: keyed option equals floor((budget - fixed fee) / unit price)', () => {
    const it = items(2);
    const specs = { base: [26, 7, 4], follow: [32, 6, 5], day2: [27, 3, 4], day7: [47, 5, 6] };
    for (const [name, [total, fixed, rate]] of Object.entries(specs)) {
      const q = it[name];
      const dollars = [...q.story.matchAll(/\$(\d+)/g)].map(m => Number(m[1]));
      expect(dollars).toEqual(expect.arrayContaining([total, fixed, rate]));
      const answer = budget(total, fixed, rate);
      expect(Number(q.choices[q.key])).toBe(answer);
      // One more always exceeds the budget; the answer itself fits.
      expect(fixed + rate * answer).toBeLessThanOrEqual(total);
      expect(fixed + rate * (answer + 1)).toBeGreaterThan(total);
      // Distractors are wrong and each matches a known slip (round up, or ignore the fixed fee).
      q.choices.forEach((c, i) => { if (i !== q.key) expect(Number(c)).not.toBe(answer); });
    }
  });

  test('route 3 compare-plans items: keyed option is where both totals match', () => {
    const it = items(3);
    // [fixedA, rateA, fixedB, rateB]
    const specs = { follow: [4, 5, 10, 2], day2: [5, 2, 1, 3], day7: [0, 20, 10, 18] };
    for (const [name, [fa, ra, fb, rb]] of Object.entries(specs)) {
      const q = it[name];
      const n = (fb - fa) / (ra - rb);
      expect(Number.isInteger(n) && n > 0).toBe(true);
      expect(fa + ra * n).toBe(fb + rb * n);
      expect(Number(q.choices[q.key])).toBe(n);
      q.choices.forEach((c, i) => {
        if (i !== q.key) { const m = Number(c); expect(fa + ra * m).not.toBe(fb + rb * m); }
      });
    }
  });

  test.each([2, 3])('route %i follow-up wrong choices carry targeted bilingual help', route => {
    const { api } = open();
    for (const lang of ['en', 'zh-CN']) {
      api.setLang(lang);
      const q = api.practice()[route];
      expect(q.help).toHaveLength(3);
      q.help.forEach((h, i) => {
        if (i === q.key) expect(h).toBe('');
        else { expect(h.trim()).not.toBe(''); expect(lang === 'en' ? hasEn(h) : hasZh(h)).toBe(true); }
      });
    }
  });
});

describe('anti-shortcut invariants', () => {
  test.each([0, 1, 2, 3])('route %i never repeats a correct answer across base, follow-up, day-2 and day-7', route => {
    const { api } = open();
    api.setLang('en');
    api.setSaved({ version: 3, answers: ROUTE_ANSWERS[route], completedAt: daysAgo(8), reviews: {} });
    // Route 3 has no diagnostic item of its own: it is the all-correct challenge.
    const list = [...(route < 3 ? [api.questions()[route + 3]] : []), api.practice()[route], api.reviewQuestion(1), api.reviewQuestion(7)];
    const correct = list.map(q => q.choices[q.key].replace(/ (seats|lanes)$/, ''));
    expect(new Set(correct).size).toBe(correct.length);
    // Correct option positions vary within the route.
    expect(new Set(list.map(q => q.key)).size).toBeGreaterThanOrEqual(2);
    // Stories are all different.
    expect(new Set(list.map(q => q.story)).size).toBe(list.length);
  });

  test('correct positions across all new version-3 review items are not concentrated on one letter', () => {
    const { api } = open();
    const keys = [2, 3].flatMap(r => {
      api.setSaved({ version: 3, answers: ROUTE_ANSWERS[r], completedAt: daysAgo(8), reviews: {} });
      return [api.reviewQuestion(1).key, api.reviewQuestion(7).key];
    });
    expect(new Set(keys).size).toBe(3);
  });
});

describe('saved-record compatibility and invariants', () => {
  test('previously saved version 2 records keep their original budget and compare-plans reviews', () => {
    const { api } = open();
    api.setLang('en');
    api.setSaved({ version: 2, answers: ROUTE_ANSWERS[2], completedAt: daysAgo(8), reviews: {} });
    expect(api.reviewQuestion(1).story).toContain('Ana');
    expect(api.reviewQuestion(7).story).toContain('Pat');
    api.setSaved({ version: 2, answers: ROUTE_ANSWERS[3], completedAt: daysAgo(8), reviews: {} });
    expect(api.reviewQuestion(1).story).toContain('Shop A');
    expect(api.reviewQuestion(7).story).toContain('Plan A');
  });

  test('version 1 records still use the original reading reviews', () => {
    const { api } = open();
    api.setSaved({ version: 1, answers: ROUTE_ANSWERS[3], completedAt: daysAgo(8), reviews: {} });
    expect(api.reviewQuestion(1).story).toContain('Delivery costs');
    expect(api.reviewQuestion(7).story).toContain('scooter');
  });

  test('a stored version 2 record still loads, and a new save writes version 3', async () => {
    const v2 = { version: 2, answers: ROUTE_ANSWERS[2], completedAt: daysAgo(8), reviews: {} };
    const storage = memoryStorage({ [KEY]: JSON.stringify(v2) });
    const restored = open({ hash: '', storage });
    expect(restored.doc.querySelector('#summary')).not.toBeNull();
    expect(JSON.parse(storage.store.get(KEY)).version).toBe(2);

    const fresh = memoryStorage();
    const page = reachReport(3, { storage: fresh });
    page.act('save-report');
    await new Promise(r => setTimeout(r, 20));
    expect(JSON.parse(fresh.store.get(KEY)).version).toBe(3);
    const again = open({ hash: '', storage: fresh });
    expect(again.doc.querySelector('#summary')).not.toBeNull();
  });

  test('page is indexable with canonical, same-origin connect-src, and no form or third-party scripts', () => {
    const html = new DOMParser().parseFromString(markup, 'text/html');
    expect(html.querySelector('meta[name="robots"]').content).toBe('index,follow');
    expect(html.querySelector('link[rel="canonical"]').href).toBe('https://genesisideas.school/try/algebra/');
    expect(html.querySelector('meta[http-equiv="Content-Security-Policy"]').content)
      .toBe("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; connect-src 'self'");
    expect(html.querySelector('form, script[src], iframe')).toBeNull();
    expect(markup).not.toMatch(/sessionStorage|indexedDB|document\.cookie|XMLHttpRequest/);
  });
});
