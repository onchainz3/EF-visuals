import type { Effect } from '../types';

/* Visual processing engine: each function mutates ImageData in place (or
   returns a new one when the effect needs to read neighbouring pixels while
   writing, e.g. convolutions/displacement). All operate on plain RGBA
   Uint8ClampedArrays so they work identically regardless of fill kind —
   the renderer rasterises whatever the module's fill is to a canvas first,
   then runs the enabled effects over it in order. */

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function packHex(hex: string): number {
  return parseInt(hex.replace('#', ''), 16) || 0;
}
function unpackHex(n: number): [number, number, number] {
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorToParam(hex: string): number {
  return packHex(hex);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

type EffectFn = (data: Uint8ClampedArray, w: number, h: number, amount: number, params: Record<string, number>, time: number) => Uint8ClampedArray;

const pixelate: EffectFn = (data, w, h, amount, params) => {
  const block = Math.max(1, Math.round(2 + amount * (params.blockSize ?? 24)));
  const out = new Uint8ClampedArray(data.length);
  for (let by = 0; by < h; by += block) {
    for (let bx = 0; bx < w; bx += block) {
      let r = 0, g = 0, b = 0, a = 0, count = 0;
      for (let y = by; y < Math.min(h, by + block); y++) {
        for (let x = bx; x < Math.min(w, bx + block); x++) {
          const i = (y * w + x) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3]; count++;
        }
      }
      r /= count; g /= count; b /= count; a /= count;
      for (let y = by; y < Math.min(h, by + block); y++) {
        for (let x = bx; x < Math.min(w, bx + block); x++) {
          const i = (y * w + x) * 4;
          out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = a;
        }
      }
    }
  }
  return out;
};

const posterize: EffectFn = (data, _w, _h, amount, params) => {
  const levels = Math.max(2, Math.round(params.levels ?? lerp(16, 3, amount)));
  const step = 255 / (levels - 1);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round(Math.round(data[i] / step) * step);
    data[i + 1] = Math.round(Math.round(data[i + 1] / step) * step);
    data[i + 2] = Math.round(Math.round(data[i + 2] / step) * step);
  }
  return data;
};

const invert: EffectFn = (data, _w, _h, amount) => {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lerp(data[i], 255 - data[i], amount);
    data[i + 1] = lerp(data[i + 1], 255 - data[i + 1], amount);
    data[i + 2] = lerp(data[i + 2], 255 - data[i + 2], amount);
  }
  return data;
};

const threshold: EffectFn = (data, _w, _h, amount, params) => {
  const cutoff = (params.cutoff ?? 0.5) * 255;
  for (let i = 0; i < data.length; i += 4) {
    const l = luminance(data[i], data[i + 1], data[i + 2]);
    const v = l >= cutoff ? 255 : 0;
    data[i] = lerp(data[i], v, amount);
    data[i + 1] = lerp(data[i + 1], v, amount);
    data[i + 2] = lerp(data[i + 2], v, amount);
  }
  return data;
};

const duotone: EffectFn = (data, _w, _h, amount, params) => {
  const dark = unpackHex(params.colorA ?? 0x0a0a12);
  const light = unpackHex(params.colorB ?? 0xff5c1f);
  for (let i = 0; i < data.length; i += 4) {
    const l = luminance(data[i], data[i + 1], data[i + 2]) / 255;
    const r = lerp(dark[0], light[0], l);
    const g = lerp(dark[1], light[1], l);
    const b = lerp(dark[2], light[2], l);
    data[i] = lerp(data[i], r, amount);
    data[i + 1] = lerp(data[i + 1], g, amount);
    data[i + 2] = lerp(data[i + 2], b, amount);
  }
  return data;
};

