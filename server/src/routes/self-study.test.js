const http = require('http');
const express = require('express');
const cookieParser = require('cookie-parser');

const { createSelfStudyRouter } = require('./self-study');
const { PRODUCT_LINE, SESSION_COOKIE_NAME, generateSessionToken } = require('../selfStudy/config');

function startTestServer(router) {
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api/self-study', router);
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

function requestJson(baseUrl, method, path, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      `${baseUrl}${path}`,
      {
        method,
        headers: {
          ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(raw); } catch (_) { json = raw; }
          resolve({ status: res.statusCode, headers: res.headers, body: json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('Self-Study HTTP routes: fail-closed kill switch, one-time checkout, and email recovery', () => {
  test('SELF_STUDY_SALES_ENABLED is fail-closed (unset or "0" returns 503 and never calls Stripe) while recovery stays online', async () => {
    const stripeMock = { checkout: { sessions: { create: jest.fn() } } };
    const mailerMock = { sendSelfStudyRecoveryEmail: jest.fn(async () => ({ ok: true })) };
    const storeMock = {
      getState: jest.fn(async () => ({ status: 'active', orderId: 'ord_1' })),
      startEmailRecovery: jest.fn(async () => ({
        sent: true,
        email: 'parent@example.com',
        rawToken: 'a'.repeat(64),
        orderId: 'ord_1',
        expiresMinutes: 15,
      })),
      confirmEmailRecovery: jest.fn(async () => ({ status: 'active', orderId: 'ord_1' })),
      verifyReceipt: jest.fn(async () => ({ valid: true, nonCredit: true, receiptCode: 'GIIS-NC-1234' })),
    };
    const dbMock = { $queryRaw: jest.fn(async () => [{ ok: 1 }]) };

    const router = createSelfStudyRouter({
      store: storeMock,
      db: dbMock,
      stripeClient: stripeMock,
      mailerClient: mailerMock,
      env: { SELF_STUDY_SALES_ENABLED: '0', STRIPE_PRICE_SELF_STUDY_ALGEBRA_I: 'price_test_1' },
    });
    const { server, baseUrl } = await startTestServer(router);
    try {
      const health = await requestJson(baseUrl, 'GET', '/api/self-study/health');
      expect(health.status).toBe(200);
      expect(health.body.salesEnabled).toBe(false);
      expect(health.body.dbOk).toBe(true);

      const checkout = await requestJson(baseUrl, 'POST', '/api/self-study/checkout', {
        body: { serviceIntent: 'self-study' },
      });
      expect(checkout.status).toBe(503);
      expect(checkout.body.code).toBe('SELF_STUDY_SALES_PAUSED');
      expect(stripeMock.checkout.sessions.create).not.toHaveBeenCalled();

      // Recovery & existing paid state & receipt verification remain 100% online
      const state = await requestJson(baseUrl, 'GET', '/api/self-study/state');
      expect(state.status).toBe(200);
      expect(state.body.status).toBe('active');

      const recStart = await requestJson(baseUrl, 'POST', '/api/self-study/recovery/start', {
        body: { email: 'parent@example.com', lang: 'zh' },
      });
      expect(recStart.status).toBe(200);
      expect(recStart.body.ok).toBe(true);
      expect(mailerMock.sendSelfStudyRecoveryEmail).toHaveBeenCalledTimes(1);
      expect(mailerMock.sendSelfStudyRecoveryEmail.mock.calls[0][0].verifyUrl).toContain(`/self-study/recover?token=${'a'.repeat(64)}`);

      const recConfirm = await requestJson(baseUrl, 'POST', '/api/self-study/recovery/confirm', {
        body: { token: 'a'.repeat(64) },
      });
      expect(recConfirm.status).toBe(200);
      const setCookie = (recConfirm.headers['set-cookie'] || []).join('; ');
      expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('Path=/api/self-study');

      const verify = await requestJson(baseUrl, 'GET', '/api/self-study/verify/GIIS-NC-1234');
      expect(verify.status).toBe(200);
      expect(verify.body.nonCredit).toBe(true);
    } finally {
      server.close();
    }
  });

  test('when SELF_STUDY_SALES_ENABLED="1", checkout stamps product_line and orderId on BOTH session.metadata and payment_intent_data.metadata', async () => {
    const stripeMock = {
      checkout: {
        sessions: {
          create: jest.fn(async () => ({ id: 'cs_live_test_1', url: 'https://checkout.stripe.com/c/pay/cs_live_test_1' })),
        },
      },
    };
    const storeMock = {
      createOrReusePendingOrder: jest.fn(async () => ({ id: 'ord_checkout_99', status: 'pending' })),
      saveCheckoutSessionId: jest.fn(async () => ({})),
    };
    const router = createSelfStudyRouter({
      store: storeMock,
      db: { $queryRaw: async () => [1] },
      stripeClient: stripeMock,
      env: {
        SELF_STUDY_SALES_ENABLED: '1',
        STRIPE_PRICE_SELF_STUDY_ALGEBRA_I: 'price_alg1_one_time',
        FRONTEND_URL: 'https://genesisideas.school',
      },
    });
    const { server, baseUrl } = await startTestServer(router);
    try {
      const wrongIntent = await requestJson(baseUrl, 'POST', '/api/self-study/checkout', {
        body: { serviceIntent: 'full-time-tuition' },
      });
      expect(wrongIntent.status).toBe(409);
      expect(wrongIntent.body.code).toBe('SELF_STUDY_ONLY');

      const token = generateSessionToken();
      const ok = await requestJson(baseUrl, 'POST', '/api/self-study/checkout', {
        headers: { 'x-study-session': token },
        body: { serviceIntent: 'self-study', email: 'Parent@Example.com' },
      });
      expect(ok.status).toBe(200);
      expect(ok.body).toEqual({
        url: 'https://checkout.stripe.com/c/pay/cs_live_test_1',
        orderId: 'ord_checkout_99',
        sessionId: 'cs_live_test_1',
      });

      expect(stripeMock.checkout.sessions.create).toHaveBeenCalledTimes(1);
      const [params] = stripeMock.checkout.sessions.create.mock.calls[0];
      expect(params.mode).toBe('payment');
      expect(params.line_items).toEqual([{ price: 'price_alg1_one_time', quantity: 1 }]);
      expect(params.metadata).toMatchObject({
        product_line: PRODUCT_LINE,
        self_study_order_id: 'ord_checkout_99',
      });
      expect(params.payment_intent_data.metadata).toMatchObject({
        product_line: PRODUCT_LINE,
        self_study_order_id: 'ord_checkout_99',
      });
      expect(storeMock.saveCheckoutSessionId).toHaveBeenCalledWith('ord_checkout_99', 'cs_live_test_1');
    } finally {
      server.close();
    }
  });
});
