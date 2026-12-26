import { getApiBase } from '../../../config/apiBase';

export class SelfStudyApiError extends Error {
  constructor(message, { status = 0, code = 'UNAVAILABLE' } = {}) {
    super(message || code);
    this.name = 'SelfStudyApiError';
    this.status = status;
    this.code = code;
  }
}

function buildUrl(path) {
  const base = getApiBase();
  const cleanPath = path.startsWith('/') ? path : '/' + path;
  return base + '/api/self-study' + cleanPath;
}

async function callApi(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  let response;
  try {
    response = await fetch(buildUrl(path), {
      method,
      headers,
      credentials: 'include',
      cache: 'no-store',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new SelfStudyApiError('Unable to reach the self-study service.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (!response.ok) {
    throw new SelfStudyApiError(data?.error || 'Request failed.', {
      status: response.status,
      code: data?.code || 'HTTP_' + response.status,
    });
  }
  return data;
}

export function fetchHealth() {
  return callApi('/health');
}

export function fetchState() {
  return callApi('/state');
}

export function recordTrial() {
  return callApi('/trial', { method: 'POST', body: {} });
}

export function createCheckout({ email } = {}) {
  const payload = { serviceIntent: 'self-study' };
  const trimmed = typeof email === 'string' ? email.trim() : '';
  if (trimmed) payload.email = trimmed;
  return callApi('/checkout', { method: 'POST', body: payload });
}

export function postSelfStudyAction(action, body = {}) {
  const clean = String(action || '').replace(/^\/+/, '');
  return callApi('/' + clean, { method: 'POST', body });
}

export function startEmailRecovery({ email, lang = 'en' }) {
  return callApi('/recovery/start', {
    method: 'POST',
    body: { email: String(email || '').trim(), lang: lang === 'zh' ? 'zh' : 'en' },
  });
}

export function confirmEmailRecovery(token) {
  return callApi('/recovery/confirm', {
    method: 'POST',
    body: { token: String(token || '').trim() },
  });
}

export async function verifyReceipt(code) {
  const clean = String(code || '').trim();
  if (!clean) {
    return { valid: false };
  }
  try {
    return await callApi('/verify/' + encodeURIComponent(clean));
  } catch (err) {
    if (err instanceof SelfStudyApiError && err.status === 404) {
      return { valid: false, code: err.code };
    }
    throw err;
  }
}

export function redirectToCheckoutUrl(url) {
  if (typeof window !== 'undefined' && url) {
    window.location.assign(url);
  }
}

export function requestAlternativeExplanation({
  itemId,
  misconceptionId,
  stepBroken,
  stepsIntact,
  studentAttempt,
  lang = 'en',
  style = 'counterexample',
}) {
  return callApi('/explain', {
    method: 'POST',
    body: { itemId, misconceptionId, stepBroken, stepsIntact, studentAttempt, lang, style },
  });
}

export function startAdaptiveMicroCheck({ misconceptionId, itemId, seed }) {
  return callApi('/micro-check/start', {
    method: 'POST',
    body: { misconceptionId, itemId, seed },
  });
}

export function submitAdaptiveMicroCheck({ misconceptionId, answerIndex, expectedIndex, reflection, seed }) {
  return callApi('/micro-check/submit', {
    method: 'POST',
    body: { misconceptionId, answerIndex, expectedIndex, reflection, seed },
  });
}

export function fetchReviewQueue() {
  return callApi('/review-queue');
}

export function submitReviewQueueItem({ misconceptionId, correct, answerIndex, expectedIndex, seed }) {
  return callApi('/review-queue/submit', {
    method: 'POST',
    body: { misconceptionId, correct, answerIndex, expectedIndex, seed },
  });
}

export async function fetchTryHandoff(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const base = getApiBase();
  let response;
  try {
    response = await fetch(base + '/api/public/try-handoff/' + encodeURIComponent(clean), {
      method: 'GET',
      cache: 'no-store',
    });
  } catch (_) {
    return null;
  }
  if (!response.ok) return null;
  try {
    return await response.json();
  } catch (_) {
    return null;
  }
}

export function applyTryHandoff(token) {
  return callApi('/handoff/apply', {
    method: 'POST',
    body: { token: String(token || '').trim() },
  });
}

export function fetchUnits() {
  return callApi('/units');
}

export function fetchUnitPractice(unitSlug, { seed, misconceptionId } = {}) {
  const params = new URLSearchParams();
  if (seed) params.set('seed', String(seed));
  if (misconceptionId) params.set('misconceptionId', String(misconceptionId));
  const qs = params.toString() ? '?' + params.toString() : '';
  return callApi('/units/' + encodeURIComponent(unitSlug) + '/practice' + qs);
}

export function fetchOffers() {
  return callApi('/offers');
}

export function fetchTuitionCredit() {
  return callApi('/tuition-credit');
}

export function gradeExpression({ studentInput, expectedExpression, variables, knownDistractors }) {
  return callApi('/grade-expression', {
    method: 'POST',
    body: { studentInput, expectedExpression, variables, knownDistractors },
  });
}

export function reportMisconceptionTelemetry({
  event,
  subject = 'algebra-1',
  itemId,
  misconceptionId,
  lang = 'en',
}) {
  if (!event || !itemId || !misconceptionId) return Promise.resolve(false);
  const base = getApiBase();
  return fetch(base + '/api/public/misconception-telemetry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, subject, itemId, misconceptionId, lang: lang === 'zh' ? 'zh' : 'en' }),
  })
    .then((r) => r.ok)
    .catch(() => false);
}
