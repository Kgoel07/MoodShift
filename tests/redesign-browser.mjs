
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { resolve } from 'node:path';

export async function checkRedesign({ send, evaluate, attach, find, until, origin, sw, read, full }) {
  const panel = await attach((await find(t => t.url === origin + '/sidepanel.html', 'Redesigned side panel')).targetId);
  const status = async () => (await evaluate(sw, read)).status;
  const click = selector => evaluate(panel, 'document.querySelector(' + JSON.stringify(selector) + ').click()');
  const query = expression => evaluate(panel, expression);
  const state = await until(status, value => value.phase === 'capturing', 'Redesigned capture');
  const storage = await query("chrome.storage.local.get('moodshiftHomeLayout')");
  await query("chrome.storage.local.set({moodshiftHomeLayout:{...(" + JSON.stringify(storage.moodshiftHomeLayout ?? {}) + "),equalizer:false,pitch:true}})");
  await until(() => query("document.querySelector('[data-pin=pitch]').checked && !document.querySelector('[data-pin=tone]').checked"), Boolean, 'Migrated pin preferences');
  const update = (type, fields) => query('chrome.runtime.sendMessage(' + JSON.stringify({
    target: 'worker', type, sessionId: state.session.id, ...fields,
  }) + ')');
  const write = async (name, solution = panel) => {
    const dir = process.env.MOODSHIFT_SCREENSHOT_DIR;
    if (!dir) return;
    await mkdir(dir, { recursive: true });
    await wait(180);
    const { data } = await send('Page.captureScreenshot', { format: 'png' }, solution);
    await writeFile(resolve(dir, name + '.png'), Buffer.from(data, 'base64'));
  };

  await click('#nav-listen');
  await click('#presets [data-audio-preset=Dreamy]');
  await until(status, s => s.effects.reverbMix === 0.33, 'Dreamy applied from Listen');
  assert.equal(await query("document.querySelector('#presets [data-audio-preset=Dreamy]').getAttribute('aria-pressed')"), 'true');
  await click('#nav-shape');
  assert.equal(await query("Boolean(document.querySelector('#effect-tab-stems'))"), full);
  await click('#effect-tab-space');
  await click('[data-reset-effect=space]');
  await until(status, s => s.effects.reverbMix === 0 && s.effects.trebleDb === -2, 'Reset isolated to Space');
  await click('#effect-tab-tone');
  const change = (selector, value) => query(`{ const slider = document.querySelector(${JSON.stringify(selector)});
    slider.value = ${JSON.stringify(String(value))}; slider.dispatchEvent(new Event('input')); slider.dispatchEvent(new Event('change')); }`);
  await change('#effect-bassDb', -4);
  await until(status, s => s.effects.bassDb === -4, 'Bass updated with a real slider');
  await change('#effect-trebleDb', -3);
  await until(status, s => s.effects.trebleDb === -3, 'Treble updated with a real slider');
  assert.ok((await update('SET_REVERB', { patch: { amount: 0.35 } })).ok);
  await click('#nav-listen');
  await until(() => query("document.querySelector('#applied-chips').textContent.includes('−4 dB')"), Boolean, 'Now Applied reports acknowledged controls');
  assert.equal(await query("document.querySelector('#presets [data-audio-preset=Dreamy]').getAttribute('aria-pressed')"), 'false');
  await query("[...document.querySelectorAll('.applied-chip')].find(chip => chip.textContent.startsWith('Bass')).click()");
  assert.equal(await query('document.activeElement.id'), 'effect-bassDb');
  assert.equal(await query("document.querySelector('#effect-tab-tone').getAttribute('aria-selected')"), 'true');
  await click('[data-pin=tone]');
  await until(() => query("chrome.storage.local.get('moodshiftHomeLayout').then(values => values.moodshiftHomeLayout?.equalizer)"), Boolean, 'Pin persisted');
  await click('#nav-listen');
  await until(() => query("Boolean(document.querySelector('#pinned-controls #effect-bassDb'))"), Boolean, 'Pinned controls are usable on Listen');
  await click('#nav-shape');
  await click('[data-pin=tone]');
  await until(() => query("chrome.storage.local.get('moodshiftHomeLayout').then(values => values.moodshiftHomeLayout?.equalizer === false)"), Boolean, 'Unpin persisted');
  assert.equal((await status()).effects.bassDb, -4);
  await click('[data-mode=original]');
  await until(status, s => s.monitor === 'original', 'Original monitor');
  await click('#nav-listen');
  assert.match(await query("document.querySelector('#applied-chips').textContent"), /Bass.*Bypassed/);
  await click('[data-mode=modified]');
  await until(status, s => s.monitor === 'modified', 'Modified monitor');
  assert.equal((await status()).session.id, state.session.id);

  for (const width of [320, 360, 400, 500, 375]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 834, deviceScaleFactor: 1, mobile: false }, panel);
    for (const page of ['listen', 'shape', 'lyrics', 'presets']) {
      await click('#nav-' + page);
      const layout = await query(`(() => {
        const nav = document.querySelector('#primary-nav').getBoundingClientRect();
        const page = document.querySelector('.panel-page:not([hidden])');
        const scroll = document.querySelector('.page-scroll');
        scroll.scrollTop = scroll.scrollHeight;
        const after = document.querySelector('#primary-nav').getBoundingClientRect();
        scroll.scrollTop = 0;
        return { fits: page.scrollWidth <= innerWidth && document.documentElement.scrollWidth <= innerWidth,
          bottom: Math.round(nav.bottom), height: innerHeight, fixed: after.bottom === nav.bottom };
      })()`);
      assert.ok(layout.fits && layout.fixed && Math.abs(layout.bottom - layout.height) <= 1, JSON.stringify({ width, page, layout }));
      if (width === 375) await write(page === 'shape' ? 'tone' : page);
    }
  }
  await click('#nav-shape');
  for (const effect of ['space', 'pitch', 'grit', ...(full ? ['stems'] : [])]) {
    await click('#effect-tab-' + effect);
    await write(effect);
  }
  await click('#nav-lyrics');
  await click('#view-tab-chords');
  await write('chords');
  await click('#open-settings');
  assert.ok(await query("document.querySelector('#settings-dialog').open"));
  await write('settings');
  await query("document.querySelector('#settings-dialog').close()");
  await click('#nav-shape');
  await click('#effect-tab-tone');
  await click('#open-tone-graph');
  const editorTarget = await find(t => t.url === origin + '/domain.html', 'Domain Expansion');
  const editor = await attach(editorTarget.targetId);
  await until(() => evaluate(editor, 'document.querySelectorAll(".eq-point").length'), count => count >= 6, 'Domain Expansion controls');
  await write('domain', editor);
  await send('Target.closeTarget', { targetId: editorTarget.targetId });
  await click('#nav-listen');
  await click('#voice-command');
  const voiceTarget = await find(t => t.url === origin + '/voice.html', 'Voice command page');
  const voice = await attach(voiceTarget.targetId);
  await until(() => evaluate(voice, "Boolean(document.querySelector('#voice-listen'))"), Boolean, 'Voice command controls');
  await write('voice', voice);
  await send('Target.closeTarget', { targetId: voiceTarget.targetId });
  await click('#open-settings');
  await click('#stop');
  await until(status, s => s.phase === 'ready', 'Stop from the settings dialog');
  console.log('Redesign checks passed: real capture, mood state, A/B, chips, category reset, legacy layout and pin writes, four pages at five widths, editor, voice and Stop.');
}
