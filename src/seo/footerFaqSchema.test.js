import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import fs from 'fs';
import { render as renderPage } from '../../scripts/render-search-pages.cjs';
import Footer from '../components/Footer/Footer';
import AlgebraLandingPage from '../components/pages/TransferStudents/AlgebraLandingPage';
import WordProblemGuidePage from '../components/pages/TransferStudents/WordProblemGuidePage';
import pages from './publicPages.json';
import { INDEXABLE_PATHS } from './routeSeo';

jest.mock('../components/main/Nav', () => () => null);

const prerender = route => new DOMParser().parseFromString(
  renderPage(fs.readFileSync('public/index.html', 'utf8'), route),
  'text/html'
);

const FOOTER = {
  en: [
    ['/try/algebra/?src=home#try-en', 'Free Algebra 1 Practice'],
    ['/algebra-linear-equations-practice', 'Linear Equations Word Problems'],
    ['/algebra-1-placement-check', 'Algebra 1 Readiness Self-Check'],
  ],
  zh: [
    ['/try/algebra/?src=home#try-zh', '免费代数 I 练习'],
    ['/zh/algebra-linear-equations-practice', '线性方程应用题练习'],
    ['/zh/algebra-1-placement-check', '代数 I 准备度自测'],
  ],
};

const FAQ_ROUTES = [
  '/algebra-linear-equations-practice',
  '/zh/algebra-linear-equations-practice',
  '/algebra-1-placement-check',
  '/zh/algebra-1-placement-check',
  '/algebra-word-problems',
  '/zh/algebra-word-problems',
  '/homeschool-algebra-1-practice',
  '/zh/homeschool-algebra-1-practice',
  '/algebra-1-catch-up-plan',
  '/zh/algebra-1-catch-up-plan',
  '/transfer-students',
  '/zh/transfer-students',
  '/credit-recovery',
  '/zh/credit-recovery',
];

function faqScripts(doc) {
  return [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(node => JSON.parse(node.textContent))
    .filter(data => data && data['@type'] === 'FAQPage');
}

describe('site-wide footer practice links', () => {
  test.each(['en', 'zh'])('React footer shows the %s algebra links and keeps existing links', language => {
    render(<MemoryRouter><Footer language={language} /></MemoryRouter>);
    for (const [href, label] of FOOTER[language]) {
      expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', href);
    }
    const word = language === 'zh' ? '/zh/algebra-word-problems' : '/algebra-word-problems';
    expect(screen.getByRole('link', { name: language === 'zh' ? '英文数学应用题' : 'Algebra Word Problems' }))
      .toHaveAttribute('href', word);
  });

  test.each(INDEXABLE_PATHS)('prerendered %s includes the language-appropriate footer links', route => {
    const lang = pages[route].lang === 'zh' ? 'zh' : 'en';
    const html = prerender(route);
    const footer = html.querySelector('footer');
    expect(footer).not.toBeNull();
    const links = [...footer.querySelectorAll('a')].map(a => [a.getAttribute('href'), a.textContent]);
    expect(links).toEqual(FOOTER[lang]);
  });
});

describe('FAQPage structured data', () => {
  test.each(FAQ_ROUTES)('%s prerendered JSON-LD matches the visible FAQ', route => {
    const lang = pages[route].lang === 'zh' ? 'zh' : 'en';
    const html = prerender(route);
    const schemas = faqScripts(html);
    expect(schemas).toHaveLength(1);
    const data = schemas[0];
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('FAQPage');
    expect(data.mainEntity.length).toBeGreaterThan(0);
    const visible = pages[route].questions.map(q => [q[lang][0], q[lang][1]]);
    expect(data.mainEntity.map(item => [item.name, item.acceptedAnswer.text])).toEqual(visible);
    for (const [question, answer] of visible) {
      expect(html.body.textContent).toContain(question);
      expect(html.body.textContent).toContain(answer);
    }
  });

  test.each([
    ['/algebra-linear-equations-practice', 'linear', 'en'],
    ['/zh/algebra-linear-equations-practice', 'linear', 'zh'],
    ['/algebra-1-placement-check', 'placement', 'en'],
    ['/zh/algebra-1-placement-check', 'placement', 'zh'],
  ])('%s React page emits the same FAQPage JSON-LD', async (route, kind, lang) => {
    render(<HelmetProvider><MemoryRouter><AlgebraLandingPage kind={kind} language={lang} /></MemoryRouter></HelmetProvider>);
    await waitFor(() => expect(faqScripts(document)).toHaveLength(1));
    const data = faqScripts(document)[0];
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('FAQPage');
    expect(data.mainEntity.map(item => [item.name, item.acceptedAnswer.text]))
      .toEqual(pages[route].questions.map(q => [q[lang][0], q[lang][1]]));
  });

  test.each([
    ['/algebra-word-problems', 'en'],
    ['/zh/algebra-word-problems', 'zh'],
  ])('%s React guide emits FAQPage JSON-LD for its visible FAQ', async (route, lang) => {
    render(<HelmetProvider><MemoryRouter><WordProblemGuidePage language={lang} /></MemoryRouter></HelmetProvider>);
    await waitFor(() => expect(faqScripts(document)).toHaveLength(1));
    const data = faqScripts(document)[0];
    expect(data['@context']).toBe('https://schema.org');
    expect(data.mainEntity.map(item => [item.name, item.acceptedAnswer.text]))
      .toEqual(pages[route].questions.map(q => [q[lang][0], q[lang][1]]));
  });

  test('pages without those visible FAQs do not get FAQPage JSON-LD', () => {
    for (const route of INDEXABLE_PATHS.filter(r => !FAQ_ROUTES.includes(r))) {
      expect(faqScripts(prerender(route))).toHaveLength(0);
    }
  });
});
