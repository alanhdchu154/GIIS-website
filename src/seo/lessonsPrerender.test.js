import fs from 'fs';
import { render as renderPage } from '../../scripts/render-search-pages.cjs';
import manifest from '../../public/data/lessons-manifest.json';
import pages from './publicPages.json';

const html = () => renderPage(fs.readFileSync('public/index.html', 'utf8'), '/lessons');
const doc = () => new DOMParser().parseFromString(html(), 'text/html');

describe('prerendered /lessons catalog', () => {
  test('there is no separate Chinese lessons route', () => {
    expect(pages['/zh/lessons']).toBeUndefined();
  });

  test('lists every course and lesson title from the manifest', () => {
    const page = doc();
    const courses = Object.keys(manifest.by_course).filter(name => (manifest.by_course[name] || []).length);
    expect(courses).toHaveLength(77);
    expect(manifest.lessons).toHaveLength(820);
    const headings = [...page.querySelectorAll('h3')].map(h => h.textContent);
    expect(headings.sort()).toEqual([...courses].sort());
    const items = [...page.querySelectorAll('main li')].map(li => li.textContent);
    expect(items).toHaveLength(820);
    for (const lesson of manifest.lessons) {
      expect(items).toContain('Module ' + lesson.module_number + ': ' + lesson.module_title);
    }
    const youtube = [...page.querySelectorAll('a[href^="https://www.youtube.com/watch?v="]')];
    expect(youtube).toHaveLength(820);
    for (const link of youtube) {
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
    const ids = new Set(youtube.map(a => a.getAttribute('href').split('v=')[1]));
    for (const lesson of manifest.lessons) expect(ids.has(lesson.youtube_id)).toBe(true);
  });

  test('keeps metadata, footer and the free practice CTA', () => {
    const page = doc();
    expect(page.querySelector('title').textContent).toBe(pages['/lessons'].title + ' | GIIS');
    expect(page.querySelector('meta[name="description"]').content).toBe(pages['/lessons'].description);
    expect(page.querySelector('link[rel="canonical"]').href).toBe('https://genesisideas.school/lessons');
    expect(page.querySelector('meta[name="robots"]').content).toBe('index, follow');
    expect(page.querySelector('meta[property="og:url"]').content).toBe('https://genesisideas.school/lessons');
    expect(page.querySelector('footer[aria-label="Algebra practice"]')).not.toBeNull();
    const cta = page.querySelector('a[href="/try/algebra/?src=courses#try-en"]');
    expect(cta).not.toBeNull();
    expect(cta.textContent).toMatch(/Free Non-Credit Algebra 1 Practice/);
    expect(cta.textContent).toMatch(/no account required/);
  });

  test('ItemList JSON-LD lists every course', () => {
    const page = doc();
    const scripts = [...page.querySelectorAll('script[type="application/ld+json"]')];
    expect(scripts).toHaveLength(1);
    expect(scripts[0].textContent).not.toContain('<');
    const data = JSON.parse(scripts[0].textContent);
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('ItemList');
    const courses = Object.keys(manifest.by_course).filter(name => (manifest.by_course[name] || []).length);
    expect(data.numberOfItems).toBe(courses.length);
    expect(data.itemListElement).toHaveLength(courses.length);
    data.itemListElement.forEach((item, index) => {
      expect(item['@type']).toBe('ListItem');
      expect(item.position).toBe(index + 1);
      expect(courses).toContain(item.name);
      expect(item.url).toMatch(/^https:\/\/genesisideas\.school\/lessons#[a-z0-9-]+$/);
      const slug = item.url.split('#')[1];
      expect(page.getElementById(slug)).not.toBeNull();
    });
  });

  test('makes no accreditation or unverified quality claims', () => {
    const text = doc().body.textContent;
    expect(text).toMatch(/Florida-registered private online school/);
    expect(text).toMatch(/does not claim accreditation/);
    expect(text).toMatch(/some videos are still being revised/);
    expect(text).not.toMatch(/\baccredited by\b|fully reviewed|best lesson|guaranteed/i);
  });
});
