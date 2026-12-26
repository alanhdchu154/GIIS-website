import React from 'react';
import { ParentMisconceptionMap } from './MisconceptionMap';

function outcomeLabel(outcome, t) {
  return {
    correct: t('Correct', '答对'), incorrect: t('Incorrect', '答错'),
    skipped: t('Skipped (no answer)', '已跳过（未作答）'),
    unsubmitted: t('No response submitted', '尚未提交作答'),
    due: t('Due, no response submitted', '已到期，尚未提交作答'),
    scheduled: t('Scheduled, not yet due', '已安排，尚未到期'),
    unknown: t('Date unknown or record unavailable', '日期未知或记录不可用'),
    unavailable: t('No available record', '没有可用记录'),
  }[outcome];
}

function responseStatus(review) {
  if (review?.result) return review.result.outcome;
  if (!review) return 'unavailable';
  return review.status || 'unsubmitted';
}

function chicagoDate(iso) {
  const date = new Date(iso);
  if (typeof iso !== 'string' || !Number.isFinite(date.getTime()) || date.toISOString() !== iso) return null;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-');
}

function ResponseRow({ id, title, review, t }) {
  const outcome = responseStatus(review);
  const recordedDate = chicagoDate(review?.result?.recordedAt);
  const label = id !== 'first' && outcome === 'unsubmitted'
    ? t('No first response; review date unset', '尚未提交首次作答，复习日期未安排')
    : outcomeLabel(outcome, t);
  return <div className="line" data-testid={'report-' + id} data-outcome={outcome}>
    <div className="between"><span>{title}</span><strong>{label}</strong></div>
    {review?.dueDate && <p className="small">{t('Suggested Chicago date', '建议复习日期（芝加哥时间）')} · {review.dueDate}</p>}
    {review?.result && <p className="small" data-testid={'report-' + id + '-recorded-date'}>{recordedDate
      ? t('Recorded Chicago date', '实际记录日期（芝加哥时间）') + ' · ' + recordedDate
      : t('Recorded response date unknown', '实际作答日期未知')}</p>}
  </div>;
}

function PracticeRows({ remediation, diagnosis, t }) {
  const stageLabel = {
    initial: t('First practice response', '首次练习作答'),
    retry: t('After a hint', '提示后作答'),
    foundation: t('Simpler foundation question', '较简单的基础题'),
  };
  const attempts = remediation?.attempts;
  const rows = Array.isArray(attempts) ? [...attempts] : [];
  if (Array.isArray(attempts) && remediation.stage !== 'done') {
    rows.push({ stage: remediation.stage, outcome: 'unsubmitted' });
  }
  return <div className="line" data-testid="report-practice">
    <strong>{t('Guided practice', '引导练习')}</strong>
    {rows.length ? rows.map(({ stage, outcome }) => <div className="between" key={stage}
      data-testid={'report-practice-' + stage} data-outcome={outcome}>
      <span>{stageLabel[stage]}</span><strong>{outcomeLabel(outcome, t)}</strong>
    </div>) : <p className="small">{diagnosis && !remediation
      ? t('This guided practice was not assigned by the diagnostic.', '本次诊断未安排这项引导练习。')
      : outcomeLabel('unavailable', t)}</p>}
  </div>;
}

