import type { GeneratorFill, Palette } from '../types';
import { SeededRandom } from './random';

function paletteColors(palette: Palette | null, rng: SeededRandom): string[] {
  if (palette && palette.colors.length) return palette.colors;
  return [`hsl(${rng.int(0, 359)} 70% 55%)`, `hsl(${rng.int(0, 359)} 70% 55%)`];
}

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '');
  const full = m.length === 3 ? m.split('').map((c) => c + c).join('') : m;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [120, 120, 120];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// Lightweight value-noise (not true Perlin, but smooth + seeded + fast) used
// by the noise, flow-field and contour generators.
function makeValueNoise(rng: SeededRandom, gridSize = 24) {
  const grid: number[] = Array.from({ length: gridSize * gridSize }, () => rng.next());
  function smoothstep(t: number) {
    return t * t * (3 - 2 * t);
  }
  return function noise(x: number, y: number, t: number): number {
    const gx = (x * (gridSize - 1) + t * 3) % (gridSize - 1);
    const gy = y * (gridSize - 1);
    const x0 = Math.floor(gx) % gridSize;
    const y0 = Math.floor(gy) % gridSize;
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const fx = smoothstep(gx - Math.floor(gx));
    const fy = smoothstep(gy - Math.floor(gy));
    const v00 = grid[y0 * gridSize + x0];
    const v10 = grid[y0 * gridSize + x1];
    const v01 = grid[y1 * gridSize + x0];
    const v11 = grid[y1 * gridSize + x1];
    const top = v00 + (v10 - v00) * fx;
    const bottom = v01 + (v11 - v01) * fx;
    return top + (bottom - top) * fy;
  };
}

export interface GeneratorRenderOptions {
  width: number;
  height: number;
  fill: GeneratorFill;
  palette: Palette | null;
  /** Seconds, for animated generators. */
  time: number;
}

type GeneratorFn = (ctx: CanvasRenderingContext2D, opts: GeneratorRenderOptions) => void;

const gradientField: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  const speed = fill.params.speed ?? 0.4;
  const angle = (time * speed * 20 + fill.seed) % 360;
  const rad = (angle * Math.PI) / 180;
  const x0 = width / 2 - Math.cos(rad) * width;
  const y0 = height / 2 - Math.sin(rad) * height;
  const x1 = width / 2 + Math.cos(rad) * width;
  const y1 = height / 2 + Math.sin(rad) * height;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  const stops = rng.shuffle(colors).slice(0, Math.max(2, Math.min(4, colors.length)));
  stops.forEach((c, i) => grad.addColorStop(i / Math.max(1, stops.length - 1), c));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Fine film-grain so flat gradients still read as tactile/editorial.
  const grainAlpha = 0.04 * (fill.params.contrast ?? 1);
  const imgData = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < imgData.data.length; i += 4) {
    const n = (rng.next() - 0.5) * 255 * grainAlpha;
    imgData.data[i] += n;
    imgData.data[i + 1] += n;
    imgData.data[i + 2] += n;
  }
  ctx.putImageData(imgData, 0, 0);
};

const noiseField: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng).map(hexToRgbSafe);
  const noise = makeValueNoise(rng, 20);
  const scale = fill.params.scale ?? 1;
  const image = ctx.createImageData(width, height);
  const step = Math.max(1, Math.floor(4 / scale));
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const n = noise((x / width) * scale, (y / height) * scale, time * (fill.params.speed ?? 0.3));
      const colorIndex = Math.min(colors.length - 1, Math.floor(n * colors.length));
      const nextIndex = Math.min(colors.length - 1, colorIndex + 1);
      const [r, g, b] = lerpColor(colors[colorIndex], colors[nextIndex], n * colors.length - colorIndex);
      for (let dy = 0; dy < step && y + dy < height; dy++) {
        for (let dx = 0; dx < step && x + dx < width; dx++) {
          const idx = ((y + dy) * width + (x + dx)) * 4;
          image.data[idx] = r;
          image.data[idx + 1] = g;
          image.data[idx + 2] = b;
          image.data[idx + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);
};

function hexToRgbSafe(c: string): [number, number, number] {
  if (c.startsWith('#')) return hexToRgb(c);
  const m = c.match(/hsl\((\d+) (\d+)% (\d+)%\)/);
  if (!m) return [128, 128, 128];
  return hslToRgb(Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100);
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let [r, g, b] = [0, 0, 0];
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

const dotGrid: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  ctx.fillStyle = '#00000000';
  ctx.clearRect(0, 0, width, height);
  const density = fill.params.density ?? 0.6;
  const cell = Math.max(6, 28 * (1.3 - density));
  const noise = makeValueNoise(rng, 14);
  for (let y = cell / 2; y < height; y += cell) {
    for (let x = cell / 2; x < width; x += cell) {
      const n = noise(x / width, y / height, time * (fill.params.speed ?? 0.2));
      const r = (cell / 2) * 0.85 * n;
      if (r < 0.6) continue;
      ctx.fillStyle = colors[Math.floor(n * colors.length) % colors.length];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

const pixelMatrix: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  const density = fill.params.density ?? 0.6;
  const cell = Math.max(6, 22 * (1.2 - density * 0.8));
  const noise = makeValueNoise(rng, 16);
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      const n = noise(x / width, y / height, time * (fill.params.speed ?? 0.25));
      ctx.fillStyle = colors[Math.floor(n * colors.length) % colors.length];
      ctx.fillRect(x, y, cell - 1, cell - 1);
    }
  }
};

const ASCII_CHARS = '.:-=+*#%@';
const ascii: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(0, 0, width, height);
  const cell = Math.max(8, 16 * (1.3 - (fill.params.density ?? 0.6)));
  ctx.font = `${cell}px monospace`;
  ctx.textBaseline = 'top';
  const noise = makeValueNoise(rng, 18);
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell * 0.6) {
      const n = noise(x / width, y / height, time * (fill.params.speed ?? 0.2));
      const char = ASCII_CHARS[Math.floor(n * ASCII_CHARS.length) % ASCII_CHARS.length];
      ctx.fillStyle = colors[Math.floor(n * colors.length) % colors.length];
      ctx.fillText(char, x, y);
    }
  }
};

