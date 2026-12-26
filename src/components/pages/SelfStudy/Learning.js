import React, { useEffect, useState } from 'react';
import Completion from './Completion';
import FamilyLearningEvidence from './FamilyLearningEvidence';
import { verifyReceipt } from './selfStudyApi';

const date = (iso, lang) => new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'zh-CN', {
  dateStyle: 'long', timeZone: 'America/Chicago',
}).format(new Date(iso));

function Lesson({ item, next, done, act, t, lang, go, busy }) {
  const [show, setShow] = useState(false);
  return <article className="paper reading">
    <div className="eyebrow">{t('Lesson ', '第 ') + item.id.slice(1) + t(' of 3', ' 课，共 3 课')}</div>
    <h1>{item.title[lang]}</h1><p>{item.body[lang]}</p>
    <div className="example"><strong>{t('Worked example', '跟着算一次')}</strong><p>{item.example[lang]}</p></div>
    <h3>{t('Try this', '换你试试')}</h3><p>{item.check[lang]}</p>
    <button data-testid="reveal" className="text" aria-expanded={show} onClick={() => setShow(!show)}>
      {show ? t('Hide solution', '收起解法') : t('Show solution', '查看解法')}</button>
    {show && <p className="explain">{item.reveal[lang]}</p>}
    <div className="actions"><button className="primary" disabled={busy} data-testid="finish-lesson"
      onClick={() => done ? go(next) : act('lesson', { lessonId: item.id })}>
      {done ? t('Continue', '继续') : t('Mark complete & continue', '学完本课，继续')} →</button></div>
  </article>;
}

function Assessment({ kind, state, t, lang, busy, act, go }) {
  const [answers, setAnswers] = useState({});
  const result = state[kind];
  const exam = kind === 'exam';
  const submit = e => {
    e.preventDefault();
    act(kind, { answers }, kind);
  };
  return <article className="paper reading">
    <div className="eyebrow">{exam ? t('Final check  /  60%', '结课测验  /  60%') : t('Assignment  /  40%', '作业  /  40%')}</div>
    <h1>{exam ? t('At the print shop', '选一家印刷店') : t('Renting a kayak', '租一艘皮划艇')}</h1>
    <p className="small">{state.course.rules[lang]}</p>
    {result && <div className={'outcome ' + (result.passed ? 'success' : '')} role="status" data-testid="result">
      <strong>{result.score}% · {result.passed ? t('Passed', '已通过') : t('Review the hints and retry', '看提示后再试一次')}</strong>
      <span>{t('Distinct submissions', '不同答案提交次数')} {result.attempts}</span>
    </div>}
    {result?.passed && <button className="primary" data-testid="next" onClick={() => go(exam ? 'certificate' : 'exam')}>
      {exam ? t('See your certificate', '查看结业证明') : t('Take the final check', '开始结课测验')} →</button>}
    {!result?.passed && <p className="small">{t('Numbers only, with up to two decimal places. Enter all five answers. Repeating a submission will keep your latest feedback.',
      '请填写全部 5 题，只填数字，最多两位小数。重复提交相同答案会保留最近一次反馈。')}</p>}
    <form onSubmit={submit} autoComplete="off">
      {state.course[kind].map((q, i) => {
        const feedback = result?.feedback.find(f => f.id === q.id);
        return <div key={q.id} className="question">
          <label htmlFor={q.id}>{i + 1}. {q.prompt[lang]}</label>
          {!result?.passed && <div className="entry"><input id={q.id} name={q.id} inputMode="decimal" required
            maxLength={11} pattern="(?:[0-9]{1,8}(?:\.[0-9]{1,2})?|\.[0-9]{1,2})"
            title={t('Number with up to two decimal places', '数字，最多两位小数')} value={answers[q.id] || ''}
            onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })}/>{q.unit[lang]}</div>}
          {feedback && <p className={'feedback ' + (feedback.correct ? 'right' : 'miss')}>
            <strong>{feedback.correct ? t('Correct', '答对了') : t('Review', '再想一想')}</strong> · {feedback.hint[lang]}</p>}
        </div>;
      })}
      {!result?.passed && <button type="submit" disabled={busy} data-testid="submit" className="primary">
        {result ? t('Check again', '重新提交') : t('Submit for grading', '提交并查看成绩')} →</button>}
    </form>
  </article>;
}

