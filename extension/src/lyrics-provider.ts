import { normalizeSongTitle, parseLrc, trackKey, validSong, type LyricRecording, type LyricsCancel, type LyricsRequest, type LyricsResult, type SongQuery } from './shared/lyrics';

type Candidate = LyricRecording & { score: number };
const featured = /(?:\s*[[(]\s*|\s+)(?:feat(?:uring)?|ft)\.?\s+([^\])]+)(?:[\])]|$)/ig;
const remaster = /\s*(?:[[(]|[-–—]\s*)(?:(?:19|20)\d{2}\s+)?remaster(?:ed)?(?:\s+(?:19|20)\d{2})?[\])]?\s*$/i;

function splitCredits(value: string) {
  return { base: value.replace(featured, '').trim(), guests: Array.from(value.matchAll(featured), match => trackKey(match[1])) };
}

function recordingTitle(value: string) {
  return splitCredits(normalizeSongTitle(value).replace(remaster, ''));
}

function editionRank(album: string): number {
  if (/\b(?:remaster(?:ed)?|deluxe|anniversary|reissue|expanded|compilation|greatest hits|live at)\b/.test(album)) return 2;
  if (/\boriginal (?:recording|release|mix|version)\b/.test(album)) return 0;
  if (/\b(?:top \d+|billboard|charts?|hits|playlist)\b/.test(album)) return 3;
  return 1;
}

export function matchLyrics(payload: unknown, song: SongQuery): LyricsResult {
  if (!Array.isArray(payload)) return { kind: 'error' };
  const candidates: Candidate[] = [];
  const title = recordingTitle(song.title), artist = splitCredits(song.artist);
  const guests = [...title.guests, ...artist.guests];
  const album = trackKey(song.album ?? '');
  const seen = new Set<number>();
  let instrumental = false;
  for (const row of payload.slice(0, 20)) {
    if (!row || typeof row !== 'object' || typeof row.trackName !== 'string' || typeof row.artistName !== 'string'
      || typeof row.duration !== 'number' || !Number.isFinite(row.duration)) continue;
    const difference = Math.abs(row.duration - song.duration);
    const candidateTitle = recordingTitle(row.trackName), candidateArtist = splitCredits(row.artistName);
    if (difference > 3 || trackKey(candidateTitle.base) !== trackKey(title.base)) continue;
    const artistMatches = trackKey(candidateArtist.base) === trackKey(artist.base);
    const guestCredits = [...candidateTitle.guests, ...candidateArtist.guests];
    if (!artistMatches) {
      const [primary, ...additional] = candidateArtist.base.split(/,| & /);
      if (trackKey(primary) !== trackKey(artist.base) || !additional.length || !guests.length) continue;
      guestCredits.push(...additional.map(trackKey));
    }
    const guestMatch = guests.some(guest => guestCredits.includes(guest));
    if (guests.length && guestCredits.length && !guestMatch) continue;
    if (row.instrumental === true) { instrumental = true; continue; }

    const plain = typeof row.plainLyrics === 'string' && row.plainLyrics.length <= 32_000 ? row.plainLyrics.trim() : '';
    const timed = typeof row.syncedLyrics === 'string' && row.syncedLyrics.length <= 32_000
      ? parseLrc(row.syncedLyrics) : [];
    const reliableTiming = timed.some(line => line.text) && timed.length <= 1_500
      && timed.at(-1)!.time < song.duration + 2;
    if (!reliableTiming && !plain) continue;
    const id = Number.isSafeInteger(row.id) && row.id > 0 ? row.id : -candidates.length - 1;
    if (seen.has(id)) continue;
    seen.add(id);
    const recordAlbum = typeof row.albumName === 'string' ? row.albumName.trim().slice(0, 200) : '';
    const albumKey = trackKey(recordAlbum);
    if (/\blive (?:at|in|from)\b/.test(albumKey) && albumKey !== album && !/\blive\b/.test(trackKey(title.base))) continue;
    const score = difference + (editionRank(albumKey) - 1) * 0.8 - (album && album === albumKey ? 4 : 0)
      - (!album && albumKey === trackKey(title.base) ? 0.6 : 0) - (reliableTiming ? 0.35 : 0) - (guestMatch ? 0.6 : 0) + (artistMatches ? 0 : 0.2);
    candidates.push({ id, score, title: row.trackName.slice(0, 200), artist: row.artistName.slice(0, 200),
      album: recordAlbum, duration: row.duration, lyrics: reliableTiming ? { kind: 'synced', lines: timed } : { kind: 'plain', text: plain } });
  }

  candidates.sort((a, b) => a.score - b.score || b.id - a.id);
  // LRCLIB frequently duplicates the same timestamp set across compilations.
  // Keep the highest-ranked representative while preserving distinct timings.
  const fingerprints = new Set<string>();
  const distinct = candidates.filter(candidate => {
    const fingerprint = JSON.stringify([trackKey(candidate.artist), candidate.lyrics]);
    if (fingerprints.has(fingerprint)) return false;
    fingerprints.add(fingerprint);
    return true;
  });
  const best = distinct[0];
  if (!best) return { kind: instrumental ? 'instrumental' : 'missing' };
  if (distinct.length === 1) return best.lyrics;
  const recordings = distinct.slice(0, 8).map(({ score: _score, ...recording }) => recording);
  return { ...best.lyrics, recordings, uncertain: distinct[1].score - best.score <= 0.75 };
}

