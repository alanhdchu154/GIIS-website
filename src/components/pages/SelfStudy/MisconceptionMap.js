import React, { useState } from 'react';
import {
  requestAlternativeExplanation,
  startAdaptiveMicroCheck,
  submitAdaptiveMicroCheck,
  reportMisconceptionTelemetry,
} from './selfStudyApi';

export const REFLECTION_OPTIONS = [
  { id: 'concept', en: 'Concept mix-up', zh: '概念混淆' },
  { id: 'misread', en: 'Misread wording', zh: '读错题意' },
  { id: 'slip', en: 'Arithmetic slip', zh: '算错粗心' },
  { id: 'guess', en: 'Guessed', zh: '用猜的' },
];

export const STEP_CHAIN = [
  { id: 'read_quantities', en: '1. Read quantities', zh: '1. 读出数量与单位' },
  { id: 'write_rule', en: '2. Write the rule', zh: '2. 写出费用规则' },
  { id: 'compute', en: '3. Compute / Compare', zh: '3. 计算与核对' },
];

function normalizeStep(step) {
  return step === 'compare' ? 'compute' : step;
}

function stepLabel(stepId, lang) {
  const norm = normalizeStep(stepId);
  const found = STEP_CHAIN.find(s => s.id === norm);
  return found ? found[lang] : stepId;
}

export function StepCheckpointChain({ misconception, t, lang }) {
  if (!misconception) return null;
  const broken = normalizeStep(misconception.stepBroken);
  const intactSet = new Set((misconception.stepsIntact || []).map(normalizeStep));
  const intactNames = STEP_CHAIN.filter(s => intactSet.has(s.id)).map(s => s[lang]);
  const brokenName = stepLabel(broken, lang);

  return (
    <div className="ss-step-chain-wrap" data-testid="step-checkpoint-chain">
      <div className="ss-step-chain" role="list" aria-label={t('3-step reasoning chain', '三步骤推理链')}>
        {STEP_CHAIN.map((step, idx) => {
          const isBroken = step.id === broken;
          const isIntact = !isBroken && intactSet.has(step.id);
          const status = isBroken ? 'broken' : isIntact ? 'intact' : 'later';
          const mark = isBroken ? '✕' : isIntact ? '✓' : '·';
          return (
            <React.Fragment key={step.id}>
              <span
                role="listitem"
                className={'ss-step-pill is-' + status}
                data-step-id={step.id}
                data-step-status={status}
              >
                <span aria-hidden="true">{mark}</span> {step[lang]}
              </span>
              {idx < STEP_CHAIN.length - 1 && (
                <span className="ss-step-arrow" aria-hidden="true">→</span>
              )}
            </React.Fragment>
          );
        })}
      </div>
      <p className="small ss-step-note">
        {intactNames.length > 0
          ? t(
              `What already worked: ${intactNames.join(', ')} ✓ — reasoning broke at ${brokenName} ✕.`,
              `已经做对的步骤：${intactNames.join('、')} ✓ — 断点在 ${brokenName} ✕。`
            )
          : t(
              `Let’s anchor ${brokenName} first ✕ — once quantities and units are clear, the next steps click into place.`,
              `先稳住 ${brokenName} ✕ — 只要先读准数量和单位，后面的列式与计算就会顺很多。`
            )}
      </p>
    </div>
  );
}

