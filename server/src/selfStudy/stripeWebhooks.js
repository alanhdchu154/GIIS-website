// Isolated Stripe webhook handlers for the Non-Credit Self-Study subsystem.
// Strictly separated from legacy tuition Subscription / Student / ParentAccount tables.
// Every handler runs inside the caller's prisma.$transaction(tx) alongside ProcessedStripeEvent.
const {
  PRODUCT_LINE,
  sha256,
  normalizeEmail,
  hmacEmail,
  monthOf,
  computeExpiresAt,
  stripeId,
} = require('./config');

const TERMINAL_NO_REOPEN = new Set(['refunded', 'disputed', 'chargeback_lost']);

async function isSelfStudyCheckoutSession(session, db) {
  if (!session) return false;
  if (session.metadata?.product_line === PRODUCT_LINE) return true;
  if (session.metadata?.self_study_order_id) return true;
  if (session.id && db?.selfStudyOrder?.findUnique) {
    const order = await db.selfStudyOrder.findUnique({
      where: { stripeCheckoutSessionId: session.id },
      select: { id: true },
    });
    if (order) return true;
  }
  return false;
}

async function isSelfStudyCharge(charge, db) {
  if (!charge) return false;
  if (charge.metadata?.product_line === PRODUCT_LINE) return true;
  if (charge.metadata?.self_study_order_id) return true;
  const piId = stripeId(charge.payment_intent);
  if (piId && db?.selfStudyOrder?.findUnique) {
    const order = await db.selfStudyOrder.findUnique({
      where: { stripePaymentIntentId: piId },
      select: { id: true },
    });
    if (order) return true;
  }
  return false;
}

async function isSelfStudyDispute(dispute, db, stripeClient = null) {
  if (!dispute) return false;
  if (dispute.metadata?.product_line === PRODUCT_LINE) return true;
  if (dispute.metadata?.self_study_order_id) return true;
  const piId = stripeId(dispute.payment_intent);
  if (piId && db?.selfStudyOrder?.findUnique) {
    const order = await db.selfStudyOrder.findUnique({
      where: { stripePaymentIntentId: piId },
      select: { id: true },
    });
    if (order) return true;
  }
  const chargeId = stripeId(dispute.charge);
  if (chargeId && stripeClient?.charges?.retrieve) {
    try {
      const charge = await stripeClient.charges.retrieve(chargeId);
      if (charge?.metadata?.product_line === PRODUCT_LINE || charge?.metadata?.self_study_order_id) {
        return true;
      }
      const chPi = stripeId(charge?.payment_intent);
      if (chPi && db?.selfStudyOrder?.findUnique) {
        const order = await db.selfStudyOrder.findUnique({
          where: { stripePaymentIntentId: chPi },
          select: { id: true },
        });
        if (order) return true;
      }
    } catch (_) {
      // Fall through if charge lookup fails
    }
  }
  return false;
}

async function findOrderForCheckout(session, db) {
  const orderId = session.metadata?.self_study_order_id;
  if (orderId) {
    const byId = await db.selfStudyOrder.findUnique({ where: { id: orderId } });
    if (byId) return byId;
  }
  if (session.id) {
    const bySession = await db.selfStudyOrder.findUnique({
      where: { stripeCheckoutSessionId: session.id },
    });
    if (bySession) return bySession;
  }
  return null;
}

async function findOrderForPaymentObject(obj, db) {
  const orderId = obj.metadata?.self_study_order_id;
  if (orderId) {
    const byId = await db.selfStudyOrder.findUnique({ where: { id: orderId } });
    if (byId) return byId;
  }
  const piId = stripeId(obj.payment_intent);
  if (piId && db?.selfStudyOrder?.findUnique) {
    const byPi = await db.selfStudyOrder.findUnique({
      where: { stripePaymentIntentId: piId },
    });
    if (byPi) return byPi;
  }
  return null;
}

