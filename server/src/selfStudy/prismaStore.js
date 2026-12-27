const { computeMasteryDelta } = require('./masteryDelta');
// Node 20 + Prisma 5.22 PostgreSQL store for the isolated Non-Credit Self-Study subsystem.
// Replaces the prototype's node:sqlite store with async Serializable Prisma transactions.
// Strictly isolated: zero reads or writes to Student, ParentAccount, Subscription, or Application.
const { randomBytes } = require('crypto');
const { Prisma } = require('@prisma/client');

const defaultPrisma = require('../lib/prisma');
const { publicCourse, grade, buildUnitsCatalogResponse } = require('./course');
const { classify, diagnosticView } = require('./diagnostic');
const { viewRemediation, advanceRemediation } = require('./remediation');
const { viewCheck, recordCheck } = require('./independentCheck');
const {
  viewDelayedReview,
  recordDelayedReview,
  viewWeeklyReview,
  recordWeeklyReview,
} = require('./delayedReview');
const {
  StudyError,
  RECOVERY_TOKEN_TTL_MS,
  HANDOFF_CODE_TTL_MS,
  getOffer,
  sha256,
  normalizeEmail,
  hmacEmail,
  ownerHashOf,
  monthOf,
  isEntitlementActive,
  isEntitlementExpired,
} = require('./config');

const ORDER_INCLUDE = {
  entitlement: true,
  progress: true,
  parentChannel: true,
  recoveryCode: true,
};

function formatHumanCode(prefix, bytesCount) {
  const hex = randomBytes(bytesCount).toString('hex').toUpperCase();
  const chunks = hex.match(/.{1,4}/g) || [hex];
  return `${prefix}-${chunks.join('-')}`;
}

async function withSerializableRetry(db, fn, maxRetries = 3) {
  const isolationLevel = Prisma?.TransactionIsolationLevel?.Serializable || 'Serializable';
  let attempt = 0;
  while (true) {
    try {
      return await db.$transaction(fn, { isolationLevel, timeout: 15000 });
    } catch (err) {
      if (err && err.code === 'P2034' && attempt < maxRetries) {
        attempt += 1;
        continue;
      }
      throw err;
    }
  }
}

function buildStateView(order, { trialCompleted, isLearnerAlias, hasMoved, now, offer }) {
  const active = isEntitlementActive(order, now);
  const expired = isEntitlementExpired(order, now);
  const unlocked = active;
  const progress = unlocked && order?.progress ? order.progress : {};
  const completedLessons = Array.isArray(progress.completedLessons) ? progress.completedLessons : [];
  const assignment = progress.assignment || null;
  const exam = progress.exam || null;
  const score = unlocked ? (order.score ?? null) : null;

  const course = {
    ...publicCourse,
    lessons: unlocked
      ? publicCourse.lessons
      : publicCourse.lessons.map(({ id, title }) => ({ id, title })),
    assignment: completedLessons.length === publicCourse.lessons.length ? publicCourse.assignment : [],
    exam: assignment?.passed ? publicCourse.exam : [],
  };

  let status = 'visitor';
  if (order) {
    if (expired) status = 'expired';
    else status = order.status;
  } else if (hasMoved) {
    status = 'moved';
  }

  return {
    mode: 'production',
    offer: {
      sku: offer.sku,
      title: offer.title,
      currency: offer.currency,
      amountCents: offer.amountCents,
      accessDays: offer.accessDays,
    },
    course,
    trialCompleted: Boolean(trialCompleted),
    isLearnerAlias: Boolean(isLearnerAlias),
    status,
    orderId: isLearnerAlias ? null : (order?.id ?? null),
    entitlement: order?.entitlement
      ? {
          status: expired ? 'expired' : order.entitlement.status,
          expiresAt: order.entitlement.expiresAt ? new Date(order.entitlement.expiresAt).toISOString() : null,
          revokedReason: order.entitlement.revokedReason || '',
        }
      : null,
    completedLessons,
    assignment,
    exam,
    grade: score,
    ...(unlocked
      ? {
          diagnostic: diagnosticView(progress.diagnostic || null),
          remediation: viewRemediation(progress.diagnostic || null, progress.remediation || null),
          independentCheck: viewCheck(
            progress.diagnostic || null,
            progress.remediation || null,
            progress.independentCheck || null
          ),
          delayedReview: viewDelayedReview(
            progress.diagnostic || null,
            progress.remediation || null,
            progress.independentCheck || null,
            progress.delayedReview || null,
            now
          ),
          weeklyReview: viewWeeklyReview(
            progress.diagnostic || null,
            progress.remediation || null,
            progress.independentCheck || null,
            progress.weeklyReview || null,
            now
          ),
        }
      : {}),
    ...(order && !isLearnerAlias
      ? {
          parentChannelBound: Boolean(order.parentChannel),
          hasRecoveryCard: Boolean(order.recoveryCode),
        }
      : {}),
    masteryDelta: computeMasteryDelta(progress),
    appliedHandoff: progress?.delayedReview?.handoffMeta || null,
    certificate:
      order?.status === 'completed' && order.receiptCode
        ? {
            id: order.receiptCode,
            issuedAt: order.issuedAt ? new Date(order.issuedAt).toISOString() : null,
            grade: order.score,
            courseId: publicCourse.id,
            nonCredit: true,
          }
        : null,
  };
}

