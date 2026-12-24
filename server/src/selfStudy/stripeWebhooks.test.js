const webhooksRouter = require('../routes/webhooks-stripe');
const { PRODUCT_LINE, hmacEmail } = require('./config');

function createIsolatedWebhookDb(initialOrder = null) {
  const orders = new Map();
  const entitlements = new Map();
  const progresses = new Map();
  const parentChannels = new Map();
  const handoffs = new Map();
  const recoveryCodes = new Map();
  const events = [];
  const auditLogs = [];

  if (initialOrder) {
    orders.set(initialOrder.id, { ...initialOrder });
  }

  // Legacy tuition tables — all spied on so we can assert ZERO calls!
  const legacySubscription = {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
  };
  const legacyStudent = {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
  };
  const legacyStudentAccount = {
    findUnique: jest.fn(),
    update: jest.fn(),
  };
  const legacyParentAccount = {
    findUnique: jest.fn(),
    update: jest.fn(),
  };

  const db = {
    subscription: legacySubscription,
    student: legacyStudent,
    studentAccount: legacyStudentAccount,
    parentAccount: legacyParentAccount,
    auditLog: {
      create: jest.fn(async ({ data }) => { auditLogs.push(data); return data; }),
    },
    selfStudyOrder: {
      async findUnique({ where }) {
        if (where.id) return orders.get(where.id) || null;
        if (where.stripeCheckoutSessionId) {
          return [...orders.values()].find((o) => o.stripeCheckoutSessionId === where.stripeCheckoutSessionId) || null;
        }
        if (where.stripePaymentIntentId) {
          return [...orders.values()].find((o) => o.stripePaymentIntentId === where.stripePaymentIntentId) || null;
        }
        return null;
      },
      async update({ where, data }) {
        const prev = orders.get(where.id);
        const next = { ...prev, ...data };
        orders.set(where.id, next);
        return next;
      },
    },
    selfStudyEntitlement: {
      async findUnique({ where }) { return entitlements.get(where.orderId) || null; },
      async upsert({ where, update, create }) {
        const prev = entitlements.get(where.orderId);
        const next = prev ? { ...prev, ...update } : { ...create };
        entitlements.set(where.orderId, next);
        return next;
      },
    },
    selfStudyProgress: {
      async upsert({ where, update, create }) {
        const prev = progresses.get(where.orderId);
        const next = prev ? { ...prev, ...update } : { ...create };
        progresses.set(where.orderId, next);
        return next;
      },
    },
    selfStudyParentChannel: {
      async upsert({ where, update, create }) {
        const prev = parentChannels.get(where.orderId);
        const next = prev ? { ...prev, ...update } : { ...create };
        parentChannels.set(where.orderId, next);
        return next;
      },
    },
    selfStudyHandoff: {
      async deleteMany({ where }) { handoffs.delete(where.orderId); },
    },
    selfStudyRecoveryCode: {
      async deleteMany({ where }) { recoveryCodes.delete(where.orderId); },
    },
    selfStudyEvent: {
      async findUnique({ where }) { return events.find((e) => e.stripeEventId === where.stripeEventId) || null; },
      async create({ data }) { events.push(data); return data; },
    },
    _state: { orders, entitlements, progresses, parentChannels, events, auditLogs },
  };

  return db;
}

function assertZeroLegacyWrites(db) {
  for (const fn of Object.values(db.subscription)) expect(fn).not.toHaveBeenCalled();
  for (const fn of Object.values(db.student)) expect(fn).not.toHaveBeenCalled();
  for (const fn of Object.values(db.studentAccount)) expect(fn).not.toHaveBeenCalled();
  for (const fn of Object.values(db.parentAccount)) expect(fn).not.toHaveBeenCalled();
}

