import { createRateLimit, type Limit } from './rate-limit.js';

export const extensionOrigin = /^chrome-extension:\/\/[a-p]{32}$/;
export type AccessPolicy = {
  aiEnabled?: boolean;
} & ({ mode: 'local'; origins?: ReadonlySet<string> }
  | { mode: 'developer' | 'public-release'; origins: ReadonlySet<string>; limit: Limit });

export function accessFromEnv(env: NodeJS.ProcessEnv, target: 'local' | 'cloud', hostedMode: 'developer' | 'public-release'): AccessPolicy {
  const supplied = env.ALLOWED_EXTENSION_ORIGINS?.trim();
  const origins = supplied ? new Set(supplied.split(',').map(origin => origin.trim())) : undefined;
  if (origins && [...origins].some(origin => !extensionOrigin.test(origin))) {
    throw new Error('ALLOWED_EXTENSION_ORIGINS must contain exact Chrome extension origins.');
  }
  const enabled = env.AI_ENABLED ?? 'true';
  if (!['true', 'false'].includes(enabled)) throw new Error('AI_ENABLED must be true or false.');
  const aiEnabled = enabled === 'true';
  if (target === 'local') return { mode: 'local', origins, aiEnabled };
  if (env.MOODSHIFT_DEPLOYMENT !== hostedMode || !origins?.size) {
    throw new Error(`Set MOODSHIFT_DEPLOYMENT=${hostedMode} and ALLOWED_EXTENSION_ORIGINS for this branch.`);
  }
  return { mode: hostedMode, origins, aiEnabled, limit: createRateLimit(env, hostedMode) };
}
