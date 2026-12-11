import { accessFromEnv } from './access.js';
import { createApp } from './index.js';

export function appFromEnv(env: NodeJS.ProcessEnv, target: 'local' | 'cloud') {
  const policy = accessFromEnv(env, target, 'public-release');
  const model = env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite';
  const apiKey = env.GEMINI_API_KEY?.trim() || '';
  if (!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(model)) throw new Error('GEMINI_MODEL must be a bare Gemini model ID.');
  if (target === 'cloud' && policy.aiEnabled && !apiKey) throw new Error('Set GEMINI_API_KEY or disable AI_ENABLED.');
  return createApp({ apiKey, model }, fetch, policy);
}
