"use strict";
(() => {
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
  }, effectKeys = Object.keys(effectSpecs), neutralEffects = Object.freeze(
    Object.fromEntries(effectKeys.map((key) => [key, effectSpecs[key].neutral]))
  );
  function clampPatch(input) {
    if (input === null || typeof input != "object" || Array.isArray(input))
      throw new Error("Expected an object of effect values.");
    let patch = {};
    for (let [key, value] of Object.entries(input)) {
      if (!Object.hasOwn(effectSpecs, key)) throw new Error("Unknown effect parameter.");
      if (typeof value != "number" || !Number.isFinite(value)) throw new Error("Effect values must be finite numbers.");
      let effect = key, { min, max } = effectSpecs[effect];
      patch[effect] = Math.max(min, Math.min(max, value));
    }
    return patch;
  }
  function applyPatch(current, patch) {
    return { ...current, ...clampPatch(patch) };
  }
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
  }, reverbDuration = { min: 0.4, max: 4, step: 0.1 }, defaultReverb = Object.freeze({ preset: "dreamy", duration: 2.4, lastAmount: 0.28 });
  function bounded(value, min, max) {
    if (typeof value != "number" || !Number.isFinite(value)) throw new Error("Reverb values must be finite numbers.");
    return Math.max(min, Math.min(max, value));
  }
  function validateReverb(input) {
    let value = input;
    if (!value || typeof value != "object" || !Object.hasOwn(reverbPresets, value.preset) || Object.keys(value).some((key) => !["preset", "duration", "lastAmount"].includes(key))) throw new Error("Invalid reverb settings.");
    return {
      preset: value.preset,
      duration: Math.round(bounded(value.duration, reverbDuration.min, reverbDuration.max) * 10) / 10,
      lastAmount: bounded(value.lastAmount, 0, effectSpecs.reverbMix.max)
    };
  }
  function changeReverb(current, mix, input) {
    if (!input || typeof input != "object" || Array.isArray(input)) throw new Error("Invalid reverb change.");
    let patch = input;
    if (Object.keys(patch).some((key) => !["preset", "duration", "enabled", "amount"].includes(key)) || patch.enabled !== void 0 && typeof patch.enabled != "boolean") throw new Error("Invalid reverb change.");
    let settings = { ...current };
    if (patch.preset !== void 0) {
      if (!Object.hasOwn(reverbPresets, patch.preset)) throw new Error("Unknown reverb preset.");
      let preset = reverbPresets[patch.preset];
      settings = { preset: patch.preset, duration: preset.duration, lastAmount: preset.amount }, mix = preset.amount;
    }
    return patch.duration !== void 0 && (settings.duration = patch.duration), patch.amount !== void 0 && (mix = bounded(patch.amount, 0, effectSpecs.reverbMix.max), mix > 0 && (settings.lastAmount = mix)), patch.enabled === !1 && (mix = 0), patch.enabled === !0 && mix === 0 && (mix = settings.lastAmount || defaultReverb.lastAmount), { settings: validateReverb(settings), mix };
  }

  // extension/src/reverb.ts
  function impulseSamples(rate, settings) {
    let config = validateReverb(settings), preset = reverbPresets[config.preset], length = Math.ceil(rate * config.duration), start2 = Math.round(rate * preset.preDelay), response = [new Float32Array(length), new Float32Array(length)], coefficient = 1 - Math.exp(-2 * Math.PI * preset.toneHz / rate);
    for (let channel = 0; channel < 2; channel++) {
      let seed = 12345 + channel * 9817, filtered = 0, energy = 0, samples = response[channel];
      for (let i = start2; i < length; i++) {
        seed = Math.imul(seed, 1664525) + 1013904223 >>> 0, filtered += coefficient * (seed / 2147483648 - 1 - filtered);
        let time = (i - start2) / rate;
        samples[i] = filtered * Math.exp(-6.91 * time / (config.duration - preset.preDelay)) * Math.min(1, time / 0.01), energy += samples[i] ** 2;
      }
      let gain = 1 / Math.sqrt(Math.max(1e-8, energy));
      for (let i = start2; i < length; i++) samples[i] *= gain;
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
      this.closed = !1;
      input.connect(this.dry).connect(output);
    }
    ramp(param, value) {
      param.cancelAndHoldAtTime(this.context.currentTime), param.linearRampToValueAtTime(value, this.context.currentTime + 0.3);
    }
    retire(branch) {
      this.ramp(branch.gain.gain, 0), clearTimeout(branch.timer), branch.timer = setTimeout(() => {
        this.input.disconnect(branch.convolver), branch.convolver.disconnect(), branch.gain.disconnect(), this.returns.delete(branch);
      }, 350);
    }
    update(settings, amount) {
      if (this.closed) return;
      let config = validateReverb(settings);
      if (!Number.isFinite(amount) || amount < 0 || amount > effectSpecs.reverbMix.max) throw new Error("Invalid reverb amount.");
      if (clearTimeout(this.pending), this.ramp(this.dry.gain, Math.sqrt(1 - amount)), !amount) {
        this.active && this.retire(this.active), this.active = void 0, this.key = "";
        return;
      }
      let key = `${config.preset}:${config.duration}`;
      if (key === this.key && this.active) {
        this.ramp(this.active.gain.gain, Math.sqrt(amount) * 0.8);
        return;
      }
      this.pending = setTimeout(() => {
        if (this.closed) return;
        let buffer = this.cache.get(key);
        if (!buffer) {
          let channels = impulseSamples(this.context.sampleRate, config);
          buffer = this.context.createBuffer(2, channels[0].length, this.context.sampleRate), channels.forEach((samples, channel) => buffer.getChannelData(channel).set(samples));
        }
        this.cache.delete(key), this.cache.set(key, buffer), this.cache.size > 4 && this.cache.delete(this.cache.keys().next().value);
        let convolver = this.context.createConvolver(), gain = this.context.createGain();
        convolver.normalize = !1, convolver.buffer = buffer, gain.gain.value = 0, this.input.connect(convolver).connect(gain).connect(this.output), this.active && this.retire(this.active), this.active = { convolver, gain }, this.returns.add(this.active), this.key = key, this.ramp(gain.gain, Math.sqrt(amount) * 0.8);
      }, 80);
    }
    disconnect() {
      this.closed = !0, clearTimeout(this.pending), this.input.disconnect(this.dry), this.dry.disconnect();
      for (let branch of this.returns)
        clearTimeout(branch.timer), this.input.disconnect(branch.convolver), branch.convolver.disconnect(), branch.gain.disconnect();
      this.returns.clear(), this.cache.clear();
    }
  };

  // extension/src/pitch-stage.ts
  function withDeadline(work) {
    let timer, timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Pitch processor did not respond.")), 3e3);
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
  }
  var musicProfile = { blockMs: 100, intervalMs: 15, formantCompensation: !1 };
  async function loadStretch(context, url) {
    let { default: factory } = await import(url);
    factory.moduleUrl = url;
    let pending2 = factory(context, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: "explicit",
      channelInterpretation: "speakers"
    }), node;
    try {
      node = await withDeadline(pending2);
    } catch (error) {
      throw pending2.then((late) => late.port.close(), () => {
      }), error;
    }
    try {
      await withDeadline(node.configure({ blockMs: musicProfile.blockMs, intervalMs: musicProfile.intervalMs, splitComputation: !0 }));
      let latency = await withDeadline(node.latency());
      if (!Number.isFinite(latency) || latency <= 0 || latency > 0.25) throw new Error("Invalid pitch latency.");
      return { node, latency };
    } catch (error) {
      throw node.port.close(), error;
    }
  }
  var fadeTimeConstant = 7e-3, PitchStage = class {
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
      this.attached = !1;
      this.working = !1;
      this.disposed = !1;
      this.state = { phase: "bypass", latencySeconds: 0 };
      this.wet.gain.value = 0, input.connect(this.dry).connect(output);
    }
    get status() {
      return this.state;
    }
    update(settings) {
      let target = settings.enabled ? settings.semitones : 0;
      if (!(target === this.target && this.state.phase !== "unavailable")) {
        if (this.target = target, this.cancelGlide(), target === 0) {
          this.finishWarmup(), this.bypass();
          return;
        }
        clearTimeout(this.detachTimer), this.state.phase !== "active" && this.changeState("starting"), this.working || this.applyLatest();
      }
    }
    changeState(phase) {
      phase !== this.state.phase && (this.state = { phase, latencySeconds: phase === "active" ? this.delay : 0 }, this.onChange());
    }
    cancelGlide() {
      clearTimeout(this.glideTimer), this.resumeGlide?.(), this.resumeGlide = void 0;
    }
    // The worklet accepts discrete shifts. Only glide while audible, and never
    // enqueue a train of stale targets when a gesture changes direction.
    async glide(node, target) {
      let from = this.applied, steps = this.state.phase === "active" && Math.abs(target - from) > 0.2 ? 5 : 1;
      for (let i = 1; i <= steps; i++) {
        if (i > 1 && await new Promise((resolve) => {
          this.resumeGlide = resolve, this.glideTimer = setTimeout(() => this.cancelGlide(), musicProfile.intervalMs);
        }), this.disposed || this.processor !== node || this.target !== target || !this.attached) return;
        let semitones = i === steps ? target : from + (target - from) * i / steps;
        if (await withDeadline(node.schedule({ active: !0, semitones, formantCompensation: musicProfile.formantCompensation })), this.processor !== node || !this.attached) return;
        this.applied = semitones;
      }
    }
    async applyLatest() {
      this.working = !0;
      try {
        if (!this.processor) {
          let { node: node2, latency } = await loadStretch(this.context, this.moduleUrl);
          if (this.disposed) {
            node2.port.close();
            return;
          }
          this.processor = node2, this.delay = latency, node2.onprocessorerror = () => {
            this.processor === node2 && !this.disposed && this.fail(new Error("Pitch audio worklet stopped."));
          };
        }
        let node = this.processor;
        for (; !this.disposed && this.processor === node && this.target !== 0; ) {
          this.attached || (this.input.connect(node).connect(this.wet).connect(this.output), this.attached = !0, this.warmUntil = 0);
          let target = this.target;
          if (target !== this.applied || this.warmUntil === 0) {
            if (await this.glide(node, target), this.disposed || this.processor !== node || !this.target) break;
            if (this.target !== target || !this.attached || this.applied !== target) continue;
            this.warmUntil === 0 && (this.warmUntil = this.context.currentTime + this.delay + 0.02);
          }
          if (await this.warmup(), !this.target || this.disposed || this.processor !== node) break;
          if (!(this.target !== target || !this.attached)) {
            this.state.phase !== "active" && this.fade(!0), this.changeState("active");
            break;
          }
        }
      } catch (error) {
        this.disposed || this.fail(error);
      } finally {
        this.working = !1;
      }
    }
    async warmup() {
      for (; this.target && this.attached && this.context.currentTime < this.warmUntil; )
        await new Promise((resolve) => {
          this.resumeWarm = resolve, this.warmTimer = setTimeout(() => this.finishWarmup(), Math.max(16, (this.warmUntil - this.context.currentTime) * 1e3));
        });
    }
    finishWarmup() {
      clearTimeout(this.warmTimer), this.resumeWarm?.(), this.resumeWarm = void 0;
    }
    fade(active) {
      let now = this.context.currentTime;
      for (let [param, target] of [[this.dry.gain, +!active], [this.wet.gain, +active]])
        param.cancelAndHoldAtTime(now), param.setTargetAtTime(target, now, fadeTimeConstant);
    }
    bypass() {
      this.fade(!1), this.changeState("bypass"), clearTimeout(this.detachTimer), this.detachTimer = setTimeout(() => this.detach(), 60);
    }
    detach() {
      !this.attached || !this.processor || (this.processor.schedule({ active: !1 }).catch(() => {
      }), this.input.disconnect(this.processor), this.processor.disconnect(this.wet), this.wet.disconnect(this.output), this.attached = !1, this.applied = 0, this.warmUntil = 0);
    }
    fail(error) {
      console.warn("musicmonkey pitch processor failed", error), this.finishWarmup(), this.cancelGlide(), clearTimeout(this.detachTimer), this.fade(!1), this.detach(), this.processor?.port.close(), this.processor = void 0, this.changeState(this.target ? "unavailable" : "bypass");
    }
    close() {
      this.disposed = !0, this.finishWarmup(), this.cancelGlide(), clearTimeout(this.detachTimer), this.detach(), this.processor?.port.close(), this.input.disconnect(this.dry), this.dry.disconnect(this.output);
    }
  };

  // extension/src/shared/equalizer.ts
  var eqRange = { minHz: 20, maxHz: 2e4, minGain: -12, maxGain: 12, minQ: 0.3, maxQ: 12 }, defaultBands = [
    { id: "sub", frequency: 60, name: "Sub Bass" },
    { id: "bass", frequency: 170, name: "Bass" },
    { id: "low-mid", frequency: 400, name: "Low Mids" },
    { id: "mid", frequency: 1e3, name: "Mids" },
    { id: "high-mid", frequency: 3e3, name: "High Mids" },
    { id: "treble", frequency: 1e4, name: "Treble" }
  ], customBandLimit = 12, baseIds = new Set(defaultBands.map((band) => band.id)), uuid = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", customBand = new RegExp(`^point:${uuid}$`), customEqPreset = new RegExp(`^eq:${uuid}$`), eqPresets = {
    balanced: { name: "Balanced", gains: [0, 0, 0, 0, 0, 0] },
    bass: { name: "Bass Boost", gains: [5, 4, 1, -1, 0, 0] },
    vocal: { name: "Vocal Clarity", gains: [-3, -2, -1, 2, 4, 1] },
    warm: { name: "Warm", gains: [1, 3, 2, 0, -2, -2] },
    bright: { name: "Bright", gains: [-1, -1, -1, 0, 3, 5] }
  };
  function isDefaultBand(id) {
    return baseIds.has(id);
  }
  function builtInBands(id) {
    return defaultBands.map(({ id: bandId, frequency }, i) => ({ id: bandId, frequency, gain: eqPresets[id].gains[i], q: 1 }));
  }
  function defaultEqualizer() {
    return { enabled: !0, preset: "balanced", bands: builtInBands("balanced") };
  }
  function limit(value, min, max, digits) {
    if (!Number.isFinite(value)) throw new Error("Enter a valid frequency, gain, or bandwidth.");
    return Number(Math.min(max, Math.max(min, value)).toFixed(digits));
  }
  function sanitizeBand(input) {
    if (!input || typeof input.id != "string" || !isDefaultBand(input.id) && !customBand.test(input.id))
      throw new Error("This EQ point is invalid.");
    let { minHz, maxHz, minGain, maxGain, minQ, maxQ } = eqRange;
    return {
      id: input.id,
      frequency: limit(input.frequency, minHz, maxHz, 0),
      gain: limit(input.gain, minGain, maxGain, 1),
      q: limit(input.q, minQ, maxQ, 2)
    };
  }
  function validateBands(input) {
    if (!Array.isArray(input) || input.length < defaultBands.length || input.length > defaultBands.length + customBandLimit)
      throw new Error("This EQ has an invalid number of bands.");
    let bands = input.map(sanitizeBand), byId = new Map(bands.map((band) => [band.id, band]));
    if (byId.size !== bands.length || defaultBands.some((band) => !byId.has(band.id)))
      throw new Error("This EQ is missing a default band or has duplicate points.");
    return [...defaultBands.map((band) => byId.get(band.id)), ...bands.filter((band) => !isDefaultBand(band.id))];
  }
  function validateEq(input) {
    let eq = input;
    if (!eq || typeof eq.enabled != "boolean" || eq.preset !== null && (typeof eq.preset != "string" || !Object.hasOwn(eqPresets, eq.preset) && !customEqPreset.test(eq.preset))) throw new Error("Invalid equalizer settings.");
    return { enabled: eq.enabled, preset: eq.preset, bands: validateBands(eq.bands) };
  }
  function changeEq(current, edit) {
    switch (edit.kind) {
      case "eq-enabled":
        return validateEq({ ...current, enabled: edit.enabled });
      case "eq-reset":
        return { ...defaultEqualizer(), enabled: current.enabled };
      case "eq-preset": {
        let bands = Object.hasOwn(eqPresets, edit.preset) ? builtInBands(edit.preset) : edit.bands;
        return validateEq({ enabled: !0, preset: edit.preset, bands });
      }
      case "eq-forget":
        return current.preset === edit.preset ? { ...current, preset: null } : current;
      case "eq-band": {
        let previous = current.bands.find((band) => band.id === edit.id);
        if (!previous) throw new Error("That EQ point is no longer available.");
        let next = sanitizeBand({ ...previous, ...edit.patch, id: previous.id });
        return next.frequency === previous.frequency && next.gain === previous.gain && next.q === previous.q ? current : { ...current, preset: null, bands: current.bands.map((band) => band === previous ? next : band) };
      }
      case "eq-add": {
        let point = sanitizeBand(edit.point);
        if (isDefaultBand(point.id)) throw new Error("Choose a new EQ point.");
        return current.bands.some((band) => band.id === point.id) ? current : validateEq({ ...current, preset: null, bands: [...current.bands, point] });
      }
      case "eq-remove":
        if (isDefaultBand(edit.id)) throw new Error("The six default bands can be reset in the equalizer.");
        return { ...current, preset: null, bands: current.bands.filter((band) => band.id !== edit.id) };
      default:
        throw new Error("Unknown equalizer action.");
    }
  }

  // extension/src/shared/eq-response.ts
  var spectrumSize = 128, logSpan = Math.log(eqRange.maxHz / eqRange.minHz), frequencyAt = (position) => eqRange.minHz * Math.exp(position * logSpan);
  var effectiveFrequency = (frequency, rate) => Math.min(frequency, rate * 0.499);
  function equalizerResponse(eq, rate) {
    let bands = eq.enabled ? eq.bands.filter((band) => band.gain !== 0) : [], coefficients = bands.map(({ frequency, gain, q }) => {
      let omega = 2 * Math.PI * effectiveFrequency(frequency, rate) / rate, alpha = Math.sin(omega) / (2 * q), amplitude = 10 ** (gain / 40);
      return { center: Math.cos(omega), numerator: alpha * amplitude, denominator: alpha / amplitude };
    }), rawDb = (hz) => {
      let omega = 2 * Math.PI * effectiveFrequency(hz, rate) / rate, cosine = Math.cos(omega), sine = Math.sin(omega), db = 0;
      for (let { center, numerator, denominator } of coefficients) {
        let realSquared = (cosine - center) ** 2;
        db += 10 * Math.log10((realSquared + (numerator * sine) ** 2) / (realSquared + (denominator * sine) ** 2));
      }
      return db;
    }, peak = 0;
    if (bands.some((band) => band.gain > 0)) {
      for (let i = 0; i <= 240; i++) peak = Math.max(peak, rawDb(frequencyAt(i / 240)));
      for (let band of bands) peak = Math.max(peak, rawDb(band.frequency));
    }
    let trimDb = Math.min(0, 12 - peak);
    return { trimDb, gainDb: (hz) => rawDb(hz) + trimDb };
  }

  // extension/src/equalizer-stage.ts
  var EqualizerStage = class {
    constructor(context, input, output) {
      this.context = context;
      this.input = input;
      this.output = output;
      this.dry = this.context.createGain();
      this.wet = this.context.createGain();
      this.trim = this.context.createGain();
      this.filters = [];
      this.connected = !1;
      this.enabled = !1;
      this.wet.gain.value = 0, this.input.connect(this.dry).connect(this.output);
    }
    update(eq) {
      let active = eq.enabled && eq.bands.some((band) => band.gain !== 0);
      if (!active && !this.enabled) return;
      clearTimeout(this.detachTimer);
      let now = this.context.currentTime, ramp = (param, value) => {
        param.cancelAndHoldAtTime(now), param.setTargetAtTime(value, now, 0.01);
      };
      if (active) {
        this.filters.length || (this.filters = Array.from({ length: defaultBands.length + customBandLimit }, () => {
          let filter = this.context.createBiquadFilter();
          return filter.type = "peaking", filter;
        }));
        let { trimDb } = equalizerResponse(eq, this.context.sampleRate), attenuation = 10 ** (trimDb / 20);
        this.trim.gain.cancelAndHoldAtTime(now), this.connected ? this.trim.gain.setTargetAtTime(attenuation, now, attenuation < this.trim.gain.value ? 3e-3 : 0.022) : this.trim.gain.setValueAtTime(attenuation, now), this.filters.forEach((filter, index) => {
          let band = eq.bands[index];
          if (band) {
            let frequency = effectiveFrequency(band.frequency, this.context.sampleRate);
            ramp(filter.frequency, frequency), ramp(filter.Q, band.q);
          }
          ramp(filter.gain, band?.gain ?? 0);
        }), this.connected || this.attach();
      }
      active !== this.enabled && (ramp(this.dry.gain, +!active), ramp(this.wet.gain, +active)), this.enabled = active, active || (this.detachTimer = setTimeout(() => this.detach(), 75));
    }
    attach() {
      let tail = this.input.connect(this.trim);
      for (let filter of this.filters) tail = tail.connect(filter);
      tail.connect(this.wet).connect(this.output), this.connected = !0;
    }
    detach() {
      if (this.connected) {
        this.input.disconnect(this.trim), this.trim.disconnect();
        for (let node of this.filters) node.disconnect();
        this.wet.disconnect(this.output), this.connected = !1;
      }
    }
    close() {
      clearTimeout(this.detachTimer), this.detach(), this.input.disconnect(this.dry), this.dry.disconnect(this.output);
    }
  };

  // extension/src/audio-engine.ts
  var timeConstant = 0.075, dbToGain = (db) => 10 ** (db / 20), AudioEngine = class {
    constructor(context, stream, onTimingChange) {
      this.context = context;
      this.stream = stream;
      this.onTimingChange = onTimingChange;
      this.nodes = [];
      this.source = this.track(this.context.createMediaStreamSource(this.stream));
      this.analyser = this.track(this.context.createAnalyser());
      this.original = this.gain(0);
      this.modified = this.gain(1);
      this.limiter = this.track(this.context.createDynamicsCompressor());
      this.master = this.gain(1);
      this.processed = this.gain(1);
      this.pitchOut = this.gain(1);
      this.equalizerOutput = this.gain(1);
      this.pitch = new PitchStage(
        this.context,
        this.processed,
        this.pitchOut,
        chrome.runtime.getURL("pitch-processor.mjs"),
        () => {
          let active = this.pitch.status.phase === "active";
          this.limiter.attack.setTargetAtTime(active ? 1e-3 : 3e-3, this.context.currentTime, 5e-3), this.onTimingChange();
        }
      );
      this.equalizer = new EqualizerStage(this.context, this.pitchOut, this.equalizerOutput);
      this.reverb = new LocalReverb(this.context, this.equalizerOutput, this.limiter);
      this.reverbSettings = { ...defaultReverb };
      this.outputGain = this.gain(1);
      this.bass = this.filter("lowshelf", 150);
      this.treble = this.filter("highshelf", 4e3);
      this.highpass = this.filter("highpass", effectSpecs.highpassHz.neutral);
      this.lowpass = this.filter("lowpass", effectSpecs.lowpassHz.neutral);
      this.highpassDry = this.gain(1);
      this.highpassWet = this.gain(0);
      this.highpassOut = this.gain(1);
      this.lowpassDry = this.gain(1);
      this.lowpassWet = this.gain(0);
      this.lowpassOut = this.gain(1);
      this.distortionDry = this.gain(1);
      this.distortionWet = this.gain(0);
      this.effectsInput = this.gain(1);
      this.spaceDry = this.gain(1);
      this.delaySend = this.gain(0);
      this.delayReturn = this.gain(0);
      this.delay = this.track(this.context.createDelay(0.5));
      this.feedback = this.gain(0);
      this.effects = neutralEffects;
      this.source.connect(this.analyser), this.source.connect(this.original).connect(this.master);
      let limiter = this.limiter;
      limiter.threshold.value = -3, limiter.knee.value = 0, limiter.ratio.value = 16, limiter.attack.value = 3e-3, limiter.release.value = 0.12, limiter.connect(this.modified).connect(this.master), this.master.connect(context.destination), this.source.connect(this.bass).connect(this.treble), this.treble.connect(this.highpassDry).connect(this.highpassOut), this.treble.connect(this.highpass).connect(this.highpassWet).connect(this.highpassOut), this.highpassOut.connect(this.lowpassDry).connect(this.lowpassOut), this.highpassOut.connect(this.lowpass).connect(this.lowpassWet).connect(this.lowpassOut);
      let shaper = this.track(context.createWaveShaper()), curve = new Float32Array(2049);
      for (let index = 0; index < curve.length; index++) {
        let x = 2 * index / (curve.length - 1) - 1;
        curve[index] = Math.tanh(2.5 * x) / 2.5;
      }
      shaper.curve = curve, shaper.oversample = "2x", this.lowpassOut.connect(this.distortionDry).connect(this.effectsInput), this.lowpassOut.connect(shaper).connect(this.distortionWet).connect(this.effectsInput), this.effectsInput.connect(this.spaceDry).connect(this.outputGain), this.delay.delayTime.value = 0.01, this.effectsInput.connect(this.delaySend).connect(this.delay).connect(this.delayReturn).connect(this.outputGain), this.delay.connect(this.feedback).connect(this.delay), this.outputGain.connect(this.processed);
    }
    track(node) {
      return this.nodes.push(node), node;
    }
    gain(value) {
      let node = this.track(this.context.createGain());
      return node.gain.value = value, node;
    }
    filter(type, hz) {
      let node = this.track(this.context.createBiquadFilter());
      return node.type = type, node.frequency.value = Math.min(hz, this.context.sampleRate / 2), node.Q.value = -3, node;
    }
    setReverb(settings) {
      this.reverbSettings = settings, this.reverb.update(settings, this.effects.reverbMix);
    }
    setTuning(settings) {
      this.tuning?.eq !== settings.eq && this.equalizer.update(settings.eq), this.tuning?.pitch !== settings.pitch && this.pitch.update(settings.pitch), this.tuning = settings;
    }
    get pitchPlayback() {
      return this.pitch.status;
    }
    ramp(param, value) {
      let now = this.context.currentTime;
      param.cancelAndHoldAtTime(now), param.setTargetAtTime(value, now, timeConstant);
    }
    setMonitor(mode) {
      let now = this.context.currentTime;
      for (let [gain, active] of [[this.original.gain, mode === "original"], [this.modified.gain, mode === "modified"]])
        gain.cancelAndHoldAtTime(now), gain.linearRampToValueAtTime(active ? 1 : 0, now + 0.04);
    }
    setMuted(muted) {
      this.ramp(this.master.gain, muted ? 0 : 1);
    }
    setEffects(next) {
      let previous = this.effects;
      previous.bassDb !== next.bassDb && this.ramp(this.bass.gain, next.bassDb), previous.trebleDb !== next.trebleDb && this.ramp(this.treble.gain, next.trebleDb), previous.highpassHz !== next.highpassHz && this.setCut(this.highpass, this.highpassDry, this.highpassWet, next.highpassHz, neutralEffects.highpassHz), previous.lowpassHz !== next.lowpassHz && this.setCut(this.lowpass, this.lowpassDry, this.lowpassWet, next.lowpassHz, neutralEffects.lowpassHz), previous.distortion !== next.distortion && (this.ramp(this.distortionDry.gain, 1 - next.distortion), this.ramp(this.distortionWet.gain, next.distortion));
      let echo = next.delayMs > 0 ? next.delayMix : 0, oldEcho = previous.delayMs > 0 ? previous.delayMix : 0;
      next.delayMs !== previous.delayMs && next.delayMs > 0 && this.ramp(this.delay.delayTime, next.delayMs / 1e3), (oldEcho !== echo || next.delayFeedback !== previous.delayFeedback) && this.ramp(this.feedback.gain, echo > 0 ? next.delayFeedback : 0), previous.reverbMix !== next.reverbMix && this.reverb.update(this.reverbSettings, next.reverbMix), oldEcho !== echo ? (this.ramp(this.spaceDry.gain, 1 - echo), this.ramp(this.delayReturn.gain, echo * (1 - next.delayFeedback)), this.ramp(this.delaySend.gain, echo > 0 ? 1 : 0)) : next.delayFeedback !== previous.delayFeedback && echo > 0 && this.ramp(this.delayReturn.gain, echo * (1 - next.delayFeedback)), previous.outputGainDb !== next.outputGainDb && this.ramp(this.outputGain.gain, dbToGain(next.outputGainDb)), this.effects = next;
    }
    setCut(filter, dry, wet, hz, neutral) {
      let active = hz !== neutral;
      this.ramp(filter.frequency, Math.min(hz, this.context.sampleRate / 2)), this.ramp(dry.gain, active ? 0 : 1), this.ramp(wet.gain, active ? 1 : 0);
    }
    tapInput(node) {
      return this.source.connect(node), () => this.source.disconnect(node);
    }
    disconnect() {
      this.pitch.close(), this.equalizer.close(), this.reverb.disconnect(), this.nodes.forEach((node) => node.disconnect());
    }
  };

  // extension/src/shared/types.ts
  var silentFeatures = Object.freeze({
    rms: 0,
    bassEnergy: 0,
    midEnergy: 0,
    trebleEnergy: 0,
    brightness: 0,
    isSilent: !0
  });

  // extension/src/audio-features.ts
  var AudioFeaturesMeter = class {
    constructor(analyser, sampleRate) {
      this.analyser = analyser;
      this.sampleRate = sampleRate;
      this.history = [];
      analyser.fftSize = 2048, analyser.smoothingTimeConstant = 0, this.timeDomain = new Float32Array(analyser.fftSize), this.spectrum = new Float32Array(analyser.frequencyBinCount);
    }
    sample(now = performance.now()) {
      let { rms, bassEnergy, midEnergy, trebleEnergy, brightness } = silentFeatures, values = { rms, bassEnergy, midEnergy, trebleEnergy, brightness };
      this.analyser.getFloatTimeDomainData(this.timeDomain), this.analyser.getFloatFrequencyData(this.spectrum);
      let squares = 0;
      for (let value of this.timeDomain) squares += value * value;
      if (values.rms = Math.min(1, Math.sqrt(squares / this.timeDomain.length)), values.rms >= 1e-3) {
        let bass = 0, mid = 0, treble = 0, weighted = 0;
        for (let bin = 1; bin < this.spectrum.length; bin++) {
          let hz = bin * this.sampleRate / this.analyser.fftSize, power = 10 ** (this.spectrum[bin] / 10);
          hz < 250 ? bass += power : hz < 2e3 ? mid += power : treble += power, weighted += Math.min(hz, 1e4) * power;
        }
        let total = bass + mid + treble;
        total > 0 && (values.bassEnergy = bass / total, values.midEnergy = mid / total, values.trebleEnergy = treble / total, values.brightness = weighted / (total * 1e4));
      }
      for (this.history.push({ at: now, values }); this.history[0].at < now - 2e3; ) this.history.shift();
      let average = { ...silentFeatures }, keys = ["rms", "bassEnergy", "midEnergy", "trebleEnergy", "brightness"];
      for (let key of keys) {
        let total = this.history.reduce((sum, entry) => sum + entry.values[key], 0);
        average[key] = Math.min(1, total / this.history.length);
      }
      return average.isSilent = this.history.every((entry) => entry.values.rms < 1e-3), average;
    }
  }, visualBins = 30, emptyBands = Array(visualBins).fill(0), SpectrumMeter = class {
    constructor(analyser, rate) {
      this.analyser = analyser;
      this.reference = -36;
      this.spectrum = new Float32Array(analyser.frequencyBinCount), this.timeDomain = new Float32Array(analyser.fftSize);
      let binHz = rate / analyser.fftSize, edge = (i) => Math.round(55 * (12e3 / 55) ** (i / visualBins) / binHz);
      this.ranges = emptyBands.map((_, i) => [Math.max(1, edge(i)), Math.min(this.spectrum.length, Math.max(edge(i) + 1, edge(i + 1)))]);
    }
    sample(active) {
      if (!active) return emptyBands;
      this.analyser.getFloatTimeDomainData(this.timeDomain);
      let peak = 0;
      for (let value of this.timeDomain) peak = Math.max(peak, Math.abs(value));
      if (peak < 15e-4) return emptyBands;
      this.analyser.getFloatFrequencyData(this.spectrum);
      let peaks = this.ranges.map(([start2, end2]) => {
        let db = -100;
        for (let bin = start2; bin < end2; bin++) db = Math.max(db, this.spectrum[bin]);
        return db;
      }), target = Math.max(-65, Math.max(...peaks) + 5);
      return this.reference += (target - this.reference) * (target > this.reference ? 0.42 : 0.035), peaks.map((db) => Math.min(1, Math.max(0, (db - this.reference + 42) / 42)));
    }
  };

  // extension/src/shared/pitch.ts
  var pitchRange = { min: -6, max: 6, step: 0.1 }, defaultPitch = { enabled: !1, semitones: 0 };
  function pitchSettings(input) {
    let pitch = input;
    if (!pitch || typeof pitch.enabled != "boolean" || !Number.isFinite(pitch.semitones))
      throw new Error("Choose a valid pitch setting.");
    let { min, max } = pitchRange;
    return { enabled: pitch.enabled, semitones: Math.round(Math.max(min, Math.min(max, pitch.semitones)) * 10) / 10 || 0 };
  }

  // extension/src/shared/tuning.ts
  var eqSpectrumPort = "moodshift-eq-spectrum";
  function defaultTuning() {
    return { pitch: { ...defaultPitch }, eq: defaultEqualizer() };
  }
  function validateTuning(input) {
    let value = input;
    if (!value) throw new Error("Invalid pitch and EQ settings.");
    return { pitch: pitchSettings(value.pitch), eq: validateEq(value.eq) };
  }
  function readTuning(input) {
    let value = input, defaults = defaultTuning();
    try {
      defaults.pitch = pitchSettings(value?.pitch);
    } catch {
    }
    try {
      defaults.eq = validateEq(value?.eq);
    } catch {
    }
    return defaults;
  }
  function changeTuning(current, edit) {
    if (!edit || typeof edit != "object") throw new Error("Invalid pitch or EQ action.");
    if (edit.kind === "pitch") return { ...current, pitch: pitchSettings({ ...current.pitch, ...edit.patch }) };
    let eq = changeEq(current.eq, edit);
    return eq === current.eq ? current : { ...current, eq };
  }

  // extension/src/eq-spectrum.ts
  var EqSpectrum = class {
    constructor(audible) {
      this.audible = audible;
      this.subscribers = /* @__PURE__ */ new Set();
      this.listening = !1;
      this.bins = new Uint8Array(2048);
      this.levels = Array(spectrumSize).fill(0);
      this.bandEnds = Array(spectrumSize + 1).fill(0);
      chrome.runtime.onConnect.addListener((port) => {
        port.name !== eqSpectrumPort || port.sender?.url !== chrome.runtime.getURL("domain.html") || (this.subscribers.add(port), port.onDisconnect.addListener(() => {
          this.subscribers.delete(port), this.update();
        }), this.update());
      });
    }
    setSource(source) {
      this.pause(), this.source = source, this.analyser = void 0, this.update();
    }
    update() {
      if (!this.source || !this.subscribers.size) {
        this.pause();
        return;
      }
      if (!this.listening) {
        if (!this.analyser) {
          this.analyser = this.source.context.createAnalyser(), this.analyser.fftSize = this.bins.length * 2, this.analyser.smoothingTimeConstant = 0.72, this.analyser.minDecibels = -90, this.analyser.maxDecibels = -22;
          let hzPerBin = this.source.context.sampleRate / this.analyser.fftSize;
          for (let i = 0; i <= spectrumSize; i++) this.bandEnds[i] = Math.floor(frequencyAt(i / spectrumSize) / hzPerBin);
        }
        this.source.connect(this.analyser), this.listening = !0, this.timer = setInterval(() => this.publish(), 50);
      }
    }
    pause() {
      clearInterval(this.timer), this.listening && this.source.disconnect(this.analyser), this.listening = !1;
    }
    publish() {
      if (!this.audible()) this.levels.fill(0);
      else {
        this.analyser.getByteFrequencyData(this.bins);
        for (let i = 0; i < spectrumSize; i++) {
          let level = 0;
          for (let bin = this.bandEnds[i]; bin <= this.bandEnds[i + 1] && bin < this.bins.length; bin++)
            level = Math.max(level, this.bins[bin]);
          this.levels[i] = level;
        }
      }
      for (let port of this.subscribers)
        try {
          port.postMessage(this.levels);
        } catch {
          this.subscribers.delete(port);
        }
      this.subscribers.size || this.pause();
    }
  };

  // extension/src/playout-timing.ts
  var positive = (value) => value !== void 0 && Number.isFinite(value) && value > 0 ? value : 0;
  function playoutDelay(running, processingSeconds, contextLatency, deviceLatency) {
    return running ? positive(processingSeconds) + positive(contextLatency) + positive(deviceLatency) : 0;
  }

  // extension/src/shared/messages.ts
  var meterChannel = "moodshift-meter";
  function statusChanged() {
    chrome.runtime.sendMessage({ target: "panel", type: "STATUS_CHANGED" }).catch(() => {
    });
  }
  var visualMeterPort = "moodshift-visual-meter";

  // extension/src/offscreen.ts
  var live, problem, pending = Promise.resolve(), meterUpdates = new BroadcastChannel(meterChannel), spectrum = new EqSpectrum(() => !!(live && !live.session.muted && live.context.state === "running"));
  var visualListeners = /* @__PURE__ */ new Set(), visualTimer;
  function syncVisualizer() {
    if (!!!(live?.visualizer && visualListeners.size)) {
      clearInterval(visualTimer), visualTimer = void 0;
      return;
    }
    visualTimer ??= setInterval(() => {
      let capture = live;
      if (!capture?.visualizer) return;
      let bands = capture.visualizer.sample(!capture.session.muted && capture.context.state === "running");
      for (let port of visualListeners)
        try {
          port.postMessage({ sessionId: capture.session.id, bands });
        } catch {
          visualListeners.delete(port);
        }
      visualListeners.size || syncVisualizer();
    }, 50);
  }
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name === visualMeterPort && port.sender?.url === chrome.runtime.getURL("sidepanel.html")) {
      visualListeners.add(port), port.onDisconnect.addListener(() => {
        visualListeners.delete(port), syncVisualizer();
      }), syncVisualizer();
      return;
    }
  });
  function timing(capture) {
    let { engine, context } = capture, pitch = engine?.pitchPlayback ?? { phase: "bypass", latencySeconds: 0 }, processingSeconds = capture.monitor === "modified" ? pitch.latencySeconds + 6e-3 : 0;
    return {
      sampleRate: context.sampleRate,
      pitch,
      processingSeconds,
      playoutSeconds: playoutDelay(context.state === "running", processingSeconds, context.baseLatency, context.outputLatency)
    };
  }
  function read() {
    if (live) {
      let { session, effects, revision, monitor, features, context, reverb, tuning } = live;
      return {
        phase: "capturing",
        session,
        effects,
        revision,
        monitor,
        features,
        reverb,
        tuning,
        audioTiming: timing(live),
        outputPaused: context.state !== "running"
      };
    }
    return problem ? { phase: "error", message: problem } : { phase: "ready" };
  }
  async function stop(sessionId, error) {
    if (live?.session.id !== sessionId) return;
    let { engine, stream, context, timer } = live, capture = live;
    live = void 0, syncVisualizer(), spectrum.setSource(void 0);
    let restoring = releaseSpeed(capture);
    error && console.warn("musicmonkey capture ended", error), problem = error ? "Audio stopped. Play the song and click musicmonkey to reconnect." : void 0, clearInterval(timer), engine?.disconnect(), stream.getTracks().forEach((track) => track.stop()), context.state !== "closed" && await context.close(), await restoring;
  }
  async function releaseSpeed(capture) {
    clearInterval(capture.speedTimer), capture.speedTimer = void 0;
    let owner = capture.speedOwner;
    capture.speedOwner = void 0, capture.reverb.speed = { state: "idle" }, owner && await chrome.runtime.sendMessage({
      target: "worker",
      type: "SYNC_REVERB_RATE",
      sessionId: capture.session.id,
      owner,
      enabled: !1
    }).catch(() => {
    });
  }
  async function syncSpeed(capture, restart = !1) {
    if (capture.monitor === "original" || capture.effects.reverbMix === 0 || capture.reverb.preset !== "slowed") {
      await releaseSpeed(capture);
      return;
    }
    if (restart && await releaseSpeed(capture), capture.speedOwner) return;
    let owner = capture.speedOwner = crypto.randomUUID(), renew = async () => {
      let speed;
      try {
        if (speed = await chrome.runtime.sendMessage({
          target: "worker",
          type: "SYNC_REVERB_RATE",
          sessionId: capture.session.id,
          owner,
          enabled: !0
        }), !speed || !["active", "unavailable"].includes(speed.state) || speed.state === "active" && (typeof speed.rate != "number" || !Number.isFinite(speed.rate) || speed.rate <= 0)) throw new Error("Invalid speed acknowledgment.");
      } catch {
        speed = { state: "unavailable", message: "Reverb active. Playback slowing is unavailable." };
      }
      live !== capture || capture.speedOwner !== owner || (capture.reverb.speed = speed, speed.state !== "active" && (clearInterval(capture.speedTimer), capture.speedTimer = void 0), statusChanged());
    };
    await renew(), live === capture && capture.speedOwner === owner && capture.reverb.speed.state === "active" && (capture.speedTimer = setInterval(() => {
      renew();
    }, 2e3));
  }
  async function applyReverb(capture, settings, effects, restart = !1) {
    capture.engine.setReverb(settings), capture.engine.setEffects(effects), capture.effects = effects, capture.reverb = { ...settings, lastAmount: effects.reverbMix || settings.lastAmount, speed: capture.reverb.speed }, capture.revision++, await syncSpeed(capture, restart);
  }
  function queue(work) {
    let next = pending.then(work);
    return pending = next.then(() => {
    }, () => {
    }), next;
  }
  function end(sessionId, error) {
    queue(async () => {
      live?.session.id === sessionId && (await stop(sessionId, error), statusChanged(), chrome.runtime.sendMessage({ target: "worker", type: "AUDIO_ENDED", sessionId }).catch(() => {
      }));
    }).catch(console.error);
  }
  async function start(session, streamId, tuning) {
    if (live?.session.id === session.id) return;
    if (live) throw new Error("Stop the current source before switching tabs.");
    problem = void 0;
    let constraints = {
      mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId }
    }, stream, expired = !1, timeout;
    try {
      let media = navigator.mediaDevices.getUserMedia({ audio: constraints, video: !1 });
      stream = await Promise.race([
        media.then((result) => (expired && result.getTracks().forEach((track2) => track2.stop()), result)),
        new Promise((_, reject) => {
          timeout = setTimeout(() => {
            expired = !0, reject(new Error("Capture timed out. Click musicmonkey on the source tab to retry."));
          }, 4e3);
        })
      ]), clearTimeout(timeout);
      let track = stream.getAudioTracks()[0];
      if (track?.readyState !== "live") throw new Error("The tab did not provide a live audio track.");
      let context = new AudioContext({ latencyHint: "interactive" }), capture = {
        session,
        stream,
        context,
        effects: { ...neutralEffects },
        monitor: "modified",
        revision: 0,
        features: silentFeatures,
        reverb: { ...defaultReverb, speed: { state: "idle" } },
        tuning
      };
      if (live = capture, live.engine = new AudioEngine(context, stream, () => {
        live === capture && statusChanged();
      }), session.muted && live.engine.setMuted(!0), context.state !== "running" && await Promise.race([
        context.resume(),
        new Promise((resolve) => {
          timeout = setTimeout(resolve, 1500);
        })
      ]), context.state !== "running")
        throw new Error("Chrome paused audio output. Play the source and click musicmonkey on that tab to retry.");
      if (track.readyState !== "live") throw new Error("Capture ended during startup. Click musicmonkey to retry.");
      capture.engine.setTuning(tuning), spectrum.setSource(capture.engine.equalizerOutput), track.addEventListener("ended", () => end(session.id), { once: !0 }), context.addEventListener("statechange", () => {
        live === capture && (context.state === "closed" ? end(session.id, "Audio output closed. Click musicmonkey to retry.") : statusChanged());
      });
      let meter = new AudioFeaturesMeter(live.engine.analyser, context.sampleRate);
      capture.visualizer = new SpectrumMeter(live.engine.analyser, context.sampleRate), syncVisualizer(), capture.timer = setInterval(() => {
        capture.features = context.state === "running" ? meter.sample() : silentFeatures;
        let audioTiming = timing(capture);
        meterUpdates.postMessage({ sessionId: session.id, features: capture.features, audioTiming });
      }, 250);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      let message = error instanceof Error ? error.message : "Chrome could not capture audio.";
      throw await stop(session.id, message), error;
    } finally {
      clearTimeout(timeout);
    }
  }
  async function resetMedia(capture) {
    capture.session.mediaRevision = (capture.session.mediaRevision ?? 0) + 1, capture.tuning = defaultTuning(), capture.engine.setTuning(capture.tuning), await applyReverb(capture, defaultReverb, { ...neutralEffects }), statusChanged();
  }
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.target === "audio")
      return queue(async () => {
        if (message.type === "START" && await start(message.session, message.streamId, readTuning(message.tuning)), message.type === "STOP" && await stop(message.sessionId), message.type === "APPLY_EFFECTS" || message.type === "SET_MONITOR" || message.type === "UPDATE_TAB" || message.type === "MEDIA_CHANGED" || message.type === "SET_REVERB" || message.type === "SET_TUNING") {
          let capture = live;
          if (!capture?.engine || capture.session.id !== message.sessionId)
            return { ok: !1, message: "The selected tab changed. Try again on the current source." };
          if (message.type === "MEDIA_CHANGED" || message.type === "UPDATE_TAB") {
            let previous = capture.session.videoKey, videoChanged = message.videoKey !== void 0 && message.videoKey !== previous;
            message.videoKey !== void 0 && (capture.session.videoKey = message.videoKey);
            let spotifyChanged = message.type === "UPDATE_TAB" && capture.session.platform === "spotify" && message.title && message.title !== capture.session.title && !/^Spotify(?: – Web Player.*)?$/i.test(message.title);
            (message.type === "MEDIA_CHANGED" && !message.videoKey || videoChanged || spotifyChanged) && await resetMedia(capture);
          }
          if (message.type === "MEDIA_CHANGED") return { ok: !0, status: read() };
          if (message.type === "SET_TUNING") {
            let tuning = changeTuning(capture.tuning, message.edit);
            capture.tuning = tuning, capture.revision++, capture.engine.setTuning(tuning);
          } else if (message.type === "SET_REVERB") {
            let { preset, duration, lastAmount } = capture.reverb, next = changeReverb({ preset, duration, lastAmount }, capture.effects.reverbMix, message.patch);
            await applyReverb(capture, next.settings, applyPatch(capture.effects, { reverbMix: next.mix }), message.patch.preset !== void 0 || message.patch.enabled === !0);
          } else if (message.type === "APPLY_EFFECTS") {
            if (message.baseRevision !== void 0 && message.baseRevision !== capture.revision)
              return { ok: !1, message: "Effects changed. Try again with the current settings." };
            let next = applyPatch(capture.effects, message.patch), { preset, duration, lastAmount } = capture.reverb, settings = message.reverb ? validateReverb(message.reverb) : { preset, duration, lastAmount };
            message.tuning && (capture.tuning = validateTuning(message.tuning), capture.engine.setTuning(capture.tuning)), await applyReverb(capture, settings, next, message.restartReverbSpeed ?? message.reverb !== void 0);
          } else if (message.type === "SET_MONITOR") {
            if (message.baseRevision !== void 0 && message.baseRevision !== capture.revision)
              return { ok: !1, message: "Effects changed before switching the monitor." };
            if (message.monitor !== "original" && message.monitor !== "modified") throw new Error("Invalid monitor mode.");
            capture.monitor !== message.monitor && capture.revision++, capture.engine.setMonitor(message.monitor), capture.monitor = message.monitor, await syncSpeed(capture);
          } else
            message.title !== void 0 && (capture.session.title = message.title), message.platform !== void 0 && (capture.session.platform = message.platform), message.muted !== void 0 && (capture.engine.setMuted(message.muted), capture.session.muted = message.muted);
        }
        return { ok: !0, status: read() };
      }).then(sendResponse, (error) => sendResponse({ ok: !1, message: String(error.message ?? error) })), !0;
  });
})();