describe('Stripe webhook isolation for self_study_non_credit', () => {
  test('checkout.session.completed activates self-study order, auto-binds HMAC email, and NEVER touches Subscription or Student', async () => {
    const db = createIsolatedWebhookDb({
      id: 'ord_ss_1',
      ownerHash: 'hash_owner',
      sku: 'practice-algebra-i-noncredit',
      amountCents: 2900,
      currency: 'usd',
      status: 'pending',
      stripeCheckoutSessionId: 'cs_test_1',
    });

    const result = await webhooksRouter.handleCheckoutCompleted(
      {
        id: 'cs_test_1',
        mode: 'payment',
        payment_status: 'paid',
        payment_intent: 'pi_test_1',
        customer: 'cus_test_1',
        amount_total: 2900,
        currency: 'usd',
        customer_details: { email: 'Family@Example.com' },
        metadata: { product_line: PRODUCT_LINE, self_study_order_id: 'ord_ss_1' },
      },
      db,
      'evt_checkout_1'
    );

    expect(result).toMatchObject({ handled: true, orderId: 'ord_ss_1', status: 'active' });
    expect(db._state.orders.get('ord_ss_1').status).toBe('active');
    expect(db._state.orders.get('ord_ss_1').stripePaymentIntentId).toBe('pi_test_1');
    expect(db._state.entitlements.get('ord_ss_1').status).toBe('active');
    expect(db._state.parentChannels.get('ord_ss_1').emailHash).toBe(hmacEmail('family@example.com'));
    assertZeroLegacyWrites(db);
  });

  test('charge.refunded (full) revokes self-study entitlement cleanly WITHOUT throwing HTTP 500 or touching Subscription/Student', async () => {
    const db = createIsolatedWebhookDb({
      id: 'ord_ss_2',
      ownerHash: 'hash_owner',
      sku: 'practice-algebra-i-noncredit',
      amountCents: 2900,
      currency: 'usd',
      status: 'active',
      stripePaymentIntentId: 'pi_test_2',
    });

    // Note: metadata intentionally omitted to verify DB fallback via stripePaymentIntentId!
    const result = await webhooksRouter.handleChargeRefunded(
      {
        id: 'ch_test_2',
        payment_intent: 'pi_test_2',
        amount: 2900,
        amount_refunded: 2900,
        currency: 'usd',
        metadata: {},
      },
      db,
      'evt_refund_2'
    );

    expect(result).toMatchObject({ handled: true, orderId: 'ord_ss_2', status: 'refunded' });
    expect(db._state.orders.get('ord_ss_2').status).toBe('refunded');
    expect(db._state.entitlements.get('ord_ss_2')).toMatchObject({
      status: 'revoked',
      revokedReason: 'refunded',
    });
    assertZeroLegacyWrites(db);
  });

  test('charge.refunded (partial) logs event and keeps entitlement active', async () => {
    const db = createIsolatedWebhookDb({
      id: 'ord_ss_partial',
      status: 'active',
      amountCents: 2900,
      currency: 'usd',
      stripePaymentIntentId: 'pi_partial',
    });
    await db.selfStudyEntitlement.upsert({
      where: { orderId: 'ord_ss_partial' },
      update: {},
      create: { orderId: 'ord_ss_partial', status: 'active', revokedReason: '' },
    });

    const result = await webhooksRouter.handleChargeRefunded(
      {
        id: 'ch_partial',
        payment_intent: 'pi_partial',
        amount: 2900,
        amount_refunded: 500,
        currency: 'usd',
        metadata: { product_line: PRODUCT_LINE, self_study_order_id: 'ord_ss_partial' },
      },
      db,
      'evt_refund_partial'
    );

    expect(result).toMatchObject({ handled: true, partial: true });
    expect(db._state.orders.get('ord_ss_partial').status).toBe('active');
    expect(db._state.entitlements.get('ord_ss_partial').status).toBe('active');
    assertZeroLegacyWrites(db);
  });

  test('out-of-order refund before checkout.session.completed permanently blocks late checkout activation', async () => {
    const db = createIsolatedWebhookDb({
      id: 'ord_ss_ooo',
      status: 'pending',
      amountCents: 2900,
      currency: 'usd',
      stripeCheckoutSessionId: 'cs_ooo',
    });

    await webhooksRouter.handleChargeRefunded(
      {
        id: 'ch_ooo',
        payment_intent: 'pi_ooo',
        amount: 2900,
        amount_refunded: 2900,
        metadata: { product_line: PRODUCT_LINE, self_study_order_id: 'ord_ss_ooo' },
      },
      db,
      'evt_ooo_refund'
    );
    expect(db._state.orders.get('ord_ss_ooo').status).toBe('refunded');

    const lateCheckout = await webhooksRouter.handleCheckoutCompleted(
      {
        id: 'cs_ooo',
        mode: 'payment',
        payment_status: 'paid',
        payment_intent: 'pi_ooo',
        customer_details: { email: 'ooo@example.com' },
        metadata: { product_line: PRODUCT_LINE, self_study_order_id: 'ord_ss_ooo' },
      },
      db,
      'evt_ooo_checkout'
    );

    expect(lateCheckout).toMatchObject({ handled: true, suppressed: true });
    expect(db._state.orders.get('ord_ss_ooo').status).toBe('refunded');
    expect(db._state.entitlements.get('ord_ss_ooo').status).toBe('revoked');
    assertZeroLegacyWrites(db);
  });

  test('charge.dispute.created suspends entitlement and queues admin alert; dispute.closed (won) restores access; (lost) sets chargeback_lost', async () => {
    const db = createIsolatedWebhookDb({
      id: 'ord_ss_disp',
      status: 'active',
      amountCents: 2900,
      currency: 'usd',
      stripePaymentIntentId: 'pi_disp',
      purchaserEmail: 'parent@example.com',
      issuedAt: null,
    });
    await db.selfStudyEntitlement.upsert({
      where: { orderId: 'ord_ss_disp' },
      update: {},
      create: { orderId: 'ord_ss_disp', status: 'active', expiresAt: null, revokedReason: '' },
    });

    const postCommitAlerts = [];
    const created = await webhooksRouter.handleDisputeCreated(
      {
        id: 'dp_1',
        payment_intent: 'pi_disp',
        amount: 2900,
        currency: 'usd',
        reason: 'fraudulent',
        metadata: { product_line: PRODUCT_LINE },
      },
      db,
      'evt_disp_open',
      postCommitAlerts
    );

    expect(created).toMatchObject({ handled: true, status: 'disputed', sendAlert: true });
    expect(postCommitAlerts).toHaveLength(1);
    expect(postCommitAlerts[0]).toMatchObject({ orderId: 'ord_ss_disp', disputeId: 'dp_1', reason: 'fraudulent' });
    expect(db._state.orders.get('ord_ss_disp').status).toBe('disputed');
    expect(db._state.entitlements.get('ord_ss_disp')).toMatchObject({
      status: 'suspended',
      revokedReason: 'dispute_opened',
    });
    assertZeroLegacyWrites(db);

    // Close as WON -> restores active
    const won = await webhooksRouter.handleDisputeClosed(
      { id: 'dp_1', payment_intent: 'pi_disp', status: 'won', metadata: { product_line: PRODUCT_LINE } },
      db,
      'evt_disp_won'
    );
    expect(won).toMatchObject({ handled: true, status: 'active' });
    expect(db._state.orders.get('ord_ss_disp').status).toBe('active');
    expect(db._state.entitlements.get('ord_ss_disp')).toMatchObject({ status: 'active', revokedReason: '' });

    // Re-dispute and close as LOST -> permanent chargeback_lost
    await webhooksRouter.handleDisputeCreated(
      { id: 'dp_2', payment_intent: 'pi_disp', amount: 2900, currency: 'usd', reason: 'general', metadata: { product_line: PRODUCT_LINE } },
      db,
      'evt_disp_open_2',
      postCommitAlerts
    );
    const lost = await webhooksRouter.handleDisputeClosed(
      { id: 'dp_2', payment_intent: 'pi_disp', status: 'lost', metadata: { product_line: PRODUCT_LINE } },
      db,
      'evt_disp_lost'
    );
    expect(lost).toMatchObject({ handled: true, status: 'chargeback_lost' });
    expect(db._state.orders.get('ord_ss_disp').status).toBe('chargeback_lost');
    expect(db._state.entitlements.get('ord_ss_disp')).toMatchObject({
      status: 'revoked',
      revokedReason: 'chargeback_lost',
    });
    assertZeroLegacyWrites(db);
  });

  test('non-self-study legacy dispute logs to AuditLog cleanly without throwing 500', async () => {
    const db = createIsolatedWebhookDb();
    const res = await webhooksRouter.handleDisputeCreated(
      { id: 'dp_legacy', payment_intent: 'pi_legacy', metadata: {} },
      db,
      'evt_legacy_disp'
    );
    expect(res).toMatchObject({ handled: true, legacy: true });
    expect(db.auditLog.create).toHaveBeenCalledTimes(1);
    assertZeroLegacyWrites(db);
  });
});
