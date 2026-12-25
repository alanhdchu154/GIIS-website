import React from 'react';
import './completion.css';

const sampleRecord = {
  id: 'SAMPLE-ALGEBRA-001', grade: 92, issuedAt: '2026-12-15T18:00:00.000Z',
};

function Corner({ transform }) {
  return <g transform={transform} stroke="#a88330" fill="none" strokeWidth="1.5">
    <path d="M0 142V0H142M9 95V9H95M15 63V15H63"/>
    <path d="M0 98C11 95 22 91 25 75S19 42 31 31S59 29 75 25S95 11 98 0"/>
    <path d="M4 116q29-17 28-45Q30 34 45 45Q51 51 46 57Q41 60 39 54M116 4q-17 29-45 28Q34 30 45 45"/>
    <path d="M4 82Q13 64 4 42M82 4Q64 13 42 4M16 26Q25 20 26 16"/>
    <path d="M38 80Q37 63 53 58Q53 72 38 80M80 38Q63 37 58 53Q72 53 80 38M53 53Q67 53 69 69Q53 67 53 53" fill="#bd9b4d" stroke="none"/>
    <path d="M0 129l5 6-5 6-5-6zM129 0l6-5 6 5-6 5zM14 14l6 1 2 7-7-2z" fill="#1a2d5a"/>
    <circle cx="32" cy="32" r="3" fill="#a88330"/><circle cx="74" cy="74" r="2"/>
  </g>;
}

function Frame() {
  return <svg className="proof-frame" viewBox="0 0 1056 816" preserveAspectRatio="none" aria-hidden="true">
    <rect width="1056" height="816" fill="#1a2d5a"/>
    <rect x="8" y="8" width="1040" height="800" stroke="#be9a42" strokeWidth="1.2" fill="none"/>
    <rect x="21" y="21" width="1014" height="774" fill="#fcf8ef" stroke="#b8962e" strokeWidth="4"/>
    <rect x="30" y="30" width="996" height="756" stroke="#a88330" fill="none"/>
    <rect x="37" y="37" width="982" height="742" stroke="#b59653" strokeWidth=".7" fill="none"/>
    <Corner transform="translate(37 37)"/><Corner transform="translate(1019 37) scale(-1 1)"/>
    <Corner transform="translate(37 779) scale(1 -1)"/><Corner transform="translate(1019 779) scale(-1)"/>
    {[37,779].map(y => <g key={y} transform={'translate(528 ' + y + ')'}>
      <path d="M-42 0H42M-16 0L0 -6L16 0L0 6Z" fill="#fcf8ef" stroke="#a88330"/>
      <path d="M-6 0L0 -3L6 0L0 3Z" fill="#1a2d5a"/>
    </g>)}
  </svg>;
}

// The book is the self-study mark, intentionally separate from school credentials.
function Book() {
  return <svg className="proof-book" viewBox="0 0 180 75" aria-hidden="true">
    {[false,true].map(mirror => <g key={String(mirror)} transform={mirror ? 'translate(180 0) scale(-1 1)' : undefined}>
      <g stroke="#aa842e" strokeWidth="1.2" fill="none">
        <path d="M90 68C46 66 29 42 31 17"/>
        {[[-3,2,5],[0,14,-9],[7,26,-25],[19,37,-43],[34,44,-57]].map(([x,y,r]) =>
          <g key={x} transform={'translate(' + (x+34) + ' ' + (y+19) + ') rotate(' + r + ')'} fill="#b49243" stroke="none">
            <path d="M0 2Q-1-8 -10-12Q-10-3 0 2M1 6Q1-3 10-7Q9 1 1 6"/>
          </g>)}
        <path d="M84 22L78 12M80 26L68 20M90 18V5"/>
      </g>
      <path d="M90 58Q77 49 56 51V29L60 30V46Q77 45 90 55Z" fill="#b48e38"/>
      <path d="M89 52C81 46 74 44 63 43V22Q79 23 89 32Z" fill="#1a2d5a"/>
      <path d="M84 36Q77 31 68 30M84 41Q77 36 68 35" fill="none" stroke="#fcf8ef" strokeWidth="1"/>
    </g>)}
    <path d="M90 10L92 16L98 18L92 20L90 26L88 20L82 18L88 16Z" fill="#b48e38"/>
  </svg>;
}

export default function Completion({ state, t, go, sample = false }) {
  const record = sample ? sampleRecord : state.certificate;
  const issued = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'America/Chicago' })
    .format(new Date(record.issuedAt));
  const route = '/?verify=' + encodeURIComponent(record.id);
  return <div className="proof cert">
    <article lang="en" data-testid={sample ? 'sample-proof' : 'certificate'} className="proof-sheet">
      <Frame/>
      <div className="proof-center">
        <Book/>
        <div className="proof-brand">GIIS Learning</div>
        <h1>Certificate of Completion</h1>
        <div className="proof-line">Non-credit self-study</div>
        <div className="proof-course">Practical Algebra</div>
        <h2>{state.course.title.en}</h2>
        <p className="proof-caption">Three lessons completed <span>·</span> Assignment and final assessment passed</p>
        <div className="proof-stats">
          <div><b>{issued}</b><span>Completion date</span></div>
          <svg viewBox="0 0 16 68" aria-hidden="true">
            <path d="M8 0V24L14 34L8 44V68M8 24L2 34L8 44" stroke="#ac8938" fill="none"/>
            <path d="M8 30L11 34L8 38L5 34Z" fill="#1a2d5a"/>
          </svg>
          <div><b>{record.grade} / 100</b><span>Final score</span></div>
        </div>
        <div className="proof-number">
          <span>{sample ? 'Sample' : 'automated non-credit self-study'} <span>·</span> Record ID</span>
          {sample ? <code>{record.id}</code> : <a href={route} target="_blank" rel="noreferrer"><code>{record.id}</code></a>}
        </div>
        <p className="proof-limit">Anonymous practice record. No academic or transfer credit is awarded.</p>
      </div>
    </article>
    <div className="actions">
      {!sample && <a className="primary" data-testid="verify" href={route} target="_blank" rel="noreferrer">{t('Verify certificate', '查验证明')} ↗</a>}
      <button className={sample ? 'primary' : undefined} onClick={() => window.print()}>{t('Print / Save PDF', '打印或保存英文 PDF')}</button>
      <button data-testid="back-from-proof" className="text" onClick={() => go(sample ? 'course' : 'report')}>
        {sample ? t('Back to course', '返回课程') : t('Family report', '家长报告')}</button>
    </div>
    <p className="small">{t('This unit is for practice. For credit recovery, confirm the exact course and credit with your receiving school before enrolling.',
      '本单元只供练习。如需补学分，请在选课前先向接收学校确认可接受的课程和学分。')}</p>
  </div>;
}
