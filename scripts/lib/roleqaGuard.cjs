'use strict';

/**
 * Strict fail-closed production guard for Role QA local isolated DB seeding.
 *
 * This module MUST be invoked before creating a PrismaClient or opening any
 * database connection. Any ambiguity fails closed with an Error carrying a
 * machine-readable `code`.
 */

const ALLOWED_LOCAL_HOSTS = Object.freeze(
  new Set(['localhost', '127.0.0.1', '::1', '[::1]'])
);

const FORBIDDEN_NODE_ENVS = Object.freeze(
  new Set(['production', 'prod', 'staging', 'stage'])
);

const CLOUD_RUNTIME_ENV_KEYS = Object.freeze([
  'AWS_EXECUTION_ENV',
  'AWS_LAMBDA_FUNCTION_NAME',
  'LIGHTSAIL',
  'LIGHTSAIL_DEPLOYMENT',
  'RENDER',
  'FLY_APP_NAME',
  'HEROKU_APP_NAME',
  'VERCEL',
  'NETLIFY',
  'RAILWAY_ENVIRONMENT',
  'KUBERNETES_SERVICE_HOST',
]);

const FORBIDDEN_SSL_MODES = Object.freeze(
  new Set(['require', 'verify-ca', 'verify-full'])
);

// Matches standalone tokens like "prod", "production", "live", "staging", "stage", "master", "main"
const FORBIDDEN_DB_NAME_PATTERN = /(^|[_\-.])(prod|production|live|staging|stage|master|main)([_\-.]|$)/i;

function guardError(code, message) {
  const err = new Error(`[roleqa-guard] ${message}`);
  err.code = code;
  return err;
}

/**
 * Validates that DATABASE_URL points strictly to a local PostgreSQL database
 * and does not resemble a managed, TLS-required, or production database.
 *
 * @param {string | undefined} rawUrl
 * @returns {{ host: string, port: string, database: string }}
 */
function inspectDatabaseUrl(rawUrl) {
  const value = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!value) {
    throw guardError(
      'ROLEQA_GUARD_MISSING_DATABASE_URL',
      'DATABASE_URL is required and must explicitly point to an isolated local PostgreSQL database.'
    );
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw guardError(
      'ROLEQA_GUARD_INVALID_URL',
      'DATABASE_URL is not a valid URL.'
    );
  }

  const protocol = (parsed.protocol || '').toLowerCase();
  if (protocol !== 'postgres:' && protocol !== 'postgresql:') {
    throw guardError(
      'ROLEQA_GUARD_INVALID_PROTOCOL',
      `Unsupported DATABASE_URL protocol "${protocol}". Only local postgres:// or postgresql:// is allowed.`
    );
  }

  const hostname = (parsed.hostname || '').toLowerCase();
  if (!ALLOWED_LOCAL_HOSTS.has(hostname)) {
    throw guardError(
      'ROLEQA_GUARD_REMOTE_HOST',
      `Refusing to run against non-local database host "${hostname}". Only localhost / 127.0.0.1 / ::1 are permitted.`
    );
  }

  const sslMode = (parsed.searchParams.get('sslmode') || '').trim().toLowerCase();
  if (sslMode && FORBIDDEN_SSL_MODES.has(sslMode)) {
    throw guardError(
      'ROLEQA_GUARD_TLS_REQUIRED',
      `Refusing DATABASE_URL with sslmode="${sslMode}" (looks like a managed/production database).`
    );
  }

  const database = decodeURIComponent((parsed.pathname || '').replace(/^\/+/, '')).trim();
  if (!database) {
    throw guardError(
      'ROLEQA_GUARD_MISSING_DB_NAME',
      'DATABASE_URL must specify a local database name (e.g. giis_roleqa_local).'
    );
  }

  if (FORBIDDEN_DB_NAME_PATTERN.test(database)) {
    throw guardError(
      'ROLEQA_GUARD_FORBIDDEN_DB_NAME',
      `Refusing database name "${database}" because it resembles a production, staging, or live database.`
    );
  }

  return {
    host: hostname,
    port: parsed.port || '5432',
    database,
  };
}

/**
 * Enforces all production guards for the Role QA local seed script.
 *
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ ok: true, host: string, port: string, database: string }}
 */
function assertRoleQaLocalSeedAllowed(env = process.env) {
  const safeEnv = env || {};

  if (String(safeEnv.ROLEQA_SEED_ALLOW || '').trim() !== '1') {
    throw guardError(
      'ROLEQA_GUARD_FLAG_REQUIRED',
      'Explicit opt-in required: set ROLEQA_SEED_ALLOW=1 to run the Role QA local seed.'
    );
  }

  const nodeEnv = String(safeEnv.NODE_ENV || '').trim().toLowerCase();
  if (nodeEnv && FORBIDDEN_NODE_ENVS.has(nodeEnv)) {
    throw guardError(
      'ROLEQA_GUARD_FORBIDDEN_NODE_ENV',
      `Refusing to run when NODE_ENV="${safeEnv.NODE_ENV}". Local Role QA seed is forbidden in production/staging.`
    );
  }

  for (const key of CLOUD_RUNTIME_ENV_KEYS) {
    if (String(safeEnv[key] || '').trim() !== '') {
      throw guardError(
        'ROLEQA_GUARD_CLOUD_RUNTIME',
        `Refusing to run in cloud/deploy environment (${key} is set).`
      );
    }
  }

  if (String(safeEnv.SELF_STUDY_SALES_ENABLED || '').trim() === '1') {
    throw guardError(
      'ROLEQA_GUARD_LIVE_PAYMENTS',
      'Refusing to run when SELF_STUDY_SALES_ENABLED=1. Keep SELF_STUDY_SALES_ENABLED=0 for local Role QA.'
    );
  }

  if (String(safeEnv.STRIPE_SECRET_KEY || '').trim().startsWith('sk_live_')) {
    throw guardError(
      'ROLEQA_GUARD_LIVE_STRIPE_KEY',
      'Refusing to run when STRIPE_SECRET_KEY is a live Stripe key (sk_live_*).'
    );
  }

  const dbInfo = inspectDatabaseUrl(safeEnv.DATABASE_URL);

  return {
    ok: true,
    ...dbInfo,
  };
}

module.exports = {
  ALLOWED_LOCAL_HOSTS,
  FORBIDDEN_NODE_ENVS,
  CLOUD_RUNTIME_ENV_KEYS,
  FORBIDDEN_SSL_MODES,
  FORBIDDEN_DB_NAME_PATTERN,
  inspectDatabaseUrl,
  assertRoleQaLocalSeedAllowed,
};
