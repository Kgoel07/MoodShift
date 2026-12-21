import { LocalReverb, PitchStage, reverbPresets } from './dsp.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const tracks = {
  evening: { name: 'Evening Light', bpm: 96, bars: 8, rhythm: 'soul' },
  night: { name: 'Night Signal', bpm: 116, bars: 8, rhythm: 'electronic' },
  morning: { name: 'Slow Bloom', bpm: 76, bars: 8, rhythm: 'ambient' },
};
const neutral = { pitch: 0, reverb: 0, bass: 0, treble: 0, space: 'dreamy', speed: 1 };
const presets = {
  original: { name: 'Original', ...neutral },
  dreamy: { name: 'Dreamy Reverb', ...neutral, reverb: reverbPresets.dreamy.amount },
  hall: { name: 'Concert Hall', ...neutral, reverb: reverbPresets.hall.amount, space: 'hall' },
  slowed: { name: 'Slowed + Reverb', ...neutral, reverb: reverbPresets.slowed.amount, space: 'slowed', speed: .85 },
  bass: { name: 'Bass Boost', ...neutral, bass: 5 },
};
const colors = { original: '#ffb45e', dreamy: '#c6a7ff', hall: '#ffc775', slowed: '#9fbfff', bass: '#ff929c', custom: '#a7dfc3' };
const audio = new Audio();
audio.loop = true;
audio.preload = 'auto';
let track = 'evening', preset = 'original', mode = 'original', mix = { ...neutral };
let volume = .75, muted = false, started = false, sourceUrl, engine, pendingPlayback, playRequested = false;
let loadingTrack = false;

