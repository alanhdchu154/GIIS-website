// Run after CRA has injected hashed assets. Never read runtime, form or student data.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const pages = require('../src/seo/publicPages.json');
const homeSchema = require('../src/seo/homeSchema');
const origin = 'https://genesisideas.school';
const school = pages['/'].title;
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function render(template, route) {
  const page = route && pages[route];
  const isHome = route === '/';
  const title = page && !isHome ? page.title + ' | GIIS' : school;
  // data-rh lets Helmet replace these tags on client navigation, including
  // private → public and public → private transitions.
  const head = [
    '<title>' + escape(title) + '</title>',
    '<meta data-rh="true" name="robots" content="' +
      (page ? 'index, follow' : 'noindex, nofollow, noarchive') + '">'
  ];
  let body = '';
  if (page) {
    const url = origin + route;
    head.push(
      '<link data-rh="true" rel="canonical" href="' + url + '">',
      '<meta data-rh="true" name="description" content="' + escape(page.description) + '">'
    );
    const social = {
      'og:url': url, 'og:type': 'website', 'og:site_name': school,
      'og:title': title, 'og:description': page.description, 'og:image': origin + '/logo512.png',
      'twitter:card': 'summary_large_image', 'twitter:image': origin + '/logo512.png'
    };
    for (const [key, value] of Object.entries(social)) {
      const attr = key.startsWith('og:') ? 'property' : 'name';
      head.push('<meta data-rh="true" ' + attr + '="' + key + '" content="' + escape(value) + '">');
    }
    if (isHome) {
      head.push('<script data-rh="true" type="application/ld+json">' + homeSchema + '</script>');
    }
    const links = (isHome ? page.links : ['/', ...page.links]).map(link => {
      assert(Object.hasOwn(pages, link), 'Unknown public link ' + link);
      return '<a href="' + escape(link) + '">' + escape(pages[link].title) + '</a>';
    });
    const questions = (page.questions || []).map(({ en, zh }) =>
      '<h2>' + escape(en[0]) + '</h2><p>' + escape(en[1]) + '</p>' +
      '<div lang="zh-CN"><h2>' + escape(zh[0]) + '</h2><p>' + escape(zh[1]) + '</p></div>'
    ).join('');
    body = '<main style="max-width:48rem;margin:auto;padding:2rem 1rem;line-height:1.6;color:#1a2d5a">' +
      '<h1>' + escape(page.title) + '</h1><p>' + escape(page.description) + '</p>' +
      '<p lang="zh-CN">' + escape(page.zh) + '</p>' + questions + '<nav>' + links.join(' · ') + '</nav></main>';
  }

  // Netlify needs the two form declarations just once, on the root document.
  const html = isHome ? template : template.replace(/<form\b[^>]*data-netlify[^>]*>[\s\S]*?<\/form>/gi, '');
  return html.replace(/<title>[^<]*<\/title>/, () => head.join('\n'))
    .replace(/<div id="root"><\/div>/, () => '<div id="root">' + body + '</div>');
}

function build(dir) {
  const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
  const template = read('index.html');
  assert.match(template, /<div id="root"><\/div>/);
  assert.match(template, /<title>[^<]*<\/title>/);
  assert.doesNotMatch(template, /rel="canonical"|name="robots"|name="description"|property="og:/i);
  const sitemap = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(sitemap.sort(), Object.keys(pages).map(route => origin + route).sort());
  const rules = read('_redirects').split(/\r?\n/).map(line => line.trim().split(/\s+/));
  const targets = new Map();
  for (const [route, target, status] of rules) {
    if (status !== '200') continue;
    const isPublic = Object.hasOwn(pages, route);
    const expected = route === '/' ? '/index.html' : isPublic ? '/_entries' + route + '.html' : '/_entries/private.html';
    assert.equal(target, expected, 'Unexpected HTML target for ' + route);
    targets.set(route, target);
  }
  const write = (file, html) => {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, html);
  };
  for (const route of Object.keys(pages)) {
    assert.match(route, /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/);
    assert(targets.has(route), 'No public rewrite for ' + route);
    write(targets.get(route), render(template, route));
  }
  write('_entries/private.html', render(template, null));
  console.log('Built ' + sitemap.length + ' public HTML pages and one noindex app entry.');
}
if (require.main === module) build(path.resolve(process.env.BUILD_PATH || 'build'));
module.exports = { render, build };
