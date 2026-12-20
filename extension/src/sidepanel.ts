import { audioUndo, examples, mixReadout } from './playground';
import { effectKeys, effectSpecs, neutralEffects, presets, type EffectPatch, type EffectKey } from './shared/effects';
import { mountLyrics } from './lyrics-panel';
import { mountChords } from './chords-panel';
import { mountSavedPresets } from './saved-presets-panel';
import { applySavedPreset, type SavedPreset } from './saved-presets';
import { mountPersonalization } from './personalization-panel';
import { mountPanelTabs } from './panel-tabs';
import { mountReverb } from './reverb-panel';
import { explicitPreference } from './shared/preferences';
import { visualMeterPort, type VisualMeterFrame, meterChannel, toWorker, type MeterUpdate, type StatusChanged, type WorkerCommand } from './shared/messages';
import { silentFeatures, type AudioFeatures, type CaptureStatus, type MonitorMode } from './shared/types';
import { mountNowPlaying } from './now-playing';
import { defaultReverb } from './shared/reverb';
import { changeTuning, defaultTuning } from './shared/tuning';
import { paintRange } from './range-control';
import { TuningClient } from './tuning-client';
import { mountCompactEq, mountPitch } from './tuning-panel';
import { CommandFeedbackError, runNaturalCommand } from './natural-command';



const nowPlaying = mountNowPlaying();
const preview = document.querySelector<HTMLButtonElement>('#playback-preview')!;
const previewLyric = document.querySelector('#preview-lyric')!;
const previewLabel = document.querySelector('#preview-label')!;
const previewChord = document.querySelector<HTMLElement>('#preview-chord')!;
const previewChordValue = document.querySelector('#preview-chord-value')!;
const previewChordLabel = document.querySelector('#preview-chord-label')!;
const chords = mountChords(document.querySelector<HTMLElement>('#chords')!, (chord, upcoming) => {
  previewChord.hidden = !chord;
  previewChordValue.textContent = chord ?? '';
  previewChordLabel.textContent = upcoming ? 'At next line' : 'Current estimate';
});
const lyrics = globalThis.MOODSHIFT_OFFLINE ? undefined : mountLyrics(document.querySelector<HTMLElement>('#lyrics')!, (playback, sourcePlayback, nextLine) => {
  nowPlaying.setPlayback(playback);
  chords.setPlayback(sourcePlayback, nextLine?.time);
  previewLyric.textContent = nextLine?.text ?? (playback ? 'No upcoming timed lyric.' : 'Lyrics appear as the track plays.');
  previewLabel.textContent = nextLine ? 'Up next in lyrics' : 'Lyrics & chords';
});
const navigation = mountPanelTabs(chords.setPreview);
preview.addEventListener('click', () => navigation.openLyrics(globalThis.MOODSHIFT_OFFLINE || previewChord.hidden === false && previewLabel.textContent !== 'Up next in lyrics'));
const stopButton = document.querySelector<HTMLButtonElement>('#stop')!;
const stopLiveButton = document.querySelector<HTMLButtonElement>('#stop-live')!;
stopLiveButton.addEventListener('click', () => stopButton.click());
const meter = document.querySelector<HTMLMeterElement>('#meter')!;
const segments = Array.from({ length: 30 }, () => document.createElement('span'));
document.querySelector('#segments')!.append(...segments);
const shownBands = Array<number>(segments.length).fill(0);
let visualPort: chrome.runtime.Port | undefined;

function paintBands(bands?: number[]): void {
  const quiet = !bands?.some(level => level > 0);
  for (const [i, segment] of segments.entries()) {
    const target = quiet ? 0 : bands![i] ?? 0;
    shownBands[i] = quiet ? 0 : shownBands[i] + (target - shownBands[i]) * (target > shownBands[i] ? 0.72 : 0.38);
    segment.style.setProperty('--level', String(shownBands[i]));
    segment.toggleAttribute('data-live', shownBands[i] > 0.025);
  }
}

function connectMeter(): void {
  if (status.phase !== 'capturing' || document.hidden) {
    const old = visualPort;
    visualPort = undefined;
    old?.disconnect();
    paintBands();
    return;
  }
  if (visualPort) return;
  const port = visualPort = chrome.runtime.connect({ name: visualMeterPort });
  port.onMessage.addListener((frame: VisualMeterFrame) => {
    if (visualPort !== port || status.phase !== 'capturing' || frame.sessionId !== status.session.id) return;
    paintBands(frame.bands);
  });
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    if (visualPort !== port) return;
    visualPort = undefined;
    paintBands();
  });
}
document.addEventListener('visibilitychange', connectMeter);

