const fs = require('fs');
const path = require('path');

// Internal misconception codes look like phys_food_burns_metal / geom_linear_area_scaling /
// pct_additive_cancel / alg1_rate_as_quantity. None of them may appear in visible text.
const CODE_RE = /\b(?:phys|geom|pct|alg\d*|math|sci)_[a-z0-9]+(?:_[a-z0-9]+)+\b/i;
const GENERIC_SNAKE_RE = /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/;

const PAGES = [
  { name: '/try/microwave-sparks/', dir: 'microwave-sparks', end: 'var MIS' },
  { name: '/try/pizza-area/', dir: 'pizza-area', end: 'var lang =' },
  { name: '/try/percent-trap/', dir: 'percent-trap', end: 'var lang =' },
];

function readPage(dir) {
  return fs.readFileSync(path.join(process.cwd(), 'public/try', dir, 'index.html'), 'utf8');
}

function mount(dir) {
  window.history.replaceState({}, '', '/try/' + dir + '/');
  window.scrollTo = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: jest.fn(() => true) });
  const markup = readPage(dir);
  const body = markup.match(/<body>([\s\S]*?)<script>/);
  const script = markup.match(/<script>\n([\s\S]*?)<\/script>/);
  expect(body).not.toBeNull();
  expect(script).not.toBeNull();
  document.body.innerHTML = body[1];
  // eslint-disable-next-line no-new-func
  new Function(script[1])();
  return markup;
}

