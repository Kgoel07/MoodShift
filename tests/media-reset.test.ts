import { afterEach, expect, it, vi } from 'vitest';
import { videoKey } from '../extension/src/shared/track';
import { neutralEffects } from '../extension/src/shared/effects';
import { defaultTuning } from '../extension/src/shared/tuning';
import type { Reply } from '../extension/src/shared/messages';

const graph = vi.hoisted(() => ({ setEffects: vi.fn(), setTuning: vi.fn(), setReverb: vi.fn(), disconnect: vi.fn() }));
vi.mock('../extension/src/audio-engine', () => ({ AudioEngine: class { constructor() { return graph; } } }));
vi.mock('../extension/src/eq-spectrum', () => ({ EqSpectrum: class { setSource() {} } }));
vi.mock('../extension/src/audio-features', () => ({ AudioFeaturesMeter: class {}, SpectrumMeter: class {} }));

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('clears live DSP and speed without replacing capture, and rejects stale messages', async () => {
  vi.useFakeTimers();
  const sendMessage = vi.fn(async () => ({ state: 'active', rate: 0.85 }));
  const addListener = vi.fn();
  vi.stubGlobal('chrome', { runtime: { sendMessage, onConnect: { addListener: vi.fn() }, onMessage: { addListener } } });
  vi.stubGlobal('BroadcastChannel', class {});
  vi.stubGlobal('AudioContext', class extends EventTarget { state = 'running'; close() {} });
  const track = Object.assign(new EventTarget(), { readyState: 'live', stop: vi.fn() });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({
    getAudioTracks: () => [track], getTracks: () => [track],
  }) } });
  await import('../extension/src/offscreen');
  const request = (type: string, fields = {}) => new Promise<Reply>(resolve =>
    addListener.mock.calls[0][0]({ target: 'audio', sessionId: 'live', type, ...fields }, {}, resolve));
  const tuning = defaultTuning();
  tuning.pitch = { enabled: true, semitones: 3 };
  tuning.eq.enabled = false;
  expect((await request('START', { session: { id: 'live', tabId: 12, platform: 'youtube', videoKey: 'first' }, tuning })).ok).toBe(true);
  await request('APPLY_EFFECTS', { patch: { bassDb: 5, distortion: 0.2 } });
  const mix = await request('SET_REVERB', { patch: { preset: 'slowed' } });
  if (!mix.ok || mix.status.phase !== 'capturing') throw Error('Mix failed');
  expect(mix.status.reverb?.speed.state).toBe('active');
  expect((await request('MEDIA_CHANGED', { sessionId: 'old' })).ok).toBe(false);
  const result = await request('MEDIA_CHANGED');
  expect(result).toMatchObject({ ok: true, status: { phase: 'capturing', session: { id: 'live' },
    effects: neutralEffects, tuning: defaultTuning(), reverb: { speed: { state: 'idle' } } } });
  expect(graph.setEffects).toHaveBeenLastCalledWith(neutralEffects);
  expect(graph.setTuning).toHaveBeenLastCalledWith(defaultTuning());
  expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'SYNC_REVERB_RATE', enabled: false }));
  expect(track.stop).not.toHaveBeenCalled();
  expect((await request('APPLY_EFFECTS', { baseRevision: mix.status.revision, patch: { bassDb: 6 } })).ok).toBe(false);
  // Browser-only navigation must work without the content script. A delayed
  // duplicate from the watcher must preserve edits made on the second song.
  const bass = () => request('APPLY_EFFECTS', { patch: { bassDb: 5 } });
  const update = (url: string) => request('UPDATE_TAB', { videoKey: videoKey(url) });
  await bass();
  expect(await update('https://www.youtube.com/watch?v=first&t=20')).toMatchObject({
    status: { effects: { bassDb: 5 } },
  });
  expect(await update('https://www.youtube.com/watch?v=second&list=queue')).toMatchObject({
    status: { effects: neutralEffects, session: { mediaRevision: 2 } },
  });
  await bass();
  expect(await request('MEDIA_CHANGED', { videoKey: 'second' })).toMatchObject({
    status: { effects: { bassDb: 5 }, session: { mediaRevision: 2 } },
  });
  expect(await request('MEDIA_CHANGED', { videoKey: 'third' })).toMatchObject({
    status: { effects: neutralEffects, session: { mediaRevision: 3 } },
  });
  await request('UPDATE_TAB', { platform: 'spotify', title: 'First • Artist' });
  await bass();
  expect(await request('UPDATE_TAB', { title: 'Second • Artist' })).toMatchObject({
    status: { effects: neutralEffects, session: { mediaRevision: 4 } },
  });
  await request('STOP');
  expect(track.stop).toHaveBeenCalledOnce();
});
