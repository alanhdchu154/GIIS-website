import React, { useState } from 'react';
import IndependentCheck from './IndependentCheck';
import { MisconceptionDetailCard, StepCheckpointChain } from './MisconceptionMap';

function Remediation({ practice, t, lang, act, busy }) {
  const [selected, setSelected] = useState('');
  const { stage, question, feedback, outcome, example, misconception } = practice;
  const submit = answer => act('remediation', { stage, answer }, 'diagnostic-start');
  const outcomes = {
    correct: t('Correct on this practice question.', '本次练习答对了。'),
    'after-hint': t('Correct after a hint.', '看过提示后答对了。'),
    'foundation-correct': t('Simpler practice completed correctly.', '较简单的基础练习答对了。'),
    'foundation-missed': t('Review the simpler example during the course.', '请在课程中再复习这个基础例题。'),
    skipped: t('Practice ended with a skipped step.', '练习以跳过该题结束。'),
  };
  return <section className="diagnostic-question" data-testid="remediation" data-stage={stage}>
    {example && <p className="example" data-testid="remediation-example">{example[lang]}</p>}
    {feedback && <div role="status" data-testid="remediation-feedback">
      <p>{feedback[lang]}</p>
      {misconception && <div className="ss-inline-misconception" data-testid="remediation-misconception">
        <span className="ss-misconception-badge">{misconception.bilingualLabel[lang]}</span>
        <StepCheckpointChain misconception={misconception} t={t} lang={lang} />
      </div>}
    </div>}
    {stage === 'done' ? <>
      <h3 data-testid="remediation-outcome">{outcomes[outcome]}</h3>
      <p className="small">{t('This practice does not change grades or establish mastery. Continue with the course.',
        '本次练习不改变成绩，也不能证明已经独立掌握。请继续上课。')}</p>
    </> : <>
      {stage === 'foundation' && <h3>{t('Try an easier step first', '先试一道更简单的题')}</h3>}
      <form onSubmit={event => { event.preventDefault(); if (selected) submit(selected); }}>
        <fieldset>
          <legend>{question.prompt[lang]}</legend>
          {question.options.map(option => <label key={option.id}>
            <input type="radio" name="remediation" value={option.id} checked={selected === option.id}
              onChange={() => setSelected(option.id)}/>
            {option.label}
          </label>)}
        </fieldset>
        <div className="actions">
          <button className="primary" type="submit" disabled={busy || !selected} data-testid="remediation-submit">
            {t('Check answer', '检查答案')}
          </button>
          <button type="button" disabled={busy} data-testid="remediation-skip" onClick={() => submit(null)}>
            {t('Skip this practice', '跳过这次练习')}
          </button>
        </div>
      </form>
    </>}
  </section>;
}

