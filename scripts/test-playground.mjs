// Exercise the proxy and client with synthetic state only. Explicit --live spends API quota.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/src/index.ts';
import { examples } from '../extension/src/playground.ts';
import { applyControls, parseControlResult } from '../extension/src/shared/controls.ts';
import { defaultReverb } from '../extension/src/shared/reverb.ts';
import { defaultTuning } from '../extension/src/shared/tuning.ts';
import { neutralEffects } from '../extension/src/shared/effects.ts';
import { silentFeatures } from '../extension/src/shared/types.ts';
import { readDisplay } from '../extension/src/shared/display-settings.ts';

const live = process.argv.includes('--live');
if (live && !process.env.GEMINI_API_KEY) throw new Error('Set GEMINI_API_KEY in the environment first.');
const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
let state = { tuning: defaultTuning(), effects: { ...neutralEffects }, monitor: 'modified',
  reverb: { ...defaultReverb }, display: readDisplay({}) };
const fixture = async (_, init) => {
  const { prompt } = JSON.parse(JSON.parse(init.body).contents[0].parts[0].text);
  const { actions } = examples.find(item => item.prompt === prompt);
  const text = JSON.stringify({ actions, summary: 'Test example', unsupported: [] });
  return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] });
};
const app = createApp({ apiKey: live ? process.env.GEMINI_API_KEY : 'fixture', model }, live ? fetch : fixture);
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  for (const { prompt, actions } of examples) {
    const start = performance.now();
    const { effects, ...controls } = state;
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/store/interpret/v2', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, currentEffects: effects, audioFeatures: silentFeatures,
        controls: { ...controls, savedAudio: [], savedEq: [], youtubeWatch: false } })
    });
    const result = await response.json();
    if (!response.ok) throw new Error('Proxy HTTP ' + response.status + ' ' + result.code);
    const library = { audio: [], eq: [] };
    const expected = applyControls(state, actions, library);
    state = applyControls(state, parseControlResult(result).actions, library);
    console.log(live ? model : 'Fixture', prompt, Math.round(performance.now() - start), 'ms',
      state.tuning.pitch.semitones, state.effects.reverbMix, state.effects.bassDb, state.effects.trebleDb);
    assert.deepEqual(state, expected);
  }
} finally {
  server.close();
}
