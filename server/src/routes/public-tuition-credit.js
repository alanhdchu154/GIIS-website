'use strict';

const express = require('express');
const prisma = require('../lib/prisma');
const { createPrismaSelfStudyStore } = require('../selfStudy/prismaStore');

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function createPublicTuitionCreditRouter({ store, db = prisma, env = process.env } = {}) {
  const router = express.Router();
  const studyStore = store || createPrismaSelfStudyStore({ db, env });

  // Non-PII validity & credit amount verification for GIIS full-school tuition credit codes
  router.get('/tuition-credit/verify/:code', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const result = await studyStore.verifyTuitionCredit(req.params.code);
    if (!result) {
      return res.status(404).json({
        valid: false,
        code: 'TUITION_CREDIT_NOT_FOUND',
        error: 'Tuition credit code not found.',
      });
    }
    return res.json(result);
  }));

  return router;
}

const defaultRouter = createPublicTuitionCreditRouter();
defaultRouter.createPublicTuitionCreditRouter = createPublicTuitionCreditRouter;

module.exports = defaultRouter;
