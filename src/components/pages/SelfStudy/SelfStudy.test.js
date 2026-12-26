import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SelfStudyAlgebraPage from './SelfStudyAlgebraPage';
import SelfStudyRecoverPage from './SelfStudyRecoverPage';
import SelfStudyVerifyPage from './SelfStudyVerifyPage';
import * as selfStudyApi from './selfStudyApi';

const SAMPLE_COURSE = {
  id: 'practical-algebra-unit-1',
  title: { en: 'Which plan costs less?', zh: '哪种方案更省钱？' },
  rules: {
    en: 'Pass both activities at 80% or higher.',
    zh: '两项测验均达到 80% 及以上即为通过。',
  },
  lessons: [
    {
      id: 'l1',
      title: { en: 'Flat fee vs. hourly rate', zh: '固定费用与按小时计费' },
      body: { en: 'Separate the fixed fee from the variable rate.', zh: '先分清固定费与变动单价。' },
      example: { en: '$10 + $3 × 4 = $22', zh: '10 + 3 × 4 = 22 美元' },
      check: { en: 'What is $10 + $3 × 5?', zh: '10 + 3 × 5 是多少？' },
      reveal: { en: '$25', zh: '25 美元' },
    },
    {
      id: 'l2',
      title: { en: 'Staying inside a budget', zh: '在预算内计算整小时' },
      body: { en: 'Never round up past your budget.', zh: '不要超出预算向上取整。' },
      example: { en: 'With $20, at most 3 hours.', zh: '20 美元最多租 3 小时。' },
      check: { en: 'Try with $25.', zh: '试试 25 美元。' },
      reveal: { en: 'At most 5 hours.', zh: '最多 5 小时。' },
    },
    {
      id: 'l3',
      title: { en: 'Finding the break-even point', zh: '找出费用相同的临界点' },
      body: { en: 'Set both expressions equal.', zh: '让两个费用表达式相等。' },
      example: { en: 'Equal at 6 rides.', zh: '6 次时相等。' },
      check: { en: 'Check at 7 rides.', zh: '看看 7 次。' },
      reveal: { en: 'The pass saves $1.', zh: '月票省 1 美元。' },
    },
  ],
  assignment: [],
  exam: [],
};

function makeVisitorState(overrides = {}) {
  return {
    mode: 'production',
    offer: {
      sku: 'self-study-algebra-u1',
      title: 'Practical Algebra Unit 1',
      currency: 'usd',
      amountCents: 2900,
      accessDays: 90,
    },
    course: {
      ...SAMPLE_COURSE,
      lessons: SAMPLE_COURSE.lessons.map(({ id, title }) => ({ id, title })),
    },
    trialCompleted: false,
    isLearnerAlias: false,
    status: 'visitor',
    orderId: null,
    entitlement: null,
    completedLessons: [],
    assignment: null,
    exam: null,
    grade: null,
    certificate: null,
    ...overrides,
  };
}

