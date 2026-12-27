// Run after CRA has injected hashed assets. Never read runtime, form or student data.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const pages = require('../src/seo/publicPages.json');
const guides = require('../src/seo/guideContent.json');
const homeSchema = require('../src/seo/homeSchema');
const origin = 'https://genesisideas.school';
const school = pages['/'].title;
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const p = text => '<p>' + escape(text) + '</p>';
const labeled = (label, text) => '<p><strong>' + escape(label) + '</strong><br>' + escape(text) + '</p>';
const h2 = text => '<h2>' + escape(text) + '</h2>';
const list = (items, tag) => '<' + tag + '>' + items.map(item => '<li>' + escape(item) + '</li>').join('') + '</' + tag + '>';

const practiceHrefFor = lang => '/try/algebra/?src=guide-' + lang + '#try-' + lang;
// The same words the React page shows, readable without JavaScript.
function guideBody({ guide, lang, questions }) {
  const g = guides[guide][lang];
  const faq = questions.map(q => '<h3>' + escape(q[lang][0]) + '</h3>' + p(q[lang][1])).join('');
  const landingLinks = '<p>' + (lang === 'zh'
    ? '<a href="/zh/algebra-linear-equations-practice">线性方程应用题练习</a> · <a href="/zh/algebra-1-placement-check">代数 I 准备度自测</a> · <a href="/zh/homeschool-algebra-1-practice">在家自学代数 I 练习</a> · <a href="/zh/algebra-1-catch-up-plan">学期中代数 I 补习计划</a>'
    : '<a href="/algebra-linear-equations-practice">Linear equations word problems practice</a> · <a href="/algebra-1-placement-check">Algebra 1 readiness self-check</a> · <a href="/homeschool-algebra-1-practice">Homeschool Algebra 1 practice</a> · <a href="/algebra-1-catch-up-plan">Mid-year Algebra 1 catch-up plan</a>') + '</p>';
  if (['linear', 'placement', 'homeschool', 'catchup'].includes(guide)) {
    const wordGuide = lang === 'zh' ? '/zh/algebra-word-problems' : '/algebra-word-problems';
    const other = ({ linear: '/algebra-1-placement-check', placement: '/algebra-linear-equations-practice', homeschool: '/algebra-1-catch-up-plan', catchup: '/homeschool-algebra-1-practice' })[guide];
    const otherHref = lang === 'zh' ? '/zh' + other : other;
    return p(g.intro) + '<p><a href="/try/algebra/?src=guide-' + lang + '#try-' + lang + '">' + escape(g.practice) + '</a></p>' +
      h2(g.skillsTitle) + '<ul>' + g.skills.map(([name, text]) => '<li><strong>' + escape(name) + '</strong>: ' + escape(text) + '</li>').join('') + '</ul>' +
      h2(g.examplesTitle) + g.examples.map(item => '<h3>' + escape(item.title) + '</h3><blockquote lang="en">' +
        escape(item.passage) + '</blockquote>' + labeled(g.answerLabel, item.answer) + labeled(g.trapLabel, item.trap)).join('') +
      h2(g.spotsTitle) + list(g.spots, 'ul') + h2(g.routineTitle) + list(g.routine, 'ol') +
      h2(g.nextTitle) + p(g.nextText) + '<p><a href="' + practiceHrefFor(lang) + '">' + escape(g.practice) + '</a> · <a href="' + wordGuide + '">' + escape(g.more) + '</a> · <a href="' + otherHref + '">' + escape(g.other) + '</a></p>' +
      p(g.notice) + h2(g.faqTitle) + faq;
  }
  if (guide !== 'algebra') {
    const src = (guide === 'transfer' ? 'transfer-' : 'guide-') + lang;
    const practiceHref = '/try/algebra/?src=' + src + '#try-' + lang;
    const practiceLabel = lang === 'zh' ? '免费试做代数 I 应用题（非学分）' : 'Try free, non-credit Algebra I practice';
    const guideHref = lang === 'zh' ? '/zh/algebra-word-problems' : '/algebra-word-problems';
    const guideLabel = lang === 'zh' ? '阅读英文应用题讲解' : 'Read the Algebra I word problem guide';
    return p(g.intro) + h2(g.checklist) + list(g.steps, 'ul') + p(g.notice) +
      h2(g.example) + p(g.situation) + p(g.answer) + h2(g.recipient) + p(g.message) +
      '<p><a href="' + practiceHref + '">' + escape(practiceLabel) + '</a> · <a href="' + guideHref + '">' + escape(guideLabel) + '</a></p>' +
      landingLinks +
      h2(lang === 'zh' ? '家长常见问题' : 'Questions families ask') + faq;
  }
  const head = '<tr>' + g.columns.map(name => '<th scope="col">' + escape(name) + '</th>').join('') + '</tr>';
  return p(g.intro) + '<p><a href="/try/algebra/?src=guide-' + lang + '#try-' + lang + '">' + escape(g.practice) + '</a></p>' +
    h2(g.phrasesTitle) + '<table>' + head + g.phrases.map(cells => '<tr><th scope="row" lang="en">' + escape(cells[0]) + '</th>' + cells.slice(1).map(cell => '<td>' + escape(cell) + '</td>').join('') + '</tr>').join('') + '</table>' +
    h2(g.examplesTitle) + g.examples.map(item => '<h3>' + escape(item.title) + '</h3><blockquote lang="en">' +
      escape(item.passage) + '</blockquote>' + labeled(g.answerLabel, item.answer) + labeled(g.trapLabel, item.trap)).join('') +
    h2(g.routineTitle) + list(g.routine, 'ol') + h2(g.practiceTitle) + p(g.practiceText) + p(g.notice) + landingLinks + h2(g.faqTitle) + faq;
}

