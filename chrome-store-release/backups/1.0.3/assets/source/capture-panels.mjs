import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Runs inside the Store smoke test after a real tabCapture session is established.
export async function captureListingPanels({ send, query, view, wait, until, status }) {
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
    await click('#nav-listen');
    await click('#presets [data-audio-preset=Dreamy]');
    await until(status, state => state.effects.reverbMix === 0.33, 'Listing Dreamy mood');
    await capture('listen');
    await click('#nav-shape');
    await click('#effect-tab-tone');
    await change('#effect-bassDb', 4);
    await until(status, state => state.effects.bassDb === 4, 'Listing bass adjustment');
    await capture('equalizer');
    await click('#effect-tab-pitch');
    await change('#pitch-value', -2);
    await until(status, state => state.tuning.pitch.semitones === -2 && state.audioTiming.pitch.phase === 'active', 'Listing pitch adjustment');
    await capture('pitch');
    await click('#effect-tab-space');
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
  }
}
