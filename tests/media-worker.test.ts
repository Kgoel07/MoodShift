import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('routes navigation for only the captured tab after worker startup with no page watcher', async () => {
  const updated = { addListener: vi.fn() };
  const event = { addListener: vi.fn() };
  const session = { id: 'live', tabId: 7, platform: 'youtube', videoKey: 'first' };
  const sendMessage = vi.fn(async (_message: unknown) =>
    ({ ok: true, status: { phase: 'capturing', session } }));
  vi.stubGlobal('chrome', {
    runtime: { onInstalled: event, getURL: (path: string) => path, getManifest: () => ({ version: '0.1.1' }),
      onMessage: event, sendMessage, ContextType: {}, getContexts: async () => [{}] },
    commands: { onCommand: event }, action: { onClicked: event },
    tabs: { onUpdated: updated, onRemoved: event }, tabCapture: { onStatusChanged: event },
    storage: { session: { set: vi.fn() } },
  });
  await import('../extension/src/background');
  const navigate = updated.addListener.mock.calls[0][0];
  navigate(42, { url: 'https://www.youtube.com/watch?v=unrelated' }, {});
  navigate(7, { url: 'https://www.youtube.com/watch?v=next&list=playlist' }, {});
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    target: 'audio', type: 'UPDATE_TAB', sessionId: 'live', videoKey: 'next',
  })));
  expect(sendMessage).not.toHaveBeenCalledWith(expect.objectContaining({ videoKey: 'unrelated' }));
});
