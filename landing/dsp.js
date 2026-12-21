// extension/src/pitch-stage.ts
function withDeadline(work) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Pitch processor did not respond.")), 3e3);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
var musicProfile = { blockMs: 100, intervalMs: 15, formantCompensation: false };
async function loadStretch(context, url) {
  const { default: factory } = await import(url);
  factory.moduleUrl = url;
  const pending = factory(context, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    channelCount: 2,
    channelCountMode: "explicit",
    channelInterpretation: "speakers"
  });
  let node;
  try {
    node = await withDeadline(pending);
  } catch (error) {
    void pending.then((late) => late.port.close(), () => void 0);
    throw error;
  }
  try {
    await withDeadline(node.configure({ blockMs: musicProfile.blockMs, intervalMs: musicProfile.intervalMs, splitComputation: true }));
    const latency = await withDeadline(node.latency());
    if (!Number.isFinite(latency) || latency <= 0 || latency > 0.25) throw new Error("Invalid pitch latency.");
    return { node, latency };
  } catch (error) {
    node.port.close();
    throw error;
  }
}
var fadeTimeConstant = 7e-3;
var PitchStage = class {
  constructor(context, input, output, moduleUrl, onChange) {
    this.context = context;
    this.input = input;
    this.output = output;
    this.moduleUrl = moduleUrl;
    this.onChange = onChange;
    this.dry = this.context.createGain();
    this.wet = this.context.createGain();
    this.delay = 0;
    this.warmUntil = 0;
    this.target = 0;
    this.applied = 0;
    this.attached = false;
    this.working = false;
    this.disposed = false;
    this.state = { phase: "bypass", latencySeconds: 0 };
    this.wet.gain.value = 0;
    input.connect(this.dry).connect(output);
  }
  get status() {
    return this.state;
  }
  update(settings) {
    const target = settings.enabled ? settings.semitones : 0;
    if (target === this.target && this.state.phase !== "unavailable") return;
    this.target = target;
    this.cancelGlide();
    if (target === 0) {
      this.finishWarmup();
      this.bypass();
      return;
    }
    clearTimeout(this.detachTimer);
    if (this.state.phase !== "active") this.changeState("starting");
    if (!this.working) void this.applyLatest();
  }
  changeState(phase) {
    if (phase === this.state.phase) return;
    this.state = { phase, latencySeconds: phase === "active" ? this.delay : 0 };
    this.onChange();
  }
  cancelGlide() {
    clearTimeout(this.glideTimer);
    this.resumeGlide?.();
    this.resumeGlide = void 0;
  }
  // The worklet accepts discrete shifts. Only glide while audible, and never
  // enqueue a train of stale targets when a gesture changes direction.
  async glide(node, target) {
    const from = this.applied;
    const steps = this.state.phase === "active" && Math.abs(target - from) > 0.2 ? 5 : 1;
    for (let i = 1; i <= steps; i++) {
      if (i > 1) {
        await new Promise((resolve) => {
          this.resumeGlide = resolve;
          this.glideTimer = setTimeout(() => this.cancelGlide(), musicProfile.intervalMs);
        });
      }
      if (this.disposed || this.processor !== node || this.target !== target || !this.attached) return;
      const semitones = i === steps ? target : from + (target - from) * i / steps;
      await withDeadline(node.schedule({ active: true, semitones, formantCompensation: musicProfile.formantCompensation }));
      if (this.processor !== node || !this.attached) return;
      this.applied = semitones;
    }
  }
  async applyLatest() {
    this.working = true;
    try {
      if (!this.processor) {
        const { node: node2, latency } = await loadStretch(this.context, this.moduleUrl);
        if (this.disposed) {
          node2.port.close();
          return;
        }
        this.processor = node2;
        this.delay = latency;
        node2.onprocessorerror = () => {
          if (this.processor === node2 && !this.disposed) this.fail(new Error("Pitch audio worklet stopped."));
        };
      }
      const node = this.processor;
      while (!this.disposed && this.processor === node && this.target !== 0) {
        if (!this.attached) {
          this.input.connect(node).connect(this.wet).connect(this.output);
          this.attached = true;
          this.warmUntil = 0;
        }
        const target = this.target;
        if (target !== this.applied || this.warmUntil === 0) {
          await this.glide(node, target);
          if (this.disposed || this.processor !== node || !this.target) break;
          if (this.target !== target || !this.attached || this.applied !== target) continue;
          if (this.warmUntil === 0) this.warmUntil = this.context.currentTime + this.delay + 0.02;
        }
        await this.warmup();
        if (!this.target || this.disposed || this.processor !== node) break;
        if (this.target !== target || !this.attached) continue;
        if (this.state.phase !== "active") this.fade(true);
        this.changeState("active");
        break;
      }
    } catch (error) {
      if (!this.disposed) this.fail(error);
    } finally {
      this.working = false;
    }
  }
  async warmup() {
    while (this.target && this.attached && this.context.currentTime < this.warmUntil) {
      await new Promise((resolve) => {
        this.resumeWarm = resolve;
        this.warmTimer = setTimeout(() => this.finishWarmup(), Math.max(16, (this.warmUntil - this.context.currentTime) * 1e3));
      });
    }
  }
  finishWarmup() {
    clearTimeout(this.warmTimer);
    this.resumeWarm?.();
    this.resumeWarm = void 0;
  }
  fade(active) {
    const now = this.context.currentTime;
    for (const [param, target] of [[this.dry.gain, +!active], [this.wet.gain, +active]]) {
      param.cancelAndHoldAtTime(now);
      param.setTargetAtTime(target, now, fadeTimeConstant);
    }
  }
  bypass() {
    this.fade(false);
    this.changeState("bypass");
    clearTimeout(this.detachTimer);
    this.detachTimer = setTimeout(() => this.detach(), 60);
  }
  detach() {
    if (!this.attached || !this.processor) return;
    void this.processor.schedule({ active: false }).catch(() => void 0);
    this.input.disconnect(this.processor);
    this.processor.disconnect(this.wet);
    this.wet.disconnect(this.output);
    this.attached = false;
    this.applied = 0;
    this.warmUntil = 0;
  }
  fail(error) {
    console.warn("musicmonkey pitch processor failed", error);
    this.finishWarmup();
    this.cancelGlide();
    clearTimeout(this.detachTimer);
    this.fade(false);
    this.detach();
    this.processor?.port.close();
    this.processor = void 0;
    this.changeState(this.target ? "unavailable" : "bypass");
  }
  close() {
    this.disposed = true;
    this.finishWarmup();
    this.cancelGlide();
    clearTimeout(this.detachTimer);
    this.detach();
    this.processor?.port.close();
    this.input.disconnect(this.dry);
    this.dry.disconnect(this.output);
  }
};

