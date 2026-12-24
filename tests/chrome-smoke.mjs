import { checkRecordings, recordingFixture } from './lyrics-versions-browser.mjs';
import { checkPanelScroll, checkRedesign } from './redesign-browser.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { rm, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { prepareReverb, checkReverb } from './reverb-browser.mjs';
import { checkPitchCore, checkTuning, tuningTone } from './tuning-browser.mjs';
import { checkCommands, commandFixture } from './commands-browser.mjs';

const testDir = resolve('.moodshift-test');
await mkdir(testDir, { recursive: true });
const profile = await mkdtemp(resolve(testDir, 'profile-'));
const publicBuild = process.env.MOODSHIFT_CLOUD_BUILD_TEST === 'public';
const cloudBuild = process.env.MOODSHIFT_CLOUD_BUILD_TEST === '1' || publicBuild;
let extensionPath = resolve(publicBuild ? 'extension/dist-public' : cloudBuild ? 'extension/dist-cloud' : 'extension/dist');
const reverb = process.env.MOODSHIFT_REVERB_TEST ? await prepareReverb() : undefined;
const tuning = process.env.MOODSHIFT_TUNING_TEST ? tuningTone() : undefined;
const commands = process.env.MOODSHIFT_COMMAND_TEST ? commandFixture() : undefined;
const recording = process.env.MOODSHIFT_RECORDING_TEST === '1';
const store = process.argv.includes('--store');
const lyricPlayer = recording ? recordingFixture() : undefined;
if (store) extensionPath = resolve('extension/dist-store');
const pitchOnly = process.argv.includes('--pitch-only');
const pitchModule = pitchOnly ? await readFile(resolve(extensionPath, 'pitch-processor.mjs')) : null;
const fixture = createServer((req, res) => {
  if (pitchOnly && req.url === '/pitch-processor.mjs') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(pitchModule);
    return;
  }
  if (lyricPlayer?.(req, res)) return;
  if (commands && commands(req, res)) return;
  if (tuning && req.url === '/tuning') {
    res.setHeader('Content-Type', 'text/html');
    res.end('<title>Stereo tuning fixture</title><audio controls loop src="/tuning.wav"></audio>'); return;
  }
  if (tuning && req.url === '/tuning.wav') {
    res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': tuning.length });
    res.end(tuning); return;
  }
  if (reverb && req.url === '/reverb') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<title>Reverb local audio</title><audio controls loop src="/reverb-audio"></audio><script src="/reverb-dsp.js"></script>'); return;
  }
  if (reverb && req.url === '/reverb-dsp.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(reverb.dsp); return; }
  if (reverb && req.url === '/reverb-audio') {
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = range ? Number(range[1]) : 0;
    const end = Math.min(reverb.audio.length - 1, range?.[2] ? Number(range[2]) : reverb.audio.length - 1);
    const audio = reverb.audio.subarray(start, end + 1);
    res.writeHead(range ? 206 : 200, { 'Content-Type': reverb.mime, 'Content-Length': audio.length, 'Accept-Ranges': 'bytes',
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${reverb.audio.length}` } : {}) });
    res.end(audio); return;
  }
  res.setHeader('Content-Type', 'text/html');
  res.end('<title>Test tone</title><button onclick="window.tone = new AudioContext(); const osc = tone.createOscillator(); const gain = tone.createGain(); gain.gain.value = .1; osc.connect(gain).connect(tone.destination); osc.start(); tone.resume()">Play tone</button>');
});
await new Promise((resolve, reject) => fixture.listen(0, '127.0.0.1', resolve).once('error', reject));
const url = 'http://127.0.0.1:' + fixture.address().port;
let lastId = 0;
let data = '';
const requests = new Map();
function launchChrome() {
  const voiceFixture = process.env.MOODSHIFT_TEST_VOICE_WAV;
  const processHandle = spawn(process.env.MOODSHIFT_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    ...(commands ? ['--use-fake-device-for-media-stream'] : []),
    ...(voiceFixture ? ['--use-file-for-fake-audio-capture=' + resolve(voiceFixture)] : []),
    '--user-data-dir=' + profile,
    '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  const exited = new Promise(done => {
    processHandle.once('exit', done);
    processHandle.once('error', error => { console.error(error.message); done(); });
  });
  processHandle.stdio[3].on('error', () => undefined);
  processHandle.stderr.on('data', chunk => {
    if (process.env.CHROME_TEST_DEBUG) process.stderr.write(chunk);
  });
  data = '';
  processHandle.stdio[4].on('data', chunk => {
    data += chunk.toString();
    let end;
    while ((end = data.indexOf('\0')) !== -1) {
      const value = JSON.parse(data.slice(0, end));
      data = data.slice(end + 1);
      requests.get(value.id)?.(value);
    }
  });
  return [processHandle, exited];
}
let [chrome, chromeExited] = launchChrome();
async function closeChrome() {
  await send('Browser.close').catch(() => undefined);
  if (!await Promise.race([chromeExited.then(() => true), wait(3000, false)])) chrome.kill();
  await chromeExited;
}
function send(method, params = {}, sessionId) {
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      requests.delete(id);
      reject(new Error('CDP timeout: ' + method));
    }, pitchOnly ? 30000 : 8000);
    requests.set(id, msg => {
      clearTimeout(timer);
      requests.delete(id);
      if (msg.error) reject(new Error(method + ': ' + msg.error.message));
      else resolve(msg.result);
    });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}
async function find(predicate, label) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const { targetInfos } = await send('Target.getTargets');
    const target = targetInfos.find(predicate);
    if (target) return target;
    await wait(200);
  }
  throw new Error('Missing target: ' + label);
}
async function attach(targetId) {
  return (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
}
async function evaluate(session, expression) {
  const params = { expression, awaitPromise: true, returnByValue: true, userGesture: true };
  let evaluation;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      evaluation = await send('Runtime.evaluate', params, session);
      break;
    } catch (error) {
      if (!error.message.includes('Cannot find default execution context') || attempt === 19) throw error;
      await wait(150);
    }
  }
  const { result, exceptionDetails } = evaluation;
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

async function until(read, accept, label, attempts = 24) {
  let result;
  for (let attempt = 0; attempt < attempts; attempt++) {
    result = await read();
    if (accept(result)) return result;
    await wait(250);
  }
  throw new Error(label + ': ' + JSON.stringify(result));
}

try {
  console.log((await send('Browser.getVersion')).product);
  if (pitchOnly) {
    await checkPitchCore({ send, attach, evaluate, until, origin: url });
  } else await checkExtension();
} finally {
  await send('Browser.close').catch(() => undefined);
  chrome.kill();
  await chromeExited;
  fixture.closeAllConnections();
  await new Promise(resolve => fixture.close(resolve));
  if (dirname(profile) === testDir) {
    await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  }
}

async function checkExtension() {
  if (process.env.MOODSHIFT_EXTENSION_PATH) extensionPath = resolve(process.env.MOODSHIFT_EXTENSION_PATH);
  const { id } = await send('Extensions.loadUnpacked', { path: extensionPath });
  const origin = 'chrome-extension://' + id;
  if (process.env.MOODSHIFT_TUNING_TEST) await checkPitchCore({ send, attach, evaluate, until, origin });
  const worker = await find(t => t.type === 'service_worker' && t.url.startsWith(origin), 'worker');
  let sw = await attach(worker.targetId);
  const { targetId } = await send('Target.createTarget', { url, forTab: true });
  const page = await find(t => t.type === 'page' && t.url === url + '/', 'source page');
  const source = await attach(page.targetId);
  await until(() => evaluate(source, "Boolean(document.querySelector('button'))"), Boolean, 'Tone player');
  await evaluate(source, "document.querySelector('button').click(); tone.resume()");
  await send('Extensions.triggerAction', { id, targetId });
  const read = "chrome.runtime.sendMessage({target:'audio', type:'READ'})";
  const capture = await until(
    () => evaluate(sw, read).catch(() => undefined),
    reply => reply?.status?.features?.rms > 0.03,
    'Local tone did not reach the analyser',
  );
  assert.equal(capture.status.phase, 'capturing');
  assert.equal(capture.status.session.title, 'Test tone');
  {
    const sid = JSON.stringify(capture.status.session.id);
    const applyMix = async () => {
      const reply = await evaluate(sw, `chrome.runtime.sendMessage({target:'audio',type:'APPLY_EFFECTS',sessionId:${sid},patch:{bassDb:5,reverbMix:0.4}})`);
      assert.equal(reply.status.effects.bassDb, 5);
      return reply.status.revision;
    };
    await evaluate(source, "navigator.mediaSession.metadata = new MediaMetadata({title:'Song one'}); window.player = document.body.appendChild(new Audio()); true");
    await wait(650);
    const revision = await applyMix();
    await evaluate(source, "for (const type of ['playing','pause','seeking','seeked','playing']) player.dispatchEvent(new Event(type)); true");
    await wait(650);
    assert.equal((await evaluate(sw, read)).status.revision, revision);
    await evaluate(source, "navigator.mediaSession.metadata = new MediaMetadata({title:'Song two'}); true");
    const neutral = await until(async () => (await evaluate(sw, read)).status,
      state => state.effects.bassDb === 0, 'Media Session transition');
    assert.equal(neutral.effects.reverbMix, 0);
    assert.equal(neutral.session.id, capture.status.session.id);
    assert.ok(neutral.features.rms > 0.03);
    const late = await evaluate(sw, `chrome.runtime.sendMessage({target:'audio',type:'APPLY_EFFECTS',sessionId:${sid},baseRevision:${revision},patch:{bassDb:8}})`);
    assert.equal(late.ok, false);
    await applyMix();
    await evaluate(source, "player.dispatchEvent(new Event('ended'))");
    await until(async () => (await evaluate(sw, read)).status.effects.bassDb, bass => bass === 0, 'Track ended');
    await evaluate(source, "player.remove(); navigator.mediaSession.metadata = null; true");
    console.log('Per-track effects, pause, seek, stale edit and ended checks passed.');
  }
  if (process.env.MOODSHIFT_REDESIGN_TEST) {
    await checkRedesign({ send, evaluate, attach, find, until, origin, sw, read, source, full: false });
  } else {
  if (store) {
    const view = await attach((await find(t => t.url === origin + '/sidepanel.html', 'Store panel')).targetId);
    const query = expression => evaluate(view, expression);
    await until(() => query("document.querySelector('#stop')?.disabled"), disabled => disabled === false, 'Live controls');
    assert.equal(await query('chrome.runtime.getManifest().host_permissions === undefined'), true);
    assert.equal(await query("document.querySelector('#stop').textContent"), 'End session');
    await query("document.querySelector('#open-settings').click()");
    assert.equal(await query("document.querySelector('#settings-dialog').open"), true);
    await query("document.querySelector('#settings-dialog').close()");
    if (process.env.MOODSHIFT_UI_TEST) await checkPanelScroll({ send, evaluate, panel: view });
    assert.equal(await query("document.querySelectorAll('#interpret,#voice-command,#personalization,#chords,#lyric-tabs').length"), 0);
    assert.deepEqual(await query("[...document.querySelectorAll('#primary-nav button')].map(b => b.textContent)"), ['Listen', 'Effects', 'Presets']);
    await query("document.querySelector('#nav-listen').focus()");
    await query("document.querySelector('#nav-listen').dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft'}))");
    assert.equal(await query("document.activeElement.id"), 'nav-presets');
    assert.equal(await query("document.querySelectorAll('#nav-lyrics,#page-lyrics,#playback-preview,#lyrics').length"), 0);
    for (const name of ['shape', 'presets', 'listen']) {
      assert.equal(await query(`document.querySelector('#nav-${name}').click(); document.querySelector('#page-${name}').hidden`), false);
    }
    assert.equal(await query("performance.getEntriesByType('resource').some(r => /^https?:/.test(r.name))"), false);
    const mix = async () => (await evaluate(sw, read)).status;
    await query("document.querySelector('#presets [data-audio-preset=Dreamy]').click()");
    await until(mix, state => state.effects.reverbMix === 0.33, 'Dreamy mix');
    for (const mode of ['original', 'modified']) {
      await query(`document.querySelector('[data-mode=${mode}]').click()`);
      const state = await until(mix, state => state.monitor === mode, 'Monitor ' + mode);
      assert.equal(state.effects.reverbMix, 0.33);
    }
    if (process.env.MUSICMONKEY_STORE_CAPTURE_DIR) {
      const { captureListingPanels } = await import('../chrome-store-release/assets/source/capture-panels.mjs');
      await captureListingPanels({ send, query, view, wait, until, source, evaluate, attach, find, origin,
        status: async () => (await evaluate(sw, read)).status });
    }
    await query("document.querySelector('#presets [data-audio-preset=Underwater]').click()");
    await until(async () => (await evaluate(sw, read)).status.effects.lowpassHz, value => value === 1000, 'Store mood');
    assert.equal(await query("chrome.storage.local.get('moodshiftInstallationId').then(row => Object.keys(row).length)"), 0);
    if (process.env.MUSICMONKEY_STORE_RESTART_TEST) {
      await query("document.querySelector('#presets [data-audio-preset=Dreamy]').click()");
      await until(async () => (await evaluate(sw, read)).status.effects.reverbMix, value => value === 0.33, 'Restart mood');
      await query("document.querySelector('[data-mode=original]').click()");
      await until(async () => (await evaluate(sw, read)).status.monitor, monitor => monitor === 'original', 'Restart monitor');
      await query("document.querySelector('#nav-presets').click(); const field = document.querySelector('#saved-preset-name'); field.value = 'Restart preset'; field.dispatchEvent(new Event('input'))");
      await until(() => query("!document.querySelector('#saved-preset-save').disabled"), Boolean, 'Restart save enabled');
      await query("document.querySelector('#saved-preset-save').click()");
      await until(() => query("[...document.querySelector('#saved-preset-list').options].some(o => o.text === 'Restart preset')"), Boolean, 'Saved Store preset');
      await query("document.querySelector('#nav-listen').click()");
    }
  } else if (capture.status.features) {
    assert.ok(capture.status.features.rms > 0.03, 'local tone reached the real analyser');
    const panel = await find(t => t.url === origin + '/sidepanel.html', 'side panel');
    const view = await attach(panel.targetId);
    const selectPanel = name => evaluate(view, `(() => {
      const dialog = document.querySelector('#settings-dialog');
      if (dialog.open) dialog.close();
      document.querySelector('#nav-${name}').click();
    })()`);
    const preferences = () => evaluate(view, "document.querySelector('#settings-dialog').showModal(); document.querySelector('#personalization').open = true");
    assert.equal(await evaluate(view, "document.querySelector('#page-shape').hidden"), true);
    let cloudApiOrigin;
    if (cloudBuild) {
      const manifest = await evaluate(view, 'chrome.runtime.getManifest()');
      assert.equal(manifest.manifest_version, 3);
      assert.equal(manifest.host_permissions.length, 2);
      assert.ok(manifest.host_permissions.includes('https://lrclib.net/*'));
      assert.ok(manifest.host_permissions.every(pattern => pattern.startsWith('https://')));
      assert.match(manifest.content_security_policy.extension_pages, /connect-src 'self' https:\/\//);
      cloudApiOrigin = new URL(manifest.host_permissions.find(pattern => !pattern.includes('lrclib.net'))).origin;
    }
    assert.equal(await evaluate(view, "document.querySelector('#page-shape').textContent.includes('Instrumental')"), false);
    const click = name => evaluate(view, `[...document.querySelectorAll('button')].find(b => (b.dataset.audioPreset ?? b.textContent) === ${JSON.stringify(name)}).click()`);
    assert.equal(await evaluate(view, "document.querySelector('#presets').children.length"), 4);
    await click('Dreamy');
    await wait(400);
    assert.match(await evaluate(view, "document.querySelector('#feedback').textContent"), /Applied/);
    const afterDreamy = await evaluate(sw, read);
    assert.equal(afterDreamy.status.effects?.reverbMix, 0.33);
    assert.deepEqual(await evaluate(view, "Array.from(document.querySelectorAll('#presets [aria-pressed=true]'), button => button.dataset.audioPreset)"), ['Dreamy']);
    await evaluate(view, "document.querySelector('#nav-listen').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))");
    assert.equal(await evaluate(view, `document.activeElement.id === 'nav-shape'
      && document.querySelector('#page-listen').hidden && !document.querySelector('#page-shape').hidden`), true);
    const afterNavigation = (await evaluate(sw, read)).status;
    assert.equal(afterNavigation.session.id, afterDreamy.status.session.id);
    assert.equal(afterNavigation.revision, afterDreamy.status.revision);
    assert.ok(afterNavigation.features.rms > 0.03);
    assert.equal(await evaluate(view, "Number(document.querySelector('#effect-reverbMix').value)"), 0.33);
    await selectPanel('listen');
    await click('Warm');
    await until(async () => (await evaluate(sw, read)).status.effects.bassDb, value => value === 2, 'Home Warm preset');
    await click('Dreamy');
    await until(async () => (await evaluate(sw, read)).status.effects.bassDb, value => value === 0, 'Home preset');
    await evaluate(view, "document.querySelector('[data-mode=original]').click()");
    await wait(350);
    assert.equal((await evaluate(sw, read)).status.monitor, 'original');
    if (process.env.MOODSHIFT_PRESETS_TEST) {
      await selectPanel('presets');
      await evaluate(view, `document.querySelector('#saved-presets').open = true;
        const name = document.querySelector('#saved-preset-name');
        name.value = 'Restart preset'; name.dispatchEvent(new Event('input'));
        document.querySelector('#saved-preset-save').click()`);
      await until(() => evaluate(view, "document.querySelector('#saved-preset-status').textContent"),
        status => status === 'Preset saved.', 'Saving exact preset');
      await selectPanel('listen');
    }
    await evaluate(view, "document.querySelector('[data-mode=modified]').click()");
    await selectPanel('shape');
    await evaluate(view, "document.querySelector('#effect-tab-space').click(); document.querySelector('[data-reset-effect=space]').click()");
    await wait(350);
    assert.equal((await evaluate(sw, read)).status.effects.reverbMix, 0);
    await selectPanel('shape');
    await evaluate(view, "document.querySelector('#effect-tab-tone').click()");
    await evaluate(view, "const slider = document.querySelector('#effect-bassDb'); slider.value = '3.5'; slider.dispatchEvent(new Event('input')); slider.dispatchEvent(new Event('change'))");
    await wait(350);
    assert.equal((await evaluate(sw, read)).status.effects.bassDb, 3.5);
    assert.equal(await evaluate(view, "document.querySelector('#effect-bassDb').style.getPropertyValue('--fill')"), '77.5%');
    assert.ok(await evaluate(view, 'document.documentElement.scrollWidth <= innerWidth'));
    await selectPanel('listen');
    if (await evaluate(view, "Boolean(document.querySelector('#interpret'))")) {
      const getFeedback = () => evaluate(view, "document.querySelector('#feedback').textContent");
      const submit = () => evaluate(view, "(() => { const field = document.querySelector('#prompt'); field.value = 'A little more bass'; field.dispatchEvent(new Event('input')); document.querySelector('#interpret').requestSubmit(); })()");
      await evaluate(view, 'window.unmockedFetch = window.fetch.bind(window)');
      if (cloudBuild) {
        await evaluate(view, `window.unmockedFetch = window.fetch.bind(window); window.fetch = (url, init) => {
          window.cloudRequest = { url: String(url), authorization: init.headers.Authorization ?? null, installation: init.headers['X-MoodShift-Installation'], redirect: init.redirect };
          return Promise.resolve(Response.json({ actions:[], summary:'Unsupported', unsupported:['test'] }));
        }`);
        await submit();
        await until(getFeedback, text => text.includes('Unsupported'), 'Production API request completed');
        const cloudRequest = await evaluate(view, 'window.cloudRequest');
        assert.match(cloudRequest.installation, /^[0-9a-f-]{36}$/);
        assert.deepEqual(cloudRequest,
          { url: new URL('/api/store/interpret/v2', cloudApiOrigin).href, authorization: null, installation: cloudRequest.installation, redirect: 'error' });
        console.log('Production extension loaded with exact host permissions and sent an anonymous installation ID to its configured HTTPS API.');
      }
      await evaluate(view, "window.fetch = () => Promise.reject(new TypeError('Simulated proxy outage'));");
      await submit();
      await wait(400);
      assert.match(await getFeedback(), /Gemini unavailable/);
      assert.equal((await evaluate(sw, read)).status.effects.bassDb, 3.5);

      await evaluate(view, "window.respond = result => Promise.resolve(Response.json(result)); window.fetch = () => respond({actions:[],summary:'Playback speed is unavailable.',unsupported:['Slow playback']})");
      const revision = (await evaluate(sw, read)).status.revision;
      await submit();
      await wait(200);
      assert.match(await getFeedback(), /Unsupported/);
      assert.doesNotMatch(await getFeedback(), /Applied/);
      assert.equal((await evaluate(sw, read)).status.revision, revision);

      if (!cloudBuild) {
      await evaluate(view, "window.fetch = url => url.endsWith('/v2') ? Promise.resolve(new Response(null,{status:404})) : respond({mode:'patch',patch:{bassDb:5},summary:'More bass.',unsupported:[]})");
      await submit();
      await wait(300);
      assert.match(await getFeedback(), /^Applied ✓/);
      assert.equal((await evaluate(sw, read)).status.effects.bassDb, 5);
      }

      await evaluate(view, "window.fetch = () => new Promise(resolve => { window.releaseReply = () => resolve(Response.json({actions:[{control:'bassDb',operation:'set',value:8}],summary:'More bass.',unsupported:[]})); })");
      await submit();
      assert.match(await getFeedback(), /Interpreting/);
      const beforeSwitch = (await evaluate(sw, read)).status;
      await selectPanel('shape');
      assert.match(await getFeedback(), /Interpreting/);
      assert.equal((await evaluate(sw, read)).status.revision, beforeSwitch.revision);
      await click('Warm');
      await wait(300);
      await until(() => evaluate(view, 'typeof window.releaseReply === "function"'), Boolean, 'Pending Gemini response');
      await evaluate(view, 'window.releaseReply()');
      await wait(200);
      assert.equal((await evaluate(sw, read)).status.effects.bassDb, 2);
      const staleRevision = await evaluate(sw, "chrome.runtime.sendMessage({target:'audio',type:'APPLY_EFFECTS',patch:{bassDb:8},sessionId:" + JSON.stringify(capture.status.session.id) + ",baseRevision:" + revision + "})");
      assert.equal(staleRevision.ok, false);
      await selectPanel('listen');
      console.log('Gemini failure, unsupported response and stale edit checks passed.');
    }
    if (process.env.MOODSHIFT_MEMORY_TEST) {
      const status = () => evaluate(view, "document.querySelector('#memory-status').textContent");
      const feedback = () => evaluate(view, "document.querySelector('#feedback').textContent");
      const submit = prompt => evaluate(view, `(() => {
        const field = document.querySelector('#prompt');
        field.value = ${JSON.stringify(prompt)};
        field.dispatchEvent(new Event('input'));
        document.querySelector('#interpret').requestSubmit();
      })()`);
      const memory = id => evaluate(view, `document.querySelector('#memory-${id}').click()`);
      await preferences();
      await evaluate(view, `document.querySelector('#personalization').open = true;
        window.memoryCalls = [];
        window.fetch = async (url, options) => {
          const data = JSON.parse(options.body);
          window.memoryCalls.push(data);
          return Response.json({ actions: [{ control: 'bassDb', operation: 'set', value: data.localPreferences ? -6 : -4 }], summary: 'Reduced bass.', unsupported: [] });
        }`);
      assert.equal(await evaluate(view, "document.querySelector('#memory-enabled').checked"), false);
      await memory('enabled');
      await until(status, text => text === 'Personalization enabled.', 'Local personalization enable');
      await selectPanel('listen');
      await submit('Remember that I like warmer bass.');
      await until(feedback, text => text === 'Preference saved on this device.', 'Explicit local save prompt');
      await preferences();
      const fill = (suffix, text) => evaluate(view, `(() => {
        const field = document.querySelector('#memory-${suffix}preference');
        field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event('input'));
        document.querySelector('#memory-${suffix}form').requestSubmit();
      })()`);
      await fill('', 'I like moderate reverb.');
      await until(status, text => text === 'Preference saved on this device.', 'Explicit local form save');
      await evaluate(view, "document.querySelector('#memory-local-list li button').click()");
      await fill('', 'I prefer light reverb.');
      await until(status, text => text === 'Local preference updated.', 'Edit local preference');
      await selectPanel('listen');
      await submit('Remove all bass.');
      await until(feedback, text => text.startsWith('Applied ✓'), 'Personalized Gemini ACK');
      let calls = await evaluate(view, 'window.memoryCalls');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].personalization, undefined);
      assert.deepEqual(calls[0].localPreferences, ['I like warmer bass.']);
      assert.equal((await evaluate(sw, read)).status.effects.bassDb, -6);
      await preferences();
      await evaluate(view, "document.querySelector('#memory-local-list li button:nth-child(2)').click()");
      await until(status, text => text === 'Local preference deleted.', 'Delete local preference');
      await memory('enabled');
      await until(status, text => text.startsWith('Personalization disabled.'), 'Local personalization disable');
      await selectPanel('listen');
      await submit('Remove all bass.');
      await until(feedback, text => text.startsWith('Applied ✓'), 'Ordinary Gemini ACK');
      assert.equal(await evaluate(view, "!('personalization' in window.memoryCalls.at(-1)) && !('localPreferences' in window.memoryCalls.at(-1))"), true);
      await preferences();
      assert.equal(await evaluate(view, "document.querySelector('#memory-local-list').children.length"), 1);
      await selectPanel('listen');
      console.log('Local preference CRUD, Gemini context and opt-out passed.');
    }
    if (process.env.MOODSHIFT_UI_TEST) {
      await checkPanelScroll({ send, evaluate, panel: view });
      assert.equal(await evaluate(view, "document.querySelector('#track-platform').textContent"), 'Browser audio');
      assert.equal(await evaluate(view, "!document.querySelector('#song-artwork').getAttribute('src') && Boolean(document.querySelector('#platform-icon svg'))"), true);
      const images = await evaluate(view, `Promise.all(Object.entries(chrome.runtime.getManifest().icons).map(async ([size, src]) => {
        const img = new Image(); img.src = chrome.runtime.getURL(src); await img.decode();
        return [Number(size), img.naturalWidth, img.naturalHeight];
      }))`);
      assert.deepEqual(images, [[16, 16, 16], [32, 32, 32], [48, 48, 48], [128, 128, 128]]);
      assert.equal(await evaluate(view, "!document.querySelector('#cloud-settings, #supermemory-settings')"), true);
    }
    const beforeClose = (await evaluate(sw, read)).status;
    await selectPanel('shape');
    const windowId = await evaluate(sw, `chrome.tabs.get(${beforeClose.session.tabId}).then(tab => tab.windowId)`);
    await evaluate(sw, `chrome.sidePanel.close({windowId:${windowId}})`);
    await until(async () => (await send('Target.getTargets')).targetInfos.some(t => t.targetId === panel.targetId),
      open => !open, 'Side panel closed');
    const withoutPanel = (await evaluate(sw, read)).status;
    assert.equal(withoutPanel.session.id, beforeClose.session.id);
    assert.equal(withoutPanel.revision, beforeClose.revision);
    assert.ok(withoutPanel.features.rms > 0.03);
    await send('Extensions.triggerAction', { id, targetId });
    const reopened = await attach((await find(t => t.url === origin + '/sidepanel.html', 'reopened side panel')).targetId);
    await until(() => evaluate(reopened, "document.querySelector('#nav-shape')?.getAttribute('aria-selected')"),
      selected => selected === 'true', 'Settings selection persisted after reopening');
    await evaluate(reopened, "document.querySelector('#nav-listen').click()");
    console.log('Capture continued while the side panel was closed and Settings selection survived reopening.');
  }
  await send('Extensions.triggerAction', { id, targetId });
  await wait(400);
  assert.equal((await evaluate(sw, read)).status.session.id, capture.status.session.id);
  if (capture.status.features) {
    const second = url + '/?second';
    const secondTab = await send('Target.createTarget', { url: second, forTab: true });
    const secondPage = await find(t => t.url === second, 'second tone tab');
    const secondSession = await attach(secondPage.targetId);
    await until(() => evaluate(secondSession, "Boolean(document.querySelector('button'))"), Boolean, 'Second tone player');
    await evaluate(secondSession, "document.querySelector('button').click(); tone.resume()");
    assert.equal((await evaluate(sw, read)).status.session.id, capture.status.session.id);
    await send('Extensions.triggerAction', { id, targetId: secondTab.targetId });
    const switched = await until(
      async () => (await evaluate(sw, read)).status,
      status => status.session?.id !== capture.status.session.id && status.features?.rms > 0.03,
      'Second tone did not reach the analyser',
    );
    assert.notEqual(switched.session.id, capture.status.session.id);
    assert.ok(switched.features.rms > 0.03);
    assert.equal(switched.effects.bassDb, 0);
    const stale = await evaluate(sw, "chrome.runtime.sendMessage({target:'audio',type:'APPLY_EFFECTS',patch:{bassDb:8},sessionId:" + JSON.stringify(capture.status.session.id) + "})");
    assert.equal(stale.ok, false);
    await send('Target.closeTarget', { targetId: secondPage.targetId });
    await until(async () => (await evaluate(sw, read)).status.phase, phase => phase === 'ready', 'Closed source released capture');
    await send('Extensions.triggerAction', { id, targetId });
  }
  const current = await until(async () => (await evaluate(sw, read)).status,
    state => state.phase === 'capturing' && state.session.title === 'Test tone', 'Reopened tone capture');
  const panel = await find(t => t.url === origin + '/sidepanel.html', 'side panel');
  const view = await attach(panel.targetId);
  await until(() => evaluate(view, "!document.querySelector('#stop').disabled"), Boolean, 'Stop is available');
  if (store) await evaluate(view, "document.querySelector('#open-settings').click()");
  await evaluate(view, "document.querySelector('#stop').click()");
  await until(async () => (await evaluate(sw, read)).status.phase, phase => phase === 'ready', 'Stop acknowledged');
  await until(async () => (await evaluate(sw, 'chrome.tabCapture.getCapturedTabs()'))
    .find(tab => tab.tabId === current.session.tabId)?.status, state => state === 'stopped', 'Tab capture released');
  console.log('Local tone, DSP controls, tab switching and Stop checks passed.');
  if (store && process.env.MUSICMONKEY_STORE_RELOAD_TEST) {
    await send('Extensions.triggerAction', { id, targetId });
    const beforeReload = await until(async () => (await evaluate(sw, read)).status,
      state => state.phase === 'capturing', 'Capture before extension reload');
    const managerTarget = await send('Target.createTarget', { url: 'chrome://extensions/' });
    const manager = await attach(managerTarget.targetId);
    const developerToggle = `document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-toolbar')?.shadowRoot?.querySelector('#devMode')`;
    await until(() => evaluate(manager, `Boolean(${developerToggle})`), Boolean, 'Developer mode toggle');
    await evaluate(manager, `if (!${developerToggle}.checked) ${developerToggle}.click()`);
    await until(() => evaluate(manager, `${developerToggle}.checked`), Boolean, 'Developer mode enabled for unpacked reload');
    const reloadButton = `document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item#${id}')?.shadowRoot?.querySelector('#dev-reload-button')`;
    await until(() => evaluate(manager, `Boolean(${reloadButton})`), Boolean, 'Extensions page Reload button');
    await evaluate(manager, `${reloadButton}.click()`);
    await until(async () => (await send('Target.getTargets')).targetInfos.some(t => t.targetId === worker.targetId),
      present => !present, 'Previous service worker terminated');
    const card = `document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item#${id}')?.data`;
    const details = () => evaluate(manager, `(() => { const data = ${card}; return data && { state: data.state, disableReasons: data.disableReasons, manifestErrors: data.manifestErrors?.map(e => e.message), runtimeErrors: data.runtimeErrors?.map(e => e.message) }; })()`);
    const reloadedCard = await until(details, value => value?.state === 'ENABLED', 'Reloaded extension enabled');
    console.log('Extensions page reports reload state:', reloadedCard.state);
    await send('Target.closeTarget', { targetId: managerTarget.targetId });
    const freshUrl = url + '/?reload';
    const freshTab = await send('Target.createTarget', { url: freshUrl, forTab: true });
    const freshSource = await attach((await find(t => t.type === 'page' && t.url === freshUrl, 'Reloaded fixture tab')).targetId);
    await until(() => evaluate(freshSource, "Boolean(document.querySelector('button'))"), Boolean, 'Reloaded tone player');
    await evaluate(freshSource, "document.querySelector('button').click(); tone.resume()");
    await until(() => send('Extensions.triggerAction', { id, targetId: freshTab.targetId }).then(() => true, () => false),
      Boolean, 'Toolbar action registered after extension reload', 40);
    const reloadedWorker = await find(t => t.type === 'service_worker' && t.url.startsWith(origin), 'Reloaded worker');
    sw = await attach(reloadedWorker.targetId);
    const reloaded = await until(() => evaluate(sw, read).catch(() => undefined),
      reply => reply?.status?.phase === 'capturing' && reply.status.features?.rms > 0.03, 'Capture after reload');
    assert.notEqual(reloaded.status.session.id, beforeReload.session.id);
    assert.equal(reloaded.status.effects.bassDb, 0);
    const reloadedPanel = await attach((await find(t => t.url === origin + '/sidepanel.html', 'Reloaded panel')).targetId);
    await until(() => evaluate(reloadedPanel, "Boolean(document.querySelector('#stop') && !document.querySelector('#stop').disabled)"), Boolean, 'Reloaded Stop');
    await evaluate(reloadedPanel, "document.querySelector('#open-settings').click(); document.querySelector('#stop').click()");
    await until(async () => (await evaluate(sw, read)).status.phase, phase => phase === 'ready', 'Reloaded capture stopped');
    console.log('Extensions page Reload, new capture and Stop passed.');
  }
  if (commands) await checkCommands({ send, evaluate, find, attach, until, url, origin, id, sw, read });
  if (recording) await checkRecordings({ send, evaluate, find, attach, until, url, origin, id, sw, read });
  const tuningSnapshot = tuning ? await checkTuning({ send, evaluate, find, attach, until, url, origin, id, sw, read }) : undefined;
  if (reverb) await checkReverb({ send, evaluate, find, attach, until, url, origin, id, sw, read });
  if (process.env.MOODSHIFT_LYRICS_TEST) {
    const secondSong = process.env.MOODSHIFT_LYRICS_SECOND === '1';
    const { songUrl, songTitle, songArtist, duration } = secondSong
      ? { songUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', songTitle: 'Never Gonna Give You Up', songArtist: 'Rick Astley', duration: 213 }
      : { songUrl: 'https://www.youtube.com/watch?v=AEBld6I_AKs', songTitle: 'Code Monkey', songArtist: 'Jonathan Coulton', duration: 190 };
    const { targetId: songTab } = await send('Target.createTarget', { url: songUrl, forTab: true });
    const track = await find(t => t.url === songUrl, 'lyrics YouTube tab');
    const song = await attach(track.targetId);
    const readMedia = () => evaluate(song, `(() => {
      const player = document.querySelector('#movie_player');
      const video = player?.querySelector('video');
      return { duration: video?.duration, ad: player?.classList.contains('ad-showing') };
    })()`);
    await until(() => evaluate(song, "Boolean(document.querySelector('#movie_player video'))"), Boolean, 'YouTube lyrics player');
    await evaluate(song, "document.querySelector('#movie_player video').play().catch(() => undefined)");
    const media = await until(readMedia, result => Math.abs(result.duration - duration) < 12 && !result.ad,
      'Expected YouTube recording to load', 160);
    await send('Target.activateTarget', { targetId: track.targetId });
    await send('Extensions.triggerAction', { id, targetId: songTab });
    const capture = await until(async () => (await evaluate(sw, read)).status,
      state => state.phase === 'capturing' && state.session.title.includes(songTitle), 'Lyrics capture');
    const lyricsView = async () => attach((await find(t => t.url === origin + '/sidepanel.html', 'lyrics side panel')).targetId);
    let lyricsPanel = await lyricsView();
    const readLyrics = () => evaluate(lyricsPanel, `({
      title: document.querySelector('#lyrics-title')?.value ?? '',
      artist: document.querySelector('#lyrics-artist')?.value ?? '',
      status: document.querySelector('#lyrics-status')?.textContent ?? '',
      count: document.querySelector('#lyrics-viewport')?.childElementCount ?? 0,
    })`);
    const synced = state => state.title === songTitle && state.artist === songArtist
      && /Synchronized lyrics|Showing the closest match/.test(state.status) && state.count > 2;
    await evaluate(lyricsPanel, "document.querySelector('#nav-lyrics').click(); document.querySelector('#view-tab-words')?.click()");
    await until(readLyrics, synced, 'LRCLIB synchronized result for YouTube duration ' + media.duration, 56);
    assert.equal(await evaluate(lyricsPanel, "document.querySelector('#page-lyrics').contains(document.querySelector('#lyrics-viewport'))"), true);
    const highlighted = () => evaluate(lyricsPanel,
      "Array.from(document.querySelector('#lyrics-viewport').children).findIndex(line => line.hasAttribute('aria-current'))");
    async function seek(position) {
      await evaluate(song, `(() => { const video = document.querySelector('#movie_player video'); video.pause(); video.currentTime = ${position}; })()`);
    }
    await seek(22);
    await wait(650); // Drain the previous player position from the playout clock.
    const firstLine = await until(highlighted, line => line >= 0, 'Active lyric at 22 seconds');
    await wait(1000);
    assert.equal(await highlighted(), firstLine);
    await seek(50);
    const secondLine = await until(highlighted, line => line > firstLine, 'Active lyric after forward seek');
    await evaluate(lyricsPanel, "const control = document.querySelector('#lyrics-offset'); control.value = '10'; control.dispatchEvent(new Event('input')); control.dispatchEvent(new Event('change'))");
    await until(highlighted, line => line >= 0 && line < secondLine, 'Offset moves highlight earlier in the song');
    await evaluate(song, "document.querySelector('#movie_player video').playbackRate = 0.5");
    await evaluate(lyricsPanel, "control.value = '0'; control.dispatchEvent(new Event('change'))");
    await until(highlighted, line => line === secondLine, 'Playback-rate and offset changes');

    const windowId = await evaluate(sw, 'chrome.tabs.get(' + capture.session.tabId + ').then(tab => tab.windowId)');
    await evaluate(sw, 'chrome.sidePanel.close({windowId:' + windowId + '})');
    await until(async () => (await send('Target.getTargets')).targetInfos.some(t => t.url === origin + '/sidepanel.html'),
      present => !present, 'Lyrics panel closed');
    await send('Extensions.triggerAction', { id, targetId: songTab });
    lyricsPanel = await lyricsView();
    await until(() => evaluate(lyricsPanel, "Boolean(document.querySelector('#nav-lyrics'))"), Boolean, 'Lyrics navigation ready');
    await evaluate(lyricsPanel, "document.querySelector('#nav-lyrics').click()");
    await until(readLyrics, synced, 'Lyrics restored after panel reopen');
    assert.equal((await evaluate(sw, read)).status.session.id, capture.session.id);
    assert.equal(await highlighted(), secondLine);
    console.log('Live LRCLIB synchronized lyrics, title/artist, pause, seek, playback rate, offset and panel reopen passed.');

    if (process.env.MOODSHIFT_LYRICS_VERSIONS_TEST === '1') {
      await evaluate(lyricsPanel, "document.querySelector('#nav-lyrics').click(); document.querySelector('#view-tab-words')?.click(); document.querySelector('#lyric-versions').open = true");
      const alternative = await until(() => evaluate(lyricsPanel, `Array.from(document.querySelectorAll('#lyric-version-list button')).find(
        button => button.getAttribute('aria-pressed') === 'false' && button.textContent.includes('Synchronized'))?.dataset.id`),
      Boolean, 'Another synchronized LRCLIB recording');
      const screenshots = process.env.MOODSHIFT_SCREENSHOT_DIR;
      if (screenshots) {
        await mkdir(screenshots, { recursive: true });
        await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 834, deviceScaleFactor: 1, mobile: false }, lyricsPanel);
        const { data } = await send('Page.captureScreenshot', { format: 'png' }, lyricsPanel);
        await writeFile(resolve(screenshots, 'lyric-versions.png'), Buffer.from(data, 'base64'));
      }
      await evaluate(lyricsPanel, `document.querySelector('#lyric-version-list button[data-id="${alternative}"]').click()`);
      await until(highlighted, line => line >= 0, 'Chosen recording synchronizes');
      await evaluate(sw, 'chrome.sidePanel.close({windowId:' + windowId + '})');
      await until(async () => (await send('Target.getTargets')).targetInfos.some(t => t.url === origin + '/sidepanel.html'),
        present => !present, 'Close recording selection panel');
      await send('Extensions.triggerAction', { id, targetId: songTab });
      lyricsPanel = await lyricsView();
      await until(() => evaluate(lyricsPanel, "Boolean(document.querySelector('#nav-lyrics'))"), Boolean, 'Lyrics navigation ready');
      await evaluate(lyricsPanel, "document.querySelector('#nav-lyrics').click()");
      await until(() => evaluate(lyricsPanel, "document.querySelector('#lyric-version-list [aria-pressed=true]')?.dataset.id"),
        selected => selected === alternative, 'Chosen recording persisted after panel reopen');
      console.log('A real alternate LRCLIB recording synchronized and remained selected after panel reopen.');
    }

    await evaluate(lyricsPanel, "document.querySelector('[data-audio-preset=Dreamy]').click()");
    await until(async () => (await evaluate(sw, read)).status.effects?.reverbMix,
      reverb => reverb === 0.33, 'Audio preset remains available');

    if (process.env.MOODSHIFT_LYRICS_RELOAD === '1') {
      const documentStarted = await evaluate(song, 'performance.timeOrigin');
      await send('Page.reload', {}, song);
      await until(() => evaluate(song, 'performance.timeOrigin').catch(() => 0), value => value > documentStarted, 'YouTube document reloaded');
      await until(() => evaluate(song, "Boolean(document.querySelector('#movie_player video'))"), Boolean, 'Reloaded YouTube player');
      await evaluate(song, "document.querySelector('#movie_player video').play().catch(() => undefined)");
      await until(readMedia, result => Math.abs(result.duration - duration) < 12 && !result.ad,
        'Expected YouTube recording after refresh', 480);
      await until(readLyrics, synced, 'Synchronized lyrics after YouTube refresh', 56);
      assert.equal((await evaluate(sw, read)).status.session.id, capture.session.id);
      console.log('Live lyrics recovered after a YouTube refresh on the original capture.');
    }

    const beforeNavigation = await evaluate(song, 'performance.timeOrigin');
    const videoId = new URL(songUrl).searchParams.get('v');
    const related = JSON.stringify('#related a[href^="/watch?v="]:not([href*="' + videoId + '"])');
    await until(() => evaluate(song, `Boolean(document.querySelector(${related}))`),
      Boolean, 'YouTube watch recommendation');
    await evaluate(song, `document.querySelector(${related}).click()`);
    await until(() => evaluate(song, 'location.href'), url => !url.includes(videoId), 'YouTube video changed');
    assert.equal(await evaluate(song, 'performance.timeOrigin'), beforeNavigation);
    await until(async () => ({
      ...(await readLyrics()),
      page: await evaluate(song, `({
        url: location.href, title: document.querySelector('ytd-watch-metadata h1')?.textContent?.trim(),
        videoId: document.querySelector('ytd-watch-flexy')?.getAttribute('video-id'),
        duration: document.querySelector('#movie_player video')?.duration,
        ad: document.querySelector('#movie_player')?.classList.contains('ad-showing'),
      })`),
    }), state => state.title !== songTitle && state.title.length > 0,
    'New in-tab song did not replace lyrics metadata', 64);
    assert.equal((await evaluate(sw, read)).status.session.id, capture.session.id);
    console.log('YouTube in-tab navigation replaced the song without restarting capture.');

    await evaluate(lyricsPanel, "document.querySelector('#stop').click()");
    await until(async () => (await evaluate(sw, read)).status.phase, phase => phase === 'ready', 'Lyrics capture stopped');
    await until(readLyrics, state => state.count === 0, 'Lyrics cleared after Stop');
  }
  if (process.env.MOODSHIFT_YOUTUBE_TEST) {
    const youtube = process.env.MOODSHIFT_YOUTUBE_URL ?? 'https://www.youtube.com/watch?v=rZWLwz9_7o0';
    const youtubeTab = await send('Target.createTarget', { url: youtube, forTab: true });
    const youtubePage = await find(t => t.url === youtube || t.url.startsWith('chrome-error:'), 'YouTube page');
    const video = await attach(youtubePage.targetId);
    await wait(3000);
    const result = await evaluate(video, "(async () => { const video = document.querySelector('video'); if (!video) return { title: document.title, page: location.href, detail: document.body?.innerText.slice(0,200) }; video.muted = false; video.play().catch(() => undefined); return { video: true, title: document.title }; })()");
    console.log('YouTube page:', result);
    assert.equal(result.video, true);
    await wait(3000);
    await send('Extensions.triggerAction', { id, targetId: youtubeTab.targetId });
    const youtubeStatus = await until(
      async () => (await evaluate(sw, read)).status,
      status => status.phase === 'capturing' && status.features.rms > 0.001
        && (!tuningSnapshot || status.audioTiming.pitch.phase === 'bypass'),
      'YouTube audio did not reach the analyser',
    );
    if (tuningSnapshot) {
      assert.equal(youtubeStatus.tuning.pitch.enabled, false);
      assert.equal(await evaluate(video, "document.querySelector('video').playbackRate"), 1);
    }
    const playhead = () => evaluate(video, "document.querySelector('video').currentTime");
    const before = await playhead();
    const panel = await find(t => t.url === origin + '/sidepanel.html', 'YouTube side panel');
    const controls = await attach(panel.targetId);
    if (process.env.MOODSHIFT_CHORDS_TEST) {
      await until(() => evaluate(controls, "!document.querySelector('#stop').disabled && !document.hidden"), Boolean, 'YouTube controls visible');
      await evaluate(controls, "document.querySelector('#nav-lyrics').click(); document.querySelector('#view-tab-chords').click()");
      await until(() => evaluate(controls, "!document.querySelector('#view-chords').hidden"),
        Boolean, 'YouTube Chords expanded');
      if (process.env.CHROME_TEST_DEBUG) {
        await evaluate(controls, `window.chordProbe = [];
          const monitor = chrome.runtime.connect({name: ${JSON.stringify('moodshift-live-chords:' + youtubeStatus.session.id)}});
          monitor.onMessage.addListener(sample => { chordProbe.push(sample.chord); if (chordProbe.length > 30) chordProbe.shift(); });
        `);
      }
      const estimated = () => evaluate(controls, `({
        samples: window.chordProbe,
        status: document.querySelector('#chords-status').textContent,
        current: document.querySelector('#chord-current').textContent,
        piano: Boolean(document.querySelector('.chord-piano')),
        guitar: Boolean(document.querySelector('.chord-guitar')),
        visible: !document.hidden && !document.querySelector('#view-chords').hidden,
      })`);
      await until(estimated, value => value.status === 'Locally estimated chords' && value.current !== '—'
        && value.piano && value.guitar, 'Local chord estimates and diagrams on YouTube', 80);
      await evaluate(controls, "document.querySelector('#nav-listen').click()");
      console.log('Local chord estimates and diagrams rendered from a captured YouTube tab.');
    }
    await evaluate(controls, "document.querySelector('[data-audio-preset=Dreamy]').click()");
    await wait(500);
    assert.equal((await evaluate(sw, read)).status.effects.reverbMix, 0.33);
    const windowId = await evaluate(sw, 'chrome.tabs.get(' + youtubeStatus.session.tabId + ').then(tab => tab.windowId)');
    await evaluate(sw, 'chrome.sidePanel.close({windowId:' + windowId + '})');
    await until(
      async () => (await send('Target.getTargets')).targetInfos.some(t => t.targetId === panel.targetId),
      present => !present,
      'YouTube panel did not close',
    );
    const { targetId: backgroundPage } = await send('Target.createTarget', { url: 'about:blank' });
    await wait(600);
    const backgroundCapture = (await evaluate(sw, read)).status;
    assert.equal(backgroundCapture.session.id, youtubeStatus.session.id);
    assert.ok(backgroundCapture.features.rms > 0.001);
    assert.equal(backgroundCapture.effects.reverbMix, 0.33);
    if (tuningSnapshot) {
      assert.equal(backgroundCapture.audioTiming.pitch.latencySeconds, 0);
      assert.deepEqual(backgroundCapture.tuning, youtubeStatus.tuning);
    }
    await until(playhead, position => position > before + 0.75, 'Background YouTube playback did not advance');
    if (process.env.MOODSHIFT_WORKER_TEST) {
      await send('Target.detachFromTarget', { sessionId: sw });
      await wait(32_000);
      await until(
        async () => (await send('Target.getTargets')).targetInfos.some(t => t.targetId === worker.targetId),
        present => !present,
        'Original service worker did not go idle',
      );
      const offscreen = await find(t => t.url === origin + '/offscreen.html', 'persistent offscreen document');
      const audio = await attach(offscreen.targetId);
      const restored = await evaluate(audio, "chrome.runtime.sendMessage({target:'worker',type:'GET_STATUS'})");
      assert.equal(restored.status.session.id, youtubeStatus.session.id);
      assert.equal(restored.status.effects.reverbMix, 0.33);
      const restartedWorker = await find(t => t.type === 'service_worker' && t.url.startsWith(origin), 'restarted worker');
      assert.notEqual(restartedWorker.targetId, worker.targetId);
      sw = await attach(restartedWorker.targetId);
      console.log('Service worker suspended and reconciled the same live session on wake.');
    }
    await send('Target.activateTarget', { targetId: youtubePage.targetId });
    await send('Extensions.triggerAction', { id, targetId: youtubeTab.targetId });
    await wait(400);
    const reopened = await find(t => t.url === origin + '/sidepanel.html', 'reopened YouTube panel');
    const reopenedControls = await attach(reopened.targetId);
    const reopenedStatus = (await evaluate(sw, read)).status;
    assert.equal(reopenedStatus.phase, 'capturing', JSON.stringify(reopenedStatus));
    assert.equal(reopenedStatus.session.id, youtubeStatus.session.id);
    assert.equal(await evaluate(reopenedControls, "document.querySelector('#effect-reverbMix').value"), '0.33');
    await evaluate(reopenedControls, "document.querySelector('#stop').click()");
    await wait(350);
    assert.equal((await evaluate(sw, read)).status.phase, 'ready');
    await until(playhead, position => position > before + 1.5, 'YouTube playback after Stop did not advance');
    await send('Target.closeTarget', { targetId: backgroundPage });
    console.log('YouTube signal, Dreamy ACK, uninterrupted playhead, background capture, panel reopen and Stop passed.');
  }
  async function verifyRestoredTuning() {
    const target = await send('Target.createTarget', { url: origin + '/domain.html' });
    const domain = await attach(target.targetId);
    await until(() => evaluate(domain, "document.querySelector('#domain-preset')?.value"),
      preset => preset === 'balanced', 'Neutral EQ after browser restart');
    assert.deepEqual(await evaluate(domain, 'chrome.storage.local.get(Object.keys(' + JSON.stringify(tuningSnapshot) + '))'), tuningSnapshot);
    await send('Target.closeTarget', { targetId: target.targetId });
    console.log('Saved EQ presets persisted across Chrome restart.');
  }
  if (process.env.MOODSHIFT_PRESETS_TEST) {
    const lastPanel = await attach((await find(t => t.url === origin + '/sidepanel.html', 'side panel before restart')).targetId);
    await evaluate(lastPanel, "document.querySelector('#nav-shape').click()");
    await closeChrome();
    [chrome, chromeExited] = launchChrome();
    const reloaded = await send('Extensions.loadUnpacked', { path: extensionPath });
    assert.equal(reloaded.id, id);
    if (tuningSnapshot) await verifyRestoredTuning();
    const restarted = await send('Target.createTarget', { url: url + '/?restarted', forTab: true });
    const restartedPage = await find(t => t.type === 'page' && t.url === url + '/?restarted', 'restarted tone page');
    const restartedSource = await attach(restartedPage.targetId);
    await until(() => evaluate(restartedSource, "Boolean(document.querySelector('button'))"), Boolean, 'Restarted tone player');
    await evaluate(restartedSource, "document.querySelector('button').click(); tone.resume()");
    await send('Extensions.triggerAction', { id, targetId: restarted.targetId });
    const restartedPanel = await attach((await find(t => t.url === origin + '/sidepanel.html', 'restarted side panel')).targetId);
    const readStatus = () => evaluate(restartedPanel, "chrome.runtime?.sendMessage({target:'worker',type:'GET_STATUS'})");
    await until(readStatus, reply => reply?.status?.phase === 'capturing', 'Restarted capture');
    assert.equal(await evaluate(restartedPanel, "document.querySelector('#nav-shape').getAttribute('aria-selected')"), 'true');
    if (process.env.MOODSHIFT_MEMORY_TEST) {
      const list = () => evaluate(restartedPanel, "Array.from(document.querySelectorAll('#memory-local-list li span'), row => row.textContent)");
      assert.deepEqual(await until(list, rows => rows.length === 1, 'Preferences persisted after Chrome restart'), ['I like warmer bass.']);
      assert.equal(await evaluate(restartedPanel, "document.querySelector('#memory-enabled').checked"), false);
      console.log('Local preference, opt-out and selected tab persisted across Chrome restart.');
    }
    assert.equal((await readStatus()).status.effects.reverbMix, 0);
    await until(() => evaluate(restartedPanel,
      "[...document.querySelector('#saved-preset-list').options].find(option => option.text === 'Restart preset')?.value"),
      Boolean, 'Preset persisted across Chrome restart');
    await evaluate(restartedPanel, `document.querySelector('#saved-presets').open = true;
      window.fetch = () => { throw new Error('Preset restore must work offline'); };
      const select = document.querySelector('#saved-preset-list');
      select.value = [...select.options].find(option => option.text === 'Restart preset').value;
      select.dispatchEvent(new Event('change'));
      document.querySelector('#saved-preset-apply').click()`);
    await until(() => evaluate(restartedPanel, "document.querySelector('#saved-preset-status').textContent"),
      status => status === 'Applied ✓ · Restart preset', 'Offline preset ACK');
    const saved = (await readStatus()).status;
    assert.equal(saved.effects.reverbMix, 0.33);
    assert.equal(saved.effects.trebleDb, -2);
    assert.equal(saved.monitor, 'original');
    console.log('Saved preset persisted across Chrome restart and restored exact DSP settings and monitor offline.');
  }
  if (tuningSnapshot && !process.env.MOODSHIFT_PRESETS_TEST) {
    await closeChrome();
    [chrome, chromeExited] = launchChrome();
    const restarted = await send('Extensions.loadUnpacked', { path: extensionPath });
    assert.equal(restarted.id, id);
    await verifyRestoredTuning();
  }
  }
}
