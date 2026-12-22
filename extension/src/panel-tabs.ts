
import { observeDisplay } from './display-client';

const pageKey = 'moodshiftPanelPage';
const effectKey = 'moodshiftShapeEffect';
function tabs(root: HTMLElement, change: (id: string) => void, beforeChange?: (id: string) => void) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  function select(id: string, focus = false): void {
    const active = buttons.find(button => button.getAttribute('aria-controls') === id) ?? buttons[0];
    const target = active.getAttribute('aria-controls')!;
    beforeChange?.(target);
    for (const button of buttons) {
      const chosen = button === active;
      button.setAttribute('aria-selected', String(chosen));
      button.tabIndex = chosen ? 0 : -1;
      document.getElementById(button.getAttribute('aria-controls')!)!.hidden = !chosen;
    }
    if (focus) active.focus();
    change(target);
  }
  buttons.forEach((button, index) => {
    const id = button.getAttribute('aria-controls')!;
    button.addEventListener('click', () => select(id));
    button.addEventListener('keydown', event => {
      const last = buttons.length - 1;
      const next = { ArrowLeft: (index + last) % buttons.length, ArrowRight: (index + 1) % buttons.length, Home: 0, End: last }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(buttons[next].getAttribute('aria-controls')!, true);
    });
  });
  return { select };
}

export function mountPanelTabs(onLyrics: (open: boolean) => void, onView?: (listen: boolean) => void) {
  const scroll = document.querySelector<HTMLElement>('.page-scroll')!;
  const scrollPositions = new Map<string, number>();
  let page = 'page-listen';
  const updateLyrics = () => onLyrics(page === 'page-lyrics' && !document.getElementById('view-words')?.hidden);
  let effect = 'shape-tone';
  const heroControls = [
    { node: document.getElementById('settings-pitch')!, home: document.getElementById('home-pitch')!, effects: document.getElementById('effect-content-pitch')! },
    { node: document.getElementById('settings-reverb')!, home: document.getElementById('home-reverb')!, effects: document.getElementById('effect-content-space')! },
  ];
  function placeHeroControls(showEffects: boolean): void {
    for (const { node, home, effects } of heroControls) {
      const target = showEffects ? effects : home;
      if (node.parentElement !== target) target.prepend(node);
    }
  }
  const primary = tabs(document.querySelector('#primary-nav')!, id => {
    const changed = id !== page;
    page = id;
    placeHeroControls(id === 'page-shape');
    if (changed) scroll.scrollTop = scrollPositions.get(id) ?? 0;
    localStorage.setItem(pageKey, id);
    onView?.(id === 'page-listen');
    updateLyrics();
  }, id => {
    if (id !== page) scrollPositions.set(page, scroll.scrollTop);
  });
  const shape = tabs(document.querySelector('#effect-tabs')!, id => {
    if (id !== effect && page === 'page-shape') scroll.scrollTop = 0;
    effect = id;
    localStorage.setItem(effectKey, id);
  });
  const dialog = document.querySelector<HTMLDialogElement>('#settings-dialog')!;
  document.querySelector('#open-settings')!.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  document.querySelector('#stop')!.addEventListener('click', () => dialog.close());
  shape.select(localStorage.getItem(effectKey) ?? 'shape-tone');
  // A previous panel's selection must not opt a new panel into network lookups.
  const savedPage = localStorage.getItem(pageKey);
  primary.select(savedPage && savedPage !== 'page-lyrics' ? savedPage : 'page-listen');
  function openEffect(name: string, target?: string) {
      primary.select('page-shape');
      shape.select('shape-' + name);
      const control = target ? document.getElementById(target) : undefined;
      if (control) {
        const section = control.closest('details');
        if (section) section.open = true;
        control.scrollIntoView({ block: 'nearest' });
        control.focus({ preventScroll: true });
      } else document.getElementById('effect-tab-' + name)?.focus();
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-open-effect]')) {
    button.addEventListener('click', () => openEffect(button.dataset.openEffect!));
  }
  return { openEffect, openLyrics: globalThis.MOODSHIFT_OFFLINE
    ? (_showChords: boolean) => primary.select('page-lyrics', true) : mountLyricsTabs(primary, scroll, updateLyrics) };
}

function mountLyricsTabs(primary: ReturnType<typeof tabs>, scroll: HTMLElement, updateLyrics: () => void) {
  const lyrics = tabs(document.querySelector('#lyric-tabs')!, () => {
    scroll.scrollTop = 0;
    updateLyrics();
  });

  let previous: { lyricsOpen: boolean; chordsOpen: boolean } | undefined;
  observeDisplay(settings => {
    const destination = previous && (
      settings.chordsOpen !== previous.chordsOpen ? (settings.chordsOpen ? 'view-chords' : 'view-words')
        : settings.lyricsOpen !== previous.lyricsOpen ? (settings.lyricsOpen ? 'view-words' : 'view-chords') : undefined);
    previous = settings;
    if (destination) {
      primary.select('page-lyrics');
      lyrics.select(destination);
    }
  });
  return (showChords: boolean) => {
    primary.select('page-lyrics');
    lyrics.select(showChords ? 'view-chords' : 'view-words', true);
  };
}
