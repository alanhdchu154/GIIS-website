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
});
