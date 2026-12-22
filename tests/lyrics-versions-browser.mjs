import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export function recordingFixture() {
  const rate = 8000, duration = 213, length = rate * duration * 2;
  const wav = Buffer.alloc(44 + length);
  wav.write('RIFF'); wav.writeUInt32LE(length + 36, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(length, 40);
  const second = Buffer.alloc(rate * 2);
  for (let i = 0; i < rate; i++) second.writeInt16LE(Math.round(1400 * Math.sin(2 * Math.PI * 440 * i / rate)), i * 2);
  for (let i = 0; i < duration; i++) second.copy(wav, 44 + i * second.length);
  return (req, res) => {
    if (req.url === '/recording-fixture') {
      res.setHeader('Content-Type', 'text/html');
      res.end(`<title>MoodShift lyric timing fixture</title><audio controls src="/recording-fixture.wav"></audio>
        <script>navigator.mediaSession.metadata = new MediaMetadata({ title: 'Never Gonna Give You Up (Official Audio)', artist: 'Rick Astley' });</script>`);
    } else if (req.url === '/recording-fixture.wav') {
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      const start = range ? Number(range[1]) : 0;
      const end = Math.min(wav.length - 1, range?.[2] ? Number(range[2]) : wav.length - 1);
      const data = wav.subarray(start, end + 1);
      res.writeHead(range ? 206 : 200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': data.length,
        ...(range ? { 'Content-Range': `bytes ${start}-${end}/${wav.length}` } : {}) });
      res.end(data);
    } else return false;
    return true;
  };
}

// Intercept at the panel-to-worker boundary so the regression needs no provider.
export async function checkLyricsPrivacy({ query, evaluate, source, until, wait }) {
  const click = id => query(`document.getElementById('${id}').click()`);
  const requests = () => query('window.lyricQueries');
  const changeSong = async title => {
    await evaluate(source, `navigator.mediaSession.metadata = new MediaMetadata({title:${JSON.stringify(title)},artist:'Local Artist'}); true`);
    await until(() => query("document.querySelector('#lyrics-title').value"), name => name === title, 'Local metadata');
  };
  await query(`{
    window.lyricQueries = [];
    window.originalSend = chrome.runtime.sendMessage;
    chrome.runtime.sendMessage = function(message, ...args) {
      if (message.target !== 'lyrics') return window.originalSend.call(chrome.runtime, message, ...args);
      if (message.cancel) {
        window.cancelled = message.cancel;
        return Promise.resolve();
      }
      window.lyricQueries.push(message.query.title);
      if (message.query.title === 'Pending') {
        window.pendingId = message.requestId;
        return new Promise(resolve => { window.finishLate = resolve; });
      }
      return Promise.resolve({kind:'synced', lines:[{time:0, text:message.query.title}]});
    };
  }`);
  try {
    await click('nav-listen');
    await evaluate(source, "window.demo = document.body.appendChild(new Audio('/recording-fixture.wav')); demo.play()");
    await changeSong('First Light');
    await wait(1100);
    assert.deepEqual(await requests(), []);
    await click('nav-lyrics');
    await click('nav-shape');
    await wait(900);
    assert.deepEqual(await requests(), []);
    await click('nav-lyrics');
    await click('nav-lyrics');
    await until(requests, names => names.length === 1, 'First explicit lookup');
    await click('nav-listen');
    await until(() => query("document.querySelector('#preview-lyric').textContent"), text => text === 'First Light', 'Current line on Listen');
    await click('nav-lyrics');
    await wait(900);
    assert.deepEqual(await requests(), ['First Light']);
    await changeSong('Pending');
    await until(requests, names => names.length === 2, 'Follow visible track change');
    await click('nav-presets');
    assert.equal(await query('window.cancelled === window.pendingId && !!window.pendingId'), true);
    await query("window.finishLate({kind:'plain',text:'Stale result'})");
    await changeSong('After Hours');
    await wait(950);
    assert.deepEqual(await requests(), ['First Light', 'Pending']);
    assert.equal(await query("document.querySelector('#lyrics-viewport').textContent"), '');
    await click('nav-lyrics');
    await until(requests, names => names.length === 3, 'Fetch current song on return');
    assert.deepEqual(await requests(), ['First Light', 'Pending', 'After Hours']);
    console.log('Lyrics privacy passed: idle Listen, cancelled debounce, duplicate opens, preview, visible/hidden track changes and stale reply.');
  } finally {
    await click('nav-listen');
    await evaluate(source, "demo.pause(); demo.remove(); navigator.mediaSession.metadata = null; true");
    await query('chrome.runtime.sendMessage = window.originalSend; true');
    await wait(700);
  }
}

