const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const cookieParser = require('cookie-parser');

const { createSelfStudyRouter } = require('./self-study');
const { SESSION_COOKIE_NAME } = require('../selfStudy/config');

function startServer(router) {
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api/self-study', router);
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ error: err.message, code: err.code || 'ERROR' });
  });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function reqJson(baseUrl, method, urlPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      `${baseUrl}${urlPath}`,
      {
        method,
        headers: payload
          ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }
          : {},
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => { raw += c; });
        res.on('end', () => {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(raw) });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('Self-Study frontend <-> backend contract', () => {
  test('backend checkout and recovery URLs match declared React routes and Netlify _redirects', async () => {
    const repoRoot = path.resolve(__dirname, '../../..');
    const appJs = fs.readFileSync(path.join(repoRoot, 'src/App.js'), 'utf8');
    const redirects = fs.readFileSync(path.join(repoRoot, 'public/_redirects'), 'utf8');
    const headers = fs.readFileSync(path.join(repoRoot, 'public/_headers'), 'utf8');

    for (const route of ['/self-study/algebra', '/self-study/recover', '/self-study/verify/:code']) {
      expect(appJs).toContain(`path="${route}"`);
      expect(redirects).toContain(`${route}  /_entries/private.html  200`);
    }
    expect(headers).toMatch(/\/self-study\/\*[\s\S]*X-Robots-Tag:\s*noindex/);

    let capturedStripeSessionArgs = null;
    let capturedEmailArgs = null;

    const stripeMock = {
      checkout: {
        sessions: {
          create: jest.fn(async (args) => {
            capturedStripeSessionArgs = args;
            return { id: 'cs_contract_1', url: 'https://checkout.stripe.com/c/pay/cs_contract_1' };
          }),
        },
      },
    };
    const mailerMock = {
      sendSelfStudyRecoveryEmail: jest.fn(async (args) => {
        capturedEmailArgs = args;
        return { ok: true };
      }),
    };
    const storeMock = {
      getState: jest.fn(async () => ({ mode: 'production', status: 'visitor', orderId: null })),
      createOrReusePendingOrder: jest.fn(async () => ({ id: 'ord_contract_1' })),
      saveCheckoutSessionId: jest.fn(async () => {}),
      createHandoff: jest.fn(async () => ({ code: 'GIIS-L-ABCD', expiresAt: '2026-12-25T16:15:00.000Z' })),
      issueRecoveryCard: jest.fn(async () => ({ code: 'GIIS-P-1111-2222' })),
      startEmailRecovery: jest.fn(async () => ({
        sent: true,
        email: 'parent@example.com',
        rawToken: 'f'.repeat(64),
        expiresMinutes: 15,
      })),
      confirmEmailRecovery: jest.fn(async () => ({ mode: 'production', status: 'active', orderId: 'ord_contract_1' })),
      verifyReceipt: jest.fn(async (code) =>
        code === 'GIIS-NC-OK'
          ? { valid: true, nonCredit: true, receiptCode: 'GIIS-NC-OK', score: 90, issuedAt: '2026-12-25T16:00:00.000Z' }
          : null
      ),
    };
    const dbMock = { $queryRaw: jest.fn(async () => [{ ok: 1 }]) };

    const router = createSelfStudyRouter({
      store: storeMock,
      db: dbMock,
      stripeClient: stripeMock,
      mailerClient: mailerMock,
      env: {
        FRONTEND_URL: 'https://genesisideas.school',
        SELF_STUDY_SALES_ENABLED: '1',
        STRIPE_PRICE_SELF_STUDY_ALGEBRA_I: 'price_contract_1',
      },
    });

    const { server, baseUrl } = await startServer(router);
    try {
      const health = await reqJson(baseUrl, 'GET', '/api/self-study/health');
      expect(health.status).toBe(200);
      expect(health.body).toEqual(
        expect.objectContaining({
          ok: true,
          salesEnabled: true,
          stripeConfigured: true,
          priceConfigured: true,
        })
      );

      const checkout = await reqJson(baseUrl, 'POST', '/api/self-study/checkout', {
        serviceIntent: 'self-study',
        email: 'parent@example.com',
      });
      expect(checkout.status).toBe(200);
      expect(checkout.body).toEqual({
        url: 'https://checkout.stripe.com/c/pay/cs_contract_1',
        orderId: 'ord_contract_1',
        sessionId: 'cs_contract_1',
      });
      expect(capturedStripeSessionArgs.success_url).toBe(
        'https://genesisideas.school/self-study/algebra?checkout=success&session_id={CHECKOUT_SESSION_ID}'
      );
      expect(capturedStripeSessionArgs.cancel_url).toBe(
        'https://genesisideas.school/self-study/algebra?checkout=cancelled'
      );

      const startRec = await reqJson(baseUrl, 'POST', '/api/self-study/recovery/start', {
        email: 'parent@example.com',
        lang: 'zh',
      });
      expect(startRec.status).toBe(200);
      expect(startRec.body.ok).toBe(true);
      expect(capturedEmailArgs.verifyUrl).toBe(
        `https://genesisideas.school/self-study/recover?token=${'f'.repeat(64)}`
      );

      const confirmRec = await reqJson(baseUrl, 'POST', '/api/self-study/recovery/confirm', {
        token: 'f'.repeat(64),
      });
      expect(confirmRec.status).toBe(200);
      expect(confirmRec.body.status).toBe('active');
      const setCookies = confirmRec.headers['set-cookie'] || [];
      expect(setCookies.some((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`) && c.includes('HttpOnly'))).toBe(true);

      const handoff = await reqJson(baseUrl, 'POST', '/api/self-study/handoff', {});
      expect(handoff.status).toBe(200);
      expect(handoff.body).toEqual({ code: 'GIIS-L-ABCD', expiresAt: '2026-12-25T16:15:00.000Z' });

      const card = await reqJson(baseUrl, 'POST', '/api/self-study/recovery-card', {});
      expect(card.status).toBe(200);
      expect(card.body).toEqual({ code: 'GIIS-P-1111-2222' });

      const validReceipt = await reqJson(baseUrl, 'GET', '/api/self-study/verify/GIIS-NC-OK');
      expect(validReceipt.status).toBe(200);
      expect(validReceipt.body).toEqual(
        expect.objectContaining({ valid: true, nonCredit: true, receiptCode: 'GIIS-NC-OK', score: 90 })
      );

      const missingReceipt = await reqJson(baseUrl, 'GET', '/api/self-study/verify/GIIS-NC-NOPE');
      expect(missingReceipt.status).toBe(404);
      expect(missingReceipt.body.code).toBe('RECEIPT_NOT_FOUND');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
