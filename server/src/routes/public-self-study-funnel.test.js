const mockPrisma = {
  selfStudyFunnelDaily: {
    upsert: jest.fn(),
  },
};

jest.mock('../lib/prisma', () => mockPrisma);

const router = require('./public-self-study-funnel');

function getPostHandler() {
  const layer = router.stack.find((l) => l.route && l.route.path === '/' && l.route.methods.post);
  if (!layer) throw new Error('POST / handler not found');
  return layer.route.stack[0].handle;
}

async function invoke(body, extraReq = {}) {
  const handler = getPostHandler();
  const res = {
    statusCode: 200,
    payload: undefined,
    ended: false,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.payload = data;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    },
  };
  let nextErr = null;
  const req = {
    body,
    ip: '203.0.113.42',
    headers: { 'user-agent': 'Mozilla/5.0 Test', cookie: 'session=secret' },
    ...extraReq,
  };
  await handler(req, res, (err) => {
    nextErr = err;
  });
  return { status: res.statusCode, payload: res.payload, ended: res.ended, nextErr };
}

beforeEach(() => {
  jest.resetAllMocks();
  mockPrisma.selfStudyFunnelDaily.upsert.mockResolvedValue({});
});

describe('POST /api/public/self-study-funnel', () => {
  test.each(router.ALLOWED_EVENTS)('accepts allowlisted event %s and returns 204', async (event) => {
    const result = await invoke({ event, lang: 'en', source: 'transfer-en' });
    expect(result.status).toBe(204);
    expect(result.ended).toBe(true);
    expect(result.nextErr).toBeNull();
    expect(mockPrisma.selfStudyFunnelDaily.upsert).toHaveBeenCalledTimes(1);

    const call = mockPrisma.selfStudyFunnelDaily.upsert.mock.calls[0][0];
    expect(call.where.day_event_lang_source).toEqual({
      day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      event,
      lang: 'en',
      source: 'transfer-en',
    });
    expect(call.create).toEqual({
      day: call.where.day_event_lang_source.day,
      event,
      lang: 'en',
      source: 'transfer-en',
      count: 1,
    });
    expect(call.update).toEqual({ count: { increment: 1 } });
  });

  test('defaults missing or empty source to direct', async () => {
    const r1 = await invoke({ event: 'page_view', lang: 'zh' });
    const r2 = await invoke({ event: 'page_view', lang: 'zh', source: '' });
    expect(r1.status).toBe(204);
    expect(r2.status).toBe(204);
    expect(mockPrisma.selfStudyFunnelDaily.upsert.mock.calls[0][0].create.source).toBe('direct');
    expect(mockPrisma.selfStudyFunnelDaily.upsert.mock.calls[1][0].create.source).toBe('direct');
  });

  test.each(router.ALLOWED_SOURCES)('accepts allowlisted source %s', async (source) => {
    const result = await invoke({ event: 'diagnostic_start', lang: 'zh', source });
    expect(result.status).toBe(204);
  });

  test.each(['yt', 'yt-shorts', 'microwave', 'pizza', 'percent'])(
    'accepts attribution source %s and returns 204',
    async (source) => {
      const result = await invoke({ event: 'page_view', lang: 'en', source });
      expect(result.status).toBe(204);
      expect(result.ended).toBe(true);
      expect(mockPrisma.selfStudyFunnelDaily.upsert).toHaveBeenCalledTimes(1);
      expect(mockPrisma.selfStudyFunnelDaily.upsert.mock.calls[0][0].create.source).toBe(source);
    }
  );

  test('rejects invalid event, lang, source, or non-object bodies with 400', async () => {
    const invalidPayloads = [
      null,
      undefined,
      'page_view',
      [],
      {},
      { event: 'unknown_event', lang: 'en', source: 'direct' },
      { event: 'page_view', lang: 'fr', source: 'direct' },
      { event: 'page_view', lang: 'en', source: 'https://evil.example' },
      { event: 'page_view', lang: 'en', source: 'tiktok' },
      { event: 'page_view', lang: 'en', source: 'yt_shorts' },
      { event: 123, lang: 'en', source: 'direct' },
    ];

    for (const payload of invalidPayloads) {
      const result = await invoke(payload);
      expect(result.status).toBe(400);
    }
    expect(mockPrisma.selfStudyFunnelDaily.upsert).not.toHaveBeenCalled();
  });

  test('rejects payloads containing unexpected/PII fields with 400', async () => {
    const piiPayloads = [
      { event: 'page_view', lang: 'en', source: 'direct', email: 'parent@example.com' },
      { event: 'diagnostic_complete', lang: 'zh', source: 'home', answers: [0, 1, 2] },
      { event: 'report_view', lang: 'en', source: 'direct', studentId: 'stu-1' },
      { event: 'page_view', lang: 'en', source: 'direct', ip: '1.2.3.4' },
    ];

    for (const payload of piiPayloads) {
      const result = await invoke(payload);
      expect(result.status).toBe(400);
    }
    expect(mockPrisma.selfStudyFunnelDaily.upsert).not.toHaveBeenCalled();
  });

  test('never passes request IP, user-agent, or cookies to Prisma', async () => {
    const result = await invoke({ event: 'report_view', lang: 'en', source: 'guide-en' });
    expect(result.status).toBe(204);
    const serialized = JSON.stringify(mockPrisma.selfStudyFunnelDaily.upsert.mock.calls);
    expect(serialized).not.toContain('203.0.113.42');
    expect(serialized).not.toContain('Mozilla');
    expect(serialized).not.toContain('session=secret');
  });

  test('forwards Prisma errors to Express error handler', async () => {
    const dbErr = new Error('DB connection lost');
    mockPrisma.selfStudyFunnelDaily.upsert.mockRejectedValueOnce(dbErr);
    const result = await invoke({ event: 'page_view', lang: 'en', source: 'direct' });
    expect(result.nextErr).toBe(dbErr);
  });
});
