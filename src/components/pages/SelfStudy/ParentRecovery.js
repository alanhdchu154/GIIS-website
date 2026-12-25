import React, { useState } from 'react';
import { postSelfStudyAction, startEmailRecovery } from './selfStudyApi';

export function EmailRecoveryRequest({ t, lang = 'en', defaultOpen = false, compact = false }) {
  const [email, setEmail] = useState('');
  const [working, setWorking] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const cleaned = email.trim();
    if (!cleaned) return;
    setWorking(true);
    setError('');
    setSubmitted(false);
    try {
      await startEmailRecovery({ email: cleaned, lang });
      setSubmitted(true);
      setEmail('');
    } catch (err) {
      if (err?.code === 'INVALID_EMAIL') {
        setError(t('Please enter a valid email address.', '请输入有效的电子邮箱地址。'));
      } else {
        setError(t('Could not send a recovery link right now. Please try again.', '暂时无法发送恢复链接，请稍后再试。'));
      }
    } finally {
      setWorking(false);
    }
  }

  const formContent = (
    <div>
      <p className="small">
        {t(
          'Enter the email used at Stripe Checkout. If an active self-study purchase matches, we will send a single-use sign-in link valid for 15 minutes.',
          '请输入结账时填写的电子邮箱。若有匹配的有效自学订单，系统会发送一封 15 分钟内有效的单次登录恢复链接。'
        )}
      </p>
      <form onSubmit={submit} autoComplete="on" data-testid="email-recovery-form">
        <input
          type="email"
          aria-label={t('Purchase email address', '下单邮箱')}
          data-testid="recovery-email-input"
          placeholder="parent@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button type="submit" disabled={working} data-testid="send-recovery-link">
          {working ? t('Sending…', '发送中…') : t('Email recovery link', '发送恢复链接')}
        </button>
      </form>
      {submitted && (
        <p role="status" className="small" data-testid="email-recovery-sent">
          {t(
            'If an active self-study purchase matches this email, a 15-minute recovery link has been sent. Check your inbox and open the link on this device.',
            '如果此邮箱匹配有效的自学订单，15 分钟内有效的恢复链接已发送。请查收邮件并在此设备打开链接。'
          )}
        </p>
      )}
      {error && <p role="alert" className="small">{error}</p>}
    </div>
  );

  if (compact) {
    return (
      <section className="recovery" data-testid="email-recovery-panel">
        <h3>{t('Recover access by email', '通过邮箱跨设备找回订单')}</h3>
        {formContent}
      </section>
    );
  }

  return (
    <details className="family restore" open={defaultOpen} data-testid="email-recovery-details">
      <summary>{t('Already purchased? Recover access by email', '已购买过？通过邮箱找回课程')}</summary>
      {formContent}
    </details>
  );
}

export function RestoreOrder({ t, onState, busy = false, defaultOpen = false }) {
  const [code, setCode] = useState('');
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');

  async function restore(event) {
    event.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return;
    setWorking(true);
    setMessage('');
    try {
      const nextState = await postSelfStudyAction('recover', { code: cleaned });
      setCode('');
      if (onState) onState(nextState);
    } catch (err) {
      if (err?.code === 'INVALID_CODE' || err?.code === 'RECOVERY_CODE_NOT_FOUND') {
        setMessage(t('That recovery code was not recognized. Check for typos or use email recovery.', '该恢复码未被识别。请检查拼写，或改用邮箱恢复。'));
      } else if (err?.code === 'ENTITLEMENT_INACTIVE') {
        setMessage(t('This purchase is no longer active (expired or refunded).', '该订单已过期或已退款，无法恢复访问。'));
      } else {
        setMessage(t('Could not restore this order right now.', '暂时无法恢复订单。'));
      }
    } finally {
      setWorking(false);
    }
  }

  return (
    <details className="family restore" open={defaultOpen} data-testid="restore-order">
      <summary>{t('Have an offline parent recovery code?', '有离线家长恢复码？')}</summary>
      <p className="small">
        {t(
          'Restoring moves parent access to this browser. Use this if you saved an offline GIIS-P recovery code.',
          '恢复会将家长权限转移到当前浏览器。适用于此前保存过离线 GIIS-P 恢复码的家庭。'
        )}
      </p>
      <form onSubmit={restore} autoComplete="off">
        <input
          aria-label={t('Parent recovery code', '家长恢复码')}
          data-testid="restore-code-input"
          placeholder="GIIS-P-XXXX-XXXX"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
        <button type="submit" disabled={working || busy} data-testid="restore-submit">
          {t('Restore access', '恢复订单')}
        </button>
      </form>
      {message && <p role="alert" className="small">{message}</p>}
    </details>
  );
}