async function recordEvent(db, { orderId, stripeEventId, type, payload }) {
  const payloadDigest = sha256(JSON.stringify(payload || {}));
  if (stripeEventId) {
    const existing = await db.selfStudyEvent.findUnique({ where: { stripeEventId } });
    if (existing) return existing;
  }
  return db.selfStudyEvent.create({
    data: {
      orderId: orderId || null,
      stripeEventId: stripeEventId || null,
      type,
      payloadDigest,
      metadata: payload || {},
    },
  });
}

async function handleCheckoutCompleted(session, eventId, db, env = process.env) {
  if (session.mode !== 'payment') {
    await recordEvent(db, {
      orderId: session.metadata?.self_study_order_id || null,
      stripeEventId: eventId,
      type: 'checkout.session.ignored_mode',
      payload: { sessionId: session.id, mode: session.mode },
    });
    return { handled: true, ignored: true };
  }

  // Wait for async_payment_succeeded if still unpaid (e.g. bank debit)
  if (session.payment_status !== 'paid') {
    await recordEvent(db, {
      orderId: session.metadata?.self_study_order_id || null,
      stripeEventId: eventId,
      type: 'checkout.session.unpaid_deferred',
      payload: { sessionId: session.id, paymentStatus: session.payment_status },
    });
    return { handled: true, deferred: true };
  }

  const order = await findOrderForCheckout(session, db);
  if (!order) {
    await recordEvent(db, {
      orderId: null,
      stripeEventId: eventId,
      type: 'checkout.session.order_not_found',
      payload: { sessionId: session.id, metadataOrderId: session.metadata?.self_study_order_id || null },
    });
    return { handled: true, missingOrder: true };
  }

  const now = new Date();
  const paidAt = order.paidAt || now;
  const paidMonth = order.paidMonth || monthOf(paidAt);
  const piId = stripeId(session.payment_intent);
  const customerId = stripeId(session.customer);
  const purchaserEmail = normalizeEmail(session.customer_details?.email || session.customer_email);

  // Out-of-order guard: NEVER reopen access if already refunded / disputed / chargeback_lost
  if (TERMINAL_NO_REOPEN.has(order.status)) {
    await db.selfStudyOrder.update({
      where: { id: order.id },
      data: {
        stripeCheckoutSessionId: order.stripeCheckoutSessionId || session.id,
        stripePaymentIntentId: order.stripePaymentIntentId || piId,
        stripeCustomerId: order.stripeCustomerId || customerId,
        purchaserEmail: order.purchaserEmail || purchaserEmail,
        paidAt,
        paidMonth,
      },
    });
    await recordEvent(db, {
      orderId: order.id,
      stripeEventId: eventId,
      type: 'checkout.session.completed.suppressed_terminal',
      payload: { sessionId: session.id, status: order.status },
    });
    return { handled: true, suppressed: true };
  }

  // Already active or completed: idempotent backfill only
  const nextStatus = order.status === 'completed' ? 'completed' : 'active';
  await db.selfStudyOrder.update({
    where: { id: order.id },
    data: {
      status: nextStatus,
      stripeCheckoutSessionId: order.stripeCheckoutSessionId || session.id,
      stripePaymentIntentId: order.stripePaymentIntentId || piId,
      stripeCustomerId: order.stripeCustomerId || customerId,
      purchaserEmail: purchaserEmail || order.purchaserEmail,
      paidAt,
      paidMonth,
    },
  });

  const expiresAt = computeExpiresAt(paidAt, env);
  await db.selfStudyEntitlement.upsert({
    where: { orderId: order.id },
    update: {}, // do not overwrite existing entitlement window on replay
    create: {
      orderId: order.id,
      status: 'active',
      grantedAt: paidAt,
      expiresAt,
      revokedReason: '',
    },
  });

  await db.selfStudyProgress.upsert({
    where: { orderId: order.id },
    update: {},
    create: {
      orderId: order.id,
      completedLessons: [],
    },
  });

  // Auto-bind normalized Stripe purchaser email (HMAC-SHA256) for cross-device recovery
  if (purchaserEmail) {
    const emailHash = hmacEmail(purchaserEmail, env);
    await db.selfStudyParentChannel.upsert({
      where: { orderId: order.id },
      update: { emailHash, verifiedAt: now },
      create: { orderId: order.id, emailHash, verifiedAt: now },
    });
  }

  await recordEvent(db, {
    orderId: order.id,
    stripeEventId: eventId,
    type: 'checkout.session.completed',
    payload: {
      sessionId: session.id,
      paymentIntentId: piId,
      amountTotal: session.amount_total ?? order.amountCents,
      currency: session.currency || order.currency,
      parentChannelBound: Boolean(purchaserEmail),
    },
  });

  return { handled: true, orderId: order.id, status: nextStatus };
}

