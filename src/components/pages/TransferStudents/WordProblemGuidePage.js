import React from 'react';
import { Link } from 'react-router-dom';
import FaqJsonLd from "../../../seo/FaqJsonLd";
import Nav from '../../main/Nav';
import pages from '../../../seo/publicPages.json';
import guideContent from '../../../seo/guideContent.json';
import './credit-guides.css';

export default function WordProblemGuidePage({ language, toggleLanguage }) {
  const lang = language === 'zh' ? 'zh' : 'en';
  const data = guideContent.algebra[lang];
  const page = pages[lang === 'zh' ? '/zh/algebra-word-problems' : '/algebra-word-problems'];
  const practiceUrl = '/try/algebra/?src=guide-' + lang + '#try-' + lang;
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
            <h2>{data.phrasesTitle}</h2>
            <table>
              <thead><tr>{data.columns.map(name => <th key={name} scope="col">{name}</th>)}</tr></thead>
              <tbody>
                {data.phrases.map(([phrase, meaning, math]) => (
                  <tr key={phrase}><th scope="row" lang="en">{phrase}</th><td>{meaning}</td><td>{math}</td></tr>
                ))}
              </tbody>
            </table>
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
            <h2>{data.routineTitle}</h2>
            <ol>{data.routine.map(step => <li key={step}>{step}</li>)}</ol>
          </section>
          <section className="cg-next">
            <h2>{data.practiceTitle}</h2>
            <p>{data.practiceText}</p>
            <a className="cg-practice" href={practiceUrl} referrerPolicy="no-referrer">{data.practice}</a>
            <Link to="/lessons">{data.more}</Link>
            <Link to={lang === 'zh' ? '/zh/algebra-linear-equations-practice' : '/algebra-linear-equations-practice'}>{lang === 'zh' ? '线性方程应用题练习' : 'Linear equations word problems practice'}</Link>
            <Link to={lang === 'zh' ? '/zh/algebra-1-placement-check' : '/algebra-1-placement-check'}>{lang === 'zh' ? '代数 I 准备度自测' : 'Algebra 1 readiness self-check'}</Link>
            <Link to={lang === 'zh' ? '/zh/homeschool-algebra-1-practice' : '/homeschool-algebra-1-practice'}>{lang === 'zh' ? '在家自学代数 I 练习' : 'Homeschool Algebra 1 practice'}</Link>
            <Link to={lang === 'zh' ? '/zh/algebra-1-catch-up-plan' : '/algebra-1-catch-up-plan'}>{lang === 'zh' ? '学期中代数 I 补习计划' : 'Mid-year Algebra 1 catch-up plan'}</Link>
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
