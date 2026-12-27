import fs from 'fs';
import path from 'path';
import pages from './publicPages.json';
import { render } from '../../scripts/render-search-pages.cjs';
import guides from './guideContent.json';
import { getRouteSeo, INDEXABLE_PATHS, languageAlternates, normalizePathname } from './routeSeo';

describe('route-aware search metadata', () => {
  test('gives each public content page its own canonical URL', () => {
    expect(getRouteSeo('/academics')).toEqual({
      indexable: true,
      canonicalUrl: 'https://genesisideas.school/academics',
      robots: 'index, follow',
    });
    expect(getRouteSeo('/academics/').canonicalUrl).toBe(
      'https://genesisideas.school/academics'
    );
    expect(getRouteSeo('/').canonicalUrl).toBe('https://genesisideas.school/');
  });

  test('keeps private and unknown routes out of the index without inventing canonicals', () => {
    for (const route of ['/login', '/reset-password', '/transcript', '/admin', '/learn', '/learn/algebra-i', '/parent/dashboard', '/placement/g9-readiness', '/not-real']) {
      expect(getRouteSeo(route)).toEqual({
        indexable: false,
        canonicalUrl: null,
        robots: 'noindex, nofollow',
      });
    }
  });

  test('normalizes duplicate slashes and trailing slashes', () => {
    expect(normalizePathname('//pathways//math///')).toBe('/pathways/math');
  });

  test('sitemap and Netlify rewrites cover every canonical public path', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const sitemap = fs.readFileSync(path.join(publicDir, 'sitemap.xml'), 'utf8');
    const redirects = fs.readFileSync(path.join(publicDir, '_redirects'), 'utf8');

    const staticSitemapUrls = ['https://genesisideas.school/try/algebra/', 'https://genesisideas.school/try/microwave-sparks/', 'https://genesisideas.school/try/pizza-area/', 'https://genesisideas.school/try/percent-trap/'];
    const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    expect(urls.sort()).toEqual([...INDEXABLE_PATHS.map(route => getRouteSeo(route).canonicalUrl), ...staticSitemapUrls].sort());
    for (const route of INDEXABLE_PATHS) {
      const entry = route === '/' ? '/index.html' : '/_entries' + route + '.html';
      expect(redirects.split('\n')).toContain(route + '  ' + entry + '  200');
    }
    expect(redirects).toMatch(/^\/_entries\/\*\s+\/404\.html\s+404!$/m);
    expect(redirects).not.toContain('/*    /index.html   200');
    expect(redirects).toMatch(/^\/\*\s+\/404\.html\s+404$/m);
  });

  test('every declared React route has an edge rewrite or redirect', () => {
    const appSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'App.js'),
      'utf8'
    );
    const redirects = fs.readFileSync(
      path.resolve(process.cwd(), 'public', '_redirects'),
      'utf8'
    );
    const declaredRoutes = [...appSource.matchAll(/<Route\s+path="([^"]+)"/g)]
      .map((match) => match[1])
      .filter((route) => route !== '*');

    for (const route of declaredRoutes) {
      const escapedRoute = route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      expect(redirects).toMatch(new RegExp(`^${escapedRoute}\\s+`, 'm'));
    }

    const handledRoutes = redirects
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => line.split(/\s+/))
      .filter(
        ([source, , status]) =>
          source !== '/api/*' &&
          source !== '/*' &&
          (status === '200' || status === '301!')
      )
      .map(([source]) => source);

    // This legacy static document is redirected at the edge, not via React.
    const retiredStaticRoutes = ['/demo/walkthrough.html'];
    // Trailing-slash variants are edge-only 301s onto routes React Router already matches
    // (React Router ignores a trailing slash), so they have no separate <Route> declaration.
    const trailingSlashAliases = ['/self-study/', '/self-study/algebra/', '/self-study/recover/'];
    expect(handledRoutes.sort()).toEqual(
      [...declaredRoutes, ...retiredStaticRoutes, ...trailingSlashAliases].sort()
    );
  });

  test('redirects the retired walkthrough without publishing the old media', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const redirects = fs.readFileSync(path.join(publicDir, '_redirects'), 'utf8');
    expect(redirects).toMatch(/^\/demo\/walkthrough\.html\s+\/pricing\s+301!$/m);
    for (const file of ['walkthrough.html', 'giis-demo.mp4', 'giis-demo-poster.jpg']) {
      expect(fs.existsSync(path.join(publicDir, 'demo', file))).toBe(false);
    }
  });

  test('keeps unlisted admissions downloads out of search indexes and shared caches', () => {
    const headers = fs.readFileSync(
      path.resolve(process.cwd(), 'public', '_headers'),
      'utf8'
    );
    expect(headers).toMatch(
      /\/admissions-materials\/\*[\s\S]*X-Robots-Tag:\s*noindex, nofollow, noarchive/
    );
    expect(headers).toMatch(
      /\/admissions-materials\/\*[\s\S]*Cache-Control:\s*private, no-store/
    );
  });
});

