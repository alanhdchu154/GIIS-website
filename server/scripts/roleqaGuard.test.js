const {
  inspectDatabaseUrl,
  assertRoleQaLocalSeedAllowed,
} = require('../../scripts/lib/roleqaGuard.cjs');

describe('roleqaGuard — strict prod guard for Role QA local seed', () => {
  const validEnv = () => ({
    ROLEQA_SEED_ALLOW: '1',
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://giis:giis_dev@localhost:5432/giis_roleqa_local?schema=public',
    SELF_STUDY_SALES_ENABLED: '0',
  });

  test('allows valid localhost, 127.0.0.1, and ::1 local database configs', () => {
    expect(assertRoleQaLocalSeedAllowed(validEnv())).toEqual({
      ok: true,
      host: 'localhost',
      port: '5432',
      database: 'giis_roleqa_local',
    });

    expect(
      assertRoleQaLocalSeedAllowed({
        ...validEnv(),
        NODE_ENV: '',
        DATABASE_URL: 'postgresql://alanhdchu@127.0.0.1:5432/giis_roleqa_local?schema=public',
      })
    ).toEqual({
      ok: true,
      host: '127.0.0.1',
      port: '5432',
      database: 'giis_roleqa_local',
    });

    expect(
      assertRoleQaLocalSeedAllowed({
        ...validEnv(),
        DATABASE_URL: 'postgres://alanhdchu@[::1]:5433/giis_dev_seed',
      })
    ).toEqual({
      ok: true,
      host: '[::1]',
      port: '5433',
      database: 'giis_dev_seed',
    });
  });

  test('rejects missing or non-"1" ROLEQA_SEED_ALLOW flag', () => {
    const missing = validEnv();
    delete missing.ROLEQA_SEED_ALLOW;
    expect(() => assertRoleQaLocalSeedAllowed(missing)).toThrow(/ROLEQA_SEED_ALLOW=1/);

    expect(() =>
      assertRoleQaLocalSeedAllowed({ ...validEnv(), ROLEQA_SEED_ALLOW: '0' })
    ).toThrow(/ROLEQA_SEED_ALLOW=1/);

    expect(() =>
      assertRoleQaLocalSeedAllowed({ ...validEnv(), ROLEQA_SEED_ALLOW: 'true' })
    ).toThrow(/ROLEQA_SEED_ALLOW=1/);
  });

  test('rejects NODE_ENV=production and staging variants', () => {
    for (const envName of ['production', 'PRODUCTION', 'prod', 'staging', 'stage']) {
      expect(() =>
        assertRoleQaLocalSeedAllowed({ ...validEnv(), NODE_ENV: envName })
      ).toThrow(/NODE_ENV/);
    }
  });

  test('rejects cloud and deploy runtime environment markers', () => {
    for (const key of ['AWS_EXECUTION_ENV', 'LIGHTSAIL', 'NETLIFY', 'VERCEL', 'KUBERNETES_SERVICE_HOST']) {
      expect(() =>
        assertRoleQaLocalSeedAllowed({ ...validEnv(), [key]: '1' })
      ).toThrow(new RegExp(key));
    }
  });

  test('rejects live payment environment flags and keys', () => {
    expect(() =>
      assertRoleQaLocalSeedAllowed({ ...validEnv(), SELF_STUDY_SALES_ENABLED: '1' })
    ).toThrow(/SELF_STUDY_SALES_ENABLED/);

    expect(() =>
      assertRoleQaLocalSeedAllowed({ ...validEnv(), STRIPE_SECRET_KEY: 'sk_live_1234567890' })
    ).toThrow(/sk_live_/);
  });

  test('rejects missing, invalid, or non-PostgreSQL DATABASE_URL', () => {
    expect(() => inspectDatabaseUrl('')).toThrow(/DATABASE_URL is required/);
    expect(() => inspectDatabaseUrl('not-a-url')).toThrow(/not a valid URL/);
    expect(() => inspectDatabaseUrl('file:./dev.db')).toThrow(/Unsupported DATABASE_URL protocol/);
    expect(() => inspectDatabaseUrl('mysql://localhost:3306/giis_roleqa')).toThrow(/Unsupported DATABASE_URL protocol/);
  });

  test('rejects non-localhost / remote database hosts', () => {
    const remoteUrls = [
      'postgresql://user:pass@ls-abc123.us-east-1.rds.amazonaws.com:5432/giis_transcript',
      'postgresql://user:pass@db.genesisideas.school:5432/giis_roleqa_local',
      'postgresql://user:pass@10.0.0.5:5432/giis_roleqa_local',
      'postgresql://user:pass@ep-cool-host.us-east-2.aws.neon.tech:5432/neondb',
      'postgresql://user:pass@db.project.supabase.co:5432/postgres',
    ];
    for (const url of remoteUrls) {
      expect(() => inspectDatabaseUrl(url)).toThrow(/non-local database host/);
    }
  });

  test('rejects TLS-required managed DB query parameters', () => {
    for (const mode of ['require', 'verify-ca', 'verify-full']) {
      expect(() =>
        inspectDatabaseUrl(`postgresql://giis:giis_dev@localhost:5432/giis_roleqa_local?sslmode=${mode}`)
      ).toThrow(/sslmode/);
    }
  });

  test('rejects production-looking database names even on localhost', () => {
    for (const dbName of ['giis_prod', 'production', 'giis-live', 'staging_db', 'main']) {
      expect(() =>
        inspectDatabaseUrl(`postgresql://giis:giis_dev@localhost:5432/${dbName}`)
      ).toThrow(/resembles a production/);
    }
  });
});
