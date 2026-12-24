const fs = require('fs');
const path = require('path');
const { createPrismaSelfStudyStore, withSerializableRetry } = require('./prismaStore');
const { hmacEmail, sha256, generateSessionToken } = require('./config');

/**
 * In-memory Prisma mock modeling ONLY the 12 isolated SelfStudy* tables.
 * Any accidental access to legacy tuition tables (student, subscription, etc.)
 * throws immediately because they are intentionally not defined here.
 */
function createMockSelfStudyDb() {
  const orders = new Map();
  const entitlements = new Map();
  const progresses = new Map();
  const parentSessions = new Map(); // sessionHash -> row
  const learnerAliases = new Map(); // orderId -> row
  const handoffs = new Map(); // orderId -> row
  const recoveryCodes = new Map(); // orderId -> row
  const parentChannels = new Map(); // orderId -> row
  const recoveryTokens = new Map(); // id -> row
  const attempts = new Map(); // key -> row
  const events = [];
  const starts = new Map(); // key -> row
  let seq = 1;

  function hydrateOrder(order, include) {
    if (!order) return null;
    const out = { ...order };
    if (include?.entitlement) out.entitlement = entitlements.get(order.id) || null;
    if (include?.progress) out.progress = progresses.get(order.id) || null;
    if (include?.parentChannel) out.parentChannel = parentChannels.get(order.id) || null;
    if (include?.recoveryCode) out.recoveryCode = recoveryCodes.get(order.id) || null;
    if (include?.parentSessions) {
      let list = [...parentSessions.values()].filter((p) => p.orderId === order.id);
      if (include.parentSessions.where?.currentForOrderId?.not === null) {
        list = list.filter((p) => p.currentForOrderId !== null);
      }
      out.parentSessions = list;
    }
    return out;
  }

  const tx = {
    selfStudyOrder: {
      async findUnique({ where, include }) {
        let hit = null;
        if (where.id) hit = orders.get(where.id) || null;
        else if (where.receiptCode) hit = [...orders.values()].find((o) => o.receiptCode === where.receiptCode) || null;
        else if (where.stripeCheckoutSessionId) hit = [...orders.values()].find((o) => o.stripeCheckoutSessionId === where.stripeCheckoutSessionId) || null;
        else if (where.stripePaymentIntentId) hit = [...orders.values()].find((o) => o.stripePaymentIntentId === where.stripePaymentIntentId) || null;
        return hydrateOrder(hit, include);
      },
      async create({ data }) {
        const id = data.id || `ord_${seq++}`;
        const row = {
          id,
          ownerHash: data.ownerHash,
          sku: data.sku,
          amountCents: data.amountCents,
          currency: data.currency || 'usd',
          status: data.status || 'pending',
          stripeCheckoutSessionId: data.stripeCheckoutSessionId || null,
          stripePaymentIntentId: data.stripePaymentIntentId || null,
          stripeCustomerId: data.stripeCustomerId || null,
          purchaserEmail: data.purchaserEmail || null,
          paidAt: data.paidAt || null,
          paidMonth: data.paidMonth || null,
          score: data.score ?? null,
          receiptCode: data.receiptCode || null,
          issuedAt: data.issuedAt || null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        orders.set(id, row);
        if (data.parentSessions?.create) {
          const ps = data.parentSessions.create;
          parentSessions.set(ps.sessionHash, {
            sessionHash: ps.sessionHash,
            orderId: id,
            currentForOrderId: ps.currentForOrderId ?? null,
          });
        }
        return { ...row };
      },
      async update({ where, data }) {
        const existing = orders.get(where.id);
        if (!existing) throw new Error(`Order ${where.id} not found`);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        orders.set(where.id, updated);
        return { ...updated };
      },
      async groupBy() { return []; },
    },
    selfStudyEntitlement: {
      async findUnique({ where }) { return entitlements.get(where.orderId) || null; },
      async upsert({ where, update, create }) {
        const existing = entitlements.get(where.orderId);
        const row = existing ? { ...existing, ...update } : { id: `ent_${seq++}`, ...create };
        entitlements.set(where.orderId, row);
        return { ...row };
      },
    },
    selfStudyProgress: {
      async create({ data }) {
        const row = { completedLessons: [], ...data };
        progresses.set(data.orderId, row);
        return { ...row };
      },
      async update({ where, data }) {
        const existing = progresses.get(where.orderId) || { orderId: where.orderId, completedLessons: [] };
        const row = { ...existing, ...data };
        progresses.set(where.orderId, row);
        return { ...row };
      },
      async upsert({ where, update, create }) {
        const existing = progresses.get(where.orderId);
        const row = existing ? { ...existing, ...update } : { completedLessons: [], ...create };
        progresses.set(where.orderId, row);
        return { ...row };
      },
    },
    selfStudyParentSession: {
      async findUnique({ where, include }) {
        const ps = parentSessions.get(where.sessionHash);
        if (!ps) return null;
        return { ...ps, order: include?.order ? hydrateOrder(orders.get(ps.orderId), include.order.include) : undefined };
      },
      async update({ where, data }) {
        const ps = parentSessions.get(where.sessionHash);
        const updated = { ...ps, ...data };
        if (updated.currentForOrderId) {
          for (const [k, v] of parentSessions.entries()) {
            if (k !== where.sessionHash && v.currentForOrderId === updated.currentForOrderId) {
              throw Object.assign(new Error('Unique constraint failed on currentForOrderId'), { code: 'P2002' });
            }
          }
        }
        parentSessions.set(where.sessionHash, updated);
        return { ...updated };
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (const [k, v] of parentSessions.entries()) {
          if (v.orderId === where.orderId && (where.currentForOrderId === undefined || v.currentForOrderId === where.currentForOrderId)) {
            parentSessions.set(k, { ...v, ...data });
            count += 1;
          }
        }
        return { count };
      },
      async upsert({ where, update, create }) {
        const existing = parentSessions.get(where.sessionHash);
        const next = existing ? { ...existing, ...update } : { ...create };
        if (next.currentForOrderId) {
          for (const [k, v] of parentSessions.entries()) {
            if (k !== where.sessionHash && v.currentForOrderId === next.currentForOrderId) {
              throw Object.assign(new Error('Unique constraint failed on currentForOrderId'), { code: 'P2002' });
            }
          }
        }
        parentSessions.set(where.sessionHash, next);
        return { ...next };
      },
    },
    selfStudyLearnerAlias: {
      async findUnique({ where, include }) {
        const hit = [...learnerAliases.values()].find((a) => a.tokenHash === where.tokenHash) || null;
        if (!hit) return null;
        return { ...hit, order: include?.order ? hydrateOrder(orders.get(hit.orderId), include.order.include) : undefined };
      },
      async upsert({ where, update, create }) {
        const existing = learnerAliases.get(where.orderId);
        const row = existing ? { ...existing, ...update } : { ...create };
        learnerAliases.set(where.orderId, row);
        return { ...row };
      },
    },
    selfStudyHandoff: {
      async findUnique({ where, include }) {
        const hit = [...handoffs.values()].find((h) => h.codeDigest === where.codeDigest) || null;
        if (!hit) return null;
        return { ...hit, order: include?.order ? hydrateOrder(orders.get(hit.orderId), include.order.include) : undefined };
      },
      async upsert({ where, update, create }) {
        const existing = handoffs.get(where.orderId);
        const row = existing ? { ...existing, ...update } : { ...create };
        handoffs.set(where.orderId, row);
        return { ...row };
      },
      async delete({ where }) { handoffs.delete(where.orderId); },
      async deleteMany({ where }) { handoffs.delete(where.orderId); },
    },
    selfStudyRecoveryCode: {
      async findUnique({ where, include }) {
        const hit = [...recoveryCodes.values()].find((c) => c.codeHash === where.codeHash) || null;
        if (!hit) return null;
        return { ...hit, order: include?.order ? hydrateOrder(orders.get(hit.orderId), include.order.include) : undefined };
      },
      async upsert({ where, update, create }) {
        const existing = recoveryCodes.get(where.orderId);
        const row = existing ? { ...existing, ...update } : { ...create };
        recoveryCodes.set(where.orderId, row);
        return { ...row };
      },
      async deleteMany({ where }) { recoveryCodes.delete(where.orderId); },
    },
    selfStudyParentChannel: {
      async findMany({ where, include }) {
        return [...parentChannels.values()]
          .filter((c) => c.emailHash === where.emailHash)
          .map((c) => ({ ...c, order: include?.order ? hydrateOrder(orders.get(c.orderId), include.order.include) : undefined }));
      },
      async upsert({ where, update, create }) {
        const existing = parentChannels.get(where.orderId);
        const row = existing ? { ...existing, ...update } : { ...create };
        parentChannels.set(where.orderId, row);
        return { ...row };
      },
    },
    selfStudyRecoveryToken: {
      async findUnique({ where, include }) {
        const hit = [...recoveryTokens.values()].find((t) => t.tokenHash === where.tokenHash) || null;
        if (!hit) return null;
        return { ...hit, order: include?.order ? hydrateOrder(orders.get(hit.orderId), include.order.include) : undefined };
      },
      async create({ data }) {
        const row = { id: `rt_${seq++}`, usedAt: null, ...data };
        recoveryTokens.set(row.id, row);
        return { ...row };
      },
      async update({ where, data }) {
        const existing = recoveryTokens.get(where.id);
        const row = { ...existing, ...data };
        recoveryTokens.set(where.id, row);
        return { ...row };
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (const [k, v] of recoveryTokens.entries()) {
          if (v.orderId === where.orderId && v.usedAt === null && (!where.id?.not || v.id !== where.id.not)) {
            recoveryTokens.set(k, { ...v, ...data });
            count += 1;
          }
        }
        return { count };
      },
      async deleteMany({ where }) {
        for (const [k, v] of recoveryTokens.entries()) {
          if (v.orderId === where.orderId && where.expiresAt?.lte && v.expiresAt <= where.expiresAt.lte) {
            recoveryTokens.delete(k);
          }
        }
      },
    },
    selfStudyAttempt: {
      async upsert({ where, create }) {
        const k = `${where.orderId_kind_digest.orderId}:${where.orderId_kind_digest.kind}:${where.orderId_kind_digest.digest}`;
        if (!attempts.has(k)) attempts.set(k, create);
        return attempts.get(k);
      },
    },
    selfStudyEvent: {
      async findUnique({ where }) { return events.find((e) => e.stripeEventId === where.stripeEventId) || null; },
      async create({ data }) { const row = { id: `ev_${seq++}`, ...data }; events.push(row); return row; },
    },
    selfStudyStart: {
      async findUnique({ where }) {
        const k = `${where.ownerHash_sku_stage.ownerHash}:${where.ownerHash_sku_stage.sku}:${where.ownerHash_sku_stage.stage}`;
        return starts.get(k) || null;
      },
      async upsert({ where, create }) {
        const k = `${where.ownerHash_sku_stage.ownerHash}:${where.ownerHash_sku_stage.sku}:${where.ownerHash_sku_stage.stage}`;
        if (!starts.has(k)) starts.set(k, create);
        return starts.get(k);
      },
      async groupBy() { return []; },
    },
    $transaction: async (fn) => fn(tx),
    $queryRaw: async () => [{ '?column?': 1 }],
    _state: { orders, entitlements, progresses, parentSessions, learnerAliases, handoffs, recoveryCodes, parentChannels, recoveryTokens, events },
  };
  return tx;
}

describe('Self-study pedagogical modules & Prisma store (Node 20 compatible)', () => {
  test('all 5 copied pedagogical modules contain zero node:sqlite or Node >20 APIs', () => {
    const dir = __dirname;
    for (const file of ['course.js', 'diagnostic.js', 'remediation.js', 'delayedReview.js', 'independentCheck.js']) {
      const content = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(content).not.toMatch(/node:sqlite|getBuiltinModule|DatabaseSync/);
    }
  });

  test('withSerializableRetry retries Prisma P2034 serialization conflicts and succeeds', async () => {
    let calls = 0;
    const fakeDb = {
      async $transaction(fn) {
        calls += 1;
        if (calls < 3) {
          throw Object.assign(new Error('Transaction conflict'), { code: 'P2034' });
        }
        return fn({});
      },
    };
    const result = await withSerializableRetry(fakeDb, async () => 'ok');
    expect(result).toBe('ok');
    expect(calls).toBe(3);
  });

  test('cross-device email recovery: single-use, expiration, stale replay block, and parent session transfer', async () => {
    const db = createMockSelfStudyDb();
    let now = new Date('2026-12-25T12:00:00Z');
    const env = { SELF_STUDY_EMAIL_PEPPER: 'test-pepper-123' };
    const store = createPrismaSelfStudyStore({ db, clock: () => now, env });

    const parentTokenA = generateSessionToken();
    const parentTokenB = generateSessionToken();
    const parentTokenC = generateSessionToken();

    // Create pending order on Device A and activate it with bound parent email
    const order = await store.createOrReusePendingOrder(parentTokenA);
    await db.selfStudyOrder.update({ where: { id: order.id }, data: { status: 'active', paidAt: now } });
    await db.selfStudyEntitlement.upsert({
      where: { orderId: order.id },
      update: {},
      create: { orderId: order.id, status: 'active', expiresAt: new Date(now.getTime() + 14 * 86400000), revokedReason: '' },
    });
    await db.selfStudyParentChannel.upsert({
      where: { orderId: order.id },
      update: {},
      create: { orderId: order.id, emailHash: hmacEmail('Parent@Example.com', env), verifiedAt: now },
    });

    // Unknown email returns sent: false without throwing
    const miss = await store.startEmailRecovery(parentTokenB, 'nobody@example.com');
    expect(miss.sent).toBe(false);

    // Known email (case-insensitive) issues 15-min token
    const rec1 = await store.startEmailRecovery(parentTokenB, '  parent@example.com ');
    expect(rec1.sent).toBe(true);
    expect(rec1.rawToken).toMatch(/^[a-f0-9]{64}$/);
    expect(rec1.expiresMinutes).toBe(15);

    // Issue a second token while still on Device A so we can test invalidation on confirm
    const rec2 = await store.startEmailRecovery(parentTokenC, 'parent@example.com');
    expect(rec2.sent).toBe(true);

    // Confirm on Device B succeeds and transfers currentForOrderId to Device B
    const stateB = await store.confirmEmailRecovery(parentTokenB, rec1.rawToken);
    expect(stateB.status).toBe('active');
    expect(stateB.orderId).toBe(order.id);

    // Device A immediately sees status: 'moved'
    const stateA = await store.getState(parentTokenA);
    expect(stateA.status).toBe('moved');

    // Reusing rec1 fails with 410 RECOVERY_TOKEN_USED
    await expect(store.confirmEmailRecovery(parentTokenC, rec1.rawToken)).rejects.toMatchObject({
      status: 410,
      code: 'RECOVERY_TOKEN_USED',
    });

    // rec2 was invalidated when rec1 succeeded
    await expect(store.confirmEmailRecovery(parentTokenC, rec2.rawToken)).rejects.toMatchObject({
      status: 410,
      code: 'RECOVERY_TOKEN_USED',
    });

    // New recovery from Device B, then expire clock past 15 minutes
    const rec3 = await store.startEmailRecovery(parentTokenC, 'parent@example.com');
    now = new Date(now.getTime() + 16 * 60 * 1000);
    await expect(store.confirmEmailRecovery(parentTokenC, rec3.rawToken)).rejects.toMatchObject({
      status: 410,
      code: 'RECOVERY_TOKEN_EXPIRED',
    });
  });

  test('active learner can complete lessons & pedagogical flow; expired entitlement blocks mutations', async () => {
    const db = createMockSelfStudyDb();
    let now = new Date('2026-12-25T12:00:00Z');
    const store = createPrismaSelfStudyStore({ db, clock: () => now });

    const token = generateSessionToken();
    const order = await store.createOrReusePendingOrder(token);

    // Pending order cannot complete lessons
    await expect(store.completeLesson(token, 'l1')).rejects.toMatchObject({ status: 403, code: 'ACCESS_REQUIRED' });

    // Activate with 14-day window
    await db.selfStudyOrder.update({ where: { id: order.id }, data: { status: 'active', paidAt: now } });
    await db.selfStudyEntitlement.upsert({
      where: { orderId: order.id },
      update: {},
      create: { orderId: order.id, status: 'active', expiresAt: new Date(now.getTime() + 14 * 86400000), revokedReason: '' },
    });

    const s1 = await store.completeLesson(token, 'l1');
    expect(s1.completedLessons).toContain('l1');
    expect(s1.diagnostic).toBeDefined();

    // Advance clock past 14-day window
    now = new Date(now.getTime() + 15 * 86400000);
    const expiredState = await store.getState(token);
    expect(expiredState.status).toBe('expired');
    await expect(store.completeLesson(token, 'l2')).rejects.toMatchObject({
      status: 403,
      code: 'ENTITLEMENT_EXPIRED',
    });
  });
});
