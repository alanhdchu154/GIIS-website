import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import fs from 'fs';
import { runInNewContext } from 'vm';
import { render as renderPage } from '../../scripts/render-search-pages.cjs';
import Guide from '../components/pages/TransferStudents/TransferStudentsPage';
import WordProblems from '../components/pages/TransferStudents/WordProblemGuidePage';
import pages from './publicPages.json';
import guides from './guideContent.json';

jest.mock('../components/main/Nav', () => () => null);

const draw = (language, recovery) => (
  <HelmetProvider><MemoryRouter><Guide language={language} recovery={recovery} /></MemoryRouter></HelmetProvider>
);

test.each(['en', 'zh'])('family paths keep decisions separate and do not collect records (%s)', lang => {
  const { container, rerender } = render(draw(lang, false));
  const link = () => container.querySelector('.cg-practice');
  expect(link().getAttribute('href')).toBe('/try/algebra/?src=transfer-' + lang + '#try-' + lang);
  expect(container.querySelector('.cg-cost a')).toHaveAttribute('href', '/pricing');
  expect(container.querySelector('.cg-boundary')).toHaveTextContent(/unavailable|暂不受理/);
  fireEvent.click(screen.getAllByRole('checkbox')[0]);
  expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
  rerender(draw(lang, true));
  expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  expect(screen.getAllByRole('checkbox')[0]).not.toBeChecked();
  expect(container.querySelector('.cg-boundary')).toHaveTextContent(/no school credit|不授予学分/);
  expect(container.querySelector('form, input:not([type="checkbox"]), a[href="/apply"], a[href="/pricing"]')).toBeNull();
  expect(container.querySelector('blockquote')).toHaveTextContent(/GPA/);
  fireEvent.click(screen.getByRole('button', { name: /English template|中文模板/ }));
  expect(container.querySelector('blockquote')).toHaveAttribute('lang', lang === 'en' ? 'zh' : 'en');
});

test.each(['/transfer-students', '/credit-recovery', '/zh/transfer-students', '/zh/credit-recovery', '/algebra-word-problems', '/zh/algebra-word-problems'])('initial HTML answers the same family questions at %s', route => {
  const template = fs.readFileSync('public/index.html', 'utf8');
  const html = new DOMParser().parseFromString(renderPage(template, route), 'text/html');
  expect(html.querySelector('link[rel="canonical"]').href).toBe('https://genesisideas.school' + route);
  const questions = pages[route].questions;
  expect(questions.length).toBeGreaterThanOrEqual(3);
  for (const q of questions) {
    for (const text of q[pages[route].lang]) expect(html.body.textContent).toContain(text);
  }
});

test.each(['en', 'zh'])('word problem guide matches its initial HTML and leads to free practice (%s)', lang => {
  const route = lang === 'zh' ? '/zh/algebra-word-problems' : '/algebra-word-problems';
  const { container } = render(<HelmetProvider><MemoryRouter><WordProblems language={lang} /></MemoryRouter></HelmetProvider>);
  const first = new DOMParser().parseFromString(renderPage(fs.readFileSync('public/index.html', 'utf8'), route), 'text/html');
  const { heading, phrases, examples, notice } = guides.algebra[lang];
  for (const text of [heading, notice, ...phrases.flat(), ...examples.flatMap(e => [e.passage, e.answer, e.trap])]) {
    expect(container.textContent).toContain(text);
    expect(first.body.textContent).toContain(text);
  }
  expect(container.querySelectorAll('.cg-practice')).toHaveLength(2);
  container.querySelectorAll('.cg-practice').forEach(a => expect(a).toHaveAttribute('href', '/try/algebra/?src=guide-' + lang + '#try-' + lang));
  expect(container.querySelector('form, input, a[href="/apply"], a[href="/pricing"]')).toBeNull();
});

