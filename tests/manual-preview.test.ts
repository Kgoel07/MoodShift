import { afterEach, describe, expect, it, vi } from 'vitest';
import { neutralEffects } from '../extension/src/shared/effects';
import { defaultTuning } from '../extension/src/shared/tuning';
import { silentFeatures, type CaptureStatus } from '../extension/src/shared/types';
import type { AudioCommand, Reply, WorkerCommand } from '../extension/src/shared/messages';

type Listener = (message: unknown, sender: object, reply: (response: Reply) => void) => unknown;
async function workerFixture(initial: 'original' | 'modified' = 'original', fail = false) {
  vi.resetModules();
  const listeners: Listener[] = [];
  const event = { addListener: vi.fn() };
  let status: Extract<CaptureStatus, { phase: 'capturing' }> = {
    phase: 'capturing', session: { id: 'test-session', tabId: 4, title: 'Fixture', muted: false },
    revision: 2, monitor: initial, features: silentFeatures, effects: { ...neutralEffects },
    tuning: defaultTuning(), outputPaused: false,
  };
  const sent: AudioCommand[] = [];
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'test-extension', getManifest: () => ({ version: '0.1.0' }),
      getURL: (path: string) => 'chrome-extension://test-extension/' + path,
      getContexts: async () => [{}], ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
      onInstalled: event, onMessage: { addListener: (listener: Listener) => listeners.push(listener) },
      sendMessage: async (message: AudioCommand & { target: string }) => {
        if (message.target !== 'audio') return;
        const { target, ...command } = message;
        sent.push(command as AudioCommand);
        if (fail || command.type !== 'READ' && 'sessionId' in command && command.sessionId !== status.session.id) {
          return { ok: false, message: 'Rejected edit' };
        }
        if (command.type === 'APPLY_EFFECTS') status = { ...status, revision: status.revision + 1, effects: { ...status.effects, ...command.patch } };
        if (command.type === 'SET_TUNING' || command.type === 'SET_REVERB') status = { ...status, revision: status.revision + 1 };
        if (command.type === 'SET_MONITOR') status = { ...status, monitor: command.monitor, revision: status.revision + 1 };
        return { ok: true, status };
      },
    },
    storage: { local: { set: vi.fn(async () => {}), get: async () => ({}) }, session: { get: async () => ({}) } },
    action: { onClicked: event }, commands: { onCommand: event },
    tabs: { onUpdated: event, onRemoved: event }, tabCapture: { onStatusChanged: event },
  });
  await import('../extension/src/background');
  const send = (command: WorkerCommand) => new Promise<Reply>(resolve => {
    for (const listener of listeners) listener({ ...command, target: 'worker' }, {}, resolve);
  });
  return { sent, send };
}

afterEach(() => vi.unstubAllGlobals());

describe('audition manual edits', () => {
  const sessionId = 'test-session';
  const edits = [
    { type: 'APPLY_EFFECTS', sessionId, patch: { bassDb: 3 }, previewLive: true },
    { type: 'SET_REVERB', sessionId, patch: { amount: 0.25 }, previewLive: true },
    { type: 'SET_TUNING', sessionId, edit: { kind: 'pitch', patch: { semitones: -2 } }, previewLive: true },
  ] satisfies WorkerCommand[];

  it.each(edits)('switches dry comparison after the acknowledged $type', async edit => {
    const { send, sent } = await workerFixture();
    const reply = await send(edit);
    expect(reply).toMatchObject({ ok: true, status: { monitor: 'modified' } });
    expect(sent.map(m => m.type)).toEqual([edit.type, 'SET_MONITOR']);
    expect(sent[1]).toMatchObject({ sessionId, monitor: 'modified', baseRevision: 3 });
  });

  it('preserves dry comparison for edits without a manual preview flag', async () => {
    const { send, sent } = await workerFixture();
    const reply = await send({ type: 'APPLY_EFFECTS', sessionId, patch: { bassDb: 3 } });
    expect(reply).toMatchObject({ ok: true, status: { monitor: 'original' } });
    expect(sent.map(m => m.type)).toEqual(['APPLY_EFFECTS']);
  });

  it('does not switch an already modified mix or a rejected edit', async () => {
    const live = await workerFixture('modified');
    await live.send(edits[0]);
    expect(live.sent.map(m => m.type)).toEqual(['APPLY_EFFECTS']);
    const rejected = await workerFixture('original', true);
    expect(await rejected.send(edits[0])).toMatchObject({ ok: false });
    expect(rejected.sent.map(m => m.type)).toEqual(['APPLY_EFFECTS']);
  });
});
