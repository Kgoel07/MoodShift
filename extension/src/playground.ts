import type { ControlAction } from './shared/controls';
import type { Capture } from './control-state';
import { defaultTuning } from './shared/tuning';
import { defaultReverb } from './shared/reverb';

export const examples: { label: string; prompt: string; actions: ControlAction[] }[] = [
  { label: 'Pitch + space', prompt: 'Lower pitch by 2 semitones and set reverb to 25%. Keep everything else.',
    actions: [{ control: 'pitch.semitones', operation: 'adjust', value: -2 },
      { control: 'reverb.amount', operation: 'set', value: 0.25 }] },
  { label: 'Less reverb', prompt: 'Reduce reverb by 10 percentage points. Leave pitch alone.',
    actions: [{ control: 'reverb.amount', operation: 'adjust', value: -0.1 }] },
  { label: 'Warmer', prompt: 'Raise bass by 2 dB and lower treble by 2 dB.',
    actions: [{ control: 'bassDb', operation: 'adjust', value: 2 },
      { control: 'trebleDb', operation: 'adjust', value: -2 }] },
];

export function mixReadout(state: Capture) {
  const pitch = state.tuning?.pitch;
  const { reverbMix, bassDb, trebleDb } = state.effects;
  return 'Pitch ' + (pitch?.enabled ? pitch.semitones : 0) + ' st · Reverb ' +
    Math.round(reverbMix * 100) + '% · Bass ' + bassDb + ' dB · Treble ' + trebleDb + ' dB';
}

export function audioUndo(before: Capture, after: Capture) {
  if (before.session.id !== after.session.id || before.session.mediaRevision !== after.session.mediaRevision
    || before.revision === after.revision) return;
  const { preset, duration, lastAmount } = before.reverb ?? defaultReverb;
  return { type: 'APPLY_EFFECTS' as const, sessionId: after.session.id, baseRevision: after.revision,
    patch: before.effects, tuning: before.tuning ?? defaultTuning(), reverb: { preset, duration, lastAmount } };
}