test('Chinese links lead to Chinese guides', () => {
  const Admission = require('../components/pages/Admission/AdmissionMain').default;
  const Footer = require('../components/Footer/Footer').default;
  const { container } = render(<HelmetProvider><MemoryRouter>
    <Admission language="zh" /><Footer language="zh" /><WordProblems language="zh" />
    <Guide language="zh" /><Guide language="zh" recovery />
  </MemoryRouter></HelmetProvider>);
  const hrefs = [...container.querySelectorAll('a')].map(a => a.getAttribute('href'));
  expect(hrefs).toContain('/zh/transfer-students');
  expect(hrefs.filter(href => pages['/zh' + href])).toEqual([]);
  // The practice report picks its links by language at run time.
  const practice = fs.readFileSync('public/try/algebra/index.html', 'utf8');
  for (const route of ['/transfer-students', '/credit-recovery']) {
    expect(practice).toContain("t('/zh" + route + "','" + route + "')");
    expect(practice).not.toContain('href="' + route + '"');
  }
});

test('anonymous practice is indexable, listed in sitemap, and keeps strict zero-PII boundaries', () => {
  const markup = fs.readFileSync('public/try/algebra/index.html', 'utf8');
  const html = new DOMParser().parseFromString(markup, 'text/html');
  expect(html.querySelector('meta[name="robots"]').content).toBe('index,follow');
  expect(html.querySelector('link[rel="canonical"]').href).toBe('https://genesisideas.school/try/algebra/');
  expect(html.querySelector('meta[http-equiv="Content-Security-Policy"]').content).toMatch(/form-action 'none'; connect-src 'self'/);
  expect(html.querySelector('form, script[src], iframe, input, textarea, object, embed')).toBeNull();
  expect(html.querySelector('meta[name="referrer"]').content).toBe('no-referrer');
  expect(markup.match(/localStorage\.\w+/g)).toEqual([
    'localStorage.getItem', 'localStorage.setItem', 'localStorage.getItem', 'localStorage.removeItem',
  ]);
  expect(markup).not.toMatch(/sessionStorage|indexedDB|document\.cookie|XMLHttpRequest/);
  expect(markup).toContain("'/api/public/self-study-funnel'");
  const sitemap = fs.readFileSync('public/sitemap.xml', 'utf8');
  expect(sitemap).toContain('<loc>https://genesisideas.school/try/algebra/</loc>');
  expect(sitemap).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
  for (const [en, zh] of [
    ['/transfer-students', '/zh/transfer-students'],
    ['/credit-recovery', '/zh/credit-recovery'],
    ['/algebra-word-problems', '/zh/algebra-word-problems'],
  ]) {
    expect(sitemap).toContain('hreflang="en" href="https://genesisideas.school' + en + '"');
    expect(sitemap).toContain('hreflang="zh-Hans" href="https://genesisideas.school' + zh + '"');
    expect(sitemap).toContain('hreflang="x-default" href="https://genesisideas.school' + en + '"');
  }
});