const voronoi: GeneratorFn = (ctx, { width, height, fill, palette }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  const pointCount = Math.max(4, Math.round(6 + (fill.params.density ?? 0.6) * 24));
  const points = Array.from({ length: pointCount }, () => ({ x: rng.range(0, width), y: rng.range(0, height), c: rng.pick(colors) }));
  const image = ctx.createImageData(width, height);
  const step = 3;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      let best = Infinity;
      let bestColor: [number, number, number] = [0, 0, 0];
      for (const p of points) {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < best) {
          best = d;
          bestColor = hexToRgbSafe(p.c);
        }
      }
      for (let dy = 0; dy < step && y + dy < height; dy++) {
        for (let dx = 0; dx < step && x + dx < width; dx++) {
          const idx = ((y + dy) * width + (x + dx)) * 4;
          image.data[idx] = bestColor[0];
          image.data[idx + 1] = bestColor[1];
          image.data[idx + 2] = bestColor[2];
          image.data[idx + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);
};

const flowField: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(0, 0, width, height);
  const noise = makeValueNoise(rng, 10);
  const lineCount = Math.max(20, Math.round((fill.params.density ?? 0.6) * 120));
  ctx.lineWidth = 1.2;
  for (let i = 0; i < lineCount; i++) {
    let x = rng.range(0, width);
    let y = rng.range(0, height);
    ctx.strokeStyle = rng.pick(colors);
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 40; step++) {
      const angle = noise(x / width, y / height, time * (fill.params.speed ?? 0.2)) * Math.PI * 4;
      x += Math.cos(angle) * 6;
      y += Math.sin(angle) * 6;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

const contour: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  ctx.fillStyle = '#F5F1EA';
  ctx.fillRect(0, 0, width, height);
  const noise = makeValueNoise(rng, 12);
  const levels = Math.max(4, Math.round((fill.params.density ?? 0.6) * 12));
  ctx.lineWidth = 1;
  for (let l = 0; l < levels; l++) {
    const threshold = l / levels;
    ctx.strokeStyle = colors[l % colors.length];
    ctx.beginPath();
    for (let y = 0; y < height; y += 6) {
      let started = false;
      for (let x = 0; x < width; x += 6) {
        const n = noise(x / width, y / height, time * (fill.params.speed ?? 0.15));
        const onLine = Math.abs(n - threshold) < 0.015;
        if (onLine) {
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        } else {
          started = false;
        }
      }
    }
    ctx.stroke();
  }
};

const waveInterference: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng).map(hexToRgbSafe);
  const sources = Array.from({ length: 3 }, () => ({ x: rng.range(0, width), y: rng.range(0, height) }));
  const freq = 0.05 * (fill.params.scale ?? 1);
  const image = ctx.createImageData(width, height);
  const step = 2;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      let sum = 0;
      for (const s of sources) {
        const d = Math.hypot(x - s.x, y - s.y);
        sum += Math.sin(d * freq - time * (fill.params.speed ?? 1) * 2);
      }
      const n = (sum / sources.length + 1) / 2;
      const [r, g, b] = lerpColor(colors[0], colors[colors.length - 1], n);
      for (let dy = 0; dy < step && y + dy < height; dy++) {
        for (let dx = 0; dx < step && x + dx < width; dx++) {
          const idx = ((y + dy) * width + (x + dx)) * 4;
          image.data[idx] = r;
          image.data[idx + 1] = g;
          image.data[idx + 2] = b;
          image.data[idx + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);
};

// Deterministic-per-frame cellular automata (elementary CA, rule-based),
// re-seeded each call from fill.seed + the discretised time step so the
// pattern evolves in a stable loop instead of re-randomising every frame.
const cellularAutomata: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const cell = Math.max(4, 10 * (1.3 - (fill.params.density ?? 0.6)));
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const rule = 30 + (fill.seed % 90);
  const frame = Math.floor(time * (fill.params.speed ?? 1) * 4);
  const rng = new SeededRandom(fill.seed + frame);
  let row = Array.from({ length: cols }, () => rng.bool(0.5));
  const colors = paletteColors(palette, rng);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (row[x]) {
        ctx.fillStyle = colors[(x + y) % colors.length];
        ctx.fillRect(x * cell, y * cell, cell - 1, cell - 1);
      }
    }
    const next = row.map((_, i) => {
      const l = row[(i - 1 + cols) % cols];
      const c = row[i];
      const r = row[(i + 1) % cols];
      const pattern = (Number(l) << 2) | (Number(c) << 1) | Number(r);
      return ((rule >> pattern) & 1) === 1;
    });
    row = next;
  }
};

