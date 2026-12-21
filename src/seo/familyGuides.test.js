import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import fs from 'fs';
import { render as renderPage } from '../../scripts/render-search-pages.cjs';
import Guide from '../components/pages/TransferStudents/TransferStudentsPage';
import pages from './publicPages.json';

jest.mock('../components/main/Nav', () => () => null);

const draw = (language, recovery) => (
  <HelmetProvider><MemoryRouter><Guide language={language} recovery={recovery} /></MemoryRouter></HelmetProvider>
);

test.each(['en', 'zh'])('family paths keep decisions separate and do not collect records (%s)', lang => {
  const { container, rerender } = render(draw(lang, false));
  const link = () => container.querySelector('.cg-practice');
  expect(link().getAttribute('href')).toBe('/try/algebra/#try-' + lang);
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

test.each(['/transfer-students', '/credit-recovery'])('initial HTML answers the same family questions at %s', route => {
  const template = fs.readFileSync('public/index.html', 'utf8');
  const html = new DOMParser().parseFromString(renderPage(template, route), 'text/html');
  expect(html.querySelector('link[rel="canonical"]').href).toBe('https://genesisideas.school' + route);
  const questions = pages[route].questions;
  expect(questions.length).toBeGreaterThanOrEqual(3);
  for (const q of questions) {
    for (const text of [...q.en, ...q.zh]) expect(html.body.textContent).toContain(text);
  }
});

test('anonymous practice stays outside the index and cannot submit answers', () => {
  const markup = fs.readFileSync('public/try/algebra/index.html', 'utf8');
  const html = new DOMParser().parseFromString(markup, 'text/html');
  expect(html.querySelector('meta[name="robots"]').content).toContain('noindex');
  expect(html.querySelector('meta[http-equiv="Content-Security-Policy"]').content).toMatch(/form-action 'none'; connect-src 'none'/);
  expect(html.querySelector('form, script[src], iframe')).toBeNull();
  expect(markup).not.toMatch(/localStorage|sessionStorage|sendBeacon|fetch\(|XMLHttpRequest/);
  expect(fs.readFileSync('public/sitemap.xml', 'utf8')).not.toContain('/try/algebra');
});
