import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import FaqJsonLd from '../../../seo/FaqJsonLd';
import Nav from '../../main/Nav';
import pages from '../../../seo/publicPages.json';
import guideContent from '../../../seo/guideContent.json';
import { localizePath } from '../../../seo/localePaths';
import './credit-guides.css';

const { transfer, recovery: recoveryGuide } = guideContent;

function Guide({ recovery, lang }) {
  const english = lang === 'en';
  const t = (en, zh) => english ? en : zh;
  const to = path => localizePath(path, lang);
  const page = pages[to(recovery ? '/credit-recovery' : '/transfer-students')];
  const data = (recovery ? recoveryGuide : transfer)[lang];
  const [done, setDone] = useState([]);
  const [copied, setCopied] = useState('');
  const [messageLang, setMessageLang] = useState(lang);
  const message = (recovery ? recoveryGuide : transfer)[messageLang].message;
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied('ok');
    } catch {
      setCopied('manual');
    }
  }
  return (
    <article className="credit-guide">
      <header className="cg-head">
        <div className="cg-width">
          <nav aria-label={t('Family guides', '家庭指南')}>
            <Link aria-current={!recovery ? 'page' : undefined} to={to('/transfer-students')}>{t('Switch schools', '转入新学校')}</Link>
            <Link aria-current={recovery ? 'page' : undefined} to={to('/credit-recovery')}>{t('Retake one class', '留在原校补修')}</Link>
          </nav>
          <h1>{data.heading}</h1>
          <p>{data.intro}</p>
        </div>
      </header>
      <div className="cg-width cg-body">
        <section className="cg-check">
          <h2>{data.checklist}</h2>
          <p className="cg-meta" aria-live="polite">
            {t(`${done.length} of 3 checked · Clears on refresh`, `已确认 ${done.length} / 3 项 · 刷新即清除`)}
          </p>
          {data.steps.map((step, i) => (
            <label key={step}>
              <input type="checkbox" checked={done.includes(i)}
                onChange={() => setDone(items => items.includes(i) ? items.filter(n => n !== i) : [...items, i])} />
              <span>{step}</span>
            </label>
          ))}
          <p className="cg-boundary">{data.notice}</p>
        </section>
        <aside className="cg-example">
          <h2>{data.example}</h2>
          <p>{data.situation}</p>
          <p>{data.answer}</p>
          <Link to={to(recovery ? '/transfer-students' : '/credit-recovery')}>
            {recovery ? t('Considering a full transfer? →', '考虑转学？查看转学指南 →') : t('Only missing one class? →', '只缺一门课？查看补修指南 →')}
          </Link>
        </aside>
        <section className="cg-message">
          <h2>{data.recipient}</h2>
          <blockquote lang={messageLang}>{message}</blockquote>
          <div className="cg-actions">
            <button type="button" onClick={copy}>{t('Copy questions', '复制问题')}</button>
            <button className="cg-light" type="button" onClick={() => {
              setMessageLang(messageLang === 'en' ? 'zh' : 'en');
              setCopied('');
            }}>{messageLang === 'en' ? '中文模板' : 'English template'}</button>
            <button className="cg-light" type="button" onClick={() => window.print()}>{t('Print guide', '打印指南')}</button>
          </div>
          <p role="status" className="cg-meta">{copied === 'ok' ? t('Copied. Nothing was sent.', '已复制，没有发送。') :
            copied === 'manual' ? t('Select and copy the text above.', '请选中上方文字后手动复制。') :
              t('No name or school records needed. You decide what to send.', '无需填写姓名或学籍资料。是否发送由你决定。')}</p>
        </section>
        <section className="cg-faq">
          <h2>{t('Questions families ask', '家长常见问题')}</h2>
          {page.questions.map(q => <details key={q[lang][0]}><summary>{q[lang][0]}</summary><p>{q[lang][1]}</p></details>)}
        </section>
        <section className="cg-next">
          <h2>{t('Try an Algebra I problem together', '一起试做一道代数 I 应用题')}</h2>
          <p>{t('See a worked solution and a practice report. Free, no sign-in, no academic credit. Answers stay on this page.', '试做后可看解题过程和练习报告。免费、免登录、不授学分，答案仅保留在练习页面。')}</p>
          <a className="cg-practice" href={'/try/algebra/?src=' + (recovery ? 'guide-' : 'transfer-') + lang + '#try-' + lang} referrerPolicy="no-referrer">
            {t('Try free practice →', '免费试做 →')}
          </a>
          <Link to={to('/algebra-word-problems')}>{t('Read the word problem guide', '看英文应用题讲解')}</Link>
          <Link to={to('/algebra-linear-equations-practice')}>{t('Practice linear equations word problems', '线性方程应用题练习')}</Link>
          <Link to={to('/algebra-1-placement-check')}>{t('Algebra 1 readiness self-check', '代数 I 准备度自测')}</Link>
          <Link to={to('/homeschool-algebra-1-practice')}>{t('Homeschool Algebra 1 practice', '在家自学代数 I 练习')}</Link>
          <Link to={to('/algebra-1-catch-up-plan')}>{t('Mid-year Algebra 1 catch-up plan', '学期中代数 I 补习计划')}</Link>
          {recovery ? <Link to="/lessons">{t('Browse sample lessons', '浏览示范课')}</Link> :
            <Link to="/academics">{t('See the graduation framework', '查看毕业要求')}</Link>}
        </section>
        {!recovery && <section className="cg-cost">
          <h2>{t('Comparing school costs?', '想比较转学费用？')}</h2>
          <p>{t('Published tuition is for the school program. No plan guarantees admission, credit or a particular graduation date. Confirm availability and the written course plan before paying.', '公布的学费适用于学校课程。任何方案都不保证录取、学分或毕业日期。付款前请先确认服务能否安排，并取得书面课程计划。')}</p>
          <Link to="/pricing">{t('Compare tuition and support', '比较学费与支持范围')}</Link>
          <Link to="/trust-center">{t('Check school status', '核对学校资质')}</Link>
        </section>}
      </div>
    </article>
  );
}

export default function TransferStudentsPage({ language, toggleLanguage, recovery = false }) {
  const lang = language === 'zh' ? 'zh' : 'en';
  return (
    <>
      <div className="row"><Nav language={language} toggleLanguage={toggleLanguage} /></div>
      <FaqJsonLd questions={pages[localizePath(recovery ? '/credit-recovery' : '/transfer-students', lang)].questions} lang={lang} />
      <Guide key={String(recovery) + lang} recovery={recovery} lang={lang} />
    </>
  );
}
