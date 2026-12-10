export const storeCommandVersion = '2';
export const demoCodePattern = /^[A-Za-z0-9_-]{32,128}$/;
export type DeploymentConfig = {
  mode: 'development' | 'production';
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
  if (mode !== 'development' && mode !== 'production') throw new Error('Build mode must be development or production.');
  const local = mode === 'development';
  const storeOrigin = local ? undefined : env.STORE_API_BASE_URL;
  const api = endpoint(storeOrigin ?? env.API_BASE_URL ?? (local ? 'http://127.0.0.1:8787' : ''),
    storeOrigin === undefined ? 'API_BASE_URL' : 'STORE_API_BASE_URL', local ? 'http:' : 'https:', local);
  return { mode, apiBaseUrl: api.origin };
}

declare const __MOODSHIFT_BUILD_MODE__: DeploymentConfig['mode'];
declare const __MOODSHIFT_API_ORIGIN__: string;
export const deployment: DeploymentConfig = typeof __MOODSHIFT_API_ORIGIN__ === 'undefined'
  ? deploymentFromEnv('development', {})
  : { mode: __MOODSHIFT_BUILD_MODE__, apiBaseUrl: __MOODSHIFT_API_ORIGIN__ };
