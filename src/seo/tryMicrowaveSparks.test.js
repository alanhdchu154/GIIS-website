const fs = require('fs');
const path = require('path');

const FILE = path.join(process.cwd(), 'public/try/microwave-sparks/index.html');
const IDS = [
  'phys_metal_melts_from_heat',
  'phys_microwaves_are_hot_air',
  'phys_food_burns_metal',
  'phys_all_metal_always_sparks',
  'phys_walls_are_plastic',
  'phys_waves_only_hit_center',
  'phys_heavier_metal_sparks_more',
  'phys_foil_is_flammable_paper',
  'phys_shape_does_not_matter',
];

function html() {
  return fs.readFileSync(FILE, 'utf8');
}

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

function mount({ search = '' } = {}) {
  window.history.replaceState({}, '', '/try/microwave-sparks/' + search);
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
  const markup = html();
  const body = markup.match(/<body>([\s\S]*?)<script>/);
  const script = markup.match(/<script>\n([\s\S]*?)<\/script>/);
  expect(body).not.toBeNull();
  expect(script).not.toBeNull();
  document.body.innerHTML = body[1];
  // eslint-disable-next-line no-new-func
  new Function(script[1])();
  return { beaconCalls };
}

function answerCurrent({ wrong }) {
  const buttons = [...document.querySelectorAll('#opts button.opt')];
  const target = buttons.find((btn) => {
    const oi = Number(btn.getAttribute('data-oi'));
    // The correct option is the only one rendered without a misconception id after answering,
    // so decide from the source data instead: click, then inspect feedback if needed.
    return wrong ? oi !== correctIndex() : oi === correctIndex();
  });
  target.click();
}

