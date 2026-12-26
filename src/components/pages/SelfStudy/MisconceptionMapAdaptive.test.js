import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MisconceptionDetailCard } from './MisconceptionMap';

jest.mock('./selfStudyApi', () => ({
  requestAlternativeExplanation: jest.fn(),
  startAdaptiveMicroCheck: jest.fn(),
  submitAdaptiveMicroCheck: jest.fn(),
}));

const {
  requestAlternativeExplanation,
  startAdaptiveMicroCheck,
  submitAdaptiveMicroCheck,
} = require('./selfStudyApi');

const sampleItem = {
  questionId: 'q2',
  prompt: { en: 'Write the cost rule', zh: '写出费用规则' },
  selectedLabel: '(5 + 3) × h',
  correctLabel: '5 + 3 × h',
  misconception: {
    misconceptionId: 'alg1_fixed_fee_multiplied',
    bilingualLabel: { en: 'One-time fee multiplied by quantity', zh: '把固定费也乘了数量' },
    pinpointExplanation: { en: 'Charges the flat fee on every hour.', zh: '每小时都重收了一次固定费。' },
    stepBroken: 'write_rule',
    stepsIntact: ['read_quantities'],
    microCheck: {
      prompt: { en: 'How many times do you pay $5?', zh: '5 美元付几次？' },
      expected: { en: 'Once.', zh: '1 次。' },
    },
    videoAnchor: {
      misconceptionId: 'alg1_fixed_fee_multiplied',
      title: 'Algebra I — Module 4',
      startSec: 70,
      endSec: 100,
      durationSec: 30,
      url: 'https://www.youtube.com/watch?v=GPYIE5QAt48&t=70s',
    },
  },
};

const t = (en) => en;

describe('MisconceptionDetailCard adaptive learning engine UI', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders 30s video anchor card, Explain another way, and 10s adaptive micro-check', async () => {
    requestAlternativeExplanation.mockResolvedValue({
      counterexample: 'Ordering 3 tacos with a $5 delivery fee does not charge 3 delivery fees.',
      guidingQuestion: 'Which dollar amount stays outside the multiplication?',
      source: 'deterministic',
    });
    startAdaptiveMicroCheck.mockResolvedValue({
      id: 'mc-1',
      seed: 's1',
      expectedIndex: 0,
      prompt: { en: 'Quick 10s check: how many times do you pay the setup fee?', zh: '10 秒微测' },
      choices: [
        { en: 'Once', zh: '1 次' },
        { en: 'Every unit', zh: '每次都付' },
      ],
    });
    submitAdaptiveMicroCheck.mockResolvedValue({
      evaluation: { passed: true, classification: 'slip' },
    });

    render(<MisconceptionDetailCard item={sampleItem} t={t} lang="en" />);

    // 30s video anchor link
    const videoCard = screen.getByTestId('video-anchor-alg1_fixed_fee_multiplied');
    expect(videoCard).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Watch 30s fix/i })).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=GPYIE5QAt48&t=70s'
    );

    // Explain another way
    fireEvent.click(screen.getByTestId('explain-another-way-q2'));
    await waitFor(() => {
      expect(screen.getByTestId('alt-explanation-q2')).toBeInTheDocument();
    });
    expect(screen.getByTestId('alt-explanation-q2')).toHaveTextContent('3 tacos');

    // 10s adaptive micro-check
    fireEvent.click(screen.getByTestId('adaptive-mc-btn-q2'));
    await waitFor(() => {
      expect(screen.getByTestId('adaptive-mc-card-q2')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('adaptive-mc-choice-q2-0'));
    await waitFor(() => {
      expect(screen.getByTestId('adaptive-mc-result-q2')).toHaveTextContent(/quick slip/i);
    });
  });
});