const inputStatus = document.querySelector<HTMLParagraphElement>('#input-status')!;
const feedback = document.querySelector<HTMLParagraphElement>('#feedback')!;
new MutationObserver(() => feedback.toggleAttribute('data-compact', feedback.textContent === 'Applied ✓'))
  .observe(feedback, { childList: true, characterData: true, subtree: true });
const resetEffectsButton = document.querySelector<HTMLButtonElement>('#reset-effects')!;
resetEffectsButton.addEventListener('click', () => { clearEdits(); applyLocal(neutralEffects); });
const fieldsets = {
  tone: document.querySelector<HTMLFieldSetElement>('#controls')!,
  space: document.querySelector<HTMLFieldSetElement>('#space-controls')!,
  grit: document.querySelector<HTMLFieldSetElement>('#grit-controls')!,
};
const groups = {
  tone: ['bassDb', 'trebleDb', 'highpassHz', 'lowpassHz'],
  space: ['delayMs', 'delayMix', 'delayFeedback', 'reverbMix'],
  grit: ['distortion', 'outputGainDb'],
} as const satisfies Record<string, readonly EffectKey[]>;
const effectGroup = new Map<EffectKey, keyof typeof groups>();
for (const group of Object.keys(groups) as (keyof typeof groups)[]) {
  for (const key of groups[group]) effectGroup.set(key, group);
}
const presetGroup = document.querySelector<HTMLDivElement>('#presets')!;
const monitorButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')];
const form = document.querySelector<HTMLFormElement>('#interpret')!;
const promptInput = document.querySelector<HTMLTextAreaElement>('#prompt')!;
const applyButton = document.querySelector<HTMLButtonElement>('#apply')!;
let status: CaptureStatus = { phase: 'ready' };
let refreshId = 0;
let commandId = 0;
let stopping = false;
let queuedEdits: EffectPatch = {};
let editTimer: ReturnType<typeof setTimeout> | undefined;
let commandPending = false;
let undoSound: ReturnType<typeof audioUndo>;
const sample = document.querySelector<HTMLButtonElement>('#sample')!;
const undoButton = document.querySelector<HTMLButtonElement>('#undo-ai')!;
const readout = document.querySelector<HTMLOutputElement>('#mix-readout')!;
let presetApplying = false;
let interpretation: { id: string; controller: AbortController } | undefined;
const savedPresets = mountSavedPresets(document.querySelector<HTMLElement>('#saved-presets')!, readCapture, restorePreset);
const personalization = globalThis.MOODSHIFT_OFFLINE ? undefined : mountPersonalization(document.querySelector<HTMLElement>('#personalization')!, () => {
  if (interpretation) {
    cancelInterpretation();
    feedback.textContent = 'Personalization changed. Submit the prompt again.';
  }
});
const reverb = mountReverb(document.querySelector<HTMLElement>('#audio-effects')!, patch => {
  if (status.phase === 'capturing') void command({ type: 'SET_REVERB', sessionId: status.session.id, patch });
}, cancelInterpretation);
const tuning = new TuningClient(message => { feedback.textContent = message; }, cancelInterpretation, true);
mountPitch(document.querySelector<HTMLElement>('#pitch-control')!, tuning);
mountCompactEq(document.querySelector<HTMLElement>('#equalizer')!, tuning, message => { feedback.textContent = message; });
tuning.subscribe(() => updateApply());


function updateApply(): void {
  if (!globalThis.MOODSHIFT_OFFLINE) applyButton.disabled = status.phase !== 'capturing' || stopping || commandPending || tuning.busy
    || interpretation !== undefined || Object.keys(queuedEdits).length > 0 || !promptInput.value.trim();
  if (!globalThis.MOODSHIFT_OFFLINE) {
    sample.disabled = applyButton.disabled || !examples.some(item => item.prompt === promptInput.value.trim());
    undoButton.hidden = !undoSound || status.phase !== 'capturing' || status.session.id !== undoSound.sessionId
      || status.revision !== undoSound.baseRevision;
    undoButton.disabled = stopping || commandPending || tuning.busy || !!interpretation || !!Object.keys(queuedEdits).length;
  }
  savedPresets.setCaptureReady(status.phase === 'capturing' && !stopping && !commandPending && !tuning.busy
    && !interpretation && !Object.keys(queuedEdits).length);
}