test('only an explicit save persists practice in this browser and restart clears it', async () => {
  const markup = fs.readFileSync('public/try/algebra/index.html', 'utf8');
  const key = 'giis.algebra.free-review.v1';
  const store = new Map([['unrelated', 'keep']]);
  const storage = {
    getItem: name => store.get(name) ?? null,
    setItem: jest.fn((name, value) => store.set(name, value)),
    removeItem: jest.fn(name => store.delete(name)),
  };

  function openPractice() {
    const doc = new DOMParser().parseFromString(markup, 'text/html');
    const scripts = doc.querySelectorAll('script:not([type="application/ld+json"])');
    expect(scripts).toHaveLength(1);
    expect(doc.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(1);
    // Exercise the exact checked-in page in a fresh document with synthetic browser APIs.
    runInNewContext(scripts[0].textContent, {
      document: doc,
      window: { addEventListener: jest.fn(), scrollTo: jest.fn() },
      location: { hash: '#try-en' },
      navigator: { locks: { request: async (name, action) => action() } },
      localStorage: storage,
    });
    return doc;
  }

  const doc = openPractice();
  const act = name => doc.querySelector('[data-act="' + name + '"]').click();
  for (let item = 0; item < 6; item++) {
    doc.querySelector('[data-choice="0"]').click();
    act('submit');
    if (item < 3) act('next');
  }
  expect(doc.querySelector('#summary')).not.toBeNull();
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(openPractice().querySelector('#summary')).toBeNull();
  expect(doc.body.textContent).toContain('Anyone');
  act('save-report');
  await waitFor(() => expect(doc.querySelector('[data-act="save-report"]')).toBeNull());
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect([...store.keys()]).toEqual(['unrelated', key]);
  const saved = JSON.parse(store.get(key));
  expect(Object.keys(saved).sort()).toEqual(['answers', 'completedAt', 'reviews', 'version']);
  expect(saved.answers).toEqual([0, 0, 0, 0, 0, 0]);
  expect(saved.reviews).toEqual({});
  const restored = openPractice();
  expect(restored.querySelector('#summary')).not.toBeNull();
  restored.querySelector('[data-act="restart"]').click();
  await waitFor(() => expect(restored.querySelector('#summary')).toBeNull());
  expect(storage.removeItem).toHaveBeenCalledWith(key);
  expect([...store.entries()]).toEqual([['unrelated', 'keep']]);
  expect(openPractice().querySelector('#summary')).toBeNull();
});

test('transfer-students static HTML includes organic non-credit link to free practice', () => {
  const template = fs.readFileSync('public/index.html', 'utf8');
  const enHtml = new DOMParser().parseFromString(renderPage(template, '/transfer-students'), 'text/html');
  const zhHtml = new DOMParser().parseFromString(renderPage(template, '/zh/transfer-students'), 'text/html');
  expect(enHtml.querySelector('a[href="/try/algebra/?src=transfer-en#try-en"]')).not.toBeNull();
  expect(zhHtml.querySelector('a[href="/try/algebra/?src=transfer-zh#try-zh"]')).not.toBeNull();
});

test('free practice emits only zero-PII anonymous funnel events and works offline', async () => {
  const markup = fs.readFileSync('public/try/algebra/index.html', 'utf8');
  const sent = [];
  const mockFetch = jest.fn(async (url, opts) => {
    sent.push({ url, body: JSON.parse(opts.body) });
    return { ok: true, status: 204 };
  });
  const store = new Map();
  const storage = {
    getItem: name => store.get(name) ?? null,
    setItem: (name, value) => store.set(name, value),
    removeItem: name => store.delete(name),
  };

  const doc = new DOMParser().parseFromString(markup, 'text/html');
  runInNewContext(doc.querySelector('script').textContent, {
    document: doc,
    window: { addEventListener: jest.fn(), scrollTo: jest.fn() },
    location: { hash: '#try-en', search: '?src=transfer-en' },
    navigator: { locks: { request: async (_name, action) => action() } },
    localStorage: storage,
    fetch: mockFetch,
    URLSearchParams,
  });

  const act = name => doc.querySelector('[data-act="' + name + '"]').click();
  for (let item = 0; item < 6; item++) {
    doc.querySelector('[data-choice="0"]').click();
    act('submit');
    if (item < 3) act('next');
  }
  act('save-report');
  await waitFor(() => expect(doc.querySelector('[data-act="save-report"]')).toBeNull());

  expect(sent.every(s => s.url === '/api/public/self-study-funnel')).toBe(true);
  expect(sent.map(s => s.body)).toEqual([
    { event: 'page_view', lang: 'en', source: 'transfer-en' },
    { event: 'diagnostic_start', lang: 'en', source: 'transfer-en' },
    { event: 'diagnostic_complete', lang: 'en', source: 'transfer-en' },
    { event: 'report_view', lang: 'en', source: 'transfer-en' },
    { event: 'local_save_enabled', lang: 'en', source: 'transfer-en' },
  ]);
  for (const s of sent) {
    expect(Object.keys(s.body).sort()).toEqual(['event', 'lang', 'source']);
  }
});
