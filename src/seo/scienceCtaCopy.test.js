import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HeroSection from '../components/pages/Homepage/Homepage/HeroSection';

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('science CTA copy stays consistent with the 44-second microwave Short', () => {
  test('homepage science CTA describes the 3-question check instead of a conflicting duration', () => {
    const { unmount } = render(
      <MemoryRouter>
        <HeroSection language="en" />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /Try 3-Question Science Check/i })).toHaveAttribute(
      'href',
      '/try/microwave-sparks/?src=home'
    );
    unmount();
    render(
      <MemoryRouter>
        <HeroSection language="zh" />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /3 题科学错因体验/ })).toHaveAttribute(
      'href',
      '/try/microwave-sparks/?src=home'
    );
  });

  test('no surface still advertises a 60-second science check', () => {
    const sources = [
      'src/components/pages/Homepage/Homepage/HeroSection.js',
      'scripts/render-search-pages.cjs',
      'public/try/microwave-sparks/index.html',
    ].map(read).join('\n');
    expect(sources).not.toMatch(/60-Sec|60 秒/);
  });

  test('microwave page copy matches the 44-second Short length and the 3-question check', () => {
    const html = read('public/try/microwave-sparks/index.html');
    expect(html).toContain('After the 44-second Short');
    expect(html).toContain('Watch the 44s Short');
    expect(html).toContain('看完 44 秒微觀短片後');
    expect(html).toContain('3 quick questions');
  });
});
