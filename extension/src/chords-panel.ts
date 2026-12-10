import { chordPositionAt, guitarFrets, livePlaybackChanged, liveChordPort, LiveChordTimeline, pianoNotes,
  type ChordEvent, type LiveChordSample } from './shared/chords';
import { type PlayerPlayback } from './shared/lyrics';
import { observeDisplay, setDisplay } from './display-client';

const pianoKeys = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const element = (tag: string, content: string) => {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
};

function piano(chord: string): HTMLElement {
  const notes = pianoNotes(chord);
  if (!notes) return element('p', 'Diagram unavailable');
  const keyboard = element('div', '');
  keyboard.className = 'chord-piano';
  keyboard.setAttribute('aria-hidden', 'true');
  for (const note of pianoKeys) {
    const key = element('span', '');
    if (note.includes('♯')) key.className = 'black-key';
    if (notes.includes(note)) key.dataset.played = 'true';
    keyboard.append(key);
  }
  const diagram = element('div', '');
  diagram.append(keyboard, element('p', notes.join(' · ')));
  return diagram;
}

function guitar(chord: string): HTMLElement {
  const frets = guitarFrets(chord);
  if (!frets) return element('p', 'Diagram unavailable');
  const base = Math.max(1, Math.max(...frets) - 3);
  const grid = element('div', '');
  grid.className = 'chord-guitar';
  grid.setAttribute('role', 'img');
  grid.setAttribute('aria-label', `Low E to high E: ${frets.map(fret => fret < 0 ? 'muted' : fret || 'open').join(', ')}`);
  for (const fret of frets) grid.append(element('span', fret < 0 ? '×' : fret === 0 ? '○' : ' '));
  for (let row = base; row < base + 4; row++) {
    for (const fret of frets) {
      grid.append(element('span', fret === row ? '●' : ''));
    }
  }
  const diagram = element('div', '');
  diagram.append(grid, element('p', `Fret ${base} · E A D G B E`));
  return diagram;
}

