import fs from 'fs';
import path from 'path';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HeroSection from '../components/pages/Homepage/Homepage/HeroSection';

const { render: renderStaticPage } = require('../../scripts/render-search-pages.cjs');

describe('Site brand, SEO, and misconception-wedge polish', () => {
  const publicDir = path.resolve(process.cwd(), 'public');

  test('/try/algebra/ has English-first title, meta description, Open Graph tags, official GIIS crest, and print styles', () => {
    const html = fs.readFileSync(path.join(publicDir, 'try/algebra/index.html'), 'utf8');
    const doc = new DOMParser().parseFromString(html, 'text/html');

    expect(doc.documentElement.lang).toBe('en');
    expect(doc.title).toBe('Free Algebra I Misconception Diagnostic | GIIS');
    const desc = doc.querySelector('meta[name="description"]');
    expect(desc).not.toBeNull();
    expect(desc.getAttribute('content').trim().length).toBeGreaterThan(60);

    expect(doc.querySelector('meta[property="og:title"]').getAttribute('content')).toBe(
      'Free Algebra I Misconception Diagnostic | GIIS'
    );
    expect(doc.querySelector('meta[property="og:url"]').getAttribute('content')).toBe(
      'https://genesisideas.school/try/algebra/'
    );
    expect(doc.querySelector('meta[property="og:type"]').getAttribute('content')).toBe('website');
    expect(doc.querySelector('meta[property="og:description"]').getAttribute('content').trim().length).toBeGreaterThan(60);

    const crest = doc.querySelector('header img.crest');
    expect(crest).not.toBeNull();
    const crestSrc = crest.getAttribute('src');
    expect(crestSrc).toBe('/giis-crest.png');
    expect(fs.existsSync(path.join(publicDir, crestSrc.replace(/^\//, '')))).toBe(true);
    expect(html).toContain('@media print');
  });

  test('/try/microwave-sparks/ uses the same official GIIS crest, allows self images in CSP, and includes print styles', () => {
    const html = fs.readFileSync(path.join(publicDir, 'try/microwave-sparks/index.html'), 'utf8');
    const doc = new DOMParser().parseFromString(html, 'text/html');

    const crest = doc.querySelector('header img.crest');
    expect(crest).not.toBeNull();
    const crestSrc = crest.getAttribute('src');
    expect(crestSrc).toBe('/giis-crest.png');
    expect(fs.existsSync(path.join(publicDir, crestSrc.replace(/^\//, '')))).toBe(true);

    const csp = doc.querySelector('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("img-src 'self' data:");
    expect(html).toContain('@media print');
  });

  test('Homepage HeroSection leads with misconception-driven learning and links to algebra, science, and lessons', () => {
    render(
      <MemoryRouter>
        <HeroSection language="en" />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/why you missed them/i);
    expect(screen.getByRole('link', { name: /Try Free 3-Min Algebra Diagnostic/i })).toHaveAttribute(
      'href',
      '/try/algebra/?src=home#try-en'
    );
    expect(screen.getByRole('link', { name: /Try 60-Sec Science Check/i })).toHaveAttribute(
      'href',
      '/try/microwave-sparks/?src=home'
    );
    expect(screen.getByRole('link', { name: /Browse 820 Free Lessons/i })).toHaveAttribute(
      'href',
      '/lessons'
    );
  });

  test('Prerendered homepage static HTML surfaces misconception headline and diagnostic CTAs', () => {
    const template = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
    const rendered = renderStaticPage(template, '/');
    const doc = new DOMParser().parseFromString(rendered, 'text/html');

    expect(doc.querySelector('main').textContent).toMatch(/why you missed them/i);
    expect(doc.querySelector('a[href="/try/algebra/?src=home#try-en"]')).not.toBeNull();
    expect(doc.querySelector('a[href="/try/microwave-sparks/?src=home"]')).not.toBeNull();
    expect(doc.querySelector('a[href="/lessons"]')).not.toBeNull();
  });
});
