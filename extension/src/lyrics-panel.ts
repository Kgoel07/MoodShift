import { LyricsSession } from './lyrics-session';
import { activeLyric, playbackKey, trackKey, validSong, youtubePlaybackPort, type LyricLine, type LyricRecording, type LyricsCancel, type LyricsRequest,
  type LyricsResult, type PlayerPlayback } from './shared/lyrics';
import type { CaptureSession } from './shared/types';
import type { AudioTiming } from './shared/tuning';
import { installMediaSessionBridge } from './media-session-bridge';
import { calibratedLyricsPosition, captionRecordingOffset, recordingTiming, PlaybackTimeline } from './playout-timing';
import { clampLyricsCorrection } from './shared/display-settings';
import { observeDisplay, setDisplay } from './display-client';
import { canUseCaptions, currentCaptions } from './player-captions';

const correctionKey = 'lyricsCorrections';
type Correction = { title: string; artist: string };
const now = () => performance.timeOrigin + performance.now();

export function mountLyrics(root: HTMLElement, onPlayback: (playback: PlayerPlayback | null, sourcePlayback: PlayerPlayback | null, currentLine?: string) => void) {
  const form = root.querySelector<HTMLFormElement>('#lyrics-search')!;
  const options = root.querySelector<HTMLDetailsElement>('#lyric-options')!;
  const title = root.querySelector<HTMLInputElement>('#lyrics-title')!;
  const artist = root.querySelector<HTMLInputElement>('#lyrics-artist')!;
  const search = root.querySelector<HTMLButtonElement>('#lyrics-submit')!;
  const status = root.querySelector<HTMLParagraphElement>('#lyrics-status')!;
  const versions = root.querySelector<HTMLDetailsElement>('#lyric-versions')!;
  const versionList = root.querySelector<HTMLDivElement>('#lyric-version-list')!;
  const viewport = root.querySelector<HTMLDivElement>('#lyrics-viewport')!;
  const follow = root.querySelector<HTMLInputElement>('#lyrics-follow')!;
  const offset = root.querySelector<HTMLInputElement>('#lyrics-offset')!;
  const session = new LyricsSession();
  const timeline = new PlaybackTimeline();

  let source: CaptureSession | undefined;
  let connection: chrome.runtime.Port | undefined;
  let connecting: symbol | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let reconnectAttempts = 0;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let cooldownTimer: ReturnType<typeof setTimeout> | undefined;
  let edited = false;
  let editing = false;
  let allowSearchAt = 0;
  let lines: LyricLine[] = [];
  let lineElements: HTMLParagraphElement[] = [];
  let active = -1;
  let timing: AudioTiming | undefined;
  let captionFallback: string | undefined;
  let captionOffset: number | undefined;
  let activeLookup: string | undefined;

  function refreshControls(): void {
    form.hidden = session.playback === null;
    options.hidden = form.hidden;
    search.disabled = !session.canSearch || Date.now() < allowSearchAt;
  }

  function clearLyrics(): void {
    versions.hidden = true;
    versions.open = false;
    versionList.replaceChildren();
    clearLyricContent();
  }

  function clearLyricContent(): void {
    if (captionFallback || lines.length) requestCaptions(false);
    captionFallback = undefined;
    captionOffset = undefined;
    active = -1;
    lines = [];
    lineElements = [];
    viewport.replaceChildren();
    viewport.hidden = true;
    viewport.setAttribute('aria-label', 'Song lyrics');
    follow.disabled = true;
  }

  function requestCaptions(enabled: boolean): void {
    try { connection?.postMessage({ type: 'captions', enabled }); } catch { /* The player navigated. */ }
  }

  function cancelLookup(): void {
    if (!activeLookup) return;
    void chrome.runtime.sendMessage({ target: 'lyrics', cancel: activeLookup } satisfies LyricsCancel).catch(() => undefined);
    activeLookup = undefined;
  }

  function centerActive(): void {
    if (!follow.checked || !viewport.clientHeight) return;
    const line = lineElements[active];
    if (line?.hidden) return;
    viewport.scrollTop = line ? line.offsetTop - (viewport.clientHeight - line.clientHeight) / 2 : 0;
  }

  new ResizeObserver(centerActive).observe(viewport);

  function highlight(): void {
    const playback = session.playback;
    const correction = clampLyricsCorrection(offset.valueAsNumber);
    if (!playback) {
      onPlayback(null, null);
      return;
    }
    const automatic = timing?.playoutSeconds ?? 0;
    const basePosition = timeline.position(playback, now(), automatic);
    const recording = recordingTiming(playback);
    if (!recording && lines.length && playback.captions?.length && captionOffset === undefined) {
      captionOffset = captionRecordingOffset(lines, playback.captions);
      if (captionOffset !== undefined && status.textContent === 'Synchronized lyrics') status.textContent = 'Synchronized lyrics · Aligned to player captions';
    }
    const position = calibratedLyricsPosition(playback, basePosition, correction, recording?.offset ?? captionOffset);
    const aligned = { ...playback, position };
    const outsideRecording = recording && position >= recording.duration;
    const index = aligned.ad || position < 0 || outsideRecording ? -1 : activeLyric(lines, aligned, 0);
    const captionPosition = basePosition - correction * playback.rate;
    const caption = captionFallback && !aligned.ad && captionPosition >= 0
      ? currentCaptions(playback.captions ?? [], captionPosition) : undefined;
    onPlayback(playback, playback, lines[index]?.text || caption);
    if (captionFallback) {
      const captionText = caption ?? '';
      const available = !!playback.captions?.length;
      const captionStatus = available ? 'Page captions' : captionFallback;
      if (status.textContent !== captionStatus) status.textContent = captionStatus;
      viewport.setAttribute('aria-label', 'Page captions');
      if (viewport.textContent !== captionText) viewport.textContent = captionText;
      viewport.hidden = !captionText;
    }
    if (!lines.length) return;
    if (index === active) return;
    lineElements[active]?.removeAttribute('aria-current');
    active = index;
    if (lines[index]?.text) lineElements[index].setAttribute('aria-current', 'true');
    centerActive();
  }

  function show(result: LyricsResult): void {
    clearLyricContent();
    switch (result.kind) {
      case 'synced':
        const recording = session.playback && recordingTiming(session.playback);
        status.textContent = recording ? 'Synchronized lyrics · Matched to video intro' : 'Synchronized lyrics';
        lines = result.lines;
        lineElements = lines.map(({ text }) => {
          const line = document.createElement('p');
          line.textContent = text;
          line.hidden = !text;
          return line;
        });
        viewport.replaceChildren(...lineElements);
        viewport.hidden = false;
        follow.disabled = false;
        if (!recording) requestCaptions(true);
        highlight();
        break;
      case 'plain': {
        status.textContent = 'Plain lyrics · Timing unavailable';
        const plain = document.createElement('p');
        plain.textContent = result.text;
        viewport.replaceChildren(plain);
        viewport.hidden = false;
        break;
      }
      case 'instrumental': status.textContent = 'This track is listed as instrumental.'; break;
      case 'invalid': status.textContent = 'Lyrics unavailable · Enter the title and artist to search.'; break;
      case 'missing': status.textContent = 'Lyrics unavailable · No matching recording found.'; break;
      case 'error': status.textContent = 'Could not load lyrics. Try again shortly.'; break;
      case 'limited': {
        allowSearchAt = result.retryAt;
        const wait = Math.max(1000, Math.ceil(allowSearchAt - Date.now()));
        const notice = 'Please wait a moment before searching again.';
        status.textContent = notice;
        clearTimeout(cooldownTimer);
        cooldownTimer = setTimeout(() => {
          if (status.textContent === notice && Date.now() >= allowSearchAt) status.textContent = 'You can retry the lyric search.';
          refreshControls();
        }, Math.min(2_147_483_647, wait));
        break;
      }
    }
    if (canUseCaptions(result)) {
      captionFallback = status.textContent;
      requestCaptions(true);
      highlight();
    }
    refreshControls();
  }

  function showRecordings(recordings: LyricRecording[], saved: unknown, key: string, uncertain: boolean): void {
    const selected = recordings.find(recording => recording.id === saved) ?? recordings[0];
    const choose = (recording: LyricRecording) => {
      show(recording.lyrics);
      for (const button of versionList.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.id === String(recording.id)));
      }
    };
    for (const recording of recordings) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.id = String(recording.id);
      const title = document.createElement('strong');
      title.textContent = `${recording.title} · ${recording.artist}`;
      const details = document.createElement('span');
      const seconds = Math.round(recording.duration);
      const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      details.textContent = [recording.album || 'Unknown album', duration,
        recording.lyrics.kind === 'synced' ? 'Synchronized' : 'Plain lyrics'].join(' · ');
      button.append(title, details);
      button.addEventListener('click', () => {
        choose(recording);
        versions.open = false;
        versions.querySelector('summary')?.focus();
        if (recording.id > 0) void chrome.storage.local.set({ [key]: recording.id }).catch(() => undefined);
      });
      versionList.append(button);
    }
    choose(selected);
    if (uncertain && selected.id !== saved) status.textContent = 'Multiple recordings found. Showing the closest match.';
    versions.hidden = false;
  }

  async function find(revision: number, retry: boolean): Promise<void> {
    if (!session.canSearch || !session.acceptsLookup(revision)) return;
    cancelLookup();
    const playback = session.playback!;
    const { album, duration } = playback.song;
    const recording = recordingTiming({ ...playback, song: { ...playback.song, title: title.value.trim(), artist: artist.value.trim() } });
    const query = { title: title.value.trim(), artist: artist.value.trim(), duration: recording?.duration ?? duration,
      album: edited ? undefined : album };
    if (!validSong(query)) {
      show({ kind: 'invalid' });
      return;
    }
    clearLyrics();
    status.textContent = 'Finding lyrics…';
    const requestId = activeLookup = crypto.randomUUID();
    try {
      const result: LyricsResult = await chrome.runtime.sendMessage({
        target: 'lyrics', query, retry, requestId,
      } satisfies LyricsRequest);
      if (!session.acceptsLookup(revision)) return;
      if ((result.kind === 'synced' || result.kind === 'plain') && result.recordings?.length) {
        const key = 'lyricsVersion:' + JSON.stringify([playbackKey(session.playback), trackKey(query.title), trackKey(query.artist)]);
        const saved = await chrome.storage.local.get(key).then(values => values[key]).catch(() => undefined);
        if (session.acceptsLookup(revision)) showRecordings(result.recordings, saved, key, result.uncertain === true);
      } else show(result);
      if (result.kind !== 'error' && result.kind !== 'limited') session.finishLookup(revision);
    } catch {
      if (session.acceptsLookup(revision)) show({ kind: 'error' });
    } finally {
      if (activeLookup === requestId) activeLookup = undefined;
    }
  }

  function receive(id: string, update: PlayerPlayback | null): void {
    const previousTrack = playbackKey(session.playback);
    const outcome = session.receive(id, update);
    if (outcome === 'ignored') return;
    if (update && !update.ad) timeline.sample(update, now());
    if (outcome === 'playback' && update) {
      highlight();
      return;
    }
    clearTimeout(searchTimer);
    cancelLookup();
    clearLyrics();
    refreshControls();
    highlight();
    if (!update) {
      title.value = '';
      artist.value = '';
      status.textContent = 'Waiting for a player on the selected tab…';
      return;
    }

    const track = playbackKey(update)!;
    if (previousTrack !== track) {
      edited = false;
      editing = false;
    }
    if (editing) return;
    if (!edited) {
      title.value = update.song.title.slice(0, 200);
      artist.value = update.song.artist.slice(0, 200);
    }
    if (update.ad || !update.song.duration) {
      status.textContent = update.ad ? 'Lyrics will resume after the ad.' : 'Lyrics will appear when the track starts.';
      return;
    }
    scheduleLookup();
  }

  function scheduleLookup(): void {
    if (!session.needsLookup || editing) return;
    const track = playbackKey(session.playback)!;
    status.textContent = 'Finding lyrics…';
    const revision = session.invalidateLookup();
    searchTimer = setTimeout(async () => {
      try {
        const stored = await chrome.storage.session.get(correctionKey);
        const corrections = stored[correctionKey] as Record<string, Correction> | undefined;
        const correction = corrections?.[track];
        if (!session.acceptsLookup(revision)) return;
        if (correction && !edited) {
          title.value = correction.title;
          artist.value = correction.artist;
          edited = true;
        }
      } catch {
        // Storage is optional for current playback.
      }
      void find(revision, false);
    }, 700);
  }

  async function connect(): Promise<void> {
    if (!source || connection || connecting) return;
    clearTimeout(reconnectTimer);
    const { id, tabId } = source;
    const attempt = connecting = Symbol();
    const target = { tabId, frameIds: [0] };
    await Promise.allSettled([
      chrome.scripting.executeScript({ target, func: installMediaSessionBridge, world: 'MAIN' }),
      chrome.scripting.executeScript({ target, files: ['youtube-playback.js'] }),
    ]);
    if (connecting !== attempt || source?.id !== id) return;
    connecting = undefined;
    const port = chrome.tabs.connect(tabId, { name: youtubePlaybackPort, frameId: 0 });
    connection = port;
    port.onMessage.addListener((update: PlayerPlayback | null) => {
      if (connection !== port) return;
      reconnectAttempts = 0;
      receive(id, update);
    });
    port.onDisconnect.addListener(() => {
      const failed = chrome.runtime.lastError;
      if (connection !== port) return;
      connection = undefined;
      receive(id, null);
      if (failed && reconnectAttempts++ < 3) reconnectTimer = setTimeout(() => void connect(), 400 * reconnectAttempts);
      else if (failed) status.textContent = 'Couldn’t read this player. Click musicmonkey on the playing tab to reconnect.';
    });
  }

  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (tabId !== source?.tabId) return;
    if (change.status === 'loading') {
      clearTimeout(reconnectTimer);
      const previous = connection;
      connection = undefined;
      connecting = undefined;
      reconnectAttempts = 0;
      previous?.disconnect();
      receive(source.id, null);
    }
    if (change.status === 'complete') {
      reconnectAttempts = 0;
      void connect();
    }
  });

  for (const input of [title, artist]) {
    input.addEventListener('input', () => {
      edited = true;
      editing = true;
      clearTimeout(searchTimer);
      cancelLookup();
      session.invalidateLookup();
      clearLyrics();
      status.textContent = 'Search to apply your song details.';
    });
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const playback = session.playback;
    if (!playback || !session.canSearch || search.disabled || activeLookup) return;
    clearTimeout(searchTimer);
    const revision = session.invalidateLookup();
    editing = false;
    const correction = { title: title.value.trim(), artist: artist.value.trim() };
    if (validSong({ ...correction, duration: playback.song.duration })) {
      edited = true;
      void chrome.storage.session.get(correctionKey).then(values => {
        const track = playbackKey(playback)!;
        const entries = Object.entries(values[correctionKey] ?? {}).filter(([id]) => id !== track);
        return chrome.storage.session.set({
          [correctionKey]: Object.fromEntries([...entries.slice(-11), [track, correction]]),
        });
      }).catch(() => undefined);
    }
    void find(revision, true);
  });

  let savedOffset: number | undefined;
  observeDisplay(preference => {
    if (savedOffset !== preference.lyricsOffset) offset.value = String(preference.lyricsOffset);
    savedOffset = preference.lyricsOffset;
    follow.checked = preference.lyricsFollow;
    highlight();
    centerActive();
  });
  offset.addEventListener('input', highlight);
  offset.addEventListener('change', () => {
    const value = clampLyricsCorrection(offset.valueAsNumber);
    offset.value = String(value);
    void setDisplay('lyrics.offset', value).catch(() => undefined);
    highlight();
  });
  follow.addEventListener('change', () => {
    centerActive();
    void setDisplay('lyrics.follow', follow.checked).catch(() => undefined);
  });
  function pauseFollow(): void {
    if (!follow.checked || follow.disabled) return;
    follow.checked = false;
    void setDisplay('lyrics.follow', false).catch(() => undefined);
  }
  for (const event of ['wheel', 'touchstart']) {
    viewport.addEventListener(event, pauseFollow, { passive: true });
  }
  viewport.addEventListener('keydown', event => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) pauseFollow();
  });

  function setVisible(open: boolean): void {
    if (!session.setVisible(open)) return;
    refreshControls();
    if (open) scheduleLookup();
    else {
      clearTimeout(searchTimer);
      cancelLookup();
    }
  }
  window.addEventListener('pagehide', () => setVisible(false));
  return {
    setVisible,
    setTiming(next?: AudioTiming): void {
      if (timing?.playoutSeconds === next?.playoutSeconds) return;
      timing = next;
      highlight();
    },
    setSource(next?: CaptureSession): void {
      if (next?.id === source?.id) return;
      const old = connection;
      connection = undefined;
      connecting = undefined;
      old?.disconnect();
      clearTimeout(reconnectTimer);
      reconnectAttempts = 0;
      source = next;
      session.setSource(next?.id);
      timeline.reset();
      highlight();
      clearTimeout(searchTimer);
      cancelLookup();
      clearLyrics();
      title.value = '';
      artist.value = '';
      refreshControls();
      status.textContent = next
        ? 'Waiting for a player on the selected tab…'
        : 'Select a playing tab with the musicmonkey icon.';
      void connect();
    },
  };
}
