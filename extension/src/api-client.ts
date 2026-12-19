import { deployment, storeCommandVersion, type DeploymentConfig } from './shared/deployment';

const installationKey = 'moodshiftInstallationId';
let installation: Promise<string> | undefined;

async function readInstallation(): Promise<string> {
  const id = (await chrome.storage.local.get(installationKey))[installationKey];
  if (typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return id;
  const next = crypto.randomUUID();
  await chrome.storage.local.set({ [installationKey]: next });
  return next;
}

export async function initializeInstallation(): Promise<string> {
  installation ??= readInstallation().catch(error => { installation = undefined; throw error; });
  return installation;
}

export async function apiRequest(path: '/api/interpret' | '/api/interpret/v2' | '/api/interpret/voice', body: unknown, signal: AbortSignal,
  config: DeploymentConfig = deployment): Promise<Response> {
  const url = new URL(config.mode === 'development' ? path : path.replace('/api/', '/api/store/'), config.apiBaseUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.mode !== 'development') {
    const reply = await chrome.runtime.sendMessage({ target: 'installation', type: 'GET_INSTALLATION_ID' });
    if (typeof reply !== 'string') throw new Error('Could not load musicmonkey’s installation ID.');
    headers['X-MoodShift-Installation'] = reply;
  }
  return fetch(url.href, {
    method: 'POST', headers, body: JSON.stringify(body), signal, credentials: 'omit', redirect: 'error',
  });
}

const apiErrors: Record<string, string> = {
  ai_disabled: 'Online commands are temporarily disabled. Your audio controls still work.',
  ai_rate_limited: 'Your AI usage limit has been reached. Your audio controls still work.',
  ai_busy: 'Online commands are busy. Try again shortly.',
  quota_unavailable: 'Online commands are temporarily unavailable. Your audio controls still work.',
  client_identity: 'Could not verify the request for usage limits. Reload musicmonkey and try again.',
  voice_duration: 'Try a new microphone recording of up to eight seconds.',
  origin_denied: 'This browser’s extension ID is missing from the backend’s allowed origins.',
  gemini_not_configured: 'The backend is missing GEMINI_API_KEY. Set it and restart or redeploy the backend.',
  gemini_access: 'Google rejected the Gemini key or model. Check key access and GEMINI_MODEL on the backend.',
  gemini_quota: 'Gemini quota reached. Check the Google AI Studio project limits and try again later.',
  gemini_busy: 'The configured Gemini model is temporarily busy. Try again shortly.',
  gemini_request: 'Google rejected the request. Check that GEMINI_MODEL supports structured output and audio for voice commands.',
  gemini_network: 'The backend could not reach Gemini. Try again shortly.',
  gemini_timeout: 'Gemini timed out. Try again.',
  gemini_response: 'Gemini returned an unusable response. Try a shorter command.',
  gemini_upstream: 'Gemini returned a temporary service error. Try again shortly.',
};

export const releaseBackendMessage = 'Gemini is unavailable for this Store build because its server needs an update. Your audio controls still work.';
export const olderBackendMessage = 'Pitch and other newer commands need an updated musicmonkey backend. Redeploy the API from the current branch.';

export async function apiErrorDetail(response: Response, config = deployment): Promise<string> {
  const json = response.headers.get('Content-Type')?.includes('application/json');
  if (json) {
    const payload = await response.json().catch(() => null);
    if (payload?.code === 'ai_rate_limited' && Number.isInteger(payload.retryAfter) && payload.retryAfter > 0) {
      return `${apiErrors.ai_rate_limited} Try again in about ${Math.ceil(payload.retryAfter / 60)} min.`;
    }
    if (typeof payload?.code === 'string' && Object.hasOwn(apiErrors, payload.code)) return apiErrors[payload.code];
  }
  if ((response.status === 401 || response.status === 403) && !json && config.mode !== 'development') {
    return 'The API returned a sign-in or access page. Use the Vercel domain where /health opens without a login.';
  }
  if (response.status === 403) return apiErrors.origin_denied;
  if (response.status === 429) return 'Too many requests right now. Try again in a moment.';
  if (response.status === 504) return apiErrors.gemini_timeout;
  if (response.status === 413) return 'The recording is too large. Try a shorter command.';
  if (response.status === 503 && !json) return 'The API could not start. Check the Vercel deployment logs and environment variables.';
  if (response.status >= 500) return 'Online processing is unavailable right now. Try again shortly.';
  return 'Couldn’t apply that request. Try describing the sound again.';
}

export async function apiConnectionDetail(signal: AbortSignal, config = deployment): Promise<string> {
  try {
    const response = await fetch(new URL('/health', config.apiBaseUrl).href, {
      credentials: 'omit', redirect: 'manual', signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    });
    if (config.mode !== 'development' && (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403)) {
      return 'The API requires a browser login. Use the Vercel domain where /health opens without a login.';
    }
    if (response.ok) {
      const health = await response.json();
      if (health.aiConfigured === false) return apiErrors.gemini_not_configured;
      if (health.ok === true && config.mode !== 'development' && response.headers.get('X-MoodShift-Release') !== storeCommandVersion) return releaseBackendMessage;
      if (health.ok === true && !response.headers.has('X-MoodShift-Controls')) return olderBackendMessage;
      return 'The backend responds, but the command request failed. Check the extension origin allowlist and try again.';
    }
  } catch { signal.throwIfAborted(); }
  return config.mode === 'development'
    ? 'Gemini unavailable. Start the local musicmonkey proxy with npm run dev:server.'
    : 'Gemini unavailable. Check the configured API URL and open /health on that domain.';
}