function cancelInterpretation(): void {
  interpretation?.controller.abort();
  interpretation = undefined;
  updateApply();
}

function renderMeter(features: AudioFeatures): void {
  const capture = status.phase === 'capturing' ? status : undefined;
  meter.value = capture && !capture.session.muted && !capture.outputPaused ? Math.sqrt(features.rms) : 0;
  inputStatus.textContent = capture?.outputPaused ? 'Audio paused. Click musicmonkey on the playing tab to resume.'
    : capture?.session.muted ? 'Source tab muted.'
    : capture && features.isSilent ? 'Paused or silent input.' : '';
}

function displayValue(value: number, unit: string): string {
  if (unit === '%') return `${Math.round(value * 100)}%`;
  const number = Number(value.toFixed(1));
  return `${number < 0 ? '−' + Math.abs(number) : number} ${unit}`;
}

const sliders = effectKeys.filter(key => key !== 'reverbMix').map(key => {
  const spec = effectSpecs[key];
  const label = document.createElement('label');
  const text = document.createElement('span');
  const value = document.createElement('output');
  const input = document.createElement('input');
  text.textContent = spec.label;
  input.id = `effect-${key}`;
  value.htmlFor = input.id;
  input.type = 'range';
  input.min = String(spec.min);
  input.max = String(spec.max);
  input.step = String(spec.step);
  label.append(text, value, input);
  fieldsets[effectGroup.get(key)!].append(label);
  input.addEventListener('input', () => {
    paintRange(input);
    cancelInterpretation();
    queuedEdits[key] = input.valueAsNumber;
    paintMoods();
    updateApply();
    value.textContent = displayValue(input.valueAsNumber, spec.unit);
    clearTimeout(editTimer);
    editTimer = setTimeout(flushEdits, 45);
  });
  input.addEventListener('change', flushEdits);
  return { key, input, value };
});

const moodDescriptions = {
  Dreamy: 'Soft and spacious',
  Warm: 'Fuller, softer sound',
  Underwater: 'Muffled, distant',
  'Bass Boost': 'Stronger bass',
  'Clear Voice': 'Lift speech clarity',
} satisfies Record<keyof typeof presets, string>;
const morePresets = document.querySelector('#other-presets')!;
const presetButtons: Array<{ button: HTMLButtonElement; name: string; patch: Readonly<typeof neutralEffects> }> = [];
for (const name of Object.keys(moodDescriptions) as (keyof typeof moodDescriptions)[]) {
  const createMood = () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.audioPreset = name;
    const title = document.createElement('strong');
    title.textContent = name;
    const description = document.createElement('span');
    description.textContent = moodDescriptions[name];
    button.append(title, description);
    button.addEventListener('click', () => { clearEdits(); applyLocal(presets[name]); });
    presetButtons.push({ button, patch: presets[name], name });
    return button;
  };
  if (name !== 'Clear Voice') presetGroup.append(createMood());
  morePresets.append(createMood());
}
const resetEffects = document.querySelectorAll<HTMLButtonElement>('[data-reset-effect]');
for (const button of resetEffects) {
  const group = button.dataset.resetEffect!;
  if (group === 'pitch') continue;
  button.addEventListener('click', () => {
    if (status.phase !== 'capturing') return;
    cancelInterpretation();
    flushEdits();

    const keys = groups[group as keyof typeof groups];
    const patch = Object.fromEntries(keys.map(key => [key, neutralEffects[key]]));
    const tuning = group === 'tone' ? changeTuning(status.tuning ?? defaultTuning(), { kind: 'eq-reset' }) : undefined;
    void command({ type: 'APPLY_EFFECTS', sessionId: status.session.id, patch, tuning,
      ...(group === 'space' ? { reverb: { ...defaultReverb }, restartReverbSpeed: false } : {}),
    });
  });
}
const chipList = document.querySelector('#applied-chips')!;
const chipStatus = document.querySelector<HTMLElement>('#applied-status')!;
const chipHint = document.querySelector('#applied-hint')!;
let chipSignature = '';