// Original browser-synthesized demo, adapted from the previous landing-page loop.
// Each arrangement uses the same locally generated instruments. No recordings or network assets.
function makeTrack(config) {
  const sampleRate = 44100, beat = 60 / config.bpm;
  const length = Math.round(sampleRate * beat * config.bars * 4);
  const channels = [new Float32Array(length), new Float32Array(length)];
  let seed = 392410;
  const noise = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  function note(start, beats, midi, level, instrument = 'keys', pan = 0) {
    const offset = Math.round(start * beat * sampleRate), duration = beats * beat;
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const gains = [Math.sqrt((1 - pan) / 2), Math.sqrt((1 + pan) / 2)];
    for (let i = 0; i < duration * sampleRate; i++) {
      const t = i / sampleRate, phase = 2 * Math.PI * hz * t;
      const attack = instrument === 'pad' ? 2.5 : 150;
      const envelope = Math.max(0, Math.min(1, t * attack, (duration - t) * 12)) * Math.exp(-(instrument === 'pad' ? .7 : 3) * t / duration);
      let signal;
      switch (instrument) {
        case 'hat': signal = noise(); break;
        case 'kick': signal = Math.sin(phase + 10 * (1 - Math.exp(-40 * t))); break;
        case 'pad': signal = (Math.sin(phase) + .25 * Math.sin(phase * 1.003 + .3) + .2 * Math.sin(phase * 2)) / 1.45; break;
        case 'pluck': signal = Math.sin(phase + 1.3 * Math.sin(phase * 2) * Math.exp(-9 * t)); break;
        default: signal = Math.sin(phase + .45 * Math.sin(phase * 2) * Math.exp(-5 * t));
      }
      const index = (offset + i) % length;
      channels[0][index] += signal * level * envelope * gains[0];
      channels[1][index] += signal * level * envelope * gains[1];
    }
  }
  const chords = [[41,57,60,64,67], [40,55,59,62,67], [38,53,57,60,64], [43,55,59,62,69]];
  for (let bar = 0; bar < config.bars; bar++) {
    const [bass, ...keys] = chords[bar % 4];
    const start = bar * 4, ambient = config.rhythm === 'ambient', electronic = config.rhythm === 'electronic';
    keys.forEach((key, i) => {
      const pan = (i - 1.5) * .36;
      note(start, ambient ? 4.2 : 3.5, key, ambient ? .082 : .065, ambient ? 'pad' : 'keys', pan);
      if (!ambient) note(start + 2.5, 1.5, key, .038, 'keys', pan);
    });
    note(start, ambient ? 3.7 : 2, bass, .17);
    if (!ambient) note(start + 2.5, 1.5, bass + 12, .12);
    note(start + 1.5, 1.2, keys[2] + 12, .10, 'pluck', -.28);
    note(start + 3.25, 1.3, keys[3] + 12, .09, 'pluck', .33);
    if (electronic) for (let i = 0; i < 8; i++) note(start + i / 2, .42, keys[i % 4] + 12, .07, 'pluck', i % 2 ? .4 : -.4);
    for (let b = 0; b < 4; b++) {
      if (!ambient) note(start + b + .52, .14, 0, .04, 'hat', .47);
      if (b % 2 && !ambient) note(start + b, .24, 0, .06, 'hat', -.2);
      if (electronic || (b % 2 === 0 && !ambient) || (ambient && b === 0)) note(start + b, .55, 33, ambient ? .10 : .24, 'kick');
    }
  }
  // Interleaved PCM WAV permits native seeking and pitch-preserving player speed.
  const bytes = new ArrayBuffer(44 + length * 4), view = new DataView(bytes);
  const ascii = (offset, value) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  ascii(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); ascii(8, 'WAVE'); ascii(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  ascii(36, 'data'); view.setUint32(40, length * 4, true);
  for (let i = 0; i < length; i++) for (let c = 0; c < 2; c++) view.setInt16(44 + i * 4 + c * 2, Math.tanh(channels[c][i] * 1.5) * 30000, true);
  return new Blob([bytes], { type: 'audio/wav' });
}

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
function showError(message) { $('#audio-error').textContent = message; $('#audio-error').hidden = !message; }
function currentName() { return mode === 'original' ? 'Original' : (presets[preset]?.name ?? 'Custom Mix'); }
function renderMixNote() {
  const pitchPhase = engine?.pitch.status.phase;
  const note = mode === 'original' ? 'Hear the original recording.' : pitchPhase === 'starting' ? 'Preparing pitch processing…' : 'Live Mix · changes are applied as you listen.';
  $('#mix-note').textContent = note;
}
function renderMix() {
  const atmosphere = mode === 'original' ? 'original' : preset;
  $('#studio').dataset.atmosphere = atmosphere;
  for (const button of $$('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  for (const button of $$('[data-preset]')) button.setAttribute('aria-pressed', String(button.dataset.preset === atmosphere));
  $$('[data-mix-name]').forEach(el => el.textContent = currentName());
  for (const name of ['pitch', 'reverb', 'bass', 'treble']) {
    $('#' + name).value = mix[name];
    $('#' + name + '-value').textContent = name === 'reverb' ? Math.round(mix[name] * 100) + '%' : `${mix[name] > 0 ? '+' : ''}${mix[name].toFixed(1)} ${name === 'pitch' ? 'st' : 'dB'}`;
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
function selectTrack(id) {
  track = id;
  if (sourceUrl) { audio.pause(); URL.revokeObjectURL(sourceUrl); sourceUrl = undefined; }
  $$('[data-track-name]').forEach(el => el.textContent = tracks[id].name);
  $('#track').value = id;
  updateTime();
}
function loadTrack() {
  if (sourceUrl) return;
  loadingTrack = true;
  try {
    sourceUrl = URL.createObjectURL(makeTrack(tracks[track]));
    audio.src = sourceUrl;
    audio.playbackRate = mode === 'live' ? mix.speed : 1;
  } finally { loadingTrack = false; }
}
async function playDemo() {
  if (pendingPlayback) return pendingPlayback;
  playRequested = true;
  pendingPlayback = (async () => {
    try {
      showError('');
      if (!engine) engine = createEngine();
      // Start both from the same explicit play gesture for browsers with autoplay restrictions.
      const resume = engine.context.resume();
      loadTrack();
      applyMix();
      await Promise.all([resume, audio.play()]);
      if (!playRequested) audio.pause();
    } catch (error) {
      playRequested = false;
      audio.pause();
      showError('Audio unavailable. Try playing again in a current browser with sound enabled.');
    } finally { pendingPlayback = undefined; updatePlayback(); }
  })();
  return pendingPlayback;
}
function togglePlay() {
  if (playRequested || !audio.paused) { playRequested = false; audio.pause(); updatePlayback(); }
  else void playDemo();
}
function updatePlayback() {
  const playing = !audio.paused && !audio.ended;
  if (playing) started = true;
  document.body.classList.toggle('playing', playing);
  $$('[data-play]').forEach(button => button.setAttribute('aria-label', playing ? 'Pause demo' : 'Play demo'));
  $('#stage-status').textContent = playing ? 'Now playing' : started ? 'Paused' : 'Ready to play';
  updateMini(); requestDraw();
}
function formatTime(seconds) {
  const value = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}
function updateTime() {
  const duration = sourceUrl && Number.isFinite(audio.duration) ? audio.duration : 240 * tracks[track].bars / tracks[track].bpm;
  const time = sourceUrl ? audio.currentTime : 0;
  $('#seek').max = duration; $('#seek').value = time; $('#seek').setAttribute('aria-valuetext', formatTime(time));
  $$('[data-elapsed]').forEach(el => el.textContent = formatTime(time));
  $$('[data-duration]').forEach(el => el.textContent = formatTime(duration));
}
function renderVolume() {
  $('#volume').value = volume; $('#volume-value').textContent = Math.round(volume * 100) + '%';
  $$('[data-mute]').forEach(button => {
    button.setAttribute('aria-pressed', String(muted));
    button.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    button.textContent = muted ? 'Muted' : 'Sound on';
  });
  if (engine) ramp(engine.master.gain, muted ? 0 : volume);
}
let studioVisible = false, heroVisible = false;
function updateMini() {
  const visible = started && !studioVisible && !heroVisible;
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
let ringColor = [255, 180, 94];
function colorComponents(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); }
function drawRings(canvas, compact = false) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(devicePixelRatio, 1.8);
  const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2, cy = height / 2, size = Math.min(width, height);
  const base = size * (compact ? .30 : .09), spacing = size * (compact ? .012 : .019);
  const rings = compact ? 11 : 19;
  const color = compact ? '255, 180, 94' : ringColor.map(Math.round).join(',');
  const movement = reducedMotion.matches ? 0 : 1;
  for (let line = 0; line < rings; line++) {
    ctx.beginPath();
    const radius = base + line * spacing;
    for (let i = 0; i <= 192; i++) {
      const angle = i / 192 * Math.PI * 2;
      const j = i % 96;
      const actual = smooth[j] * size * .065 * movement;
      const wave = Math.sin(angle * 6 + line * .45) * (size * .006 + actual * .45);
      const r = radius + (actual + wave) * (line / rings) + energy * size * .014 * movement;
      const x = cx + Math.cos(angle) * r, y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const alpha = (line % 4 === 0 ? .65 : .25) * (compact ? .60 : 1) + energy * .18;
    ctx.strokeStyle = `rgba(${color},${Math.min(.95, alpha)})`; ctx.lineWidth = (line % 4 === 0 ? 1.25 : .75) * dpr;
    if (!compact && line % 4 === 0 && !reducedMotion.matches) { ctx.shadowColor = `rgba(${color},.48)`; ctx.shadowBlur = 12 * dpr; } else ctx.shadowBlur = 0;
    ctx.stroke();
  }
}
function draw(timestamp) {
  frame = 0;
  if (document.hidden) return;
  const playing = !audio.paused && Boolean(engine);
  const target = colorComponents(colors[mode === 'original' ? 'original' : preset]);
  if (playing) { engine.analyser.getByteFrequencyData(spectrum); engine.analyser.getByteTimeDomainData(waveform); }
  let amplitude = 0;
  if (playing) { for (const value of waveform) amplitude += ((value - 128) / 128) ** 2; amplitude = Math.min(1, Math.sqrt(amplitude / waveform.length) * 3); }
  energy += (amplitude - energy) * .16;
  for (let i = 0; i < smooth.length; i++) {
    const index = Math.min(spectrum.length - 1, Math.round(2 ** (i / 95 * 9.5)));
    const value = playing ? spectrum[index] / 255 : 0;
    smooth[i] += (value - smooth[i]) * .2;
  }
  for (let i = 0; i < 3; i++) ringColor[i] += (target[i] - ringColor[i]) * .12;
  if (timestamp - lastFrame >= 32 || !lastFrame) {
    lastFrame = timestamp;
    if (heroVisible || redrawAll) { drawRings($('#hero-wave'), true); $('#hero-art').style.setProperty('--energy', energy.toFixed(3)); }
    if (studioVisible || redrawAll) drawRings($('#visualizer'));
    redrawAll = false;
    for (const bars of meters) if (bars[0].parentElement.getClientRects().length) bars.forEach((bar, i) => { bar.style.transform = `scaleY(${(.13 + .87 * smooth[i * 4]).toFixed(3)})`; });
  }
  const changing = energy > .003 || smooth.some(value => value > .01) || ringColor.some((value, i) => Math.abs(value - target[i]) > .6);
  if ((playing || changing) && (heroVisible || studioVisible || !$('#mini-player').hidden)) requestDraw();
}
function requestDraw() { if (!frame && !document.hidden) frame = requestAnimationFrame(draw); }

$$('[data-play]').forEach(button => button.addEventListener('click', togglePlay));
$$('[data-preset]').forEach(button => button.addEventListener('click', () => {
  choosePreset(button.dataset.preset);
  if (button.classList.contains('sleeve') && audio.paused) void playDemo();
}));
$$('[data-mode]').forEach(button => button.addEventListener('click', () => { mode = button.dataset.mode; applyMix(); renderMix(); }));
$$('.effect-range').forEach(input => input.addEventListener('input', () => {
  mix[input.id] = Number(input.value); mode = 'live'; preset = 'custom'; applyMix(); renderMix();
}));
$('#reset').addEventListener('click', () => choosePreset('original'));
$('#track').addEventListener('change', async event => {
  const wasPlaying = playRequested || !audio.paused;
  if (pendingPlayback) await pendingPlayback;
  selectTrack(event.target.value);
  if (wasPlaying) void playDemo(); else updatePlayback();
});
$('#seek').addEventListener('input', event => {
  loadTrack();
  audio.currentTime = Number(event.target.value);
  updateTime();
});
$('#volume').addEventListener('input', event => { volume = Number(event.target.value); muted = false; renderVolume(); });
$$('[data-mute]').forEach(button => button.addEventListener('click', () => { muted = !muted; renderVolume(); }));
for (const event of ['playing', 'pause', 'ended']) audio.addEventListener(event, () => {
  if (audio.paused && !pendingPlayback) playRequested = false;
  if (!loadingTrack) updatePlayback();
});
for (const event of ['timeupdate', 'loadedmetadata', 'seeked']) audio.addEventListener(event, updateTime);
audio.addEventListener('error', () => { if (sourceUrl) { playRequested = false; updatePlayback(); showError('The demo could not play. Try selecting another track.'); } });
const productImages = { listen: 'Listen panel with real pitch, reverb and Original / Live mix controls', shape: 'Effects panel with the six-band equalizer', chords: 'Chords panel with recent estimates and instrument diagrams', presets: 'Presets panel with built-in and saved presets' };
$$('[data-product]').forEach(button => button.addEventListener('click', () => {
  $$('[data-product]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
  $('#product-image').src = button.dataset.product + '.png'; $('#product-image').alt = 'Actual musicmonkey ' + productImages[button.dataset.product];
}));
const resize = () => { redrawAll = true; lastFrame = 0; requestDraw(); };
new ResizeObserver(resize).observe($('#hero-art'));
new ResizeObserver(resize).observe($('#studio'));
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else requestDraw(); });
reducedMotion.addEventListener('change', requestDraw);
renderMix(); renderVolume(); updateTime();