async function handleChargeRefunded(charge, eventId, db) {
  const order = await findOrderForPaymentObject(charge, db);
  const amount = Number(charge.amount || 0);
  const amountRefunded = Number(charge.amount_refunded || 0);
  const isFullRefund = amount > 0 && amountRefunded >= amount;
  const now = new Date();

  if (!order) {
    // Log cleanly and return 200 — NEVER throw HTTP 500 on one-time self-study refunds
    await recordEvent(db, {
      orderId: null,
      stripeEventId: eventId,
      type: 'charge.refunded.order_not_found',
      payload: {
        chargeId: charge.id,
        paymentIntentId: stripeId(charge.payment_intent),
        amount,
        amountRefunded,
        isFullRefund,
      },
    });
    return { handled: true, missingOrder: true };
  }

  await recordEvent(db, {
    orderId: order.id,
    stripeEventId: eventId,
    type: isFullRefund ? 'charge.refunded.full' : 'charge.refunded.partial',
    payload: {
      chargeId: charge.id,
      paymentIntentId: stripeId(charge.payment_intent),
      amount,
      amountRefunded,
      currency: charge.currency || order.currency,
    },
  });

  // Partial refund: log only, keep entitlement active
  if (!isFullRefund) {
    return { handled: true, orderId: order.id, partial: true };
  }

  // Idempotent if already refunded
  if (order.status === 'refunded') {
    return { handled: true, orderId: order.id, alreadyRefunded: true };
  }

  // Out-of-order safe: even if order is still 'pending', mark 'refunded' + 'revoked'
  // so a late checkout.session.completed cannot unlock access.
  await db.selfStudyOrder.update({
    where: { id: order.id },
    data: {
      status: 'refunded',
      stripePaymentIntentId: order.stripePaymentIntentId || stripeId(charge.payment_intent),
    },
  });

  await db.selfStudyEntitlement.upsert({
    where: { orderId: order.id },
    update: {
      status: 'revoked',
      revokedAt: now,
      revokedReason: 'refunded',
    },
    create: {
      orderId: order.id,
      status: 'revoked',
      grantedAt: now,
      revokedAt: now,
      revokedReason: 'refunded',
    },
  });

  await db.selfStudyHandoff.deleteMany({ where: { orderId: order.id } });
  await db.selfStudyRecoveryCode.deleteMany({ where: { orderId: order.id } });

  return { handled: true, orderId: order.id, status: 'refunded' };
}

