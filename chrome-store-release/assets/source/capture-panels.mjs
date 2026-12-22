import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Original arpeggio and sustained bass, synthesized in the captured source tab.
async function playDemo() {
  await window.tone.suspend();
  document.title = 'Amber Drift';
  const audio = window.listingAudio = new AudioContext();
  await audio.resume();
  const chords = [[45, 52, 60, 64, 71], [41, 48, 57, 60, 67], [48, 55, 59, 62, 64], [43, 50, 57, 59, 62]];
  for (let bar = 0; bar < 24; bar++) {
    const notes = chords[bar % chords.length];
    for (let beat = 0; beat < 8; beat++) {
      const start = audio.currentTime + bar * 2.4 + beat * 0.3;
      const voice = audio.createOscillator();
      const gain = audio.createGain();
      const note = notes[[0, 1, 3, 2, 4, 2, 3, 1][beat]];
      voice.type = beat === 0 ? 'sine' : 'triangle';
      voice.frequency.value = 440 * 2 ** ((note - 69) / 12);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.10, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (beat === 0 ? 2.4 : 1.7));
      voice.connect(gain).connect(audio.destination);
      voice.start(start);
      voice.stop(start + 2.5);
    }
  }
}

export async function captureListingPanels({ send, query, view, wait, until, status, source, evaluate, attach, find, origin }) {
  const directory = resolve(process.env.MUSICMONKEY_STORE_CAPTURE_DIR);
  await mkdir(directory, { recursive: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 440, height: 720, deviceScaleFactor: 2, mobile: false }, view);
  await query('document.fonts.ready.then(() => true)');
  const click = selector => query(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const change = (selector, value) => query(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.value = ${JSON.stringify(String(value))}; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); })()`);
  const capture = async name => {
    await query("document.activeElement?.blur(); document.querySelector('.page-scroll').scrollTop = 0");
    await wait(350);
    assert.equal((await status()).phase, 'capturing');
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, view);
    await writeFile(resolve(directory, name + '.png'), Buffer.from(data, 'base64'));
  };
  try {
    await evaluate(source, '(' + playDemo.toString() + ')()');
    await until(() => query("document.querySelector('#status').textContent"), title => title === 'Amber Drift', 'Demo title');
    await wait(1000);
    await click('#nav-listen');
    await click('#presets [data-audio-preset=Dreamy]');
    await until(status, state => state.effects.reverbMix === 0.33, 'Listing Dreamy mood');
    await capture('listen');
    await click('#nav-shape');
    await click('#effect-tab-tone');
    await change('#effect-bassDb', 4);
    await until(status, state => state.effects.bassDb === 4, 'Listing bass adjustment');
    await click('#open-domain');
    const editor = await find(t => t.url === origin + '/domain.html', 'Detailed EQ');
    const eq = await attach(editor.targetId);
    await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 680, deviceScaleFactor: 2, mobile: false }, eq);
    await until(() => evaluate(eq, "document.querySelector('#domain-preset')?.value"), Boolean, 'EQ presets');
    await evaluate(eq, "const preset = document.querySelector('#domain-preset'); preset.value = 'bass'; preset.dispatchEvent(new Event('change')); true");
    await until(status, state => state.tuning.eq.preset === 'bass', 'Bass Boost EQ');
    await wait(700);
    const graph = await send('Page.captureScreenshot', { format: 'png' }, eq);
    await writeFile(resolve(directory, 'equalizer.png'), Buffer.from(graph.data, 'base64'));
    await send('Target.closeTarget', { targetId: editor.targetId });
    await click('#effect-tab-pitch');
    await change('#pitch-value', -2);
    await until(status, state => state.tuning.pitch.semitones === -2 && state.audioTiming.pitch.phase === 'active', 'Listing pitch adjustment');
    await capture('pitch');
    await click('#effect-tab-space');
    await change('#effect-delayMs', 240);
    await until(status, state => state.effects.delayMs === 240, 'Echo time');
    await change('#effect-delayMix', 0.18);
    await until(status, state => state.effects.delayMix === 0.18, 'Echo amount');
    await change('#effect-reverbMix', 0.33);
    await until(status, state => state.effects.reverbMix === 0.33, 'Listing reverb adjustment');
    await capture('reverb');
    await click('#nav-presets');
    await change('#saved-preset-name', 'Late night mix');
    await click('#saved-preset-save');
    await until(() => query("[...document.querySelector('#saved-preset-list').options].some(o => o.text === 'Late night mix')"), Boolean, 'Listing saved preset');
    await capture('presets');
    console.log('Captured five genuine live extension panel screenshots.');
  } finally {
    await send('Emulation.clearDeviceMetricsOverride', {}, view);
    await click('#nav-listen');
    await evaluate(source, "document.title = 'Test tone'; window.listingAudio?.close(); tone.resume()");
    await wait(800);
  }
}
