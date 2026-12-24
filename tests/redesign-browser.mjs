
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { resolve } from 'node:path';

export async function checkPanelScroll({ send, evaluate, panel }) {
  const query = expression => evaluate(panel, expression);
  const click = id => query(`document.getElementById(${JSON.stringify(id)}).click()`);
  assert.deepEqual(await query("[...document.querySelectorAll('#effect-tabs button')].map(button => button.textContent)"),
    ['Shape', 'Space', 'Pitch', 'Grit']);
  for (const [width, height] of [[320, 480], [512, 822], [512, 1040], [375, 540], [375, 834]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, panel);
    for (const page of await query("[...document.querySelectorAll('#primary-nav button')].map(b => b.id.slice(4))")) {
      await click('nav-' + page);
      const layout = await query(`(() => {
        const scroll = document.querySelector('.page-scroll');
        scroll.scrollTop = scroll.scrollHeight;
        window.scrollTo(0, 1000);
        document.body.scrollTop = 1000;
        const nav = document.getElementById('primary-nav').getBoundingClientRect();
        const source = document.querySelector('.source').getBoundingClientRect();
        return {
          navAtBottom: Math.abs(nav.bottom - innerHeight) <= 1,
          sourceAtTop: Math.abs(source.top - (document.querySelector('.brand-bar')?.getBoundingClientRect().bottom ?? 0)) <= 1,
          innerScroll: scroll.clientHeight > 0 && scroll.scrollTop <= scroll.scrollHeight - scroll.clientHeight + 1,
          documentLocked: window.scrollY === 0 && document.body.scrollTop === 0 && document.documentElement.scrollHeight <= innerHeight,
          fits: document.documentElement.scrollWidth <= innerWidth,
        };
      })()`);
      assert.ok(Object.values(layout).every(Boolean), JSON.stringify({ width, height, page, layout }));
      const screenshots = process.env.MOODSHIFT_SCREENSHOT_DIR;
      if (screenshots && width === 512 && height === 822 && (page === 'listen' || page === 'shape')) {
        if (page === 'shape') await query("document.querySelector('.page-scroll').scrollTop = 0");
        await mkdir(screenshots, { recursive: true });
        const { data } = await send('Page.captureScreenshot', { format: 'png' }, panel);
        await writeFile(resolve(screenshots, page === 'listen' ? 'extension-scroll-bottom.png' : 'extension-effects-tabs.png'), Buffer.from(data, 'base64'));
      }
    }
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 500, deviceScaleFactor: 1, mobile: false }, panel);
  await click('nav-listen');
  const originalScroll = await query(`(() => {
    const scroll = document.querySelector('.page-scroll');
    scroll.scrollTop = scroll.scrollHeight;
    return scroll.scrollTop;
  })()`);
  assert.ok(originalScroll > 0);
  await click('nav-presets');
  await click('nav-listen');
  assert.equal(await query("document.querySelector('.page-scroll').scrollTop"), originalScroll);
  await send('Emulation.clearDeviceMetricsOverride', {}, panel);
  await click('nav-listen');
  await query("document.querySelector('.page-scroll').scrollTop = 0");
  console.log('Side-panel viewport resizing, navigation, document scroll lock and per-page scroll restoration passed.');
}

