import seedrandom from 'seedrandom';

/** Deterministic RNG helper: same seed + same call sequence = same output. */
export class SeededRandom {
  private rng: seedrandom.PRNG;

  constructor(seed: number | string) {
    this.rng = seedrandom(String(seed));
  }

  /** [0, 1) */
  next(): number {
    return this.rng();
  }

  /** [min, max) */
  range(min: number, max: number): number {
    return min + this.rng() * (max - min);
  }

  int(min: number, maxInclusive: number): number {
    return Math.floor(this.range(min, maxInclusive + 1));
  }

  bool(probability = 0.5): boolean {
    return this.rng() < probability;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[this.int(0, arr.length - 1)];
  }

  shuffle<T>(arr: readonly T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /** Gaussian via Box-Muller, clamped to avoid -Infinity. */
  gaussian(mean = 0, stdDev = 1): number {
    const u = Math.max(this.rng(), 1e-9);
    const v = this.rng();
    const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    return mean + z * stdDev;
  }
}
