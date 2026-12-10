import { playbackKey, type PlayerPlayback } from './lyrics';

export function livePlaybackChanged(previous: PlayerPlayback | null, next: PlayerPlayback | null): boolean {
  if (playbackKey(previous) !== playbackKey(next) || Boolean(previous?.ad) !== Boolean(next?.ad)) return true;
  if (!previous || !next || previous.sampledAt === undefined || next.sampledAt === undefined
    || next.sampledAt <= previous.sampledAt) return false;
  const elapsed = (next.sampledAt - previous.sampledAt) / 1000;
  const naturalAdvance = previous.paused && next.paused ? 0 : elapsed * Math.max(previous.rate, next.rate);
  const advance = next.position - previous.position;
  return advance < -1 || advance > naturalAdvance + 1;
}

export interface ChordEvent {
  startTime: number;
  endTime: number;
  chord: string;
}

export const liveChordPort = 'moodshift-live-chords:';
export type LiveChordSample = { chord: string | null; capturedAt: number; outputDelay: number };

export class LiveChordTimeline {
  events: ChordEvent[] = [];
  private previous?: string | null;

  clear(): void {
    this.previous = undefined;
    this.events = [];
  }

  update({ chord, capturedAt }: LiveChordSample): void {
    if (this.previous === chord) return;
    this.previous = chord;
    const recent = this.events.slice(-23);
    const last = recent.at(-1);
    if (last?.endTime === Infinity) recent[recent.length - 1] = { ...last, endTime: capturedAt };
    if (chord) recent.push({ startTime: capturedAt, endTime: Infinity, chord });
    this.events = recent;
  }
}

export function chordPositionAt(events: readonly ChordEvent[], time: number) {
  let start = 0;
  let end = events.length;
  while (start < end) {
    const mid = (start + end) >>> 1;
    if (events[mid].startTime <= time) start = mid + 1;
    else end = mid;
  }
  return {
    current: start > 0 && time < events[start - 1].endTime ? start - 1 : -1,
    next: start < events.length ? start : -1,
  };
}

const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const naturalNotes: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const intervals: Record<string, number[]> = {
  '': [0, 4, 7], maj: [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
  mM7: [0, 3, 7, 11], sus2: [0, 2, 7], sus4: [0, 5, 7],
};

function pitch(name: string): number {
  return (naturalNotes[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + 12) % 12;
}

export function pianoNotes(chord: string): string[] | undefined {
  const match = /^([A-G][#b]?)([\w]*)(?:\/([A-G][#b]?))?$/.exec(chord.replaceAll('♯', '#').replaceAll('♭', 'b'));
  if (!match || !Object.hasOwn(intervals, match[2])) return;
  const root = pitch(match[1]);
  const pitches = intervals[match[2]].map(interval => (root + interval) % 12);
  const bass = match[3] && pitch(match[3]);
  if (typeof bass === 'number') return [bass, ...pitches.filter(note => note !== bass)].map(note => notes[note]);
  return pitches.map(note => notes[note]);
}

// Standard EADGBE tuning, from lowest to highest string. -1 means muted.
const fingerings: Record<string, number[]> = {
  C: [-1, 3, 2, 0, 1, 0], D: [-1, -1, 0, 2, 3, 2], E: [0, 2, 2, 1, 0, 0],
  F: [1, 3, 3, 2, 1, 1], G: [3, 2, 0, 0, 0, 3], A: [-1, 0, 2, 2, 2, 0],
  B: [-1, 2, 4, 4, 4, 2], Am: [-1, 0, 2, 2, 1, 0], Em: [0, 2, 2, 0, 0, 0],
  Dm: [-1, -1, 0, 2, 3, 1], Bm: [-1, 2, 4, 4, 3, 2], 'F#m': [2, 4, 4, 2, 2, 2],
  Bb: [-1, 1, 3, 3, 3, 1], Eb: [-1, -1, 1, 3, 4, 3], Gm: [3, 5, 5, 3, 3, 3],
  G7: [3, 2, 0, 0, 0, 1], E7: [0, 2, 0, 1, 0, 0], A7: [-1, 0, 2, 0, 2, 0],
  Am7: [-1, 0, 2, 0, 1, 0], Cmaj7: [-1, 3, 2, 0, 0, 0], Dsus4: [-1, -1, 0, 2, 3, 3],
};
const guitarAliases: Record<string, string> = { 'A#': 'Bb', 'D#': 'Eb', Gbm: 'F#m', CM7: 'Cmaj7' };

export function guitarFrets(chord: string): readonly number[] | undefined {
  const name = chord.replaceAll('♯', '#').replaceAll('♭', 'b');
  const key = Object.hasOwn(guitarAliases, name) ? guitarAliases[name] : name;
  if (Object.hasOwn(fingerings, key)) return fingerings[key];
  const triad = /^([A-G][#b]?)(m?)$/.exec(name);
  if (!triad) return;
  const root = pitch(triad[1]);
  const lowE = (root - 4 + 12) % 12;
  const lowA = (root - 9 + 12) % 12;
  return lowE <= lowA
    ? [lowE, lowE + 2, lowE + 2, lowE + (triad[2] ? 0 : 1), lowE, lowE]
    : [-1, lowA, lowA + 2, lowA + 2, lowA + (triad[2] ? 1 : 2), lowA];
}
