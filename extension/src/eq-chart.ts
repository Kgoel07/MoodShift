import { effectiveFrequency, equalizerResponse, frequencyAt, frequencyPosition } from './shared/eq-response';
import { effectSpecs, type AudioEffectState } from './shared/effects';
import { eqRange, type EqBand, type EqSettings } from './shared/equalizer';

export function frequencyLabel(hz: number): string {
  return hz >= 1000 ? `${Number((hz / 1000).toFixed(1))}k` : String(Math.round(hz));
}

export const gainLabel = (gain: number) => `${gain > 0 ? '+' : ''}${gain.toFixed(1)}`;
const gainSpan = eqRange.maxGain - eqRange.minGain;
const clampUnit = (n: number) => Math.max(0, Math.min(1, n));
const points = 256;
const toneStages = [
  { key: 'bassDb', type: 'lowshelf', frequency: 150 },
  { key: 'trebleDb', type: 'highshelf', frequency: 4000 },
  { key: 'highpassHz', type: 'highpass' },
  { key: 'lowpassHz', type: 'lowpass' },
] as const;


/** Draws the target response of the actual cascade, plus optional live log-bin spectrum data. */
export class EqChart {
  private readonly context = this.canvas.getContext('2d')!;
  private readonly colors = getComputedStyle(this.canvas);
  private readonly accent = this.colors.getPropertyValue('--accent').trim();
  private readonly muted = this.colors.getPropertyValue('--muted').trim();
  private readonly line = this.colors.getPropertyValue('--line').trim();
  private readonly curve = new Float32Array(points + 1);
  private width = 0;
  private height = 0;
  private ratio = 1;
  private rate = 48000;
  private spectrum?: number[];
  private tone?: Readonly<AudioEffectState>;
  private filters?: { rate: number; nodes: BiquadFilterNode[] };
  private markers: number[] = [];
  private eq?: EqSettings;
  trimDb = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly compact: boolean, onResize?: () => void) {
    new ResizeObserver(([{ contentRect }]) => {
      this.width = contentRect.width;
      this.height = contentRect.height;
      this.ratio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(this.width * this.ratio);
      canvas.height = Math.round(this.height * this.ratio);
      this.draw();
      onResize?.();
    }).observe(canvas);
  }

  private get left() { return this.compact ? 2 : 48; }
  private get top() { return this.compact ? 12 : 18; }
  private get graphWidth() { return Math.max(1, this.width - this.left - (this.compact ? 2 : 22)); }
  private get graphHeight() { return Math.max(1, this.height - this.top - (this.compact ? 26 : 30)); }
  private y(gain: number) { return this.top + (eqRange.maxGain - gain) / gainSpan * this.graphHeight; }

  position(band: EqBand) {
    return { x: this.left + frequencyPosition(band.frequency) * this.graphWidth, y: this.y(band.gain) };
  }

  editAt(clientX: number, clientY: number, clamp = true): Pick<EqBand, 'frequency' | 'gain'> | undefined {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.x - this.left) / this.graphWidth;
    const y = (clientY - rect.y - this.top) / this.graphHeight;
    if (!clamp && (x < 0 || x > 1 || y < 0 || y > 1)) return;
    return { frequency: Math.round(frequencyAt(clampUnit(x))), gain: Number((eqRange.maxGain - gainSpan * clampUnit(y)).toFixed(1)) };
  }

  setEq(eq: EqSettings, rate = 48000, tone?: Readonly<AudioEffectState>): void {
    if (this.eq === eq && this.rate === rate && this.tone === tone) return;
    this.tone = tone;
    this.eq = eq;
    this.rate = rate;
    const { gainDb, trimDb } = equalizerResponse(eq, rate);
    this.trimDb = trimDb;
    for (let i = 0; i <= points; i++) this.curve[i] = gainDb(frequencyAt(i / points));
    this.markers = eq.enabled ? eq.bands.filter(band => band.gain !== 0).map(band => band.frequency) : [];
    if (tone) this.addToneResponse(tone, rate);
    this.draw();
  }

  private addToneResponse(tone: Readonly<AudioEffectState>, rate: number): void {
    if (!this.filters || this.filters.rate !== rate) {
      const context = new OfflineAudioContext(1, 128, rate);
      const nodes = toneStages.map(stage => {
        const node = context.createBiquadFilter();
        node.type = stage.type;
        node.Q.value = -3;
        return node;
      });
      this.filters = { rate, nodes };
    }
    const frequencies = Float32Array.from(this.curve, (_, i) => effectiveFrequency(frequencyAt(i / points), rate));
    const magnitude = new Float32Array(frequencies.length);
    const phase = new Float32Array(frequencies.length);
    toneStages.forEach((stage, i) => {
      if (tone[stage.key] === effectSpecs[stage.key].neutral) return;
      const node = this.filters!.nodes[i];
      node.frequency.value = Math.min('frequency' in stage ? stage.frequency : tone[stage.key], rate / 2);
      if ('frequency' in stage) node.gain.value = tone[stage.key];
      node.getFrequencyResponse(frequencies, magnitude, phase);
      for (let bin = 0; bin < magnitude.length; bin++) this.curve[bin] += 20 * Math.log10(Math.max(1e-6, magnitude[bin]));
      this.markers.push(node.frequency.value);
    });
  }

  setSpectrum(data?: number[]): void {
    this.spectrum = data;
    this.draw();
  }

  private draw(): void {
    const { context: ctx, left, top, graphHeight: height, graphWidth: width } = this;
    if (!this.width || !this.height) return;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.font = `${this.compact ? 9 : 11}px system-ui, sans-serif`;
    ctx.strokeStyle = this.line;
    ctx.fillStyle = this.muted;
    ctx.lineWidth = 1;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (const db of this.compact ? [-12, 0, 12] : [-12, -6, 0, 6, 12]) {
      const y = this.y(db);
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + width, y); ctx.stroke();
      ctx.fillText(`${db > 0 ? '+' : ''}${db}${this.compact ? '' : ' dB'}`, left - 5, y);
    }
    ctx.textAlign = 'center';
    const ticks = this.compact ? [20, 1000, 20_000] : [20, 60, 200, 600, 2000, 6000, 20_000];
    for (const hz of ticks) {
      const x = left + frequencyPosition(hz) * width;
      if (!this.compact) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke(); }
      ctx.textAlign = this.compact && hz !== 1000 ? (hz === 20 ? 'left' : 'right') : 'center';
      ctx.fillText(this.compact ? (hz < 1000 ? hz + ' Hz' : hz / 1000 + ' kHz') : frequencyLabel(hz), x, top + height + 15);
    }

    ctx.save();
    ctx.beginPath(); ctx.rect(left, top, width, height); ctx.clip();
    if (this.spectrum?.length) {
      ctx.beginPath();
      ctx.moveTo(left, top + height);
      this.spectrum.forEach((level, i, values) => {
        const x = left + i / (values.length - 1) * width;
        const y = top + height * (1 - level / 255 * 0.86);
        ctx.lineTo(x, y);
      });
      ctx.lineTo(left + width, top + height);
      ctx.closePath();
      ctx.fillStyle = this.accent;
      ctx.globalAlpha = 0.17;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    for (let i = 0; i <= points; i++) {
      const frequency = frequencyAt(i / points);
      if (frequency > effectiveFrequency(frequency, this.rate)) break;
      const x = left + i / points * width, y = this.y(this.curve[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = this.accent;
    ctx.lineWidth = this.compact ? 1.6 : 2;
    ctx.stroke();
    if (this.compact) {
      ctx.fillStyle = this.accent;
      for (const hz of this.markers) {
        const position = clampUnit(frequencyPosition(hz));
        const gain = this.curve[Math.round(position * points)];
        ctx.beginPath();
        ctx.arc(left + position * width, this.y(gain), 4.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
