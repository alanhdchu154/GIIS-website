import React, { useState } from 'react';
import { makeContrast } from './feeContrast';
import { StepCheckpointChain } from './MisconceptionMap';

function FeeContrast({ item, lang, t }) {
  const [choice, setChoice] = useState(null);
  const [checked, setChecked] = useState(false);
  const selected = item.options[choice];
  const tips = {
    correct: t('You matched both charges.', '你找对了两笔费用的收取方式。'),
    swap: t('You exchanged the flat fee and the unit price. Which amount is charged only once?',
      '你把固定费和单价互换了。哪笔费用只收一次？'),
    repeat: t('Your rule charges the flat fee again for every item. Count it only once.',
      '你把固定费也按数量重复收取了。这笔费用只收一次。'),
    once: t('You counted one charge only once. Here both charges apply to every unit.',
      '你把一笔费用只算了一次。这次两笔都要按数量收费。'),
  };
  return <section data-testid="fee-contrast">
    <h2>{t('One more example: read the billing rule', '再试一道：看懂收费方式')}</h2>
    <p className="small">{t('Optional practice. Your choices here clear when you leave. Your first answer stays on your report.',
      '自选练习。离开后会清除这道练习的选择。报告仍保留原题的首次作答。')}</p>
    <p className="fee-story" lang="en">{item.story}</p>
    <fieldset className="diagnostic-question" disabled={checked}>
      <legend>{item.ask[lang]}</legend>
      {item.options.map((option, i) => <label key={option.label}>
        <input type="radio" name="fee-contrast" value={i} checked={choice === i}
          onChange={() => setChoice(i)}/>
        {option.label}
      </label>)}
    </fieldset>
    {checked ? <div role="status" data-testid="fee-feedback"
      data-outcome={selected.reason === 'correct' ? 'correct' : 'incorrect'}>
      <p>{tips[selected.reason]}</p>
      <p>{item.explain[lang]}</p>
    </div> : <button type="button" data-testid="fee-submit" disabled={!selected} onClick={() => setChecked(true)}>
      {t('Check my rule', '检查我的算式')}
    </button>}
  </section>;
}


export default function IndependentCheck({ check, firstRecordedAt, schedule, activity = 'independent-check', t, lang, go, act, busy }) {
  const [selected, setSelected] = useState('');
  const { question, result } = check;
  const contrast = result && ['correct', 'incorrect'].includes(result.outcome)
    ? makeContrast(question.id, firstRecordedAt) : null;
  const delayed = activity === 'delayed-review';
  const weekly = activity === 'weekly-review';
  const prefix = weekly ? 'weekly' : delayed ? 'delayed' : 'independent';
  const testId = suffix => prefix + '-' + suffix;
  function submit(answer) {
    act(activity, { questionId: question.id, answer }, activity);
  }
  const outcomes = {
    correct: t('First answer correct', '首次作答正确'),
    incorrect: t('First answer incorrect', '首次作答错误'),
    skipped: t('Skipped, no answer recorded', '已跳过，未记录答案'),
  };
  return <article className="paper narrow reading" data-testid={activity}>
    <h1>{weekly ? t('Week-later review', '一周后的独立复习')
      : delayed ? t('Return to practise with a new problem', '回来独立复习一道新题')
        : t('Try a different problem on your own', '独立试做一道新题')}</h1>
    {result ? <>
      <h2 data-testid={testId('outcome')} data-outcome={result.outcome}>{outcomes[result.outcome]}</h2>
      <p>{question.prompt[lang]}</p>
      {result.firstAnswer !== null && <p>{t('Your first answer', '你的首次答案')} · {
        question.options.find(option => option.id === result.firstAnswer).label}</p>}
      {result.feedback && <p data-testid={testId('feedback')}>{result.feedback[lang]}</p>}
      <p className="small">{t('This records one first response. It does not change your course grade or establish lasting mastery.',
        '这里只记录一道题的首次作答，不改变课程成绩，也不能证明已经长期掌握。')}</p>
      {!weekly && !delayed && schedule?.dueDate && <p data-testid="review-date">
        {t('Next suggested review date (Chicago)', '建议复习日期（芝加哥时间）')} · {schedule.dueDate}
      </p>}
      {result.outcome === 'incorrect' && <button type="button" onClick={() => go('diagnostic-start')}>
        {question.id.startsWith('read-units-') ? t('Review quantities and units', '复习数量与单位')
          : t('Review fixed fees and unit prices', '复习固定费用与单价')}
      </button>}
      {contrast && <FeeContrast key={question.id + ':' + firstRecordedAt} item={contrast} lang={lang} t={t}/>}
    </> : <>
      <p>{t('Try without hints. Your first submitted answer will be saved. You can skip if you prefer.',
        '请先不看提示独立作答。系统会保留你第一次提交的答案。你也可以选择跳过。')}</p>
      <form onSubmit={event => { event.preventDefault(); if (selected) submit(selected); }}>
        <fieldset className="diagnostic-question">
          <legend>{question.prompt[lang]}</legend>
          {question.options.map(option => <label key={option.id}>
            <input type="radio" name={activity} value={option.id} checked={selected === option.id}
              onChange={() => setSelected(option.id)}/>
            {option.label}
          </label>)}
        </fieldset>
        <div className="actions">
          <button className="primary" type="submit" disabled={busy || !selected} data-testid={testId('submit')}>
            {t('Submit first answer', '提交首次答案')}
          </button>
          <button type="button" disabled={busy} data-testid={testId('skip')} onClick={() => submit(null)}>
            {t('Skip this question', '跳过新题')}
          </button>
        </div>
      </form>
    </>}
    <div className="actions">
      <button type="button" data-testid={testId('course')} onClick={() => go('course')}>
        {t('Continue to the course', '继续上课')}
      </button>
    </div>
  </article>;
}
