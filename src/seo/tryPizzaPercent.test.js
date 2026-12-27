const fs = require('fs');
const path = require('path');

const PAGES = [
  {
    name: '/try/pizza-area/',
    file: path.join(process.cwd(), 'public/try/pizza-area/index.html'),
    url: 'https://genesisideas.school/try/pizza-area/',
    shortUrl: 'https://www.youtube.com/shorts/akfRorcF_08',
    algebraHref: '/try/algebra/?src=pizza',
    algebraAbsHref: 'https://genesisideas.school/try/algebra/?src=pizza',
    idPrefix: 'geom_',
    zhTitle: '一個 16 吋披薩，還是兩個 8 吋披薩？',
    ids: [
      'geom_linear_area_scaling',
      'geom_more_pieces_more_food',
      'geom_circumference_not_area',
      'geom_diameter_as_radius',
      'geom_double_radius_not_square',
      'geom_half_diameter_squared_error',
      'geom_transfer_linear_k',
      'geom_transfer_double_k',
      'geom_transfer_additive_diff',
    ],
  },
  {
    name: '/try/percent-trap/',
    file: path.join(process.cwd(), 'public/try/percent-trap/index.html'),
    url: 'https://genesisideas.school/try/percent-trap/',
    shortUrl: 'https://www.youtube.com/shorts/bLfKnL54fiw',
    algebraHref: '/try/algebra/?src=percent',
    algebraAbsHref: 'https://genesisideas.school/try/algebra/?src=percent',
    idPrefix: 'pct_',
    zhTitle: '為什麼先漲 20% 再跌 20% 反而虧錢？',
    ids: [
      'pct_additive_cancel',
      'pct_gain_from_larger_base',
      'pct_subtract_from_base_twice',
      'pct_symmetric_recovery',
      'pct_confused_with_96_diff',
      'pct_smaller_recovery_needed',
      'pct_add_stacked_discounts',
      'pct_multiply_discounts_directly',
      'pct_confuse_paid_with_saved',
    ],
  },
];

function blobText(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(blob);
  });
}

async function payloads(calls) {
  const out = [];
  for (const call of calls) {
    expect(call.url).toBe('/api/public/self-study-funnel');
    out.push(JSON.parse(await blobText(call.blob)));
  }
  return out;
}

function mount(page, { search = '' } = {}) {
  window.history.replaceState({}, '', page.name + search);
  window.scrollTo = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  const beaconCalls = [];
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: jest.fn((url, blob) => {
      beaconCalls.push({ url, blob });
      return true;
    }),
  });
  const markup = fs.readFileSync(page.file, 'utf8');
  const body = markup.match(/<body>([\s\S]*?)<script>/);
  const script = markup.match(/<script>\n([\s\S]*?)<\/script>/);
  expect(body).not.toBeNull();
  expect(script).not.toBeNull();
  document.body.innerHTML = body[1];
  // eslint-disable-next-line no-new-func
  new Function(script[1])();
  return { beaconCalls, markup };
}

