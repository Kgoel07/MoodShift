import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { neutralEffects } from '../extension/src/shared/effects';
import { silentFeatures } from '../extension/src/shared/types';
import { defaultTuning } from '../extension/src/shared/tuning';
import { defaultReverb } from '../extension/src/shared/reverb';
import { readDisplay } from '../extension/src/shared/display-settings';
import { createApp } from '../server/src/index';
import { accessFromEnv } from '../server/src/access';
import { createRateLimit, platformIp } from '../server/src/rate-limit';

const origin = 'chrome-extension://' + 'a'.repeat(32);
const id = '48d6a9cd-bb63-4a3f-8036-1ca90c718c50';
const redisEnv = { UPSTASH_REDIS_REST_URL: 'https://redis.example.com', UPSTASH_REDIS_REST_TOKEN: 'test-token',
  RATE_LIMIT_KEY_SECRET: 'z'.repeat(36) };
const config = { apiKey: 'test-key', model: 'test-model' };
const settings = { currentEffects: neutralEffects, audioFeatures: silentFeatures, controls: {
  tuning: defaultTuning(), reverb: { ...defaultReverb }, monitor: 'modified', display: readDisplay({}),
  savedEq: [], savedAudio: [], youtubeWatch: false,
} };
const textRequest = { ...settings, prompt: 'Lower pitch by two semitones.' };
function oggVoice(packets = 5) {
  const payloads = [Buffer.from('OpusHead'), Buffer.from('OpusTags'), ...Array<Buffer>(packets).fill(Buffer.from([0x98]))];
  const pages = [];
  while (payloads.length) {
    const page = payloads.splice(0, 255);
    const header = Buffer.alloc(27);
    header.write('OggS');
    header[26] = page.length;
    pages.push(Buffer.concat([header, Buffer.from(page.map(packet => packet.length)), ...page]));
  }
  return { mimeType: 'audio/ogg', data: Buffer.concat(pages).toString('base64') };
}
const voiceRequest = { ...settings, audio: oggVoice() };
const plan = { actions: [{ control: 'pitch.semitones', operation: 'adjust', value: -2 }], summary: 'Lowered pitch.', unsupported: [] };
const model = (result: unknown) => Response.json({ candidates: [{ finishReason: 'STOP',
  content: { parts: [{ text: JSON.stringify(result) }] } }] });

async function serve(app: ReturnType<typeof createApp>, run: (base: string) => Promise<void>) {
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    await run('http://127.0.0.1:' + (server.address() as AddressInfo).port);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
function post(base: string, route: string, body: unknown, headers: Record<string, string> = {}) {
  return fetch(base + route, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json',
    'X-MoodShift-Installation': id, 'x-vercel-forwarded-for': '203.0.113.2', ...headers }, body: JSON.stringify(body) });
}

const storeText = '/api/store/interpret/v2', storeVoice = '/api/store/interpret/voice';
const fullText = '/api/interpret/v2', fullVoice = '/api/interpret/voice';
const hostedMode = 'public-release' as const;