export function mountChords(root: HTMLElement, onPreview: (chord?: string, upcoming?: boolean) => void) {
  const details = root as HTMLDetailsElement;
  const status = root.querySelector('#chords-status')!;
  const content = root.querySelector<HTMLElement>('#chords-content')!;
  const progression = root.querySelector<HTMLElement>('#chord-progression')!;
  const current = root.querySelector('#chord-current')!;
  const next = root.querySelector('#chord-next')!;
  const diagrams = root.querySelector('#chord-diagrams')!;
  const retry = root.querySelector<HTMLButtonElement>('#chords-retry')!;
  let playback: PlayerPlayback | null = null;
  let captureId: string | undefined;
  let preview = false;

  let livePort: chrome.runtime.Port | undefined;
  let liveUnavailable = false;
  let outputDelay = 0;
  const liveTimeline = new LiveChordTimeline();
  let events: ChordEvent[] | undefined;
  let buttons: HTMLElement[] = [];
  let selected: number | undefined;
  let highlighted = -1;
  let drawn = '';

  const open = () => details.open && !document.hidden && !details.closest('[hidden]');

  function disconnectLive(): void {
    const port = livePort;
    livePort = undefined;
    port?.disconnect();
    liveTimeline.clear();
    outputDelay = 0;
    liveUnavailable = false;
  }

  function connectLive(sessionId: string): void {
    const port = chrome.runtime.connect({ name: liveChordPort + sessionId });
    livePort = port;
    port.onMessage.addListener((sample: LiveChordSample) => {
      if (livePort !== port) return;
      outputDelay = sample.outputDelay;
      liveTimeline.update(sample);
      render();
    });
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      if (livePort !== port) return;
      disconnectLive();
      liveUnavailable = true;
      render();
    });
  }

  function showDiagram(chord?: string): void {
    if ((chord ?? '') === drawn) return;
    drawn = chord ?? '';
    diagrams.replaceChildren();
    if (chord) diagrams.append(element('h3', chord), element('h4', 'Guitar'), guitar(chord), element('h4', 'Piano'), piano(chord));
  }

  function render(): void {
    const visible = Boolean(captureId && !playback?.ad);
    const found = liveTimeline.events;
    const position = chordPositionAt(found, (performance.timeOrigin + performance.now()) / 1000 - outputDelay);
    retry.hidden = !visible || !liveUnavailable;
    const message = !captureId ? 'Select a playing tab with the MoodShift icon.'
      : playback?.ad ? 'Chord estimates will resume after the ad.'
      : liveUnavailable ? 'Could not start chord estimation. Try again.'
      : position.current >= 0 ? 'Locally estimated chords' : 'Listening for chords…';
    if (status.textContent !== message) status.textContent = message;

    onPreview(visible ? found[position.current]?.chord : undefined);

    content.hidden = !visible || !found.length;
    if (found !== events) {
      const pinned = selected !== undefined ? events?.[selected]?.startTime : undefined;
      const pinnedIndex = pinned === undefined ? -1 : found.findIndex(event => event.startTime === pinned);
      const hadFocus = pinnedIndex >= 0 && progression.contains(document.activeElement);
      events = found;
      selected = pinnedIndex < 0 ? undefined : pinnedIndex;
      highlighted = -1;
      buttons = found.map(({ chord }, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = chord;
        button.setAttribute('aria-label', `Estimated chord ${chord}`);
        button.addEventListener('click', () => {
          selected = selected === index ? undefined : index;
          render();
        });
        return button;
      });
      progression.replaceChildren(...buttons);
      if (hadFocus) buttons[pinnedIndex]?.focus({ preventScroll: true });
    }
    current.textContent = visible ? found[position.current]?.chord ?? '—' : '—';
    next.textContent = visible ? found[position.next]?.chord ?? '—' : '—';
    if (!found.length || !visible) {
      showDiagram();
      return;
    }
    if (highlighted !== position.current) {
      buttons[highlighted]?.removeAttribute('aria-current');
      highlighted = position.current;
      const active = buttons[highlighted];
      if (active) {
        active.setAttribute('aria-current', 'true');
        centerActive();
      }
    }
    const previous = progression.querySelector('[aria-pressed="true"]');
    previous?.setAttribute('aria-pressed', 'false');
    if (selected !== undefined) buttons[selected].setAttribute('aria-pressed', 'true');
    showDiagram(found[selected ?? position.current]?.chord);
  }

  function centerActive(): void {
    const active = buttons[highlighted];
    if (active && selected === undefined && progression.clientWidth) {
      progression.scrollLeft = active.offsetLeft - (progression.clientWidth - active.clientWidth) / 2;
    }
  }

  new ResizeObserver(centerActive).observe(progression);

  function sync(): void {
    const active = open() || (preview && !document.hidden);
    if (!active || !captureId || playback?.ad) disconnectLive();
    else if (!livePort && !liveUnavailable) connectLive(captureId);
    if (active) render();
    else onPreview();
  }
  let displayReady = false;
  observeDisplay(settings => { details.open = settings.chordsOpen; displayReady = true; sync(); });
  details.addEventListener('toggle', () => {
    sync();
    if (displayReady) void setDisplay('chords.open', details.open).catch(() => undefined);
  });
  const observer = new MutationObserver(sync);
  for (const id of ['page-lyrics', 'view-chords']) {
    const parent = document.getElementById(id);
    if (parent) observer.observe(parent, { attributes: true, attributeFilter: ['hidden'] });
  }
  document.addEventListener('visibilitychange', sync);
  retry.addEventListener('click', () => {
    liveUnavailable = false;
    sync();
  });
  return {
    setPreview(enabled: boolean) { preview = enabled; sync(); },
    setCapture(id?: string): void {
      if (captureId === id) return;
      disconnectLive();
      captureId = id;
      playback = null;
      sync();
    },
    setPlayback(update: PlayerPlayback | null, _nextLineTime?: number) {
      if (livePlaybackChanged(playback, update)) disconnectLive();
      playback = update;
      sync();
    },
  };
}
