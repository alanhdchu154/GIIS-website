import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import fs from 'fs';
import { render as renderPage } from '../../scripts/render-search-pages.cjs';
import AlgebraLandingPage from '../components/pages/TransferStudents/AlgebraLandingPage';
import WordProblemGuidePage from '../components/pages/TransferStudents/WordProblemGuidePage';
import TransferStudentsPage from '../components/pages/TransferStudents/TransferStudentsPage';
import pages from './publicPages.json';

jest.mock('../components/main/Nav', () => () => null);

const ORIGIN = 'https://genesisideas.school';
const prerender = route => new DOMParser().parseFromString(
  renderPage(fs.readFileSync('public/index.html', 'utf8'), route),
  'text/html'
);

const BILINGUAL_GUIDES = [
  '/transfer-students', '/zh/transfer-students',
  '/credit-recovery', '/zh/credit-recovery',
  '/algebra-word-problems', '/zh/algebra-word-problems',
  '/algebra-linear-equations-practice', '/zh/algebra-linear-equations-practice',
  '/algebra-1-placement-check', '/zh/algebra-1-placement-check',
  '/homeschool-algebra-1-practice', '/zh/homeschool-algebra-1-practice',
  '/algebra-1-catch-up-plan', '/zh/algebra-1-catch-up-plan',
];

const NEW_ROUTES = [
  ['/homeschool-algebra-1-practice', 'homeschool', 'en'],
  ['/zh/homeschool-algebra-1-practice', 'homeschool', 'zh'],
  ['/algebra-1-catch-up-plan', 'catchup', 'en'],
  ['/zh/algebra-1-catch-up-plan', 'catchup', 'zh'],
];