function makeActiveState(overrides = {}) {
  return {
    mode: 'production',
    offer: {
      sku: 'self-study-algebra-u1',
      title: 'Practical Algebra Unit 1',
      currency: 'usd',
      amountCents: 2900,
      accessDays: 90,
    },
    course: SAMPLE_COURSE,
    trialCompleted: true,
    isLearnerAlias: false,
    status: 'active',
    orderId: 'ord_test_123',
    entitlement: {
      status: 'active',
      expiresAt: '2027-03-25T15:00:00.000Z',
      revokedReason: '',
    },
    completedLessons: [],
    assignment: null,
    exam: null,
    grade: null,
    hasRecoveryCard: false,
    parentChannelBound: true,
    diagnostic: {
      questions: [
        {
          id: 'd1',
          prompt: { en: 'Which part is paid once?', zh: '哪一部分只付一次？' },
          options: [
            { id: 'a', label: '$12 flat fee' },
            { id: 'b', label: '$2 per hour' },
          ],
        },
      ],
      result: null,
    },
    remediation: null,
    independentCheck: null,
    delayedReview: null,
    weeklyReview: null,
    certificate: null,
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

function renderRoute(initialEntry, { language = 'en', toggleLanguage = jest.fn() } = {}) {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/self-study/algebra"
            element={<SelfStudyAlgebraPage language={language} toggleLanguage={toggleLanguage} />}
          />
          <Route
            path="/self-study/recover"
            element={<SelfStudyRecoverPage language={language} toggleLanguage={toggleLanguage} />}
          />
          <Route
            path="/self-study/verify/:code"
            element={<SelfStudyVerifyPage language={language} toggleLanguage={toggleLanguage} />}
          />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>
  );
}

describe('Self-Study paid frontend', () => {
  const originalFetch = global.fetch;
  let redirectSpy;

  beforeEach(() => {
    redirectSpy = jest.spyOn(selfStudyApi, 'redirectToCheckoutUrl').mockImplementation(() => {});
    window.scrollTo = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('fail-closed: hides checkout CTA when salesEnabled is false and links to /try/algebra/', async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({
          ok: true,
          salesEnabled: false,
          sku: 'self-study-algebra-u1',
          stripeConfigured: true,
          priceConfigured: true,
          mailerConfigured: true,
          dbOk: true,
        });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState());
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/algebra', { language: 'en' });

    expect(await screen.findByTestId('sales-paused-notice')).toBeInTheDocument();
    expect(screen.queryByTestId('paid-offer-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('checkout-submit')).not.toBeInTheDocument();
    expect(screen.getByTestId('free-pilot-link')).toHaveAttribute('href', '/try/algebra/#try-en');
    // Returning-learner recovery stays available, collapsed behind one disclosure while sales are paused
    const returning = screen.getByTestId('returning-access');
    expect(returning).not.toHaveAttribute('open');
    expect(screen.getByTestId('returning-access-toggle')).toHaveTextContent(
      'Already have access? Recover your account'
    );
    // Existing buyers can still access email recovery and offline recovery
    expect(screen.getByTestId('email-recovery-details')).toBeInTheDocument();
    expect(screen.getByTestId('restore-order')).toBeInTheDocument();
    expect(screen.getByTestId('learner-redeem')).toBeInTheDocument();
    // Always sends credentials: 'include' for HttpOnly giis_ss_session cookie
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/self-study/state'),
      expect.objectContaining({ credentials: 'include', cache: 'no-store' })
    );
  });

  test('fail-closed: hides checkout CTA when /health fails or reports priceConfigured=false', async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({
          ok: true,
          salesEnabled: true,
          stripeConfigured: true,
          priceConfigured: false,
        });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState());
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/algebra', { language: 'zh' });

    expect(await screen.findByTestId('sales-paused-notice')).toBeInTheDocument();
    expect(screen.getByText(/付费自学单元暂未开放购买/)).toBeInTheDocument();
    expect(screen.queryByTestId('checkout-submit')).not.toBeInTheDocument();
  });

  test('salesEnabled=true: renders non-credit offer and starts Stripe Checkout with serviceIntent=self-study', async () => {
    global.fetch = jest.fn((url, opts) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({
          ok: true,
          salesEnabled: true,
          stripeConfigured: true,
          priceConfigured: true,
        });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState());
      }
      if (url.endsWith('/api/self-study/checkout') && opts.method === 'POST') {
        expect(JSON.parse(opts.body)).toEqual({
          serviceIntent: 'self-study',
          email: 'parent@example.com',
        });
        expect(opts.credentials).toBe('include');
        return jsonResponse({
          url: 'https://checkout.stripe.com/c/pay/cs_test_123',
          orderId: 'ord_pending_1',
          sessionId: 'cs_test_123',
        });
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/algebra', { language: 'en' });

    expect(await screen.findByTestId('paid-offer-section')).toBeInTheDocument();
    expect(screen.getByTestId('non-credit-disclosure')).toHaveTextContent(/Non-accredited, non-credit/i);
    expect(screen.getByText('US$29')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('checkout-email'), {
      target: { value: 'parent@example.com' },
    });
    fireEvent.click(screen.getByTestId('checkout-submit'));

    await waitFor(() =>
      expect(redirectSpy).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_123')
    );
  });

  test('salesEnabled=true: shows inline error when checkout returns 503 SELF_STUDY_SALES_PAUSED', async () => {
    global.fetch = jest.fn((url, opts) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: true, salesEnabled: true, stripeConfigured: true, priceConfigured: true });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState());
      }
      if (url.endsWith('/api/self-study/checkout') && opts.method === 'POST') {
        return jsonResponse({ error: 'Paused', code: 'SELF_STUDY_SALES_PAUSED' }, 503);
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/algebra', { language: 'en' });
    fireEvent.click(await screen.findByTestId('checkout-submit'));

    expect(await screen.findByTestId('checkout-error')).toHaveTextContent(/currently paused/i);
    expect(redirectSpy).not.toHaveBeenCalled();
  });

  test('handles Stripe Checkout cancelled and pending success return states', async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: true, salesEnabled: true, stripeConfigured: true, priceConfigured: true });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState({ status: 'pending', orderId: 'ord_pending_1' }));
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    const { unmount } = renderRoute('/self-study/algebra?checkout=cancelled');
    expect(await screen.findByTestId('checkout-cancelled-banner')).toBeInTheDocument();
    unmount();

    renderRoute('/self-study/algebra?checkout=success&session_id=cs_test_123');
    expect(await screen.findByTestId('checkout-pending-banner')).toBeInTheDocument();
  });

  test('cross-device email recovery: requests magic link on /self-study/recover', async () => {
    global.fetch = jest.fn((url, opts) => {
      if (url.endsWith('/api/self-study/recovery/start') && opts.method === 'POST') {
        expect(JSON.parse(opts.body)).toEqual({ email: 'family@example.com', lang: 'en' });
        expect(opts.credentials).toBe('include');
        return jsonResponse({ ok: true, message: 'If an active self-study purchase matches this email, a recovery link has been sent.' });
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/recover', { language: 'en' });
    expect(screen.getByTestId('recovery-idle')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('recovery-email-input'), {
      target: { value: 'family@example.com' },
    });
    fireEvent.click(screen.getByTestId('send-recovery-link'));

    expect(await screen.findByTestId('email-recovery-sent')).toBeInTheDocument();
  });

  test('cross-device email recovery: consumes valid ?token= and confirms session', async () => {
    const rawToken = 'a'.repeat(64);
    global.fetch = jest.fn((url, opts) => {
      if (url.endsWith('/api/self-study/recovery/confirm') && opts.method === 'POST') {
        expect(JSON.parse(opts.body)).toEqual({ token: rawToken });
        expect(opts.credentials).toBe('include');
        return jsonResponse(makeActiveState());
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/recover?token=' + rawToken, { language: 'en' });

    expect(await screen.findByTestId('recovery-success')).toBeInTheDocument();
    expect(screen.getByTestId('enter-recovered-course')).toHaveAttribute('href', '/self-study/algebra');
  });

  test('cross-device email recovery: handles expired/used token with clear error and retry form', async () => {
    const rawToken = 'b'.repeat(64);
    global.fetch = jest.fn((url, opts) => {
      if (url.endsWith('/api/self-study/recovery/confirm') && opts.method === 'POST') {
        return jsonResponse({ error: 'Expired', code: 'RECOVERY_TOKEN_EXPIRED' }, 410);
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/recover?token=' + rawToken, { language: 'en' });

    const errorEl = await screen.findByTestId('recovery-error');
    expect(errorEl).toHaveAttribute('data-error-code', 'RECOVERY_TOKEN_EXPIRED');
    expect(errorEl).toHaveTextContent(/15 minutes/i);
    expect(screen.getByTestId('email-recovery-form')).toBeInTheDocument();
  });

  test('unlocked learner state: completes lesson, creates learner handoff code, and issues offline recovery card', async () => {
    let activeState = makeActiveState();
    global.fetch = jest.fn((url, opts) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: true, salesEnabled: false, stripeConfigured: true, priceConfigured: true });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(activeState);
      }
      if (url.endsWith('/api/self-study/lesson') && opts.method === 'POST') {
        expect(JSON.parse(opts.body)).toEqual({ lessonId: 'l1' });
        activeState = makeActiveState({ completedLessons: ['l1'] });
        return jsonResponse(activeState);
      }
      if (url.endsWith('/api/self-study/handoff') && opts.method === 'POST') {
        return jsonResponse({
          code: 'GIIS-L-7K9M',
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        });
      }
      if (url.endsWith('/api/self-study/recovery-card') && opts.method === 'POST') {
        activeState = makeActiveState({ completedLessons: ['l1'], hasRecoveryCard: true });
        return jsonResponse({ code: 'GIIS-P-1234-5678' });
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/algebra?checkout=success', { language: 'en' });

    expect(await screen.findByTestId('unlocked-workspace')).toBeInTheDocument();
    expect(screen.getByTestId('checkout-success-banner')).toBeInTheDocument();
    expect(screen.getByTestId('entitlement-window')).toBeInTheDocument();

    // Complete lesson 1
    fireEvent.click(screen.getByTestId('finish-lesson'));
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/self-study/lesson'),
        expect.objectContaining({ method: 'POST' })
      )
    );

    // Issue learner handoff code
    fireEvent.click(screen.getByTestId('create-handoff'));
    expect(await screen.findByTestId('handoff-code')).toHaveTextContent('GIIS-L-7K9M');

    // Issue offline recovery card
    fireEvent.click(screen.getByTestId('create-card'));
    expect(await screen.findByTestId('parent-code')).toHaveValue('GIIS-P-1234-5678');
  });

  test('verify receipt page renders valid non-credit receipt and handles 404 invalid receipt', async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/verify/GIIS-NC-VALID1')) {
        return jsonResponse({
          valid: true,
          nonCredit: true,
          receiptCode: 'GIIS-NC-VALID1',
          courseId: 'practical-algebra-unit-1',
          sku: 'self-study-algebra-u1',
          score: 92,
          issuedAt: '2026-12-25T16:00:00.000Z',
        });
      }
      if (url.endsWith('/api/self-study/verify/GIIS-NC-MISSING')) {
        return jsonResponse({ error: 'Receipt not found', code: 'RECEIPT_NOT_FOUND' }, 404);
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    const { unmount } = renderRoute('/self-study/verify/GIIS-NC-VALID1', { language: 'en' });
    expect(await screen.findByTestId('valid')).toHaveTextContent(/Valid non-credit completion receipt/i);
    expect(screen.getByText(/92%/)).toBeInTheDocument();
    unmount();

    renderRoute('/self-study/verify/GIIS-NC-MISSING', { language: 'en' });
    expect(await screen.findByTestId('invalid')).toBeInTheDocument();
  });

  test('shows human-service boundary screen and non-active order states (moved, refunded, expired)', async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: true, salesEnabled: true, stripeConfigured: true, priceConfigured: true });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState());
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    const { unmount } = renderRoute('/self-study/algebra', { language: 'en' });
    fireEvent.click(await screen.findByTestId('needs-human'));
    expect(screen.getByTestId('human-service-unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('self-study-options'));
    expect(screen.getByTestId('paid-offer-section')).toBeInTheDocument();
    unmount();

    for (const status of ['moved', 'refunded', 'expired']) {
      global.fetch = jest.fn((url) => {
        if (url.endsWith('/api/self-study/health')) {
          return jsonResponse({ ok: true, salesEnabled: false, stripeConfigured: true, priceConfigured: true });
        }
        if (url.endsWith('/api/self-study/state')) {
          return jsonResponse(makeVisitorState({ status }));
        }
        throw new Error('Unexpected fetch: ' + url);
      });
      const r = renderRoute('/self-study/algebra', { language: 'en' });
      expect(await screen.findByTestId(status)).toBeInTheDocument();
      r.unmount();
    }
  });

  test('renders error state with retry button when /state fails', async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: false, salesEnabled: false });
      }
      return Promise.reject(new Error('Network down'));
    });

    renderRoute('/self-study/algebra', { language: 'en' });
    expect(await screen.findByTestId('self-study-error')).toBeInTheDocument();
    expect(screen.getByTestId('retry-load')).toBeInTheDocument();
  });

  test('paused landing: returning-learner disclosure expands to email, offline code, and learning code recovery', async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: true, salesEnabled: false, stripeConfigured: true, priceConfigured: true });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState());
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/algebra', { language: 'zh' });

    const disclosure = await screen.findByTestId('returning-access');
    expect(disclosure).not.toHaveAttribute('open');
    expect(screen.getByTestId('returning-access-toggle')).toHaveTextContent('已有学习权限？找回记录');
    expect(screen.getByTestId('free-pilot-link')).toHaveAttribute('href', '/try/algebra/#try-zh');

    fireEvent.click(screen.getByTestId('returning-access-toggle'));
    expect(disclosure).toHaveAttribute('open');
    expect(disclosure).toContainElement(screen.getByTestId('email-recovery-details'));
    expect(disclosure).toContainElement(screen.getByTestId('restore-order'));
    expect(disclosure).toContainElement(screen.getByTestId('learner-redeem'));
  });

  test('sales open: checkout email stays optional and explains email-based recovery', async () => {
    global.fetch = jest.fn((url, opts) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: true, salesEnabled: true, stripeConfigured: true, priceConfigured: true });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState());
      }
      if (url.endsWith('/api/self-study/checkout') && opts.method === 'POST') {
        expect(JSON.parse(opts.body)).toEqual({ serviceIntent: 'self-study' });
        return jsonResponse({ url: 'https://checkout.stripe.com/c/pay/cs_test_noemail' });
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/algebra', { language: 'en' });

    const email = await screen.findByTestId('checkout-email');
    expect(email).not.toBeRequired();
    expect(email).toHaveAttribute('aria-describedby', 'ss-checkout-email-help');
    expect(screen.getByTestId('checkout-email-help')).toHaveTextContent(/recover access on another device/i);
    // Sales open: recovery tools are shown directly, not behind the paused-state disclosure
    expect(screen.queryByTestId('returning-access')).not.toBeInTheDocument();
    expect(screen.getByTestId('email-recovery-details')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('checkout-submit'));
    await waitFor(() =>
      expect(redirectSpy).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_noemail')
    );
  });

  test('refunded and expired states link back to free practice in the current UI language', async () => {
    for (const [status, language, href] of [
      ['refunded', 'en', '/try/algebra/#try-en'],
      ['expired', 'en', '/try/algebra/#try-en'],
      ['refunded', 'zh', '/try/algebra/#try-zh'],
      ['expired', 'zh', '/try/algebra/#try-zh'],
    ]) {
      global.fetch = jest.fn((url) => {
        if (url.endsWith('/api/self-study/health')) {
          return jsonResponse({ ok: true, salesEnabled: false, stripeConfigured: true, priceConfigured: true });
        }
        if (url.endsWith('/api/self-study/state')) {
          return jsonResponse(makeVisitorState({ status }));
        }
        throw new Error('Unexpected fetch: ' + url);
      });
      const r = renderRoute('/self-study/algebra', { language });
      const section = await screen.findByTestId(status);
      expect(section.querySelector('a.primary')).toHaveAttribute('href', href);
      r.unmount();
    }
  });

  test('Misconception Layers 1-3: diagnostic breakdown, 3-step chain, reflection pills, and Parent Misconception Map (EN & ZH)', async () => {
    window.sessionStorage.clear();
    const sharedMisconception = {
      misconceptionId: 'alg1_fixed_fee_multiplied',
      subject: 'algebra-1',
      skillId: 1,
      bilingualLabel: {
        en: 'One-time fee multiplied by quantity',
        zh: '把一次性固定费也乘上了数量',
      },
      distractorRule: 'Charges the flat fee on every unit.',
      pinpointExplanation: {
        en: 'This treats the one-time fee as if it repeated for every unit.',
        zh: '这会把一次性固定费按每个单位重复收取。',
      },
      stepBroken: 'write_rule',
      stepsIntact: ['read_quantities'],
      microCheck: {
        prompt: {
          en: 'With a $9 order fee plus $2 per poster, how many times do you pay $9 for 4 posters?',
          zh: '每单收 9 美元固定费、每张海报 2 美元，买 4 张海报时 9 美元要付几次？',
        },
        expected: {
          en: 'Once ($9 + $2 × 4 = $17).',
          zh: '只付 1 次（9 + 2 × 4 = 17 美元）。',
        },
      },
    };

    const diagResult = {
      version: 'linear-cost-v1',
      route: 'separate-fees',
      next: {
        title: { en: 'Separate the fixed fee from the rate', zh: '分开固定费用与费率' },
        reason: {
          en: 'The fee or expression response suggests practising which part of the total grows with quantity.',
          zh: '费用或列式这题显示，可以先练总价中哪一部分会随数量增加。',
        },
        exercise: {
          en: 'Printing starts at $9, plus $2 per poster.',
          zh: '印刷先收 9 美元，每张再收 2 美元。',
        },
      },
      items: [
        {
          questionId: 'arithmetic',
          prompt: { en: 'Calculate 5 + 3 × 2.', zh: '计算 5 + 3 × 2。' },
          step: 'compute',
          selectedOptionId: 'b',
          selectedLabel: { en: '11', zh: '11' },
          correctOptionId: 'b',
          correctLabel: { en: '11', zh: '11' },
          correct: true,
          misconception: null,
        },
        {
          questionId: 'reading',
          prompt: { en: 'How long does Lee skate?', zh: 'Lee 滑了几个小时？' },
          step: 'read_quantities',
          selectedOptionId: 'c',
          selectedLabel: { en: '2', zh: '2' },
          correctOptionId: 'c',
          correctLabel: { en: '2', zh: '2' },
          correct: true,
          misconception: null,
        },
        {
          questionId: 'rate',
          prompt: { en: 'Which part of the total grows when you add tickets?', zh: '买更多张票时，总价中的哪一部分会增加？' },
          step: 'write_rule',
          selectedOptionId: 'c',
          selectedLabel: { en: 'Both parts', zh: '两部分都会增加' },
          correctOptionId: 'b',
          correctLabel: { en: 'The subtotal for all tickets', zh: '所有票的票价小计' },
          correct: false,
          misconception: {
            ...sharedMisconception,
            pinpointExplanation: {
              en: 'Choosing “both parts” treats the one-time $7 booking fee as if it repeated for every ticket.',
              zh: '选“两部分都会增加”等于把一次性的 7 美元订票费也按每张票重复计算了。',
            },
          },
        },
        {
          questionId: 'expression',
          prompt: { en: 'Which expression gives the total cost for h hours?', zh: '哪个式子表示滑 h 小时的总费用？' },
          step: 'write_rule',
          selectedOptionId: 'c',
          selectedLabel: { en: '11h', zh: '11h' },
          correctOptionId: 'a',
          correctLabel: { en: '8 + 3h', zh: '8 + 3h' },
          correct: false,
          misconception: {
            ...sharedMisconception,
            pinpointExplanation: {
              en: '11h adds $8 + $3 first and multiplies both by h, charging the $8 entry fee every hour.',
              zh: '11h 把 8 + 3 合在一起乘以 h，等于每小时都重复收一次 8 美元入场费。',
            },
          },
        },
      ],
      misconceptionSummary: {
        totalItems: 4,
        correctCount: 2,
        missedCount: 2,
        intactSteps: ['read_quantities', 'compute'],
        brokenSteps: ['write_rule'],
        strengths: [],
        groupedMisconceptions: [],
      },
    };

    const activeState = makeActiveState({
      diagnostic: {
        questions: [],
        result: diagResult,
      },
    });

    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: true, salesEnabled: false, stripeConfigured: true, priceConfigured: true });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(activeState);
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    const enView = renderRoute('/self-study/algebra', { language: 'en' });

    // Open diagnostic result view
    fireEvent.click(await screen.findByTestId('open-diagnostic'));
    expect(await screen.findByTestId('diagnostic-misconception-breakdown')).toBeInTheDocument();

    // Layer 1: pinpoint feedback & 1-step microCheck on missed items
    expect(screen.getByTestId('pinpoint-rate')).toHaveTextContent("one-time $7 booking fee");
    expect(screen.getByTestId('pinpoint-expression')).toHaveTextContent("11h adds $8 + $3");
    expect(screen.getByTestId('microcheck-rate')).toHaveTextContent("how many times do you pay $9");

    // Layer 2: 3-step chain marks read_quantities intact (✓) and write_rule broken (✕)
    const chains = screen.getAllByTestId('step-checkpoint-chain');
    expect(chains.length).toBeGreaterThanOrEqual(2);
    expect(chains[0].querySelector('[data-step-id="read_quantities"]')).toHaveAttribute('data-step-status', 'intact');
    expect(chains[0].querySelector('[data-step-id="write_rule"]')).toHaveAttribute('data-step-status', 'broken');

    // Open Family Report before tagging any slip -> both missed items group under 1 root misconception
    fireEvent.click(screen.getByTestId('report'));
    const parentMap = await screen.findByTestId('parent-misconception-map');
    expect(parentMap).toBeInTheDocument();
    expect(screen.getByTestId('misconception-map-strengths')).toHaveTextContent("2 / 4");
    const groupCard = screen.getByTestId('misconception-group-alg1_fixed_fee_multiplied');
    expect(groupCard).toHaveTextContent(/2 questions share this root cause/i);
    expect(screen.queryByTestId('misconception-map-slips')).not.toBeInTheDocument();

    // Layer 3: tap "Arithmetic slip" on 'expression' -> separates it into slips box, leaving 'rate' in concept gap
    fireEvent.click(screen.getByTestId('reflect-expression-slip'));
    expect(screen.getByTestId('misconception-map-slips')).toBeInTheDocument();
    expect(screen.getByTestId('slip-item-expression')).toHaveTextContent(/Arithmetic slip/i);
    expect(screen.getByTestId('misconception-group-alg1_fixed_fee_multiplied')).toHaveTextContent(/1 question/i);

    // Re-render in ZH and verify full bilingual parity + sessionStorage persistence of reflections
    enView.unmount();
    renderRoute('/self-study/algebra', { language: 'zh' });
    fireEvent.click(await screen.findByTestId('report'));
    await screen.findByTestId('parent-misconception-map');
    expect(screen.getByTestId('parent-misconception-map')).toHaveTextContent(/错因地图/);
    expect(screen.getByTestId('misconception-map-strengths')).toHaveTextContent(/学生已经做对的部分/);
    expect(screen.getByTestId('misconception-group-alg1_fixed_fee_multiplied')).toHaveTextContent(/把一次性固定费也乘上了数量/);
    expect(screen.getByTestId('misconception-map-slips')).toHaveTextContent(/算错粗心/);
  });

  test('fail-closed: salesEnabled=false still hides purchase CTAs with misconception upgrade in place', async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith('/api/self-study/health')) {
        return jsonResponse({ ok: true, salesEnabled: false, stripeConfigured: true, priceConfigured: true });
      }
      if (url.endsWith('/api/self-study/state')) {
        return jsonResponse(makeVisitorState());
      }
      throw new Error('Unexpected fetch: ' + url);
    });

    renderRoute('/self-study/algebra', { language: 'en' });
    expect(await screen.findByTestId('sales-paused-notice')).toBeInTheDocument();
    expect(screen.queryByTestId('checkout-submit')).not.toBeInTheDocument();
  });
});
