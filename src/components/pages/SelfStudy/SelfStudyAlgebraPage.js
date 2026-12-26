import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import {
  createCheckout,
  fetchHealth,
  fetchState,
  fetchTryHandoff,
  applyTryHandoff,
  postSelfStudyAction,
  recordTrial,
  redirectToCheckoutUrl,
} from './selfStudyApi';
import SelfStudyShell from './SelfStudyShell';
import CostExplorer from './CostExplorer';
import Diagnostic from './Diagnostic';
import ReviewQueueCard from './ReviewQueueCard';
import UnitRoadmap from './UnitRoadmap';
import Completion from './Completion';
import { Learning, ProgressReport } from './Learning';
import { FamilyAccess } from './FamilyAccess';
import { EmailRecoveryRequest, RecoveryCard, RestoreOrder } from './ParentRecovery';

function formatChicagoDate(iso, lang) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'zh-CN', {
      dateStyle: 'long',
      timeZone: 'America/Chicago',
    }).format(new Date(iso));
  } catch (_) {
    return iso;
  }
}

// The free try page defaults to Simplified Chinese and only switches to English for #en / #try-en,
// so carry the current UI language in the hash when linking back to it.
export function tryAlgebraHrefFor(lang) {
  return lang === 'en' ? '/try/algebra/#try-en' : '/try/algebra/#try-zh';
}

function formatPrice(offer) {
  const cents = Number(offer?.amountCents || 0);
  const dollars = cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
  const currency = String(offer?.currency || 'usd').toUpperCase();
  return currency === 'USD' ? 'US$' + dollars : currency + ' ' + dollars;
}

