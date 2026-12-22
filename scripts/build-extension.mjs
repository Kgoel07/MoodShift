import { copyFile, lstat, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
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
const fileEnv = values.mode !== 'store' && values.mode !== 'development'
  ? parse(await readFile(envFile, 'utf8').catch(error => {
      if (values['env-file'] !== undefined || error.code !== 'ENOENT') throw error;
      return '';
    }))
  : {};
const store = values.mode === 'store';
const config = store ? { mode: 'store', apiBaseUrl: '' } : deploymentFromEnv(values.mode, { ...fileEnv, ...process.env });
const target = store ? 'dist-store' : config.mode === 'development' ? 'dist' : config.mode === 'public' ? 'dist-public' : 'dist-cloud';
const outdir = resolve(values.outdir ?? `extension/${target}`);
const workspacePath = relative(process.cwd(), outdir);
if (!workspacePath || isAbsolute(workspacePath) || (values.outdir !== undefined
    && (store || config.mode === 'public' || !workspacePath.startsWith(`.moodshift-test${sep}`)))) {
  throw new Error('Use the standard output directory. Test overrides must be inside .moodshift-test.');
}
// Refuse to follow links before clearing generated output, including parent junctions.
let current = process.cwd();
for (const part of workspacePath.split(sep)) {
  current = resolve(current, part);
  const entry = await lstat(current).catch(error => { if (error.code !== 'ENOENT') throw error; });
  if (entry && (!entry.isDirectory() || entry.isSymbolicLink())) throw new Error('The output path contains a link or file.');
}
await rm(outdir, { recursive: true, force: true });
const manifest = JSON.parse(await readFile(new URL('manifest.json', dir), 'utf8'));
const entries = ['background', 'offscreen', 'sidepanel', 'domain', 'voice', 'youtube-playback'];
const pages = ['offscreen.html', 'sidepanel.html', 'sidepanel.css', 'domain.html', 'tuning.css', 'voice.html', 'voice.css'];
const assets = [...Object.values(manifest.icons), 'assets/dm-sans.woff2', 'assets/space-grotesk.woff2'];
if (store) {
  manifest.host_permissions = ['https://lrclib.net/*'];
  delete manifest.commands;
  manifest.version = '1.0.4';
  manifest.description = 'Transform your browser audio with live pitch shifting, equalizer, reverb, and personalized sound presets.';
  manifest.content_security_policy.extension_pages += " connect-src 'self' https://lrclib.net; img-src 'self'; font-src 'self';";
} else {
  const apiUrl = new URL(config.apiBaseUrl);
  const apiPattern = apiUrl.protocol + '//' + apiUrl.hostname + '/*';
  manifest.host_permissions = [apiPattern, ...manifest.host_permissions.filter(pattern => pattern !== 'http://127.0.0.1/*')];
  manifest.content_security_policy.extension_pages += " connect-src 'self' " + config.apiBaseUrl
    + " https://lrclib.net; img-src 'self' https://i.ytimg.com;";
}

await mkdir(resolve(outdir, 'assets'), { recursive: true });
await build({
  // The command registry constructs descriptors at import time. Drop the entire
  // module when all online consumers have been compiled out.
  plugins: store ? [{
    name: 'store-tree-shaking',
    setup(builder) {
      builder.onResolve({ filter: /\/(controls|display-settings|unsupported-command)(\.js)?$/ }, args => ({
        path: resolve(args.resolveDir, args.path.replace(/\.js$/, '') + '.ts'),
        sideEffects: false,
      }));
    },
  }] : [],
  entryPoints: entries.filter(name => !store || name !== 'voice')
    .map(name => `extension/src/${name}.ts`),
  outdir,
  define: {
    'globalThis.MOODSHIFT_OFFLINE': JSON.stringify(store),
    __MOODSHIFT_BUILD_MODE__: JSON.stringify(config.mode),
    __MOODSHIFT_API_ORIGIN__: JSON.stringify(config.apiBaseUrl),
  },
  bundle: true,
  minifySyntax: config.mode !== 'development',
  format: 'iife',
  target: 'chrome116',
  logLevel: 'info',
});
await Promise.all([
  copyFile(fileURLToPath(import.meta.resolve('signalsmith-stretch')), resolve(outdir, 'pitch-processor.mjs')),
  copyFile(new URL('../THIRD_PARTY_LICENSES.txt', import.meta.url), resolve(outdir, 'THIRD_PARTY_LICENSES.txt')),
  ...assets.map(path => copyFile(new URL(path, dir), resolve(outdir, path))),
  writeFile(resolve(outdir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n'),
  ...pages.filter(name => !store || !name.startsWith('voice.')).map(async name => {
    const source = new URL(`src/${name}`, dir);
    if (!store || !['sidepanel.html', 'sidepanel.css'].includes(name)) return copyFile(source, resolve(outdir, name));
    const content = (await readFile(source, 'utf8'))
      .replace(/<!-- online -->[\s\S]*?<!-- \/online -->/g, '')
      .replace(/\/\* online \*\/[\s\S]*?\/\* \/online \*\//g, '');
    return writeFile(resolve(outdir, name), content);
  }),
]);
if (!store && config.mode !== 'development') console.log(`musicmonkey ${target} API: ${config.apiBaseUrl}`);
