import { expect, it } from 'vitest';
import { examples, mixReadout, audioUndo } from '../extension/src/playground';
import { applyControls, type ControlState } from '../extension/src/shared/controls';
import { defaultReverb } from '../extension/src/shared/reverb';
import { defaultTuning } from '../extension/src/shared/tuning';
import { neutralEffects } from '../extension/src/shared/effects';
import { silentFeatures } from '../extension/src/shared/types';
import { readDisplay } from '../extension/src/shared/display-settings';
import type { Capture } from '../extension/src/control-state';

const initial: ControlState = { tuning: defaultTuning(), effects: { ...neutralEffects }, monitor: 'modified',
  reverb: { ...defaultReverb }, display: readDisplay({}) };
const capture = (state: ControlState, revision: number): Capture => ({
  ...state, phase: 'capturing', features: silentFeatures, revision, outputPaused: false,
  reverb: { ...state.reverb, speed: { state: 'idle' } },
  session: { id: 'test', tabId: 1, title: 'Demo', muted: false }
});
it('applies each example in order and reports actual mixer values', () => {
  let state = initial;
  const results = examples.map(({ actions }) => {
    state = applyControls(state, actions, { audio: [], eq: [] });
    return mixReadout(capture(state, 1));
  });
  expect(results).toEqual([
    'Pitch -2 st · Reverb 25% · Bass 0 dB · Treble 0 dB',
    'Pitch -2 st · Reverb 15% · Bass 0 dB · Treble 0 dB',
    'Pitch -2 st · Reverb 15% · Bass 2 dB · Treble -2 dB',
  ]);
});
it('binds undo to the changed revision and refuses cross-track or cross-session snapshots', () => {
  const before = capture(initial, 2);
  const after = capture(applyControls(initial, examples[0].actions, { audio: [], eq: [] }), 3);
  expect(audioUndo(before, after)).toMatchObject({ sessionId: 'test', baseRevision: 3,
    tuning: initial.tuning, patch: initial.effects, reverb: initial.reverb });
  expect(audioUndo(before, before)).toBeUndefined();
  after.session.mediaRevision = 1;
  expect(audioUndo(before, after)).toBeUndefined();
  after.session = { ...before.session, id: 'next' };
  expect(audioUndo(before, after)).toBeUndefined();
});
