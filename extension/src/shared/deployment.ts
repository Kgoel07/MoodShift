export const storeCommandVersion = '3';
export type DeploymentConfig = {
  mode: 'development' | 'production' | 'public';
  apiBaseUrl: string;
};

const dnsName = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function endpoint(raw: string, name: string, protocol: string, local: boolean): URL {
  const invalid = new Error(`${name} must be a ${protocol} endpoint on ${local ? '127.0.0.1' : 'a specific public DNS hostname'}.`);
  let url: URL;
  try { url = new URL(raw); } catch { throw invalid; }
  if (raw !== raw.trim() || !raw.startsWith(protocol + '//') || url.protocol !== protocol
    || url.username || url.password || /[\s?#\\@]/.test(raw)
    || url.pathname !== '/') throw invalid;
  if (raw !== url.origin && raw !== url.href) throw invalid;
  if (local) {
    if (url.hostname !== '127.0.0.1' || url.port !== '8787') throw invalid;
  } else if (url.port || !dnsName.test(url.hostname) || /\.(local|localhost|internal)$/.test(url.hostname)) {
    throw invalid;
  }
  return url;
}

export function deploymentFromEnv(mode: string, env: Record<string, string | undefined>): DeploymentConfig {
  if (mode !== 'development' && mode !== 'production' && mode !== 'public') throw new Error('Choose development, production or public.');
  const local = mode === 'development';
  const developer = env.DEV_API_BASE_URL ?? env.API_BASE_URL;
  const api = local ? endpoint(env.API_BASE_URL ?? 'http://127.0.0.1:8787', 'API_BASE_URL', 'http:', true)
    : mode === 'public' ? endpoint(env.PUBLIC_API_BASE_URL ?? '', 'PUBLIC_API_BASE_URL', 'https:', false)
    : endpoint(developer ?? '', 'DEV_API_BASE_URL', 'https:', false);
  if (mode === 'public' && developer && api.origin === new URL(developer).origin) {
    throw new Error('PUBLIC_API_BASE_URL must use a dedicated origin, separate from DEV_API_BASE_URL.');
  }
  return { mode, apiBaseUrl: api.origin };
}

declare const __MOODSHIFT_BUILD_MODE__: DeploymentConfig['mode'];
declare const __MOODSHIFT_API_ORIGIN__: string;
export const deployment: DeploymentConfig = typeof __MOODSHIFT_API_ORIGIN__ === 'undefined'
  ? deploymentFromEnv('development', {})
  : { mode: __MOODSHIFT_BUILD_MODE__, apiBaseUrl: __MOODSHIFT_API_ORIGIN__ };