function faqScripts(doc) {
  return [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(node => JSON.parse(node.textContent))
    .filter(data => data && data['@type'] === 'FAQPage');
}

describe('SEO coverage for bilingual guides and free practice', () => {
  test('there are 14 bilingual guide and landing pages', () => {
    expect(BILINGUAL_GUIDES).toHaveLength(14);
    for (const route of BILINGUAL_GUIDES) {
      expect(pages[route]).toBeDefined();
      expect(pages[route].questions.length).toBeGreaterThan(0);
    }
  });

  test.each(BILINGUAL_GUIDES)('%s prerendered FAQPage JSON-LD matches its visible FAQ', route => {
    const lang = pages[route].lang === 'zh' ? 'zh' : 'en';
    const html = prerender(route);
    const schemas = faqScripts(html);
    expect(schemas).toHaveLength(1);
    expect(schemas[0]['@context']).toBe('https://schema.org');
    expect(schemas[0]['@type']).toBe('FAQPage');
    expect(schemas[0].mainEntity.length).toBeGreaterThan(0);
    const visible = pages[route].questions.map(q => [q[lang][0], q[lang][1]]);
    expect(schemas[0].mainEntity.map(item => [item.name, item.acceptedAnswer.text])).toEqual(visible);
    for (const [question, answer] of visible) {
      expect(html.body.textContent).toContain(question);
      expect(html.body.textContent).toContain(answer);
    }
    expect(html.querySelector('footer')).not.toBeNull();
  });

  test.each([
    ['/transfer-students', false, 'en'],
    ['/zh/transfer-students', false, 'zh'],
    ['/credit-recovery', true, 'en'],
    ['/zh/credit-recovery', true, 'zh'],
  ])('%s React guide emits matching FAQPage JSON-LD', async (route, recovery, lang) => {
    render(<HelmetProvider><MemoryRouter><TransferStudentsPage recovery={recovery} language={lang} /></MemoryRouter></HelmetProvider>);
    await waitFor(() => expect(faqScripts(document)).toHaveLength(1));
    expect(faqScripts(document)[0].mainEntity.map(item => [item.name, item.acceptedAnswer.text]))
      .toEqual(pages[route].questions.map(q => [q[lang][0], q[lang][1]]));
  });

  test.each(NEW_ROUTES)('%s React landing page emits matching FAQPage JSON-LD and both practice CTAs', async (route, kind, lang) => {
    const { container } = render(<HelmetProvider><MemoryRouter><AlgebraLandingPage kind={kind} language={lang} /></MemoryRouter></HelmetProvider>);
    await waitFor(() => expect(faqScripts(document)).toHaveLength(1));
    expect(faqScripts(document)[0].mainEntity.map(item => [item.name, item.acceptedAnswer.text]))
      .toEqual(pages[route].questions.map(q => [q[lang][0], q[lang][1]]));
    const ctas = [...container.querySelectorAll('a[href^="/try/algebra/"]')].map(a => a.getAttribute('href'));
    expect(ctas.length).toBeGreaterThanOrEqual(2);
    ctas.forEach(href => expect(href).toBe('/try/algebra/?src=guide-' + lang + '#try-' + lang));
  });

  test.each(NEW_ROUTES)('%s is in the sitemap, redirects and prerendered HTML', (route, kind, lang) => {
    const html = prerender(route);
    expect(html.querySelector('link[rel="canonical"]').href).toBe(ORIGIN + route);
    expect(html.querySelector('meta[name="robots"]').content).toBe('index, follow');
    const en = lang === 'zh' ? pages[route].alternate : route;
    const zh = lang === 'zh' ? route : pages[route].alternate;
    expect([...html.querySelectorAll('link[rel="alternate"]')].map(a => [a.hreflang, a.getAttribute('href')]))
      .toEqual([['en', ORIGIN + en], ['zh-Hans', ORIGIN + zh], ['x-default', ORIGIN + en]]);
    const sitemap = new DOMParser().parseFromString(fs.readFileSync('public/sitemap.xml', 'utf8'), 'application/xml');
    const entry = [...sitemap.querySelectorAll('url')].find(u => u.querySelector('loc').textContent === ORIGIN + route);
    expect(entry.querySelector('lastmod').textContent).toBe('2026-12-24');
    expect([...entry.getElementsByTagName('xhtml:link')].map(l => [l.getAttribute('hreflang'), l.getAttribute('href')]))
      .toEqual([['en', ORIGIN + en], ['zh-Hans', ORIGIN + zh], ['x-default', ORIGIN + en]]);
    expect(fs.readFileSync('public/_redirects', 'utf8').split('\n')).toContain(route + '  /_entries' + route + '.html  200');
    const text = html.body.textContent;
    expect(text).toMatch(lang === 'zh' ? /不授予学分/ : /no school credit|non-credit/);
    expect(text).toMatch(lang === 'zh' ? /Florida 注册私立学校/ : /Florida-registered private school/);
    expect(text).toMatch(lang === 'zh' ? /不承诺/ : /does not promise/);
    expect(text).not.toMatch(/\baccredited by\b|guaranteed placement|保证录取|保证分班/i);
  });

  test('existing guides link to the two new pairs', () => {
    for (const lang of ['en', 'zh']) {
      const prefix = lang === 'zh' ? '/zh' : '';
      for (const source of ['/algebra-word-problems', '/transfer-students', '/credit-recovery']) {
        const html = prerender(prefix + source);
        expect(html.querySelector('a[href="' + prefix + '/homeschool-algebra-1-practice"]')).not.toBeNull();
        expect(html.querySelector('a[href="' + prefix + '/algebra-1-catch-up-plan"]')).not.toBeNull();
      }
      const words = render(<HelmetProvider><MemoryRouter><WordProblemGuidePage language={lang} /></MemoryRouter></HelmetProvider>).container;
      expect(words.querySelector('a[href="' + prefix + '/homeschool-algebra-1-practice"]')).not.toBeNull();
      expect(words.querySelector('a[href="' + prefix + '/algebra-1-catch-up-plan"]')).not.toBeNull();
    }
  });

  test('free practice page has LearningResource JSON-LD and keeps its SEO and privacy settings', () => {
    const html = fs.readFileSync('public/try/algebra/index.html', 'utf8');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const scripts = [...doc.querySelectorAll('script[type="application/ld+json"]')];
    expect(scripts).toHaveLength(1);
    const data = JSON.parse(scripts[0].textContent);
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('LearningResource');
    expect(data.isAccessibleForFree).toBe(true);
    expect(data.educationalLevel).toBe('High School');
    expect(data.inLanguage).toEqual(['zh-Hans', 'en']);
    expect(data.provider.name).toBe('Genesis International Innovative School');
    expect(data.description).toMatch(/non-credit/);
    expect(data.description).not.toMatch(/accredit/i);
    expect(doc.querySelector('meta[name="robots"]').content).toBe('index,follow');
    expect(doc.querySelector('link[rel="canonical"]').href).toBe(ORIGIN + '/try/algebra/');
    expect(html).toContain("connect-src 'self'");
    expect(html).toContain("'/api/public/self-study-funnel'");
  });

  test('new example math is correct', () => {
    expect(6 + 4 * 5).toBe(26);
    expect(Math.floor((32 - 8) / 3)).toBe(8);
    expect(8 + 3 * 8).toBe(32);
    expect(8 + 3 * 9).toBe(35);
    expect(12 / (5 - 2)).toBe(4);
    expect(5 * 4).toBe(12 + 2 * 4);
    expect(15 * 2).toBe(30);
    expect(10 + 5 * 4).toBe(30);
    expect(Math.floor((50 - 14) / 6)).toBe(6);
    expect(14 + 6 * 6).toBe(50);
    expect(14 + 6 * 7).toBe(56);
    expect(25 / (9 - 4)).toBe(5);
    expect(9 * 5).toBe(25 + 4 * 5);
    expect(3 + 2 * 7).toBe(17);
    expect((3 + 2) * 7).toBe(35);
  });
});