// extension/src/shared/effects.ts
var effectSpecs = {
  bassDb: { label: "Bass shelf", min: -12, max: 8, neutral: 0, step: 0.1, unit: "dB" },
  trebleDb: { label: "Treble shelf", min: -12, max: 8, neutral: 0, step: 0.1, unit: "dB" },
  highpassHz: { label: "High-pass", min: 20, max: 1500, neutral: 20, step: 1, unit: "Hz" },
  lowpassHz: { label: "Low-pass", min: 600, max: 2e4, neutral: 2e4, step: 1, unit: "Hz" },
  reverbMix: { label: "Reverb", min: 0, max: 0.55, neutral: 0, step: 0.01, unit: "%" },
  delayMs: { label: "Echo time", min: 0, max: 500, neutral: 0, step: 1, unit: "ms" },
  delayMix: { label: "Echo mix", min: 0, max: 0.35, neutral: 0, step: 0.01, unit: "%" },
  delayFeedback: { label: "Echo feedback", min: 0, max: 0.4, neutral: 0, step: 0.01, unit: "%" },
  distortion: { label: "Distortion", min: 0, max: 0.5, neutral: 0, step: 0.01, unit: "%" },
  outputGainDb: { label: "Output gain", min: -12, max: 3, neutral: 0, step: 0.1, unit: "dB" }
};
var effectKeys = Object.keys(effectSpecs);
var neutralEffects = Object.freeze(
  Object.fromEntries(effectKeys.map((key) => [key, effectSpecs[key].neutral]))
);
var presets = {
  Dreamy: Object.freeze({ ...neutralEffects, reverbMix: 0.33, trebleDb: -2 }),
  Warm: Object.freeze({ ...neutralEffects, bassDb: 2, trebleDb: -3 }),
  Underwater: Object.freeze({ ...neutralEffects, lowpassHz: 1e3 }),
  "Bass Boost": Object.freeze({ ...neutralEffects, bassDb: 5 }),
  "Clear Voice": Object.freeze({ ...neutralEffects, highpassHz: 100, bassDb: -2, trebleDb: 2 })
};

// extension/src/shared/reverb.ts
var reverbPresets = {
  dreamy: { label: "\u{1F319} Dreamy Reverb", amount: 0.28, duration: 2.4, preDelay: 0.012, toneHz: 3800 },
  hall: { label: "\u{1F3DB}\uFE0F Concert Hall", amount: 0.24, duration: 2.8, preDelay: 0.028, toneHz: 6500 },
  slowed: { label: "\u{1F327}\uFE0F Slowed + Reverb", amount: 0.34, duration: 3.4, preDelay: 0.018, toneHz: 2800 }
};
var reverbDuration = { min: 0.4, max: 4, step: 0.1 };
var defaultReverb = Object.freeze({ preset: "dreamy", duration: 2.4, lastAmount: 0.28 });
function bounded(value, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("Reverb values must be finite numbers.");
  return Math.max(min, Math.min(max, value));
}
function validateReverb(input) {
  const value = input;
  if (!value || typeof value !== "object" || !Object.hasOwn(reverbPresets, value.preset) || Object.keys(value).some((key) => !["preset", "duration", "lastAmount"].includes(key))) throw new Error("Invalid reverb settings.");
  return {
    preset: value.preset,
    duration: Math.round(bounded(value.duration, reverbDuration.min, reverbDuration.max) * 10) / 10,
    lastAmount: bounded(value.lastAmount, 0, effectSpecs.reverbMix.max)
  };
}

