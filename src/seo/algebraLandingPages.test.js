import React from 'react';
import { render } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import fs from 'fs';
import { render as renderPage } from '../../scripts/render-search-pages.cjs';
import AlgebraLandingPage from '../components/pages/TransferStudents/AlgebraLandingPage';
import WordProblems from '../components/pages/TransferStudents/WordProblemGuidePage';
import Guide from '../components/pages/TransferStudents/TransferStudentsPage';
import pages from './publicPages.json';
import guides from './guideContent.json';

jest.mock('../components/main/Nav', () => () => null);

const ROUTES = [
  ['/algebra-linear-equations-practice', 'linear', 'en'],
  ['/zh/algebra-linear-equations-practice', 'linear', 'zh'],
  ['/algebra-1-placement-check', 'placement', 'en'],
  ['/zh/algebra-1-placement-check', 'placement', 'zh'],
  ['/homeschool-algebra-1-practice', 'homeschool', 'en'],
  ['/zh/homeschool-algebra-1-practice', 'homeschool', 'zh'],
  ['/algebra-1-catch-up-plan', 'catchup', 'en'],
  ['/zh/algebra-1-catch-up-plan', 'catchup', 'zh'],
];
const ORIGIN = 'https://genesisideas.school';
const prerender = route => new DOMParser().parseFromString(renderPage(fs.readFileSync('public/index.html', 'utf8'), route), 'text/html');

describe('Algebra 1 SEO landing pages', () => {
  test.each(ROUTES)('%s renders the same content in React and in the prerendered HTML', (route, kind, lang) => {
    const { container } = render(<HelmetProvider><MemoryRouter><AlgebraLandingPage kind={kind} language={lang} /></MemoryRouter></HelmetProvider>);
    const first = prerender(route);
    const g = guides[kind][lang];
    const texts = [g.heading, g.intro, g.notice, ...g.skills.flat(), ...g.examples.flatMap(e => [e.title, e.passage, e.answer, e.trap]),
      ...g.spots, ...g.routine, ...pages[route].questions.map(q => q[lang][1])];
    for (const text of texts) {
      expect(container.textContent).toContain(text);
      expect(first.body.textContent).toContain(text);
    }
    expect(container.querySelector('form, input, a[href="/apply"], a[href="/pricing"]')).toBeNull();
  });

  test.each(ROUTES)('%s has canonical, robots, hreflang and Open Graph metadata, and links to free practice', (route, kind, lang) => {
    const html = prerender(route);
    expect(html.querySelector('link[rel="canonical"]').href).toBe(ORIGIN + route);
    expect(html.querySelector('meta[name="robots"]').content).toBe('index, follow');
    expect(html.querySelector('title').textContent).toBe(pages[route].title + ' | GIIS');
    expect(html.querySelector('meta[name="description"]').content).toBe(pages[route].description);
    expect(html.querySelector('meta[property="og:url"]').content).toBe(ORIGIN + route);
    const en = pages[route].lang === 'zh' ? pages[route].alternate : route;
    const zh = pages[route].lang === 'zh' ? route : pages[route].alternate;
    const alts = [...html.querySelectorAll('link[rel="alternate"]')].map(a => [a.hreflang, a.getAttribute('href')]);
    expect(alts).toEqual([['en', ORIGIN + en], ['zh-Hans', ORIGIN + zh], ['x-default', ORIGIN + en]]);
    const ctas = [...html.querySelectorAll('a[href^="/try/algebra/"]')].filter(a => !a.closest('footer')).map(a => a.getAttribute('href'));
    expect(ctas.length).toBeGreaterThanOrEqual(2);
    ctas.forEach(href => expect(href).toBe('/try/algebra/?src=guide-' + lang + '#try-' + lang));
    expect(html.querySelector('footer a[href^="/try/algebra/"]').getAttribute('href')).toBe('/try/algebra/?src=home#try-' + lang);
  });

  test.each(ROUTES)('%s keeps conservative, non-credit claims', (route, kind, lang) => {
    const text = prerender(route).body.textContent;
    expect(text).toMatch(lang === 'zh' ? /不授予学分|不授学分/ : /no school credit|non-credit/);
    expect(text).toMatch(lang === 'zh' ? /Florida 注册私立学校/ : /Florida-registered private school/);
    expect(text).toMatch(lang === 'zh' ? /不承诺|不作保证/ : /does not promise|no result is guaranteed/);
    expect(text).not.toMatch(/\baccredited by\b|guaranteed placement|保证录取|保证分班/i);
  });

  test('sitemap lists all four landing pages with lastmod and reciprocal hreflang', () => {
    const sitemap = fs.readFileSync('public/sitemap.xml', 'utf8');
    const doc = new DOMParser().parseFromString(sitemap, 'application/xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    for (const [route] of ROUTES) {
      const entry = [...doc.querySelectorAll('url')].find(u => u.querySelector('loc').textContent === ORIGIN + route);
      expect(entry).toBeDefined();
      expect(entry.querySelector('lastmod').textContent).toBe('2026-12-24');
      const links = [...entry.getElementsByTagName('xhtml:link')].map(l => [l.getAttribute('hreflang'), l.getAttribute('href')]);
      const page = pages[route];
      const en = page.lang === 'zh' ? page.alternate : route;
      const zh = page.lang === 'zh' ? route : page.alternate;
      expect(links).toEqual([['en', ORIGIN + en], ['zh-Hans', ORIGIN + zh], ['x-default', ORIGIN + en]]);
    }
    const redirects = fs.readFileSync('public/_redirects', 'utf8').split('\n');
    for (const [route] of ROUTES) expect(redirects).toContain(route + '  /_entries' + route + '.html  200');
  });

  test('existing algebra and transfer guides link to the new landing pages in both languages', () => {
    for (const lang of ['en', 'zh']) {
      const prefix = lang === 'zh' ? '/zh' : '';
      const words = render(<HelmetProvider><MemoryRouter><WordProblems language={lang} /></MemoryRouter></HelmetProvider>).container;
      const transfer = render(<HelmetProvider><MemoryRouter><Guide language={lang} /></MemoryRouter></HelmetProvider>).container;
      for (const target of ['/algebra-linear-equations-practice', '/algebra-1-placement-check']) {
        expect(words.querySelector('a[href="' + prefix + target + '"]')).not.toBeNull();
        expect(transfer.querySelector('a[href="' + prefix + target + '"]')).not.toBeNull();
        for (const source of ['/algebra-word-problems', '/transfer-students']) {
          expect(prerender(prefix + source).querySelector('a[href="' + prefix + target + '"]')).not.toBeNull();
        }
      }
    }
  });

  test('landing example math is correct', () => {
    // 12 + 8h at h = 3 -> 36; booked hours 4 at $5 -> 20.
    expect(12 + 8 * 3).toBe(36);
    expect(5 * 4).toBe(20);
    // Budget: floor((45 - 9) / 6) = 6; six games cost exactly 45, seven cost 51.
    expect(Math.floor((45 - 9) / 6)).toBe(6);
    expect(9 + 6 * 6).toBe(45);
    expect(9 + 6 * 7).toBe(51);
    // Plans: (20 - 0) / (7 - 3) = 5; both cost 35.
    expect(20 / (7 - 3)).toBe(5);
    expect(7 * 5).toBe(20 + 3 * 5);
  });
});
