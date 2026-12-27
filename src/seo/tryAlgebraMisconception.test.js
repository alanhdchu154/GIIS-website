const fs = require('fs');
const path = require('path');

function mountTryAlgebra({ hash = '', search = '', savedRecord = null, useBeacon = true } = {}) {
  const html = fs.readFileSync(path.join(process.cwd(), 'public/try/algebra/index.html'), 'utf8');
  expect(html).not.toContain('@@');
  expect(html).not.toContain('__DOLLAR__');

  // Reset DOM & storage
  localStorage.clear();
  if (savedRecord) {
    localStorage.setItem('giis.algebra.free-review.v1', JSON.stringify(savedRecord));
  }
  window.history.replaceState({}, '', '/try/algebra/' + search + hash);
  window.scrollTo = jest.fn();

  const beaconCalls = [];
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: useBeacon ? jest.fn((url, blob) => {
      beaconCalls.push({ url, blob });
      return true;
    }) : undefined,
  });
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: async (_key, cb) => cb(),
    },
  });

  // Extract body markup + inline script
  const bodyMatch = html.match(/<body>([\s\S]*?)<script>/);
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  expect(bodyMatch).not.toBeNull();
  expect(scriptMatch).not.toBeNull();

  document.body.innerHTML = bodyMatch[1];
  // eslint-disable-next-line no-new-func
  new Function(scriptMatch[1])();

  return {
    api: window.__GIIS_ALGEBRA__,
    app: document.getElementById('app'),
    langBtn: document.getElementById('lang'),
    beaconCalls,
  };
}