// Parse the question bank: for each question, the option texts, ids and which one is correct.
function parseQuestions(markup, end) {
  const qBlock = markup.split('var Q = [')[1].split(end)[0];
  return qBlock.split(/\n    \{\n/).slice(1).map((q) =>
    q.split(/\n        \{/).slice(1).map((o) => {
      const t = o.match(/t: \{ en: "([^"]*)",\s*zh: "([^"]*)"/);
      const why = o.match(/why: \{ en: "([^"]*)",\s*zh: "([^"]*)"/);
      const id = o.match(/id: "([a-z0-9_]+)"/);
      return {
        correct: /correct: true/.test(o),
        texts: [t[1], t[2]],
        id: id ? id[1] : null,
        why: why ? { en: why[1], zh: why[2] } : null,
      };
    })
  );
}

function buttonFor(option) {
  const buttons = [...document.querySelectorAll('#opts button.opt')];
  const btn = buttons.find((b) => option.texts.includes(b.querySelectorAll('span')[1].textContent));
  expect(btn).toBeDefined();
  return btn;
}

function visibleText() {
  return document.body.textContent;
}

function expectNoCodes(where) {
  const text = visibleText();
  const hit = text.match(CODE_RE) || text.match(GENERIC_SNAKE_RE);
  if (hit) throw new Error(where + ': internal code visible on screen: ' + hit[0]);
  expect(document.querySelectorAll('.tag')).toHaveLength(0);
}

describe.each(PAGES)('$name hides internal misconception codes', (page) => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test.each(['en', 'zh'])('every wrong option in %s shows a human-readable explanation and no code, including the result map', (lang) => {
    const markup = readPage(page.dir);
    const questions = parseQuestions(markup, page.end);
    expect(questions).toHaveLength(3);
    questions.forEach((opts) => {
      expect(opts).toHaveLength(4);
      expect(opts.filter((o) => o.correct)).toHaveLength(1);
    });

    let checked = 0;
    questions.forEach((opts, qi) => {
      opts.forEach((wrongOpt) => {
        if (wrongOpt.correct) return;
        document.body.innerHTML = '';
        mount(page.dir);
        if (lang === 'zh') document.getElementById('langZH').click();
        document.getElementById('startBtn').click();

        for (let i = 0; i < 3; i++) {
          const pick = i === qi ? wrongOpt : questions[i].find((o) => o.correct);
          buttonFor(pick).click();

          if (i === qi) {
            const fb = document.getElementById('feedback');
            expect(fb.hidden).toBe(false);
            expect(document.getElementById('fbText').textContent).toContain(wrongOpt.why[lang]);
            expect(document.getElementById('fbTitle').getAttribute('data-misconception-id')).toBe(wrongOpt.id);
            // Switch language while the wrong-answer feedback is on screen, then switch back.
            const other = lang === 'zh' ? 'langEN' : 'langZH';
            const otherLang = lang === 'zh' ? 'en' : 'zh';
            document.getElementById(other).click();
            expect(document.getElementById('fbText').textContent).toContain(wrongOpt.why[otherLang]);
            expectNoCodes(page.name + ' feedback ' + otherLang + ' q' + (qi + 1) + ' ' + wrongOpt.id);
            document.getElementById(lang === 'zh' ? 'langZH' : 'langEN').click();
            expect(document.getElementById('fbText').textContent).toContain(wrongOpt.why[lang]);
            expectNoCodes(page.name + ' feedback ' + lang + ' q' + (qi + 1) + ' ' + wrongOpt.id);
          } else {
            expect(document.getElementById('fbTitle').hasAttribute('data-misconception-id')).toBe(false);
          }
          document.getElementById('nextBtn').click();
        }

        const map = document.getElementById('map');
        expect(map.hidden).toBe(false);
        const mapBody = document.getElementById('mapBody');
        expect(mapBody.textContent).toContain(wrongOpt.why[lang]);
        const entry = mapBody.querySelector('[data-misconception-id="' + wrongOpt.id + '"]');
        expect(entry).not.toBeNull();
        expect(entry.textContent).toContain(wrongOpt.why[lang]);
        expectNoCodes(page.name + ' map ' + lang + ' q' + (qi + 1) + ' ' + wrongOpt.id);

        const other = lang === 'zh' ? 'langEN' : 'langZH';
        const otherLang = lang === 'zh' ? 'en' : 'zh';
        document.getElementById(other).click();
        expect(document.getElementById('mapBody').textContent).toContain(wrongOpt.why[otherLang]);
        expectNoCodes(page.name + ' map ' + otherLang + ' q' + (qi + 1) + ' ' + wrongOpt.id);
        checked++;
      });
    });
    expect(checked).toBe(9);
  });
});

describe('/try/algebra/ hides internal misconception codes', () => {
  function mountAlgebra(hash) {
    localStorage.clear();
    window.history.replaceState({}, '', '/try/algebra/' + hash);
    window.scrollTo = jest.fn();
    Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: jest.fn(() => true) });
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: async (_k, cb) => cb() } });
    const markup = readPage('algebra');
    document.body.innerHTML = markup.match(/<body>([\s\S]*?)<script>/)[1];
    // eslint-disable-next-line no-new-func
    new Function(markup.match(/<script>([\s\S]*?)<\/script>/)[1])();
    return { api: window.__GIIS_ALGEBRA__, app: document.getElementById('app') };
  }

  afterEach(() => {
    delete window.__GIIS_ALGEBRA__;
    document.body.innerHTML = '';
    localStorage.clear();
  });

  test.each(['#try-en', '#try-zh'])('every wrong diagnostic choice in %s renders readable labels without codes', (hash) => {
    const probe = mountAlgebra(hash);
    const keys = probe.api.questions().slice(0, 6).map((q) => ({ key: q.key, n: q.choices.length, mis: q.misconceptions }));
    let checked = 0;
    keys.forEach((info, qi) => {
      for (let choice = 0; choice < info.n; choice++) {
        if (choice === info.key) continue;
        document.body.innerHTML = '';
        delete window.__GIIS_ALGEBRA__;
        const { app } = mountAlgebra(hash);
        for (let i = 0; i < 6; i++) {
          const pick = i === qi ? choice : keys[i].key;
          const opt = app.querySelector('[data-choice="' + pick + '"]');
          expect(opt).not.toBeNull();
          opt.click();
          app.querySelector('[data-act="submit"]').click();
          if (i === qi) {
            expectNoCodes('/try/algebra/ ' + hash + ' feedback q' + (qi + 1) + ' choice ' + choice);
            const langBtn = document.getElementById('lang');
            langBtn.click();
            expectNoCodes('/try/algebra/ toggled feedback q' + (qi + 1) + ' choice ' + choice);
            langBtn.click();
          }
          const next = app.querySelector('[data-act="next"]');
          if (next) next.click();
        }
        expect(app.querySelector('#misconception-map')).not.toBeNull();
        expectNoCodes('/try/algebra/ ' + hash + ' report q' + (qi + 1) + ' choice ' + choice);
        document.getElementById('lang').click();
        expectNoCodes('/try/algebra/ toggled report q' + (qi + 1) + ' choice ' + choice);
        checked++;
      }
    });
    expect(checked).toBeGreaterThanOrEqual(6);
  });
});
