import assert from 'node:assert/strict';
import { lstat, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { createHash } from 'node:crypto';
import { unzipSync, zipSync } from 'fflate';
import { deploymentFromEnv } from '../extension/src/shared/deployment.ts';

const store = process.argv[2] === '--store';
const test = process.argv[2] === '--test-package';
if (process.argv.length > (test || store ? 3 : 2)) throw new Error('Use --test-package for an isolated QA package.');
const root = resolve(store ? 'extension/dist-store' : 'extension/dist-public');
const env = store ? {} : { ...parse(await readFile('extension/.env.local', 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return '';
})), ...process.env };
const publicUrl = store ? null : deploymentFromEnv('public', env).apiBaseUrl;
const host = publicUrl ? new URL(publicUrl).hostname : '';
if (!test && /(?:^|\.)(?:example\.(?:com|org|net)|invalid|test)$/.test(host)) {
  throw new Error('Configure the real public API before creating the submission ZIP.');
}
const files = ['manifest.json', 'THIRD_PARTY_LICENSES.txt', 'background.js', 'domain.html', 'domain.js',
  'offscreen.html', 'offscreen.js', 'pitch-processor.mjs', 'sidepanel.css', 'sidepanel.html', 'sidepanel.js',
  'tuning.css', ...(store ? [] : ['voice.css', 'voice.html', 'voice.js']), 'youtube-playback.js',
  'assets/dm-sans.woff2', 'assets/space-grotesk.woff2', ...[16, 32, 48, 128].map(size => `assets/icon-${size}.png`)];
assert.ok(!(await lstat(root)).isSymbolicLink() && !(await lstat(resolve(root, 'assets'))).isSymbolicLink());
const found = (await readdir(root, { withFileTypes: true })).flatMap(entry =>
  entry.isFile() ? [entry.name] : entry.isDirectory() && entry.name === 'assets' ? [] : [entry.name + '/']);
for (const entry of await readdir(resolve(root, 'assets'), { withFileTypes: true })) {
  if (!entry.isFile()) throw new Error('Unexpected assets entry.');
  found.push('assets/' + entry.name);
}
assert.deepEqual(found.sort(), files.sort(), 'The public build contains unexpected or missing files.');
const entries = Object.fromEntries(await Promise.all(files.map(async file => [file, await readFile(resolve(root, file))])));
const manifest = JSON.parse(entries['manifest.json'].toString());
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.minimum_chrome_version, '116');
assert.equal(manifest.action.default_popup, undefined);
assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'tabCapture', 'offscreen', 'sidePanel', 'storage']);
assert.equal(manifest.content_scripts, undefined);
if (store) {
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.equal(manifest.name, 'musicmonkey');
  assert.equal(manifest.version, '1.0.7');
  assert.equal(manifest.description, 'Adjust pitch, EQ and reverb in one Chrome tab. Switch between original audio and your live mix, and save custom presets.');
  assert.equal(manifest.commands, undefined);
  assert.equal(manifest.content_security_policy.extension_pages,
    "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; connect-src 'self'; img-src 'self'; font-src 'self';");
  const panel = entries['sidepanel.html'].toString();
  assert.deepEqual([...panel.matchAll(/id="nav-([a-z]+)"/g)].map(match => match[1]), ['listen', 'shape', 'presets']);
  assert.doesNotMatch(panel, /id="(?:nav-lyrics|page-lyrics|lyrics|interpret|personalization|voice-command|lyric-tabs|view-tab-chords|view-chords|chords)"/);
} else {
  assert.deepEqual(manifest.host_permissions, [publicUrl + '/*', 'https://lrclib.net/*']);
  assert.ok(manifest.content_security_policy.extension_pages.includes("connect-src 'self' " + publicUrl));
}
const developer = env.DEV_API_BASE_URL ?? env.API_BASE_URL ?? 'https://moodshift-tan.vercel.app';
const retired = /(?:https?:\/\/)?(?:127\.0\.0\.1|localhost)|widget\.songle|stem-(?:worklet|worker)|GET_STEM_CODE|DEMO_ACCESS_TOKEN|Bearer\s|UPSTASH_REDIS_REST_(?:URL|TOKEN)|BEGIN [A-Z ]*PRIVATE KEY|AIza[A-Za-z0-9_-]{35}/i;
for (const [name, bytes] of Object.entries(entries)) {
  if (!/\.(js|mjs|html|css|json)$/.test(name) || name === 'pitch-processor.mjs') continue;
  if (store) {
    const source = bytes.toString();
    assert.doesNotMatch(source, /XMLHttpRequest|WebSocket|sendBeacon|MediaRecorder|moodshiftInstallationId|Gemini|moodshift-live-chords|APPLY_CONTROLS|OPEN_VOICE|#interpret|api\/interpret/i, name);
    assert.doesNotMatch(source, /lrclib|https:\/\/(?!schema\.org\/MusicRecording\b)|\bfetch\s*[.(]|LYRICS_LOOKUP/i, name);
  }
  assert.ok(!retired.test(bytes.toString()) && !bytes.includes(new URL(developer).origin), `Unexpected private or development content in ${name}.`);
}
const packagedPitch = await readFile(new URL(import.meta.resolve('signalsmith-stretch')));
assert.ok(entries['pitch-processor.mjs'].equals(packagedPitch));
const target = store ? 'extension/moodshift-offline-store.zip' : test ? '.moodshift-test/public-refinement/moodshift-public-test.zip' : 'extension/moodshift-chrome-store.zip';
if (test) await mkdir('.moodshift-test/public-refinement', { recursive: true });
const temporary = target + '.tmp';
let archive;
if (store) {
  // Preserve the approved archive format and verify every staged byte before reuse.
  archive = await readFile('chrome-store-release/1.0.7/musicmonkey-1.0.7.zip');
  assert.equal(createHash('sha256').update(archive).digest('hex'),
    '02209ce6ce1b11eefeb40dfec9b3f21195a311f1a62a98c7f43e8fdfbaac6026');
  const approved = unzipSync(archive);
  assert.deepEqual(Object.keys(approved).sort(), files);
  for (const name of files) assert.ok(entries[name].equals(approved[name]), name);
} else {
  archive = zipSync(entries, { level: 9, mtime: new Date(2020, 0, 1) });
}
await writeFile(temporary, archive);
await rename(temporary, target);
console.log(`Verified and packaged ${files.length} public extension files to ${target}.`);