function showApplied(capture: CaptureStatus): void {
  const chips: Array<{ label: string; value: string; group: string; target?: string; bypassed?: boolean }> = [];
  if (capture.phase === 'capturing') {
    const original = capture.monitor === 'original';
    const pitch = capture.tuning?.pitch;
    if (pitch?.semitones) chips.push({ label: 'Pitch', value: (pitch.semitones > 0 ? '+' : '−') + Math.abs(pitch.semitones) + ' st',
      group: 'pitch', target: 'pitch-value', bypassed: original || !pitch.enabled || capture.audioTiming?.pitch.phase !== 'active' });
    const eq = capture.tuning?.eq;
    if (eq?.bands.some(band => band.gain !== 0)) chips.push({ label: 'EQ', value: 'Custom curve', group: 'tone', target: 'eq-enabled', bypassed: original || !eq.enabled });
    for (const key of effectKeys) {
      if (capture.effects[key] === neutralEffects[key]) continue;
      const name = { bassDb: 'Bass', trebleDb: 'Treble' }[key as 'bassDb' | 'trebleDb'] ?? effectSpecs[key].label;
      const echoOff = key.startsWith('delay') && !(capture.effects.delayMs && capture.effects.delayMix);
      chips.push({ label: name, value: displayValue(capture.effects[key], effectSpecs[key].unit),
        group: effectGroup.get(key)!, target: 'effect-' + key, bypassed: original || echoOff });
    }

    chipStatus.textContent = original ? 'Original · Effects bypassed' : chips.some(chip => !chip.bypassed) ? 'Modified · Effects applied' : '';
  } else chipStatus.textContent = '';
  const signature = JSON.stringify(chips);
  if (chipSignature === signature) return;
  chipSignature = signature;
  chipHint.textContent = chips.length ? 'Tap an active effect to fine-tune it.'
    : 'Choose a mood or adjust an effect to get started.';
  chipList.replaceChildren(...chips.map(({ label, value, group, target, bypassed }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'applied-chip';
    const description = document.createElement('span');
    description.textContent = label;
    const setting = document.createElement('strong');
    setting.textContent = value;
    button.append(description, setting);
    if (bypassed) {
      const badge = document.createElement('small');
      badge.textContent = 'Bypassed';
      button.append(badge);
    }
    button.addEventListener('click', () => navigation.openEffect(group, target));
    return button;
  }));
}

function clearEdits(): void {
  clearTimeout(editTimer);
  queuedEdits = {};
}

function flushEdits(): void {
  const patch = queuedEdits;
  clearEdits();
  if (Object.keys(patch).length > 0) applyLocal(patch);
}

function applyLocal(patch: EffectPatch): void {
  cancelInterpretation();
  if (status.phase === 'capturing') void command({ type: 'APPLY_EFFECTS', sessionId: status.session.id, patch });
}

for (const button of monitorButtons) {
  button.addEventListener('click', () => {
    if (status.phase !== 'capturing') return;
    cancelInterpretation();
    const monitor = button.dataset.mode as MonitorMode;
    void command({ type: 'SET_MONITOR', sessionId: status.session.id, monitor });
  });
}

function paintMoods(): void {
  const capture = status.phase === 'capturing' ? status : undefined;
  const matches = capture && !capture.tuning?.pitch.semitones && !capture.tuning?.eq.bands.some(band => band.gain)
    && (!capture.effects.reverbMix || (capture.reverb?.preset === defaultReverb.preset && capture.reverb.duration === defaultReverb.duration));
  for (const { button, patch } of presetButtons) {
    button.disabled = !capture || stopping || presetApplying;
    button.setAttribute('aria-pressed', String(Boolean(capture && matches
      && effectKeys.every(key => (queuedEdits[key] ?? capture.effects[key]) === patch[key]))));
  }
}

