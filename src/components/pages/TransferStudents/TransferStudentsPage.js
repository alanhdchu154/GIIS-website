import React, { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import Nav from '../../main/Nav';
import pages from '../../../seo/publicPages.json';
import './credit-guides.css';

const transfer = {
  en: {
    heading: 'Will my credits transfer if I switch high schools midyear?',
    intro: 'Start with what the transcript actually shows. Separate finished courses from work still in progress, then check which graduation requirements each course could meet.',
    example: 'A midyear move',
    situation: 'A student has a final grade for English 10 but only a progress report for chemistry.',
    answer: 'List English 10 for review. Keep chemistry separate and ask whether finishing the term first would preserve more work.',
    checklist: 'What to prepare for a transfer review',
    steps: [
      'Request an official transcript from each high school, including summer and online courses.',
      'Mark completed semesters, credit amounts and courses still in progress. Add syllabi for unfamiliar course titles.',
      'Ask the receiving school to list required subjects, remaining credits, start date and total cost in writing.',
    ],
    recipient: 'Questions for the new school',
    message: 'We are considering a midyear transfer. Which completed courses could meet your graduation requirements? How do you handle classes still in progress? Please confirm remaining courses, possible start dates, total costs and a secure way to submit records before we withdraw.',
    notice: 'This guide cannot approve admission, determine transfer credit or reserve a start date. GIIS staff review is currently unavailable through this guide. Keep your records private and wait for a confirmed secure channel.',
  },
  zh: {
    heading: '学期中转到美国线上高中，原来的学分怎么算？',
    intro: '先看成绩单，把已结课和还在上的课分开，再逐科核对新学校的毕业要求。',
    example: '举个转学例子',
    situation: '学生已有十年级英语的期末成绩，化学却只有期中进度报告。',
    answer: '把英语列入已修课程。化学单独列为在修，先问新学校，读完这个学期再转能否保留更多学习成果。',
    checklist: '转学分审核前，先准备这三项',
    steps: [
      '向每所读过的高中索取正式成绩单，包括暑期课和网课。',
      '标出已修学期、学分和在修课程。课程名称不常见时，附上课程大纲。',
      '请新学校书面列明还缺哪些必修课和学分、何时能入读，以及总费用。',
    ],
    recipient: '可以这样问新学校',
    message: '您好，我们考虑在学期中转学。请问已修课程可以满足哪些毕业要求？在修课程如何处理？在办理原校退学前，希望先确认剩余课程、可入学时间、总费用，以及安全提交学籍材料的方式。谢谢！',
    notice: '这份指南不能决定录取、认定学分或预留入学日期。此处暂不受理 GIIS 人工审核。请自行保管成绩单，等校方确认安全提交方式后再提供。',
  },
};
const recoveryGuide = {
  en: {
    heading: 'Can I retake one high school class online for credit?',
    intro: 'Ask the school issuing the diploma to approve the exact course before paying. A missing credit, a low grade and a class never taken can each require a different solution.',
    example: 'One failed semester',
    situation: 'A student passed Algebra I in the fall but failed the spring semester.',
    answer: 'Ask if the spring half alone can earn the missing credit. Separately, ask whether the original grade will still count toward GPA.',
    checklist: 'Before paying for an online retake',
    steps: [
      'Confirm the course code, missing semester and credit amount with the school counselor.',
      'Get written approval for the provider and course. Ask whether you need credit recovery, a full retake or a first-time course.',
      'Confirm the grading rule, exam requirements and deadline for the school to receive an official transcript.',
    ],
    recipient: 'Questions for your current counselor',
    message: 'We want to stay at our current school and make up one class. Which course code, semester and credit amount are missing? Which online providers and courses do you approve? Will the original grade still affect GPA? Are exams required, and when must you receive the official transcript?',
    notice: 'GIIS offers free practice here. It earns no school credit, changes no grades and cannot be used as an official transcript. No credit recovery course is sold on this page.',
  },
  zh: {
    heading: '美国高中一门课没过，能在线补学分吗？',
    intro: '付款前，先请负责颁发毕业证的学校书面确认具体课程。缺学分、想提高成绩、从未修过这门课，处理方式可能不同。',
    example: '只有一个学期没过',
    situation: '代数 I 上学期通过了，下学期没通过。',
    answer: '先问能否只重修下学期来补足学分。再单独确认，原来的成绩是否仍会计入 GPA。',
    checklist: '报名补修网课前，先确认这三件事',
    steps: [
      '请原校升学指导老师确认课程代码、缺哪个学期和多少学分。',
      '请学校书面确认认可的机构和课程。问清要补修、完整重修，还是首次修读。',
      '确认原成绩如何处理、是否另需考试，以及学校收到正式成绩单的截止日。',
    ],
    recipient: '可以这样问原校指导老师',
    message: '您好，我们想留在原校补一门课。请问缺的是哪个课程代码、哪个学期、多少学分？学校认可哪些线上机构和课程？原成绩还会计入 GPA 吗？是否另需考试？最晚何时需要收到正式成绩单？谢谢！',
    notice: '这里提供的是 GIIS 免费练习，不授予学分，不更改成绩，也不出具正式成绩单。本页不出售补学分课程。',
  },
};

function Guide({ recovery, lang }) {
  const english = lang === 'en';
  const t = (en, zh) => english ? en : zh;
  const page = pages[recovery ? '/credit-recovery' : '/transfer-students'];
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
      {!english && <Helmet>
        <title>{recovery ? '美国高中在线补学分与重修指南 | GIIS' : '学期中转学与美国高中学分认定 | GIIS'}</title>
        <meta name="description" content={page.zh} />
      </Helmet>}
      <header className="cg-head">
        <div className="cg-width">
          <nav aria-label={t('Family guides', '家庭指南')}>
            <Link aria-current={!recovery ? 'page' : undefined} to="/transfer-students">{t('Switch schools', '转入新学校')}</Link>
            <Link aria-current={recovery ? 'page' : undefined} to="/credit-recovery">{t('Retake one class', '留在原校补修')}</Link>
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
          <Link to={recovery ? '/transfer-students' : '/credit-recovery'}>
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
          {page.questions.map(q => <details key={q.en[0]}><summary>{q[lang][0]}</summary><p>{q[lang][1]}</p></details>)}
        </section>
        <section className="cg-next">
          <h2>{t('Try an Algebra I problem together', '一起试做一道代数 I 应用题')}</h2>
          <p>{t('See a worked solution and a practice report. Free, no sign-in, no academic credit. Answers stay on this page.', '试做后可看解题过程和练习报告。免费、免登录、不授学分，答案仅保留在练习页面。')}</p>
          <a className="cg-practice" href={english ? '/try/algebra/#try-en' : '/try/algebra/#try-zh'} referrerPolicy="no-referrer">
            {t('Try free practice →', '免费试做 →')}
          </a>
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
      <Guide key={String(recovery) + lang} recovery={recovery} lang={lang} />
    </>
  );
}