export async function checkRedesign({ send, evaluate, attach, find, until, origin, sw, read, full, source }) {
  const panel = await attach((await find(t => t.url === origin + '/sidepanel.html', 'Redesigned side panel')).targetId);
  const status = async () => (await evaluate(sw, read)).status;
  const click = selector => evaluate(panel, 'document.querySelector(' + JSON.stringify(selector) + ').click()');
  const query = expression => evaluate(panel, expression);
  const state = await until(status, value => value.phase === 'capturing', 'Redesigned capture');
  // Existing profiles can still contain retired layout data.
  await query("chrome.storage.local.set({moodshiftHomeLayout:{pitch:true},moodshiftDisplayOptions:{lyricsOpen:false}})");
  assert.equal(await query("Boolean(document.querySelector('[data-pin], #pinned-controls'))"), false);
  await until(() => query("[...document.querySelectorAll('#segments [data-live]')].length"), count => count > 0, 'Live meter signal');
  const bands = () => query("[...document.querySelectorAll('#segments span')].map(bar=>bar.style.getPropertyValue('--level')).join(',')");
  const before = await bands();
  await evaluate(source, "window.brightTone = tone.createOscillator(); brightTone.frequency.value = 2500; const g = tone.createGain(); g.gain.value = .18; brightTone.connect(g).connect(tone.destination); brightTone.start()");
  await until(bands, value => value !== before, 'Live meter reacts to a changed spectrum');
  await evaluate(source, "tone.suspend()");
  await until(() => query("Boolean(document.querySelector('#segments [data-live]'))"), active => !active, 'Silent meter clears');
  await evaluate(source, "tone.resume()");
  const longTitle = 'A long song name (feat. ' + 'Artist & '.repeat(55) + ') ' + 'M'.repeat(180);
  await evaluate(source, 'document.title = ' + JSON.stringify(longTitle));
  await until(() => query("document.querySelector('#status').title"), title => title.includes('MMMMM'), 'Complete long title retained in tooltip');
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
  assert.ok(await query("Boolean(document.querySelector('#home-pitch #pitch-value')?.getClientRects().length && document.querySelector('#home-reverb #effect-reverbMix')?.getClientRects().length)"));
  assert.equal(await query("document.querySelectorAll('#pitch-value').length + document.querySelectorAll('#effect-reverbMix').length"), 2);
  assert.equal(await query("document.querySelectorAll('[data-save-effect]').length"), 0);
  assert.ok(await query("document.fonts.ready.then(() => ['DM Sans', 'Space Grotesk'].every(name => [...document.fonts].some(face => face.family.includes(name) && face.status === 'loaded')))"));
  await click('#quick-eq');
  assert.equal(await query("document.querySelector('#effect-tab-tone').getAttribute('aria-selected')"), 'true');
  await click('#nav-listen');
  const promptStyle = await query(`(() => {
    const prompt = document.querySelector('#prompt');
    const read = () => getComputedStyle(prompt, '::placeholder').color;
    const resting = read();
    prompt.focus();
    const focused = read();
    const focusedInput = document.activeElement === prompt;
    let sends = 0;
    const original = window.fetch;
    window.fetch = () => { sends++; throw Error('Empty prompt cannot submit'); };
    document.querySelector('#interpret').requestSubmit();
    window.fetch = original;
    return { resting, focused, focusedInput, text: getComputedStyle(prompt).color,
      background: getComputedStyle(document.querySelector('#interpret')).backgroundColor,
      empty: prompt.value === '', sends };
  })()`);
  const luminance = color => color.match(/[\d.]+/g).slice(0, 3).map(Number).map(channel => {
    const level = channel / 255;
    return level <= .04045 ? level / 12.92 : ((level + .055) / 1.055) ** 2.4;
  }).reduce((total, level, i) => total + level * [.2126, .7152, .0722][i], 0);
  assert.ok(promptStyle.empty && promptStyle.focusedInput);
  assert.equal(promptStyle.sends, 0);
  assert.equal(promptStyle.resting, promptStyle.focused);
  assert.ok(luminance(promptStyle.resting) < luminance(promptStyle.text));
  assert.ok((luminance(promptStyle.resting) + .05) / (luminance(promptStyle.background) + .05) >= 4.5);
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
  assert.equal((await status()).effects.bassDb, -4);
  await click('[data-mode=original]');
  await until(status, s => s.monitor === 'original', 'Original monitor');
  await click('#nav-listen');
  assert.match(await query("document.querySelector('#applied-chips').textContent"), /Bass.*Bypassed.*Reverb.*Bypassed/);
  await click('[data-mode=modified]');
  await until(status, s => s.monitor === 'modified', 'Modified monitor');
  assert.equal((await status()).session.id, state.session.id);

  // A real Live Mix control edit returns from dry comparison without saving.
  await click('[data-mode=original]');
  await until(status, s => s.monitor === 'original', 'Dry comparison remains available');
  await change('#pitch-value', -2);
  await until(status, s => s.monitor === 'modified' && s.tuning.pitch.semitones === -2, 'Live pitch auditions immediately');
  await click('[data-mode=original]');
  await until(status, s => s.monitor === 'original', 'Dry comparison after pitch');
  await change('#effect-reverbMix', 0.2);
  await until(status, s => s.monitor === 'modified' && s.effects.reverbMix === 0.2, 'Live reverb auditions immediately');
  await click('#nav-shape');
  await click('#effect-tab-pitch');
  assert.equal(await query("document.querySelector('#shape-pitch #pitch-value').value"), '-2');
  await click('#nav-listen');
  assert.equal(await query("document.querySelector('#home-pitch #pitch-value').value"), '-2');
  await click('#pitch-reset');
  await until(status, s => s.tuning.pitch.semitones === 0, 'Reset visible on home');
  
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
        return { fits: page.scrollWidth <= innerWidth && document.documentElement.scrollWidth <= innerWidth
          && document.querySelector('#open-settings').getBoundingClientRect().right <= innerWidth
          && document.querySelector('[data-mode=modified]').getBoundingClientRect().right <= innerWidth,
          bottom: Math.round(nav.bottom), height: innerHeight, fixed: after.bottom === nav.bottom };
      })()`);
      assert.ok(layout.fits && layout.fixed && Math.abs(layout.bottom - layout.height) <= 1, JSON.stringify({ width, page, layout }));
      if (width === 375) {
        await evaluate(source, "document.title = 'Test tone'");
        await until(() => query("document.querySelector('#status').title"), value => value === 'Test tone', 'Short title restored');
      }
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
  console.log('Redesign checks passed: real capture, mood state, A/B, chips, category reset, spectrum response and silence, legacy settings, long title containment, four pages at five widths, editor, voice and Stop.');
}
