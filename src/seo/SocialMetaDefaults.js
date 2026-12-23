import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { SEO_DEFAULTS } from '../i18n/siteStrings';
import { getRouteSeo, languageAlternates, normalizePathname } from './routeSeo';
import pages from './publicPages.json';
import homeSchema from './homeSchema';

/** Route-aware search and social defaults (pages can override copy in their own Helmet). */
export default function SocialMetaDefaults() {
  const { pathname } = useLocation();
  const { canonicalUrl, robots } = getRouteSeo(pathname);

  const page = canonicalUrl && pages[normalizePathname(pathname)];
  const title = page ? (canonicalUrl === SEO_DEFAULTS.siteUrl ? page.title : page.title + ' | GIIS') : SEO_DEFAULTS.siteName;

  return (
    <Helmet>
      <title>{title}</title>
      {canonicalUrl === SEO_DEFAULTS.siteUrl && <script type="application/ld+json">{homeSchema}</script>}
      {page && <meta name="description" content={page.description} />}
      <meta name="robots" content={robots} />
      {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
      {page && languageAlternates(normalizePathname(pathname)).map(([hreflang, href]) => (
        <link key={hreflang} rel="alternate" hrefLang={hreflang} href={href} />
      ))}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={SEO_DEFAULTS.siteName} />
      {page && <meta property="og:url" content={canonicalUrl} />}
      {page && <meta property="og:title" content={title} />}
      {page && <meta property="og:description" content={page.description} />}
      <meta property="og:image" content={SEO_DEFAULTS.ogImage} />
      <meta name="twitter:card" content={SEO_DEFAULTS.twitterCard} />
      <meta name="twitter:image" content={SEO_DEFAULTS.ogImage} />
    </Helmet>
  );
}
