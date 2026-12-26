import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReviewQueueCard from './ReviewQueueCard';
import FamilyLearningEvidence from './FamilyLearningEvidence';
import * as api from './selfStudyApi';

jest.mock('./selfStudyApi', () => ({
  ...jest.requireActual('./selfStudyApi'),
  fetchReviewQueue: jest.fn(),
  submitReviewQueueItem: jest.fn(),
}));

const tEn = (en) => en;

describe('Wave 1 Gap 4: ReviewQueueCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders due misconception item, video anchor, and shows 2/2 Cleared feedback on submit', async () => {
    api.fetchReviewQueue.mockResolvedValue({
      dueCount: 1,
      totalTracked: 1,
      activeCount: 0,
      clearingCount: 1,
      clearedCount: 0,
      items: [
        {
          misconceptionId: 'alg1_rate_fixed_fee_swapped',
          mastery: {
            misconceptionId: 'alg1_rate_fixed_fee_swapped',
            status: 'clearing',
            consecutiveCorrect: 1,
          },
          item: {
            id: 'write_rule_test1',
            seed: 'alg1_rate_fixed_fee_swapped:rev:2:2026-12-26',
            prompt: { en: 'A lab charges $13 flat + $2 per kit. Total cost for k kits?', zh: '实验室收 13 美元加每套 2 美元。' },
            choices: [
              { en: '(13 + 2) × k', zh: '(13 + 2) × k' },
              { en: '2 + 13 × k', zh: '2 + 13 × k' },
              { en: '13 + 2 × k', zh: '13 + 2 × k' },
            ],
            key: 2,
            pinpointExplanation: { en: 'Keep the flat fee fixed and multiply the per-kit rate.', zh: '固定费不变，单价乘数量。' },
          },
          videoAnchor: {
            url: 'https://www.youtube.com/watch?v=xUxspucPUio&t=189s',
            durationSec: 24,
            label: { en: 'Keep monthly fee fixed', zh: '月费保持固定' },
          },
        },
      ],
    });

    api.submitReviewQueueItem.mockResolvedValue({
      mastery: { status: 'cleared', consecutiveCorrect: 2 },
      queue: {
        dueCount: 0,
        totalTracked: 1,
        activeCount: 0,
        clearingCount: 0,
        clearedCount: 1,
        items: [],
      },
    });

    render(<ReviewQueueCard lang="en" t={tEn} />);

    await waitFor(() => {
      expect(screen.getByTestId('review-queue-card')).toBeInTheDocument();
    });
    expect(screen.getByTestId('review-queue-due-count')).toHaveTextContent('1');
    expect(screen.getByTestId('review-video-anchor')).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=xUxspucPUio&t=189s'
    );

    fireEvent.click(screen.getByTestId('review-choice-2'));
    fireEvent.click(screen.getByTestId('review-submit-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('review-queue-feedback')).toHaveTextContent('2/2 Cleared!');
    });
    expect(api.submitReviewQueueItem).toHaveBeenCalledWith({
      misconceptionId: 'alg1_rate_fixed_fee_swapped',
      correct: true,
      answerIndex: 2,
      expectedIndex: 2,
      seed: 'alg1_rate_fixed_fee_swapped:rev:2:2026-12-26',
    });
    expect(screen.getByTestId('review-queue-caught-up')).toBeInTheDocument();
  });
});

describe('Wave 1 Gap 4: Before vs. After Mastery Proof Card', () => {
  test('renders quantified Before vs. After metrics, cleared chips, and triggers window.print', () => {
    const printSpy = jest.spyOn(window, 'print').mockImplementation(() => {});
    const state = {
      masteryDelta: {
        initialMisconceptionCount: 3,
        clearedCount: 2,
        clearingCount: 1,
        activeCount: 0,
        initialIndependentScore: { correct: 1, total: 3, percent: 33 },
        latestIndependentScore: { correct: 3, total: 3, percent: 100 },
        clearedItems: [
          { misconceptionId: 'alg1_rate_fixed_fee_swapped', labelEn: 'Rate and fixed fee swapped', labelZh: '固定费与单价对调' },
          { misconceptionId: 'alg1_fixed_fee_multiplied', labelEn: 'Fixed fee multiplied by quantity', labelZh: '固定费乘了数量' },
        ],
        hasImprovement: true,
      },
    };

    render(
      <FamilyLearningEvidence
        state={state}
        t={tEn}
        lang="en"
        go={jest.fn()}
        reflections={{}}
        onReflect={jest.fn()}
      />
    );

    expect(screen.getByTestId('mastery-proof-card')).toBeInTheDocument();
    expect(screen.getByTestId('proof-initial-count')).toHaveTextContent('3');
    expect(screen.getByTestId('proof-cleared-count')).toHaveTextContent('2 / 3');
    expect(screen.getByTestId('proof-remaining-count')).toHaveTextContent('1');
    expect(screen.getByTestId('proof-score-delta')).toHaveTextContent('33% → 100%');
    expect(screen.getByTestId('proof-cleared-chips')).toHaveTextContent('Rate and fixed fee swapped');

    fireEvent.click(screen.getByTestId('print-mastery-proof'));
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });
});