const THERMAL_STOPS: [number, number, number][] = [
  [8, 4, 54], [52, 2, 110], [142, 10, 90], [212, 54, 30], [250, 140, 10], [255, 220, 90], [255, 255, 230],
];
const falseColorLUT = (stops: [number, number, number][]) => (t: number): [number, number, number] => {
  const scaled = Math.min(0.999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(scaled);
  const frac = scaled - i;
  const a = stops[i];
  const b = stops[Math.min(stops.length - 1, i + 1)];
  return [lerp(a[0], b[0], frac), lerp(a[1], b[1], frac), lerp(a[2], b[2], frac)];
};
const thermalLUT = falseColorLUT(THERMAL_STOPS);

const thermalEffect: EffectFn = (data, _w, _h, amount) => {
  for (let i = 0; i < data.length; i += 4) {
    const l = luminance(data[i], data[i + 1], data[i + 2]) / 255;
    const [r, g, b] = thermalLUT(l);
    data[i] = lerp(data[i], r, amount);
    data[i + 1] = lerp(data[i + 1], g, amount);
    data[i + 2] = lerp(data[i + 2], b, amount);
  }
  return data;
};

const falseColor: EffectFn = (data, _w, _h, amount, params) => {
  const stops: [number, number, number][] = [unpackHex(params.colorA ?? 0x1b1035), unpackHex(params.colorB ?? 0x2ee2e2), unpackHex(params.colorC ?? 0xf2e22e)];
  const lut = falseColorLUT(stops);
  for (let i = 0; i < data.length; i += 4) {
    const l = luminance(data[i], data[i + 1], data[i + 2]) / 255;
    const [r, g, b] = lut(l);
    data[i] = lerp(data[i], r, amount);
    data[i + 1] = lerp(data[i + 1], g, amount);
    data[i + 2] = lerp(data[i + 2], b, amount);
  }
  return data;
};

const grain: EffectFn = (data, _w, _h, amount) => {
  const strength = amount * 60;
  for (let i = 0; i < data.length; i += 4) {
    const n = (Math.random() - 0.5) * strength;
    data[i] += n;
    data[i + 1] += n;
    data[i + 2] += n;
  }
  return data;
};

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map((row) => row.map((v) => v / 16 - 0.5));

const dither: EffectFn = (data, w, _h, amount, params) => {
  const levels = Math.max(2, Math.round(params.levels ?? 4));
  const step = 255 / (levels - 1);
  for (let i = 0; i < data.length; i += 4) {
    const px = (i / 4) % w;
    const py = Math.floor(i / 4 / w);
    const bayer = BAYER4[py % 4][px % 4] * step * amount;
    for (let c = 0; c < 3; c++) {
      const v = data[i + c] + bayer;
      data[i + c] = lerp(data[i + c], Math.round(Math.round(v / step) * step), amount);
    }
  }
  return data;
};

const dotMatrix: EffectFn = (data, w, h, amount, params) => {
  const cell = Math.max(3, Math.round(params.cellSize ?? 10));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let by = 0; by < h; by += cell) {
    for (let bx = 0; bx < w; bx += cell) {
      let r = 0, g = 0, b = 0, count = 0;
      for (let y = by; y < Math.min(h, by + cell); y++) {
        for (let x = bx; x < Math.min(w, bx + cell); x++) {
          const i = (y * w + x) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
        }
      }
      r /= count; g /= count; b /= count;
      const l = luminance(r, g, b) / 255;
      const radius = (cell / 2) * Math.sqrt(l) * 0.9;
      const cx = bx + cell / 2, cy = by + cell / 2;
      for (let y = by; y < Math.min(h, by + cell); y++) {
        for (let x = bx; x < Math.min(w, bx + cell); x++) {
          const i = (y * w + x) * 4;
          const inside = Math.hypot(x - cx, y - cy) <= radius;
          out[i] = inside ? r : 0;
          out[i + 1] = inside ? g : 0;
          out[i + 2] = inside ? b : 0;
          out[i + 3] = inside ? 255 : 0;
          out[i] = lerp(data[i], out[i], amount);
          out[i + 1] = lerp(data[i + 1], out[i + 1], amount);
          out[i + 2] = lerp(data[i + 2], out[i + 2], amount);
          out[i + 3] = lerp(data[i + 3], out[i + 3], amount);
        }
      }
    }
  }
  return out;
};

