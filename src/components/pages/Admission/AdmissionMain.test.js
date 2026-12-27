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
