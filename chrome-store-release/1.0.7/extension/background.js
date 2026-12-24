"use strict";
(() => {
  // extension/src/media-boundary.ts
  function watchMedia(sessionId) {
    let scope = window;
    if (scope.moodshiftWatch?.id === sessionId) return;
    scope.moodshiftWatch?.stop();
    let controller = new AbortController(), youtube = /(^|\.)youtube\.com$/.test(location.hostname), spotify = location.hostname === "open.spotify.com", active, player = null, previous, advertising = !1, initialized = !1;
    function reset(videoKey2) {
      chrome.runtime.sendMessage({ target: "worker", type: "MEDIA_CHANGED", sessionId, videoKey: videoKey2 }).then((reply) => {
        reply?.ok === !1 && stop2();
      }, () => {
        chrome.runtime?.id || stop2();
      });
    }
    function identity() {
      if (youtube) {
        let url = new URL(location.href);
        return url.searchParams.get("v") || url.pathname;
      }
      if (spotify)
        return document.querySelector('[data-testid="now-playing-widget"] a[href*="/track/"], [data-testid="context-item-link"]')?.getAttribute("href")?.split("?")[0] || document.title.trim();
      let data = navigator.mediaSession?.metadata;
      return data?.title ? JSON.stringify([data.title, data.artist]) : active?.currentSrc || "";
    }
    function sample(event) {
      let media = event?.target instanceof HTMLMediaElement ? event.target : void 0;
      if (media && youtube && !media.matches("#movie_player video.html5-main-video") || media && event?.type === "ended" && active && media !== active) return;
      let ended = media && event?.type === "ended";
      media && (event?.type === "playing" || !active) && (active = media), youtube && !player?.isConnected && (player = document.querySelector("#movie_player"), observer.disconnect(), player && observer.observe(player, { attributes: !0, attributeFilter: ["class"] }));
      let ad = !!(player?.matches(".ad-showing, .ad-interrupting") || spotify && (document.querySelector('[data-testid="ad-container"], [data-testid="ad-slot-now-playing"]') || /^(advertisement|spotify ad)$/i.test(document.title.trim()))), next = identity(), adChanged = initialized && ad !== advertising, changed = next && previous && previous !== next;
      initialized = !0, advertising = ad, next && (previous = next), ended || adChanged ? reset() : changed && reset(youtube ? next : void 0);
    }
    let observer = new MutationObserver(() => sample());
    function onMessage(message) {
      message.type === "STOP_MEDIA_WATCH" && message.sessionId === sessionId && stop2();
    }
    function stop2() {
      controller.abort(), observer.disconnect(), clearInterval(timer), chrome.runtime.onMessage.removeListener(onMessage), scope.moodshiftWatch?.id === sessionId && delete scope.moodshiftWatch;
    }
    scope.moodshiftWatch = { id: sessionId, stop: stop2 }, chrome.runtime.onMessage.addListener(onMessage);
    let options = { capture: !0, signal: controller.signal };
    for (let name of ["playing", "ended", "loadedmetadata", "yt-navigate-finish", "popstate"])
      document.addEventListener(name, sample, options);
    window.addEventListener("pagehide", () => {
      reset(), stop2();
    }, options), active = Array.from(document.querySelectorAll("audio,video")).find((m) => !m.paused && !m.ended);
    let timer = setInterval(sample, 500);
    sample(), spotify && document.head && observer.observe(document.head, { subtree: !0, childList: !0, characterData: !0 });
  }

  // extension/src/shared/messages.ts
  function toAudio(command) {
    return chrome.runtime.sendMessage({ ...command, target: "audio" });
  }
  function statusChanged() {
    chrome.runtime.sendMessage({ target: "panel", type: "STATUS_CHANGED" }).catch(() => {
    });
  }

  // extension/src/shared/track.ts
  function platformFor(url) {
    try {
      let { protocol, hostname } = new URL(url ?? "");
      if (protocol !== "https:" && protocol !== "http:") return "tab";
      let matches = (domain) => hostname === domain || hostname.endsWith(`.${domain}`);
      if (matches("youtube.com") || matches("youtu.be")) return "youtube";
      if (matches("spotify.com")) return "spotify";
      if (matches("soundcloud.com")) return "soundcloud";
    } catch {
    }
    return "tab";
  }
  function videoKey(raw) {
    if (!raw || platformFor(raw) !== "youtube") return;
    let url = new URL(raw);
    return url.searchParams.get("v") || url.pathname;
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
  var tuningKey = "moodshiftTuning";
  function defaultTuning() {
    return { pitch: { ...defaultPitch }, eq: defaultEqualizer() };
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

  // extension/src/shared/reverb.ts
  var defaultReverb = Object.freeze({ preset: "dreamy", duration: 2.4, lastAmount: 0.28 });

  var offscreenUrl = chrome.runtime.getURL("offscreen.html"), creating, operations = Promise.resolve(), starting, failure;
  async function hasOffscreen() {
    return (await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
      documentUrls: [offscreenUrl]
    })).length > 0;
  }
  function ensureOffscreen() {
    return creating ??= (async () => {
      await hasOffscreen() || await chrome.offscreen.createDocument({
        url: offscreenUrl,
        reasons: [chrome.offscreen.Reason.USER_MEDIA],
        justification: "Keep the selected tab audible while applying live audio effects."
      });
    })().finally(() => {
      creating = void 0;
    }), creating;
  }
  function queue(work) {
    let next = operations.then(work);
    return operations = next.then(() => {
    }, () => {
    }), next;
  }
  async function audioStatus() {
    if (!await hasOffscreen()) return { phase: "ready" };
    try {
      let reply = await toAudio({ type: "READ" });
      return reply.ok ? reply.status : { phase: "error", message: reply.message };
    } catch (error) {
      if (await hasOffscreen()) throw error;
      return { phase: "ready" };
    }
  }
  async function status() {
    if (starting) return { phase: "starting", source: starting, tuning: await storedTuning() };
    let current = await audioStatus();
    if (current.phase === "capturing") return current;
    let tuning = await storedTuning();
    return failure ? { phase: "error", message: failure, tuning } : { ...current, tuning };
  }
  async function storedTuning() {
    try {
      return readTuning((await chrome.storage.session.get(tuningKey))[tuningKey]);
    } catch (error) {
      return console.warn("musicmonkey could not load pitch and EQ settings", error), readTuning(void 0);
    }
  }
  async function remember(current) {
    if (current.phase !== "capturing") {
      let capture = (await chrome.storage.session.get("capture")).capture;
      capture && chrome.tabs.sendMessage(capture.tabId, { type: "STOP_MEDIA_WATCH", sessionId: capture.id }).catch(() => {
      }), await chrome.storage.session.remove("capture");
      return;
    }
    let { id, tabId } = current.session;
    await chrome.storage.session.set({ capture: { id, tabId } });
  }
  async function stop(sessionId) {
    let current = await audioStatus();
    if (current.phase !== "capturing" || current.session.id !== sessionId) return current;
    let reply = await toAudio({ type: "STOP", sessionId });
    if (!reply.ok) throw new Error(reply.message);
    return await remember(reply.status), reply.status;
  }
  async function updateAudio(message) {
    let reply = await toAudio(message);
    if (reply.ok)
      try {
        message.type !== "SET_MONITOR" && message.previewLive && reply.status.phase === "capturing" && reply.status.session.id === message.sessionId && reply.status.monitor === "original" && (reply = await toAudio({
          type: "SET_MONITOR",
          sessionId: reply.status.session.id,
          monitor: "modified",
          baseRevision: reply.status.revision
        }));
      } finally {
        statusChanged();
      }
    return reply;
  }
  async function attachWatch(session) {
    session.platform === "youtube" && await chrome.scripting.executeScript({ target: { tabId: session.tabId }, files: ["youtube-playback.js"] }).catch(() => console.warn("musicmonkey player speed controls unavailable."));
    try {
      await chrome.scripting.executeScript({ target: { tabId: session.tabId }, func: watchMedia, args: [session.id] });
    } catch {
      console.warn("musicmonkey could not observe media changes on this page.");
    }
  }
  async function select(source) {
    try {
      failure = void 0;
      let current = await audioStatus();
      if (current.phase === "capturing" && current.session.tabId === source.tabId && !current.outputPaused) return attachWatch(current.session);
      starting = source, statusChanged(), current.phase === "capturing" && await stop(current.session.id), await ensureOffscreen();
      let session = { ...source, id: crypto.randomUUID() }, tuning = await storedTuning(), streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: source.tabId }), reply = await toAudio({ type: "START", session, streamId, tuning });
      if (!reply.ok) throw new Error(reply.message);
      await remember(reply.status), await chrome.storage.session.remove(tuningKey), await attachWatch(session);
    } catch (error) {
      let detail = error instanceof Error ? error.message : String(error);
      console.warn("musicmonkey capture setup failed", detail), failure = "Play audio, then click musicmonkey on that tab again. If it still fails, refresh the tab.";
    } finally {
      starting = void 0, statusChanged();
    }
  }
  chrome.action.onClicked.addListener((tab) => {
    if (chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error), tab.id === void 0) return;
    let source = {
      tabId: tab.id,
      title: tab.title || "Selected tab",
      muted: tab.mutedInfo?.muted ?? !1,
      platform: platformFor(tab.url),
      videoKey: videoKey(tab.url)
    };
    queue(() => select(source));
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    queue(async () => {
      let current = await audioStatus();
      current.phase !== "capturing" || current.session.tabId !== tabId || (await stop(current.session.id), statusChanged());
    }).catch(console.error);
  });
  chrome.tabs.onUpdated.addListener((tabId, { title, mutedInfo, url, status: loading }, tab) => {
    title === void 0 && mutedInfo === void 0 && url === void 0 && loading !== "complete" || queue(async () => {
      let current = await audioStatus();
      if (current.phase !== "capturing" || current.session.tabId !== tabId) return;
      loading === "complete" && await attachWatch(current.session);
      let reply = await toAudio({
        type: "UPDATE_TAB",
        videoKey: videoKey(url ?? tab.url),
        sessionId: current.session.id,
        title,
        muted: mutedInfo?.muted,
        platform: url || tab.url ? platformFor(url ?? tab.url) : void 0
      });
      reply.ok && (await remember(reply.status), statusChanged());
    }).catch(console.error);
  });
  chrome.tabCapture.onStatusChanged.addListener(({ status: captureState, tabId }) => {
    captureState !== "stopped" && captureState !== "error" || queue(async () => {
      let current = await audioStatus();
      current.phase !== "capturing" || current.session.tabId !== tabId || (await chrome.tabCapture.getCapturedTabs()).some((capture) => capture.tabId === tabId && capture.status === "active") || (await stop(current.session.id), statusChanged());
    }).catch(console.error);
  });
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.target !== "worker") return;
    if (message.type === "MEDIA_CHANGED")
      return sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.tab ? void 0 : (queue(async () => {
        let capture = (await chrome.storage.session.get("capture")).capture;
        return !capture || capture.id !== message.sessionId || capture.tabId !== sender.tab?.id ? { ok: !1 } : { ok: (await toAudio({ type: "MEDIA_CHANGED", sessionId: capture.id, videoKey: message.videoKey })).ok };
      }).then(sendResponse, () => sendResponse({ ok: !1 })), !0);
    if (message.type === "SYNC_REVERB_RATE")
      return sender.url !== offscreenUrl || sender.id !== chrome.runtime.id ? void 0 : ((async () => {
        let capture = (await chrome.storage.session.get("capture")).capture;
        if (capture?.id !== message.sessionId) return { state: "unavailable", message: "Reverb active. The captured tab changed." };
        let timeout;
        try {
          return await Promise.race([
            chrome.tabs.sendMessage(capture.tabId, { type: "REVERB_PLAYBACK", owner: message.owner, enabled: message.enabled }, { frameId: 0 }),
            new Promise((resolve) => {
              timeout = setTimeout(() => resolve({ state: "unavailable", message: "Reverb active. The player did not answer the speed request." }), 1200);
            })
          ]) ?? { state: "unavailable", message: "Reverb active. Slowing is supported on YouTube only." };
        } finally {
          clearTimeout(timeout);
        }
      })().then(sendResponse, () => sendResponse({ state: "unavailable", message: "Reverb active. Slowing is supported on YouTube only." })), !0);
    if (message.type === "AUDIO_ENDED") {
      sender.url === offscreenUrl && queue(async () => remember(await audioStatus())).catch(console.error);
      return;
    }
    return (message.type === "GET_STATUS" ? status().then((current) => ({ ok: !0, status: current })) : queue(async () => {
      if (message.type === "STOP") {
        let current = await stop(message.sessionId);
        return statusChanged(), { ok: !0, status: current.phase === "capturing" ? current : { ...current, tuning: await storedTuning() } };
      }
      if (message.type === "SET_TUNING" && message.sessionId === void 0) {
        let current = await status();
        if (current.phase === "capturing") return { ok: !1, message: "The selected tab changed. Please try again." };
        let tuning = changeTuning(current.tuning, message.edit);
        return await chrome.storage.session.set({ [tuningKey]: tuning }), statusChanged(), { ok: !0, status: { ...current, tuning } };
      }
      return message.type !== "APPLY_EFFECTS" && message.type !== "SET_MONITOR" && message.type !== "SET_REVERB" && message.type !== "SET_TUNING" ? { ok: !1, message: "Unknown audio command." } : await hasOffscreen() ? updateAudio(message) : { ok: !1, message: "Select an audio tab with the musicmonkey icon." };
    })).then(
      sendResponse,
      (error) => sendResponse({ ok: !1, message: String(error.message ?? error) })
    ), !0;
  });
  chrome.runtime.onInstalled.addListener(() => {
    chrome.storage.local.get(null).then(items => chrome.storage.local.remove(
      Object.keys(items).filter(k => k.startsWith("lyricsVersion:") || k === "moodshiftDemoAccessCode")
    )).catch(console.warn);
  });
})();
