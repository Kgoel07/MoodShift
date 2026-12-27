import { LocalReverb, PitchStage, reverbPresets } from './dsp.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const tracks = {
  rocket: { name: 'Rocket', genre: 'Electronic', duration: 147, src: 'audio/rocket.m4a' },
  cipher: { name: 'Cipher', genre: 'R&B / electronic', duration: 231, src: 'audio/cipher.m4a' },
  'dream-culture': { name: 'Dream Culture', genre: 'Chill piano', duration: 214, src: 'audio/dream-culture.m4a' },
  'cold-funk': { name: 'Cold Funk', genre: 'Funk rock', duration: 288, src: 'audio/cold-funk.m4a' },
};
const neutral = { pitch: 0, reverb: 0, bass: 0, treble: 0, space: 'dreamy', speed: 1 };
const presets = {
  original: { name: 'Original', ...neutral },
  dreamy: { name: 'Dreamy Reverb', ...neutral, reverb: reverbPresets.dreamy.amount },
  hall: { name: 'Concert Hall', ...neutral, reverb: reverbPresets.hall.amount, space: 'hall' },
  slowed: { name: 'Slowed + Reverb', ...neutral, reverb: reverbPresets.slowed.amount, space: 'slowed', speed: .85 },
  bass: { name: 'Bass Boost', ...neutral, bass: 5 },
};
const audio = new Audio();
audio.loop = true;
audio.preload = 'none';
let track = 'rocket', preset = 'original', mode = 'original', mix = { ...neutral };
let volume = .75, muted = false, started = false, loadedTrack, engine;
let playbackRevision = 0, playRequested = false, playbackPending = false;

function createEngine() {
  const context = new AudioContext();
  const source = context.createMediaElementSource(audio);
  const original = context.createGain(), modified = context.createGain(), master = context.createGain();
  const bass = context.createBiquadFilter(), treble = context.createBiquadFilter(), pitchOut = context.createGain();
  const limiter = context.createDynamicsCompressor(), analyser = context.createAnalyser();
  original.gain.value = 1; modified.gain.value = 0;
  bass.type = 'lowshelf'; bass.frequency.value = 150;
  treble.type = 'highshelf'; treble.frequency.value = 4000;
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 16;
  limiter.attack.value = .003; limiter.release.value = .12;
  analyser.fftSize = 2048; analyser.smoothingTimeConstant = .82;
  source.connect(original).connect(master);
  source.connect(bass).connect(treble);
  const pitch = new PitchStage(context, treble, pitchOut, new URL('./pitch-processor.mjs', import.meta.url).href, () => {
    if (pitch.status.phase === 'unavailable') showError('Pitch processing is unavailable in this browser. Other effects remain active.');
    else if (pitch.status.phase === 'active') showError('');
    renderMixNote();
  });
  const reverb = new LocalReverb(context, pitchOut, limiter);
  limiter.connect(modified).connect(master);
  master.connect(analyser).connect(context.destination);
  return { context, original, modified, master, bass, treble, pitch, reverb, analyser };
}

function ramp(param, value) {
  const now = engine.context.currentTime;
  param.cancelAndHoldAtTime(now);
  param.setTargetAtTime(value, now, .025);
}
function applyMix() {
  if (!engine) return;
  const live = mode === 'live';
  ramp(engine.original.gain, +!live); ramp(engine.modified.gain, +live);
  ramp(engine.bass.gain, mix.bass); ramp(engine.treble.gain, mix.treble);
  engine.pitch.update({ enabled: live && mix.pitch !== 0, semitones: mix.pitch });
  engine.reverb.update({ preset: mix.space, duration: reverbPresets[mix.space].duration, lastAmount: mix.reverb }, mix.reverb);
  audio.playbackRate = live ? mix.speed : 1;
  ramp(engine.master.gain, muted ? 0 : volume);
}
function showError(message) {
  $$('[data-audio-error]').forEach(output => { output.textContent = message; output.hidden = !message; });
}
function currentName() { return mode === 'original' ? 'Original' : (presets[preset]?.name ?? 'Custom Mix'); }
function renderMixNote() {
  const pitchPhase = engine?.pitch.status.phase;
  const note = mode === 'original' ? 'Hear the original recording.' : pitchPhase === 'starting' ? 'Preparing pitch processing…' : 'Live Mix · changes are applied as you listen.';
  $('#mix-note').textContent = note;
}
function paintRange(input) {
  const position = (input.valueAsNumber - input.min) / (input.max - input.min);
  input.style.setProperty('--level', (position * 100) + '%');
}