export async function checkRecordings({ send, evaluate, find, attach, until, url, origin, id, sw, read }) {
  const source = url + '/recording-fixture';
  const { targetId: tab } = await send('Target.createTarget', { url: source, forTab: true });
  const page = await attach((await find(t => t.type === 'page' && t.url === source, 'Recording fixture page')).targetId);
  await until(() => evaluate(page, "Boolean(document.querySelector('audio'))"), Boolean, 'Recording player ready');
  await evaluate(page, 'document.querySelector("audio").play()');
  await send('Extensions.triggerAction', { id, targetId: tab });
  const state = () => evaluate(sw, read).then(reply => reply.status);
  const capture = await until(state, s => s.phase === 'capturing' && s.session.title === 'MoodShift lyric timing fixture', 'Captured lyric fixture');
  const openPanel = async () => attach((await find(t => t.url === origin + '/sidepanel.html', 'Recording panel')).targetId);
  let panel = await openPanel();
  const lastLookup = () => evaluate(sw, "chrome.storage.session.get('lyricsLookup').then(data => data.lyricsLookup?.lastFinished ?? 0)");
  await evaluate(panel, "document.querySelector('#nav-listen').click()");
  await until(() => evaluate(panel, "document.querySelector('#lyrics-title').value"), title => title === 'Never Gonna Give You Up', 'Track recognized locally');
  const before = await lastLookup();
  await delay(1300);
  assert.equal(await lastLookup(), before, 'Listen must leave the lookup cache untouched');
  await evaluate(panel, "document.querySelector('#nav-lyrics').click(); document.querySelector('#view-tab-words')?.click()");
  const chosen = () => evaluate(panel, "document.querySelector('#lyric-version-list [aria-pressed=true]')?.dataset.id");
  await until(chosen, Boolean, 'Live LRCLIB ranking displayed', 64);
  const fetched = await lastLookup();
  assert.ok(fetched > before, 'Opening Lyrics performed a lookup');
  assert.equal(await evaluate(panel, "document.querySelector('#lyrics-title').value"), 'Never Gonna Give You Up');
  assert.equal(await evaluate(panel, "document.querySelector('#lyrics-artist').value"), 'Rick Astley');
  await evaluate(panel, "document.querySelector('#lyric-versions').open = true");
  const alternative = await evaluate(panel, `Array.from(document.querySelectorAll('#lyric-version-list button')).find(
    b => b.getAttribute('aria-pressed') === 'false' && b.querySelector('span').textContent.includes('Synchronized'))?.dataset.id`);
  assert.match(alternative, /^\d+$/);
  assert.ok(await evaluate(panel, "document.querySelector('#lyrics-viewport').childElementCount") > 2);
  const screenshots = process.env.MOODSHIFT_SCREENSHOT_DIR;
  if (screenshots) {
    await mkdir(screenshots, { recursive: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 834, deviceScaleFactor: 1, mobile: false }, panel);
    const height = await evaluate(panel, "Math.ceil(document.querySelector('#lyric-versions').getBoundingClientRect().bottom)");
    const { data } = await send('Page.captureScreenshot', { format: 'png',
      clip: { x: 0, y: 0, width: 375, height, scale: 1 } }, panel);
    await writeFile(resolve(screenshots, 'lyric-versions.png'), Buffer.from(data, 'base64'));
  }
  await evaluate(panel, `document.querySelector('#lyric-version-list button[data-id="${alternative}"]').click()`);
  const highlight = () => evaluate(panel, "Array.from(document.querySelector('#lyrics-viewport').children).findIndex(el => el.getAttribute('aria-current') === 'true')");
  await evaluate(page, 'document.querySelector("audio").currentTime = 24');
  const first = await until(highlight, line => line >= 0, 'Alternate lyrics synchronize');
  await evaluate(page, 'document.querySelector("audio").currentTime = 60');
  await until(highlight, line => line > first, 'Alternate lyrics follow a seek');
  assert.equal(await chosen(), alternative);
  const windowId = await evaluate(sw, `chrome.tabs.get(${capture.session.tabId}).then(tab => tab.windowId)`);
  await evaluate(sw, `chrome.sidePanel.close({windowId:${windowId}})`);
  await until(async () => (await send('Target.getTargets')).targetInfos.some(t => t.url === origin + '/sidepanel.html'),
    present => !present, 'Recording panel closed');
  await send('Extensions.triggerAction', { id, targetId: tab });
  panel = await openPanel();
  await until(() => evaluate(panel, "document.querySelector('#nav-listen')?.getAttribute('aria-selected')"), s => s === 'true', 'Reopened on Listen');
  await evaluate(panel, "document.querySelector('#nav-lyrics').click()");
  await until(chosen, value => value === alternative, 'Recording selection restored across reopen');
  assert.equal(await lastLookup(), fetched, 'Reopening Lyrics reused the cached recording');
  assert.equal((await state()).session.id, capture.session.id);
  await evaluate(panel, "document.querySelector('#stop').click()");
  await until(state, s => s.phase === 'ready', 'Recording fixture stopped');
  console.log('Live LRCLIB rankings, recording selection, timing after seeks, and persistence passed in Chrome with a generated timing source.');
}