export function ReflectionPills({ questionId, value, onChange, t, lang }) {
  if (!onChange) return null;
  return (
    <div className="ss-reflection-row" data-testid={'reflection-row-' + questionId}>
      <span className="small ss-reflection-label">
        {t('Quick 5-sec check (optional): What happened here?', '5 秒微确认（选填）：这题当时是怎么想的？')}
      </span>
      <div className="ss-reflection-pills" role="group" aria-label={t('Why did you miss this question?', '这题做错的原因')}>
        {REFLECTION_OPTIONS.map(opt => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              className={'ss-reflection-pill' + (active ? ' is-active' : '')}
              aria-pressed={active}
              data-testid={'reflect-' + questionId + '-' + opt.id}
              onClick={() => onChange(questionId, active ? null : opt.id)}
            >
              {opt[lang]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function VideoAnchorCard({ videoAnchor, t }) {
  if (!videoAnchor || !videoAnchor.url) return null;
  const secs = videoAnchor.durationSec || Math.max(1, (videoAnchor.endSec || 30) - (videoAnchor.startSec || 0));
  return (
    <div className="ss-video-anchor" data-testid={'video-anchor-' + videoAnchor.misconceptionId}>
      <div>
        <strong className="small">{t('Targeted video clip', '精准补救片段')}</strong>
        {videoAnchor.title && <p className="small">{videoAnchor.title}</p>}
      </div>
      <a
        href={videoAnchor.url}
        target="_blank"
        rel="noopener noreferrer"
        className="btn ghost small ss-video-anchor-link"
      >
        {t(`Watch ${secs}s fix ↗`, `看 ${secs} 秒精准补救 ↗`)}
      </a>
    </div>
  );
}

export function MisconceptionDetailCard({ item, reflection, onReflect, t, lang }) {
  const [altExplain, setAltExplain] = useState(null);
  const [explainBusy, setExplainBusy] = useState(false);
  const [explainError, setExplainError] = useState('');
  const [adaptiveCheck, setAdaptiveCheck] = useState(null);
  const [checkBusy, setCheckBusy] = useState(false);
  const [checkResult, setCheckResult] = useState(null);

  const m = item?.misconception;
  if (!m) return null;
  const selectedText = typeof item.selectedLabel === 'object' ? item.selectedLabel?.[lang] : item.selectedLabel;
  const correctText = typeof item.correctLabel === 'object' ? item.correctLabel?.[lang] : item.correctLabel;
  const anchor = m.videoAnchor || altExplain?.videoAnchor || adaptiveCheck?.videoAnchor || null;

  async function handleExplainAnotherWay() {
    setExplainBusy(true);
    setExplainError('');
    try {
      const res = await requestAlternativeExplanation({
        itemId: item.questionId,
        misconceptionId: m.misconceptionId,
        stepBroken: m.stepBroken,
        stepsIntact: m.stepsIntact,
        lang: lang === 'zh' ? 'zh' : 'en',
        style: 'counterexample',
      });
      setAltExplain(res);
      if (typeof reportMisconceptionTelemetry === 'function') reportMisconceptionTelemetry({
        event: 'explain_layer4_shown',
        subject: 'algebra-1',
        itemId: item.questionId,
        misconceptionId: m.misconceptionId,
        lang: lang === 'zh' ? 'zh' : 'en',
      });
    } catch (_) {
      setExplainError(t('Could not load another explanation right now.', '暂时无法加载另一种讲法，请稍后再试。'));
    } finally {
      setExplainBusy(false);
    }
  }

  async function handleStartAdaptiveCheck() {
    setCheckBusy(true);
    setCheckResult(null);
    try {
      const check = await startAdaptiveMicroCheck({
        misconceptionId: m.misconceptionId,
        itemId: item.questionId,
        seed: `${item.questionId}-${Date.now()}`,
      });
      setAdaptiveCheck(check);
    } catch (_) {
      // ignore transient error
    } finally {
      setCheckBusy(false);
    }
  }

  async function handleAnswerAdaptiveCheck(choiceIdx) {
    if (!adaptiveCheck || checkBusy) return;
    setCheckBusy(true);
    try {
      const res = await submitAdaptiveMicroCheck({
        misconceptionId: m.misconceptionId,
        answerIndex: choiceIdx,
        expectedIndex: adaptiveCheck.expectedIndex,
        reflection: reflection || null,
        seed: adaptiveCheck.seed,
      });
      setCheckResult(res);
      if (altExplain && (res?.evaluation?.passed === true || res?.passed === true || choiceIdx === adaptiveCheck.expectedIndex) && typeof reportMisconceptionTelemetry === 'function') {
        reportMisconceptionTelemetry({
          event: 'explain_layer4_passed',
          subject: 'algebra-1',
          itemId: item.questionId,
          misconceptionId: m.misconceptionId,
          lang: lang === 'zh' ? 'zh' : 'en',
        });
      }
    } catch (_) {
      // ignore transient error
    } finally {
      setCheckBusy(false);
    }
  }

  return (
    <div className="ss-misconception-card" data-testid={'misconception-item-' + item.questionId}>
      <div className="between ss-misconception-head">
        <strong>{item.prompt[lang]}</strong>
        <span className="ss-misconception-badge" data-misconception-id={m.misconceptionId}>
          {m.bilingualLabel[lang]}
        </span>
      </div>
      {selectedText && (
        <p className="small ss-choice-line">
          {t('Your choice', '你的选择')}: <strong>{selectedText}</strong>
          {correctText && <> · {t('Expected', '正确答案')}: <strong>{correctText}</strong></>}
        </p>
      )}
      <p className="ss-pinpoint" data-testid={'pinpoint-' + item.questionId}>
        {m.pinpointExplanation[lang]}
      </p>
      <StepCheckpointChain misconception={m} t={t} lang={lang} />
      {m.microCheck && (
        <div className="ss-micro-check" data-testid={'microcheck-' + item.questionId}>
          <span className="ss-micro-label">{t('1-step check', '1 步微检验')}:</span>{' '}
          <span>{m.microCheck.prompt[lang]}</span>
          <p className="small ss-micro-expected">
            <strong>{t('Target', '核对参考')}:</strong> {m.microCheck.expected[lang]}
          </p>
        </div>
      )}

      <div className="ss-adaptive-actions">
        <button
          type="button"
          className="ss-reflection-pill"
          disabled={explainBusy}
          data-testid={'explain-another-way-' + item.questionId}
          onClick={handleExplainAnotherWay}
        >
          {explainBusy
            ? t('Loading…', '加载中…')
            : t('Explain another way', '换个方式讲')}
        </button>
        <button
          type="button"
          className="ss-reflection-pill"
          disabled={checkBusy}
          data-testid={'adaptive-mc-btn-' + item.questionId}
          onClick={handleStartAdaptiveCheck}
        >
          {t('Try 10s follow-up check', '做 1 题 10 秒追问微测')}
        </button>
      </div>

      {explainError && <p className="small">{explainError}</p>}

      {altExplain && (
        <div className="ss-alt-explain" data-testid={'alt-explanation-' + item.questionId}>
          <p className="small"><strong>{t('Another angle', '换个角度看')}:</strong> {altExplain.counterexample}</p>
          <p className="small"><strong>{t('Think about this', '想一想')}:</strong> {altExplain.guidingQuestion}</p>
        </div>
      )}

      {adaptiveCheck && (
        <div className="ss-adaptive-mc" data-testid={'adaptive-mc-card-' + item.questionId}>
          <p className="small"><strong>{adaptiveCheck.prompt[lang]}</strong></p>
          <div className="ss-reflection-pills">
            {adaptiveCheck.choices.map((ch, idx) => (
              <button
                key={idx}
                type="button"
                className="ss-reflection-pill"
                disabled={checkBusy || Boolean(checkResult)}
                data-testid={'adaptive-mc-choice-' + item.questionId + '-' + idx}
                onClick={() => handleAnswerAdaptiveCheck(idx)}
              >
                {ch[lang]}
              </button>
            ))}
          </div>
          {checkResult?.evaluation && (
            <p className="small" data-testid={'adaptive-mc-result-' + item.questionId}>
              {checkResult.evaluation.passed
                ? t('Spot on — looks like a quick slip rather than a concept gap.', '答对了——更像是当时手滑，而不是概念没懂。')
                : t('Good catch — we scheduled a fresh review item to lock this concept in.', '抓到了这个盲点——系统已为你排好新情境复测题。')}
            </p>
          )}
        </div>
      )}

      <VideoAnchorCard videoAnchor={anchor} t={t} />

      <ReflectionPills
        questionId={item.questionId}
        value={reflection || null}
        onChange={onReflect}
        t={t}
        lang={lang}
      />
    </div>
  );
}

export function ParentMisconceptionMap({ diagnosticResult, reflections = {}, onReflect, t, lang }) {
  const items = diagnosticResult?.items;
  if (!Array.isArray(items) || items.length === 0) return null;

  const strengths = items.filter(i => i.correct);
  const missed = items.filter(i => !i.correct && i.misconception);

  const slipItems = [];
  const conceptGroupsMap = new Map();

  for (const item of missed) {
    const reason = reflections[item.questionId] || null;
    if (reason === 'slip' || reason === 'guess') {
      slipItems.push({ item, reason });
    } else {
      const m = item.misconception;
      if (!conceptGroupsMap.has(m.misconceptionId)) {
        conceptGroupsMap.set(m.misconceptionId, {
          misconceptionId: m.misconceptionId,
          misconception: m,
          items: [],
        });
      }
      conceptGroupsMap.get(m.misconceptionId).items.push({ item, reason });
    }
  }

  const conceptGroups = Array.from(conceptGroupsMap.values());
  const summary = diagnosticResult.misconceptionSummary;
  const intactSteps = summary?.intactSteps || [];

  return (
    <section className="ss-misconception-map" data-testid="parent-misconception-map">
      <h3>{t('Misconception map — Why you missed it', '错因地图 — 为什么会做错')}</h3>
      <p className="small">
        {t(
          'Instead of only marking right or wrong, GIIS groups missed questions by root cause and separates quick slips or guesses from genuine concept gaps.',
          'GIIS 不只标出对错，而是把错题按根本错因归类，并将粗心／用猜的与真正的概念盲点分开，方便家长和学生精准补漏。'
        )}
      </p>

      <div className="ss-strengths-box" data-testid="misconception-map-strengths">
        <strong>
          {t('What the student already did right', '学生已经做对的部分')} · {strengths.length} / {items.length}
        </strong>
        {strengths.length > 0 ? (
          <ul className="ss-compact-list">
            {strengths.map(s => (
              <li key={s.questionId}>
                <span aria-hidden="true">✓</span> {s.prompt[lang]}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small">
            {t(
              'The student completed all four diagnostic items, giving us a clear map of where to start.',
              '学生完成了全部四道诊断题，我们已定位最适合的起点。'
            )}
          </p>
        )}
        {intactSteps.length > 0 && (
          <div className="ss-intact-row">
            <span className="small">{t('Intact reasoning steps', '已稳固的推理步骤')}:</span>{' '}
            {intactSteps.map(step => (
              <span key={step} className="ss-step-pill is-intact">
                ✓ {stepLabel(step, lang)}
              </span>
            ))}
          </div>
        )}
      </div>

      {missed.length === 0 ? (
        <div className="example" data-testid="misconception-map-clear">
          <strong>{t('No diagnostic misconceptions detected', '起点诊断未发现概念盲点')}</strong>
          <p className="small">
            {t(
              'All three reasoning steps (Read quantities → Write the rule → Compute) held together across the diagnostic. Ready for new transfer problems.',
              '诊断中的三步推理（读出数量 → 写出规则 → 计算核对）全部稳固，可以直接进入新情境应用练习。'
            )}
          </p>
        </div>
      ) : (
        <>
          {conceptGroups.length > 0 && (
            <div className="ss-concept-groups" data-testid="misconception-map-concepts">
              <h4>{t('Root concept gaps to clear', '需要优先厘清的概念错因')}</h4>
              {conceptGroups.map(group => {
                const m = group.misconception;
                return (
                  <div
                    key={group.misconceptionId}
                    className="ss-misconception-card"
                    data-testid={'misconception-group-' + group.misconceptionId}
                  >
                    <div className="between ss-misconception-head">
                      <strong>{m.bilingualLabel[lang]}</strong>
                      <span className="ss-misconception-badge">
                        {group.items.length > 1
                          ? t(`${group.items.length} questions share this root cause`, `${group.items.length} 题同源错因`)
                          : t('1 question', '1 道题')}
                      </span>
                    </div>
                    <StepCheckpointChain misconception={m} t={t} lang={lang} />
                    <ul className="ss-compact-list">
                      {group.items.map(({ item, reason }) => {
                        const selectedText = typeof item.selectedLabel === 'object' ? item.selectedLabel?.[lang] : item.selectedLabel;
                        const reasonOpt = reason ? REFLECTION_OPTIONS.find(r => r.id === reason) : null;
                        return (
                          <li key={item.questionId}>
                            <strong>{item.prompt[lang]}</strong>
                            {selectedText && <> ({t('chose', '选了')} {selectedText})</>}
                            {reasonOpt && <> · <em>{reasonOpt[lang]}</em></>}
                            <br />
                            <span className="small">{item.misconception.pinpointExplanation[lang]}</span>
                            {onReflect && (
                              <ReflectionPills
                                questionId={item.questionId}
                                value={reason}
                                onChange={onReflect}
                                t={t}
                                lang={lang}
                              />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {m.microCheck && (
                      <div className="ss-micro-check">
                        <span className="ss-micro-label">{t('30-sec parent/student check', '30 秒核对小检验')}:</span>{' '}
                        <span>{m.microCheck.prompt[lang]}</span>
                        <p className="small ss-micro-expected">
                          <strong>{t('Target', '核对参考')}:</strong> {m.microCheck.expected[lang]}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {slipItems.length > 0 && (
            <div className="ss-slips-box" data-testid="misconception-map-slips">
              <h4>{t('Self-reported slips & guesses (separate from concept gaps)', '学生自评为粗心或用猜的题目（与概念盲点分开）')}</h4>
              <p className="small">
                {t(
                  'These items were flagged as rushed arithmetic slips or guesses rather than confirmed concept confusion. Re-try one similar question calmly before re-teaching the whole lesson.',
                  '这些题被学生标记为算错粗心或用猜的，不代表整节概念没懂；建议平静再试一道同型题确认，无需重复整堂课。'
                )}
              </p>
              <ul className="ss-compact-list">
                {slipItems.map(({ item, reason }) => {
                  const reasonOpt = REFLECTION_OPTIONS.find(r => r.id === reason);
                  return (
                    <li key={item.questionId} data-testid={'slip-item-' + item.questionId}>
                      <strong>{item.prompt[lang]}</strong> ·{' '}
                      <span className="ss-misconception-badge">{reasonOpt ? reasonOpt[lang] : reason}</span>
                      <br />
                      <span className="small">{item.misconception.pinpointExplanation[lang]}</span>
                      {onReflect && (
                        <ReflectionPills
                          questionId={item.questionId}
                          value={reason}
                          onChange={onReflect}
                          t={t}
                          lang={lang}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