describe('first HTML response before JavaScript', () => {
  const read = file => fs.readFileSync(path.resolve(process.cwd(), 'public', file), 'utf8');
  const template = read('index.html');
  const doc = route => new DOMParser().parseFromString(render(template, route), 'text/html');

  test('unique public metadata, crawlable summaries, and only one set of hosted forms', () => {
    const titles = new Set();
    const descriptions = new Set();
    const reachable = new Set(['/']);
    for (const route of reachable) {
      const html = doc(route);
      const expected = getRouteSeo(route);
      const content = selector => {
        const elements = html.querySelectorAll(selector);
        expect(elements).toHaveLength(1);
        return elements[0].content || elements[0].href;
      };
      expect(content('link[rel=canonical]')).toBe(expected.canonicalUrl);
      expect(content('meta[property="og:url"]')).toBe(expected.canonicalUrl);
      expect(content('meta[name=robots]')).toBe(expected.robots);
      expect(content('meta[name="google-site-verification"]')).toBeTruthy();
      const { guide, lang, title, zh } = pages[route];
      expect(html.querySelector('h1').textContent).toBe(guide ? guides[guide][lang].heading : title);
      if (!guide) expect(html.querySelector('main').textContent).toContain(zh);
      expect(html.documentElement.lang).toBe(lang === 'zh' ? 'zh-Hans' : 'en');
      expect(html.querySelectorAll('form[data-netlify]')).toHaveLength(route === '/' ? 2 : 0);
      expect(html.querySelectorAll('title')).toHaveLength(1);
      titles.add(html.title);
      descriptions.add(content('meta[name=description]'));
      html.querySelectorAll('nav a').forEach(a => reachable.add(a.getAttribute('href')));
    }
    expect([...reachable].sort()).toEqual([...INDEXABLE_PATHS].sort());
    expect(titles.size).toBe(INDEXABLE_PATHS.length);
    expect(descriptions.size).toBe(INDEXABLE_PATHS.length);
  });

  test('language pairs point to each other and to themselves', () => {
    const paired = INDEXABLE_PATHS.filter(route => pages[route].alternate);
    expect(paired).toHaveLength(14);
    for (const route of INDEXABLE_PATHS) {
      const links = [...doc(route).querySelectorAll('link[rel=alternate]')].map(a => [a.hreflang, a.href]);
      expect(links).toEqual(languageAlternates(route));
      if (!pages[route].alternate) continue;
      expect(pages[pages[route].alternate].alternate).toBe(route);
      expect(links).toEqual(languageAlternates(pages[route].alternate));
      expect(links.map(([, href]) => href)).toContain(getRouteSeo(route).canonicalUrl);
      expect(route.startsWith('/zh/')).toBe(pages[route].lang === 'zh');
    }
  });

  test('only the home page has Helmet-managed school structured data', () => {
    for (const route of [...INDEXABLE_PATHS, null]) {
      const schemas = doc(route).querySelectorAll('script[type="application/ld+json"]');
      const faqRoutes = new Set(['/algebra-word-problems', '/zh/algebra-word-problems', '/algebra-linear-equations-practice', '/zh/algebra-linear-equations-practice', '/algebra-1-placement-check', '/zh/algebra-1-placement-check', '/homeschool-algebra-1-practice', '/zh/homeschool-algebra-1-practice', '/algebra-1-catch-up-plan', '/zh/algebra-1-catch-up-plan', '/transfer-students', '/zh/transfer-students', '/credit-recovery', '/zh/credit-recovery']);
      expect(schemas).toHaveLength(route === '/' || route === '/lessons' || faqRoutes.has(route) ? 1 : 0);
      if (faqRoutes.has(route)) {
        expect(schemas[0].getAttribute('data-rh')).toBe('true');
        expect(JSON.parse(schemas[0].textContent)['@type']).toBe('FAQPage');
      }
      if (route === '/') {
        expect(schemas[0].getAttribute('data-rh')).toBe('true');
        const [site, school] = JSON.parse(schemas[0].textContent);
        expect(site.url).toBe(getRouteSeo('/').canonicalUrl);
        expect(school.description).toBe(pages['/'].description);
      }
    }
  });

  test('private and invitation routes get noindex in both HTML and edge rules', () => {
    const html = doc(null);
    expect(html.querySelector('meta[name=robots]').content).toMatch(/^noindex/);
    expect(html.querySelector('link[rel=canonical], meta[property="og:url"], form, h1')).toBeNull();
    const noindex = [...read('_headers').matchAll(/^(\/\S*)\n +X-Robots-Tag: noindex/gm)]
      .map(match => match[1]);
    const blocked = route => noindex.some(rule =>
      rule.endsWith('/*') ? route.startsWith(rule.slice(0, -1)) : route === rule);
    const entries = read('_redirects').split('\n').map(line => line.trim().split(/\s+/));
    for (const [route, target, status] of entries) {
      if (status !== '200') continue;
      const isPrivate = !getRouteSeo(route).indexable;
      expect(blocked(route)).toBe(isPrivate);
      expect(target === '/_entries/private.html').toBe(isPrivate);
    }
    expect(blocked('/parent/demo')).toBe(false);
    expect(blocked('/parent/login')).toBe(true);
    expect(read('robots.txt')).not.toMatch(/^Disallow:\s*\//m);
  });
});
