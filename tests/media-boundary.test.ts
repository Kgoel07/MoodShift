import { afterEach, expect, it, vi } from 'vitest';
import { watchMedia } from '../extension/src/media-boundary';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function fixture(url: string) {
  vi.useFakeTimers();
  const location = new URL(url);
  const send = vi.fn(async (_message: unknown) => ({ ok: true }));
  const state = { ad: false, track: '/track/one', title: 'Song', artist: 'Singer' };
  const player = { isConnected: true, matches: () => state.ad };
  class Media extends EventTarget {
    paused = false;
    ended = false;
    matches() { return true; }
  }
  const media = new Media();
  const doc = Object.assign(media, {
    title: 'Song', head: {}, querySelectorAll: () => [media],
    querySelector: (selector: string) => selector === '#movie_player' ? player
      : selector.includes('context-item-link') ? { getAttribute: () => state.track } : null,
  });
  let mutate!: () => void;
  vi.stubGlobal('MutationObserver', class {
    constructor(callback: () => void) { mutate = callback; }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLMediaElement', Media);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('location', location);
  vi.stubGlobal('navigator', { mediaSession: { metadata: state } });
  vi.stubGlobal('chrome', { runtime: { sendMessage: send, onMessage: { addListener: vi.fn(), removeListener: vi.fn() } } });
  watchMedia('current');
  return { send, state, doc, location, mutate, emit: (type: string) => media.dispatchEvent(new Event(type)) };
}

it('resets on YouTube ad entry and exit, including mid-roll with unchanged video ID', () => {
  const { state, send, mutate } = fixture('https://www.youtube.com/watch?v=first');
  state.ad = true;
  mutate();
  mutate();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith({ target: 'worker', type: 'MEDIA_CHANGED', sessionId: 'current' });
  state.ad = false;
  mutate();
  expect(send).toHaveBeenCalledTimes(2);
});

it('distinguishes playlist navigation from seeking and pausing', () => {
  const { location, send, emit } = fixture('https://www.youtube.com/watch?v=first');
  location.search = '?v=first&t=32';
  for (const name of ['pause', 'seeking', 'playing', 'yt-navigate-finish']) emit(name);
  expect(send).not.toHaveBeenCalled();
  location.search = '?v=second';
  emit('yt-navigate-finish');
  expect(send).toHaveBeenCalledTimes(1);
});

it('uses Spotify playback links independently of browsing and detects ad titles', () => {
  const { state, location, send, mutate, doc } = fixture('https://open.spotify.com/');
  location.pathname = '/search';
  mutate();
  expect(send).not.toHaveBeenCalled();
  state.track = '/track/two';
  vi.advanceTimersByTime(500);
  expect(send).toHaveBeenCalledTimes(1);
  doc.title = 'Advertisement';
  mutate();
  expect(send).toHaveBeenCalledTimes(2);
});

it('handles ended, reused players, repeated attachment and document cleanup', () => {
  const { send, state, emit } = fixture('https://example.org');
  watchMedia('current');
  emit('ended');
  expect(send).toHaveBeenCalledTimes(1);
  state.artist = 'Different singer';
  vi.advanceTimersByTime(1000);
  expect(send).toHaveBeenCalledTimes(2);
  window.dispatchEvent(new Event('pagehide'));
  emit('ended');
  expect(send).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
});
