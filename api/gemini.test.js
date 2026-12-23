/* global process */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import handler, { verifyFirebaseIdToken, isRateLimited } from './gemini.js';

function mockRes() {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
}

describe('verifyFirebaseIdToken', () => {
  it('returns null without a token or api key', async () => {
    expect(await verifyFirebaseIdToken(null, 'key')).toBeNull();
    expect(await verifyFirebaseIdToken('token', null)).toBeNull();
  });

  it('returns the uid for a valid token', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ users: [{ localId: 'uid-123' }] }),
    });
    expect(await verifyFirebaseIdToken('token', 'key', fetchFn)).toBe('uid-123');
  });

  it('returns null when Identity Toolkit rejects the token', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) });
    expect(await verifyFirebaseIdToken('bad', 'key', fetchFn)).toBeNull();
  });
});

describe('isRateLimited', () => {
  it('allows requests under the limit and blocks over it', () => {
    const uid = `test-${Date.now()}`;
    for (let i = 0; i < 30; i++) expect(isRateLimited(uid)).toBe(false);
    expect(isRateLimited(uid)).toBe(true);
  });
});

describe('handler', () => {
  const originalEnv = { ...process.env };
  beforeEach(() => {
    process.env.VITE_FIREBASE_API_KEY = 'test-firebase-key';
    delete process.env.GEMINI_API_KEY;
  });
  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('rejects non-POST requests', async () => {
    const res = mockRes();
    await handler({ method: 'GET', headers: {} }, res);
    expect(res.status).toHaveBeenCalledWith(405);
  });

  it('rejects requests without a Firebase token', async () => {
    const res = mockRes();
    await handler({ method: 'POST', headers: {}, body: { prompt: 'hello' } }, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('rejects an oversized prompt from a signed-in user', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ users: [{ localId: 'uid-oversized' }] }),
    }));
    const res = mockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer valid' },
        body: { prompt: 'x'.repeat(8001) },
      },
      res
    );
    expect(res.status).toHaveBeenCalledWith(413);
  });
});
