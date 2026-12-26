# Transcript API on AWS Lightsail

This server is a plain Node.js + Express + Prisma app. **PostgreSQL** is required (same as local Docker).

For the current parent-payment stack, read
`docs/production-payment-deploy-runbook.md` before touching production. That
runbook is the source of truth for Stripe webhook / Prisma / Lightsail
sequencing.

## Architecture (typical)

| Piece | Options on Lightsail |
|--------|------------------------|
| API | Ubuntu instance running Node (`node src/index.js` or PM2) |
| Database | **Lightsail PostgreSQL** (managed) *or* Postgres on the same instance |
| Frontend (CRA) | Static build on Lightsail, S3+CloudFront, or Netlify — set `REACT_APP_API_URL` to the API’s public URL |

Keep the database **private**: only allow the API security group / localhost to port `5432`, not the whole internet.

## Environment on the server

1. Copy `server/.env.example` → `server/.env` on the instance.
2. Set **`DATABASE_URL`** to your Postgres connection string.  
   Managed AWS/Lightsail DBs usually need **`sslmode=require`** (see comments in `.env.example`).
3. Set a strong **`JWT_SECRET`** (e.g. `openssl rand -hex 32`).
4. Set **`CORS_ORIGIN`** to your live site, e.g. `https://genesisideas.school` (comma-separated if multiple).
5. If the API is behind the Lightsail load balancer or nginx with HTTPS, set **`TRUST_PROXY=1`**.
6. Set **`STRIPE_SECRET_KEY`** and **`STRIPE_WEBHOOK_SECRET`** before enabling
   production checkout/webhooks. Never set `ALLOW_UNVERIFIED_STRIPE_WEBHOOK=1`
   in production.

## First deploy (schema)

From `server/` on the machine that can reach the database:

```bash
npm ci
npx prisma generate
# Early prototyping only (no migration history):
# npm run db:push
#
# Recommended once you have real data:
# 1) Create migrations in dev:   npm run db:migrate:dev
# 2) Apply in production:        npm run db:migrate:deploy
#
# For a brand-new production database, `migrate deploy` will create tables based on committed migrations.
npm run db:push

# Optional demo admin + demo students (development only; do not run against
# current production or live-like graduate/student records)
npm run db:seed
npm start
```

For ongoing changes, prefer **Prisma migrations** (`migrate dev` /
`migrate deploy`) instead of `db push` once migrations are committed. This repo
currently still has no committed migration history, so production schema updates
must be handled deliberately with a backup + `npm run db:push`; see
`docs/production-payment-deploy-runbook.md`.

## Current Payment-Safe Deploy Checklist

Before deploying payment/webhook changes:

1. Back up production Postgres.
2. Confirm production env:
   - `NODE_ENV=production`
   - `CORS_ORIGIN=https://genesisideas.school`
   - `STRIPE_SECRET_KEY=sk_live_...`
   - `STRIPE_WEBHOOK_SECRET=whsec_...`
   - no `ALLOW_UNVERIFIED_STRIPE_WEBHOOK=1`
3. Run `npm run db:push` from `server/` to create additive schema such as
   `ProcessedStripeEvent`.
4. Verify:
   `psql "$DATABASE_URL" -c "select to_regclass('\"ProcessedStripeEvent\"');"`
5. Restart the single production API process.
6. Smoke:
   - `curl -fsS https://api.genesisideas.school/health`
   - `curl -fsS https://genesisideas.school/api/checkout/tiers`
   - signed Stripe Dashboard test event returns 200
   - unsigned webhook requests are rejected

## Frontend (CRA)

Build with the **public API URL** baked in:

```bash
REACT_APP_API_URL=https://api.your-domain.com npm run build
```

Use the same origin scheme (`https://`) as in `CORS_ORIGIN` on the API.

## Local vs AWS summary

