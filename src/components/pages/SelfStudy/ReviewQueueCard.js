import React, { useCallback, useEffect, useState } from 'react';
import { fetchReviewQueue, submitReviewQueueItem } from './selfStudyApi';

export default function ReviewQueueCard({ lang = 'en', t, onStateChange }) {
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchReviewQueue();
      setQueue(data);
    } catch (_err) {
      setQueue(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  if (loading) return null;
  if (!queue || (!queue.totalTracked && !queue.dueCount)) return null;

  const activeEntry = Array.isArray(queue.items) && queue.items.length > 0 ? queue.items[0] : null;
  const item = activeEntry?.item;
  const mastery = activeEntry?.mastery;
  const anchor = activeEntry?.videoAnchor || item?.videoAnchor || null;

  async function handleSubmit() {
    if (!activeEntry || !item || selected === null || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const isCorrect = selected === item.key;
      const result = await submitReviewQueueItem({
        misconceptionId: activeEntry.misconceptionId,
        correct: isCorrect,
        answerIndex: selected,
        expectedIndex: item.key,
        seed: item.seed,
      });
      const updatedMastery = result?.mastery || null;
      const streak = updatedMastery?.consecutiveCorrect ?? (isCorrect ? (mastery?.consecutiveCorrect || 0) + 1 : 0);
      const cleared = updatedMastery?.status === 'cleared' || streak >= 2;
      setFeedback({
        correct: isCorrect,
        streak: Math.min(streak, 2),
        cleared,
        explanation: !isCorrect && item.help?.[selected]
          ? item.help[selected][lang] || item.help[selected].en
          : item.pinpointExplanation?.[lang] || '',
      });
      setSelected(null);
      if (result?.state && typeof onStateChange === 'function') {
        onStateChange(result.state);
      }
      if (result?.queue) {
        setQueue(result.queue);
      } else {
        await loadQueue();
      }
    } catch (err) {
      setError(err?.message || t('Could not submit review answer.', '提交复习答案失败。'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="paper ss-review-queue" data-testid="review-queue-card">
      <div className="ss-review-queue-head">
        <div>
          <p className="kicker" style={{ margin: 0 }}>
            {t('Spaced Misconception Review', '错因间隔复习')}
          </p>
          <h2 style={{ margin: '4px 0 0' }}>
            {t('Due Today', '今日待复习')}
            <span className="ss-due-badge" data-testid="review-queue-due-count">
              {queue.dueCount}
            </span>
          </h2>
        </div>
        <div className="small">
          {t(
            `${queue.clearedCount || 0} cleared · ${(queue.activeCount || 0) + (queue.clearingCount || 0)} in progress`,
            `已清除 ${queue.clearedCount || 0} 个 · 巩固中 ${(queue.activeCount || 0) + (queue.clearingCount || 0)} 个`
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`ss-review-feedback ${feedback.correct ? 'is-ok' : 'is-miss'}`}
          role="status"
          data-testid="review-queue-feedback"
        >
          <strong>
            {feedback.cleared
              ? t('2/2 Cleared! Misconception mastered in a fresh context.', '2/2 已清除！已在新情境中掌握该错因。')
              : feedback.correct
                ? t(`Correct! Streak ${feedback.streak}/2 — one more fresh-context check clears it.`, `答对了！进度 ${feedback.streak}/2 — 再换一题答对即可清除。`)
                : t('Not quite yet — streak reset to 0/2. Review the 30s fix and try again tomorrow.', '还差一步 — 进度重置为 0/2，建议先看 30 秒补救片段。')}
          </strong>
          {feedback.explanation && <p className="small" style={{ margin: '6px 0 0' }}>{feedback.explanation}</p>}
        </div>
      )}

      {error && <p className="small" role="alert">{error}</p>}

      {activeEntry && item ? (
        <div className="ss-review-item" data-testid="review-queue-item">
          <div className="small" style={{ marginBottom: 8 }}>
            {t('Progress:', '当前进度：')}{' '}
            <strong>{Math.min(mastery?.consecutiveCorrect || 0, 2)}/2</strong>
            {' · '}
            {t('Fresh numbers generated for this check', '本题已自动换上全新数字与情境')}
          </div>
          <p className="ss-review-prompt">{item.prompt?.[lang] || item.prompt?.en}</p>
          <div className="ss-review-choices" role="group" aria-label={t('Review answer choices', '复习选项')}>
            {(item.choices || []).map((choice, idx) => (
              <button
                key={idx}
                type="button"
                className={`ss-review-choice ${selected === idx ? 'is-selected' : ''}`}
                aria-pressed={selected === idx ? 'true' : 'false'}
                data-testid={`review-choice-${idx}`}
                onClick={() => setSelected(idx)}
              >
                {choice?.[lang] || choice?.en || String(choice)}
              </button>
            ))}
          </div>
          <div className="ss-adaptive-actions">
            <button
              type="button"
              className="primary"
              disabled={selected === null || submitting}
              data-testid="review-submit-btn"
              onClick={handleSubmit}
            >
              {submitting ? t('Checking…', '提交中…') : t('Submit 1-min check', '提交 1 分钟复习')}
            </button>
            {anchor && anchor.url && (
              <a
                href={anchor.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ss-video-link"
                data-testid="review-video-anchor"
              >
                {t(
                  `Watch ${anchor.durationSec || 30}s fix ↗`,
                  `看 ${anchor.durationSec || 30} 秒补救片 ↗`
                )}
              </a>
            )}
          </div>
        </div>
      ) : (
        <p className="small" data-testid="review-queue-caught-up" style={{ marginBottom: 0 }}>
          {t(
            'All caught up for today! Your next spaced review will appear automatically when due.',
            '今日待复习已全部完成！下次间隔复习到期时会自动出现在这里。'
          )}
        </p>
      )}
    </section>
  );
}