const halftone: EffectFn = (data, w, h, amount, params) => {
  const cell = Math.max(3, Math.round(params.cellSize ?? 9));
  const out = new Uint8ClampedArray(data);
  const angle = (params.angle ?? 15) * (Math.PI / 180);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  for (let by = -cell; by < h + cell; by += cell) {
    for (let bx = -cell; bx < w + cell; bx += cell) {
      const cx = bx * cos - by * sin + w / 2;
      const cy = bx * sin + by * cos + h / 2;
      if (cx < -cell || cx > w + cell || cy < -cell || cy > h + cell) continue;
      const sx = Math.round(Math.min(w - 1, Math.max(0, cx)));
      const sy = Math.round(Math.min(h - 1, Math.max(0, cy)));
      const si = (sy * w + sx) * 4;
      const l = luminance(data[si], data[si + 1], data[si + 2]) / 255;
      const radius = (cell / 2) * (1 - l) * 1.1;
      for (let y = Math.max(0, Math.floor(cy - cell)); y < Math.min(h, cy + cell); y++) {
        for (let x = Math.max(0, Math.floor(cx - cell)); x < Math.min(w, cx + cell); x++) {
          if (Math.hypot(x - cx, y - cy) <= radius) {
            const i = (y * w + x) * 4;
            out[i] = lerp(data[i], 10, amount);
            out[i + 1] = lerp(data[i + 1], 10, amount);
            out[i + 2] = lerp(data[i + 2], 10, amount);
          }
        }
      }
    }
  }
  return out;
};

function sobel(data: Uint8ClampedArray, w: number, h: number): Float32Array {
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = luminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const out = new Float32Array(w * h);
  const gx = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const gy = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let sx = 0, sy = 0, k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const v = gray[(y + dy) * w + (x + dx)];
          sx += v * gx[k];
          sy += v * gy[k];
          k++;
        }
      }
      out[y * w + x] = Math.min(255, Math.hypot(sx, sy));
    }
  }
  return out;
}

const edgeDetect: EffectFn = (data, w, h, amount) => {
  const edges = sobel(data, w, h);
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < w * h; i++) {
    const v = edges[i];
    out[i * 4] = lerp(data[i * 4], v, amount);
    out[i * 4 + 1] = lerp(data[i * 4 + 1], v, amount);
    out[i * 4 + 2] = lerp(data[i * 4 + 2], v, amount);
    out[i * 4 + 3] = data[i * 4 + 3];
  }
  return out;
};

const contourEffect: EffectFn = (data, w, h, amount, params) => {
  const bands = Math.max(3, Math.round(params.bands ?? 8));
  const out = new Uint8ClampedArray(data.length).fill(0);
  for (let i = 0; i < w * h; i++) {
    out[i * 4 + 3] = 255;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = luminance(data[i], data[i + 1], data[i + 2]) / 255;
      const band = Math.floor(l * bands);
      const right = x + 1 < w ? Math.floor((luminance(data[i + 4], data[i + 5], data[i + 6]) / 255) * bands) : band;
      const down = y + 1 < h ? Math.floor((luminance(data[(y + 1) * w * 4 + x * 4], data[(y + 1) * w * 4 + x * 4 + 1], data[(y + 1) * w * 4 + x * 4 + 2]) / 255) * bands) : band;
      const isLine = band !== right || band !== down;
      const v = isLine ? 255 : 0;
      out[i] = lerp(data[i], v, amount);
      out[i + 1] = lerp(data[i + 1], v, amount);
      out[i + 2] = lerp(data[i + 2], v, amount);
    }
  }
  return out;
};

