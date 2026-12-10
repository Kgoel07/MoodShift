import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'dotenv';
import { build } from 'esbuild';
import { deploymentFromEnv } from '../extension/src/shared/deployment.ts';

const dir = new URL('../extension/', import.meta.url);
const { values } = parseArgs({
  options: { mode: { type: 'string', default: 'development' }, outdir: { type: 'string' }, 'env-file': { type: 'string' } },
});
const envFile = values['env-file'] ?? new URL('.env.local', dir);
const fileEnv = values.mode === 'production'
  ? parse(await readFile(envFile, 'utf8').catch(error => {
      if (values['env-file'] !== undefined || error.code !== 'ENOENT') throw error;
      return '';
    }))
  : {};
const config = deploymentFromEnv(values.mode, { ...process.env, ...fileEnv });
const outdir = resolve(values.outdir ?? (config.mode === 'production' ? 'extension/dist-cloud' : 'extension/dist'));
const workspacePath = relative(process.cwd(), outdir);
if (!workspacePath || workspacePath.startsWith('..') || isAbsolute(workspacePath)) {
  throw new Error('Choose a build output directory inside the MoodShift project.');
}
const manifest = JSON.parse(await readFile(new URL('manifest.json', dir), 'utf8'));
const entries = ['background', 'offscreen', 'sidepanel', 'domain', 'voice', 'youtube-playback'];
const pages = ['offscreen.html', 'sidepanel.html', 'sidepanel.css', 'domain.html', 'tuning.css', 'voice.html', 'voice.css'];
const icons = Object.values(manifest.icons);
const contents = new Set(['manifest.json', 'pitch-processor.mjs', 'THIRD_PARTY_LICENSES.txt',
  ...icons, ...pages, ...entries.map(name => name + '.js')]);
const apiUrl = new URL(config.apiBaseUrl);
const apiPattern = apiUrl.protocol + '//' + apiUrl.hostname + '/*';
manifest.host_permissions = [apiPattern, ...manifest.host_permissions.filter(pattern => pattern !== 'http://127.0.0.1/*')];
manifest.content_security_policy.extension_pages += " connect-src 'self' " + config.apiBaseUrl
  + " https://lrclib.net; img-src 'self' https://i.ytimg.com;";

// Keep release output closed to files from earlier builds or local development.
await mkdir(outdir, { recursive: true });
await mkdir(resolve(outdir, 'assets'), { recursive: true });
for (const directory of ['', 'assets/']) {
  for (const entry of await readdir(resolve(outdir, directory), { withFileTypes: true })) {
    if (!directory && entry.name === 'assets' && entry.isDirectory()) continue;
    if (!entry.isFile() || !contents.has(directory + entry.name)) {
      throw new Error('Build into a clean output directory. Unexpected entry: ' + directory + entry.name);
    }
  }
}
await build({
  entryPoints: entries
    .map(name => `extension/src/${name}.ts`),
  outdir,
  define: {
    __MOODSHIFT_BUILD_MODE__: JSON.stringify(config.mode),
    __MOODSHIFT_API_ORIGIN__: JSON.stringify(config.apiBaseUrl),
  },
  bundle: true,
  minifySyntax: config.mode === 'production',
  format: 'iife',
  target: 'chrome116',
  logLevel: 'info',
});
await Promise.all([
  copyFile(fileURLToPath(import.meta.resolve('signalsmith-stretch')), resolve(outdir, 'pitch-processor.mjs')),
  copyFile(new URL('../THIRD_PARTY_LICENSES.txt', import.meta.url), resolve(outdir, 'THIRD_PARTY_LICENSES.txt')),
  ...icons.map(path => copyFile(new URL(path, dir), resolve(outdir, path))),
  writeFile(resolve(outdir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n'),
  ...pages.map(name =>
    copyFile(new URL(`src/${name}`, dir), resolve(outdir, name))),
]);
if (config.mode === 'production') console.log(`MoodShift cloud API: ${config.apiBaseUrl}`);
