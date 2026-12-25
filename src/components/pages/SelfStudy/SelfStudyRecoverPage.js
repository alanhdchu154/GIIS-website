import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { confirmEmailRecovery } from './selfStudyApi';
import SelfStudyShell from './SelfStudyShell';
import { EmailRecoveryRequest, RestoreOrder } from './ParentRecovery';

function errorMessageFor(code, t) {
  switch (code) {
    case 'RECOVERY_TOKEN_EXPIRED':
      return t(
        'This recovery link has expired (links are valid for 15 minutes). Request a fresh link below.',
        '此恢复链接已过期（链接有效期为 15 分钟）。请在下方重新获取链接。'
      );
    case 'RECOVERY_TOKEN_USED':
      return t(
        'This recovery link has already been used. Each link works once. Request a new link below if you need to switch devices again.',
        '此恢复链接已被使用。每个链接仅限单次使用，如需再次切换设备请在下方重新发送。'
      );
    case 'ENTITLEMENT_INACTIVE':
      return t(
        'The self-study purchase associated with this link is no longer active (expired or refunded).',
        '此链接关联的自学订单已过期或已退款，无法恢复访问。'
      );
    case 'INVALID_RECOVERY_TOKEN':
    case 'RECOVERY_TOKEN_NOT_FOUND':
      return t(
        'This recovery link is invalid or incomplete. Please check the full URL from your email or request a new link below.',
        '此恢复链接无效或不完整。请核对邮件中的完整链接，或在下方重新获取。'
      );
    default:
      return t(
        'We could not verify this recovery link right now. Please try again or request a fresh link below.',
        '暂时无法验证此恢复链接。请重试或在下方重新获取。'
      );
  }
}

export default function SelfStudyRecoverPage({ language, toggleLanguage }) {
  const lang = language === 'zh' ? 'zh' : 'en';
  const t = (en, zh) => (lang === 'en' ? en : zh);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [status, setStatus] = useState(token ? 'verifying' : 'idle');
  const [errorCode, setErrorCode] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('idle');
      setErrorCode('');
      return undefined;
    }
    let active = true;
    setStatus('verifying');
    setErrorCode('');
    confirmEmailRecovery(token)
      .then(() => {
        if (active) setStatus('success');
      })
      .catch((err) => {
        if (active) {
          setStatus('error');
          setErrorCode(err?.code || 'UNAVAILABLE');
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <SelfStudyShell language={lang} toggleLanguage={toggleLanguage}>
      <Helmet>
        <title>
          {lang === 'en'
            ? 'GIIS Learning · Recover Self-Study Access'
            : 'GIIS Learning · 找回自学课程权限'}
        </title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <section className="paper narrow" data-testid="self-study-recover-page">
        <div className="eyebrow">
          {t('Cross-device recovery', '跨设备找回权限')}
        </div>

        {status === 'verifying' && (
          <div role="status" data-testid="recovery-verifying">
            <h1>{t('Verifying your recovery link…', '正在验证您的恢复链接…')}</h1>
            <p>
              {t(
                'Restoring your non-credit self-study session on this browser.',
                '正在此浏览器中恢复您的非学分自学学习会话。'
              )}
            </p>
          </div>
        )}

        {status === 'success' && (
          <div role="status" data-testid="recovery-success">
            <h1>{t('Your self-study access is restored', '已成功恢复您的自学权限')}</h1>
            <p>
              {t(
                'This browser is now linked to your active Practical Algebra self-study unit and saved progress.',
                '当前浏览器已成功绑定您有效的实用代数自学单元及历史学习进度。'
              )}
            </p>
            <div className="actions">
              <Link className="primary" to="/self-study/algebra" data-testid="enter-recovered-course">
                {t('Open my course', '进入课程')} <span>→</span>
              </Link>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div role="alert" data-testid="recovery-error" data-error-code={errorCode}>
            <h1>{t('Recovery link could not be used', '无法使用此恢复链接')}</h1>
            <p>{errorMessageFor(errorCode, t)}</p>
          </div>
        )}

        {status === 'idle' && (
          <div data-testid="recovery-idle">
            <h1>{t('Recover your self-study access', '找回您的自学课程权限')}</h1>
            <p>
              {t(
                'Switched to a new device or browser? Request a single-use 15-minute sign-in link sent to the email used at checkout.',
                '更换了设备或浏览器？输入下单时使用的电子邮箱，获取 15 分钟内有效的单次登录恢复链接。'
              )}
            </p>
          </div>
        )}

        {(status === 'idle' || status === 'error') && (
          <>
            <EmailRecoveryRequest t={t} lang={lang} compact />
            <RestoreOrder
              t={t}
              onState={() => navigate('/self-study/algebra')}
              defaultOpen={false}
            />
            <div className="actions">
              <Link className="text" to="/self-study/algebra">
                ← {t('Back to Practical Algebra self-study', '返回实用代数自学页')}
              </Link>
            </div>
          </>
        )}
      </section>
    </SelfStudyShell>
  );
}