function nextRecommendation(state, t, lang) {
  const stages = [
    { name: t('week-later response', '一周后作答'), review: state.weeklyReview, target: 'weekly-review' },
    { name: t('next-day response', '隔日作答'), review: state.delayedReview, target: 'delayed-review' },
    { name: t('first independent response', '首次独立作答'), review: state.independentCheck, target: 'independent-check' },
  ];
  // A later learning stage provides more relevant evidence than a prior stage,
  // but a skipped stage supplies no evidence of correctness.
  const answered = stages.find(({ review }) => ['correct', 'incorrect'].includes(review?.result?.outcome));
  if (answered?.review.result.outcome === 'incorrect') return {
    title: state.diagnostic?.result?.route === 'read-problem'
      ? t('Review quantities and units', '复习数量与单位') : t('Review fixed fees and unit prices', '复习固定费用与单价'),
    reason: t(`The ${answered.name} was incorrect. Revisit the guided example before trying another problem.`,
      `${answered.name}错误。建议先回顾引导例题，再做另一道题。`), target: 'diagnostic-start',
  };
  const due = stages.find(({ review }) => review?.status === 'due');
  if (due) return {
    title: due.target === 'weekly-review' ? t('Try the week-later question', '试做一周后的新题') : t('Try the next-day question', '试做隔日新题'),
    reason: t('The suggested date has arrived and no response has been submitted. A new independent response can add evidence.',
      '建议日期已到，这道题尚未提交作答。可以通过独立作答获得新的学习证据。'), target: due.target,
  };
  if (state.remediation && state.remediation.stage !== 'done' && state.remediation.attempts !== null) return {
    title: t('Continue guided practice', '接续引导练习'),
    reason: t('The diagnostic recommended this practice and it is still open.', '诊断建议了这项练习，目前仍未完成。'), target: 'diagnostic-start',
  };
  if (state.independentCheck && !state.independentCheck.result) return {
    title: t('Try the first independent question', '试做首次独立题'),
    reason: t('Guided practice ended, but no independent response has been submitted.', '引导练习已结束，但尚未提交独立作答。'), target: 'independent-check',
  };
  if (!state.diagnostic?.result) return {
    title: t('Try the starting-point check', '试做起点诊断'),
    reason: t('The diagnostic record is unavailable, so there is no diagnostic basis for recommending a specific skill.',
      '没有可用的诊断记录，暂时无法据此推荐特定技能。'), target: 'diagnostic',
  };
  if (state.certificate) return {
    title: t('Revisit your practice example', '回顾练习例题'),
    reason: answered ? t(`The ${answered.name} was correct. Explain the rule in a different example to keep practising.`,
      `${answered.name}正确。可以换一个例子解释公式，继续练习。`)
      : t('The course is completed. Optional practice can add independent evidence.', '课程已完成。可自选练习以补充独立学习证据。'), target: 'diagnostic-start',
  };
  const assessmentHint = [state.assignment, state.exam].flatMap(result => result?.feedback || []).find(item => !item.correct);
  return {
    title: t('Continue from your course checkpoint', '从课程停止点接续'),
    reason: assessmentHint ? assessmentHint.hint[lang]
      : answered ? t(`The ${answered.name} was correct on one question. Continue from the saved course activity.`,
        `${answered.name}在这一题上正确。请从已保存的课程活动继续。`)
        : t('Your course progress is saved. Independent evidence is still limited.', '课程进度已保存，独立学习证据仍有限。'), target: 'course',
  };
}