function Scope({ t }) {
  return <p className="small">{t('Automated, repeatable non-credit self-study practice. This record does not verify identity, school enrollment, high school credit, a transcript, or a diploma.',
    '自动化非学分自学练习，可重复作答。此记录不核验身份，不代表正式入学、高中学分、成绩单或文凭。')}</p>;
}

export function Verify({ id, t }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let serial = 0;
    const refresh = () => {
      if (document.hidden) { setResult(null); serial++; return; }
      const n = ++serial;
      setResult(null);
      verifyReceipt(id || '')
        .then(res => { if (serial === n) setResult(res); })
        .catch(() => { if (serial === n) setResult({ unavailable: true }); });
    };
    refresh();
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      serial++;
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [id]);
  return <article className="paper narrow cert">
    <div className="eyebrow">GIIS Learning · {t('Non-credit completion receipt verification', '非学分结业证明查验')}</div>
    <h1 role="status" data-testid={!result ? 'checking' : result.unavailable ? 'unavailable' : result.valid ? 'valid' : 'invalid'}>
      {!result ? t('Checking…', '正在查验…') : result.unavailable ? t('Verification unavailable', '暂时无法查验')
        : result.valid ? t('Valid non-credit completion receipt', '非学分结业证明有效') : t('Invalid or revoked certificate', '查无有效证明或证明已失效')}</h1>
    {result?.valid && <><p>{t('Which plan costs less? · Non-credit', '哪种方案更省钱？ · 非学分课程')}{typeof result.score === 'number' ? ` · ${result.score}%` : ''}</p>
      <p>{date(result.issuedAt, t('en', 'zh'))}</p><code>{id}</code></>}
    <Scope t={t}/><button type="button" onClick={() => window.location.reload()}>{t('Check again', '重新查验')}</button>
  </article>;
}

export function ProgressReport({ state, t, lang, go, sample, reflections, onReflect }) {
  const { assignment, exam } = state;
  const parts = [
    [t('Lessons completed', '已学课程'), (sample ? 3 : state.completedLessons.length) + ' / 3'],
    [t('Assignment · 40%', '作业 · 40%'), sample ? '80%' : assignment ? assignment.score + '%' : '—'],
    [t('Final check · 60%', '结课测验 · 60%'), sample ? '100%' : exam ? exam.score + '%' : '—'],
    [t('Overall grade', '综合成绩'), sample ? '92 / 100' : state.grade === null ? '—' : state.grade + ' / 100'],
  ];
  return <article className="paper narrow reading" data-testid="family-report">
    <div className="eyebrow">GIIS Learning · {sample ? t('Sample only', '示例数据') : t('Simulation', '模拟记录')}</div>
    <h1>{t('Family report', '家长学习报告')}</h1><h3>{state.course.title[lang]}</h3>
    {parts.map(([label, value]) => <div key={label} className="between line"><span>{label}</span><strong>{value}</strong></div>)}
    <p className="small">{state.course.rules[lang]}</p>
    {sample ? <div className="example"><strong>{t('What to practice next', '接下来练什么')}</strong>
      <p>{t('On the kayak problem, revisit the budget. Subtract the $6 starting fee before dividing by $4. Try one extra hour to check your limit.',
        '皮划艇那道预算题值得再练。把起步价 6 美元扣掉，再除以每小时的 4 美元。试算多租 1 小时会不会超支。')}</p>
    </div> : <FamilyLearningEvidence {...{ state, t, lang, go, reflections, onReflect }}/>}
    <Scope t={t}/>
    <div className="actions"><button className="primary" data-testid="return" onClick={() => go('course')}>{t('Return to course', '返回课程')} →</button>
      <button onClick={() => window.print()}>{t('Print / Save PDF', '打印或保存 PDF')}</button></div>
  </article>;
}

