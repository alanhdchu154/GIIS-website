require('../lib/resolveDatabaseUrl');
const express = require('express');
const cors = require('cors');

const dbUrl = (process.env.DATABASE_URL || '').trim();
if (!dbUrl) {
  console.error('[fatal] DATABASE_URL is not set. Copy server/.env.example to server/.env');
  process.exit(1);
}
if (!/^postgres(ql)?:\/\//i.test(dbUrl)) {
  console.error('[fatal] DATABASE_URL must use postgresql:// (Prisma schema is PostgreSQL).');
  console.error('      Fix server/.env — see server/.env.example');
  process.exit(1);
}

const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/students');
const courseRoutes = require('./routes/courses');
const enrollmentRoutes = require('./routes/enrollments');
const meRoutes = require('./routes/me');
const parentAuthRoutes = require('./routes/parent-auth');
const parentDataRoutes = require('./routes/parent-data');
const adminAssignmentsRoutes = require('./routes/admin-assignments');
const applicationsRoutes = require('./routes/applications');
const verifyRoutes = require('./routes/verify');
const checkoutRoutes = require('./routes/checkout');
const stripeWebhookRoutes = require('./routes/webhooks-stripe');
const subscriptionsRoutes = require('./routes/subscriptions');
const billingRoutes = require('./routes/billing');
const weeklyReportRoutes = require('./routes/weekly-report');
const adminDocumentsRoutes = require('./routes/admin-documents');
const adminEmailLogRoutes = require('./routes/admin-email-logs');
const enrollmentVerificationRoutes = require('./routes/enrollment-verification');
const staffRoutes = require('./routes/staff');
const publicSelfStudyFunnelRoutes = require('./routes/public-self-study-funnel');
const publicMisconceptionTelemetryRoutes = require('./routes/public-misconception-telemetry');
const publicTryHandoffRoutes = require('./routes/public-try-handoff');
const publicTuitionCreditRoutes = require('./routes/public-tuition-credit');
const internalSelfStudyNudgesRoutes = require('./routes/internal-self-study-nudges');
const selfStudyRoutes = require('./routes/self-study');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.warn('[warn] Set a strong JWT_SECRET in .env (16+ chars) before production.');
}

const app = express();
// Behind Lightsail load balancer / nginx with HTTPS: set TRUST_PROXY=1 so req.ip / secure cookies work if you add them later.
if (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}
const port = Number(process.env.PORT) || 4000;

const corsOrigin = process.env.CORS_ORIGIN || '';
const corsWildcard = !corsOrigin || corsOrigin === '*';
// Reflecting any Origin (origin: true) together with credentials: true lets ANY
// website make authenticated cross-origin requests using a logged-in parent/admin
// cookie. Refuse to start in production unless an explicit allow-list is set.
if (corsWildcard) {
  if (process.env.NODE_ENV === 'production') {
    console.error('[fatal] CORS_ORIGIN must be an explicit frontend URL (or comma list) in production — refusing to start with credentialed wildcard CORS.');
    console.error('      e.g. CORS_ORIGIN=https://genesisideas.school');
    process.exit(1);
  }
  console.warn('[warn] CORS_ORIGIN is not set or is "*". Set it to your frontend URL in production (e.g. https://genesisideas.school).');
}
app.use(
  cors({
    origin: corsWildcard
      ? true
      : corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
    exposedHeaders: ['X-GIIS-Admissions-Workflow'],
  })
);
app.use(cookieParser());
// Stripe webhook needs raw body — must be mounted BEFORE express.json()
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }), stripeWebhookRoutes);
app.use(express.json({ limit: '2mb' }));

app.get('/', (_req, res) => {
  res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>GIIS Transcript API</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; color: #1a1a1a; }
    h1 { font-size: 1.25rem; }
    code { background: #f0f0f0; padding: 0.1em 0.35em; border-radius: 4px; }
    a { color: #2b3d6d; }
    ul { padding-left: 1.25rem; }
  </style>
</head>
<body>
  <h1>Genesis of Ideas — Transcript API</h1>
  <p>This server exposes JSON APIs for transcripts and admin login. There is no web app on this URL.</p>
  <ul>
    <li><a href="/health"><code>GET /health</code></a> — liveness check</li>
    <li><code>POST /api/auth/login</code> — body: <code>{ "email", "password" }</code></li>
    <li><code>GET /api/students</code> — requires <code>Authorization: Bearer &lt;token&gt;</code></li>
  </ul>
  <p>See <code>server/DESIGN.md</code> in the repo for full API details.</p>
</body>
</html>`);
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'giis-transcript-api' });
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Lowered default from 60 → 20: 60/15min across many accounts allows password
  // spraying. Still overridable per-deploy via AUTH_RATE_LIMIT_MAX.
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: { error: 'Too many requests, please try again later.' },
});

// Limiter for public, abusable write/cost/enumeration endpoints:
// applications (writes DB + emails admin per submit), checkout (creates Stripe
// sessions — cost + abuse), verify (public student-code enumeration).
const publicWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.PUBLIC_RATE_LIMIT_MAX || 30),
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: { error: 'Too many requests, please try again later.' },
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/admin/staff/set-password', authLimiter);
app.use('/api/parent/login', authLimiter);
app.use('/api/parent/forgot-password', authLimiter);
app.use('/api/parent/reset-password', authLimiter);
app.use('/api/parent', parentAuthRoutes);
app.use('/api/parent', parentDataRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/enrollments', enrollmentRoutes);
app.use('/api/me', meRoutes);
app.use('/api/admin/assignments', adminAssignmentsRoutes);
app.use('/api/applications', publicWriteLimiter, applicationsRoutes);
app.use('/api/verify', publicWriteLimiter, verifyRoutes);
app.use('/api/checkout', publicWriteLimiter, checkoutRoutes);
app.use('/api/subscriptions', subscriptionsRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/admin/weekly-report', weeklyReportRoutes);
app.use('/api/admin/documents', adminDocumentsRoutes);
app.use('/api/admin/email-logs', adminEmailLogRoutes);
app.use('/api/enrollment-verification', publicWriteLimiter, enrollmentVerificationRoutes);
// Lightweight limiter for anonymous zero-PII self-study funnel counters.
const funnelLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.FUNNEL_RATE_LIMIT_MAX || 120),
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: { error: 'Too many requests, please try again later.' },
});

app.use('/api/admin/staff', staffRoutes);
app.use('/api/public/self-study-funnel', funnelLimiter, publicSelfStudyFunnelRoutes);
app.use('/api/public', funnelLimiter, publicMisconceptionTelemetryRoutes);
app.use('/api/public', publicWriteLimiter, publicTryHandoffRoutes);
app.use('/api/public', funnelLimiter, publicTuitionCreditRoutes);
app.use('/api/public', funnelLimiter, internalSelfStudyNudgesRoutes.createPublicUnsubscribeRouter());
app.use('/api/internal/cron', internalSelfStudyNudgesRoutes);
app.use('/api/self-study/checkout', publicWriteLimiter);
app.use('/api/self-study/recovery', authLimiter);
app.use('/api/self-study', selfStudyRoutes);
app.use('/api/admin/self-study', selfStudyRoutes.createAdminSelfStudyRouter());

app.use((req, res) => {
  res.status(404).json({ error: 'Not found', path: req.path });
});

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err);
  const message = err.message || 'Server error';
  const status = err.status || 500;
  res.status(status).json({ error: message });
});

app.listen(port, () => {
  console.log(`Transcript API listening on http://localhost:${port}`);
});
