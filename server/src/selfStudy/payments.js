// Minimal Node 20 compatibility shim for the verbatim pedagogical modules
// (course.js, diagnostic.js, remediation.js, delayedReview.js, independentCheck.js)
// which import { StudyError } from './payments'.
const { StudyError, sha256, getOffer } = require('./config');

module.exports = {
  StudyError,
  digest: sha256,
  offer: getOffer(),
};