const motionBlur: EffectFn = (data, w, h, amount, params) => {
  const angle = (params.angle ?? 0) * (Math.PI / 180);
  const dist = Math.round(2 + amount * (params.distance ?? 20));
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const out = new Float32Array(data.length);
  let samples = 0;
  for (let s = -dist; s <= dist; s++) {
    samples++;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = Math.min(w - 1, Math.max(0, Math.round(x + dx * s)));
        const sy = Math.min(h - 1, Math.max(0, Math.round(y + dy * s)));
        const si = (sy * w + sx) * 4;
        const di = (y * w + x) * 4;
        out[di] += data[si];
        out[di + 1] += data[si + 1];
        out[di + 2] += data[si + 2];
        out[di + 3] += data[si + 3];
      }
    }
  }
  const result = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i++) result[i] = out[i] / samples;
  return result;
};

const chromaticAberration: EffectFn = (data, w, h, amount) => {
  const shift = Math.round(amount * 14);
  const out = new Uint8ClampedArray(data.length);
  const cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = (x - cx) / Math.max(cx, 1);
      const dy = (y - cy) / Math.max(cy, 1);
      const rx = Math.min(w - 1, Math.max(0, Math.round(x + dx * shift)));
      const ry = Math.min(h - 1, Math.max(0, Math.round(y + dy * shift)));
      const bx = Math.min(w - 1, Math.max(0, Math.round(x - dx * shift)));
      const by = Math.min(h - 1, Math.max(0, Math.round(y - dy * shift)));
      out[i] = data[(ry * w + rx) * 4];
      out[i + 1] = data[i + 1];
      out[i + 2] = data[(by * w + bx) * 4 + 2];
      out[i + 3] = data[i + 3];
    }
  }
  return out;
};

const rgbSplit: EffectFn = (data, w, h, amount) => {
  const shift = Math.round(amount * 22);
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const rx = Math.min(w - 1, x + shift);
      const bx = Math.max(0, x - shift);
      out[i] = data[(y * w + rx) * 4];
      out[i + 1] = data[i + 1];
      out[i + 2] = data[(y * w + bx) * 4 + 2];
      out[i + 3] = data[i + 3];
    }
  }
  return out;
};

const scanlines: EffectFn = (data, w, h, amount, params) => {
  const spacing = Math.max(2, Math.round(params.spacing ?? 3));
  for (let y = 0; y < h; y++) {
    if (y % spacing !== 0) continue;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = lerp(data[i], data[i] * 0.35, amount);
      data[i + 1] = lerp(data[i + 1], data[i + 1] * 0.35, amount);
      data[i + 2] = lerp(data[i + 2], data[i + 2] * 0.35, amount);
    }
  }
  return data;
};

const displacement: EffectFn = (data, w, h, amount, params, time) => {
  const scale = params.scale ?? 0.02;
  const strength = amount * (params.strength ?? 18);
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ox = Math.sin(y * scale + time) * strength;
      const oy = Math.cos(x * scale + time) * strength;
      const sx = Math.min(w - 1, Math.max(0, Math.round(x + ox)));
      const sy = Math.min(h - 1, Math.max(0, Math.round(y + oy)));
      const di = (y * w + x) * 4;
      const si = (sy * w + sx) * 4;
      out[di] = data[si];
      out[di + 1] = data[si + 1];
      out[di + 2] = data[si + 2];
      out[di + 3] = data[si + 3];
    }
  }
  return out;
};

