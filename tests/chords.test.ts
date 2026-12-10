import { describe, expect, it } from 'vitest';
import { estimateChord } from '../extension/src/live-chord-analysis';
import { chordPositionAt, guitarFrets, livePlaybackChanged, LiveChordTimeline, pianoNotes } from '../extension/src/shared/chords';
import type { YouTubePlayback } from '../extension/src/shared/lyrics';

const playback = (position: number, sampledAt: number): YouTubePlayback => ({
  videoId: 'PqJNc9KVIZE', song: { title: 'Example', artist: 'Artist', duration: 272 },
  position, rate: 1, paused: false, sampledAt,
});

describe('local chord estimation', () => {
  it('recognizes a C-major spectrum, and reports silence as unknown', () => {
    const rate = 48_000;
    const spectrum = new Float32Array(8192).fill(-120);
    expect(estimateChord(spectrum, rate)).toBeNull();
    for (const hz of [261.63, 329.63, 392]) spectrum[Math.round(hz * 2 * spectrum.length / rate)] = -25;
    expect(estimateChord(spectrum, rate)).toBe('C');
  });

  it('keeps a timestamped recent timeline with gaps and highlights the audible position', () => {
    const timeline = new LiveChordTimeline();
    const sample = (chord: string | null, capturedAt: number) => timeline.update({ chord, capturedAt, outputDelay: 0.15 });
    sample('C', 10);
    sample('C', 10.25);
    sample('Am', 10.5);
    sample(null, 11);
    sample('D', 11.5);
    expect(chordPositionAt(timeline.events, 10.6 - 0.15)).toEqual({ current: 0, next: 1 });
    expect(chordPositionAt(timeline.events, 11.1)).toEqual({ current: -1, next: 2 });
    expect(timeline.events).toHaveLength(3);
    timeline.clear();
    expect(timeline.events).toEqual([]);
  });

  it('resets across track switches, ads and seeks without treating clock updates or rate changes as seeks', () => {
    const first = playback(10, 1000);
    expect(livePlaybackChanged(first, { ...playback(10.5, 1250), rate: 2 })).toBe(false);
    expect(livePlaybackChanged(first, { ...playback(10, 1250), paused: true })).toBe(false);
    expect(livePlaybackChanged(first, { ...playback(10.25, 1250), ad: true })).toBe(true);
    expect(livePlaybackChanged(first, { ...playback(10.25, 1250), videoId: 'another' })).toBe(true);
    expect(livePlaybackChanged(first, playback(4, 1250))).toBe(true);
    expect(livePlaybackChanged(first, playback(40, 1250))).toBe(true);
  });

  it('supplies guitar and piano voicings for every estimated triad', () => {
    for (const root of ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
      for (const suffix of ['', 'm']) {
        const chord = root + suffix;
        const frets = guitarFrets(chord)!;
        const openStrings = [4, 9, 2, 7, 11, 4];
        const pitchClasses = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
        const sounding = new Set(frets.flatMap((fret, i) => fret < 0 ? [] : [pitchClasses[(openStrings[i] + fret) % 12]]));
        expect(sounding, chord).toEqual(new Set(pianoNotes(chord)));
      }
    }
  });

  it('builds deterministic diagrams for common chords and recognizes unsupported voicings', () => {
    expect(pianoNotes('C')).toEqual(['C', 'E', 'G']);
    expect(pianoNotes('Am')).toEqual(['A', 'C', 'E']);
    expect(pianoNotes('B♭sus4')).toEqual(['A♯', 'D♯', 'F']);
    expect(pianoNotes('AbM7')).toEqual(['G♯', 'C', 'D♯', 'G']);
    expect(pianoNotes('Eb/Ab')?.[0]).toBe('G♯');
    expect(pianoNotes('Am13')).toBeUndefined();
    expect(guitarFrets('A#')).toEqual(guitarFrets('Bb'));
    expect(guitarFrets('C')).toEqual([-1, 3, 2, 0, 1, 0]);
    expect(guitarFrets('Eb/Ab')).toBeUndefined();
  });
});
