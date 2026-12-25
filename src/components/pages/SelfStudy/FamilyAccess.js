import React, { useEffect, useState } from 'react';
import { postSelfStudyAction } from './selfStudyApi';

function minutesLeft(expiresAt) {
  if (!expiresAt) return 15;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  return Math.max(1, Math.ceil(diffMs / 60000));
}

export function FamilyAccess({ t, onState, visitor = false }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [handoff, setHandoff] = useState(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!handoff?.expiresAt) return undefined;
    const ms = Math.max(0, new Date(handoff.expiresAt).getTime() - Date.now());
    const timer = setTimeout(() => setHandoff(null), ms);
    return () => clearTimeout(timer);
  }, [handoff]);

  async function issue() {
    setWorking(true);
    setMessage('');
    try {
      const result = await postSelfStudyAction('handoff', {});
      setHandoff(result);
    } catch (_) {
      setMessage(t('Could not create a learner code right now.', '暂时无法生成学习码。'));
    } finally {
      setWorking(false);
    }
  }

  async function redeem(event) {
    event.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return;
    setWorking(true);
    setMessage('');
    try {
      const nextState = await postSelfStudyAction('redeem', { code: cleaned });
      setCode('');
      setOpen(false);
      if (onState) onState(nextState);
    } catch (err) {
      setMessage(
        err?.code === 'INVALID_CODE' || err?.code === 'HANDOFF_EXPIRED' || err?.code === 'HANDOFF_NOT_FOUND'
          ? t('That code was not accepted. Ask for a fresh learner code from the parent browser.', '该学习码无效或已过期，请从家长浏览器重新生成。')
          : t('Could not open the course right now.', '暂时无法打开课程。')
      );
    } finally {
      setWorking(false);
    }
  }

  return (
    <details
      className="family"
      data-testid={visitor ? 'learner-redeem' : 'parent-handoff'}
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {visitor
          ? t('Have a learner code from a parent?', '有家长发来的学习码？')
          : t('Share on your child’s device', '在孩子的设备上继续学习')}
      </summary>
      {visitor ? (
        <form onSubmit={redeem} autoComplete="off">
          <input
            aria-label={t('Learner access code', '学习码')}
            data-testid="access-code-input"
            placeholder="GIIS-L-XXXX"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <button type="submit" disabled={working} data-testid="redeem-code">
            {t('Open course', '打开课程')}
          </button>
        </form>
      ) : (
        <div>
          <p className="small">
            {t(
              'Create a temporary single-use code so your child can study on another device without accessing parent recovery controls.',
              '生成一个临时单次学习码，孩子可在另一台设备继续学习，且无法修改家长恢复设置。'
            )}
          </p>
          <div className="actions">
            <button type="button" disabled={working} data-testid="create-handoff" onClick={issue}>
              {handoff ? t('Create a new code', '重新生成学习码') : t('Create learner code', '生成学习码')}
            </button>
          </div>
          {handoff && (
            <div className="access-code" role="status" data-testid="handoff-code">
              <code>{handoff.code}</code>
              <p>
                {t(
                  `Valid for about ${minutesLeft(handoff.expiresAt)} minutes · Single use`,
                  `约 ${minutesLeft(handoff.expiresAt)} 分钟内有效 · 仅限单次使用`
                )}
              </p>
            </div>
          )}
        </div>
      )}
      {message && <p role="alert" className="small">{message}</p>}
    </details>
  );
}
