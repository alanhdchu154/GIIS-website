import pages from './publicPages.json';

export const SITE_ORIGIN = 'https://genesisideas.school';

// An explicit allowlist shared by the browser and the static build.
export const INDEXABLE_PATHS = Object.keys(pages);

const INDEXABLE_SET = new Set(INDEXABLE_PATHS);

export function normalizePathname(pathname = '/') {
  if (!pathname || pathname === '/') return '/';
  return `/${pathname.split('/').filter(Boolean).join('/')}`;
}

export function getRouteSeo(pathname) {
  const normalizedPath = normalizePathname(pathname);
  const indexable = INDEXABLE_SET.has(normalizedPath);

  return {
    indexable,
    canonicalUrl: indexable
      ? `${SITE_ORIGIN}${normalizedPath === '/' ? '/' : normalizedPath}`
      : null,
    robots: indexable ? 'index, follow' : 'noindex, nofollow',
  };
}

/** Reciprocal hreflang set for pages that have one URL per language. */
export function languageAlternates(route) {
  const page = pages[route];
  if (!page?.alternate) return [];
  const [en, zh] = page.lang === 'zh' ? [page.alternate, route] : [route, page.alternate];
  return [['en', SITE_ORIGIN + en], ['zh-Hans', SITE_ORIGIN + zh], ['x-default', SITE_ORIGIN + en]];
}
