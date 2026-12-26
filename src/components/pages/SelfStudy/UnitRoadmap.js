import React, { useEffect, useState } from 'react';
import { fetchUnits, fetchUnitPractice, gradeExpression } from './selfStudyApi';

const FALLBACK_UNITS = [
  {
    unitSlug: 'linear-word-problems',
    order: 1,
    title: { en: 'Unit 1 · Linear Cost Rules, Budgets & Break-Even', zh: '第 1 单元 · 线性费用规则、预算上限与同价点' },
    summary: { en: 'Turn word problems into b + m×x rules, check budgets, and find break-even quantities.', zh: '把应用题写成 b + m×x 规则，求预算上限并比较方案同价点。' },
    videoUrl: 'https://www.youtube.com/watch?v=0uCslW40VHQ',
    mastery: { lessonsDone: 0, totalLessons: 3, misconceptionsCleared: 0, misconceptionsTotal: 13, status: 'not_started' },
    openExpressionPrompt: {
      prompt: {
        en: 'A bike shop charges a $5 helmet fee plus $3 per hour (h). Write an expression for the total cost.',
        zh: '单车店收 5 美元一次性头盔费，外加每小时（h）3 美元。请写出总费用的代数式。',
      },
      expectedExpression: '5 + 3h',
      variables: ['h'],
    },
  },
  {
    unitSlug: 'solving-linear-equations',
    order: 2,
    title: { en: 'Unit 2 · Solving Linear Equations & Distribution', zh: '第 2 单元 · 一元一次方程、移项与分配律' },
    summary: { en: 'Solve one-step, two-step, and multi-step equations without sign-flip or distribution errors.', zh: '掌握一步、两步与含括号多步方程，避开移项与分配律错误。' },
    videoUrl: 'https://www.youtube.com/watch?v=GPYIE5QAt48&t=62s',
    mastery: { lessonsDone: 0, totalLessons: 3, misconceptionsCleared: 0, misconceptionsTotal: 3, status: 'not_started' },
    openExpressionPrompt: {
      prompt: {
        en: 'Expand 2(x + 3) into an equivalent expression without parentheses.',
        zh: '把 2(x + 3) 展开成不含括号的等价代数式。',
      },
      expectedExpression: '2x + 6',
      variables: ['x'],
      knownDistractors: [{ expression: '2x + 3', misconceptionId: 'alg1_distribution_second_term_missed' }],
    },
  },
  {
    unitSlug: 'slope-and-intercepts',
    order: 3,
    title: { en: 'Unit 3 · Slope, Rate of Change & y-Intercept', zh: '第 3 单元 · 斜率、变化率与 y 截距' },
    summary: { en: 'Compute slope as rise/run (Δy/Δx), keep point order consistent, and read y = mx + b.', zh: '准确计算斜率 Δy/Δx、保持相减顺序一致，并读懂 y = mx + b。' },
    videoUrl: 'https://www.youtube.com/watch?v=R948Tsyq4vA',
    mastery: { lessonsDone: 0, totalLessons: 3, misconceptionsCleared: 0, misconceptionsTotal: 3, status: 'not_started' },
    openExpressionPrompt: {
      prompt: {
        en: 'Write the linear expression in x for a line with slope 4 and y-intercept 7.',
        zh: '一条直线斜率为 4、y 截距为 7，请写出关于 x 的线性表达式。',
      },
      expectedExpression: '4x + 7',
      variables: ['x'],
      knownDistractors: [{ expression: '7x + 4', misconceptionId: 'alg1_slope_intercept_swapped' }],
    },
  },
  {
    unitSlug: 'systems-of-equations',
    order: 4,
    title: { en: 'Unit 4 · Systems of Linear Equations', zh: '第 4 单元 · 二元一次方程组（代入与消元）' },
    summary: { en: 'Solve systems by substitution or elimination and verify the full ordered pair (x, y).', zh: '用代入法与消元法解方程组，并代回验证完整解 (x, y)。' },
    videoUrl: 'https://www.youtube.com/watch?v=nok99JOhcjo',
    mastery: { lessonsDone: 0, totalLessons: 3, misconceptionsCleared: 0, misconceptionsTotal: 3, status: 'not_started' },
  },
  {
    unitSlug: 'linear-inequalities',
    order: 5,
    title: { en: 'Unit 5 · Linear Inequalities & Sign-Flip Rules', zh: '第 5 单元 · 一元一次不等式与负数变号' },
    summary: { en: 'Solve inequalities confidently, flip the sign when dividing by a negative, and test boundaries.', zh: '熟练解不等式，牢记同除负数翻号规则，并用测试点验证边界。' },
    videoUrl: 'https://www.youtube.com/watch?v=GPYIE5QAt48&t=120s',
    mastery: { lessonsDone: 0, totalLessons: 3, misconceptionsCleared: 0, misconceptionsTotal: 3, status: 'not_started' },
  },
];