export function Learning(props) {
  const { t, state, lang, tab, go } = props;
  const { course, completedLessons, assignment, exam, certificate } = state;
  const steps = [
    ...course.lessons.map(l => ({ id: l.id, title: l.title[lang], done: completedLessons.includes(l.id) })),
    { id: 'assignment', title: t('Assignment', '提交作业'), done: assignment?.passed },
    { id: 'exam', title: t('Final check', '结课测验'), done: exam?.passed },
    { id: 'certificate', title: t('Certificate', '结业证明'), done: !!certificate },
  ];
  const available = certificate ? steps.length - 1 : steps.findIndex(s => !s.done);
  const requested = steps.findIndex(s => s.id === tab);
  const current = requested < 0 || requested > available ? available : requested;
  const active = steps[current].id;
  return <section className="workspace">
    <aside className="sidebar">
      <div className="eyebrow">{t('Self-study', '自主学习')}</div>
      <h2>{course.title[lang]}</h2>
      <progress value={available} max={5} aria-label={t('Progress', '进度')}/>
      <button data-testid="open-diagnostic" onClick={() => go('diagnostic')}>{state.diagnostic.result
        ? t('My recommended lesson', '建议的下一课') : t('Find my starting point', '找我的学习起点')}</button>
      {state.delayedReview && <button data-testid="open-delayed-review" onClick={() => go('delayed-review')}>
        {state.delayedReview.status === 'due' ? t('A new review is ready', '新的复习题已开放')
          : state.delayedReview.status === 'completed' ? t('See your review result', '查看复习结果')
            : state.delayedReview.status === 'scheduled' ? t('Next review', '下次复习') + ' · ' + state.delayedReview.dueDate
              : t('Review date unavailable', '复习日期未知')}
      </button>}
      {state.weeklyReview && <section className="example" data-testid="weekly-resume" data-review-status={state.weeklyReview.status}>
        <strong>{t('Saved course progress', '已保存的学习进度')}</strong>
        <p className="small" data-testid="resume-checkpoint">{completedLessons.length} / {course.lessons.length} {t('lessons complete', '课已学完')}. {certificate
          ? t('Course completed. Your results are saved.', '课程已完成，成绩已保存。')
          : t('Next course step', '下一项课程活动') + ' · ' + steps[available].title}</p>
        <p className="small">{state.weeklyReview.status === 'due'
          ? t('A new independent question is ready seven Chicago calendar days after your first response or skip. Continue your course whenever you want.', '首次作答或明确跳过的芝加哥日期加七天后，新独立题已开放。你随时可以接续课程。')
          : state.weeklyReview.status === 'completed' ? t('Your week-later response is saved.', '你的一周后复习作答已保存。')
            : state.weeklyReview.status === 'scheduled' ? t('A new question will be available one week after your first response or skip.', '首次作答或明确跳过一周后会开放一道新题。')
              : state.weeklyReview.status === 'unsubmitted' ? t('No first response yet. A review date has not been set.', '尚未提交首次作答，因此还没有复习日期。')
                : t('The earlier response date is unknown. Your course progress is still saved.', '此前作答日期未知，课程进度仍已保存。')}</p>
        {state.weeklyReview.status === 'due' && state.delayedReview?.status === 'due' && <p className="small" data-testid="missed-review">
          {t('The earlier review is unanswered. It remains optional; you can try this new question now.', '此前的复习还未作答。你仍可自行选择完成它，现在就能试做新题。')}
        </p>}
        <button data-testid="open-weekly-review" onClick={() => go('weekly-review')}>
          {state.weeklyReview.status === 'due' ? t('Try the week-later question', '试做一周后的新题')
            : state.weeklyReview.status === 'completed' ? t('See your week-later result', '查看一周后复习结果')
              : state.weeklyReview.dueDate ? t('Week-later review', '一周后复习') + ' · ' + state.weeklyReview.dueDate
                : t('Review schedule', '复习安排')}
        </button>
      </section>}
      <div>{steps.map(({ id, title, done }, i) => <button key={id} data-testid={'step-' + id}
        disabled={i > available} aria-current={i === current ? 'step' : undefined} onClick={() => go(id)}>
        <span>{done ? '✓' : '0' + (i+1)}</span> {title}</button>)}</div>
    </aside>
    {current < course.lessons.length
      ? <Lesson key={active} {...props} item={course.lessons[current]} next={steps[current + 1].id} done={steps[current].done}/>
      : active === 'certificate' ? <Completion {...props}/> : <Assessment key={active} kind={active} {...props}/>}
  </section>;
}
