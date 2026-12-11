import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';

export const installationHeader = 'X-MoodShift-Installation';
export const installationId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type Limit = (ip: string, installation: string, signal: AbortSignal) => Promise<number>;

// One atomic request. A denial increments none of the counters.
export const quotaScript = `
for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[i]) then
    local retry = tonumber(ARGV[#KEYS + i]) - tonumber(ARGV[#ARGV])
    return math.max(1, math.ceil(retry / 1000))
  end
end
for i = 1, #KEYS do
  if redis.call('INCR', KEYS[i]) == 1 then
    redis.call('PEXPIREAT', KEYS[i], ARGV[#KEYS + i])
  end
end
return 0`;

const minute = 60_000;
const day = 86_400_000;

export function platformIp(value: string | undefined): string | undefined {
  // Vercel sets x-vercel-forwarded-for at its ingress. Ignore client forwarding chains.
  if (!value || !isIP(value) || value.includes('%')) return;
  const normalized = isIP(value) === 6 ? new URL(`http://[${value}]/`).hostname.slice(1, -1) : value;
  const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/i.exec(normalized);
  if (!mapped) return normalized;
  const high = Number.parseInt(mapped[1], 16), low = Number.parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

export function createRateLimit(env: NodeJS.ProcessEnv, mode: 'developer' | 'public-release', fetcher = fetch): Limit {
  const raw = env.UPSTASH_REDIS_REST_URL ?? '';
  let redis: URL;
  try { redis = new URL(raw); } catch { throw new Error('Set UPSTASH_REDIS_REST_URL to the Upstash HTTPS REST origin.'); }
  if (redis.protocol !== 'https:' || redis.username || redis.password || redis.pathname !== '/' || redis.search || redis.hash) {
    throw new Error('Set UPSTASH_REDIS_REST_URL to the Upstash HTTPS REST origin.');
  }
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const secret = env.RATE_LIMIT_KEY_SECRET?.trim();
  if (!token) throw new Error('Set UPSTASH_REDIS_REST_TOKEN to a writable Upstash REST token.');
  if (!secret || secret.length < 32) throw new Error('Set RATE_LIMIT_KEY_SECRET to at least 32 random characters.');
  const publicRelease = mode === 'public-release';
  const limits = Object.entries({ RATE_LIMIT_PER_MINUTE: publicRelease ? 10 : 8,
    RATE_LIMIT_PER_INSTALLATION_DAY: publicRelease ? 50 : 35, RATE_LIMIT_PER_IP_DAY: publicRelease ? 200 : 75,
    GLOBAL_DAILY_REQUEST_LIMIT: publicRelease ? 5000 : 250 }).map(([name, fallback]) => {
    const value = env[name] ?? String(fallback);
    if (!/^\d{1,8}$/.test(value) || Number(value) < 1) throw new Error(`${name} must be a positive integer.`);
    return Number(value);
  });
  const hash = (value: string) => createHmac('sha256', secret).update(value).digest('hex').slice(0, 32);
  return async (ip, installation, signal) => {
    const now = Date.now();
    const minuteId = Math.floor(now / minute), dayId = Math.floor(now / day);
    const ipKey = hash('ip:' + ip), installKey = hash('install:' + installation.toLowerCase());
    const prefix = `moodshift:v1:{${mode}}:`;
    const keys = [`minute:${minuteId}:${ipKey}`, `installation:${dayId}:${installKey}`, `ip:${dayId}:${ipKey}`, `global:${dayId}`]
      .map(key => prefix + key);
    // Read the global key first so exhausted days do the least work.
    const order = [3, 0, 1, 2];
    const expiry = [(minuteId + 1) * minute, ...Array<number>(3).fill((dayId + 1) * day)];
    const response = await fetcher(redis, {
      method: 'POST', redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(1800)]),
      body: JSON.stringify(['EVAL', quotaScript, 4, ...order.map(i => keys[i]), ...order.map(i => limits[i]),
        ...order.map(i => expiry[i]), now]),
    });
    if (!response.ok) throw new Error('Rate limit storage unavailable.');
    const result = (await response.json()).result;
    if (!Number.isSafeInteger(result) || result < 0 || result > 86400) throw new Error('Invalid rate limit response.');
    return result;
  };
}
