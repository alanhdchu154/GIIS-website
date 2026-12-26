import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import UnitRoadmap from './UnitRoadmap';
import { MisconceptionDetailCard } from './MisconceptionMap';

jest.mock('./selfStudyApi', () => ({
  fetchUnits: jest.fn(),
  fetchUnitPractice: jest.fn(),
  gradeExpression: jest.fn(),
  requestAlternativeExplanation: jest.fn(),
  startAdaptiveMicroCheck: jest.fn(),
  submitAdaptiveMicroCheck: jest.fn(),
  reportMisconceptionTelemetry: jest.fn(() => Promise.resolve(true)),
}));

const api = require('./selfStudyApi');

describe('Wave 2 Frontend Features (5-Unit Roadmap, Open Expression Check & Layer-4 Telemetry)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('UnitRoadmap renders all 5 Algebra I units with real video links, mastery badges, and open-expression grading', async () => {
    api.fetchUnits.mockResolvedValue({
      totalUnits: 5,
      units: [
        {
          unitSlug: 'linear-word-problems',
          order: 1,
          title: { en: 'Unit 1 · Linear Cost Rules', zh: '第 1 单元' },
          summary: { en: 'Cost rules summary', zh: '摘要' },
          videoUrl: 'https://www.youtube.com/watch?v=0uCslW40VHQ',
          mastery: { status: 'mastered' },
          openExpressionPrompt: {
            prompt: { en: 'Write an expression for $5 fee plus $3 per hour (h).', zh: '写出代数式' },
            expectedExpression: '5 + 3h',
            variables: ['h'],
          },
        },
        {
          unitSlug: 'solving-linear-equations',
          order: 2,
          title: { en: 'Unit 2 · Solving Linear Equations', zh: '第 2 单元' },
          summary: { en: 'Equations summary', zh: '摘要' },
          videoUrl: 'https://www.youtube.com/watch?v=GPYIE5QAt48&t=62s',
          mastery: { status: 'in_progress' },
        },
        {
          unitSlug: 'slope-and-intercepts',
          order: 3,
          title: { en: 'Unit 3 · Slope & Intercepts', zh: '第 3 单元' },
          summary: { en: 'Slope summary', zh: '摘要' },
          videoUrl: 'https://www.youtube.com/watch?v=R948Tsyq4vA',
          mastery: { status: 'not_started' },
        },
        {
          unitSlug: 'systems-of-equations',
          order: 4,
          title: { en: 'Unit 4 · Systems of Equations', zh: '第 4 单元' },
          summary: { en: 'Systems summary', zh: '摘要' },
          videoUrl: 'https://www.youtube.com/watch?v=nok99JOhcjo',
          mastery: { status: 'not_started' },
        },
        {
          unitSlug: 'linear-inequalities',
          order: 5,
          title: { en: 'Unit 5 · Linear Inequalities', zh: '第 5 单元' },
          summary: { en: 'Inequalities summary', zh: '摘要' },
          videoUrl: 'https://www.youtube.com/watch?v=GPYIE5QAt48&t=120s',
          mastery: { status: 'not_started' },
        },
      ],
    });

    api.gradeExpression.mockResolvedValue({
      ok: true,
      isCorrect: true,
      feedback: { en: 'Equivalent expression — nicely done!', zh: '算式完全等价！' },
    });

    const t = (en) => en;
    render(<UnitRoadmap lang="en" t={t} />);

    await waitFor(() => {
      expect(screen.getByTestId('unit-badge-linear-word-problems')).toHaveTextContent('Mastered');
    });
    expect(screen.getByTestId('unit-tab-solving-linear-equations')).toBeInTheDocument();
    expect(screen.getByTestId('unit-tab-slope-and-intercepts')).toBeInTheDocument();
    expect(screen.getByTestId('unit-tab-systems-of-equations')).toBeInTheDocument();
    expect(screen.getByTestId('unit-tab-linear-inequalities')).toBeInTheDocument();
    expect(screen.getByTestId('unit-video-linear-word-problems')).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=0uCslW40VHQ'
    );

    fireEvent.change(screen.getByTestId('open-expression-input'), { target: { value: '3h + 5' } });
    fireEvent.click(screen.getByTestId('open-expression-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('open-expression-result')).toHaveTextContent('Equivalent!');
    });
    expect(api.gradeExpression).toHaveBeenCalledWith(
      expect.objectContaining({ studentInput: '3h + 5', expectedExpression: '5 + 3h' })
    );
  });

  test('MisconceptionMap fires explain_layer4_shown and explain_layer4_passed telemetry when micro-check passes after Layer 4', async () => {
    api.requestAlternativeExplanation.mockResolvedValue({
      counterexample: 'Try 0 hours: the $5 helmet fee is still $5.',
      guidingQuestion: 'Which number stays the same when h = 0?',
    });
    api.startAdaptiveMicroCheck.mockResolvedValue({
      seed: 'mc-seed-1',
      expectedIndex: 0,
      prompt: { en: 'Which is the fixed fee?', zh: '哪一个是固定费？' },
      choices: [{ en: '$5', zh: '5 美元' }, { en: '$3/hr', zh: '每小时 3 美元' }],
    });
    api.submitAdaptiveMicroCheck.mockResolvedValue({
      passed: true,
      nextIntervalDays: 2,
    });

    const t = (en) => en;
    const item = {
      questionId: 'd2',
      prompt: { en: 'Bike rental cost rule', zh: '单车费用规则' },
      selectedLabel: '3 + 5h',
      correctLabel: '5 + 3h',
      misconception: {
        misconceptionId: 'alg1_rate_fixed_fee_swapped',
        bilingualLabel: { en: 'Swapped fixed fee and rate', zh: '固定费与单价对调' },
        pinpointExplanation: { en: 'Fixed fee is paid once.', zh: '固定费只付一次。' },
        stepBroken: 'write_rule',
        stepsIntact: ['read_quantities'],
      },
    };

    render(<MisconceptionDetailCard item={item} lang="en" t={t} />);

    fireEvent.click(screen.getByTestId('explain-another-way-d2'));
    await waitFor(() => {
      expect(screen.getByTestId('alt-explanation-d2')).toBeInTheDocument();
    });
    expect(api.reportMisconceptionTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'explain_layer4_shown',
        itemId: 'd2',
        misconceptionId: 'alg1_rate_fixed_fee_swapped',
      })
    );

    fireEvent.click(screen.getByTestId('adaptive-mc-btn-d2'));
    await waitFor(() => {
      expect(screen.getByTestId('adaptive-mc-card-d2')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('adaptive-mc-choice-d2-0'));
    await waitFor(() => {
      expect(api.reportMisconceptionTelemetry).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'explain_layer4_passed',
          itemId: 'd2',
          misconceptionId: 'alg1_rate_fixed_fee_swapped',
        })
      );
    });
  });
});
