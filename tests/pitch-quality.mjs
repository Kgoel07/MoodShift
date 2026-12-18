// Runs inside Chromium, with the packaged WASM processor. No network or song data.
export async function measurePitch(url, { blockMs, intervalMs, formantCompensation }) {
  const { default: factory } = await import(url);
  factory.moduleUrl = url;
  const results = [];
  const pitches = [-6, -5, -4, -3, -2, -1, -0.5, 0.5, 1, 2, 3, 4, 5, 6];
  for (const rate of [44100, 48000]) {
    const length = rate * 2;
    // Vibrato, harmonics, a sustained chord, and short drum attacks.
    const mix = new Float32Array(length);
    let seed = 123;
    for (let i = 0; i < length; i++) {
      const t = i / rate, beat = t % 0.25;
      const phase = 2 * Math.PI * 196 * t + 0.7 * Math.sin(2 * Math.PI * 5 * t);
      let voice = 0;
      for (let k = 1; k <= 6; k++) voice += 0.07 * Math.sin(k * phase);
      seed = seed * 16807 % 2147483647;
      const drum = Math.exp(-beat * 50) * (0.35 * Math.sin(2 * Math.PI * 85 * beat) + 0.15 * (seed / 1073741824 - 1));
      mix[i] = voice + drum + 0.14 * Math.sin(2 * Math.PI * 247 * t) + 0.14 * Math.sin(2 * Math.PI * 294 * t);
    }
    function metrics(samples, offset) {
      let peak = 0, sum = 0, floor = Infinity;
      const size = Math.round(rate * 0.02);
      for (let start = rate / 2 + offset; start < rate * 1.5 + offset; start += size) {
        let power = 0;
        for (let i = start; i < start + size; i++) {
          peak = Math.max(peak, Math.abs(samples[i]));
          power += samples[i] ** 2;
        }
        sum += power;
        floor = Math.min(floor, power / size);
      }
      return { peak, sum, floor };
    }
    const dry = metrics(mix, 0);
    const levels = [];
    let peak = 0, floor = Infinity, elapsed = 0, latency;
    for (const semitones of pitches) {
      const ctx = new OfflineAudioContext(2, length, rate);
      const node = await factory(ctx, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
        channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
      await node.configure({ blockMs, intervalMs, splitComputation: true });
      latency = await node.latency();
      const source = ctx.createBufferSource();
      source.buffer = ctx.createBuffer(2, length, rate);
      for (let ch = 0; ch < 2; ch++) source.buffer.copyToChannel(mix, ch);
      source.connect(node).connect(ctx.destination);
      source.start();
      await node.schedule({ active: true, semitones, formantCompensation });
      const start = performance.now();
      const rendered = await ctx.startRendering();
      elapsed += performance.now() - start;
      node.port.close();
      const m = metrics(rendered.getChannelData(0), Math.round(rate * latency));
      levels.push(10 * Math.log10(m.sum / dry.sum));
      peak = Math.max(peak, m.peak);
      floor = Math.min(floor, m.floor);
    }
    results.push({ rate, blockMs, intervalMs, formantCompensation, latency, peak, floor,
      minDb: Math.min(...levels), maxDb: Math.max(...levels), elapsed });
  }
  return results;
}

// Exercise the running graph and its actual worklet. Keep the device output muted.
export async function sweepPitch() {
  const { AudioEngine, neutralEffects, defaultTuning } = window.TuningDSP;
  if (location.protocol === 'http:') {
    window.chrome.runtime = { getURL: file => new URL(file, location.href).href };
  }
  const context = new AudioContext();
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const fixture = context.createMediaStreamDestination();
  const engine = new AudioEngine(context, fixture.stream, () => {});
  const probe = context.createAnalyser();
  const mute = context.createGain();
  mute.gain.value = 0;
  engine.master.disconnect();
  engine.master.connect(probe).connect(mute).connect(context.destination);
  const oscillator = context.createOscillator();
  const level = context.createGain();
  level.gain.value = 0.35;
  oscillator.frequency.value = 196;
  oscillator.connect(level).connect(fixture);
  oscillator.start();
  try {
    await context.resume();
    const set = semitones => engine.setTuning({ ...defaultTuning(), pitch: { enabled: true, semitones } });
    set(-6);
    for (let i = 0; i < 60 && engine.pitchPlayback.phase === 'starting'; i++) await wait(50);
    if (engine.pitchPlayback.phase !== 'active') throw Error('Pitch failed to activate');
    await wait(250);
    const samples = new Float32Array(probe.fftSize);
    let peak = 0, floor = Infinity;
    function measure() {
      probe.getFloatTimeDomainData(samples);
      let power = 0;
      for (const sample of samples) {
        power += sample ** 2;
        peak = Math.max(peak, Math.abs(sample));
      }
      floor = Math.min(floor, power / samples.length);
    }
    const path = [];
    set(6);
    for (let i = 0; i < 16; i++) {
      path.push(engine.pitch.applied);
      await wait(15);
      measure();
    }
    engine.setEffects({ ...neutralEffects, bassDb: 5, reverbMix: 0.28 });
    for (const target of [-6, 2, -1, 5, -4, 0.5, 3.2]) {
      set(target);
      await wait(20);
      measure();
    }
    await wait(350);
    measure();
    const settled = engine.pitch.applied;
    set(-5);
    await wait(20);
    set(0);
    await wait(200);
    return { path, settled, peak, floor, phase: engine.pitchPlayback.phase, attached: engine.pitch.attached };
  } finally {
    engine.disconnect();
    oscillator.stop();
    fixture.stream.getTracks().forEach(track => track.stop());
    await context.close();
  }
}
