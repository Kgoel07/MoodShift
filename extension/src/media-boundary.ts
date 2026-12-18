// Injected into the selected top frame only. Chrome serializes this function without imports.
export function watchMedia(sessionId: string): void {
  const scope = window as Window & { moodshiftWatch?: { id: string; stop(): void } };
  if (scope.moodshiftWatch?.id === sessionId) return;
  scope.moodshiftWatch?.stop();
  const controller = new AbortController();
  const youtube = /(^|\.)youtube\.com$/.test(location.hostname);
  const spotify = location.hostname === 'open.spotify.com';
  let active: HTMLMediaElement | undefined;
  let player: Element | null = null;
  let previous: string | undefined;
  let advertising = false;
  let initialized = false;

  function reset(videoKey?: string): void {
    void chrome.runtime.sendMessage({ target: 'worker', type: 'MEDIA_CHANGED', sessionId, videoKey })
      .then(reply => { if (reply?.ok === false) stop(); }, () => {
        // A transient worker disconnect must not disable all subsequent track changes.
        if (!chrome.runtime?.id) stop();
      });
  }

  function identity(): string {
    if (youtube) {
      const url = new URL(location.href);
      return url.searchParams.get('v') || url.pathname;
    }
    if (spotify) {
      const link = document.querySelector('[data-testid="now-playing-widget"] a[href*="/track/"], [data-testid="context-item-link"]');
      return link?.getAttribute('href')?.split('?')[0] || document.title.trim();
    }
    const data = navigator.mediaSession?.metadata;
    if (data?.title) return JSON.stringify([data.title, data.artist]);
    return active?.currentSrc || '';
  }

  function sample(event?: Event): void {
    const media = event?.target instanceof HTMLMediaElement ? event.target : undefined;
    if (media && youtube && !media.matches('#movie_player video.html5-main-video')) return;
    if (media && event?.type === 'ended' && active && media !== active) return;
    const ended = media && event?.type === 'ended';
    if (media && (event?.type === 'playing' || !active)) active = media;
    if (youtube && !player?.isConnected) {
      player = document.querySelector('#movie_player');
      observer.disconnect();
      if (player) observer.observe(player, { attributes: true, attributeFilter: ['class'] });
    }
    const ad = Boolean(player?.matches('.ad-showing, .ad-interrupting')
      || spotify && (document.querySelector('[data-testid="ad-container"], [data-testid="ad-slot-now-playing"]')
        || /^(advertisement|spotify ad)$/i.test(document.title.trim())));
    const next = identity();
    const adChanged = initialized && ad !== advertising;
    const changed = next && previous && previous !== next;
    initialized = true;
    advertising = ad;
    if (next) previous = next;
    if (ended || adChanged) reset();
    else if (changed) reset(youtube ? next : undefined);
  }

  const observer = new MutationObserver(() => sample());
  function onMessage(message: { type: string; sessionId: string }): void {
    if (message.type === 'STOP_MEDIA_WATCH' && message.sessionId === sessionId) stop();
  }
  function stop(): void {
    controller.abort();
    observer.disconnect();
    clearInterval(timer);
    chrome.runtime.onMessage.removeListener(onMessage);
    if (scope.moodshiftWatch?.id === sessionId) delete scope.moodshiftWatch;
  }
  scope.moodshiftWatch = { id: sessionId, stop };
  chrome.runtime.onMessage.addListener(onMessage);
  const options = { capture: true, signal: controller.signal };
  for (const name of ['playing', 'ended', 'loadedmetadata', 'yt-navigate-finish', 'popstate']) {
    document.addEventListener(name, sample, options);
  }
  window.addEventListener('pagehide', () => { reset(); stop(); }, options);
  active = Array.from(document.querySelectorAll<HTMLMediaElement>('audio,video')).find(m => !m.paused && !m.ended);
  const timer = setInterval(sample, 500);
  sample();
  // Listen for mid-roll ads even when background timers are throttled.
  if (spotify && document.head) observer.observe(document.head, { subtree: true, childList: true, characterData: true });
}