let questionIndex = 0;
function correctIndex() {
  const markup = html();
  const blocks = [...markup.matchAll(/q: \{ en: "([^"]+)"/g)];
  const qText = document.getElementById('qtext').textContent;
  const qi = blocks.findIndex((m) => m[1] === qText || markup.includes(qText));
  // Options are shuffled in the DOM; find the correct option by matching its English or Chinese text.
  const qBlock = markup.split('var Q = [')[1].split('var MIS')[0];
  const questions = qBlock.split(/\n    \{\n/).slice(1);
  const current = questions.find((q) => q.includes('en: "' + qText + '"') || q.includes('zh: "' + qText + '"'));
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

describe('/try/microwave-sparks/ Misconception Check', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('is an indexable static page with canonical, LearningResource JSON-LD, CSP and next links', () => {
    const markup = html();
    const doc = new DOMParser().parseFromString(markup, 'text/html');
    expect(doc.querySelector('meta[name="robots"]').getAttribute('content')).toBe('index,follow');
    expect(doc.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://genesisideas.school/try/microwave-sparks/');
    expect(doc.querySelector('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toContain("connect-src 'self'");
    expect(doc.querySelector('meta[property="og:url"]').getAttribute('content')).toBe('https://genesisideas.school/try/microwave-sparks/');
    const ld = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
    expect(ld['@type']).toBe('LearningResource');
    expect(ld.url).toBe('https://genesisideas.school/try/microwave-sparks/');
    expect(doc.getElementById('linkAlgebra').getAttribute('href')).toBe('https://genesisideas.school/try/algebra/?src=microwave');
    expect(doc.getElementById('linkLessons').getAttribute('href')).toBe('https://genesisideas.school/lessons');
    expect(markup).toContain('/api/public/self-study-funnel');
    expect(markup).not.toMatch(/localStorage|document\.cookie|sessionStorage/);
    const sitemap = fs.readFileSync(path.join(process.cwd(), 'public/sitemap.xml'), 'utf8');
    expect(sitemap).toContain('<loc>https://genesisideas.school/try/microwave-sparks/</loc>');
  });

  test('keeps all 9 bilingual misconception ids and the safety note', () => {
    const markup = html();
    const found = [...markup.matchAll(/id: "(phys_[a-z_]+)"/g)].map((m) => m[1]);
    expect(found.sort()).toEqual([...IDS].sort());
    IDS.forEach((id) => {
      const at = markup.indexOf('id: "' + id + '"');
      const slice = markup.slice(at, at + 900);
      expect(slice).toMatch(/why: \{ en: "/);
      expect(slice).toMatch(/zh: "/);
      expect(slice).toMatch(/brk: [012]/);
    });
    expect(markup).toContain('Never put metal in a microwave');
    expect(markup).toContain('請勿真的把金屬放進微波爐測試');
    expect(markup).toContain('Misconception Map');
    expect(markup).toContain('錯因地圖');
  });

  test('records only zero-PII funnel fields and passes through allowlisted ?src=yt-shorts', async () => {
    const { beaconCalls } = mount({ search: '?src=yt-shorts' });
    document.getElementById('startBtn').click();

    for (let i = 0; i < 3; i++) {
      const buttons = [...document.querySelectorAll('#opts button.opt')];
      expect(buttons).toHaveLength(4);
      const correct = correctIndex();
      const pick = i === 0 ? buttons.find((b) => Number(b.getAttribute('data-oi')) !== correct) : buttons.find((b) => Number(b.getAttribute('data-oi')) === correct);
      pick.click();
      if (i === 0) {
        expect(document.getElementById('feedback').hidden).toBe(false);
        expect(document.querySelectorAll('#steps li')).toHaveLength(3);
        expect(document.querySelectorAll('#steps li.break')).toHaveLength(1);
        expect(document.getElementById('reflect').hidden).toBe(false);
        expect(document.querySelectorAll('#pills button')).toHaveLength(3);
        expect(document.querySelector('#fbTitle .tag')).toBeNull();
        expect(document.getElementById('fbTitle').getAttribute('data-misconception-id')).toMatch(/^phys_/);
        expect(document.body.textContent).not.toMatch(/\bphys_[a-z_]+\b/);
      }
      document.getElementById('nextBtn').click();
    }

    expect(document.getElementById('map').hidden).toBe(false);
    expect(document.getElementById('mapBody').textContent.length).toBeGreaterThan(20);
    expect(document.getElementById('safety').textContent).toMatch(/microwave/i);

    const sent = await payloads(beaconCalls);
    expect(sent.map((p) => p.event)).toEqual(['page_view', 'diagnostic_start', 'diagnostic_complete', 'report_view']);
    sent.forEach((p) => {
      expect(Object.keys(p).sort()).toEqual(['event', 'lang', 'source']);
      expect(['en', 'zh']).toContain(p.lang);
      expect(p.source).toBe('yt-shorts');
    });
  });

  test('uses direct when no src is present, passes through allowlisted sources, and maps unknown to other', async () => {
    let mounted = mount();
    let sent = await payloads(mounted.beaconCalls);
    expect(sent).toEqual([{ event: 'page_view', lang: 'en', source: 'direct' }]);

    for (const src of ['courses', 'yt', 'yt-shorts', 'microwave', 'pizza', 'percent']) {
      document.body.innerHTML = '';
      mounted = mount({ search: '?src=' + src });
      sent = await payloads(mounted.beaconCalls);
      expect(sent[0].source).toBe(src);
    }

    document.body.innerHTML = '';
    mounted = mount({ search: '?src=unknown-campaign' });
    sent = await payloads(mounted.beaconCalls);
    expect(sent[0].source).toBe('other');
  });

  test('switches the visible copy to Traditional Chinese', () => {
    mount();
    document.getElementById('langZH').click();
    expect(document.documentElement.lang).toBe('zh-Hant');
    expect(document.getElementById('introTitle').textContent).toBe('為什麼金屬放微波爐會起火花？');
    expect(document.getElementById('linkAlgebra').textContent).toContain('代數');
  });
});

