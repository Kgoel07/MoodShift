import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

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

export async function checkRecordings({ send, evaluate, find, attach, until, url, origin, id, sw, read }) {
  const source = url + '/recording-fixture';
  const { targetId: tab } = await send('Target.createTarget', { url: source, forTab: true });
  const page = await attach((await find(t => t.type === 'page' && t.url === source, 'Recording fixture page')).targetId);
  await evaluate(page, 'document.querySelector("audio").play()');
  await send('Extensions.triggerAction', { id, targetId: tab });
  const state = () => evaluate(sw, read).then(reply => reply.status);
  const capture = await until(state, s => s.phase === 'capturing' && s.session.title === 'MoodShift lyric timing fixture', 'Captured lyric fixture');
  const openPanel = async () => attach((await find(t => t.url === origin + '/sidepanel.html', 'Recording panel')).targetId);
  let panel = await openPanel();
  const chosen = () => evaluate(panel, "document.querySelector('#lyric-version-list [aria-pressed=true]')?.dataset.id");
  const original = await until(chosen, Boolean, 'Live LRCLIB ranking displayed');
  assert.equal(await evaluate(panel, "document.querySelector('#lyrics-title').value"), 'Never Gonna Give You Up');
  assert.equal(await evaluate(panel, "document.querySelector('#lyrics-artist').value"), 'Rick Astley');
  await evaluate(panel, "document.querySelector('#nav-lyrics').click(); document.querySelector('#view-tab-words').click(); document.querySelector('#lyric-versions').open = true");
  const alternative = await evaluate(panel, `Array.from(document.querySelectorAll('#lyric-version-list button')).find(
    b => b.getAttribute('aria-pressed') === 'false' && b.querySelector('span').textContent.includes('Synchronized'))?.dataset.id`);
  assert.match(alternative, /^\d+$/);
  const before = await evaluate(panel, "document.querySelector('#lyrics-viewport').childElementCount");
  assert.ok(before > 2);
  const screenshots = process.env.MOODSHIFT_SCREENSHOT_DIR;
  if (screenshots) {
    await mkdir(screenshots, { recursive: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 834, deviceScaleFactor: 1, mobile: false }, panel);
    const height = await evaluate(panel, "Math.max(350, Math.ceil(document.querySelector('#lyric-versions').getBoundingClientRect().bottom))");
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
  await until(chosen, value => value === alternative, 'Recording selection restored across reopen');
  assert.equal((await state()).session.id, capture.session.id);
  await evaluate(panel, "document.querySelector('#stop').click()");
  await until(state, s => s.phase === 'ready', 'Recording fixture stopped');
  console.log('Live LRCLIB rankings, recording selection, timing after seeks, and persistence passed in Chrome with a generated timing source.');
}
