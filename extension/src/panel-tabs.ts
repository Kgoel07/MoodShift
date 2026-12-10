
import { observeDisplay, setDisplay } from './display-client';
import { readHomeLayout, type HomeSection } from './shared/home-layout';

const pageKey = 'moodshiftPanelPage';
const effectKey = 'moodshiftShapeEffect';
const pinKeys: Record<string, HomeSection> = {
  tone: 'equalizer', space: 'reverb', pitch: 'pitch', grit: 'controls',
  stems: 'stems',
};

function tabs(root: HTMLElement, change: (id: string) => void) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  function select(id: string, focus = false): void {
    const active = buttons.find(button => button.getAttribute('aria-controls') === id) ?? buttons[0];
    for (const button of buttons) {
      const chosen = button === active;
      button.setAttribute('aria-selected', String(chosen));
      button.tabIndex = chosen ? 0 : -1;
      document.getElementById(button.getAttribute('aria-controls')!)!.hidden = !chosen;
    }
    if (focus) active.focus();
    change(active.getAttribute('aria-controls')!);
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

export function mountPanelTabs(onView: (listen: boolean) => void) {
  const scroll = document.querySelector<HTMLElement>('.page-scroll')!;
  const pinnedRoot = document.querySelector<HTMLElement>('#pinned-controls')!;
  const footerStatus = document.querySelector('#feedback')!;
  const scrollPositions = new Map<string, number>();
  let page = 'page-listen';
  let effect = 'shape-tone';
  let layout = readHomeLayout(undefined);
  const pins = [...document.querySelectorAll<HTMLInputElement>('[data-pin]')].map(toggle => {
    const name = toggle.dataset.pin!;
    const key = pinKeys[name];
    const controls = document.getElementById('effect-content-' + name)!;
    const slot = controls.parentElement!;
    const card = document.createElement('details');
    card.className = 'pinned-effect';
    const label = document.createElement('summary');
    label.textContent = toggle.parentElement!.textContent!.trim().replace(/^Pin | to Listen$/g, '');
    card.append(label);
    pinnedRoot.append(card);
    toggle.addEventListener('change', async () => {
      const checked = toggle.checked;
      toggle.disabled = true;
      try {
        await setDisplay('home.' + key, checked);
        layout[key] = checked;
      } catch {
        footerStatus.textContent = 'Couldn’t save the pinned control. Try again.';
      } finally {
        toggle.disabled = false;
        placeControls();
      }
    });
    return { toggle, key, controls, slot, card };
  });

  function placeControls(): void {
    for (const { toggle, key, controls, slot, card } of pins) {
      const checked = layout[key];
      toggle.checked = checked;
      card.hidden = !checked;
      const target = checked && page === 'page-listen' ? card : slot;
      if (controls.parentElement !== target) target.append(controls);
    }
  }

  const primary = tabs(document.querySelector('#primary-nav')!, id => {
    if (id !== page) {
      scrollPositions.set(page, scroll.scrollTop);
      page = id;
      placeControls();
      scroll.scrollTop = scrollPositions.get(id) ?? 0;
    }
    localStorage.setItem(pageKey, id);
    onView(id === 'page-listen');
  });
  const shape = tabs(document.querySelector('#effect-tabs')!, id => {
    if (id !== effect && page === 'page-shape') scroll.scrollTop = 0;
    effect = id;
    localStorage.setItem(effectKey, id);
  });
  const lyrics = tabs(document.querySelector('#lyric-tabs')!, id => {
    if (id === 'view-chords') (document.querySelector('#chords') as HTMLDetailsElement).open = true;
    scroll.scrollTop = 0;
  });

  const dialog = document.querySelector<HTMLDialogElement>('#settings-dialog')!;
  document.querySelector('#open-settings')!.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  document.querySelector('#stop')!.addEventListener('click', () => dialog.close());
  observeDisplay(settings => {
    layout = settings.home;
    placeControls();
    for (const { toggle } of pins) toggle.disabled = false;
  });

  shape.select(localStorage.getItem(effectKey) ?? 'shape-tone');
  primary.select(localStorage.getItem(pageKey) ?? 'page-listen');
  return {
    openEffect(name: string, target?: string) {
      primary.select('page-shape');
      shape.select('shape-' + name);
      const control = target ? document.getElementById(target) : undefined;
      if (control) {
        const section = control.closest('details');
        if (section) section.open = true;
        control.scrollIntoView({ block: 'nearest' });
        control.focus({ preventScroll: true });
      } else document.getElementById('effect-tab-' + name)?.focus();
    },
    openLyrics(showChords: boolean) {
      primary.select('page-lyrics');
      lyrics.select(showChords ? 'view-chords' : 'view-words', true);
    },
    openPresetEditor() {
      primary.select('page-presets');
      const name = document.getElementById('saved-preset-name')!;
      name.scrollIntoView({ block: 'nearest' });
      name.focus();
    },
  };
}