// Keep zero at twelve o'clock even for asymmetric EQ limits.
function dialPosition(input, value) {
  if (+input.min === 0) return value / input.max;
  return .5 + .5 * value / (value < 0 ? -input.min : input.max);
}

function paintDial(input) {
  const scale = input.parentElement;
  const neutral = dialPosition(input, 0) * 270;
  const angle = dialPosition(input, input.valueAsNumber) * 270;
  scale.style.setProperty('--angle', (angle - 135) + 'deg');
  scale.style.setProperty('--neutral', neutral + 'deg');
  scale.style.setProperty('--from', Math.min(angle, neutral) + 'deg');
  scale.style.setProperty('--to', Math.max(angle, neutral) + 'deg');
}

const artwork = $('.now-art');
const defaultArt = artwork.firstElementChild;
function renderMix() {
  const atmosphere = mode === 'original' ? 'original' : preset;
  if ($('#studio').dataset.atmosphere !== atmosphere) {
    $('#studio').dataset.atmosphere = atmosphere;
    const sleeve = $(`[data-preset="${atmosphere}"] .cover`);
    artwork.replaceChildren(sleeve ? sleeve.cloneNode(true) : defaultArt);
  }
  for (const button of $$('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  for (const button of $$('[data-preset]')) button.setAttribute('aria-pressed', String(button.dataset.preset === atmosphere));
  $$('[data-mix-name]').forEach(el => el.textContent = currentName());
  for (const name of ['pitch', 'reverb', 'bass', 'treble']) {
    const value = name === 'reverb' ? Math.round(mix[name] * 100) + '%' : `${mix[name] > 0 ? '+' : ''}${mix[name].toFixed(1)} ${name === 'pitch' ? 'st' : 'dB'}`;
    $$(`[data-effect="${name}"]`).forEach(input => {
      input.value = mix[name];
      input.setAttribute('aria-valuetext', value);
      if (input.closest('.dial')) paintDial(input);
      else paintRange(input);
    });
    $$(`[data-effect-value="${name}"]`).forEach(output => output.textContent = value);
  }
  renderMixNote();
  requestDraw();
}
function choosePreset(id) {
  preset = id;
  mix = { ...presets[id] };
  delete mix.name;
  mode = id === 'original' ? 'original' : 'live';
  applyMix(); renderMix();
}
function renderTrack() {
  const config = tracks[track];
  $$('[data-track-select]').forEach(select => select.value = track);
  $$('[data-track-name]').forEach(el => el.textContent = config.name);
  $$('[data-track-genre]').forEach(el => el.textContent = config.genre);
}
function selectTrack(id) {
  if (id === track || !Object.hasOwn(tracks, id)) return;
  const wasPlaying = playRequested || !audio.paused;
  pauseDemo();
  track = id;
  // Discard the old media resource without creating another element or audio graph.
  loadedTrack = undefined;
  audio.removeAttribute('src');
  audio.load();
  renderTrack(); updateTime();
  if (wasPlaying) void playDemo();
}
function loadTrack() {
  if (loadedTrack === track) return;
  loadedTrack = track;
  audio.preload = 'metadata';
  audio.src = tracks[track].src;
  audio.playbackRate = mode === 'live' ? mix.speed : 1;
}
async function playDemo() {
  if (playRequested) return;
  const revision = ++playbackRevision;
  playRequested = true;
  playbackPending = true;
  try {
    showError('');
    if (!engine) engine = createEngine();
    const resume = engine.context.resume();
    loadTrack();
    applyMix();
    const playing = audio.play();
    updatePlayback();
    await Promise.all([resume, playing]);
  } catch (error) {
    // Replacing a song or pressing Pause can cancel an earlier play request.
    if (revision !== playbackRevision) return;
    playRequested = false;
    audio.pause();
    showError('Audio unavailable. Try playing again in a current browser with sound enabled.');
  } finally {
    if (revision === playbackRevision) {
      playbackPending = false;
      updatePlayback();
    }
  }
}
function pauseDemo() {
  playbackRevision++;
  playRequested = false;
  playbackPending = false;
  audio.pause();
  updatePlayback();
}
function togglePlay() {
  if (playRequested || !audio.paused) pauseDemo();
  else void playDemo();
}
function updatePlayback() {
  const playing = !audio.paused && !audio.ended;
  if (playing) started = true;
  document.body.classList.toggle('playing', playing);
  $$('[data-play]').forEach(button => button.setAttribute('aria-label', playing || playRequested ? 'Pause demo' : 'Play demo'));
  $('#stage-status').textContent = playbackPending && audio.readyState < 3 ? 'Loading track' : playing ? 'Now playing' : started ? 'Paused' : 'Ready to play';
  updateMini(); requestDraw();
}
function formatTime(seconds) {
  const value = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}
function updateTime() {
  const duration = loadedTrack === track && audio.readyState >= 1 && Number.isFinite(audio.duration) ? audio.duration : tracks[track].duration;
  const time = loadedTrack === track ? audio.currentTime : 0;
  $('#seek').max = duration; $('#seek').value = time; $('#seek').setAttribute('aria-valuetext', formatTime(time));
  paintRange($('#seek'));
  $$('[data-elapsed]').forEach(el => el.textContent = formatTime(time));
  $$('[data-duration]').forEach(el => el.textContent = formatTime(duration));
}
function renderVolume() {
  $('#volume').value = volume; $('#volume-value').textContent = Math.round(volume * 100) + '%';
  paintRange($('#volume'));
  $$('[data-mute]').forEach(button => {
    button.setAttribute('aria-pressed', String(muted));
    button.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    if (!button.querySelector('svg')) button.textContent = muted ? 'Muted' : 'Sound on';
  });
  if (engine) ramp(engine.master.gain, muted ? 0 : volume);
}
let studioVisible = false, heroVisible = false;
function updateMini() {
  // Keep pause and resume in the same place once the compact player appears.
  const visible = (!audio.paused || !$('#mini-player').hidden) && !studioVisible && !heroVisible;
  $('#mini-player').hidden = !visible;
  document.body.classList.toggle('has-mini', visible);
}
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.target.id === 'studio') studioVisible = entry.isIntersecting;
    else heroVisible = entry.isIntersecting;
  }
  updateMini(); requestDraw();
}, { threshold: .12 });
observer.observe($('#studio')); observer.observe($('#hero-art'));