const particles: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(0, 0, width, height);
  const count = Math.max(30, Math.round((fill.params.density ?? 0.6) * 300));
  const speed = fill.params.speed ?? 0.5;
  for (let i = 0; i < count; i++) {
    const seedX = rng.next();
    const seedY = rng.next();
    const phase = rng.range(0, Math.PI * 2);
    const radius = rng.range(2, 40) * (fill.params.scale ?? 1);
    const x = ((seedX * width + Math.cos(time * speed + phase) * radius) % width + width) % width;
    const y = ((seedY * height + Math.sin(time * speed + phase) * radius) % height + height) % height;
    ctx.fillStyle = rng.pick(colors);
    ctx.globalAlpha = rng.range(0.4, 0.9);
    ctx.beginPath();
    ctx.arc(x, y, rng.range(1, 3.2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

const linePattern: GeneratorFn = (ctx, { width, height, fill, palette, time }) => {
  const rng = new SeededRandom(fill.seed);
  const colors = paletteColors(palette, rng);
  ctx.fillStyle = '#F5F1EA';
  ctx.fillRect(0, 0, width, height);
  const spacing = Math.max(4, 18 * (1.3 - (fill.params.density ?? 0.6)));
  const angle = (fill.seed % 180) * (Math.PI / 180);
  const wobble = (fill.params.contrast ?? 1) * 6;
  ctx.lineWidth = 1;
  const diag = Math.hypot(width, height);
  for (let offset = -diag; offset < diag; offset += spacing) {
    ctx.strokeStyle = colors[Math.floor(Math.abs(offset) / spacing) % colors.length];
    ctx.beginPath();
    for (let t = -diag / 2; t <= diag / 2; t += 10) {
      const baseX = width / 2 + Math.cos(angle) * offset - Math.sin(angle) * t;
      const baseY = height / 2 + Math.sin(angle) * offset + Math.cos(angle) * t;
      const wob = Math.sin(t * 0.02 + time * (fill.params.speed ?? 0.3) + fill.seed) * wobble;
      const x = baseX + Math.cos(angle + Math.PI / 2) * wob;
      const y = baseY + Math.sin(angle + Math.PI / 2) * wob;
      if (t === -diag / 2) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
};

const GENERATORS: Record<GeneratorFill['generator'], GeneratorFn> = {
  'gradient-field': gradientField,
  noise: noiseField,
  'dot-grid': dotGrid,
  'pixel-matrix': pixelMatrix,
  ascii,
  voronoi,
  'flow-field': flowField,
  contour,
  'wave-interference': waveInterference,
  'cellular-automata': cellularAutomata,
  particles,
  'line-pattern': linePattern,
};

export function renderGenerator(ctx: CanvasRenderingContext2D, opts: GeneratorRenderOptions) {
  ctx.save();
  GENERATORS[opts.fill.generator](ctx, opts);
  ctx.restore();
}

export const GENERATOR_LABELS: Record<GeneratorFill['generator'], string> = {
  'gradient-field': 'Grainy gradient field',
  noise: 'Perlin/simplex-style noise',
  'dot-grid': 'Dot grid',
  'pixel-matrix': 'Pixel matrix',
  ascii: 'ASCII texture',
  voronoi: 'Voronoi pattern',
  'flow-field': 'Flow field',
  contour: 'Contour map',
  'wave-interference': 'Wave interference',
  'cellular-automata': 'Cellular automata',
  particles: 'Organic particle system',
  'line-pattern': 'Mathematical line pattern',
};

export const ANIMATED_GENERATORS = new Set<GeneratorFill['generator']>(['gradient-field', 'noise', 'flow-field', 'wave-interference', 'cellular-automata', 'particles', 'line-pattern', 'dot-grid', 'pixel-matrix', 'ascii', 'contour']);