interface CacheEntry {
  key: string;
  result: LyricsResult;
  expiry: number;
}

interface LookupState {
  cache: CacheEntry[];
  retryAt: number;
  lastFinished: number;
}

const storageKey = 'lyricsLookup';
const spacing = 350;
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export class LyricsLookup {
  private state?: Promise<LookupState>;
  private requests = new Map<string | AbortSignal, Promise<LyricsResult>>();
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly fetcher: typeof fetch,
    private readonly client: string,
    private readonly storage?: chrome.storage.StorageArea,
  ) {}

  search(song: SongQuery, retry = false, signal?: AbortSignal): Promise<LyricsResult> {
    if (!validSong(song)) return Promise.resolve({ kind: 'invalid' });
    const key = JSON.stringify(['recording-v4', trackKey(normalizeSongTitle(song.title)), trackKey(song.artist),
      trackKey(song.album ?? ''), Math.round(song.duration * 10)]);
    const requestKey = signal ?? key;
    const pending = this.requests.get(requestKey);
    if (pending) return pending;
    if (this.requests.size >= 4) return Promise.resolve({ kind: 'error' });
    const request = this.tail.then(async () => {
      if (signal?.aborted) return { kind: 'error' } as const;
      this.state ??= this.storage?.get(storageKey).then(values => values[storageKey]).catch(() => undefined)
        .then(stored => (stored as LookupState | undefined) ?? this.empty()) ?? Promise.resolve(this.empty());
      const state = await this.state;
      const now = Date.now();
      state.cache = state.cache.filter(entry => entry.expiry > now);
      const cached = state.cache.find(entry => entry.key === key);
      if (cached && !retry) return cached.result;
      if (state.retryAt > now) return { kind: 'limited', retryAt: state.retryAt } as const;
      const delay = state.lastFinished + spacing - now;
      if (delay > 0) await pause(delay);
      if (signal?.aborted) return { kind: 'error' } as const;

      const result = await this.fetchLyrics(song, state, signal);
      state.lastFinished = Date.now();
      if (signal?.aborted) return { kind: 'error' } as const;
      if (result.kind !== 'limited' && result.kind !== 'error') {
        const lifetime = result.kind === 'synced' || result.kind === 'plain' ? 30 * 60_000 : 5 * 60_000;
        state.cache = [{ key, result, expiry: state.lastFinished + lifetime },
          ...state.cache.filter(entry => entry.key !== key)].slice(0, 12);
      }
      await this.storage?.set({ [storageKey]: state }).catch(() => undefined);
      return result;
    }).catch((): LyricsResult => ({ kind: 'error' })).finally(() => this.requests.delete(requestKey));
    this.tail = request;
    this.requests.set(requestKey, request);
    return request;
  }

  private empty(): LookupState {
    return { cache: [], retryAt: 0, lastFinished: 0 };
  }

  private async fetchLyrics(song: SongQuery, state: LookupState, signal?: AbortSignal): Promise<LyricsResult> {
    const endpoint = new URL('https://lrclib.net/api/search');
    endpoint.searchParams.set('track_name', recordingTitle(song.title).base);
    endpoint.searchParams.set('artist_name', splitCredits(song.artist).base);
    try {
      const timeout = AbortSignal.timeout(8000);
      const response = await this.fetcher(endpoint, {
        headers: { 'X-User-Agent': this.client, Accept: 'application/json' },
        credentials: 'omit', redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      const retryAfter = response.headers.get('Retry-After');
      if (response.status === 429 || (response.status === 503 && retryAfter)) {
        const now = Date.now();
        const ms = /^\d+$/.test(retryAfter ?? '') ? Number(retryAfter) * 1000 : Date.parse(retryAfter ?? '') - now;
        const wait = Number.isFinite(ms) ? Math.max(1000, ms) : 30_000;
        state.retryAt = now + wait * (1 + Math.random() * 0.25);
        return { kind: 'limited', retryAt: state.retryAt };
      }
      if (response.status === 404) return { kind: 'missing' };
      if (response.status === 400) return { kind: 'invalid' };
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) return { kind: 'error' };
      return matchLyrics(await response.json(), song);
    } catch {
      return { kind: 'error' };
    }
  }
}

export function installLyricsLookup(): void {
  const lookup = new LyricsLookup(fetch.bind(globalThis),
    'musicmonkey/' + chrome.runtime.getManifest().version + ' (https://musicmonkey.net/)',
    chrome.storage.session);
  const active = new Map<string, AbortController>();
  chrome.runtime.onMessage.addListener((message: LyricsRequest | LyricsCancel, sender, reply) => {
    if (message.target !== 'lyrics' || sender.url !== chrome.runtime.getURL('sidepanel.html')) return;
    if ('cancel' in message) {
      active.get(`${sender.documentId}:${message.cancel}`)?.abort();
      return;
    }
    const query = message.query;
    if (!query || typeof query.title !== 'string' || typeof query.artist !== 'string') return;
    const id = typeof message.requestId === 'string' && message.requestId.length <= 40
      ? `${sender.documentId}:${message.requestId}` : undefined;
    const controller = id ? new AbortController() : undefined;
    if (id && controller) active.set(id, controller);
    void lookup.search(query, message.retry === true, controller?.signal).then(reply).finally(() => {
      if (id) active.delete(id);
    });
    return true;
  });
}