export default function Diagnostic({ t, lang, state, tab, go, act, busy, reflections = {}, onReflect }) {
  const [answers, setAnswers] = useState({});
  const [incomplete, setIncomplete] = useState(false);
  const { questions, result } = state.diagnostic;
  const returnToCourse = <button type="button" data-testid="diagnostic-course" onClick={() => go('course')}>
    {t('Continue to the course', '继续上课')}
  </button>;

  const firstRecordedAt = state.independentCheck?.result?.recordedAt;
  if (tab === 'independent-check' && state.independentCheck) {
    return <IndependentCheck key={tab} firstRecordedAt={firstRecordedAt} check={state.independentCheck} schedule={state.delayedReview} {...{ t, lang, go, act, busy }}/>;
  }
  const weekly = tab === 'weekly-review';
  const review = weekly ? state.weeklyReview : tab === 'delayed-review' ? state.delayedReview : null;
  if (review) {
    if (review.question) return <IndependentCheck key={tab} firstRecordedAt={firstRecordedAt} check={review} activity={tab} {...{ t, lang, go, act, busy }}/>;
    return <article className="paper narrow reading" data-testid={tab} data-review-status={review.status}>
      <h1>{weekly ? t('Your week-later review', '你的一周后复习') : t('Your next review', '你的下一次复习')}</h1>
      <p>{review.status === 'unsubmitted'
        ? t('No first response has been submitted yet. Your review date will be available after a first response or an explicit skip.', '你还没有提交首次作答。首次作答或明确跳过后才会安排复习日期。')
        : review.status === 'scheduled'
          ? t('A different question will be available on the suggested date. You can continue the course now.', '在建议日期会开放一道新题。你现在可以继续上课。')
          : t('The date of the earlier response is unavailable. You can continue the course.', '此前作答日期未知。你仍可继续上课。')}</p>
      {review.dueDate && <p>{t('Chicago date', '芝加哥日期')} · {review.dueDate}</p>}
      {weekly && review.status === 'unsubmitted' && <button type="button" onClick={() => go('independent-check')}>
        {t('Try the first independent question', '试做首次独立题')}
      </button>}
      {returnToCourse}
    </article>;
  }

  if (result) {
    const studying = tab === 'diagnostic-start';
    const { title, reason, exercise } = result.next;
    const diagnosticItems = Array.isArray(result.items) ? result.items : [];
    const correctItems = diagnosticItems.filter(i => i.correct);
    const missedItems = diagnosticItems.filter(i => !i.correct && i.misconception);
    return <article className="paper narrow reading" data-testid="diagnostic-result" data-route={result.route}>
      <p className="small">{studying ? t('Recommended practice', '建议练习') : t('Your recommended next lesson', '建议的下一课')}</p>
      <h1>{title[lang]}</h1>
      <p>{studying ? exercise[lang] : reason[lang]}</p>
      {!studying && diagnosticItems.length > 0 && <section className="ss-diagnostic-breakdown" data-testid="diagnostic-misconception-breakdown">
        <div className="ss-strengths-box">
          <strong>
            {t('What you already got right', '你已经做对的部分')} · {correctItems.length} / {diagnosticItems.length}
          </strong>
          {correctItems.length > 0 && <ul className="ss-compact-list">
            {correctItems.map(item => <li key={item.questionId}><span aria-hidden="true">✓</span> {item.prompt[lang]}</li>)}
          </ul>}
        </div>
        {missedItems.length > 0 && <>
          <h2>{t('Why you missed it', '错因拆解')}</h2>
          {missedItems.map(item => <MisconceptionDetailCard
            key={item.questionId}
            item={item}
            reflection={reflections[item.questionId]}
            onReflect={onReflect}
            t={t}
            lang={lang}
          />)}
        </>}
      </section>}
      {studying && state.remediation && <Remediation key={state.remediation.stage}
        practice={state.remediation} {...{ t, lang, act, busy }}/>}
      <div className="actions">
        {!studying && <button className="primary" data-testid="diagnostic-start" onClick={() => go('diagnostic-start')}>
          {t('Start recommended practice', '开始建议练习')}
        </button>}
        {state.independentCheck && <button type="button" data-testid="open-independent-check" onClick={() => go('independent-check')}>
          {state.independentCheck.result ? t('Review your first response', '查看首次作答') : t('Try a new problem on your own', '独立试做一道新题')}
        </button>}
        {returnToCourse}
      </div>
    </article>;
  }

  function submit(event) {
    event.preventDefault();
    if (questions.some(question => !answers[question.id])) {
      setIncomplete(true);
      return;
    }
    act('diagnostic', { answers }, 'diagnostic');
  }

  return <article className="paper narrow reading" data-testid="diagnostic">
    <h1>{t('Find your starting point', '找到适合你的起点')}</h1>
    <p>{t('Answer four questions to get a practice recommendation. Two questions use an English passage. You can continue to the course at any time.',
      '答四道题，看看适合先练什么。有两题会用到英文题干。你也可以随时继续上课。')}</p>
    <form onSubmit={submit}>
      {questions.map(({ id, prompt, passage, options }) => <fieldset key={id} className="diagnostic-question">
        <legend>{prompt[lang]}</legend>
        {passage && <p lang="en">{passage}</p>}
        {options.map(option => <label key={option.id}>
          <input type="radio" name={id} value={option.id} checked={answers[id] === option.id}
            onChange={() => { setAnswers(current => ({ ...current, [id]: option.id })); setIncomplete(false); }}/>
          {option.label[lang]}
        </label>)}
      </fieldset>)}
      {incomplete && <p role="alert" data-testid="diagnostic-incomplete">
        {t('Answer all four questions for a recommendation, or continue to the course.', '答完四道题即可获得建议，也可以直接继续上课。')}
      </p>}
      <div className="actions"><button type="submit" className="primary" disabled={busy} data-testid="diagnostic-submit">
        {t('See my next lesson', '查看建议的下一课')}
      </button>{returnToCourse}</div>
    </form>
  </article>;
}