function Landing({
  state,
  salesAvailable,
  t,
  lang,
  go,
  act,
  busy,
  onState,
  checkoutStatus,
  onRefresh,
}) {
  const [needsHuman, setNeedsHuman] = useState(false);
  const [email, setEmail] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const { course, offer } = state;
  const tryAlgebraHref = tryAlgebraHrefFor(lang);
  const amount = formatPrice(offer);
  const accessDays = offer?.accessDays || 90;
  const label = t(
    `One-time payment · No subscription · ${accessDays}-day access`,
    `单次购买 · 不自动续费 · ${accessDays} 天有效期`
  );
  const scope = t(
    'Non-accredited, non-credit automated self-study only. No teacher grading, school enrollment, admissions or transfer-credit review, advisor service, transcript, or diploma.',
    '仅供非认证、非学分自动化自学。不含真人教师批改，不办理入学、申请或转学分审核，不提供顾问服务、正式成绩单或文凭。'
  );

  async function handleCheckout(event) {
    event.preventDefault();
    if (!salesAvailable || checkoutBusy) return;
    setCheckoutBusy(true);
    setCheckoutError('');
    try {
      const result = await createCheckout({ email });
      if (result?.url) {
        redirectToCheckoutUrl(result.url);
      } else {
        setCheckoutError(
          t('Checkout link was not returned. Please try again.', '未能获取结账链接，请重试。')
        );
      }
    } catch (err) {
      if (err?.code === 'SELF_STUDY_SALES_PAUSED' || err?.code === 'CHECKOUT_UNAVAILABLE') {
        setCheckoutError(
          t(
            'Paid self-study checkout is currently paused. Try our free Algebra practice in the meantime.',
            '付费自学结账目前暂停开放。欢迎先体验免费代数练习。'
          )
        );
      } else if (err?.code === 'INVALID_EMAIL') {
        setCheckoutError(t('Please enter a valid email address.', '请输入有效的电子邮箱地址。'));
      } else {
        setCheckoutError(
          t('Unable to start Stripe Checkout right now. Please try again.', '暂时无法启动 Stripe 结账，请稍后再试。')
        );
      }
    } finally {
      setCheckoutBusy(false);
    }
  }

  if (needsHuman) {
    return (
      <section className="paper narrow" data-testid="human-service-unavailable">
        <h1>
          {t(
            'That service is not available in this self-study unit',
            '本自学单元不提供这类服务'
          )}
        </h1>
        <p>
          {t(
            'This self-study unit is automated and non-credit only. For accredited high school enrollment, teacher grading, transcripts, or transfer-credit review, please visit GIIS Admissions instead.',
            '本自学单元仅为自动化非学分练习。如需认证高中学籍、真人教师批改、正式成绩单或转学分评估，请前往 GIIS 招生页面。'
          )}
        </p>
        <div className="actions">
          <Link className="primary" to="/admission">
            {t('Go to GIIS Admissions', '前往 GIIS 招生页面')} <span>→</span>
          </Link>
          <button
            type="button"
            data-testid="self-study-options"
            onClick={() => setNeedsHuman(false)}
          >
            {t('Return to self-study options', '返回自学选项')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      {checkoutStatus === 'cancelled' && (
        <div className="ss-banner ss-banner-warn" role="status" data-testid="checkout-cancelled-banner">
          <strong>{t('Checkout cancelled', '结账已取消')}</strong>
          <p className="small">
            {t(
              'No charge was made. You can continue exploring the free preview or start checkout again whenever you are ready.',
              '未产生任何扣款。您可以继续浏览免费试学内容，或随时重新开始结账。'
            )}
          </p>
        </div>
      )}

      {checkoutStatus === 'success' && (
        <div className="ss-banner ss-banner-info" role="status" data-testid="checkout-pending-banner">
          <strong>{t('Confirming your payment…', '正在确认您的付款…')}</strong>
          <p className="small">
            {t(
              'Stripe is finalizing your receipt. Your course will unlock automatically in a few seconds — do not purchase again.',
              'Stripe 正在完成付款回执，课程将在几秒内自动解锁，请勿重复下单。'
            )}
          </p>
          <div className="actions">
            <button type="button" onClick={onRefresh} disabled={busy} data-testid="refresh-checkout-status">
              {t('Refresh status', '刷新状态')}
            </button>
          </div>
        </div>
      )}

      <section className="hero">
        <div className="intro">
          <div className="eyebrow stamp">
            {t('Practical algebra  /  Unit 01', '生活中的代数  /  第 01 单元')}
          </div>
          <h1>{course.title[lang]}</h1>
          <p className="lede">
            {t(
              'Compare two bike rentals. Decide when a higher starting fee saves money, then try the same idea with kayaks and print shops.',
              '租车起步价贵，反而更划算吗？先学会比较两种租车方案，再用同样的方法算皮划艇和海报印刷的费用。'
            )}
          </p>
          <p>
            {t(
              'Three short lessons in English and Chinese, diagnostic remediation, independent & delayed reviews, instant feedback, and a printable family report.',
              '3 节中英双语短课、学前诊断与定向补练、独立与延时复习、自动批改提示，以及可打印的家长学习报告。'
            )}
          </p>
          <p className="small" data-testid="non-credit-disclosure">
            {scope}{' '}
            <strong>
              {t(
                'This unit cannot make up a missing high school credit.',
                '本单元不能补修高中学分。'
              )}
            </strong>
          </p>

          {salesAvailable ? (
            <div data-testid="paid-offer-section">
              <div className="offer">
                <strong>{amount}</strong> {label}
              </div>
              <form onSubmit={handleCheckout} data-testid="checkout-form">
                <div className="ss-email-field">
                  <label htmlFor="ss-checkout-email">
                    {t(
                      'Parent email for receipt & cross-device recovery (optional)',
                      '家长邮箱，用于接收收据与跨设备找回（选填）'
                    )}
                  </label>
                  <input
                    id="ss-checkout-email"
                    type="email"
                    data-testid="checkout-email"
                    placeholder="parent@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    aria-describedby="ss-checkout-email-help"
                  />
                  <p className="small ss-email-help" id="ss-checkout-email-help" data-testid="checkout-email-help">
                    {t(
                      'Optional. If you add an email, you can use it later to recover access on another device or browser. Leave it blank to check out without one.',
                      '选填。填写邮箱后，日后可凭该邮箱在其他设备或浏览器找回学习权限；不填写也可以直接结账。'
                    )}
                  </p>
                </div>
                <div className="actions">
                  <button
                    type="submit"
                    className="primary"
                    data-testid="checkout-submit"
                    disabled={busy || checkoutBusy}
                  >
                    {checkoutBusy
                      ? t('Opening Stripe Checkout…', '正在前往 Stripe 结账…')
                      : t('Unlock non-credit self-study', '购买非学分自学单元')}{' '}
                    <span>→</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || checkoutBusy}
                    data-testid="needs-human"
                    onClick={() => setNeedsHuman(true)}
                  >
                    {t(
                      'I need teacher, advisor, enrollment or credit services',
                      '我需要教师、顾问、入学或学分服务'
                    )}
                  </button>
                </div>
                {checkoutError && (
                  <p role="alert" className="small" data-testid="checkout-error">
                    {checkoutError}
                  </p>
                )}
              </form>
            </div>
          ) : (
            <div className="ss-paused-card" data-testid="sales-paused-notice">
              <h3>
                {t(
                  'Paid self-study enrollment is currently paused',
                  '付费自学单元暂未开放购买'
                )}
              </h3>
              <p className="small">
                {t(
                  'New paid self-study purchases are not open yet. You can start our free interactive Algebra practice right now with no sign-up required.',
                  '新的付费自学购买尚未开放。您现在就可以免费体验互动代数练习，无需注册。'
                )}
              </p>
              <div className="actions">
                <a href={tryAlgebraHref} className="primary" data-testid="free-pilot-link">
                  {t('Start free Algebra practice', '开始免费代数试学')} <span>→</span>
                </a>
              </div>
            </div>
          )}

          <div className="actions" style={{ marginTop: 14 }}>
            <button type="button" data-testid="sample" className="text" onClick={() => go('report')}>
              {t('See a sample family report', '预览家长报告')}
            </button>
            <button
              type="button"
              data-testid="sample-certificate"
              className="text"
              onClick={() => go('sample-certificate')}
            >
              {t('Preview non-credit certificate', '预览英文结业证明')} →
            </button>
          </div>

          {salesAvailable ? (
            <>
              <EmailRecoveryRequest t={t} lang={lang} />
              <RestoreOrder t={t} onState={onState} busy={busy} />
              <FamilyAccess t={t} onState={onState} visitor />
            </>
          ) : (
            <details className="family restore ss-returning" data-testid="returning-access">
              <summary data-testid="returning-access-toggle">
                {t('Already have access? Recover your account', '已有学习权限？找回记录')}
              </summary>
              <p className="small">
                {t(
                  'For learners who already purchased this unit. Recover with your purchase email, an offline parent recovery code, or a learning code.',
                  '适用于已购买本单元的学习者。可通过下单邮箱、离线家长恢复码或学习码找回。'
                )}
              </p>
              <EmailRecoveryRequest t={t} lang={lang} />
              <RestoreOrder t={t} onState={onState} busy={busy} />
              <FamilyAccess t={t} onState={onState} visitor />
            </details>
          )}
        </div>

        <CostExplorer
          t={t}
          trial={() => act('trial', {}, 'stay')}
          tried={state.trialCompleted}
          busy={busy}
        />
      </section>

      <section className="syllabus">
        <h2>{t('What you’ll learn', '这门课会学什么')}</h2>
        <div className="outline">
          {course.lessons.map((lesson, i) => (
            <article key={lesson.id}>
              <span className="eyebrow">0{i + 1}</span>
              <h3>{lesson.title[lang]}</h3>
              <p>
                {[
                  t('Separate a flat fee from an hourly rate.', '分清固定费用和每小时的费用。'),
                  t(
                    'Check what you can afford without rounding up.',
                    '在预算内算出最多能租几个整小时。'
                  ),
                  t(
                    'Find when the better deal switches sides.',
                    '找出费用相同的时刻，判断何时换方案。'
                  ),
                ][i]}
              </p>
            </article>
          ))}
        </div>
        <p className="small">
          {course.rules[lang]}{' '}
          {t(
            'Passing both unlocks a verifiable non-credit completion receipt.',
            '两部分通过后可获得可查验的非学分结业证明。'
          )}
        </p>
      </section>
    </>
  );
}

export default function SelfStudyAlgebraPage({ language, toggleLanguage }) {
  const lang = language === 'zh' ? 'zh' : 'en';
  const t = (en, zh) => (lang === 'en' ? en : zh);
  const tryAlgebraHref = tryAlgebraHrefFor(lang);
  const [searchParams] = useSearchParams();
  const checkoutParam = searchParams.get('checkout');

  const [health, setHealth] = useState(null);
  const [state, setState] = useState(null);
  const [tab, setTab] = useState('course');
  const [busy, setBusy] = useState(false);
  const [reflections, setReflections] = useState({});
  const [handoffToken] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('handoff') || ''; } catch (_) { return ''; }
  });
  const [handoffPreview, setHandoffPreview] = useState(null);
  const handoffAppliedRef = useRef(false);

  useEffect(() => {
    if (!handoffToken) return;
    let active = true;
    fetchTryHandoff(handoffToken).then((data) => {
      if (active && data) setHandoffPreview(data);
    });
    return () => { active = false; };
  }, [handoffToken]);
  const [error, setError] = useState('');
  const running = useRef(false);
  const serial = useRef(0);

  const go = useCallback((next) => {
    setTab(next);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
  }, []);

  const loadAll = useCallback(async () => {
    const n = ++serial.current;
    try {
      const [h, s] = await Promise.all([
        fetchHealth().catch(() => ({ ok: false, salesEnabled: false })),
        fetchState(),
      ]);
      if (n !== serial.current) return;
      setHealth(h);
      setState(s);
      setError('');
    } catch (err) {
      if (n === serial.current) {
        setError(err?.code || 'UNAVAILABLE');
      }
    }
  }, []);

  const act = useCallback(
    async (action, payload, target = 'course') => {
      if (running.current) return;
      const writing = payload !== null && payload !== undefined;
      if (writing) {
        running.current = true;
        setBusy(true);
      }
      const n = ++serial.current;
      try {
        let result;
        if (action === 'state') {
          result = await fetchState();
        } else if (action === 'trial') {
          result = await recordTrial();
        } else {
          result = await postSelfStudyAction(action, payload || {});
        }
        if (n !== serial.current) return;
        setState(result);
        setError('');
        if (target !== 'stay') go(target);
      } catch (err) {
        if (n === serial.current) {
          setError(err?.code || 'UNAVAILABLE');
        }
      } finally {
        if (writing) {
          running.current = false;
          setBusy(false);
        }
      }
    },
    [go]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const paid = state?.status === 'active' || state?.status === 'completed';

  // Poll briefly after Stripe Checkout success redirect while webhook activates entitlement
  useEffect(() => {
    if (checkoutParam !== 'success' || paid || !state) return undefined;
    let attempts = 0;
    const timer = setInterval(async () => {
      attempts += 1;
      try {
        const fresh = await fetchState();
        setState(fresh);
        if (fresh.status === 'active' || fresh.status === 'completed' || attempts >= 6) {
          clearInterval(timer);
        }
      } catch (_) {
        if (attempts >= 6) clearInterval(timer);
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [checkoutParam, paid, state]);

  // Fail-closed: only expose purchase flow when backend explicitly reports salesEnabled === true
  const salesAvailable = Boolean(
    health?.salesEnabled === true &&
      health?.stripeConfigured !== false &&
      health?.priceConfigured !== false
  );

  const nav =
    state && !['refunded', 'moved'].includes(state.status) ? (
      <nav>
        <button
          type="button"
          aria-current={tab !== 'report' ? 'page' : undefined}
          onClick={() => go('course')}
        >
          {t('Course', '课程')}
        </button>
        <button
          type="button"
          aria-current={tab === 'report' ? 'page' : undefined}
          data-testid="report"
          onClick={() => go('report')}
        >
          {t('Family report', '家长报告')}
        </button>
      </nav>
    ) : null;

  const reflectionStorageKey = 'giis_ss_reflections:' + (state?.orderId || 'local');

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(reflectionStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          setReflections(parsed);
          return;
        }
      }
    } catch (_err) {
      // Ignore storage errors in restricted environments.
    }
    setReflections({});
  }, [reflectionStorageKey]);

  const onReflect = useCallback(
    (questionId, reason) => {
      setReflections((prev) => {
        const next = { ...prev };
        if (!reason) delete next[questionId];
        else next[questionId] = reason;
        try {
          window.sessionStorage.setItem(reflectionStorageKey, JSON.stringify(next));
        } catch (_err) {
          // Ignore storage errors.
        }
        return next;
      });
    },
    [reflectionStorageKey]
  );

  useEffect(() => {
    if (!paid || !handoffToken || handoffAppliedRef.current) return;
    handoffAppliedRef.current = true;
    applyTryHandoff(handoffToken)
      .then((nextState) => { if (nextState) setState(nextState); })
      .catch(() => {});
  }, [paid, handoffToken]);

  const sharedProps = { state, t, lang, tab, go, act, busy, reflections, onReflect };

  return (
    <SelfStudyShell language={lang} toggleLanguage={toggleLanguage} nav={nav}>
      <Helmet>
        <title>
          {lang === 'en'
            ? 'GIIS Learning · Non-Credit Practical Algebra Self-Study'
            : 'GIIS Learning · 非学分实用代数自学单元'}
        </title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      {error ? (
        <section className="paper narrow" role="alert" data-testid="self-study-error">
          <h2>{t('We couldn’t confirm the current status.', '暂时无法确认当前状态。')}</h2>
          <p>
            {t(
              'Please refresh your order and progress. If you already paid, do not purchase again.',
              '请重新读取订单和学习进度。如果您已经付款，请勿重复下单。'
            )}
          </p>
          <div className="actions">
            <button type="button" className="primary" onClick={loadAll} data-testid="retry-load">
              {t('Refresh status', '重新读取')}
            </button>
          </div>
        </section>
      ) : !state ? (
        <p role="status" data-testid="self-study-loading">
          {t('Loading…', '正在读取…')}
        </p>
      ) : state.status === 'moved' ? (
        <section className="paper narrow" data-testid="moved">
          <h1>{t('Parent access moved to another browser', '家长订单已在另一浏览器恢复')}</h1>
          <p>
            {t(
              'Continue in the browser where you restored your order, or request a new email recovery link to bring access back here. You do not need another purchase.',
              '请在找回订单的浏览器中继续，或重新发送邮箱恢复链接将权限迁回此设备，无需重新购买。'
            )}
          </p>
          <div className="actions">
            <Link className="primary" to="/self-study/recover">
              {t('Recover access by email', '通过邮箱找回')} <span>→</span>
            </Link>
          </div>
        </section>
      ) : state.status === 'refunded' ? (
        <section className="paper narrow" data-testid="refunded">
          <h1>{t('Purchase refunded', '订单已退款')}</h1>
          <p>
            {t(
              'Course access for this order has ended, and any non-credit completion receipt issued for it is no longer valid.',
              '此订单的课程权限已终止，对应的非学分结业证明也已失效。'
            )}
          </p>
          <div className="actions">
            <a className="primary" href={tryAlgebraHref}>
              {t('Continue with free Algebra practice', '继续免费代数练习')} <span>→</span>
            </a>
          </div>
        </section>
      ) : state.status === 'expired' ? (
        <section className="paper narrow" data-testid="expired">
          <h1>{t('Access window ended', '学习有效期已结束')}</h1>
          <p>
            {t(
              'The access window for this non-credit self-study purchase has expired.',
              '此非学分自学订单的有效学习期已结束。'
            )}
          </p>
          {state.entitlement?.expiresAt && (
            <p className="small">
              {t('Expired on', '到期日期')} · {formatChicagoDate(state.entitlement.expiresAt, lang)}
            </p>
          )}
          <div className="actions">
            <a className="primary" href={tryAlgebraHref}>
              {t('Open free Algebra practice', '前往免费代数练习')} <span>→</span>
            </a>
          </div>
        </section>
      ) : tab === 'sample-certificate' && !paid ? (
        <Completion {...sharedProps} sample />
      ) : tab === 'report' ? (
        <ProgressReport {...sharedProps} sample={!paid} />
      ) : paid ? (
        <div data-testid="unlocked-workspace">
          {handoffPreview && (
            <div className="ss-handoff-banner" data-testid="handoff-banner">
              <strong>
                {t(
                  `Carried over ${(handoffPreview.misconceptionIds || []).length} diagnosed misconception(s) from your free check`,
                  `已从免费试学带入 ${(handoffPreview.misconceptionIds || []).length} 个已检出错因`
                )}
              </strong>
              <p className="small" style={{ margin: '4px 0 0' }}>
                {t(
                  'Your misconceptions are pre-loaded into your review queue below — no need to redo the same diagnostic.',
                  '系统已直接把这些错因排入下方复习队列，无需重复做相同诊断题。'
                )}
              </p>
              {Array.isArray(handoffPreview.videoAnchors) && handoffPreview.videoAnchors.length > 0 && (
                <div className="ss-handoff-anchors">
                  {handoffPreview.videoAnchors.map((a) => (
                    <a key={a.misconceptionId} href={a.url} target="_blank" rel="noopener noreferrer" className="ss-video-link">
                      {lang === 'zh' ? (a.label?.zh || a.title) : (a.label?.en || a.title)} ↗
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
          <UnitRoadmap lang={lang} t={t} />
          <ReviewQueueCard lang={lang} t={t} onStateChange={setState} />
          {checkoutParam === 'success' && (
            <div className="ss-banner ss-banner-success" role="status" data-testid="checkout-success-banner">
              <strong>
                {t(
                  'Payment confirmed — welcome to Practical Algebra!',
                  '付款已确认 — 欢迎开始实用代数自学！'
                )}
              </strong>
              <p className="small">
                {t(
                  'Your non-credit self-study unit is unlocked. Progress is saved automatically to your session.',
                  '您的非学分自学单元已解锁，学习进度将自动保存。'
                )}
              </p>
            </div>
          )}

          {state.entitlement?.expiresAt && (
            <p className="small" style={{ marginTop: 0, marginBottom: 16 }} data-testid="entitlement-window">
              {t('Active access through', '有效学习期至')}{' '}
              <strong>{formatChicagoDate(state.entitlement.expiresAt, lang)}</strong>
            </p>
          )}

          {['diagnostic', 'diagnostic-start', 'independent-check', 'delayed-review', 'weekly-review'].includes(
            tab
          ) ? (
            <Diagnostic {...sharedProps} />
          ) : (
            <Learning {...sharedProps} />
          )}

          {!state.isLearnerAlias && (
            <>
              <div className="tools">
                <FamilyAccess t={t} onState={setState} />
              </div>
              <RecoveryCard t={t} state={state} onRefresh={() => act('state', null, 'stay')} busy={busy} />
              <EmailRecoveryRequest t={t} lang={lang} compact />
            </>
          )}
        </div>
      ) : (
        <Landing
          key={state.orderId || 'visitor'}
          state={state}
          salesAvailable={salesAvailable}
          t={t}
          lang={lang}
          go={go}
          act={act}
          busy={busy}
          onState={setState}
          checkoutStatus={checkoutParam}
          onRefresh={loadAll}
        />
      )}
    </SelfStudyShell>
  );
}