| | Local | Lightsail |
|---|--------|-----------|
| Postgres | `docker compose up -d` (repo root) | Managed DB or self-hosted |
| `DATABASE_URL` | `localhost:5432` (see `.env.example`) | Hostname from AWS console + SSL params if required |
| `CORS_ORIGIN` | `http://localhost:3000` | `https://your-site` |

## Release-Folder Deploy SOP (verified 2026-12-24)

Production API process: PM2 app `giis-api` on the Lightsail host. It runs from an immutable release folder, **not** from a git checkout.

Verified live release on 2026-12-24: `/home/ubuntu/releases/giis-7f7b935b/server`.

**Do not `git pull` in `~/GIIS-website`.** That checkout has diverged from `origin/main` and has local changes. Pulling it does not update the running API and can overwrite server-only files.

### Before switching

1. Confirm the commit to deploy is the approved `origin/main` SHA. Use its short SHA as `<sha>`.
2. Record the currently running release:
   ```bash
   pm2 describe giis-api
   ```
   Note the `cwd`. It should be `/home/ubuntu/releases/giis-<previous-sha>/server`.
3. Create the new release folder from that commit, for example with `git archive` from a clean clone or by copying a verified build. Do not reuse the dirty `~/GIIS-website` tree as the release.
4. Copy these from the **currently running** release into the new release's `server/` directory, so production secrets and live content are preserved:
   - `.env`
   - `node_modules` (or run `npm ci` in the new `server/` if dependencies changed)
   - live course JSON files that exist only on the server
5. Back up production Postgres before any schema change:
   ```bash
   mkdir -p /home/ubuntu/GIIS-website/server/tmp/db-backups
   pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl \
     --file "/home/ubuntu/GIIS-website/server/tmp/db-backups/giis-prod-$(date +%Y%m%d-%H%M%S)-pre-<sha>.dump"
   ```
   Load `DATABASE_URL` from the running release's `server/.env`. Do not print the URL.
6. Preview the schema change from the new `server/` directory before applying it:
   ```bash
   npx prisma migrate diff \
     --from-url "$DATABASE_URL" \
     --to-schema-datamodel prisma/schema.prisma \
     --script
   ```
   Continue only if the preview is the intended change. On 2026-12-24 the preview was only `CREATE TABLE "SelfStudyFunnelDaily"` and `CREATE INDEX "SelfStudyFunnelDaily_day_idx"`.
7. If the preview is expected and additive, apply it from the new `server/`:
   ```bash
   npm run db:push
   ```
   This repository has no committed Prisma migration history, so do not substitute `migrate deploy` unless migrations have been committed and reviewed.

### Switch PM2

```bash
pm2 delete giis-api
pm2 start src/index.js --name giis-api --cwd /home/ubuntu/releases/giis-<sha>/server
pm2 save
curl -fsS https://api.genesisideas.school/health
```

If `/health` fails, switch PM2 back to the previous release folder with the same `pm2 delete` / `pm2 start --cwd` steps, then `pm2 save`. Leave additive tables in place unless a restore from the `pg_dump` backup is explicitly approved.

The frontend is deployed separately by Netlify from `origin/main`. This SOP covers the Lightsail API only.

## Automated Self-Study Recall & Weekly Parent Digest Cron

Schedule a daily cron job (or systemd timer) on the Lightsail host to trigger Day-2/Day-7 spaced-review reminders, 48-hour `/try/*` check-ins, and Sunday weekly parent digests:

```cron
# /etc/cron.d/giis-self-study-nudges (runs daily at 14:00 UTC / 8:00 AM CST)
0 14 * * * ubuntu curl -fsS -X POST http://127.0.0.1:4000/api/internal/cron/self-study-nudges \
  -H "Content-Type: application/json" \
  -H "X-Internal-Cron-Secret: ${INTERNAL_CRON_SECRET}" \
  -d '{"dryRun":false}' >> /var/log/giis-nudges.log 2>&1
```
