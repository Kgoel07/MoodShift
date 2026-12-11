import assert from 'node:assert/strict';
const [domain, origin] = process.argv.slice(2);
if (!domain || !origin || !/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) {
  throw new Error('Usage: node scripts/smoke-cloud-api.mjs https://PROJECT.vercel.app chrome-extension://ID');
}
const base = new URL(domain);
assert.equal(base.protocol, 'https:');
const endpoint = new URL('/api/store/interpret/v2', base);
const options = { redirect: 'error', signal: AbortSignal.timeout(8000) };
const health = await fetch(new URL('/health', base), options);
assert.equal(health.status, 200);
assert.equal(health.headers.get('X-MoodShift-Release'), '3');
assert.equal(health.headers.get('X-MoodShift-Controls'), '2');
assert.equal(health.headers.get('X-MoodShift-Voice'), '1');
const preflight = await fetch(endpoint, { ...options, method: 'OPTIONS', headers: { Origin: origin,
  'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-moodshift-installation' } });
assert.equal(preflight.status, 204);
assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /x-moodshift-installation/i);
const missingOrigin = await fetch(endpoint, { ...options, method: 'POST', body: '{}' });
assert.equal(missingOrigin.status, 403);
const invalid = await fetch(endpoint, { ...options, method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' });
assert.equal(invalid.status, 400);
assert.equal((await invalid.json()).code, 'invalid_command');
console.log('Health, Store contract 3, preflight and denied requests passed. No model requests were made.');
