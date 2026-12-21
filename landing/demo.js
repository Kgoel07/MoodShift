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
const colors = { original: '#ffb45e', dreamy: '#c6a7ff', hall: '#ffc775', slowed: '#9fbfff', bass: '#ff929c', custom: '#a7dfc3' };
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
function renderMix() {
  const atmosphere = mode === 'original' ? 'original' : preset;
  $('#studio').dataset.atmosphere = atmosphere;
  for (const button of $$('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  for (const button of $$('[data-preset]')) button.setAttribute('aria-pressed', String(button.dataset.preset === atmosphere));
  $$('[data-mix-name]').forEach(el => el.textContent = currentName());
  for (const name of ['pitch', 'reverb', 'bass', 'treble']) {
    $$(`[data-effect="${name}"]`).forEach(input => input.value = mix[name]);
    const value = name === 'reverb' ? Math.round(mix[name] * 100) + '%' : `${mix[name] > 0 ? '+' : ''}${mix[name].toFixed(1)} ${name === 'pitch' ? 'st' : 'dB'}`;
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
  const base = size * (compact ? .30 : .09), spacing = size * (compact ? .012 : .018);
  const rings = compact ? 11 : 19;
  const color = compact ? '255,180,94' : ringColor.map(Math.round).join(',');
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
      const actual = level * size * (compact ? .038 : .043) * movement;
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
renderTrack(); renderMix(); renderVolume(); updateTime();
