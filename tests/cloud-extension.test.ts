import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorDetail, apiRequest, initializeInstallation } from '../extension/src/api-client';
import { deploymentFromEnv } from '../extension/src/shared/deployment';

const id = '48d6a9cd-bb63-4a3f-8036-1ca90c718c50';
const env = { DEV_API_BASE_URL: 'https://developer.example.com' };
const config = deploymentFromEnv('production', env);
afterEach(() => vi.unstubAllGlobals());

describe('extension build and Gemini client', () => {
  it('uses the shared developer URL and a loopback default', () => {
    expect(config.apiBaseUrl).toBe(env.DEV_API_BASE_URL);
    expect(deploymentFromEnv('development', {}).apiBaseUrl).toBe('http://127.0.0.1:8787');
    expect(deploymentFromEnv('production', { ...env, DEV_API_BASE_URL: undefined, API_BASE_URL: env.DEV_API_BASE_URL }).apiBaseUrl)
      .toBe(env.DEV_API_BASE_URL);
    for (const invalid of ['http://api.example.com', 'https://127.0.0.1', 'https://api.example.com/path', 'https://a:b@api.example.com']) {
      expect(() => deploymentFromEnv('production', { ...env, DEV_API_BASE_URL: invalid })).toThrow('DEV_API_BASE_URL');
    }
  });

  it('persists one anonymous installation ID across concurrent requests and sends no authorization', async () => {
    const get = vi.fn().mockResolvedValue({});
    const set = vi.fn().mockResolvedValue(undefined);
    const sendMessage = vi.fn().mockResolvedValue(id);
    vi.stubGlobal('chrome', { storage: { local: { get, set } }, runtime: { sendMessage } });
    const [first, second] = await Promise.all([initializeInstallation(), initializeInstallation()]);
    expect(first).toBe(second);
    expect(set).toHaveBeenCalledWith({ moodshiftInstallationId: first });
    expect(set).toHaveBeenCalledTimes(1);
    const outbound = vi.fn<typeof fetch>().mockResolvedValue(new Response());
    vi.stubGlobal('fetch', outbound);
    await apiRequest('/api/interpret/v2', {}, new AbortController().signal, config);
    expect(outbound).toHaveBeenCalledWith('https://developer.example.com/api/store/interpret/v2', expect.objectContaining({
      headers: { 'Content-Type': 'application/json', 'X-MoodShift-Installation': id }, redirect: 'error', credentials: 'omit',
    }));
  });

  it('requires a distinct public endpoint without accepting a legacy fallback', () => {
    expect(() => deploymentFromEnv('public', env)).toThrow('PUBLIC_API_BASE_URL');
    expect(() => deploymentFromEnv('public', { ...env, PUBLIC_API_BASE_URL: env.DEV_API_BASE_URL })).toThrow('dedicated');
    expect(deploymentFromEnv('public', { ...env, PUBLIC_API_BASE_URL: 'https://public.example.com' }).apiBaseUrl)
      .toBe('https://public.example.com');
  });

  it('shows a usage limit with retry information and keeps local controls available', async () => {
    expect(await apiErrorDetail(Response.json({ code: 'ai_rate_limited', retryAfter: 61 }, { status: 429 }), config))
      .toMatch(/usage limit.*audio controls.*2 min/);
    expect(await apiErrorDetail(Response.json({ code: 'quota_unavailable' }, { status: 503 }), config)).toMatch(/audio controls/);
  });
});
