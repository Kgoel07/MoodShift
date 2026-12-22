import { playbackKey, synchronizedPosition, trackKey, type CaptionCue, type LyricLine, type PlayerPlayback } from './shared/lyrics';
import { lyricsTimingCalibration } from './shared/display-settings';

const positive = (value?: number) => value !== undefined && Number.isFinite(value) && value > 0 ? value : 0;

// The official Espresso video has a longer intro/outro than the studio recording.
// Multiple independent lyric timestamps agree on a 13.8-second intro shift.
// Keep this keyed to the exact video, never to other uploads of the same song.
export function recordingTiming(playback: PlayerPlayback): { duration: number; offset: number } | undefined {
  if ('videoId' in playback && playback.videoId === 'eVli-tstM5E'
    && trackKey(playback.song.title) === 'espresso' && trackKey(playback.song.artist) === 'sabrina carpenter'
    && Math.abs(playback.song.duration - 201) <= 2) return { duration: 175, offset: 13.8 };
}

export function calibratedLyricsPosition(playback: PlayerPlayback, position: number, correction: number,
  recordingOffset?: number): number {
  if (position < 0) return position;
  if (recordingOffset !== undefined) return position - recordingOffset - correction * playback.rate;
  return synchronizedPosition({ ...playback, position }, lyricsTimingCalibration + correction);
}

// Align unfamiliar recordings when the captured player supplies matching captions.
// Require several distinct, unambiguous phrases with consistent timing; repeated
// chorus lines or unrelated captions cannot establish an offset on their own.
export function captionRecordingOffset(lines: readonly LyricLine[], captions: readonly CaptionCue[]): number | undefined {
  const unique = new Map<string, number | undefined>();
  for (const line of lines) {
    const key = trackKey(line.text);
    if (key.split(' ').length < 4) continue;
    unique.set(key, unique.has(key) ? undefined : line.time);
  }
  const matches = new Map<string, number>();
  for (const cue of captions) {
    const key = trackKey(cue.text);
    const time = unique.get(key);
    if (time === undefined) continue;
    const offset = cue.time - time;
    if (Math.abs(offset) <= 60 && !matches.has(key)) matches.set(key, offset);
  }
  const offsets = [...matches.values()].sort((a, b) => a - b);
  if (offsets.length < 3) return undefined;
  const median = offsets[Math.floor(offsets.length / 2)];
  const agreeing = offsets.filter(offset => Math.abs(offset - median) <= 0.8);
  if (agreeing.length < 3 || agreeing.length < offsets.length * 0.75) return undefined;
  return Math.round(agreeing.reduce((sum, offset) => sum + offset, 0) / agreeing.length * 10) / 10;
}

export function playoutDelay(running: boolean, processingSeconds: number, contextLatency: number, deviceLatency?: number): number {
  return running ? positive(processingSeconds) + positive(contextLatency) + positive(deviceLatency) : 0;
}

type Sample = Pick<PlayerPlayback, 'position' | 'rate' | 'paused'> & { time: number };

export class PlaybackTimeline {
  private key?: string;
  private samples: Sample[] = [];
  private changedTrack = false;

  reset(): void {
    this.key = undefined;
    this.samples = [];
    this.changedTrack = false;
  }

  sample(playback: PlayerPlayback, now: number): void {
    const key = playbackKey(playback);
    if (key !== this.key) {
      this.changedTrack = this.key !== undefined;
      this.key = key;
      this.samples = [];
    }
    const time = playback.sampledAt ?? now;
    if (time <= (this.samples.at(-1)?.time ?? -Infinity)) return;
    this.samples.push({ time, position: playback.position, rate: playback.rate, paused: playback.paused });
    if (this.samples.length > 180) this.samples.shift();
  }

  position(playback: PlayerPlayback, now: number, delaySeconds: number): number {
    const target = now - delaySeconds * 1000;
    const first = this.samples[0];
    if (!first || target < first.time) {
      if (first && this.changedTrack) return -1;
      if (playback.paused) return playback.position;
      return playback.position - (delaySeconds - ((now - (playback.sampledAt ?? now)) / 1000)) * playback.rate;
    }
    let index = this.samples.length - 1;
    while (this.samples[index].time > target) index--;
    const point = this.samples[index];
    if (point.paused) return point.position;
    const next = this.samples[index + 1];
    if (next && next.position === point.position) return point.position;
    // Use the last known clock before playout. Never interpolate across a seek or rate change.
    const elapsed = Math.min((target - point.time) / 1000, 0.65);
    return Math.min(playback.song.duration || Infinity, point.position + elapsed * point.rate);
  }
}