// extension/src/reverb.ts
function impulseSamples(rate, settings) {
  const config = validateReverb(settings), preset = reverbPresets[config.preset];
  const length = Math.ceil(rate * config.duration), start = Math.round(rate * preset.preDelay);
  const response = [new Float32Array(length), new Float32Array(length)];
  const coefficient = 1 - Math.exp(-2 * Math.PI * preset.toneHz / rate);
  for (let channel = 0; channel < 2; channel++) {
    let seed = 12345 + channel * 9817, filtered = 0, energy = 0;
    const samples = response[channel];
    for (let i = start; i < length; i++) {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
      filtered += coefficient * (seed / 2147483648 - 1 - filtered);
      const time = (i - start) / rate;
      samples[i] = filtered * Math.exp(-6.91 * time / (config.duration - preset.preDelay)) * Math.min(1, time / 0.01);
      energy += samples[i] ** 2;
    }
    const gain = 1 / Math.sqrt(Math.max(1e-8, energy));
    for (let i = start; i < length; i++) samples[i] *= gain;
  }
  return response;
}
var LocalReverb = class {
  constructor(context, input, output) {
    this.context = context;
    this.input = input;
    this.output = output;
    this.dry = this.context.createGain();
    this.cache = /* @__PURE__ */ new Map();
    this.returns = /* @__PURE__ */ new Set();
    this.key = "";
    this.closed = false;
    input.connect(this.dry).connect(output);
  }
  ramp(param, value) {
    param.cancelAndHoldAtTime(this.context.currentTime);
    param.linearRampToValueAtTime(value, this.context.currentTime + 0.3);
  }
  retire(branch) {
    this.ramp(branch.gain.gain, 0);
    clearTimeout(branch.timer);
    branch.timer = setTimeout(() => {
      this.input.disconnect(branch.convolver);
      branch.convolver.disconnect();
      branch.gain.disconnect();
      this.returns.delete(branch);
    }, 350);
  }
  update(settings, amount) {
    if (this.closed) return;
    const config = validateReverb(settings);
    if (!Number.isFinite(amount) || amount < 0 || amount > effectSpecs.reverbMix.max) throw new Error("Invalid reverb amount.");
    clearTimeout(this.pending);
    this.ramp(this.dry.gain, Math.sqrt(1 - amount));
    if (!amount) {
      if (this.active) this.retire(this.active);
      this.active = void 0;
      this.key = "";
      return;
    }
    const key = `${config.preset}:${config.duration}`;
    if (key === this.key && this.active) {
      this.ramp(this.active.gain.gain, Math.sqrt(amount) * 0.8);
      return;
    }
    this.pending = setTimeout(() => {
      if (this.closed) return;
      let buffer = this.cache.get(key);
      if (!buffer) {
        const channels = impulseSamples(this.context.sampleRate, config);
        buffer = this.context.createBuffer(2, channels[0].length, this.context.sampleRate);
        channels.forEach((samples, channel) => buffer.getChannelData(channel).set(samples));
      }
      this.cache.delete(key);
      this.cache.set(key, buffer);
      if (this.cache.size > 4) this.cache.delete(this.cache.keys().next().value);
      const convolver = this.context.createConvolver(), gain = this.context.createGain();
      convolver.normalize = false;
      convolver.buffer = buffer;
      gain.gain.value = 0;
      this.input.connect(convolver).connect(gain).connect(this.output);
      if (this.active) this.retire(this.active);
      this.active = { convolver, gain };
      this.returns.add(this.active);
      this.key = key;
      this.ramp(gain.gain, Math.sqrt(amount) * 0.8);
    }, 80);
  }
  disconnect() {
    this.closed = true;
    clearTimeout(this.pending);
    this.input.disconnect(this.dry);
    this.dry.disconnect();
    for (const branch of this.returns) {
      clearTimeout(branch.timer);
      this.input.disconnect(branch.convolver);
      branch.convolver.disconnect();
      branch.gain.disconnect();
    }
    this.returns.clear();
    this.cache.clear();
  }
};
export {
  LocalReverb,
  PitchStage,
  reverbPresets
};