export function RecoveryCard({ t, state, onRefresh, busy = false }) {
  const [card, setCard] = useState(null);
  const [visible, setVisible] = useState(false);
  const [replace, setReplace] = useState(false);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState(false);

  async function issue() {
    if (state.hasRecoveryCard && !replace) {
      setReplace(true);
      return;
    }
    setWorking(true);
    setProblem(false);
    try {
      const result = await postSelfStudyAction('recovery-card', {});
      setCard(result);
      setVisible(true);
      setReplace(false);
      if (onRefresh) await onRefresh();
    } catch (_) {
      setProblem(true);
    } finally {
      setWorking(false);
    }
  }

  function download() {
    if (!card?.code) return;
    const text = [
      'GIIS Learning - Non-Credit Self-Study Parent Recovery Code',
      'Order: ' + (state.orderId || 'active'),
      'Code: ' + card.code,
      'Keep this code private. Anyone holding it can move parent access to another browser.',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'giis-self-study-recovery-code.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <aside id="save-recovery" className="recovery" data-testid="recovery-card">
      <h3>{t('Offline parent recovery code (optional)', '离线家长恢复码（可选）')}</h3>
      <p>
        {t(
          'In addition to email recovery, you can generate an offline parent code to move access across browsers without email. Keep it private — do not share it as a learner code.',
          '除了邮箱找回外，您也可以生成离线家长恢复码以便无邮箱切换浏览器。持码人可接管订单，请妥善保管，勿当作学习码发给孩子。'
        )}
      </p>
      {card?.code && (
        <div className="card-field">
          <input
            aria-label={t('Private recovery code', '家长专用恢复码')}
            data-testid="parent-code"
            readOnly
            type={visible ? 'text' : 'password'}
            value={card.code}
            autoComplete="off"
            onFocus={(e) => e.target.select()}
          />
          <div className="actions">
            <button type="button" data-testid="download-card" onClick={download}>
              {t('Download code (.txt)', '下载恢复码 (.txt)')}
            </button>
            <button type="button" className="text" onClick={() => setVisible(!visible)}>
              {visible ? t('Hide', '隐藏') : t('Show code', '显示恢复码')}
            </button>
          </div>
        </div>
      )}
      {replace && (
        <p role="status">
          {t(
            'Replacing your code immediately invalidates the previous one.',
            '确认更换后，之前保存的离线恢复码将立即失效。'
          )}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          data-testid="create-card"
          className={state.hasRecoveryCard ? 'text' : ''}
          disabled={working || busy}
          onClick={issue}
        >
          {replace
            ? t('Confirm replacement', '确认更换')
            : state.hasRecoveryCard
              ? t('Replace offline recovery code', '更换离线恢复码')
              : t('Create offline recovery code', '生成离线恢复码')}
        </button>
        {replace && (
          <button type="button" onClick={() => setReplace(false)}>
            {t('Cancel', '取消')}
          </button>
        )}
      </div>
      {problem && (
        <p role="alert">
          {t(
            'Could not create a recovery code right now. Please try again.',
            '暂时无法生成恢复码，请稍后再试。'
          )}
        </p>
      )}
    </aside>
  );
}
