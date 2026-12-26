import React from 'react';
import { render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, useLocation } from 'react-router-dom';
import fs from 'fs';
import path from 'path';
import App from '../../../App';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search + location.hash}</output>;
}

function renderApp(entry) {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[entry]}>
        <App />
        <LocationProbe />
      </MemoryRouter>
    </HelmetProvider>
  );
}

describe('Self-study URL aliases', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    window.scrollTo = jest.fn();
    global.fetch = jest.fn((url) => {
      const body = String(url).endsWith('/api/self-study/health')
        ? { ok: true, salesEnabled: false, stripeConfigured: true, priceConfigured: true }
        : {
            mode: 'production',
            offer: { sku: 'self-study-algebra-u1', currency: 'usd', amountCents: 2900, accessDays: 90 },
            course: {
              id: 'practical-algebra-unit-1',
              title: { en: 'Which plan costs less?', zh: '哪种方案更省钱？' },
              rules: { en: 'Pass both.', zh: '两项通过。' },
              lessons: [],
            },
            status: 'visitor',
            completedLessons: [],
          };
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test.each(['/self-study', '/self-study/'])('%s redirects to /self-study/algebra', async (entry) => {
    renderApp(entry);
    expect(await screen.findByTestId('sales-paused-notice')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/self-study/algebra');
  });

  test('alias redirect keeps the query string and hash', async () => {
    renderApp('/self-study?checkout=cancelled#try-en');
    expect(await screen.findByTestId('sales-paused-notice')).toBeInTheDocument();
    expect(screen.getByTestId('location').textContent).toBe('/self-study/algebra?checkout=cancelled#try-en');
  });

  test.each(['/self-study/algebra/', '/self-study/algebra'])('%s renders the Algebra unit', async (entry) => {
    renderApp(entry);
    expect(await screen.findByTestId('sales-paused-notice')).toBeInTheDocument();
  });

  test('edge redirects send aliases and trailing slashes to canonical self-study paths before the 404 fallback', () => {
    const redirects = fs.readFileSync(path.resolve(process.cwd(), 'public', '_redirects'), 'utf8');
    const lines = redirects.split('\n').map((line) => line.trim());
    const fallback = lines.indexOf('/*  /404.html  404');
    expect(fallback).toBeGreaterThan(-1);
    for (const rule of [
      '/self-study  /self-study/algebra  301!',
      '/self-study/  /self-study/algebra  301!',
      '/self-study/algebra/  /self-study/algebra  301!',
      '/self-study/recover/  /self-study/recover  301!',
    ]) {
      const index = lines.indexOf(rule);
      expect(index).toBeGreaterThan(-1);
      expect(index).toBeLessThan(fallback);
    }
    for (const rule of [
      '/self-study/algebra  /_entries/private.html  200',
      '/self-study/recover  /_entries/private.html  200',
      '/self-study/verify/:code  /_entries/private.html  200',
    ]) {
      expect(lines).toContain(rule);
    }
  });
});