const asciiEffect: EffectFn = (data, w, h, amount, params) => {
  const cell = Math.max(5, Math.round(params.cellSize ?? 10));
  const out = new Uint8ClampedArray(data.length).fill(0);
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  for (let by = 0; by < h; by += cell) {
    for (let bx = 0; bx < w; bx += cell) {
      let r = 0, g = 0, b = 0, count = 0;
      for (let y = by; y < Math.min(h, by + cell); y++) {
        for (let x = bx; x < Math.min(w, bx + cell); x++) {
          const i = (y * w + x) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
        }
      }
      r /= count; g /= count; b /= count;
      const l = luminance(r, g, b) / 255;
      const fill = l > 0.18;
      const inset = cell * 0.18;
      for (let y = by; y < Math.min(h, by + cell); y++) {
        for (let x = bx; x < Math.min(w, bx + cell); x++) {
          const i = (y * w + x) * 4;
          const within = x > bx + inset && x < bx + cell - inset && y > by + inset && y < by + cell - inset;
          const v = fill && within ? [r, g, b] : [0, 0, 0];
          out[i] = lerp(data[i], v[0], amount);
          out[i + 1] = lerp(data[i + 1], v[1], amount);
          out[i + 2] = lerp(data[i + 2], v[2], amount);
        }
      }
    }
  }
  return out;
};

const EFFECTS: Record<Effect['kind'], EffectFn> = {
  pixelate,
  ascii: asciiEffect,
  dotMatrix,
  halftone,
  dither,
  posterize,
  duotone,
  falseColor,
  thermal: thermalEffect,
  chromaticAberration,
  edgeDetect,
  contour: contourEffect,
  motionBlur,
  grain,
  threshold,
  invert,
  displacement,
  scanlines,
  rgbSplit,
};

export function applyEffects(ctx: CanvasRenderingContext2D, w: number, h: number, effects: Effect[], time: number) {
  const enabled = effects.filter((e) => e.enabled && e.amount > 0);
  if (!enabled.length) return;
  let imageData = ctx.getImageData(0, 0, w, h);
  for (const effect of enabled) {
    const t = effect.animated ? time * effect.animationSpeed : 0;
    const result = EFFECTS[effect.kind](imageData.data, w, h, effect.amount, effect.params, t);
    imageData = result === imageData.data ? imageData : new ImageData(new Uint8ClampedArray(result), w, h);
  }
  ctx.putImageData(imageData, 0, 0);
}

export const EFFECT_LABELS: Record<Effect['kind'], string> = {
  pixelate: 'Pixelate',
  ascii: 'ASCII conversion',
  dotMatrix: 'Dot matrix',
  halftone: 'Halftone',
  dither: 'Dither',
  posterize: 'Posterise',
  duotone: 'Duotone',
  falseColor: 'False-colour map',
  thermal: 'Thermal map',
  chromaticAberration: 'Chromatic aberration',
  edgeDetect: 'Edge detection',
  contour: 'Contour lines',
  motionBlur: 'Motion blur',
  grain: 'Grain / film noise',
  threshold: 'Threshold',
  invert: 'Invert',
  displacement: 'Displacement',
  scanlines: 'Scan lines',
  rgbSplit: 'RGB channel split',
};

export function defaultEffectParams(kind: Effect['kind']): Record<string, number> {
  switch (kind) {
    case 'pixelate': return { blockSize: 16 };
    case 'ascii': return { cellSize: 10 };
    case 'dotMatrix': return { cellSize: 10 };
    case 'halftone': return { cellSize: 9, angle: 15 };
    case 'dither': return { levels: 4 };
    case 'posterize': return { levels: 5 };
    case 'duotone': return { colorA: colorToParam('#12211C'), colorB: colorToParam('#FF5C1F') };
    case 'falseColor': return { colorA: colorToParam('#1B1035'), colorB: colorToParam('#2EE2E2'), colorC: colorToParam('#F2E22E') };
    case 'thermal': return {};
    case 'chromaticAberration': return {};
    case 'edgeDetect': return {};
    case 'contour': return { bands: 8 };
    case 'motionBlur': return { angle: 0, distance: 20 };
    case 'grain': return {};
    case 'threshold': return { cutoff: 0.5 };
    case 'invert': return {};
    case 'displacement': return { scale: 0.02, strength: 18 };
    case 'scanlines': return { spacing: 3 };
    case 'rgbSplit': return {};
  }
}