function correctIndex(markup) {
  const qText = document.getElementById('qtext').textContent;
  const qBlock = markup.split('var Q = [')[1].split('var lang =')[0];
  const questions = qBlock.split(/\n    \{\n/).slice(1);
  const current = questions.find((q) => q.includes('en: ' + JSON.stringify(qText)) || q.includes('zh: ' + JSON.stringify(qText)));
  const options = current.split(/\n        \{/).slice(1);
  const correct = options.findIndex((o) => /correct: true/.test(o));
  const texts = options.map((o) => {
    const m = o.match(/t: \{ en: "([^"]*)",\s*zh: "([^"]*)"/);
    return [m[1], m[2]];
  });
  const buttons = [...document.querySelectorAll('#opts button.opt')];
  const btn = buttons.find((b) => texts[correct].includes(b.querySelectorAll('span')[1].textContent));
  return Number(btn.getAttribute('data-oi'));
}

describe.each(PAGES)('$name Misconception Check', (page) => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('is an indexable static page with canonical, OG/Twitter, LearningResource JSON-LD, GIIS crest, CSP, print styles, and sitemap entry', () => {
    const markup = fs.readFileSync(page.file, 'utf8');
    const doc = new DOMParser().parseFromString(markup, 'text/html');

    expect(doc.documentElement.lang).toBe('en');
    expect(doc.title).toMatch(/GIIS$/);
    expect(doc.querySelector('meta[name="robots"]').getAttribute('content')).toBe('index,follow');
    expect(doc.querySelector('link[rel="canonical"]').getAttribute('href')).toBe(page.url);
    expect(doc.querySelector('meta[name="description"]').getAttribute('content').trim().length).toBeGreaterThan(60);
    expect(doc.querySelector('meta[property="og:url"]').getAttribute('content')).toBe(page.url);
    expect(doc.querySelector('meta[property="og:title"]').getAttribute('content')).toBe(doc.title);
    expect(doc.querySelector('meta[name="twitter:card"]').getAttribute('content')).toBe('summary');

    const csp = doc.querySelector('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("img-src 'self' data:");

    const crest = doc.querySelector('header img.crest');
    expect(crest).not.toBeNull();
    expect(crest.getAttribute('src')).toBe('/giis-crest.png');
    expect(fs.existsSync(path.join(process.cwd(), 'public', 'giis-crest.png'))).toBe(true);
    expect(markup).toContain('@media print');

    const ld = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
    expect(ld['@type']).toBe('LearningResource');
    expect(ld.url).toBe(page.url);

    expect(doc.getElementById('watchShort').getAttribute('href')).toBe(page.shortUrl);
    expect(doc.getElementById('mapAlgebraCta').getAttribute('href')).toBe(page.algebraHref);
    expect(doc.getElementById('linkAlgebra').getAttribute('href')).toBe(page.algebraAbsHref);
    expect(doc.getElementById('linkLessons').getAttribute('href')).toBe('https://genesisideas.school/lessons');

    expect(markup).toContain('/api/public/self-study-funnel');
    expect(markup).not.toMatch(/localStorage|document\.cookie|sessionStorage/);

    const sitemap = fs.readFileSync(path.join(process.cwd(), 'public/sitemap.xml'), 'utf8');
    expect(sitemap).toContain('<loc>' + page.url + '</loc>');
  });

  test('keeps all 9 bilingual misconception ids with break points', () => {
    const markup = fs.readFileSync(page.file, 'utf8');
    const re = new RegExp('id: "(' + page.idPrefix + '[a-z0-9_]+)"', 'g');
    const found = [...markup.matchAll(re)].map((m) => m[1]);
    expect(found.sort()).toEqual([...page.ids].sort());
    page.ids.forEach((id) => {
      const at = markup.indexOf('id: "' + id + '"');
      const slice = markup.slice(at, at + 900);
      expect(slice).toMatch(/why: \{ en: "/);
      expect(slice).toMatch(/zh: "/);
      expect(slice).toMatch(/brk: [012]/);
    });
    expect(markup).toContain('Misconception Map');
    expect(markup).toContain('錯因地圖');
  });

  test('walks through 3-layer diagnosis, renders report CTA to /try/algebra/, and sends zero-PII funnel events', async () => {
    const { beaconCalls, markup } = mount(page, { search: '?src=yt-shorts' });
    document.getElementById('startBtn').click();

    for (let i = 0; i < 3; i++) {
      const buttons = [...document.querySelectorAll('#opts button.opt')];
      expect(buttons).toHaveLength(4);
      const correct = correctIndex(markup);
      const pick =
        i === 0
          ? buttons.find((b) => Number(b.getAttribute('data-oi')) !== correct)
          : buttons.find((b) => Number(b.getAttribute('data-oi')) === correct);
      pick.click();
      if (i === 0) {
        expect(document.getElementById('feedback').hidden).toBe(false);
        expect(document.querySelectorAll('#steps li')).toHaveLength(3);
        expect(document.querySelectorAll('#steps li.break')).toHaveLength(1);
        expect(document.getElementById('reflect').hidden).toBe(false);
        expect(document.querySelectorAll('#pills button')).toHaveLength(3);
        expect(document.querySelector('#fbTitle .tag')).toBeNull();
        expect(document.getElementById('fbTitle').getAttribute('data-misconception-id').startsWith(page.idPrefix)).toBe(true);
        expect(document.body.textContent).not.toMatch(/\b(?:geom|pct)_[a-z0-9_]+\b/);
      }
      document.getElementById('nextBtn').click();
    }

    expect(document.getElementById('map').hidden).toBe(false);
    expect(document.getElementById('mapBody').textContent.length).toBeGreaterThan(20);
    expect(document.getElementById('mapAlgebraCta').getAttribute('href')).toBe(page.algebraHref);
    expect(document.getElementById('mapAlgebraCta').textContent).toMatch(/Algebra I/i);

    const sent = await payloads(beaconCalls);
    expect(sent.map((p) => p.event)).toEqual(['page_view', 'diagnostic_start', 'diagnostic_complete', 'report_view']);
    sent.forEach((p) => {
      expect(Object.keys(p).sort()).toEqual(['event', 'lang', 'source']);
      expect(['en', 'zh']).toContain(p.lang);
      expect(p.source).toBe('yt-shorts');
    });
  });

  test('uses direct when no src is present, passes through allowlisted sources, and maps unknown to other', async () => {
    let mounted = mount(page);
    let sent = await payloads(mounted.beaconCalls);
    expect(sent).toEqual([{ event: 'page_view', lang: 'en', source: 'direct' }]);

    for (const src of ['home', 'yt', 'yt-shorts', 'microwave', 'pizza', 'percent']) {
      document.body.innerHTML = '';
      mounted = mount(page, { search: '?src=' + src });
      sent = await payloads(mounted.beaconCalls);
      expect(sent[0].source).toBe(src);
    }

    document.body.innerHTML = '';
    mounted = mount(page, { search: '?src=unknown-campaign' });
    sent = await payloads(mounted.beaconCalls);
    expect(sent[0].source).toBe('other');
  });

  test('switches visible copy to Traditional Chinese', () => {
    mount(page);
    document.getElementById('langZH').click();
    expect(document.documentElement.lang).toBe('zh-Hant');
    expect(document.getElementById('introTitle').textContent).toBe(page.zhTitle);
    expect(document.getElementById('linkAlgebra').textContent).toContain('代數');
  });
});