describe('/try/algebra/ Misconception Diagnosis Engine (Layers 1–3)', () => {
  afterEach(() => {
    delete window.__GIIS_ALGEBRA__;
    document.body.innerHTML = '';
    localStorage.clear();
  });

  test('Layer 1: every wrong option across diagnostic, practice, and review items maps to a valid bilingual misconception', () => {
    const { api, langBtn } = mountTryAlgebra();
    const { MISCONCEPTIONS, questions, practice, reviewQuestion, setSavedForTest } = api;

    const validSteps = new Set(['read_quantities', 'write_rule', 'compute', 'compare']);
    for (const [id, entry] of Object.entries(MISCONCEPTIONS)) {
      expect(entry.id).toBe(id);
      expect(entry.bilingualLabel.en.length).toBeGreaterThan(3);
      expect(entry.bilingualLabel.zh.length).toBeGreaterThan(2);
      expect(entry.pinpointExplanation.en.length).toBeGreaterThan(10);
      expect(entry.pinpointExplanation.zh.length).toBeGreaterThan(6);
      expect(validSteps.has(entry.stepBroken)).toBe(true);
      expect(Array.isArray(entry.stepsIntact)).toBe(true);
      expect(entry.microCheck.prompt.en.length).toBeGreaterThan(5);
      expect(entry.microCheck.prompt.zh.length).toBeGreaterThan(4);
      expect(entry.microCheck.expected.en.length).toBeGreaterThan(4);
      expect(entry.microCheck.expected.zh.length).toBeGreaterThan(3);
    }

    const checkItems = (items) => {
      items.forEach((q) => {
        expect(Array.isArray(q.misconceptions)).toBe(true);
        expect(q.misconceptions).toHaveLength(q.choices.length);
        expect(q.misconceptions[q.key]).toBeNull();
        expect(Array.isArray(q.help)).toBe(true);
        expect(q.help).toHaveLength(q.choices.length);
        expect(q.help[q.key]).toBe('');
        q.choices.forEach((_, idx) => {
          if (idx !== q.key) {
            const mId = q.misconceptions[idx];
            expect(typeof mId).toBe('string');
            expect(MISCONCEPTIONS[mId]).toBeDefined();
            expect(q.help[idx].length).toBeGreaterThan(4);
          }
        });
      });
    };

    // Check in both zh-CN and en
    for (const run of ['zh', 'en']) {
      if (run === 'en') langBtn.click();
      checkItems(questions(2));
      checkItems(questions(1));
      checkItems(practice());

      // Check all Day-2 / Day-7 review items across versions 1, 2, 3 and skills 0..3
      const sampleAnswersBySkill = {
        0: [1, 2, 0, 0, 0, 1], // skill 0 wrong on transfer
        1: [1, 2, 0, 2, 1, 1], // skill 1 wrong on transfer
        2: [1, 2, 0, 2, 0, 0], // skill 2 wrong on transfer
        3: [1, 2, 0, 2, 0, 1], // all transfer right -> skill 3
      };
      for (const version of [1, 2, 3]) {
        const skillsToTest = version === 1 ? [0] : [0, 1, 2, 3];
        for (const sk of skillsToTest) {
          setSavedForTest({
            version,
            answers: sampleAnswersBySkill[sk],
            completedAt: '2026-12-20T12:00:00.000Z',
            reviews: {},
          });
          checkItems([reviewQuestion(1), reviewQuestion(7)]);
        }
      }
    }
  });

  test('Layer 2 & Layer 3: step-level breakdown, 5-second reflection micro-check, and Misconception Map grouping work end-to-end', () => {
    const { app, langBtn } = mountTryAlgebra({ hash: '#try-en' });

    const chooseAndSubmit = (choiceIdx) => {
      const opt = app.querySelector(`[data-choice="${choiceIdx}"]`);
      expect(opt).not.toBeNull();
      opt.click();
      app.querySelector('[data-act="submit"]').click();
    };
    const clickNext = () => app.querySelector('[data-act="next"]').click();

    // Q1 (Read quantity): correct (index 1 = '4')
    chooseAndSubmit(1);
    expect(app.querySelector('.step-chain')).toBeNull(); // no step-break on correct answer
    clickNext();

    // Q2 (Write rule): wrong (index 1 = '3 + 5 × h' -> alg1_rate_fixed_fee_swapped)
    chooseAndSubmit(1);
    const q2Chain = app.querySelector('.step-chain');
    expect(q2Chain).not.toBeNull();
    expect(q2Chain.querySelector('[data-step="read_quantities"]').dataset.state).toBe('intact');
    expect(q2Chain.querySelector('[data-step="write_rule"]').dataset.state).toBe('broken');
    expect(app.textContent).toContain('Why this choice happens:');
    // Tap optional 5-second reflection pill: concept mix-up
    const conceptPill = app.querySelector('[data-reflect="1"][data-tag="concept"]');
    expect(conceptPill).not.toBeNull();
    conceptPill.click();
    expect(app.querySelector('[data-reflect="1"][data-tag="concept"]').getAttribute('aria-pressed')).toBe('true');
    clickNext();

    // Q3 (Check budget): wrong (index 1 = '5' -> alg1_budget_round_up_over_limit)
    chooseAndSubmit(1);
    const q3Chain = app.querySelector('.step-chain');
    expect(q3Chain.querySelector('[data-step="read_quantities"]').dataset.state).toBe('intact');
    expect(q3Chain.querySelector('[data-step="write_rule"]').dataset.state).toBe('intact');
    expect(q3Chain.querySelector('[data-step="compute"]').dataset.state).toBe('broken');
    // Tag Q3 as arithmetic slip
    app.querySelector('[data-reflect="2"][data-tag="slip"]').click();
    clickNext();

    // Q4 (Transfer Read quantity): correct (index 2 = '5')
    chooseAndSubmit(2);
    // Q5 (Transfer Write rule): wrong (index 2 = '2 + 8 × n' -> SAME alg1_rate_fixed_fee_swapped as Q2!)
    chooseAndSubmit(2);
    // Q6 (Transfer Check budget): wrong (index 0 = '5' -> alg1_budget_round_up_over_limit)
    chooseAndSubmit(0);

    // Report & Misconception Map assertions
    const mapEl = app.querySelector('#misconception-map');
    expect(mapEl).not.toBeNull();
    expect(mapEl.textContent).toContain('What you already did right');
    expect(mapEl.textContent).toContain('Read the quantity');
    // Q2 & Q5 grouped into one root cause cluster
    const swapCluster = mapEl.querySelector('[data-misconception-id="alg1_rate_fixed_fee_swapped"]');
    expect(swapCluster).not.toBeNull();
    expect(swapCluster.textContent).toContain('2 missed questions share this exact root cause (Q2, Q5)');
    // Q3 separated as arithmetic slip
    expect(mapEl.querySelector('#slip-summary').textContent).toContain('Q3');

    // Now tag Q6 as arithmetic slip right from the report -> map updates live!
    const q6SlipPill = mapEl.querySelector('[data-reflect="5"][data-tag="slip"]');
    expect(q6SlipPill).not.toBeNull();
    q6SlipPill.click();
    const updatedMap = app.querySelector('#misconception-map');
    expect(updatedMap.querySelector('#slip-summary').textContent).toContain('Q6');
    expect(updatedMap.querySelector('[data-misconception-id="alg1_budget_round_up_over_limit"]')).toBeNull();

    // Switch to Chinese and verify bilingual Misconception Map parity
    langBtn.click();
    const zhMap = app.querySelector('#misconception-map');
    expect(zhMap.textContent).toContain('错因地图：为什么会错？');
    expect(zhMap.textContent).toContain('错的 2 题其实是同一个原因');
    expect(zhMap.textContent).toContain('与观念错误分开看');
  });

  test('Zero-PII funnel payload and backwards-compatible localStorage loading', () => {
    const legacySaved = {
      version: 3,
      answers: [1, 2, 0, 2, 1, 1],
      completedAt: '2026-12-24T15:00:00.000Z',
      reviews: {},
    };
    const { app, beaconCalls } = mountTryAlgebra({
      search: '?src=home',
      savedRecord: legacySaved,
    });

    // Legacy record without reflections loads cleanly without storageError
    expect(app.querySelector('[role="alert"]')).toBeNull();
    expect(app.querySelector('#misconception-map')).not.toBeNull();
    expect(app.querySelector('[data-misconception-id="alg1_fixed_fee_multiplied"]')).not.toBeNull();

    // Every funnel beacon stays strictly zero-PII ({ event, lang, source })
    expect(beaconCalls.length).toBeGreaterThanOrEqual(2);
    for (const call of beaconCalls) {
      expect(call.url).toBe('/api/public/self-study-funnel');
    }
    // Also verify exact JSON keys via fetch fallback
    const fetchPayloads = [];
    global.fetch = jest.fn((url, opts) => { fetchPayloads.push({ url, body: JSON.parse(opts.body) }); return Promise.resolve({ ok: true }); });
    mountTryAlgebra({ search: '?src=home', hash: '#try-en', useBeacon: false });
    expect(fetchPayloads.length).toBeGreaterThanOrEqual(2);
    for (const req of fetchPayloads) {
      expect(req.url).toBe('/api/public/self-study-funnel');
      expect(Object.keys(req.body).sort()).toEqual(['event', 'lang', 'source']);
    }
  });

  test('passes through new attribution ?src= values and falls back unknown values to other', () => {
    for (const src of ['yt', 'yt-shorts', 'microwave', 'pizza', 'percent']) {
      const fetchPayloads = [];
      global.fetch = jest.fn((url, opts) => {
        fetchPayloads.push({ url, body: JSON.parse(opts.body) });
        return Promise.resolve({ ok: true });
      });
      mountTryAlgebra({ search: '?src=' + src, hash: '#try-en', useBeacon: false });
      expect(fetchPayloads.length).toBeGreaterThanOrEqual(1);
      expect(fetchPayloads[0].body.source).toBe(src);
    }

    const unknownPayloads = [];
    global.fetch = jest.fn((url, opts) => {
      unknownPayloads.push({ url, body: JSON.parse(opts.body) });
      return Promise.resolve({ ok: true });
    });
    mountTryAlgebra({ search: '?src=unknown-campaign', hash: '#try-en', useBeacon: false });
    expect(unknownPayloads.length).toBeGreaterThanOrEqual(1);
    expect(unknownPayloads[0].body.source).toBe('other');

    const defaultPayloads = [];
    global.fetch = jest.fn((url, opts) => {
      defaultPayloads.push({ url, body: JSON.parse(opts.body) });
      return Promise.resolve({ ok: true });
    });
    mountTryAlgebra({ search: '', hash: '#try-en', useBeacon: false });
    expect(defaultPayloads.length).toBeGreaterThanOrEqual(1);
    expect(defaultPayloads[0].body.source).toBe('direct');
  });
});
