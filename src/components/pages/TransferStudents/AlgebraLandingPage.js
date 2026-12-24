import React from 'react';
import { Link } from 'react-router-dom';
import FaqJsonLd from "../../../seo/FaqJsonLd";
import Nav from '../../main/Nav';
import pages from '../../../seo/publicPages.json';
import guideContent from '../../../seo/guideContent.json';
import './credit-guides.css';

// Data-driven bilingual landing pages for the two Algebra 1 landing guides.
const ROUTES = {
  linear: { en: '/algebra-linear-equations-practice', zh: '/zh/algebra-linear-equations-practice', other: 'placement' },
  placement: { en: '/algebra-1-placement-check', zh: '/zh/algebra-1-placement-check', other: 'linear' },
  homeschool: { en: '/homeschool-algebra-1-practice', zh: '/zh/homeschool-algebra-1-practice', other: 'catchup' },
  catchup: { en: '/algebra-1-catch-up-plan', zh: '/zh/algebra-1-catch-up-plan', other: 'homeschool' },
};

export default function AlgebraLandingPage({ language, toggleLanguage, kind = 'linear' }) {
  const lang = language === 'zh' ? 'zh' : 'en';
  const routes = ROUTES[kind];
  const data = guideContent[kind][lang];
  const page = pages[routes[lang]];
  const practiceUrl = '/try/algebra/?src=guide-' + lang + '#try-' + lang;
  const wordGuide = lang === 'zh' ? '/zh/algebra-word-problems' : '/algebra-word-problems';
  const otherGuide = ROUTES[routes.other][lang];
  return (
    <>
      <div className="row"><Nav language={language} toggleLanguage={toggleLanguage} /></div>
      <FaqJsonLd questions={page.questions} lang={lang} />
      <article className="credit-guide cg-words">
        <header className="cg-head">
          <div className="cg-width">
            <h1>{data.heading}</h1>
            <p>{data.intro}</p>
            <a className="cg-practice cg-start" href={practiceUrl} referrerPolicy="no-referrer">{data.practice}</a>
          </div>
        </header>
        <div className="cg-width cg-body">
          <section className="cg-wide">
            <h2>{data.skillsTitle}</h2>
            <ul>{data.skills.map(([name, text]) => <li key={name}><strong>{name}</strong>: {text}</li>)}</ul>
          </section>
          <section className="cg-wide">
            <h2>{data.examplesTitle}</h2>
            {data.examples.map(item => (
              <div className="cg-problem" key={item.title}>
                <h3>{item.title}</h3>
                <blockquote lang="en">{item.passage}</blockquote>
                <p><strong>{data.answerLabel}</strong> {item.answer}</p>
                <p><strong>{data.trapLabel}</strong> {item.trap}</p>
              </div>
            ))}
          </section>
          <section className="cg-wide">
            <h2>{data.spotsTitle}</h2>
            <ul>{data.spots.map(item => <li key={item}>{item}</li>)}</ul>
          </section>
          <section className="cg-wide">
            <h2>{data.routineTitle}</h2>
            <ol>{data.routine.map(step => <li key={step}>{step}</li>)}</ol>
          </section>
          <section className="cg-next">
            <h2>{data.nextTitle}</h2>
            <p>{data.nextText}</p>
            <a className="cg-practice" href={practiceUrl} referrerPolicy="no-referrer">{data.practice}</a>
            <Link to={wordGuide}>{data.more}</Link>
            <Link to={otherGuide}>{data.other}</Link>
            <p className="cg-boundary">{data.notice}</p>
          </section>
          <section className="cg-faq">
            <h2>{data.faqTitle}</h2>
            {page.questions.map(q => <details key={q[lang][0]}><summary>{q[lang][0]}</summary><p>{q[lang][1]}</p></details>)}
          </section>
        </div>
      </article>
    </>
  );
}