function render(next: CaptureStatus): void {
  const previousId = status.phase === 'capturing' ? status.session.id : undefined;
  const nextId = next.phase === 'capturing' ? next.session.id : undefined;
  const mediaChanged = previousId === nextId && status.phase === 'capturing' && next.phase === 'capturing'
    && (next.session.mediaRevision ?? 0) > (status.session.mediaRevision ?? 0);
  if (previousId !== nextId || mediaChanged) {
    clearEdits();
    commandId++;
    commandPending = false;
    presetApplying = false;
    cancelInterpretation();
    stopping = false;
    feedback.textContent = mediaChanged ? 'Playback changed. Effects reset.' : '';
  }
  if (!globalThis.MOODSHIFT_OFFLINE && (previousId !== nextId || mediaChanged || (status.phase === "capturing" && next.phase === "capturing" && next.revision !== status.revision))) {
    undoSound = undefined;
    readout.value = "";
  }
  status = next;
  connectMeter();
  tuning.accept(next);
  nowPlaying.setStatus(next);
  if (mediaChanged) chords.setCapture(undefined);
  chords.setCapture(nextId);
  lyrics?.setSource(next.phase === 'capturing' ? next.session : undefined);
  lyrics?.setTiming(next.phase === 'capturing' ? next.audioTiming : undefined);
  updateApply();
  stopButton.disabled = next.phase !== 'capturing' || stopping;
  stopLiveButton.disabled = stopButton.disabled;
  const enabled = !stopButton.disabled && !presetApplying;
  resetEffectsButton.disabled = !enabled;
  reverb.render(next, enabled);
  for (const fields of Object.values(fieldsets)) fields.disabled = !enabled;
  for (const button of resetEffects) if (button.id !== 'pitch-reset') button.disabled = !enabled;
  showApplied(next);
  paintMoods();
  document.querySelector('#monitor-help')!.textContent = next.phase !== 'capturing'
    ? 'Start music and click musicmonkey on that tab.'
    : next.monitor === 'original' ? 'Original audio · change an effect to hear the live mix.'
      : 'Live mix · hear your changes as you make them.';
  for (const button of monitorButtons) {
    button.disabled = !enabled;
    button.setAttribute('aria-pressed', String(button.dataset.mode === (next.phase === 'capturing' ? next.monitor : 'modified')));
  }
  const effects = next.phase === 'capturing' ? next.effects : neutralEffects;
  for (const { key, input, value } of sliders) {
    const setting = queuedEdits[key] ?? effects[key];
    input.value = String(setting);
    paintRange(input);
    value.textContent = displayValue(setting, effectSpecs[key].unit);
  }
  renderMeter(next.phase === 'capturing' ? next.features : silentFeatures);

}

async function readCapture() {
  if (status.phase !== 'capturing' || commandPending || stopping || interpretation || tuning.busy || Object.keys(queuedEdits).length) {
    throw new Error('Wait for the current audio change to finish.');
  }
  const sessionId = status.session.id;
  const reply = await toWorker({ type: 'GET_STATUS' });
  if (!reply.ok || reply.status.phase !== 'capturing' || reply.status.session.id !== sessionId
    || status.phase !== 'capturing' || status.session.id !== sessionId || commandPending || stopping
    || interpretation || tuning.busy || Object.keys(queuedEdits).length) {
    throw new Error('Select a tab and wait for the current audio change to finish.');
  }
  return reply.status;
}

async function restorePreset(preset: SavedPreset): Promise<string> {
  const capture = await readCapture();
  const id = ++commandId;
  commandPending = true;
  presetApplying = true;
  refreshId++;
  render(status);
  const current = () => id === commandId;
  try {
    const result = await applySavedPreset(preset, capture, current);
    if (!current()) throw new Error('Preset application was superseded.');
    refreshId++;
    render(result.status);
    return `Applied ✓ · ${preset.name}`;
  } finally {
    if (current()) {
      presetApplying = false;
      commandPending = false;
      render(status);
      void refresh();
    }
  }
}

async function command(message: Extract<WorkerCommand, { type: 'APPLY_EFFECTS' | 'SET_REVERB' | 'SET_MONITOR' | 'STOP' }>): Promise<void> {
  const id = ++commandId;
  commandPending = true;
  updateApply();
  refreshId++;
  if (message.type === 'APPLY_EFFECTS' || message.type === 'SET_REVERB') feedback.textContent = 'Applying…';
  try {
    const reply = await toWorker(message.type === 'APPLY_EFFECTS' || message.type === 'SET_REVERB'
      ? { ...message, previewLive: true } : message);
    if (id !== commandId) return;
    if (!reply.ok) throw new Error(reply.message);
    refreshId++;
    render(reply.status);
    if ((message.type === 'APPLY_EFFECTS' || message.type === 'SET_REVERB')
      && reply.status.phase === 'capturing' && reply.status.session.id === message.sessionId) {
      feedback.textContent = 'Applied ✓';
    }
  } catch (error) {
    if (id !== commandId) return;
    stopping = false;
    console.warn('musicmonkey playback control failed', error);
    feedback.textContent = 'Couldn’t update playback. Try again on the playing tab.';
    void refresh();
  } finally {
    if (id === commandId) {
      commandPending = false;
      updateApply();
    }
  }
}

