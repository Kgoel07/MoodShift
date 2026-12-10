export function rangeFill(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max - min) || max <= min) return 0;
  return Math.max(0, Math.min(100, (value - min) / (max - min) * 100));
}

export function paintRange(input: HTMLInputElement): void {
  input.style.setProperty('--fill', `${rangeFill(input.valueAsNumber, Number(input.min), Number(input.max))}%`);
}
