"use strict";
(() => {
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
  var spectrumSize = 128, logSpan = Math.log(eqRange.maxHz / eqRange.minHz), frequencyAt = (position) => eqRange.minHz * Math.exp(position * logSpan), frequencyPosition = (frequency) => Math.log(frequency / eqRange.minHz) / logSpan, effectiveFrequency = (frequency, rate) => Math.min(frequency, rate * 0.499);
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
  var presets = {
    Dreamy: Object.freeze({ ...neutralEffects, reverbMix: 0.33, trebleDb: -2 }),
    Warm: Object.freeze({ ...neutralEffects, bassDb: 2, trebleDb: -3 }),
    Underwater: Object.freeze({ ...neutralEffects, lowpassHz: 1e3 }),
    "Bass Boost": Object.freeze({ ...neutralEffects, bassDb: 5 }),
    "Clear Voice": Object.freeze({ ...neutralEffects, highpassHz: 100, bassDb: -2, trebleDb: 2 })
  };

  // extension/src/eq-chart.ts
  function frequencyLabel(hz) {
    return hz >= 1e3 ? `${Number((hz / 1e3).toFixed(1))}k` : String(Math.round(hz));
  }
  var gainLabel = (gain) => `${gain > 0 ? "+" : ""}${gain.toFixed(1)}`, gainSpan = eqRange.maxGain - eqRange.minGain, clampUnit = (n) => Math.max(0, Math.min(1, n)), points = 256, toneStages = [
    { key: "bassDb", type: "lowshelf", frequency: 150 },
    { key: "trebleDb", type: "highshelf", frequency: 4e3 },
    { key: "highpassHz", type: "highpass" },
    { key: "lowpassHz", type: "lowpass" }
  ], EqChart = class {
    constructor(canvas, compact, onResize) {
      this.canvas = canvas;
      this.compact = compact;
      this.context = this.canvas.getContext("2d");
      this.colors = getComputedStyle(this.canvas);
      this.accent = this.colors.getPropertyValue("--accent").trim();
      this.muted = this.colors.getPropertyValue("--muted").trim();
      this.line = this.colors.getPropertyValue("--line").trim();
      this.curve = new Float32Array(points + 1);
      this.width = 0;
      this.height = 0;
      this.ratio = 1;
      this.rate = 48e3;
      this.markers = [];
      this.trimDb = 0;
      new ResizeObserver(([{ contentRect }]) => {
        this.width = contentRect.width, this.height = contentRect.height, this.ratio = Math.min(devicePixelRatio, 2), canvas.width = Math.round(this.width * this.ratio), canvas.height = Math.round(this.height * this.ratio), this.draw(), onResize?.();
      }).observe(canvas);
    }
    get left() {
      return this.compact ? 2 : 48;
    }
    get top() {
      return this.compact ? 12 : 18;
    }
    get graphWidth() {
      return Math.max(1, this.width - this.left - (this.compact ? 2 : 22));
    }
    get graphHeight() {
      return Math.max(1, this.height - this.top - (this.compact ? 26 : 30));
    }
    y(gain) {
      return this.top + (eqRange.maxGain - gain) / gainSpan * this.graphHeight;
    }
    position(band) {
      return { x: this.left + frequencyPosition(band.frequency) * this.graphWidth, y: this.y(band.gain) };
    }
    editAt(clientX, clientY, clamp = !0) {
      let rect = this.canvas.getBoundingClientRect(), x = (clientX - rect.x - this.left) / this.graphWidth, y = (clientY - rect.y - this.top) / this.graphHeight;
      if (!(!clamp && (x < 0 || x > 1 || y < 0 || y > 1)))
        return { frequency: Math.round(frequencyAt(clampUnit(x))), gain: Number((eqRange.maxGain - gainSpan * clampUnit(y)).toFixed(1)) };
    }
    setEq(eq, rate = 48e3, tone) {
      if (this.eq === eq && this.rate === rate && this.tone === tone) return;
      this.tone = tone, this.eq = eq, this.rate = rate;
      let { gainDb, trimDb } = equalizerResponse(eq, rate);
      this.trimDb = trimDb;
      for (let i = 0; i <= points; i++) this.curve[i] = gainDb(frequencyAt(i / points));
      this.markers = eq.enabled ? eq.bands.filter((band) => band.gain !== 0).map((band) => band.frequency) : [], tone && this.addToneResponse(tone, rate), this.draw();
    }
    addToneResponse(tone, rate) {
      if (!this.filters || this.filters.rate !== rate) {
        let context = new OfflineAudioContext(1, 128, rate), nodes = toneStages.map((stage) => {
          let node = context.createBiquadFilter();
          return node.type = stage.type, node.Q.value = -3, node;
        });
        this.filters = { rate, nodes };
      }
      let frequencies = Float32Array.from(this.curve, (_, i) => effectiveFrequency(frequencyAt(i / points), rate)), magnitude = new Float32Array(frequencies.length), phase = new Float32Array(frequencies.length);
      toneStages.forEach((stage, i) => {
        if (tone[stage.key] === effectSpecs[stage.key].neutral) return;
        let node = this.filters.nodes[i];
        node.frequency.value = Math.min("frequency" in stage ? stage.frequency : tone[stage.key], rate / 2), "frequency" in stage && (node.gain.value = tone[stage.key]), node.getFrequencyResponse(frequencies, magnitude, phase);
        for (let bin = 0; bin < magnitude.length; bin++) this.curve[bin] += 20 * Math.log10(Math.max(1e-6, magnitude[bin]));
        this.markers.push(node.frequency.value);
      });
    }
    setSpectrum(data) {
      this.spectrum = data, this.draw();
    }
    draw() {
      let { context: ctx, left, top, graphHeight: height, graphWidth: width } = this;
      if (!this.width || !this.height) return;
      ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0), ctx.clearRect(0, 0, this.width, this.height), ctx.font = `${this.compact ? 9 : 11}px system-ui, sans-serif`, ctx.strokeStyle = this.line, ctx.fillStyle = this.muted, ctx.lineWidth = 1, ctx.textBaseline = "middle", ctx.textAlign = "right";
      for (let db of this.compact ? [-12, 0, 12] : [-12, -6, 0, 6, 12]) {
        let y = this.y(db);
        ctx.beginPath(), ctx.moveTo(left, y), ctx.lineTo(left + width, y), ctx.stroke(), ctx.fillText(`${db > 0 ? "+" : ""}${db}${this.compact ? "" : " dB"}`, left - 5, y);
      }
      ctx.textAlign = "center";
      let ticks = this.compact ? [20, 1e3, 2e4] : [20, 60, 200, 600, 2e3, 6e3, 2e4];
      for (let hz of ticks) {
        let x = left + frequencyPosition(hz) * width;
        this.compact || (ctx.beginPath(), ctx.moveTo(x, top), ctx.lineTo(x, top + height), ctx.stroke()), ctx.textAlign = this.compact && hz !== 1e3 ? hz === 20 ? "left" : "right" : "center", ctx.fillText(this.compact ? hz < 1e3 ? hz + " Hz" : hz / 1e3 + " kHz" : frequencyLabel(hz), x, top + height + 15);
      }
      ctx.save(), ctx.beginPath(), ctx.rect(left, top, width, height), ctx.clip(), this.spectrum?.length && (ctx.beginPath(), ctx.moveTo(left, top + height), this.spectrum.forEach((level, i, values) => {
        let x = left + i / (values.length - 1) * width, y = top + height * (1 - level / 255 * 0.86);
        ctx.lineTo(x, y);
      }), ctx.lineTo(left + width, top + height), ctx.closePath(), ctx.fillStyle = this.accent, ctx.globalAlpha = 0.17, ctx.fill(), ctx.globalAlpha = 1), ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        let frequency = frequencyAt(i / points);
        if (frequency > effectiveFrequency(frequency, this.rate)) break;
        let x = left + i / points * width, y = this.y(this.curve[i]);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      if (ctx.strokeStyle = this.accent, ctx.lineWidth = this.compact ? 1.6 : 2, ctx.stroke(), this.compact) {
        ctx.fillStyle = this.accent;
        for (let hz of this.markers) {
          let position = clampUnit(frequencyPosition(hz)), gain = this.curve[Math.round(position * points)];
          ctx.beginPath(), ctx.arc(left + position * width, this.y(gain), 4.5, 0, 2 * Math.PI), ctx.fill();
        }
      }
      ctx.restore();
    }
  };

  // extension/src/eq-presets.ts
  var eqPresetsKey = "moodshiftEqPresets", maxPresets = 30;
  function readEqPresets(input) {
    if (!Array.isArray(input)) return [];
    let result = /* @__PURE__ */ new Map();
    for (let row of input.slice(0, maxPresets))
      if (!(typeof row?.id != "string" || !customEqPreset.test(row.id) || typeof row?.name != "string" || !row.name.trim() || row.name.length > 48))
        try {
          result.set(row.id, { id: row.id, name: row.name.trim(), bands: validateBands(row.bands) });
        } catch {
        }
    return [...result.values()];
  }
  async function loadEqPresets() {
    return readEqPresets((await chrome.storage.local.get(eqPresetsKey))[eqPresetsKey]);
  }
  async function saveEqPreset(name, bands) {
    let trimmed = name.trim();
    if (!trimmed || trimmed.length > 48) throw new Error("Enter a name between 1 and 48 characters.");
    let preset = { id: `eq:${crypto.randomUUID()}`, name: trimmed, bands: validateBands(bands) };
    return navigator.locks.request(eqPresetsKey, async () => {
      let presets2 = await loadEqPresets();
      if (presets2.some((row) => row.name.toLowerCase() === trimmed.toLowerCase())) throw new Error("An EQ preset already uses that name.");
      if (presets2.length >= maxPresets) throw new Error("Delete an EQ preset before saving another.");
      return await chrome.storage.local.set({ [eqPresetsKey]: [...presets2, preset] }), preset;
    });
  }
  async function deleteEqPreset(id) {
    await navigator.locks.request(eqPresetsKey, async () => {
      let presets2 = await loadEqPresets();
      await chrome.storage.local.set({ [eqPresetsKey]: presets2.filter((preset) => preset.id !== id) });
    });
  }

  // extension/src/eq-preset-controls.ts
  function mountEqPresetControls(root, client2, report2) {
    let select = root.querySelector("[data-eq-preset]"), form = root.querySelector("#eq-preset-form"), name = form?.querySelector("input"), remove2 = root.querySelector("#eq-preset-delete"), presets2 = [], busy = !1;
    function refreshSelection() {
      let { settings, ready } = client2.view, id = settings.eq.preset ?? "";
      select.value = [...select.options].some((option) => option.value === id) ? id : "", select.disabled = busy || !ready, remove2 && (remove2.hidden = !presets2.some((preset) => preset.id === select.value));
    }
    function drawPresets() {
      let custom = new Option("Custom curve", "");
      if (custom.disabled = !0, select.replaceChildren(custom, ...Object.entries(eqPresets).map(([id, { name: name2 }]) => new Option(name2, id))), presets2.length) {
        let saved = document.createElement("optgroup");
        saved.label = "Saved EQ presets";
        for (let preset of presets2) saved.append(new Option(preset.name, preset.id));
        select.append(saved);
      }
      refreshSelection();
    }
    async function run(work) {
      if (!busy) {
        busy = !0, refreshSelection();
        try {
          report2(await work());
        } catch (error) {
          report2(error instanceof Error ? error.message : "Couldn\u2019t update your EQ presets.");
        } finally {
          busy = !1, refreshSelection();
        }
      }
    }
    select.addEventListener("change", () => {
      let saved = presets2.find((preset) => preset.id === select.value);
      client2.edit({ kind: "eq-preset", preset: select.value, ...saved ? { bands: saved.bands } : {} });
    }), form?.addEventListener("submit", (event) => {
      event.preventDefault(), !(!client2.view.ready || !name) && run(async () => {
        let preset = await saveEqPreset(name.value, client2.view.settings.eq.bands);
        return name.value = "", presets2 = await loadEqPresets(), drawPresets(), `Saved ${preset.name}.`;
      });
    }), remove2?.addEventListener("click", () => {
      let id = select.value;
      presets2.some((preset) => preset.id === id) && run(async () => (await deleteEqPreset(id), client2.edit({ kind: "eq-forget", preset: id }), "EQ preset deleted."));
    }), chrome.storage.onChanged.addListener((changes, area) => {
      area !== "local" || !changes[eqPresetsKey] || (presets2 = readEqPresets(changes[eqPresetsKey].newValue), drawPresets());
    }), client2.subscribe(refreshSelection), drawPresets(), loadEqPresets().then((saved) => {
      presets2 = saved, drawPresets();
    }).catch(() => report2("Couldn\u2019t load your saved EQ presets."));
  }

  // extension/src/shared/messages.ts
  function toWorker(command) {
    return chrome.runtime.sendMessage({ ...command, target: "worker" });
  }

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
  function changeTuning(current, edit) {
    if (!edit || typeof edit != "object") throw new Error("Invalid pitch or EQ action.");
    if (edit.kind === "pitch") return { ...current, pitch: pitchSettings({ ...current.pitch, ...edit.patch }) };
    let eq = changeEq(current.eq, edit);
    return eq === current.eq ? current : { ...current, eq };
  }

  // extension/src/tuning-client.ts
  var sessionId = (status) => status.phase === "capturing" ? status.session.id : void 0;
  function mergeEdit(a, b) {
    if (a.kind === "pitch" && b.kind === "pitch") return { kind: "pitch", patch: { ...a.patch, ...b.patch } };
    if (a.kind === "eq-band" && b.kind === "eq-band" && a.id === b.id) return { ...b, patch: { ...a.patch, ...b.patch } };
  }
  var TuningClient = class {
    constructor(report2, editing = () => {
    }, previewLive = !1) {
      this.report = report2;
      this.editing = editing;
      this.previewLive = previewLive;
      this.listeners = /* @__PURE__ */ new Set();
      this.queue = [];
      this.current = { phase: "ready" };
      this.loaded = !1;
      this.request = 0;
    }
    get busy() {
      return !!(this.queue.length || this.inFlight);
    }
    get view() {
      let settings = this.current.tuning ?? defaultTuning(), source = sessionId(this.current);
      for (let pending of [this.inFlight, ...this.queue])
        if (!(!pending || pending.sessionId !== source))
          try {
            settings = changeTuning(settings, pending.action);
          } catch {
          }
      return { settings, status: this.current, ready: this.loaded && this.current.phase !== "starting" };
    }
    subscribe(listener) {
      this.listeners.add(listener), listener(this.view);
    }
    notify() {
      let view2 = this.view;
      for (let listener of this.listeners) listener(view2);
    }
    accept(status) {
      status.phase === "capturing" && this.current.phase === "capturing" && status.session.id === this.current.session.id && status.revision < this.current.revision || (this.current = status, this.loaded = !!status.tuning, this.notify());
    }
    async refresh() {
      let id = ++this.request;
      try {
        let reply = await toWorker({ type: "GET_STATUS" });
        id === this.request && reply.ok && this.accept(reply.status);
      } catch (error) {
        console.warn("musicmonkey tuning status unavailable", error), id === this.request && this.report("Couldn\u2019t load audio settings. Reopen musicmonkey to reconnect.");
      }
    }
    edit(action, scrub = !1) {
      if (!this.view.ready) return;
      try {
        changeTuning(this.view.settings, action);
      } catch (error) {
        this.report(error instanceof Error ? error.message : "Couldn\u2019t edit this setting.");
        return;
      }
      this.editing();
      let source = sessionId(this.current), tail = this.queue.at(-1), merged = tail && tail.sessionId === source ? mergeEdit(tail.action, action) : void 0;
      merged ? tail.action = merged : this.queue.push({ sessionId: source, action }), this.report(""), this.notify(), scrub ? this.timer ??= setTimeout(() => {
        this.timer = void 0, this.flush();
      }, 42) : (clearTimeout(this.timer), this.timer = void 0, this.flush());
    }
    async flush() {
      if (!this.inFlight)
        for (; this.queue.length && !this.timer; ) {
          let pending = this.queue.shift();
          if (pending.sessionId !== sessionId(this.current)) continue;
          this.inFlight = pending;
          let acknowledged;
          try {
            let reply = await toWorker({ type: "SET_TUNING", sessionId: pending.sessionId, edit: pending.action, previewLive: this.previewLive });
            if (!reply.ok) throw new Error(reply.message);
            acknowledged = reply.status;
          } catch (error) {
            console.warn("musicmonkey tuning edit failed", error), this.report("Couldn\u2019t update this audio setting. Please try again.");
          } finally {
            this.inFlight = void 0;
          }
          acknowledged && pending.sessionId === sessionId(this.current) ? this.accept(acknowledged) : (this.notify(), this.refresh());
        }
    }
  };

  // extension/src/domain.ts
  var find = (selector) => document.querySelector(selector), report = (message) => {
    find("#domain-status").textContent = message;
  }, client = new TuningClient(report, void 0, !0), plot = find("#domain-plot"), points2 = find("#domain-points"), chart = new EqChart(find("#domain-canvas"), !1, positionPoints), picker = find("#domain-band"), enabled = find("#domain-enabled"), remove = find("#point-delete"), add = find("#point-add"), inputs = { frequency: find("#point-frequency"), gain: find("#point-gain"), q: find("#point-q") }, knobs = /* @__PURE__ */ new Map(), reducedMotion = matchMedia("(prefers-reduced-motion: reduce)"), view = client.view, selected = defaultBands[0].id, drag, spectrum;
  function positionPoints() {
    for (let band of view.settings.eq.bands) {
      let button = knobs.get(band.id);
      if (!button) continue;
      let { x, y } = chart.position(band);
      button.style.left = `${x}px`, button.style.top = `${y}px`;
    }
  }
  function selectPoint(id) {
    selected !== id && (selected = id, renderPointFields(!0));
  }
  function renderPointFields(force = !1) {
    let bands = view.settings.eq.bands, band = bands.find((point) => point.id === selected) ?? bands[0];
    selected = band.id, picker.value = selected;
    for (let key of ["frequency", "gain", "q"])
      (force || document.activeElement !== inputs[key]) && (inputs[key].value = String(band[key]));
    for (let [id, button] of knobs) button.setAttribute("aria-pressed", String(id === selected));
    remove.disabled = isDefaultBand(selected), add.disabled = bands.length >= defaultBands.length + customBandLimit;
  }
  function syncSpectrum() {
    if (!(view.status.phase === "capturing" && !document.hidden && !reducedMotion.matches)) {
      let previous = spectrum;
      spectrum = void 0, previous?.disconnect(), chart.setSpectrum();
      return;
    }
    if (spectrum) return;
    let port = chrome.runtime.connect({ name: eqSpectrumPort });
    spectrum = port, port.onMessage.addListener((message) => {
      spectrum !== port || !Array.isArray(message) || message.length !== spectrumSize || chart.setSpectrum(message);
    }), port.onDisconnect.addListener(() => {
      chrome.runtime.lastError, spectrum === port && (spectrum = void 0, chart.setSpectrum());
    });
  }
  function createPoint(id) {
    let button = document.createElement("button");
    return button.type = "button", button.className = "eq-point", button.dataset.eqPoint = id, button.addEventListener("click", () => selectPoint(id)), button.addEventListener("focus", () => selectPoint(id)), button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      let band = view.settings.eq.bands.find((band2) => band2.id === id);
      if (!band) return;
      event.preventDefault();
      let patch = event.key === "ArrowUp" || event.key === "ArrowDown" ? { gain: band.gain + (event.key === "ArrowUp" ? 0.5 : -0.5) } : { frequency: band.frequency * (event.key === "ArrowRight" ? 1.06 : 1 / 1.06) };
      client.edit({ kind: "eq-band", id, patch });
    }), points2.append(button), knobs.set(id, button), button;
  }
  function render(next) {
    view = next;
    let { eq } = next.settings, capture = next.status.phase === "capturing" ? next.status : void 0;
    find("#domain-source").textContent = capture?.session.title ?? "Start capture to hear your EQ", find("#domain-toolbar").disabled = !next.ready, find("#point-controls").disabled = !next.ready, enabled.checked = eq.enabled, chart.setEq(eq, capture?.audioTiming?.sampleRate);
    let trim = find("#eq-trim");
    trim.hidden = chart.trimDb >= -0.05, trim.textContent = `Automatic headroom ${chart.trimDb.toFixed(1)} dB`;
    for (let [id, button] of knobs)
      eq.bands.some((band) => band.id === id) || (button.remove(), knobs.delete(id));
    let custom = 0, options = [];
    for (let band of eq.bands) {
      let name = defaultBands.find((entry) => entry.id === band.id)?.name ?? `Custom ${++custom}`;
      options.push(new Option(`${name} \xB7 ${band.frequency} Hz`, band.id));
      let button = knobs.get(band.id) ?? createPoint(band.id);
      button.disabled = !next.ready, button.setAttribute("aria-label", `${name}, ${band.frequency} Hz, ${gainLabel(band.gain)} dB, Q ${band.q}`), button.title = `${name} \xB7 ${band.frequency} Hz \xB7 ${gainLabel(band.gain)} dB`;
    }
    (options.length !== picker.options.length || options.some((option, i) => option.text !== picker.options[i]?.text || option.value !== picker.options[i]?.value)) && picker.replaceChildren(...options), renderPointFields(), positionPoints(), syncSpectrum();
  }
  function addPoint(frequency, gain) {
    if (add.disabled) {
      report(`You can add up to ${customBandLimit} custom points.`);
      return;
    }
    let point = { id: `point:${crypto.randomUUID()}`, frequency, gain, q: 1 };
    return client.edit({ kind: "eq-add", point }), selectPoint(point.id), point.id;
  }
  plot.addEventListener("pointerdown", (event) => {
    if (drag || event.button !== 0 || !view.ready) return;
    let button = event.target.closest("[data-eq-point]"), id = button?.dataset.eqPoint;
    if (!id) {
      let value = chart.editAt(event.clientX, event.clientY, !1);
      if (!value || (id = addPoint(value.frequency, value.gain), !id)) return;
    }
    selectPoint(id);
    let rect = button?.getBoundingClientRect();
    drag = {
      pointer: event.pointerId,
      point: id,
      xOffset: rect ? event.clientX - rect.x - rect.width / 2 : 0,
      yOffset: rect ? event.clientY - rect.y - rect.height / 2 : 0
    }, plot.setPointerCapture(event.pointerId), knobs.get(id)?.focus({ preventScroll: !0 }), event.preventDefault();
  });
  plot.addEventListener("pointermove", (event) => {
    drag?.pointer !== event.pointerId || !view.settings.eq.bands.some((band) => band.id === drag?.point) || (drag.last = chart.editAt(event.clientX - drag.xOffset, event.clientY - drag.yOffset), drag.last && client.edit({ kind: "eq-band", id: drag.point, patch: drag.last }, !0));
  });
  for (let name of ["pointerup", "pointercancel", "lostpointercapture"])
    plot.addEventListener(name, (event) => {
      if (drag?.pointer !== event.pointerId) return;
      let { last, point } = drag;
      drag = void 0, last && view.settings.eq.bands.some((band) => band.id === point) && client.edit({ kind: "eq-band", id: point, patch: last });
    });
  for (let [property, input] of Object.entries(inputs))
    input.addEventListener("change", () => {
      Number.isFinite(input.valueAsNumber) && client.edit({ kind: "eq-band", id: selected, patch: { [property]: input.valueAsNumber } }), renderPointFields(!0);
    });
  picker.addEventListener("change", () => selectPoint(picker.value));
  remove.addEventListener("click", () => client.edit({ kind: "eq-remove", id: selected }));
  add.addEventListener("click", () => {
    let id = addPoint(Math.round(Math.sqrt(eqRange.minHz * eqRange.maxHz)), 0);
    id && knobs.get(id)?.focus({ preventScroll: !0 });
  });
  enabled.addEventListener("change", () => client.edit({ kind: "eq-enabled", enabled: enabled.checked }));
  find("#domain-reset").addEventListener("click", () => client.edit({ kind: "eq-reset" }));
  find("#domain-close").addEventListener("click", () => window.close());
  document.addEventListener("visibilitychange", syncSpectrum);
  reducedMotion.addEventListener("change", syncSpectrum);
  window.addEventListener("pagehide", () => spectrum?.disconnect());
  chrome.runtime.onMessage.addListener((message) => {
    message.target === "panel" && message.type === "STATUS_CHANGED" && client.refresh();
  });
  mountEqPresetControls(document.body, client, report);
  client.subscribe(render);
  client.refresh();
})();