function createPrismaSelfStudyStore({ db = defaultPrisma, clock = () => new Date(), env = process.env } = {}) {
  const offerFor = () => getOffer(env);

  async function findByParentSession(tx, sessionHash) {
    const ps = await tx.selfStudyParentSession.findUnique({
      where: { sessionHash },
      include: { order: { include: ORDER_INCLUDE } },
    });
    if (!ps) return { order: null, moved: false };
    if (ps.currentForOrderId && ps.currentForOrderId === ps.orderId) {
      return { order: ps.order, moved: false };
    }
    return { order: null, moved: true };
  }

  async function findBySession(tx, token) {
    const sessionHash = ownerHashOf(token);
    const parentHit = await findByParentSession(tx, sessionHash);
    if (parentHit.order) {
      return { order: parentHit.order, isLearnerAlias: false, moved: false, sessionHash };
    }
    const alias = await tx.selfStudyLearnerAlias.findUnique({
      where: { tokenHash: sessionHash },
      include: { order: { include: ORDER_INCLUDE } },
    });
    if (alias?.order) {
      return { order: alias.order, isLearnerAlias: true, moved: false, sessionHash };
    }
    return { order: null, isLearnerAlias: false, moved: parentHit.moved, sessionHash };
  }

  async function buildStateInTx(tx, token) {
    const now = clock();
    const offer = offerFor();
    const { order, isLearnerAlias, moved, sessionHash } = await findBySession(tx, token);
    const trialOwner = order ? order.ownerHash : sessionHash;
    const trialStart = await tx.selfStudyStart.findUnique({
      where: {
        ownerHash_sku_stage: {
          ownerHash: trialOwner,
          sku: offer.sku,
          stage: 'trial',
        },
      },
    });
    return buildStateView(order, {
      trialCompleted: Boolean(trialStart),
      isLearnerAlias,
      hasMoved: moved,
      now,
      offer,
    });
  }

  async function getState(token) {
    ownerHashOf(token); // fail fast on malformed token before touching DB
    return withSerializableRetry(db, (tx) => buildStateInTx(tx, token));
  }

  async function recordTrial(token) {
    const sessionHash = ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const offer = offerFor();
      const { order, moved } = await findBySession(tx, token);
      if (!order && !moved) {
        await tx.selfStudyStart.upsert({
          where: {
            ownerHash_sku_stage: {
              ownerHash: sessionHash,
              sku: offer.sku,
              stage: 'trial',
            },
          },
          update: {},
          create: {
            ownerHash: sessionHash,
            sku: offer.sku,
            stage: 'trial',
            month: monthOf(clock()),
          },
        });
      }
      return buildStateInTx(tx, token);
    });
  }

  async function createOrReusePendingOrder(token) {
    const sessionHash = ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const offer = offerFor();
      const { order, isLearnerAlias, moved } = await findBySession(tx, token);
      if (isLearnerAlias) {
        throw new StudyError(403, 'PARENT_SESSION_REQUIRED', 'Checkout requires the parent browser session.');
      }
      if (moved) {
        throw new StudyError(409, 'SESSION_MOVED', 'This self-study session has moved to another device.');
      }
      if (order) {
        if (isEntitlementActive(order, now)) {
          throw new StudyError(409, 'ALREADY_ACTIVE', 'This session already has active self-study access.');
        }
        if (order.status === 'pending') {
          return order;
        }
        throw new StudyError(409, 'ORDER_EXISTS', `Cannot start checkout while order status is ${order.status}.`);
      }

      const created = await tx.selfStudyOrder.create({
        data: {
          ownerHash: sessionHash,
          sku: offer.sku,
          amountCents: offer.amountCents,
          currency: offer.currency,
          status: 'pending',
          parentSessions: {
            create: {
              sessionHash,
              currentForOrderId: undefined, // set immediately after id exists
            },
          },
        },
      });

      await tx.selfStudyParentSession.update({
        where: { sessionHash },
        data: { currentForOrderId: created.id },
      });

      await tx.selfStudyStart.upsert({
        where: {
          ownerHash_sku_stage: {
            ownerHash: sessionHash,
            sku: offer.sku,
            stage: 'checkout',
          },
        },
        update: {},
        create: {
          ownerHash: sessionHash,
          sku: offer.sku,
          stage: 'checkout',
          month: monthOf(now),
        },
      });

      return created;
    });
  }

  async function saveCheckoutSessionId(orderId, stripeCheckoutSessionId) {
    return db.selfStudyOrder.update({
      where: { id: orderId },
      data: { stripeCheckoutSessionId },
    });
  }

  async function requireActiveOrderInTx(tx, token) {
    const now = clock();
    const hit = await findBySession(tx, token);
    if (!hit.order) {
      if (hit.moved) throw new StudyError(409, 'SESSION_MOVED', 'Access has moved to another device.');
      throw new StudyError(403, 'ACCESS_REQUIRED', 'Active self-study access is required.');
    }
    if (isEntitlementExpired(hit.order, now)) {
      throw new StudyError(403, 'ENTITLEMENT_EXPIRED', 'Self-study access window has expired.');
    }
    if (!isEntitlementActive(hit.order, now)) {
      throw new StudyError(403, 'ACCESS_REQUIRED', 'Active self-study access is required.');
    }
    return { ...hit, now };
  }

  async function ensureProgressInTx(tx, order) {
    if (order.progress) return order.progress;
    return tx.selfStudyProgress.create({
      data: { orderId: order.id, completedLessons: [] },
    });
  }

  async function completeLesson(token, lessonId) {
    ownerHashOf(token);
    if (!publicCourse.lessons.some((l) => l.id === lessonId)) {
      throw new StudyError(400, 'UNKNOWN_LESSON', 'Unknown lesson ID.');
    }
    return withSerializableRetry(db, async (tx) => {
      const { order } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      const completed = Array.isArray(prog.completedLessons) ? [...prog.completedLessons] : [];
      if (!completed.includes(lessonId)) {
        completed.push(lessonId);
        await tx.selfStudyProgress.update({
          where: { orderId: order.id },
          data: { completedLessons: completed },
        });
      }
      return buildStateInTx(tx, token);
    });
  }

  async function diagnose(token, answers) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const { order, now } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      if (prog.diagnostic) return buildStateInTx(tx, token);
      const result = classify(answers);
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: { diagnostic: { ...result, recordedAt: now.toISOString() } },
      });
      return buildStateInTx(tx, token);
    });
  }

  async function remediate(token, stage, answer) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const { order } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      const next = advanceRemediation(prog.diagnostic || null, prog.remediation || null, stage, answer);
      if (!next) {
        throw new StudyError(409, 'REMEDIATION_NOT_READY', 'Remediation step is not available.');
      }
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: { remediation: next },
      });
      return buildStateInTx(tx, token);
    });
  }

  async function submitIndependentCheck(token, questionId, answer) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const { order, now } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      const next = recordCheck(
        prog.diagnostic || null,
        prog.remediation || null,
        prog.independentCheck || null,
        questionId,
        answer,
        now
      );
      if (!next) {
        throw new StudyError(409, 'INDEPENDENT_CHECK_NOT_READY', 'Independent check is not ready.');
      }
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: { independentCheck: next },
      });
      return buildStateInTx(tx, token);
    });
  }

  async function submitDelayedReview(token, questionId, answer) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const { order, now } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      const next = recordDelayedReview(
        prog.diagnostic || null,
        prog.remediation || null,
        prog.independentCheck || null,
        prog.delayedReview || null,
        questionId,
        answer,
        now
      );
      if (!next) {
        throw new StudyError(409, 'DELAYED_REVIEW_NOT_READY', 'Delayed review is not ready.');
      }
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: { delayedReview: next },
      });
      return buildStateInTx(tx, token);
    });
  }

  async function getSessionOrderId(token) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const { order } = await findBySession(tx, token);
      return order?.id || null;
    });
  }

  async function submitMicroCheck(token, { misconceptionId, answerIndex, expectedIndex, reflection = null, seed = 'mc-1' }) {
    ownerHashOf(token);
    let evaluation;
    try {
      evaluation = evaluateMicroCheck({ misconceptionId, answerIndex, expectedIndex, reflection });
    } catch (err) {
      throw new StudyError(400, 'INVALID_MICRO_CHECK', err.message);
    }

    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const { order } = await findBySession(tx, token);
      if (!order || !isEntitlementActive(order, now)) {
        return { evaluation, mastery: null };
      }
      const prog = await ensureProgressInTx(tx, order);
      const currentMastery = extractMasteryMap(prog.delayedReview);
      const nextMastery = updateMisconceptionMastery(currentMastery, {
        misconceptionId,
        correct: evaluation.passed,
        nowIso: now.toISOString(),
        seed,
      });
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: {
          delayedReview: mergeMasteryIntoDelayedReview(prog.delayedReview, nextMastery),
        },
      });
      return {
        evaluation,
        mastery: nextMastery[misconceptionId],
      };
    });
  }

  async function getMisconceptionReviewQueue(token) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const { order } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      const masteryMap = extractMasteryMap(prog.delayedReview);
      return buildMisconceptionReviewQueue(masteryMap, now.toISOString());
    });
  }

  async function submitMisconceptionReview(token, { misconceptionId, correct, answerIndex, expectedIndex, seed = 'rev' }) {
    ownerHashOf(token);
    const isCorrect = typeof correct === 'boolean'
      ? correct
      : (Number.isInteger(answerIndex) && Number.isInteger(expectedIndex) ? answerIndex === expectedIndex : null);
    if (typeof isCorrect !== 'boolean') {
      throw new StudyError(400, 'INVALID_REVIEW_SUBMISSION', 'Provide correct (boolean) or answerIndex and expectedIndex.');
    }

    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const { order } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      const currentMastery = extractMasteryMap(prog.delayedReview);
      let nextMastery;
      try {
        nextMastery = updateMisconceptionMastery(currentMastery, {
          misconceptionId,
          correct: isCorrect,
          nowIso: now.toISOString(),
          seed,
        });
      } catch (err) {
        throw new StudyError(400, 'INVALID_MISCONCEPTION_ID', err.message);
      }
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: {
          delayedReview: mergeMasteryIntoDelayedReview(prog.delayedReview, nextMastery),
        },
      });
      const queue = buildMisconceptionReviewQueue(nextMastery, now.toISOString());
      return {
        misconceptionId,
        correct: isCorrect,
        mastery: nextMastery[misconceptionId],
        queue,
      };
    });
  }

  async function submitWeeklyReview(token, questionId, answer) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const { order, now } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      const next = recordWeeklyReview(
        prog.diagnostic || null,
        prog.remediation || null,
        prog.independentCheck || null,
        prog.weeklyReview || null,
        questionId,
        answer,
        now
      );
      if (!next) {
        throw new StudyError(409, 'WEEKLY_REVIEW_NOT_READY', 'Weekly review is not ready.');
      }
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: { weeklyReview: next },
      });
      return buildStateInTx(tx, token);
    });
  }

  async function submitAssessment(token, kind, answers) {
    ownerHashOf(token);
    if (!['assignment', 'exam'].includes(kind)) {
      throw new StudyError(400, 'INVALID_ASSESSMENT', 'Assessment must be assignment or exam.');
    }
    return withSerializableRetry(db, async (tx) => {
      const { order, now } = await requireActiveOrderInTx(tx, token);
      const prog = await ensureProgressInTx(tx, order);
      const completedLessons = Array.isArray(prog.completedLessons) ? prog.completedLessons : [];
      if (kind === 'assignment' && completedLessons.length < publicCourse.lessons.length) {
        throw new StudyError(409, 'LESSONS_INCOMPLETE', 'Complete all lessons before submitting the assignment.');
      }
      if (kind === 'exam' && !prog.assignment?.passed) {
        throw new StudyError(409, 'ASSIGNMENT_REQUIRED', 'Pass the assignment before taking the exam.');
      }

      const attemptDigest = sha256(JSON.stringify({ kind, answers }));
      await tx.selfStudyAttempt.upsert({
        where: { orderId_kind_digest: { orderId: order.id, kind, digest: attemptDigest } },
        update: {},
        create: { orderId: order.id, kind, digest: attemptDigest },
      });

      const graded = grade(kind, answers);
      const updateProg = kind === 'assignment' ? { assignment: graded } : { exam: graded };
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: updateProg,
      });

      if (kind === 'exam' && graded.passed && order.status !== 'completed') {
        const receiptCode = order.receiptCode || formatHumanCode('GIIS-NC', 6);
        await tx.selfStudyOrder.update({
          where: { id: order.id },
          data: {
            status: 'completed',
            score: graded.score,
            receiptCode,
            issuedAt: now,
          },
        });
      }

      return buildStateInTx(tx, token);
    });
  }

  // ── Learner Device Handoff (10-minute one-time pairing code) ────────────────

  async function createHandoff(token) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const { order, isLearnerAlias, now } = await requireActiveOrderInTx(tx, token);
      if (isLearnerAlias) {
        throw new StudyError(403, 'PARENT_SESSION_REQUIRED', 'Only the parent browser can create a learner handoff code.');
      }
      const code = formatHumanCode('GIIS-L', 4);
      const codeDigest = sha256(code);
      const expiresAt = new Date(now.getTime() + HANDOFF_CODE_TTL_MS);
      await tx.selfStudyHandoff.upsert({
        where: { orderId: order.id },
        update: { codeDigest, expiresAt },
        create: { orderId: order.id, codeDigest, expiresAt },
      });
      return { code, expiresAt: expiresAt.toISOString() };
    });
  }

  async function redeemHandoff(token, rawCode) {
    const sessionHash = ownerHashOf(token);
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) throw new StudyError(400, 'INVALID_CODE', 'Handoff code is required.');

    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const existing = await findBySession(tx, token);
      if (existing.order || existing.moved) {
        throw new StudyError(409, 'VISITOR_REQUIRED', 'Redeem a learner handoff code from a fresh browser.');
      }
      const handoff = await tx.selfStudyHandoff.findUnique({
        where: { codeDigest: sha256(code) },
        include: { order: { include: ORDER_INCLUDE } },
      });
      if (!handoff || new Date(handoff.expiresAt) <= now) {
        throw new StudyError(404, 'HANDOFF_INVALID', 'Handoff code is invalid or expired.');
      }
      if (!isEntitlementActive(handoff.order, now)) {
        throw new StudyError(403, 'ACCESS_REQUIRED', 'Associated self-study access is not active.');
      }
      await tx.selfStudyLearnerAlias.upsert({
        where: { orderId: handoff.orderId },
        update: { tokenHash: sessionHash },
        create: { orderId: handoff.orderId, tokenHash: sessionHash },
      });
      await tx.selfStudyHandoff.delete({ where: { orderId: handoff.orderId } });
      return buildStateInTx(tx, token);
    });
  }

  // ── Optional Offline Recovery Card ──────────────────────────────────────────

  async function issueRecoveryCard(token) {
    ownerHashOf(token);
    return withSerializableRetry(db, async (tx) => {
      const { order, isLearnerAlias } = await requireActiveOrderInTx(tx, token);
      if (isLearnerAlias) {
        throw new StudyError(403, 'PARENT_SESSION_REQUIRED', 'Only the parent browser can issue a recovery card.');
      }
      const code = formatHumanCode('GIIS-P', 8);
      await tx.selfStudyRecoveryCode.upsert({
        where: { orderId: order.id },
        update: { codeHash: sha256(code) },
        create: { orderId: order.id, codeHash: sha256(code) },
      });
      return { code };
    });
  }

  async function transferParentSessionInTx(tx, orderId, newSessionHash, now, eventType, metadata) {
    // 1. Demote any current parent session for this order (frees nullable @unique currentForOrderId)
    await tx.selfStudyParentSession.updateMany({
      where: { orderId, currentForOrderId: orderId },
      data: { currentForOrderId: null },
    });
    // 2. Promote the confirming browser as the sole current parent session
    await tx.selfStudyParentSession.upsert({
      where: { sessionHash: newSessionHash },
      update: { orderId, currentForOrderId: orderId },
      create: { sessionHash: newSessionHash, orderId, currentForOrderId: orderId },
    });
    // 3. Invalidate ephemeral handoff & offline recovery codes
    await tx.selfStudyHandoff.deleteMany({ where: { orderId } });
    await tx.selfStudyRecoveryCode.deleteMany({ where: { orderId } });
    // 4. Audit trail
    await tx.selfStudyEvent.create({
      data: {
        orderId,
        type: eventType,
        payloadDigest: sha256(`${eventType}:${orderId}:${newSessionHash}:${now.toISOString()}`),
        metadata: metadata || {},
      },
    });
  }

  async function recoverWithCard(token, rawCode) {
    const newSessionHash = ownerHashOf(token);
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) throw new StudyError(400, 'INVALID_CODE', 'Recovery code is required.');

    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const existing = await findBySession(tx, token);
      if (existing.order) {
        throw new StudyError(409, 'VISITOR_REQUIRED', 'This browser already holds a self-study session.');
      }
      const card = await tx.selfStudyRecoveryCode.findUnique({
        where: { codeHash: sha256(code) },
        include: { order: { include: ORDER_INCLUDE } },
      });
      if (!card || !isEntitlementActive(card.order, now)) {
        throw new StudyError(404, 'RECOVERY_INVALID', 'Recovery card is invalid or access is no longer active.');
      }
      await transferParentSessionInTx(tx, card.orderId, newSessionHash, now, 'recovery_card_transferred');
      return buildStateInTx(tx, token);
    });
  }

  // ── Cross-Device Parent Email Recovery (15-min single-use magic link) ───────

  async function startEmailRecovery(token, rawEmail) {
    const requestSessionHash = ownerHashOf(token);
    const normalized = normalizeEmail(rawEmail);
    if (!normalized) {
      throw new StudyError(400, 'INVALID_EMAIL', 'Please enter a valid email address.');
    }
    const emailHash = hmacEmail(normalized, env);

    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const channels = await tx.selfStudyParentChannel.findMany({
        where: { emailHash },
        include: {
          order: {
            include: {
              entitlement: true,
              parentSessions: { where: { currentForOrderId: { not: null } } },
            },
          },
        },
        orderBy: { verifiedAt: 'desc' },
      });

      const match = channels.find((ch) => isEntitlementActive(ch.order, now));
      if (!match) {
        return { sent: false };
      }

      const order = match.order;
      const currentParent = order.parentSessions[0];
      if (!currentParent) {
        return { sent: false };
      }

      // Clean up expired tokens for this order
      await tx.selfStudyRecoveryToken.deleteMany({
        where: { orderId: order.id, expiresAt: { lte: now } },
      });

      const rawToken = randomBytes(32).toString('hex');
      const tokenHash = sha256(rawToken);
      const expiresAt = new Date(now.getTime() + RECOVERY_TOKEN_TTL_MS);

      await tx.selfStudyRecoveryToken.create({
        data: {
          orderId: order.id,
          purpose: 'restore',
          requestSessionHash,
          emailHash,
          parentSessionHash: currentParent.sessionHash,
          tokenHash,
          expiresAt,
        },
      });

      return {
        sent: true,
        email: normalized,
        rawToken,
        orderId: order.id,
        expiresAt: expiresAt.toISOString(),
        expiresMinutes: Math.round(RECOVERY_TOKEN_TTL_MS / 60000),
      };
    });
  }

  async function confirmEmailRecovery(token, rawToken) {
    const newSessionHash = ownerHashOf(token);
    const trimmed = String(rawToken || '').trim();
    if (!trimmed || !/^[a-f0-9]{64}$/.test(trimmed)) {
      throw new StudyError(400, 'INVALID_RECOVERY_TOKEN', 'Recovery link is invalid or malformed.');
    }

    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const tokenHash = sha256(trimmed);

      const tokenRow = await tx.selfStudyRecoveryToken.findUnique({
        where: { tokenHash },
        include: {
          order: {
            include: {
              ...ORDER_INCLUDE,
              parentSessions: { where: { currentForOrderId: { not: null } } },
            },
          },
        },
      });

      if (!tokenRow) {
        throw new StudyError(404, 'RECOVERY_TOKEN_NOT_FOUND', 'Recovery link is invalid.');
      }
      if (tokenRow.usedAt) {
        throw new StudyError(410, 'RECOVERY_TOKEN_USED', 'This recovery link has already been used.');
      }
      if (new Date(tokenRow.expiresAt) <= now) {
        throw new StudyError(410, 'RECOVERY_TOKEN_EXPIRED', 'This recovery link has expired. Please request a new one.');
      }
      if (!isEntitlementActive(tokenRow.order, now)) {
        throw new StudyError(403, 'ACCESS_REQUIRED', 'Self-study access for this order is no longer active.');
      }

      const currentParent = tokenRow.order.parentSessions[0];
      if (!currentParent || currentParent.sessionHash !== tokenRow.parentSessionHash) {
        throw new StudyError(409, 'RECOVERY_TOKEN_STALE', 'Access was already transferred. Request a new recovery link if needed.');
      }

      // Mark this token used AND invalidate all other unused tokens for the order
      await tx.selfStudyRecoveryToken.update({
        where: { id: tokenRow.id },
        data: { usedAt: now },
      });
      await tx.selfStudyRecoveryToken.updateMany({
        where: { orderId: tokenRow.orderId, usedAt: null, id: { not: tokenRow.id } },
        data: { usedAt: now },
      });

      await transferParentSessionInTx(tx, tokenRow.orderId, newSessionHash, now, 'recovery_transferred', {
        purpose: tokenRow.purpose,
      });

      return buildStateInTx(tx, token);
    });
  }

  // ── Public Non-Credit Receipt Verification ──────────────────────────────────

  async function verifyReceipt(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return null;
    const order = await db.selfStudyOrder.findUnique({
      where: { receiptCode: code },
      select: {
        receiptCode: true,
        sku: true,
        status: true,
        score: true,
        issuedAt: true,
      },
    });
    if (!order || order.status !== 'completed') return null;
    return {
      valid: true,
      nonCredit: true,
      receiptCode: order.receiptCode,
      courseId: publicCourse.id,
      sku: order.sku,
      score: order.score,
      issuedAt: order.issuedAt ? new Date(order.issuedAt).toISOString() : null,
    };
  }

  // ── Aggregate Zero-PII Admin Metrics ────────────────────────────────────────

  async function getMetrics(month) {
    const targetMonth = month && /^\d{4}-\d{2}$/.test(month) ? month : monthOf(clock());
    const offer = offerFor();
    const [starts, orders] = await Promise.all([
      db.selfStudyStart.groupBy({
        by: ['stage'],
        where: { sku: offer.sku, month: targetMonth },
        _count: { _all: true },
      }),
      db.selfStudyOrder.groupBy({
        by: ['status'],
        where: { sku: offer.sku, paidMonth: targetMonth },
        _count: { _all: true },
      }),
    ]);

    const stageCounts = Object.fromEntries(starts.map((s) => [s.stage, s._count._all]));
    const statusCounts = Object.fromEntries(orders.map((o) => [o.status, o._count._all]));
    const active = statusCounts.active || 0;
    const completed = statusCounts.completed || 0;
    const refunded = statusCounts.refunded || 0;
    const disputed = statusCounts.disputed || 0;
    const chargebackLost = statusCounts.chargeback_lost || 0;

    return {
      month: targetMonth,
      sku: offer.sku,
      trialStarts: stageCounts.trial || 0,
      checkoutStarts: stageCounts.checkout || 0,
      paidTotal: active + completed + refunded + disputed + chargebackLost,
      active,
      completed,
      refunded,
      disputed,
      chargebackLost,
      netPaid: active + completed,
    };
  }


  async function applyTryHandoff(token, handoffToken) {
    const cleaned = String(handoffToken || '').trim();
    if (!cleaned || cleaned.length > 128) {
      throw new StudyError(400, 'INVALID_HANDOFF_TOKEN', 'Handoff token is invalid.');
    }
    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const order = await requireActiveOrderInTx(tx, token);
      const handoff = await tx.selfStudyTryHandoff.findUnique({ where: { token: cleaned } });
      if (!handoff || new Date(handoff.expiresAt) <= now) {
        throw new StudyError(404, 'HANDOFF_NOT_FOUND', 'Handoff token not found or expired.');
      }
      const progress = await ensureProgressInTx(tx, order);
      const existingMastery = extractMasteryMap(progress.delayedReview);
      const nextMastery = { ...existingMastery };
      const nowIso = now.toISOString();
      for (const id of handoff.misconceptionIds || []) {
        if (!nextMastery[id]) {
          nextMastery[id] = {
            misconceptionId: id,
            status: 'active',
            consecutiveCorrect: 0,
            intervalDays: 1,
            nextReviewAt: nowIso,
            attempts: 0,
            lastSeed: null,
            lastOutcome: null,
            updatedAt: nowIso,
          };
        }
      }
      const mergedDelayed = mergeMasteryIntoDelayedReview(progress.delayedReview, nextMastery);
      mergedDelayed.handoffMeta = {
        token: handoff.token,
        misconceptionIds: handoff.misconceptionIds || [],
        scoreCorrect: handoff.scoreCorrect,
        scoreTotal: handoff.scoreTotal,
        appliedAt: nowIso,
      };
      await tx.selfStudyProgress.update({
        where: { orderId: order.id },
        data: { delayedReview: mergedDelayed },
      });
      if (!handoff.claimedOrderId) {
        await tx.selfStudyTryHandoff.update({
          where: { token: handoff.token },
          data: { claimedOrderId: order.id },
        });
      }
      return buildStateInTx(tx, token);
    });
  }


  async function getUnitsCatalog(token) {
    let progress = null;
    if (token) {
      try {
        const found = await findBySession(db, token);
        const order = found?.order || null;
        if (order && isEntitlementActive(order, clock())) {
          progress = await db.selfStudyProgress.findUnique({ where: { orderId: order.id } });
        }
      } catch (_) {
        progress = null;
      }
    }
    return buildUnitsCatalogResponse(progress);
  }

  async function getOrIssueTuitionCredit(token) {
    return withSerializableRetry(db, async (tx) => {
      const now = clock();
      const order = await requireActiveOrderInTx(tx, token);
      const existing = await tx.selfStudyTuitionCredit.findUnique({
        where: { orderId: order.id },
      });
      if (existing) {
        const isExpired = new Date(existing.expiresAt) <= now;
        return {
          code: existing.code,
          amountCents: existing.amountCents,
          status: isExpired && existing.status === 'active' ? 'expired' : existing.status,
          valid: existing.status === 'active' && !isExpired,
          expiresAt: existing.expiresAt,
          redeemedAt: existing.redeemedAt,
        };
      }
      const code = 'GIIS-CREDIT-' + randomBytes(3).toString('hex').toUpperCase();
      const expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      const created = await tx.selfStudyTuitionCredit.create({
        data: {
          code,
          orderId: order.id,
          amountCents: order.amountCents || getOffer(env).amountCents,
          status: 'active',
          expiresAt,
        },
      });
      return {
        code: created.code,
        amountCents: created.amountCents,
        status: created.status,
        valid: true,
        expiresAt: created.expiresAt,
        redeemedAt: null,
      };
    });
  }

  async function verifyTuitionCredit(rawCode) {
    const cleaned = String(rawCode || '').trim().toUpperCase();
    if (!cleaned || cleaned.length > 64) return null;
    const row = await db.selfStudyTuitionCredit.findUnique({ where: { code: cleaned } });
    if (!row) return null;
    const now = clock();
    const isExpired = new Date(row.expiresAt) <= now;
    const effectiveStatus = isExpired && row.status === 'active' ? 'expired' : row.status;
    return {
      valid: effectiveStatus === 'active',
      code: row.code,
      amountCents: row.amountCents,
      status: effectiveStatus,
      expiresAt: row.expiresAt,
      redeemedAt: row.redeemedAt,
    };
  }

  return {
    getState,
    getUnitsCatalog,
    getOrIssueTuitionCredit,
    verifyTuitionCredit,
    applyTryHandoff,
    recordTrial,
    createOrReusePendingOrder,
    saveCheckoutSessionId,
    completeLesson,
    diagnose,
    remediate,
    submitIndependentCheck,
    submitDelayedReview,
    submitWeeklyReview,
    getSessionOrderId,
    submitMicroCheck,
    getMisconceptionReviewQueue,
    submitMisconceptionReview,
    submitAssessment,
    createHandoff,
    redeemHandoff,
    issueRecoveryCard,
    recoverWithCard,
    startEmailRecovery,
    confirmEmailRecovery,
    verifyReceipt,
    getMetrics,
  };
}

module.exports = {
  createPrismaSelfStudyStore,
  withSerializableRetry,
  buildStateView,
};