function statusLabel(status, t) {
  if (status === 'mastered') return t('Mastered', '已掌握');
  if (status === 'in_progress') return t('In Progress', '学习中');
  return t('Ready', '待开始');
}

export default function UnitRoadmap({ lang = 'en', t }) {
  const [units, setUnits] = useState(FALLBACK_UNITS);
  const [activeSlug, setActiveSlug] = useState('linear-word-problems');
  const [practice, setPractice] = useState(null);
  const [practiceChoice, setPracticeChoice] = useState(null);
  const [practiceBusy, setPracticeBusy] = useState(false);

  const [exprInput, setExprInput] = useState('');
  const [exprResult, setExprResult] = useState(null);
  const [exprBusy, setExprBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchUnits()
      .then((data) => {
        if (active && Array.isArray(data?.units) && data.units.length > 0) {
          setUnits(data.units);
        }
      })
      .catch(() => {
        // graceful fallback to static 5-unit preview
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedUnit = units.find((u) => u.unitSlug === activeSlug) || units[0];

  function handleSelectUnit(slug) {
    setActiveSlug(slug);
    setPractice(null);
    setPracticeChoice(null);
    setExprInput('');
    setExprResult(null);
  }

  async function handleStartUnitPractice() {
    if (!selectedUnit || practiceBusy) return;
    setPracticeBusy(true);
    setPracticeChoice(null);
    try {
      const res = await fetchUnitPractice(selectedUnit.unitSlug, { seed: selectedUnit.unitSlug + '-' + Date.now() });
      setPractice(res?.item || null);
    } catch (_) {
      setPractice(null);
    } finally {
      setPracticeBusy(false);
    }
  }

  async function handleGradeExpression(e) {
    e.preventDefault();
    const promptObj = selectedUnit?.openExpressionPrompt;
    if (!promptObj || !exprInput.trim() || exprBusy) return;
    setExprBusy(true);
    try {
      const res = await gradeExpression({
        studentInput: exprInput,
        expectedExpression: promptObj.expectedExpression,
        variables: promptObj.variables,
        knownDistractors: promptObj.knownDistractors,
      });
      setExprResult(res);
    } catch (_) {
      setExprResult(null);
    } finally {
      setExprBusy(false);
    }
  }

  return (
    <section className="ss-unit-roadmap" data-testid="unit-roadmap" aria-label={t('Algebra I 5-Unit Roadmap', '代数 I 五单元学习路径')}>
      <div className="between" style={{ alignItems: 'baseline', marginBottom: 10 }}>
        <div>
          <span className="ss-eyebrow">{t('COMPLETE ALGEBRA I PATH · 5 CORE UNITS', '完整代数 I 学习路径 · 5 大核心单元')}</span>
          <h3 style={{ margin: '4px 0 0' }}>
            {t('Choose a unit to review, watch its lesson video, or practice', '选择单元：观看配套教学片、做新题或自己列算式')}
          </h3>
        </div>
      </div>

      <div className="ss-unit-tabs" role="tablist">
        {units.map((u) => {
          const isSelected = u.unitSlug === selectedUnit.unitSlug;
          const st = u.mastery?.status || 'not_started';
          return (
            <button
              key={u.unitSlug}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={'ss-unit-pill' + (isSelected ? ' ss-unit-pill-active' : '')}
              data-testid={'unit-tab-' + u.unitSlug}
              onClick={() => handleSelectUnit(u.unitSlug)}
            >
              <span className="ss-unit-pill-title">{u.title?.[lang] || u.title?.en}</span>
              <span className={'ss-unit-badge ss-unit-badge-' + st} data-testid={'unit-badge-' + u.unitSlug}>
                {statusLabel(st, t)}
              </span>
            </button>
          );
        })}
      </div>

      {selectedUnit && (
        <div className="ss-unit-detail" data-testid="unit-detail-panel">
          <p className="small" style={{ marginTop: 0 }}>{selectedUnit.summary?.[lang] || selectedUnit.summary?.en}</p>
          <div className="ss-adaptive-actions">
            {selectedUnit.videoUrl && (
              <a
                href={selectedUnit.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ss-video-link"
                data-testid={'unit-video-' + selectedUnit.unitSlug}
              >
                {t('Watch Unit Video', '观看本单元教学片')} ↗
              </a>
            )}
            <button
              type="button"
              className="ss-reflection-pill"
              disabled={practiceBusy}
              data-testid="unit-practice-btn"
              onClick={handleStartUnitPractice}
            >
              {practiceBusy
                ? t('Generating fresh item…', '正在生成新题…')
                : t('Generate Fresh Unit Practice', '生成 1 道本单元新题')}
            </button>
          </div>

          {practice && (
            <div className="ss-adaptive-mc" data-testid="unit-practice-card">
              <p className="small"><strong>{practice.prompt?.[lang] || practice.prompt?.en}</strong></p>
              <div className="ss-reflection-pills">
                {(practice.choices || []).map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="ss-reflection-pill"
                    data-testid={'unit-practice-choice-' + idx}
                    onClick={() => setPracticeChoice(idx)}
                  >
                    {ch?.[lang] || ch?.en}
                  </button>
                ))}
              </div>
              {practiceChoice !== null && (
                <p className="small" data-testid="unit-practice-feedback" style={{ marginTop: 8 }}>
                  {practiceChoice === practice.correctIndex
                    ? t('Correct! Fresh numbers verified.', '回答正确！已通过新数字验证。')
                    : (practice.choiceHelp?.[practiceChoice]?.[lang] || t('Review the hint and try another generated item.', '看看提示，再换一道新数字练习。'))}
                </p>
              )}
            </div>
          )}

          {selectedUnit.openExpressionPrompt && (
            <form className="ss-open-expr" onSubmit={handleGradeExpression} data-testid="open-expression-form">
              <p className="small" style={{ marginBottom: 6 }}>
                <strong>{t('Type your own expression', '自己列算式')}:</strong>{' '}
                {selectedUnit.openExpressionPrompt.prompt[lang]}
              </p>
              <div className="ss-open-expr-row">
                <input
                  type="text"
                  value={exprInput}
                  onChange={(e) => setExprInput(e.target.value)}
                  placeholder={t('e.g. 3h + 5', '例如 3h + 5')}
                  aria-label={t('Type your algebraic expression', '输入你的代数式')}
                  data-testid="open-expression-input"
                />
                <button
                  type="submit"
                  className="ss-reflection-pill"
                  disabled={exprBusy || !exprInput.trim()}
                  data-testid="open-expression-submit"
                >
                  {exprBusy ? t('Checking…', '判分中…') : t('Check Equivalence', '验证等价')}
                </button>
              </div>
              {exprResult && (
                <div className="small" data-testid="open-expression-result" style={{ marginTop: 8 }}>
                  <strong>
                    {exprResult.isCorrect
                      ? t('Equivalent!', '完全等价！')
                      : t('Not equivalent yet.', '还不等价。')}
                  </strong>{' '}
                  {exprResult.feedback?.[lang] || ''}
                  {exprResult.misconception?.pinpointExplanation?.[lang] && (
                    <p className="small" style={{ margin: '4px 0 0' }}>
                      {exprResult.misconception.pinpointExplanation[lang]}
                    </p>
                  )}
                </div>
              )}
            </form>
          )}
        </div>
      )}
    </section>
  );
}
