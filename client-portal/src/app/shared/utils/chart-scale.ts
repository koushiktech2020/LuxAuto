export interface NiceScale {
  max: number;
  step: number;
  ticks: number[];
}

const STEP_BASES = [1, 2, 5, 10];

/** Round axis with "nice" steps (1, 2, 5 × 10ⁿ) that covers `maxValue`. */
export function niceScale(maxValue: number, targetTicks = 5): NiceScale {
  const rough = Math.max(maxValue, 1) / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  // Small tolerance so e.g. 2.1 still picks 2 instead of jumping to 5.
  const base = STEP_BASES.find((b) => b >= normalized * 0.9) ?? 10;
  const step = base * magnitude;
  const max = Math.ceil(maxValue / step) * step;

  const ticks: number[] = [];
  for (let value = 0; value <= max; value += step) {
    ticks.push(value);
  }
  return { max, step, ticks };
}

/** 9600 -> "9.6k", 500 -> "500". */
export function compactNumber(value: number): string {
  return value >= 1000 ? `${+(value / 1000).toFixed(1)}k` : String(value);
}