function MasteryProofCard({ masteryDelta, t, lang }) {
  if (!masteryDelta || (masteryDelta.initialMisconceptionCount === 0 && !masteryDelta.initialIndependentScore && !masteryDelta.latestIndependentScore)) {
    return null;
  }
  const initialCount = masteryDelta.initialMisconceptionCount || 0;
  const clearedCount = masteryDelta.clearedCount || 0;
  const remainingCount = (masteryDelta.activeCount || 0) + (masteryDelta.clearingCount || 0);
  const initScore = masteryDelta.initialIndependentScore;
  const latestScore = masteryDelta.latestIndependentScore;

  return (
    <div className="ss-mastery-proof" data-testid="mastery-proof-card">
      <div className="ss-mastery-proof-head">
        <div>
          <p className="kicker" style={{ margin: 0 }}>
            {t('Before vs. After Mastery Proof', '前后对比掌握度实证卡')}
          </p>
          <h3 style={{ margin: '4px 0 0' }}>
            {t('Quantified Misconception Progress', '可量化的错因清除进度')}
          </h3>
        </div>
        <button
          type="button"
          className="noprint ss-print-proof-btn"
          data-testid="print-mastery-proof"
          onClick={() => typeof window !== 'undefined' && typeof window.print === 'function' && window.print()}
        >
          {t('Print / Save PDF Summary', '打印 / 保存 PDF 报告')}
        </button>
      </div>

      <div className="ss-mastery-metrics">
        <div className="ss-metric-box">
          <span className="small">{t('Day 1 Diagnosed', '起始检出错因')}</span>
          <strong data-testid="proof-initial-count">{initialCount}</strong>
        </div>
        <div className="ss-metric-box is-cleared">
          <span className="small">{t('Cleared (2/2 Fresh)', '新题连对已清除')}</span>
          <strong data-testid="proof-cleared-count">{clearedCount} / {initialCount}</strong>
        </div>
        <div className="ss-metric-box">
          <span className="small">{t('Remaining to Review', '待复习巩固')}</span>
          <strong data-testid="proof-remaining-count">{remainingCount}</strong>
        </div>
        {(initScore || latestScore) && (
          <div className="ss-metric-box">
            <span className="small">{t('Independent Accuracy', '独立解题正确率')}</span>
            <strong data-testid="proof-score-delta">
              {initScore ? `${initScore.percent}%` : '—'} → {latestScore ? `${latestScore.percent}%` : '—'}
            </strong>
          </div>
        )}
      </div>

      {Array.isArray(masteryDelta.clearedItems) && masteryDelta.clearedItems.length > 0 && (
        <div className="ss-cleared-chips" data-testid="proof-cleared-chips">
          <span className="small">{t('Cleared root causes:', '已清除根因：')}</span>
          {masteryDelta.clearedItems.map((item) => (
            <span key={item.misconceptionId} className="ss-cleared-chip">
              ✓ {lang === 'zh' ? item.labelZh : item.labelEn}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function FamilyLearningEvidence({ state, t, lang, go, reflections, onReflect }) {
  const diagnosis = state.diagnostic?.result;
  const next = nextRecommendation(state, t, lang);
  return <section data-testid="learning-evidence">
    <h2>{t('Practice and independent responses', '练习与独立作答记录')}</h2>
    <p className="small">{t('Each row describes the available recorded evidence. Skipped or missing responses do not establish understanding, and correct responses on individual questions do not establish lasting mastery. These records do not change the course grade.',
      '各项均显示可用的作答记录。跳过或缺答无法证明理解程度，单题答对也不能证明长期掌握。这些记录不改变课程成绩。')}</p>
    <div className="line" data-testid="report-diagnostic" data-outcome={diagnosis ? 'recorded' : 'unavailable'}>
      <div className="between"><span>{t('Starting-point diagnostic', '起点诊断')}</span><strong>{diagnosis
        ? t('Recommendation recorded', '已记录建议') : outcomeLabel('unavailable', t)}</strong></div>
      {diagnosis && <p className="small">{diagnosis.next.title[lang]} · {diagnosis.next.reason[lang]}</p>}
    </div>
    <MasteryProofCard masteryDelta={state.masteryDelta} t={t} lang={lang} />
    <ParentMisconceptionMap diagnosticResult={diagnosis} reflections={reflections} onReflect={onReflect} t={t} lang={lang} />
    <PracticeRows {...{ remediation: state.remediation, diagnosis, t }}/>
    <ResponseRow id="first" title={t('First independent response', '首次独立作答')} review={state.independentCheck} t={t}/>
    <ResponseRow id="daily" title={t('Next-day review', '隔日复习')} review={state.delayedReview} t={t}/>
    <ResponseRow id="weekly" title={t('Week-later review', '一周后复习')} review={state.weeklyReview} t={t}/>
    <div className="example" data-testid="report-next" data-target={next.target}>
      <strong>{t('Suggested next step', '建议下一步')} · {next.title}</strong>
      <p>{next.reason}</p>
      <button onClick={() => go(next.target)}>{next.title}</button>
    </div>
  </section>;
}
