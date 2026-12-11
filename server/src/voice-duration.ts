import { voiceMaxSeconds, type VoiceAudio } from '../../extension/src/shared/voice-audio.js';

// MediaRecorder can deliver a final Opus packet after its eight-second timer fires.
const maxMs = voiceMaxSeconds * 1000 + 250;

function opusMilliseconds(toc: number, countByte?: number): number {
  const config = toc >> 3, code = toc & 3;
  const frame = config >= 16 ? 2.5 * 2 ** (config & 3) : config >= 12 ? 10 * 2 ** (config & 1)
    : [10, 20, 40, 60][config & 3];
  const count = code === 0 ? 1 : code === 3 ? (countByte ?? 0) & 63 : 2;
  if (!count || count * frame > 120) throw new Error('Invalid Opus packet duration.');
  return count * frame;
}

function ogg(bytes: Buffer): number {
  let pos = 0, serial: number | undefined, packetLength = 0, packetIndex = 0, total = 0;
  const prefix: number[] = [];
  while (pos < bytes.length) {
    if (pos + 27 > bytes.length || bytes.toString('ascii', pos, pos + 4) !== 'OggS' || bytes[pos + 4] !== 0) throw Error();
    const pageSerial = bytes.readUInt32LE(pos + 14);
    if (serial !== undefined && (serial !== pageSerial || bytes[pos + 5] & 2)) throw Error();
    serial = pageSerial;
    const n = bytes[pos + 26], start = pos + 27;
    pos = start + n;
    if (pos > bytes.length) throw Error();
    for (let i = start; i < start + n; i++) {
      const size = bytes[i];
      if (pos + size > bytes.length) throw Error();
      for (let j = 0; j < size && prefix.length < 8; j++) prefix.push(bytes[pos + j]);
      packetLength += size;
      pos += size;
      if (size === 255) continue;
      if (packetIndex < 2) {
        if (Buffer.from(prefix).toString('ascii') !== (packetIndex === 0 ? 'OpusHead' : 'OpusTags')) throw Error();
      } else {
        if (!packetLength) throw Error();
        total += opusMilliseconds(prefix[0], prefix[1]);
        if (total > maxMs) return total;
      }
      packetIndex++;
      packetLength = prefix.length = 0;
    }
  }
  if (packetLength) throw Error();
  return total;
}

function webm(bytes: Buffer): number {
  function integer(pos: number, end: number, keepMarker = false) {
    if (pos >= end || !bytes[pos]) throw Error();
    let mask = 128, count = 1;
    while (!(bytes[pos] & mask)) { mask >>= 1; count++; }
    if (pos + count > end || (keepMarker && count > 4)) throw Error();
    let value = keepMarker ? bytes[pos] : bytes[pos] & (mask - 1);
    let unknown = !keepMarker && value === mask - 1;
    for (let i = pos + 1; i < pos + count; i++) {
      value = value * 256 + bytes[i];
      unknown &&= bytes[i] === 255;
    }
    return { value, next: pos + count, unknown };
  }
  const segment = 0x18538067, cluster = 0x1f43b675, group = 0xa0;
  const trackContainers = [0x1654ae6b, 0xae];
  let total = 0, foundCodec = false, entries = 0;
  function scan(pos: number, end: number, parent: number, depth: number): number {
    if (depth > 6) throw Error();
    while (pos < end && total <= maxMs) {
      const id = integer(pos, end, true), size = integer(id.next, end);
      if (parent === cluster && id.value === cluster) return pos;
      const next = size.unknown ? end : size.next + size.value;
      if (next > end || (size.unknown && id.value !== segment && id.value !== cluster)) throw Error();
      if (id.value === segment || id.value === cluster || id.value === group || trackContainers.includes(id.value)) {
        if (id.value === 0xae) entries++;
        const consumed = scan(size.next, next, id.value, depth + 1);
        pos = size.unknown && id.value === cluster ? consumed : next;
        continue;
      }
      if (parent === 0xae && id.value === 0x86) foundCodec = bytes.toString('ascii', size.next, next) === 'A_OPUS';
      if ((parent === cluster && id.value === 0xa3) || (parent === group && id.value === 0xa1)) {
        const track = integer(size.next, next);
        const packet = track.next + 3;
        if (track.value !== 1 || packet >= next || (bytes[packet - 1] & 6)) throw Error();
        total += opusMilliseconds(bytes[packet], packet + 1 < next ? bytes[packet + 1] : undefined);
      }
      pos = next;
    }
    return pos;
  }
  scan(0, bytes.length, 0, 0);
  if (!foundCodec || entries !== 1) throw Error();
  return total;
}

/** Count Opus frame lengths rather than trusting client-supplied container duration metadata. */
export function validVoiceDuration(audio: VoiceAudio): boolean {
  const bytes = Buffer.from(audio.data, 'base64');
  try {
    const milliseconds = audio.mimeType === 'audio/ogg' ? ogg(bytes) : webm(bytes);
    return milliseconds > 0 && milliseconds <= maxMs;
  } catch { return false; }
}