async function refresh(): Promise<void> {
  const id = ++refreshId;
  try {
    const reply = await toWorker({ type: 'GET_STATUS' });
    if (id === refreshId) {
      if (!reply.ok) console.warn('musicmonkey status error', reply.message);
      render(reply.ok ? reply.status : { phase: 'error', message: 'Reopen musicmonkey to reconnect.' });
    }
  } catch (error) {
    console.warn('musicmonkey status unavailable', error);
    if (id === refreshId) render({ phase: 'error', message: 'Reopen musicmonkey to reconnect.' });
  }
}

stopButton.addEventListener('click', () => {
  if (status.phase !== 'capturing') return;
  clearEdits();
  cancelInterpretation();
  stopping = true;
  presetApplying = false;
  render(status);
  void command({ type: 'STOP', sessionId: status.session.id });
});

if (!globalThis.MOODSHIFT_OFFLINE) {
  for (const item of examples) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.label;
    button.onclick = () => {
      promptInput.value = item.prompt;
      promptInput.rows = 4;
      promptInput.focus();
      updateApply();
    };
    document.querySelector('#examples')!.append(button);
  }
  undoButton.onclick = () => {
    if (!undoSound || undoButton.hidden || undoButton.disabled) return;
    readout.value = '';
    void command(undoSound);
  };

  promptInput.addEventListener('input', updateApply);
  document.querySelector('#voice-command')!.addEventListener('click', () => {
    void toWorker({ type: 'OPEN_VOICE' }).then(reply => {
      if (!reply.ok) feedback.textContent = reply.message;
    }).catch(() => { feedback.textContent = 'Couldn’t open voice commands.'; });
  });
  promptInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const prompt = promptInput.value.trim();
    if (applyButton.disabled || !prompt || prompt.length > 500 || status.phase !== 'capturing') return;
    const example = event.submitter === sample ? examples.find(item => item.prompt === prompt) : undefined;
    if (event.submitter === sample && !example) return;
    const preference = explicitPreference(prompt);
    if (preference) {
      const message = await personalization!.remember(preference);
      if (promptInput.value.trim() === prompt && !interpretation) feedback.textContent = message;
      return;
    }
    const sessionId = status.session.id;
    const request = { id: crypto.randomUUID(), controller: new AbortController() };
    interpretation = request;
    updateApply();
    const start = performance.now();
    readout.value = '';
    feedback.textContent = example ? 'Previewing locally…' : 'Interpreting…';
    try {
      const result = await runNaturalCommand(prompt, { example: example?.actions, sessionId, signal: request.controller.signal,
        applying: () => { feedback.textContent = 'Applying…'; } });
      if (interpretation?.id !== request.id) return;
      feedback.textContent = result.message;
      if (result.status?.phase === 'capturing' && result.before) {
        render(result.status);
        undoSound = audioUndo(result.before, result.status);
        readout.value = (example ? 'Local example' : 'Command') + ' · ' +
          Math.round(performance.now() - start) + ' ms · ' + mixReadout(result.status);
      }
    } catch (error) {
      if (interpretation?.id !== request.id) return;
      feedback.textContent = error instanceof CommandFeedbackError ? error.message : 'Couldn’t apply that request. Try describing the sound again.';
    } finally {
      if (interpretation?.id === request.id) interpretation = undefined;
      updateApply();
    }
  });
}

chrome.runtime.onMessage.addListener((message: StatusChanged) => {
  if (message.target === 'panel' && message.type === 'STATUS_CHANGED') void refresh();
});
const meterUpdates = new BroadcastChannel(meterChannel);
meterUpdates.addEventListener('message', (event: MessageEvent<MeterUpdate>) => {
  if (status.phase === 'capturing' && status.session.id === event.data.sessionId) {
    status.features = event.data.features;
    lyrics?.setTiming(event.data.audioTiming);
    renderMeter(event.data.features);
  }
});
void refresh();
