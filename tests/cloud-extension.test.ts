import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorDetail, apiRequest, demoCodeKey } from '../extension/src/api-client';
import { deploymentFromEnv } from '../extension/src/shared/deployment';

const env = { API_BASE_URL: 'https://moodshift.example.com' };
const local = deploymentFromEnv('development', {});
const cloud = deploymentFromEnv('production', env);
const code = 'test-code-' + 'z'.repeat(32);

afterEach(() => vi.unstubAllGlobals());

describe('extension deployment settings', () => {
  it('prefers a dedicated Store API only for production', () => {
    expect(deploymentFromEnv('production', {
      API_BASE_URL: 'https://full.example.com', STORE_API_BASE_URL: 'https://store.example.com',
    }).apiBaseUrl).toBe('https://store.example.com');
    expect(deploymentFromEnv('development', {
      STORE_API_BASE_URL: 'https://store.example.com',
    }).apiBaseUrl).toBe('http://127.0.0.1:8787');
  });
  it('uses fixed local defaults and validates secure remote URLs', () => {
    expect(local).toEqual({
      mode: 'development', apiBaseUrl: 'http://127.0.0.1:8787',
    });
    expect(cloud).toEqual({ mode: 'production', apiBaseUrl: env.API_BASE_URL });
    expect(() => deploymentFromEnv('production', {})).toThrow('API_BASE_URL');
    expect(() => deploymentFromEnv('preview', env)).toThrow('Build mode');
    for (const bad of ['http://moodshift.example.com', 'https://127.0.0.1', 'https://x.internal',
      'https://moodshift.example.com/extra', 'https://moodshift.example.com/x/..',
      'https://user@moodshift.example.com', 'https://moodshift.example.com?key=1',
      'https://moodshift.example.com:9443']) {
      expect(() => deploymentFromEnv('production', { ...env, API_BASE_URL: bad })).toThrow('API_BASE_URL');
    }

  });

  it('reads demo authentication only for cloud requests and sends it only over HTTPS', async () => {
    const read = vi.fn().mockResolvedValue({ [demoCodeKey]: code });
    vi.stubGlobal('chrome', { storage: { local: { get: read } } });
    const fetcher = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetcher);
    const signal = new AbortController().signal;
    await apiRequest('/api/interpret', {}, signal, local);
    expect(read).not.toHaveBeenCalled();
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBeUndefined();
    await apiRequest('/api/interpret', {}, signal, cloud);
    expect(fetcher.mock.calls[1]).toEqual(['https://moodshift.example.com/api/interpret',
      expect.objectContaining({ headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + code }, redirect: 'error' })]);
    await expect(apiRequest('/api/interpret', {}, signal, { ...cloud, apiBaseUrl: local.apiBaseUrl })).rejects.toThrow('HTTPS');
    read.mockResolvedValue({});
    await expect(apiRequest('/api/interpret', {}, signal, cloud)).rejects.toThrow('Online processing');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('uses plain language for access, rate and service errors', async () => {
    const unauthorized = Response.json({ error: 'Internal diagnostic' }, { status: 401 });
    expect(await apiErrorDetail(unauthorized)).toContain('Contact whoever provided MoodShift');
    expect(await apiErrorDetail(new Response(null, { status: 429 }))).toContain('Try again in a moment');
    expect(await apiErrorDetail(new Response(null, { status: 502 }))).toContain('unavailable right now');
    expect(await apiErrorDetail(Response.json({ code: 'gemini_access', error: 'private text' }, { status: 503 })))
      .toContain('Google rejected the Gemini key or model');
    expect(await apiErrorDetail(Response.json({ code: 'origin_denied' }, { status: 403 }))).toContain('extension ID');
  });
});
