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
  function clampEffects(input) {
    let patch = clampPatch(input);
    if (Object.keys(patch).length !== effectKeys.length) throw new Error("Expected all effect parameters.");
    return applyPatch(neutralEffects, patch);
  }
  var presets = {
    Dreamy: Object.freeze({ ...neutralEffects, reverbMix: 0.33, trebleDb: -2 }),
    Warm: Object.freeze({ ...neutralEffects, bassDb: 2, trebleDb: -3 }),
    Underwater: Object.freeze({ ...neutralEffects, lowpassHz: 1e3 }),
    "Bass Boost": Object.freeze({ ...neutralEffects, bassDb: 5 }),
    "Clear Voice": Object.freeze({ ...neutralEffects, highpassHz: 100, bassDb: -2, trebleDb: 2 })
  };

  var youtubePlaybackPort = "moodshift-youtube-playback";
  // extension/src/media-session-bridge.ts
  function installMediaSessionBridge() {
    let page = window;
    page.moodshiftMediaSessionBridge || (page.moodshiftMediaSessionBridge = !0, window.addEventListener("moodshift:read-media-session", () => {
      let session = navigator.mediaSession, data = session?.metadata;
      window.dispatchEvent(new CustomEvent("moodshift:media-session", { detail: JSON.stringify({
        title: data?.title.slice(0, 250) ?? "",
        artist: data?.artist.slice(0, 250) ?? "",
        album: data?.album.slice(0, 200),
        state: session?.playbackState
      }) }));
    }));
  }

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

  // extension/src/shared/messages.ts
  var meterChannel = "moodshift-meter";
  function toWorker(command2) {
    return chrome.runtime.sendMessage({ ...command2, target: "worker" });
  }
  var visualMeterPort = "moodshift-visual-meter";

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
  function defaultTuning() {
    return { pitch: { ...defaultPitch }, eq: defaultEqualizer() };
  }
  function validateTuning(input) {
    let value = input;
    if (!value) throw new Error("Invalid pitch and EQ settings.");
    return { pitch: pitchSettings(value.pitch), eq: validateEq(value.eq) };
  }
  function changeTuning(current, edit) {
    if (!edit || typeof edit != "object") throw new Error("Invalid pitch or EQ action.");
    if (edit.kind === "pitch") return { ...current, pitch: pitchSettings({ ...current.pitch, ...edit.patch }) };
    let eq = changeEq(current.eq, edit);
    return eq === current.eq ? current : { ...current, eq };
  }

  // extension/src/saved-presets.ts
  var savedPresetsKey = "moodshiftSavedPresets";
  function details(name, description) {
    let trimmed = name.trim(), note = description?.trim();
    if (!trimmed || trimmed.length > 64 || (note?.length ?? 0) > 200)
      throw new Error("Enter a name up to 64 characters and an optional description up to 200.");
    return { name: trimmed, description: note || void 0 };
  }
  function validDate(value) {
    return typeof value == "string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  }
  function validatePreset(value) {
    let preset = value;
    if (preset?.schemaVersion !== 1 || typeof preset.id != "string" || !/^[0-9a-f-]{36}$/i.test(preset.id) || !validDate(preset.createdAt) || !validDate(preset.updatedAt) || preset.updatedAt < preset.createdAt || typeof preset.name != "string" || preset.description !== void 0 && typeof preset.description != "string" || preset.monitor !== "original" && preset.monitor !== "modified")
      throw new Error("This preset uses an invalid or unsupported format.");
    return {
      schemaVersion: 1,
      id: preset.id,
      createdAt: preset.createdAt,
      updatedAt: preset.updatedAt,
      ...details(preset.name, preset.description),
      audioSettings: clampEffects(preset.audioSettings),
      monitor: preset.monitor,
      ...preset.reverb === void 0 ? {} : { reverb: validateReverb(preset.reverb) },
      ...preset.tuning === void 0 ? {} : { tuning: validateTuning(preset.tuning) }
    };
  }
  function storedPreset(value) {
    try {
      return validatePreset(value);
    } catch {
      return;
    }
  }
  function snapshot(capture) {
    let reverb2 = capture.reverb;
    return {
      audioSettings: capture.effects,
      monitor: capture.monitor,
      ...capture.tuning ? { tuning: capture.tuning } : {},
      ...reverb2 ? { reverb: { preset: reverb2.preset, duration: reverb2.duration, lastAmount: reverb2.lastAmount } } : {}
    };
  }
  async function read() {
    let data = (await chrome.storage.local.get(savedPresetsKey))[savedPresetsKey];
    if (data === void 0) return [];
    if (!Array.isArray(data)) throw new Error("Saved presets could not be read.");
    return data;
  }
  async function listPresets() {
    let rows = await read(), presets2 = rows.map(storedPreset).filter((preset) => preset !== void 0);
    return { presets: presets2, skipped: rows.length - presets2.length };
  }
  async function editPreset(edit) {
    return navigator.locks.request(savedPresetsKey, async () => {
      let rows = await read(), existing = rows.map(storedPreset), index = edit.type === "save" ? rows.length : existing.findIndex((preset2) => preset2?.id === edit.id);
      if (index < 0) throw new Error("This preset is no longer available.");
      if (edit.type === "delete") {
        rows.splice(index, 1), await chrome.storage.local.set({ [savedPresetsKey]: rows });
        return;
      }
      let updatedAt = (/* @__PURE__ */ new Date()).toISOString(), saved = existing[index], preset = validatePreset(edit.type === "save" ? {
        ...snapshot(edit.capture),
        ...details(edit.name, edit.description),
        id: crypto.randomUUID(),
        createdAt: updatedAt,
        updatedAt,
        schemaVersion: 1
      } : {
        ...saved,
        updatedAt: saved && saved.updatedAt > updatedAt ? saved.updatedAt : updatedAt,
        ...edit.type === "rename" ? details(edit.name, edit.description) : snapshot(edit.capture)
      });
      if (existing.some((row) => row && row.id !== preset.id && row.name.toLowerCase() === preset.name.toLowerCase()))
        throw new Error("A preset already uses this name. Choose another name or update that preset.");
      return rows[index] = preset, await chrome.storage.local.set({ [savedPresetsKey]: rows }), preset.id;
    });
  }
  async function applySavedPreset(input, capture, current, send = toWorker) {
    let preset = validatePreset(input), sessionId2 = capture.session.id, assertCurrent = () => {
      if (!current()) throw new Error("Preset application was superseded.");
    }, requireCapture = (reply) => {
      if (assertCurrent(), !reply.ok)
        throw console.warn("musicmonkey could not restore saved audio settings", reply.message), new Error("Couldn\u2019t apply this preset. Check the playing tab and try again.");
      if (reply.status.phase !== "capturing" || reply.status.session.id !== sessionId2)
        throw new Error("The selected tab changed during preset application.");
      return reply.status;
    }, status2 = requireCapture(await send({
      type: "APPLY_EFFECTS",
      sessionId: sessionId2,
      patch: preset.audioSettings,
      baseRevision: capture.revision,
      ...preset.reverb ? { reverb: preset.reverb } : {},
      ...preset.tuning ? { tuning: preset.tuning } : {}
    })), matches = () => effectKeys.every((key) => status2.effects[key] === preset.audioSettings[key]) && (!preset.tuning || JSON.stringify(status2.tuning) === JSON.stringify(preset.tuning)) && (!preset.reverb || status2.reverb && status2.reverb.preset === preset.reverb.preset && status2.reverb.duration === preset.reverb.duration && status2.reverb.lastAmount === preset.reverb.lastAmount);
    if (!matches()) throw new Error("Audio settings changed during preset application.");
    if (status2.monitor !== preset.monitor && (status2 = requireCapture(await send({ type: "SET_MONITOR", sessionId: sessionId2, monitor: preset.monitor, baseRevision: status2.revision }))), !matches() || status2.monitor !== preset.monitor) throw new Error("Audio settings changed during preset application.");
    return { status: status2 };
  }

  function mountPlaybackInfo() {
    let source, connection, connecting, reconnectTimer, reconnectAttempts = 0;
    function receive(id, update) {
      if (source?.id === id) nowPlaying.setPlayback(update);
    }
    async function connect() {
      if (!source || connection || connecting) return;
      clearTimeout(reconnectTimer);
      let { id, tabId } = source, attempt = connecting = /* @__PURE__ */ Symbol(), target = { tabId, frameIds: [0] };
      if (await Promise.allSettled([
        chrome.scripting.executeScript({ target, func: installMediaSessionBridge, world: "MAIN" }),
        chrome.scripting.executeScript({ target, files: ["youtube-playback.js"] })
      ]), connecting !== attempt || source?.id !== id) return;
      connecting = void 0;
      let port = chrome.tabs.connect(tabId, { name: youtubePlaybackPort, frameId: 0 });
      connection = port, port.onMessage.addListener((update) => {
        connection === port && (reconnectAttempts = 0, receive(id, update));
      }), port.onDisconnect.addListener(() => {
        let failed = chrome.runtime.lastError;
        connection === port && (connection = void 0, receive(id, null), failed && reconnectAttempts++ < 3 ? reconnectTimer = setTimeout(() => {
          connect();
        }, 400 * reconnectAttempts) : undefined);
      });
    }
    chrome.tabs.onUpdated.addListener((tabId, change) => {
      if (tabId === source?.tabId) {
        if (change.status === "loading") {
          clearTimeout(reconnectTimer);
          let previous = connection;
          connection = void 0, connecting = void 0, reconnectAttempts = 0, previous?.disconnect(), receive(source.id, null);
        }
        change.status === "complete" && (reconnectAttempts = 0, connect());
      }
    });
    return {
      setSource(next) {
        if (next?.id === source?.id) return;
        const previous = connection;
        source = next;
        connecting = connection = undefined;
        clearTimeout(reconnectTimer);
        reconnectAttempts = 0;
        previous?.disconnect();
        nowPlaying.setPlayback(null);
        connect();
      }
    };
  }

  // extension/src/saved-presets-panel.ts
  function mountSavedPresets(root, readCapture2, restore) {
    let query = (selector) => root.querySelector(selector), select = query("#saved-preset-list"), name = query("#saved-preset-name"), description = query("#saved-preset-description"), save = query("#saved-preset-save"), apply = query("#saved-preset-apply"), rename = query("#saved-preset-rename"), update = query("#saved-preset-update"), remove = query("#saved-preset-delete"), status2 = query("#saved-preset-status"), notice = query("#saved-preset-notice"), presets2 = [], captureReady = !1, busy = !1, needsReload = !1, reloadId = 0;
    function controls() {
      let exists = presets2.some((preset) => preset.id === select.value);
      select.disabled = busy, name.disabled = busy, description.disabled = busy, save.disabled = busy || !captureReady || !name.value.trim(), apply.disabled = busy || !captureReady || !exists, update.disabled = busy || !captureReady || !exists, rename.disabled = busy || !exists || !name.value.trim(), remove.disabled = busy || !exists;
    }
    function fillName() {
      let preset = presets2.find((item) => item.id === select.value);
      name.value = preset?.name ?? "", description.value = preset?.description ?? "", controls();
    }
    async function reload(preferred = select.value) {
      let id = ++reloadId, result = await listPresets();
      id === reloadId && (presets2 = result.presets, select.replaceChildren(
        new Option(presets2.length ? "Select a saved preset" : "No saved presets", ""),
        ...presets2.map((preset) => new Option(preset.name, preset.id))
      ), select.value = presets2.some((preset) => preset.id === preferred) ? preferred : "", notice.textContent = result.skipped ? "Some stored presets use an invalid or unsupported format." : "", controls());
    }
    async function run(work) {
      if (!busy) {
        busy = !0, status2.textContent = "", controls();
        try {
          status2.textContent = await work();
        } catch (error) {
          status2.textContent = error instanceof Error ? error.message : "Could not access saved presets.";
        } finally {
          busy = !1, controls(), needsReload && (needsReload = !1, refresh2());
        }
      }
    }
    select.addEventListener("change", () => {
      fillName(), status2.textContent = "";
    }), name.addEventListener("input", controls), save.addEventListener("click", () => {
      run(async () => {
        let id = await editPreset({ type: "save", name: name.value, description: description.value, capture: await readCapture2() });
        return await reload(id), fillName(), "Preset saved.";
      });
    }), rename.addEventListener("click", () => {
      run(async () => {
        let id = await editPreset({ type: "rename", id: select.value, name: name.value, description: description.value });
        return await reload(id), fillName(), "Preset details saved.";
      });
    }), update.addEventListener("click", () => {
      run(async () => (await editPreset({ type: "update", id: select.value, capture: await readCapture2() }), await reload(), "Preset audio settings updated."));
    }), remove.addEventListener("click", () => {
      run(async () => {
        let target = presets2.find((preset) => preset.id === select.value);
        return !target || !window.confirm("Delete \u201C" + target.name + "\u201D?") ? "Delete canceled." : (await editPreset({ type: "delete", id: target.id }), await reload(""), fillName(), "Preset deleted.");
      });
    }), apply.addEventListener("click", () => {
      run(async () => {
        let { presets: current } = await listPresets(), preset = current.find((item) => item.id === select.value);
        if (!preset) throw new Error("This preset is no longer available.");
        return status2.textContent = "Applying preset\u2026", restore(preset);
      });
    });
    let refresh2 = () => {
      reload().catch(() => {
        notice.textContent = "Could not read saved presets.";
      });
    };
    return chrome.storage.onChanged.addListener((changes, area) => {
      area !== "local" || !changes[savedPresetsKey] || (busy ? needsReload = !0 : refresh2());
    }), refresh2(), {
      setCaptureReady(ready) {
        captureReady = ready, controls();
      }
    };
  }

  // extension/src/panel-tabs.ts
  var pageKey = "moodshiftPanelPage", effectKey = "moodshiftShapeEffect";
  function tabs(root, change, beforeChange) {
    let buttons = [...root.querySelectorAll('[role="tab"]')];
    function select(id, focus = !1) {
      let active = buttons.find((button) => button.getAttribute("aria-controls") === id) ?? buttons[0], target = active.getAttribute("aria-controls");
      beforeChange?.(target);
      for (let button of buttons) {
        let chosen = button === active;
        button.setAttribute("aria-selected", String(chosen)), button.tabIndex = chosen ? 0 : -1, document.getElementById(button.getAttribute("aria-controls")).hidden = !chosen;
      }
      focus && active.focus(), change(target);
    }
    return buttons.forEach((button, index) => {
      let id = button.getAttribute("aria-controls");
      button.addEventListener("click", () => select(id)), button.addEventListener("keydown", (event) => {
        let last = buttons.length - 1, next = { ArrowLeft: (index + last) % buttons.length, ArrowRight: (index + 1) % buttons.length, Home: 0, End: last }[event.key];
        next !== void 0 && (event.preventDefault(), select(buttons[next].getAttribute("aria-controls"), !0));
      });
    }), { select };
  }
  function mountPanelTabs(onView) {
    let scroll = document.querySelector(".page-scroll"), scrollPositions = /* @__PURE__ */ new Map(), page = "page-listen", effect = "shape-tone", heroControls = [
      { node: document.getElementById("settings-pitch"), home: document.getElementById("home-pitch"), effects: document.getElementById("effect-content-pitch") },
      { node: document.getElementById("settings-reverb"), home: document.getElementById("home-reverb"), effects: document.getElementById("effect-content-space") }
    ];
    function placeHeroControls(showEffects) {
      for (let { node, home, effects } of heroControls) {
        let target = showEffects ? effects : home;
        node.parentElement !== target && target.prepend(node);
      }
    }
    let primary = tabs(document.querySelector("#primary-nav"), (id) => {
      let changed = id !== page;
      page = id, placeHeroControls(id === "page-shape"), changed && (scroll.scrollTop = scrollPositions.get(id) ?? 0), localStorage.setItem(pageKey, id), onView?.(id === "page-listen");
    }, (id) => {
      id !== page && scrollPositions.set(page, scroll.scrollTop);
    }), shape = tabs(document.querySelector("#effect-tabs"), (id) => {
      id !== effect && page === "page-shape" && (scroll.scrollTop = 0), effect = id, localStorage.setItem(effectKey, id);
    }), dialog = document.querySelector("#settings-dialog");
    document.querySelector("#open-settings").addEventListener("click", () => dialog.showModal()), dialog.addEventListener("click", (event) => {
      event.target === dialog && dialog.close();
    }), document.querySelector("#stop").addEventListener("click", () => dialog.close()), shape.select(localStorage.getItem(effectKey) ?? "shape-tone"), primary.select(localStorage.getItem(pageKey) ?? "page-listen");
    function openEffect(name, target) {
      primary.select("page-shape"), shape.select("shape-" + name);
      let control = target ? document.getElementById(target) : void 0;
      if (control) {
        let section = control.closest("details");
        section && (section.open = !0), control.scrollIntoView({ block: "nearest" }), control.focus({ preventScroll: !0 });
      } else document.getElementById("effect-tab-" + name)?.focus();
    }
    for (let button of document.querySelectorAll("[data-open-effect]"))
      button.addEventListener("click", () => openEffect(button.dataset.openEffect));
    return { openEffect };
  }

  // extension/src/range-control.ts
  function rangeFill(value, min, max) {
    return !Number.isFinite(value) || !Number.isFinite(max - min) || max <= min ? 0 : Math.max(0, Math.min(100, (value - min) / (max - min) * 100));
  }
  function paintRange(input) {
    input.style.setProperty("--fill", `${rangeFill(input.valueAsNumber, Number(input.min), Number(input.max))}%`);
  }

  // extension/src/reverb-panel.ts
  function mountReverb(root, change, editing) {
    let controls = root.querySelector("fieldset"), enabled = root.querySelector("#reverb-enabled"), preset = root.querySelector("#reverb-preset"), amount = root.querySelector("#effect-reverbMix"), duration = root.querySelector("#reverb-duration"), amountLabel = root.querySelector("#reverb-amount-value"), durationLabel = root.querySelector("#reverb-duration-value"), notice = root.querySelector("[role=status]"), durationEditing = !1, sessionId2;
    amount.max = String(effectSpecs.reverbMix.max), duration.min = String(reverbDuration.min), duration.max = String(reverbDuration.max), duration.step = String(reverbDuration.step);
    for (let [key, definition] of Object.entries(reverbPresets)) preset.add(new Option(definition.label.replace(/^[^\p{L}]+/u, ""), key));
    return enabled.addEventListener("change", () => {
      editing(), change({ enabled: enabled.checked });
    }), preset.addEventListener("change", () => {
      editing(), change({ preset: preset.value });
    }), amount.addEventListener("input", () => {
      editing(), paintRange(amount), amountLabel.value = `${Math.round(amount.valueAsNumber * 100)}%`, change({ amount: amount.valueAsNumber });
    }), duration.addEventListener("input", () => {
      editing(), durationEditing = !0, paintRange(duration), durationLabel.value = `${duration.valueAsNumber.toFixed(1)} s`;
    }), duration.addEventListener("change", () => {
      editing(), durationEditing = !1, change({ duration: duration.valueAsNumber });
    }), {
      render(status2, ready) {
        controls.disabled = !ready;
        let capture = status2.phase === "capturing" ? status2 : void 0;
        capture?.session.id !== sessionId2 && (durationEditing = !1, sessionId2 = capture?.session.id);
        let settings = capture?.reverb ?? defaultReverb, mix = capture?.effects.reverbMix ?? 0;
        enabled.checked = mix > 0, preset.value = settings.preset, amount.value = String(mix), amountLabel.value = `${Math.round(mix * 100)}%`, durationEditing || (duration.value = String(settings.duration), durationLabel.value = `${settings.duration.toFixed(1)} s`), paintRange(amount), paintRange(duration);
        let speed = capture?.reverb?.speed;
        notice.textContent = mix > 0 && capture?.monitor === "original" ? "Reverb bypassed in Original." : mix > 0 && settings.preset === "slowed" ? speed?.state === "active" ? `Playback slowed to ${Number(speed.rate.toFixed(2))}\xD7` : speed?.message ?? "Reverb active. Playback slowing is unavailable." : "";
      }
    };
  }

  // extension/src/shared/types.ts
  var silentFeatures = Object.freeze({
    rms: 0,
    bassEnergy: 0,
    midEnergy: 0,
    trebleEnergy: 0,
    brightness: 0,
    isSilent: !0
  });

  // extension/src/shared/track.ts
  var platforms = { youtube: "YouTube", spotify: "Spotify", soundcloud: "SoundCloud", tab: "Browser audio" };
  function trackTitle(title, platform) {
    let suffix = ` - ${platforms[platform]}`;
    return title.endsWith(suffix) && title.slice(0, -suffix.length).trim() || title;
  }

  // extension/src/now-playing.ts
  var marks = {
    youtube: '<rect x="2" y="5" width="20" height="14" rx="4" fill="currentColor"/><path d="m10 9 6 3-6 3z" fill="var(--panel)"/>',
    spotify: '<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M6 9c4-1 8-.6 12 1.5M7 12.5c3.5-.7 6.5-.4 10 1M8 16c3-.6 5-.3 7 .7" fill="none" stroke="var(--panel)" stroke-width="1.5" stroke-linecap="round"/>',
    soundcloud: '<path d="M10 17V8a5.5 5.5 0 0 1 9 3.5 2.8 2.8 0 1 1 1 5.5z" fill="currentColor"/><path d="M2 14v2m3-4v5m3-7v7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    tab: '<path d="M9 17V6l10-2v11M9 9l10-2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><ellipse cx="6" cy="17" rx="3.5" ry="2.5" fill="currentColor"/><ellipse cx="16" cy="15" rx="3.5" ry="2.5" fill="currentColor"/>'
  };
  function mountNowPlaying() {
    let title = document.querySelector("#status"), artist = document.querySelector("#track-artist"), source = document.querySelector("#track-platform"), artwork = document.querySelector("#song-artwork"), frame = document.querySelector("#track-art"), icon = document.querySelector("#platform-icon"), status2 = { phase: "ready" }, playback2 = null, imageUrl, platform;
    artwork.addEventListener("load", () => {
      artwork.hidden = !imageUrl || artwork.currentSrc !== imageUrl;
    }), artwork.addEventListener("error", () => {
      artwork.hidden = !0;
    });
    function render2() {
      let session = status2.phase === "capturing" ? status2.session : void 0, current = session?.platform ?? "tab";
      frame.parentElement.dataset.phase = status2.phase, current !== platform && (platform = current, frame.dataset.platform = current, icon.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20">${marks.tab}</svg>`);
      let song = session && !playback2?.ad ? playback2?.song : void 0, nextImage = void 0;
      nextImage !== imageUrl && (imageUrl = nextImage, artwork.hidden = !0, nextImage ? artwork.src = nextImage : artwork.removeAttribute("src"));
      let setText = (element, value) => {
        element.textContent !== value && (element.textContent = value);
      };
      setText(source, session && current !== "tab" ? `Browser audio \xB7 ${platforms[current]}` : "Browser audio"), setText(title, session ? song?.title || trackTitle(session.title, current) : status2.phase === "starting" ? "Connecting to this tab\u2026" : status2.phase === "error" ? "Couldn\u2019t connect to this tab" : "Choose a playing tab"), setText(artist, session ? song?.artist ?? "" : status2.phase === "error" ? status2.message : status2.phase === "starting" ? status2.source.title : "Click the musicmonkey icon on the tab."), title.title = title.textContent ?? "", artist.title = artist.textContent ?? "", artist.hidden = !artist.textContent;
    }
    return {
      setStatus(next) {
        let previous = status2.phase === "capturing" ? status2.session : void 0, session = next.phase === "capturing" ? next.session : void 0;
        (previous?.id !== session?.id || previous?.title !== session?.title || previous?.platform !== session?.platform) && (playback2 = null), status2 = next, render2();
      },
      setPlayback(next) {
        playback2 = next, render2();
      }
    };
  }

  // extension/src/tuning-client.ts
  var sessionId = (status2) => status2.phase === "capturing" ? status2.session.id : void 0;
  function mergeEdit(a, b) {
    if (a.kind === "pitch" && b.kind === "pitch") return { kind: "pitch", patch: { ...a.patch, ...b.patch } };
    if (a.kind === "eq-band" && b.kind === "eq-band" && a.id === b.id) return { ...b, patch: { ...a.patch, ...b.patch } };
  }
  var TuningClient = class {
    constructor(report, editing = () => {
    }, previewLive = !1) {
      this.report = report;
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
      let view = this.view;
      for (let listener of this.listeners) listener(view);
    }
    accept(status2) {
      status2.phase === "capturing" && this.current.phase === "capturing" && status2.session.id === this.current.session.id && status2.revision < this.current.revision || (this.current = status2, this.loaded = !!status2.tuning, this.notify());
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

  // extension/src/shared/eq-response.ts
  var logSpan = Math.log(eqRange.maxHz / eqRange.minHz), frequencyAt = (position) => eqRange.minHz * Math.exp(position * logSpan), frequencyPosition = (frequency) => Math.log(frequency / eqRange.minHz) / logSpan, effectiveFrequency = (frequency, rate) => Math.min(frequency, rate * 0.499);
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

  // extension/src/eq-preset-controls.ts
  function mountEqPresetControls(root, client, report) {
    let select = root.querySelector("[data-eq-preset]"), form = root.querySelector("#eq-preset-form"), name = form?.querySelector("input"), remove = root.querySelector("#eq-preset-delete"), presets2 = [], busy = !1;
    function refreshSelection() {
      let { settings, ready } = client.view, id = settings.eq.preset ?? "";
      select.value = [...select.options].some((option) => option.value === id) ? id : "", select.disabled = busy || !ready, remove && (remove.hidden = !presets2.some((preset) => preset.id === select.value));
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
          report(await work());
        } catch (error) {
          report(error instanceof Error ? error.message : "Couldn\u2019t update your EQ presets.");
        } finally {
          busy = !1, refreshSelection();
        }
      }
    }
    select.addEventListener("change", () => {
      let saved = presets2.find((preset) => preset.id === select.value);
      client.edit({ kind: "eq-preset", preset: select.value, ...saved ? { bands: saved.bands } : {} });
    }), form?.addEventListener("submit", (event) => {
      event.preventDefault(), !(!client.view.ready || !name) && run(async () => {
        let preset = await saveEqPreset(name.value, client.view.settings.eq.bands);
        return name.value = "", presets2 = await loadEqPresets(), drawPresets(), `Saved ${preset.name}.`;
      });
    }), remove?.addEventListener("click", () => {
      let id = select.value;
      presets2.some((preset) => preset.id === id) && run(async () => (await deleteEqPreset(id), client.edit({ kind: "eq-forget", preset: id }), "EQ preset deleted."));
    }), chrome.storage.onChanged.addListener((changes, area) => {
      area !== "local" || !changes[eqPresetsKey] || (presets2 = readEqPresets(changes[eqPresetsKey].newValue), drawPresets());
    }), client.subscribe(refreshSelection), drawPresets(), loadEqPresets().then((saved) => {
      presets2 = saved, drawPresets();
    }).catch(() => report("Couldn\u2019t load your saved EQ presets."));
  }

  // extension/src/tuning-panel.ts
  function mountPitch(root, client) {
    let enabled = root.querySelector("#pitch-enabled"), slider = root.querySelector("#pitch-value"), value = root.querySelector("#pitch-readout"), reset = document.querySelector("#pitch-reset"), notice = root.querySelector("#pitch-status"), controls = root.querySelector("fieldset");
    slider.min = String(pitchRange.min), slider.max = String(pitchRange.max), slider.step = String(pitchRange.step), enabled.addEventListener("change", () => client.edit({ kind: "pitch", patch: { enabled: enabled.checked } })), slider.addEventListener("input", () => {
      if (slider.valueAsNumber === 0) {
        paintRange(slider), value.value = "0 st", slider.setAttribute("aria-valuetext", "0 semitones");
        return;
      }
      client.edit({ kind: "pitch", patch: { enabled: !0, semitones: slider.valueAsNumber } }, !0);
    }), slider.addEventListener("change", () => client.edit({ kind: "pitch", patch: { enabled: !0, semitones: slider.valueAsNumber } })), reset.addEventListener("click", () => client.edit({ kind: "pitch", patch: { semitones: 0 } })), client.subscribe(({ settings, status: status2, ready }) => {
      let { pitch } = settings, playback2 = status2.phase === "capturing" ? status2.audioTiming?.pitch : void 0;
      controls.disabled = !ready, enabled.checked = pitch.enabled, slider.value = String(pitch.semitones), value.value = `${gainLabel(pitch.semitones)} st`, slider.setAttribute("aria-valuetext", `${gainLabel(pitch.semitones)} semitones`), reset.disabled = !ready || pitch.semitones === 0, paintRange(slider);
      let text = "";
      switch (playback2?.phase) {
        case "starting":
          text = "Starting pitch control\u2026";
          break;
        case "unavailable":
          text = "Pitch could not start. Turn it off and on to try again.";
          break;
      }
      status2.phase === "capturing" && status2.monitor === "original" && pitch.enabled && pitch.semitones !== 0 && (text = "Pitch bypassed in Original."), notice.textContent !== text && (notice.textContent = text);
    });
  }
  function mountCompactEq(root, client, report) {
    let graph = new EqChart(root.querySelector("canvas"), !0), enabled = root.querySelector("#eq-enabled"), reset = root.querySelector("#eq-reset"), controls = root.querySelector('fieldset[aria-label="Six band equalizer"]'), bands = root.querySelector("#eq-bands"), graphButton = root.querySelector("#open-tone-graph"), expand = root.querySelector("#open-domain"), knobs = defaultBands.map(({ id, name }) => {
      let label = document.createElement("label"), value = document.createElement("output"), frequency = document.createElement("span"), track = document.createElement("span"), input = document.createElement("input");
      label.className = "eq-band", track.className = "eq-slider-track", input.id = `eq-band-${id}`, input.type = "range", input.min = String(eqRange.minGain), input.max = String(eqRange.maxGain), input.step = "0.1", input.setAttribute("aria-orientation", "vertical"), value.htmlFor = input.id, track.append(input), label.append(value, track, frequency), bands.append(label);
      let edit = (scrub) => client.edit({ kind: "eq-band", id, patch: { gain: input.valueAsNumber } }, scrub);
      return input.addEventListener("input", () => edit(!0)), input.addEventListener("change", () => edit(!1)), { id, name, input, value, frequency };
    });
    enabled.addEventListener("change", () => client.edit({ kind: "eq-enabled", enabled: enabled.checked })), reset.addEventListener("click", () => client.edit({ kind: "eq-reset" }));
    let open = () => {
      chrome.tabs.create({ url: chrome.runtime.getURL("domain.html") }).catch((error) => {
        console.warn("musicmonkey could not open Domain Expansion", error), report("Couldn\u2019t open Domain Expansion. Please try again.");
      });
    };
    expand.addEventListener("click", open), graphButton.addEventListener("click", open), mountEqPresetControls(root, client, report), client.subscribe(({ settings, status: status2, ready }) => {
      controls.disabled = !ready, enabled.checked = settings.eq.enabled, graph.setEq(
        settings.eq,
        status2.phase === "capturing" ? status2.audioTiming?.sampleRate : void 0,
        status2.phase === "capturing" && status2.monitor === "modified" ? status2.effects : void 0
      );
      for (let [i, { name, input, value, frequency }] of knobs.entries()) {
        let band = settings.eq.bands[i], db = gainLabel(band.gain);
        input.value = String(band.gain), input.setAttribute("aria-label", `${name}, ${band.frequency} Hz`), input.setAttribute("aria-valuetext", `${db} dB`), value.value = db, frequency.textContent = frequencyLabel(band.frequency), frequency.title = `${band.frequency} Hz`, paintRange(input);
      }
    });
  }

  // extension/src/sidepanel.ts
  var nowPlaying = mountNowPlaying(), playback = mountPlaybackInfo(), navigation = mountPanelTabs(void 0);
  var stopButton = document.querySelector("#stop");
  var meter = document.querySelector("#meter"), segments = Array.from({ length: 30 }, () => document.createElement("span"));
  document.querySelector("#segments").append(...segments);
  var shownBands = Array(segments.length).fill(0), visualPort;
  function paintBands(bands) {
    let quiet = !bands?.some((level) => level > 0);
    for (let [i, segment] of segments.entries()) {
      let target = quiet ? 0 : bands[i] ?? 0;
      shownBands[i] = quiet ? 0 : shownBands[i] + (target - shownBands[i]) * (target > shownBands[i] ? 0.72 : 0.38), segment.style.setProperty("--level", String(shownBands[i])), segment.toggleAttribute("data-live", shownBands[i] > 0.025);
    }
  }
  function connectMeter() {
    if (status.phase !== "capturing" || document.hidden) {
      let old = visualPort;
      visualPort = void 0, old?.disconnect(), paintBands();
      return;
    }
    if (visualPort) return;
    let port = visualPort = chrome.runtime.connect({ name: visualMeterPort });
    port.onMessage.addListener((frame) => {
      visualPort !== port || status.phase !== "capturing" || frame.sessionId !== status.session.id || paintBands(frame.bands);
    }), port.onDisconnect.addListener(() => {
      chrome.runtime.lastError, visualPort === port && (visualPort = void 0, paintBands());
    });
  }
  document.addEventListener("visibilitychange", connectMeter);
  var inputStatus = document.querySelector("#input-status"), feedback = document.querySelector("#feedback");
  new MutationObserver(() => feedback.toggleAttribute("data-compact", feedback.textContent === "Applied \u2713")).observe(feedback, { childList: !0, characterData: !0, subtree: !0 });
  var resetEffectsButton = document.querySelector("#reset-effects");
  resetEffectsButton.addEventListener("click", () => {
    clearEdits(), applyLocal(neutralEffects);
  });
  var fieldsets = {
    tone: document.querySelector("#controls"),
    space: document.querySelector("#space-controls"),
    grit: document.querySelector("#grit-controls")
  }, groups = {
    tone: ["bassDb", "trebleDb", "highpassHz", "lowpassHz"],
    space: ["delayMs", "delayMix", "delayFeedback", "reverbMix"],
    grit: ["distortion", "outputGainDb"]
  }, effectGroup = /* @__PURE__ */ new Map();
  for (let group of Object.keys(groups))
    for (let key of groups[group]) effectGroup.set(key, group);
  var presetGroup = document.querySelector("#presets"), monitorButtons = [...document.querySelectorAll("[data-mode]")];
  var status = { phase: "ready" }, refreshId = 0, commandId = 0, stopping = !1, queuedEdits = {}, editTimer, commandPending = !1, presetApplying = !1, interpretation, savedPresets = mountSavedPresets(document.querySelector("#saved-presets"), readCapture, restorePreset);
  var reverb = mountReverb(document.querySelector("#audio-effects"), (patch) => {
    status.phase === "capturing" && command({ type: "SET_REVERB", sessionId: status.session.id, patch });
  }, cancelInterpretation), tuning = new TuningClient((message) => {
    feedback.textContent = message;
  }, cancelInterpretation, !0);
  mountPitch(document.querySelector("#pitch-control"), tuning);
  mountCompactEq(document.querySelector("#equalizer"), tuning, (message) => {
    feedback.textContent = message;
  });
  tuning.subscribe(() => updateApply());
  function updateApply() {
    savedPresets.setCaptureReady(status.phase === "capturing" && !stopping && !commandPending && !tuning.busy && !interpretation && !Object.keys(queuedEdits).length);
  }
  function cancelInterpretation() {
    interpretation?.controller.abort(), interpretation = void 0, updateApply();
  }
  function renderMeter(features) {
    let capture = status.phase === "capturing" ? status : void 0;
    meter.value = capture && !capture.session.muted && !capture.outputPaused ? Math.sqrt(features.rms) : 0, inputStatus.textContent = capture?.outputPaused ? "Audio paused. Click musicmonkey on the playing tab to resume." : capture?.session.muted ? "Source tab muted." : capture && features.isSilent ? "Paused or silent input." : "";
  }
  function displayValue(value, unit) {
    if (unit === "%") return `${Math.round(value * 100)}%`;
    let number = Number(value.toFixed(1));
    return `${number < 0 ? "\u2212" + Math.abs(number) : number} ${unit}`;
  }
  var sliders = effectKeys.filter((key) => key !== "reverbMix").map((key) => {
    let spec = effectSpecs[key], label = document.createElement("label"), text = document.createElement("span"), value = document.createElement("output"), input = document.createElement("input");
    return text.textContent = spec.label, input.id = `effect-${key}`, value.htmlFor = input.id, input.type = "range", input.min = String(spec.min), input.max = String(spec.max), input.step = String(spec.step), label.append(text, value, input), fieldsets[effectGroup.get(key)].append(label), input.addEventListener("input", () => {
      paintRange(input), cancelInterpretation(), queuedEdits[key] = input.valueAsNumber, paintMoods(), updateApply(), value.textContent = displayValue(input.valueAsNumber, spec.unit), clearTimeout(editTimer), editTimer = setTimeout(flushEdits, 45);
    }), input.addEventListener("change", flushEdits), { key, input, value };
  }), moodDescriptions = {
    Dreamy: "Soft and spacious",
    Warm: "Fuller, softer sound",
    Underwater: "Muffled, distant",
    "Bass Boost": "Stronger bass",
    "Clear Voice": "Lift speech clarity"
  }, morePresets = document.querySelector("#other-presets"), presetButtons = [];
  for (let name of Object.keys(moodDescriptions)) {
    let createMood = () => {
      let button = document.createElement("button");
      button.type = "button", button.dataset.audioPreset = name;
      let title = document.createElement("strong");
      title.textContent = name;
      let description = document.createElement("span");
      return description.textContent = moodDescriptions[name], button.append(title, description), button.addEventListener("click", () => {
        clearEdits(), applyLocal(presets[name]);
      }), presetButtons.push({ button, patch: presets[name], name }), button;
    };
    name !== "Clear Voice" && presetGroup.append(createMood()), morePresets.append(createMood());
  }
  var resetEffects = document.querySelectorAll("[data-reset-effect]");
  for (let button of resetEffects) {
    let group = button.dataset.resetEffect;
    group !== "pitch" && button.addEventListener("click", () => {
      if (status.phase !== "capturing") return;
      cancelInterpretation(), flushEdits();
      let keys = groups[group], patch = Object.fromEntries(keys.map((key) => [key, neutralEffects[key]])), tuning2 = group === "tone" ? changeTuning(status.tuning ?? defaultTuning(), { kind: "eq-reset" }) : void 0;
      command({
        type: "APPLY_EFFECTS",
        sessionId: status.session.id,
        patch,
        tuning: tuning2,
        ...group === "space" ? { reverb: { ...defaultReverb }, restartReverbSpeed: !1 } : {}
      });
    });
  }
  var chipList = document.querySelector("#applied-chips"), chipStatus = document.querySelector("#applied-status"), chipHint = document.querySelector("#applied-hint"), chipSignature = "";
  function showApplied(capture) {
    let chips = [];
    if (capture.phase === "capturing") {
      let original = capture.monitor === "original", pitch = capture.tuning?.pitch;
      pitch?.semitones && chips.push({
        label: "Pitch",
        value: (pitch.semitones > 0 ? "+" : "\u2212") + Math.abs(pitch.semitones) + " st",
        group: "pitch",
        target: "pitch-value",
        bypassed: original || !pitch.enabled || capture.audioTiming?.pitch.phase !== "active"
      });
      let eq = capture.tuning?.eq;
      eq?.bands.some((band) => band.gain !== 0) && chips.push({ label: "EQ", value: "Custom curve", group: "tone", target: "eq-enabled", bypassed: original || !eq.enabled });
      for (let key of effectKeys) {
        if (capture.effects[key] === neutralEffects[key]) continue;
        let name = { bassDb: "Bass", trebleDb: "Treble" }[key] ?? effectSpecs[key].label, echoOff = key.startsWith("delay") && !(capture.effects.delayMs && capture.effects.delayMix);
        chips.push({
          label: name,
          value: displayValue(capture.effects[key], effectSpecs[key].unit),
          group: effectGroup.get(key),
          target: "effect-" + key,
          bypassed: original || echoOff
        });
      }
      chipStatus.textContent = original ? "Original \xB7 Effects bypassed" : chips.some((chip) => !chip.bypassed) ? "Modified \xB7 Effects applied" : "";
    } else chipStatus.textContent = "";
    let signature = JSON.stringify(chips);
    chipSignature !== signature && (chipSignature = signature, chipHint.textContent = chips.length ? "Tap an active effect to fine-tune it." : "Choose a mood or adjust an effect to get started.", chipList.replaceChildren(...chips.map(({ label, value, group, target, bypassed }) => {
      let button = document.createElement("button");
      button.type = "button", button.className = "applied-chip";
      let description = document.createElement("span");
      description.textContent = label;
      let setting = document.createElement("strong");
      if (setting.textContent = value, button.append(description, setting), bypassed) {
        let badge = document.createElement("small");
        badge.textContent = "Bypassed", button.append(badge);
      }
      return button.addEventListener("click", () => navigation.openEffect(group, target)), button;
    })));
  }
  function clearEdits() {
    clearTimeout(editTimer), queuedEdits = {};
  }
  function flushEdits() {
    let patch = queuedEdits;
    clearEdits(), Object.keys(patch).length > 0 && applyLocal(patch);
  }
  function applyLocal(patch) {
    cancelInterpretation(), status.phase === "capturing" && command({ type: "APPLY_EFFECTS", sessionId: status.session.id, patch });
  }
  for (let button of monitorButtons)
    button.addEventListener("click", () => {
      if (status.phase !== "capturing") return;
      cancelInterpretation();
      let monitor = button.dataset.mode;
      command({ type: "SET_MONITOR", sessionId: status.session.id, monitor });
    });
  function paintMoods() {
    let capture = status.phase === "capturing" ? status : void 0, matches = capture && !capture.tuning?.pitch.semitones && !capture.tuning?.eq.bands.some((band) => band.gain) && (!capture.effects.reverbMix || capture.reverb?.preset === defaultReverb.preset && capture.reverb.duration === defaultReverb.duration);
    for (let { button, patch } of presetButtons)
      button.disabled = !capture || stopping || presetApplying, button.setAttribute("aria-pressed", String(!!(capture && matches && effectKeys.every((key) => (queuedEdits[key] ?? capture.effects[key]) === patch[key]))));
  }
  function render(next) {
    let previousId = status.phase === "capturing" ? status.session.id : void 0, nextId = next.phase === "capturing" ? next.session.id : void 0, mediaChanged = previousId === nextId && status.phase === "capturing" && next.phase === "capturing" && (next.session.mediaRevision ?? 0) > (status.session.mediaRevision ?? 0);
    (previousId !== nextId || mediaChanged) && (clearEdits(), commandId++, commandPending = !1, presetApplying = !1, cancelInterpretation(), stopping = !1, feedback.textContent = mediaChanged ? "Playback changed. Effects reset." : ""), status = next, connectMeter(), tuning.accept(next), nowPlaying.setStatus(next), playback.setSource(next.phase === "capturing" ? next.session : void 0), updateApply(), stopButton.disabled = next.phase !== "capturing" || stopping;
    let enabled = !stopButton.disabled && !presetApplying;
    resetEffectsButton.disabled = !enabled, reverb.render(next, enabled);
    for (let fields of Object.values(fieldsets)) fields.disabled = !enabled;
    for (let button of resetEffects) button.id !== "pitch-reset" && (button.disabled = !enabled);
    showApplied(next), paintMoods(), document.querySelector("#monitor-help").textContent = next.phase !== "capturing" ? "On the playing tab, click musicmonkey in Chrome’s toolbar to connect." : next.monitor === "original" ? "Effects bypassed. Select Live mix to hear your settings again." : "Select Original to bypass effects and keep your settings.";
    for (let button of monitorButtons)
      button.disabled = !enabled, button.setAttribute("aria-pressed", String(button.dataset.mode === (next.phase === "capturing" ? next.monitor : "modified")));
    let effects = next.phase === "capturing" ? next.effects : neutralEffects;
    for (let { key, input, value } of sliders) {
      let setting = queuedEdits[key] ?? effects[key];
      input.value = String(setting), paintRange(input), value.textContent = displayValue(setting, effectSpecs[key].unit);
    }
    renderMeter(next.phase === "capturing" ? next.features : silentFeatures);
  }
  async function readCapture() {
    if (status.phase !== "capturing" || commandPending || stopping || interpretation || tuning.busy || Object.keys(queuedEdits).length)
      throw new Error("Wait for the current audio change to finish.");
    let sessionId2 = status.session.id, reply = await toWorker({ type: "GET_STATUS" });
    if (!reply.ok || reply.status.phase !== "capturing" || reply.status.session.id !== sessionId2 || status.phase !== "capturing" || status.session.id !== sessionId2 || commandPending || stopping || interpretation || tuning.busy || Object.keys(queuedEdits).length)
      throw new Error("Select a tab and wait for the current audio change to finish.");
    return reply.status;
  }
  async function restorePreset(preset) {
    let capture = await readCapture(), id = ++commandId;
    commandPending = !0, presetApplying = !0, refreshId++, render(status);
    let current = () => id === commandId;
    try {
      let result = await applySavedPreset(preset, capture, current);
      if (!current()) throw new Error("Preset application was superseded.");
      return refreshId++, render(result.status), `Applied \u2713 \xB7 ${preset.name}`;
    } finally {
      current() && (presetApplying = !1, commandPending = !1, render(status), refresh());
    }
  }
  async function command(message) {
    let id = ++commandId;
    commandPending = !0, updateApply(), refreshId++, (message.type === "APPLY_EFFECTS" || message.type === "SET_REVERB") && (feedback.textContent = "Applying\u2026");
    try {
      let reply = await toWorker(message.type === "APPLY_EFFECTS" || message.type === "SET_REVERB" ? { ...message, previewLive: !0 } : message);
      if (id !== commandId) return;
      if (!reply.ok) throw new Error(reply.message);
      refreshId++, render(reply.status), (message.type === "APPLY_EFFECTS" || message.type === "SET_REVERB") && reply.status.phase === "capturing" && reply.status.session.id === message.sessionId && (feedback.textContent = "Applied \u2713");
    } catch (error) {
      if (id !== commandId) return;
      stopping = !1, console.warn("musicmonkey playback control failed", error), feedback.textContent = "Couldn\u2019t update playback. Try again on the playing tab.", refresh();
    } finally {
      id === commandId && (commandPending = !1, updateApply());
    }
  }
  async function refresh() {
    let id = ++refreshId;
    try {
      let reply = await toWorker({ type: "GET_STATUS" });
      id === refreshId && (reply.ok || console.warn("musicmonkey status error", reply.message), render(reply.ok ? reply.status : { phase: "error", message: "Reopen musicmonkey to reconnect." }));
    } catch (error) {
      console.warn("musicmonkey status unavailable", error), id === refreshId && render({ phase: "error", message: "Reopen musicmonkey to reconnect." });
    }
  }
  stopButton.addEventListener("click", () => {
    status.phase === "capturing" && (clearEdits(), cancelInterpretation(), stopping = !0, presetApplying = !1, render(status), command({ type: "STOP", sessionId: status.session.id }));
  });
  chrome.runtime.onMessage.addListener((message) => {
    message.target === "panel" && message.type === "STATUS_CHANGED" && refresh();
  });
  var meterUpdates = new BroadcastChannel(meterChannel);
  meterUpdates.addEventListener("message", (event) => {
    status.phase === "capturing" && status.session.id === event.data.sessionId && (status.features = event.data.features, renderMeter(event.data.features));
  });
  refresh();
})();