describe('hosted Gemini API', () => {
  it('validates hosted configuration and uses a strict extension-origin allowlist', () => {
    const env = { ...redisEnv, ALLOWED_EXTENSION_ORIGINS: origin, MOODSHIFT_DEPLOYMENT: hostedMode };
    expect(() => accessFromEnv({}, 'cloud', hostedMode)).toThrow('MOODSHIFT_DEPLOYMENT');
    expect(() => accessFromEnv({ ...env, ALLOWED_EXTENSION_ORIGINS: '*' }, 'cloud', hostedMode)).toThrow('exact');
    expect(() => accessFromEnv({ ...env, UPSTASH_REDIS_REST_TOKEN: '' }, 'cloud', hostedMode)).toThrow('UPSTASH');
    expect(accessFromEnv(env, 'cloud', hostedMode).mode).toBe(hostedMode);
  });

  it('supports bounded Store text and voice and enforces the branch contracts without a shared code', async () => {
    const upstream = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const input = JSON.parse(String(init?.body));
      const voice = input.contents[0].parts.length > 1;
      expect(input.generationConfig.maxOutputTokens).toBe(2048);
      return model(voice ? { ...plan, transcript: 'Lower pitch by two semitones.' } : plan);
    });
    const limit = vi.fn(async () => 0);
    await serve(createApp(config, upstream, { mode: hostedMode, origins: new Set([origin]), limit }), async base => {
      const health = await fetch(base + '/health');
      expect(health.headers.get('X-MoodShift-Release')).toBe('3');
      expect(await health.text()).not.toContain('test-key');
      const options = await fetch(base + storeText, { method: 'OPTIONS', headers: { Origin: origin } });
      expect(options.status).toBe(204);
      expect(options.headers.get('Access-Control-Allow-Headers')).toContain('X-MoodShift-Installation');
      expect((await post(base, storeText, textRequest, { Origin: 'https://example.com' })).status).toBe(403);
      expect((await fetch(base + storeText, { method: 'POST' })).status).toBe(403);
      expect((await post(base, storeText, textRequest, { 'x-vercel-forwarded-for': '', 'X-Forwarded-For': '203.0.113.3' })).status).toBe(400);
      expect((await post(base, storeText, { ...textRequest, prompt: 'x'.repeat(501) })).status).toBe(400);
      expect((await post(base, storeVoice, { ...voiceRequest, audio: oggVoice(425) })).status).toBe(400);
      expect(limit).not.toHaveBeenCalled();
      expect(await (await post(base, storeText, textRequest)).json()).toMatchObject(plan);
      expect(await (await post(base, storeVoice, voiceRequest)).json()).toMatchObject({ ...plan, transcript: expect.any(String) });
      const fullControls = { ...settings.controls, stemMode: 'full' };
      expect((await post(base, storeText, { ...textRequest, controls: fullControls })).status).toBe(400);
      expect((await post(base, storeVoice, { ...voiceRequest, controls: fullControls })).status).toBe(400);
      const fullStatus = String(hostedMode) === 'developer' ? 200 : 400;
      expect((await post(base, fullText, { ...textRequest, controls: fullControls })).status).toBe(fullStatus);
      expect((await post(base, fullVoice, { ...voiceRequest, controls: fullControls })).status).toBe(fullStatus);
      expect(limit.mock.calls.length).toBe(fullStatus === 200 ? 4 : 2);
    });
  });

  it('keeps removed mix actions out of Store responses, including voice', async () => {
    const invalid = { ...plan, actions: [{ control: 'mix', operation: 'set', value: 'vocals' }], transcript: 'Warm bass.' };
    await serve(createApp(config, async () => model(invalid), { mode: hostedMode, origins: new Set([origin]), limit: async () => 0 }), async base => {
      expect((await post(base, storeVoice, voiceRequest)).status).toBe(502);
      expect((await post(base, storeText, textRequest)).status).toBe(502);
    });
  });

  it.each([[true, 'limited', 429, 'ai_rate_limited'], [true, 'offline', 503, 'quota_unavailable'],
    [false, 'online', 503, 'ai_disabled']] as const)('keeps Gemini idle on rejection (%s, %s)', async (enabled, state, status, code) => {
    const upstream = vi.fn<typeof fetch>();
    const limit = vi.fn(async () => { if (state === 'offline') throw Error('Redis unavailable'); return 35; });
    await serve(createApp(config, upstream, { mode: hostedMode, aiEnabled: enabled, origins: new Set([origin]), limit }), async base => {
      const response = await post(base, storeText, textRequest);
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ code });
      if (status === 429) expect(response.headers.get('Retry-After')).toBe('35');
      expect(upstream).not.toHaveBeenCalled();
      expect(limit.mock.calls.length).toBe(enabled ? 1 : 0);
    });
  });
});

describe('Upstash request composition', () => {
  it('uses one EVAL with four expiring, pseudonymous keys and separate namespaces', async () => {
    const requests: unknown[][] = [];
    const outbound: typeof fetch = async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      return Response.json({ result: 0 });
    };
    const now = vi.spyOn(Date, 'now').mockReturnValue(86_400_000 - 500);
    try {
      const sig = new AbortController().signal;
      const publicLimit = createRateLimit(redisEnv, 'public-release', outbound);
      await publicLimit('203.0.113.2', id, sig);
      await createRateLimit(redisEnv, 'developer', outbound)('203.0.113.2', id, sig);
      expect(requests[0].slice(2)).toEqual([4, expect.stringContaining('{public-release}:global:0'),
        expect.stringContaining('{public-release}:minute:1439:'), expect.stringContaining('{public-release}:installation:0:'),
        expect.stringContaining('{public-release}:ip:0:'), 5000, 10, 50, 200, ...Array(4).fill(86_400_000), 86_399_500]);
      expect(requests[1][3]).toContain('{developer}:global:0');
      expect(JSON.stringify(requests)).not.toContain('203.0.113.2');
      expect(JSON.stringify(requests)).not.toContain(id);
      now.mockReturnValue(86_400_001);
      await publicLimit('203.0.113.2', id, sig);
      expect(requests[2][3]).toContain('global:1');
      expect(requests[2][4]).toContain('minute:1440:');
    } finally { now.mockRestore(); }
  });

  it('requires a single Vercel IP and canonicalizes mapped addresses', () => {
    expect(platformIp('203.0.113.2, 203.0.113.3')).toBeUndefined();
    expect(platformIp('::ffff:203.0.113.2')).toBe('203.0.113.2');
    expect(platformIp('2001:0db8::1')).toBe('2001:db8::1');
  });
});