async function handleDisputeCreated(dispute, eventId, db) {
  const order = await findOrderForPaymentObject(dispute, db);
  const now = new Date();

  if (!order) {
    await recordEvent(db, {
      orderId: null,
      stripeEventId: eventId,
      type: 'charge.dispute.created.order_not_found',
      payload: {
        disputeId: dispute.id,
        paymentIntentId: stripeId(dispute.payment_intent),
        reason: dispute.reason || '',
      },
    });
    return { handled: true, missingOrder: true, sendAlert: false };
  }

  await recordEvent(db, {
    orderId: order.id,
    stripeEventId: eventId,
    type: 'charge.dispute.created',
    payload: {
      disputeId: dispute.id,
      reason: dispute.reason || '',
      amount: dispute.amount ?? order.amountCents,
      currency: dispute.currency || order.currency,
    },
  });

  // Terminal if already refunded or chargeback_lost
  if (order.status === 'refunded' || order.status === 'chargeback_lost') {
    return { handled: true, orderId: order.id, terminal: true, sendAlert: false };
  }

  await db.selfStudyOrder.update({
    where: { id: order.id },
    data: { status: 'disputed' },
  });

  await db.selfStudyEntitlement.upsert({
    where: { orderId: order.id },
    update: {
      status: 'suspended',
      revokedAt: now,
      revokedReason: 'dispute_opened',
    },
    create: {
      orderId: order.id,
      status: 'suspended',
      grantedAt: now,
      revokedAt: now,
      revokedReason: 'dispute_opened',
    },
  });

  await db.selfStudyHandoff.deleteMany({ where: { orderId: order.id } });
  await db.selfStudyRecoveryCode.deleteMany({ where: { orderId: order.id } });

  return {
    handled: true,
    orderId: order.id,
    status: 'disputed',
    sendAlert: true,
    alert: {
      orderId: order.id,
      disputeId: dispute.id,
      amountCents: dispute.amount ?? order.amountCents,
      currency: dispute.currency || order.currency,
      reason: dispute.reason || 'unspecified',
      purchaserEmail: order.purchaserEmail || '',
    },
  };
}

async function handleDisputeClosed(dispute, eventId, db) {
  const order = await findOrderForPaymentObject(dispute, db);
  const now = new Date();

  if (!order) {
    await recordEvent(db, {
      orderId: null,
      stripeEventId: eventId,
      type: 'charge.dispute.closed.order_not_found',
      payload: { disputeId: dispute.id, status: dispute.status || '' },
    });
    return { handled: true, missingOrder: true };
  }

  await recordEvent(db, {
    orderId: order.id,
    stripeEventId: eventId,
    type: 'charge.dispute.closed',
    payload: { disputeId: dispute.id, status: dispute.status || '' },
  });

  // Never restore if order was refunded in the interim
  if (order.status === 'refunded') {
    return { handled: true, orderId: order.id, suppressed: true };
  }

  if (dispute.status === 'won' && order.status === 'disputed') {
    const restoredStatus = order.issuedAt ? 'completed' : 'active';
    const existingEnt = await db.selfStudyEntitlement.findUnique({ where: { orderId: order.id } });
    const expired = existingEnt?.expiresAt && new Date(existingEnt.expiresAt) <= now;

    await db.selfStudyOrder.update({
      where: { id: order.id },
      data: { status: restoredStatus },
    });

    await db.selfStudyEntitlement.upsert({
      where: { orderId: order.id },
      update: {
        status: expired ? 'expired' : 'active',
        revokedAt: null,
        revokedReason: '',
      },
      create: {
        orderId: order.id,
        status: 'active',
        grantedAt: order.paidAt || now,
        revokedReason: '',
      },
    });
    return { handled: true, orderId: order.id, status: restoredStatus };
  }

  if (dispute.status === 'lost') {
    await db.selfStudyOrder.update({
      where: { id: order.id },
      data: { status: 'chargeback_lost' },
    });
    await db.selfStudyEntitlement.upsert({
      where: { orderId: order.id },
      update: {
        status: 'revoked',
        revokedAt: now,
        revokedReason: 'chargeback_lost',
      },
      create: {
        orderId: order.id,
        status: 'revoked',
        grantedAt: now,
        revokedAt: now,
        revokedReason: 'chargeback_lost',
      },
    });
    return { handled: true, orderId: order.id, status: 'chargeback_lost' };
  }

  return { handled: true, orderId: order.id, status: order.status };
}

module.exports = {
  PRODUCT_LINE,
  isSelfStudyCheckoutSession,
  isSelfStudyCharge,
  isSelfStudyDispute,
  handleCheckoutCompleted,
  handleChargeRefunded,
  handleDisputeCreated,
  handleDisputeClosed,
};
