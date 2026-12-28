import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import AdmissionMain from './AdmissionMain';

function renderPage(language) {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <AdmissionMain language={language} toggleLanguage={() => {}} />
      </MemoryRouter>
    </HelmetProvider>
  );
}

test.each([
  ['en', 'ADMISSION'],
  ['zh', '入学申请'],
])('/admission hero keeps the heading and the fictional transcript illustration separate (%s)', (language, heading) => {
  const { container } = renderPage(language);
  const h1 = screen.getByRole('heading', { level: 1, name: heading });
  const hero = container.querySelector('.admission-hero');
  expect(hero).not.toBeNull();
  expect(hero.contains(h1)).toBe(true);
  const img = hero.querySelector('.admission-hero__image');
  expect(img).not.toBeNull();
  expect(img.getAttribute('src')).toMatch(/transcript-illustration/);
  // The copy lives in its own block, not in an overlay on top of the image.
  const copy = hero.querySelector('.admission-hero__copy');
  expect(copy.contains(h1)).toBe(true);
  expect(copy.querySelector('img')).toBeNull();
  expect(h1.parentElement.style.position).not.toBe('absolute');
});

test.each(['en', 'zh'])('/admission lower sections can shrink to narrow phone widths (%s)', (language) => {
  const { container } = renderPage(language);
  const grids = [...container.querySelectorAll('div')].filter((el) => /auto-fit/.test(el.style.gridTemplateColumns));
  expect(grids.length).toBeGreaterThanOrEqual(4);
  for (const grid of grids) {
    // minmax(<fixed px>, 1fr) cannot shrink below the fixed minimum and overflows 320px screens.
    expect(grid.style.gridTemplateColumns).toMatch(/minmax\(min\(\d+px, 100%\), 1fr\)/);
  }

  // Long single-word headings (e.g. "RECOGNITION") must scale down instead of spilling past the viewport.
  // jsdom drops clamp() from inline styles, so assert against the component source.
  const fs = require('fs');
  const path = require('path');
  const source = fs.readFileSync(path.join(__dirname, 'AdmissionMain.js'), 'utf8');
  const headingTags = source.match(/<h2 style=\{\{[^}]*\}\}>/g) || [];
  const sectionHeadings = headingTags.filter((tag) => /fontSize: '(clamp\(|(36|40|48|56)px)/.test(tag));
  expect(sectionHeadings.length).toBeGreaterThanOrEqual(8);
  for (const tag of sectionHeadings) {
    expect(tag).toMatch(/fontSize: 'clamp\(/);
  }

  const email = container.querySelector('a[href^="mailto:"]');
  expect(email).not.toBeNull();
  expect(email.style.overflowWrap).toBe('anywhere');
  expect(email.parentElement.style.minWidth).toBe('0');
});