const footerPracticeLinks = lang => {
  const zh = lang === 'zh';
  return [
    ['/try/algebra/?src=home#try-' + (zh ? 'zh' : 'en'), zh ? '免费代数 I 练习' : 'Free Algebra 1 Practice'],
    [zh ? '/zh/algebra-linear-equations-practice' : '/algebra-linear-equations-practice', zh ? '线性方程应用题练习' : 'Linear Equations Word Problems'],
    [zh ? '/zh/algebra-1-placement-check' : '/algebra-1-placement-check', zh ? '代数 I 准备度自测' : 'Algebra 1 Readiness Self-Check'],
  ];
};
function faqSchema(page) {
  if (!page || !['algebra', 'linear', 'placement', 'homeschool', 'catchup', 'transfer', 'recovery'].includes(page.guide)) return '';
  const lang = page.lang === 'zh' ? 'zh' : 'en';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: lang === 'zh' ? 'zh-Hans' : 'en',
    mainEntity: page.questions.map(q => ({
      '@type': 'Question',
      name: q[lang][0],
      acceptedAnswer: { '@type': 'Answer', text: q[lang][1] },
    })),
  };
  return '<script data-rh="true" type="application/ld+json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>';
}

const lessonsManifest = require('../public/data/lessons-manifest.json');
// Subject labels follow the public course catalog. Courses that are not named
// there stay under "Other courses" instead of being assigned a subject.
const LESSON_SUBJECTS = [
  ['English Language Arts', ['English I', 'English I - Writing', 'English II', 'English II - Literature', 'English III', 'English III - Literature', 'English IV - Advanced Composition', 'English IV - Writing & Communication']],
  ['Mathematics', ['Algebra I', 'Algebra II', 'Calculus', 'Geometry', 'Pre-Calculus', 'Statistics', 'Trigonometry']],
  ['Science', ['Biology', 'Biology Advanced', 'Chemistry', 'Environmental Science', 'Physics - Mechanics', 'Physics Fundamentals']],
  ['Social Studies', ['Economics', 'Economics Seminar', 'Geography', 'Government', 'Sociology', 'U.S. History', 'World History', 'World Politics']],
  ['Health & Physical Education', ['Athletic Training', 'Fitness Leadership', 'Health & Wellness', 'Health and Nutrition', 'Physical Education', 'Sports Management & Leadership', 'Sports Psychology']],
  ['Electives — Business & Finance', ['Business Ethics & Critical Thinking', 'Business Law', 'Business Strategy & Writing', 'Business Technology & Digital Literacy', 'Business Writing', 'Corporate Finance', 'Digital Marketing', 'Entrepreneurship Fundamentals', 'Introduction to Business & Economics', 'Leadership Communication', 'Marketing & Communication', 'Personal Finance / Applied Economics']],
  ['Electives — Psychology & Behavioral Science', ['Abnormal Psychology', 'Behavioral Science', 'Cognitive Psychology', 'Counseling & Mental Health Studies', 'Experimental Psychology', 'Human Development', 'Introduction to Psychology', 'Media Psychology', 'Psychology Foundations', 'Psychology Seminar / Capstone', 'Social Psychology']],
  ['Electives — Communication & Research', ['Academic Writing', 'Business Media Literacy', 'Business Research Methods', 'College Research & Writing', 'Digital Literacy', 'Digital Media & Society', 'Ethics & Critical Thinking', 'Introduction to Communication', 'Media & Society', 'Public Speaking', 'Research Methods in Social Science']],
];
function lessonCourses() {
  return Object.keys(lessonsManifest.by_course)
    .filter(name => (lessonsManifest.by_course[name] || []).length)
    .sort((a, b) => a.localeCompare(b))
    .map(name => ({
      name,
      slug: lessonsManifest.by_course[name][0].course_slug,
      lessons: [...lessonsManifest.by_course[name]].sort((a, b) => a.module_number - b.module_number),
    }));
}
function lessonsCatalogHtml() {
  const courses = lessonCourses();
  const byName = new Map(courses.map(course => [course.name, course]));
  const placed = new Set();
  const sections = [];
  const renderCourse = course => {
    placed.add(course.name);
    const items = course.lessons.map(lesson => {
      const href = lesson.youtube_id
        ? 'https://www.youtube.com/watch?v=' + lesson.youtube_id
        : lesson.url;
      const label = 'Module ' + lesson.module_number + ': ' + lesson.module_title;
      return '<li>' + (href
        ? '<a href="' + escape(href) + '" rel="noopener noreferrer">' + escape(label) + '</a>'
        : escape(label)) + '</li>';
    }).join('');
    return '<section id="' + escape(course.slug) + '"><h3>' + escape(course.name) + '</h3><ul>' + items + '</ul></section>';
  };
  for (const [subject, names] of LESSON_SUBJECTS) {
    const group = names.map(name => byName.get(name)).filter(Boolean);
    if (!group.length) continue;
    sections.push('<section><h2>' + escape(subject) + '</h2>' + group.map(renderCourse).join('') + '</section>');
  }
  const other = courses.filter(course => !placed.has(course.name));
  if (other.length) {
    sections.push('<section><h2>Other courses</h2>' + other.map(renderCourse).join('') + '</section>');
  }
  const lessonCount = courses.reduce((sum, course) => sum + course.lessons.length, 0);
  return '<p lang="zh-CN">' + escape(pages['/lessons'].zh) + '</p>' + '<p>This page lists the ' + lessonCount + ' lesson videos in the public lesson library, in ' + courses.length + ' courses. Course names and lesson titles come from the lesson catalog. A listing does not mean every video is final; some videos are still being revised.</p>' +
    '<p>GIIS is a Florida-registered private online school and does not claim accreditation.</p>' +
    '<p><a href="/try/algebra/?src=courses#try-en">Free Non-Credit Algebra 1 Practice — no account required</a></p>' +
    sections.join('');
}
function lessonsItemList() {
  const courses = lessonCourses();
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'GIIS lesson library courses',
    numberOfItems: courses.length,
    itemListElement: courses.map((course, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: course.name,
      url: origin + '/lessons#' + course.slug,
    })),
  };
  return '<script data-rh="true" type="application/ld+json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>';
}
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
    if (page.alternate) {
      const [en, zh] = page.lang === 'zh' ? [page.alternate, route] : [route, page.alternate];
      for (const [code, target] of [['en', en], ['zh-Hans', zh], ['x-default', en]]) {
        head.push('<link data-rh="true" rel="alternate" hreflang="' + code + '" href="' + origin + target + '">');
      }
    }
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
    const faq = faqSchema(page);
    if (faq) head.push(faq);
    if (route === '/lessons') head.push(lessonsItemList());
    const links = (isHome ? page.links : ['/', ...page.links]).map(link => {
      assert(Object.hasOwn(pages, link), 'Unknown public link ' + link);
      return '<a href="' + escape(link) + '">' + escape(pages[link].title) + '</a>';
    });
    const heading = page.guide ? guides[page.guide][page.lang].heading : page.title;
    const summary = route === '/lessons' ? lessonsCatalogHtml() : page.guide ? guideBody(page) :
      isHome
        ? '<section aria-label="Misconception-driven diagnostics">' +
          '<h2>We don&#39;t just mark answers wrong — we show you why you missed them.</h2>' +
          p(page.description) +
          '<p lang="zh-CN">' + escape(page.zh) + '</p>' +
          '<p><a href="/try/algebra/?src=home#try-en">Free 3-Min Algebra Check</a> · ' +
          '<a href="/try/microwave-sparks/?src=home">Try 3-Question Science Check</a> · ' +
          '<a href="/lessons">Browse 820 Free Lessons</a></p>' +
          '</section>'
        : p(page.description) + '<p lang="zh-CN">' + escape(page.zh) + '</p>';
    body = '<main style="max-width:48rem;margin:auto;padding:2rem 1rem;line-height:1.6;color:#1a2d5a">' +
      '<h1>' + escape(heading) + '</h1>' + summary + '<nav>' + links.join(' · ') + '</nav>' +
      '<footer aria-label="' + (page.lang === 'zh' ? '代数练习' : 'Algebra practice') + '">' +
      '<p>' + footerPracticeLinks(page.lang).map(([href, label]) => '<a href="' + escape(href) + '">' + escape(label) + '</a>').join(' · ') +
      '</p></footer></main>';
  }

  // Netlify needs the two form declarations just once, on the root document.
  const html = isHome ? template : template.replace(/<form\b[^>]*data-netlify[^>]*>[\s\S]*?<\/form>/gi, '');
  const localized = page && page.lang === 'zh' ? html.replace('<html lang="en">', '<html lang="zh-Hans">') : html;
  return localized.replace(/<title>[^<]*<\/title>/, () => head.join('\n'))
    .replace(/<div id="root"><\/div>/, () => '<div id="root">' + body + '</div>');
}

function build(dir) {
  const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
  const template = read('index.html');
  assert.match(template, /<div id="root"><\/div>/);
  assert.match(template, /<title>[^<]*<\/title>/);
  assert.doesNotMatch(template, /rel="canonical"|name="robots"|name="description"|property="og:/i);
  const staticSitemapRoutes = ['/try/algebra/', '/try/microwave-sparks/', '/try/pizza-area/', '/try/percent-trap/'];
  const sitemap = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(sitemap.sort(), [...Object.keys(pages), ...staticSitemapRoutes].map(route => origin + route).sort());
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