// Audio-driven, smoothed ring visualization and meters. Each canvas is painted only when visible.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const meters = $$('[data-meter]').map(meter => Array.from({ length: 22 }, () => meter.appendChild(document.createElement('i'))));
let frame = 0, lastFrame = 0, energy = 0, redrawAll = true;
const spectrum = new Uint8Array(1024), waveform = new Uint8Array(2048);
const smooth = new Float32Array(96);
function drawRings(canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(devicePixelRatio, 1.8);
  const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2, cy = height / 2, size = Math.min(width, height);
  const base = size * .30, spacing = size * .012;
  const rings = 11;
  const movement = reducedMotion.matches ? 0 : 1;
  for (let line = 0; line < rings; line++) {
    ctx.beginPath();
    const radius = base + line * spacing;
    for (let i = 0; i <= 192; i++) {
      const angle = i / 192 * Math.PI * 2;
      // Sweep through the spectrum and back so the closing points meet smoothly.
      const bin = (1 - Math.abs(1 - i / 96)) * (smooth.length - 1);
      const lower = Math.floor(bin), upper = Math.min(lower + 1, smooth.length - 1);
      const level = smooth[lower] + (smooth[upper] - smooth[lower]) * (bin - lower);
      const actual = level * size * .038 * movement;
      const wave = Math.sin(angle * 6 + line * .45) * (size * .006 + actual * .45);
      const r = radius + (actual + wave) * (line / rings) + energy * size * .014 * movement;
      const x = cx + Math.cos(angle) * r, y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const alpha = (line % 4 === 0 ? .65 : .25) * .60 + energy * .18 * movement;
    ctx.strokeStyle = `rgba(255,180,94,${Math.min(.95, alpha)})`; ctx.lineWidth = (line % 4 === 0 ? 1.25 : .75) * dpr;
    ctx.stroke();
  }
}
function draw(timestamp) {
  frame = 0;
  if (document.hidden) return;
  const playing = !audio.paused && Boolean(engine) && !reducedMotion.matches;
  if (playing) { engine.analyser.getByteFrequencyData(spectrum); engine.analyser.getByteTimeDomainData(waveform); }
  let amplitude = 0;
  if (playing) { for (const value of waveform) amplitude += ((value - 128) / 128) ** 2; amplitude = Math.min(1, Math.sqrt(amplitude / waveform.length) * 3); }
  energy += (amplitude - energy) * .16;
  for (let i = 0; i < smooth.length; i++) {
    const index = Math.min(spectrum.length - 1, Math.round(2 ** (i / 95 * 9.5)));
    const value = playing ? spectrum[index] / 255 : 0;
    smooth[i] += (value - smooth[i]) * .2;
  }
  if (timestamp - lastFrame >= 32 || !lastFrame) {
    lastFrame = timestamp;
    const level = reducedMotion.matches ? '0' : energy.toFixed(3);
    if (heroVisible || redrawAll) {
      drawRings($('#hero-wave'));
      $('#hero-art').style.setProperty('--energy', level);
    }
    if (studioVisible || redrawAll) artwork.style.setProperty('--energy', level);
    redrawAll = false;
    for (const bars of meters) {
      if (!bars[0].parentElement.getClientRects().length) continue;
      bars.forEach((bar, i) => {
        bar.style.transform = `scaleY(${(.13 + .87 * smooth[i * 4]).toFixed(3)})`;
      });
    }
  }
  const changing = energy > .003 || smooth.some(value => value > .01);
  if ((playing || changing) && (heroVisible || studioVisible || !$('#mini-player').hidden)) requestDraw();
}
function requestDraw() { if (!frame && !document.hidden) frame = requestAnimationFrame(draw); }

$$('[data-play]').forEach(button => button.addEventListener('click', togglePlay));
$$('[data-preset]').forEach(button => button.addEventListener('click', () => {
  choosePreset(button.dataset.preset);
}));
$$('[data-mode]').forEach(button => button.addEventListener('click', () => { mode = button.dataset.mode; applyMix(); renderMix(); }));
// The underlying range owns focus, keyboard steps, Home/End and assistive input.
for (const input of $$('.dial input')) {
  const setValue = value => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  function setPosition(position) {
    const signed = position * 2 - 1;
    setValue(+input.min === 0 ? position * input.max : signed * (signed < 0 ? -input.min : input.max));
  }
  const clamp = value => Math.max(0, Math.min(1, value));
  const angle = (x, y) => Math.atan2(x, -y) * 180 / Math.PI;
  // Capture on the dial face. Native touch handling on a range would
  // otherwise also set the value from the finger's horizontal position.
  const face = input.parentElement;
  let drag, previousTap;
  face.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0 || matchMedia('(forced-colors: active)').matches) return;
    event.preventDefault();
    input.focus({ preventScroll: true });
    face.setPointerCapture(event.pointerId);
    const rect = input.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const x = event.clientX - cx, y = event.clientY - cy;
    const degrees = angle(x, y);
    // Choose the gesture once, so crossing the center never changes the controls.
    const rim = Math.hypot(x, y) >= rect.width * .27 && Math.abs(degrees) <= 145;
    const position = rim && !event.shiftKey ? clamp((degrees + 135) / 270) : dialPosition(input, input.valueAsNumber);
    if (rim && !event.shiftKey) setPosition(position);
    drag = {
      id: event.pointerId, cx, cy, radius: rect.width / 2, x, y,
      mode: rim ? 'turn' : null, moved: false, degrees,
      position,
    };
  });

  function moveDial(event) {
    if (drag?.id !== event.pointerId) return;
    const x = event.clientX - drag.cx, y = event.clientY - drag.cy;
    const dx = x - drag.x, dy = y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    const fine = event.shiftKey ? .25 : 1;
    drag.mode ??= Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
    if (drag.mode === 'turn') {
      // Angles wrap at the bottom. Keep a continuous angle across that gap
      // so an overshoot holds the endpoint instead of jumping to the other end.
      if (Math.hypot(x, y) < drag.radius * .3) {
        drag.degrees = null;
        return;
      }
      const degrees = angle(x, y);
      if (drag.degrees !== null) {
        const delta = (degrees - drag.degrees + 540) % 360 - 180;
        drag.position += delta * fine / 270;
      }
      drag.degrees = degrees;
    } else {
      const distance = drag.mode === 'horizontal' ? dx : -dy;
      drag.position = clamp(drag.position + distance * fine / 160);
    }
    drag.moved = true;
    drag.x = x;
    drag.y = y;
    setPosition(clamp(drag.position));
  }
  face.addEventListener('pointermove', moveDial);
  face.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    moveDial(event);
    const last = previousTap;
    previousTap = null;
    if (!drag.moved) {
      if (last && event.timeStamp - last.time < 350 && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 8) {
        setValue(0);
      } else {
        previousTap = { time: event.timeStamp, x: event.clientX, y: event.clientY };
      }
    }
    drag = null;
  });
  face.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = null;
  });
}
$$('.effect-range').forEach(input => input.addEventListener('input', () => {
  mix[input.dataset.effect] = Number(input.value); mode = 'live'; preset = 'custom'; applyMix(); renderMix();
}));
$('#reset').addEventListener('click', () => choosePreset('original'));
$$('[data-track-select]').forEach(select => {
  select.replaceChildren(...Object.entries(tracks).map(([id, config]) => new Option(config.name, id)));
  select.addEventListener('change', () => selectTrack(select.value));
});
$('#seek').addEventListener('input', event => {
  loadTrack();
  audio.currentTime = Number(event.target.value);
  updateTime();
});
$('#volume').addEventListener('input', event => { volume = Number(event.target.value); muted = false; renderVolume(); });
$$('[data-mute]').forEach(button => button.addEventListener('click', () => { muted = !muted; renderVolume(); }));
for (const event of ['playing', 'pause', 'ended']) audio.addEventListener(event, () => {
  if (audio.paused && !playbackPending) playRequested = false;
  updatePlayback();
});
for (const event of ['timeupdate', 'loadedmetadata', 'seeked']) audio.addEventListener(event, updateTime);
audio.addEventListener('error', () => {
  if (loadedTrack !== track || !audio.error) return;
  loadedTrack = undefined;
  playRequested = false;
  updatePlayback();
  showError('The demo could not play. Try selecting another track.');
});
const productImages = {
  listen: ['panel-listen.png', 'Listen panel with pitch, reverb and Original or Live Mix controls'],
  shape: ['panel-equalizer.png', 'expanded six-band equalizer with the Bass Boost curve'],
  presets: ['panel-presets.png', 'Presets panel with built-in and saved presets'],
};
const preview = $('#product-image');
$$('[data-product]').forEach(button => button.addEventListener('click', () => {
  const view = button.dataset.product;
  if (button.getAttribute('aria-pressed') === 'true') return;
  $$('[data-product]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
  const [src, description] = productImages[view];
  $('.product-preview').dataset.view = view;
  preview.src = src;
  preview.alt = 'Actual musicmonkey ' + description;
  if (!reducedMotion.matches) preview.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 220 });
}));
const resize = () => { redrawAll = true; lastFrame = 0; requestDraw(); };
new ResizeObserver(resize).observe($('#hero-art'));
new ResizeObserver(resize).observe($('#studio'));
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else requestDraw(); });
reducedMotion.addEventListener('change', resize);
renderTrack(); renderMix(); renderVolume(); updateTime();
