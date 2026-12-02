import { Application, Container, Graphics, Rectangle, Sprite, Texture, type BLEND_MODES } from 'pixi.js';
import type { CanvasSettings, Effect, Fill, MediaAsset, Module, OverlaySettings, Palette } from '../types';
import { renderGenerator, ANIMATED_GENERATORS } from './generators';
import { applyEffects } from './effects';
import { buildOverlay } from './overlayRenderer';

const OVERLAY_Z_INDEX = 1_000_000;

const GENERATOR_MAX_DIM = 640;
const GENERATOR_UPDATE_INTERVAL = 1000 / 14; // throttle redraw of procedural canvases

interface MediaTextureEntry {
  texture: Texture;
  width: number;
  height: number;
  el: HTMLImageElement | HTMLVideoElement;
}

interface ModuleNode {
  container: Container;
  content: Sprite | Graphics;
  fillSignature: string;
  lastGeneratorDraw: number;
  generatorCanvas?: HTMLCanvasElement;
  generatorCtx?: CanvasRenderingContext2D;
  mediaId?: string;
  /** True when the last raster draw used a not-yet-loaded-media placeholder. */
  rasterPlaceholder?: boolean;
}

function fillSignature(fill: Fill): string {
  switch (fill.kind) {
    case 'color':
      return `color:${fill.color}`;
    case 'gradient':
      return `gradient:${fill.angle}:${fill.stops.map((s) => `${s.offset}-${s.color}`).join(',')}`;
    case 'image':
      return `image:${fill.mediaId}`;
    case 'video':
      return `video:${fill.mediaId}:${fill.playbackRate}:${fill.startOffset}:${fill.loop}:${fill.direction}`;
    case 'generator':
      return `generator:${fill.generator}:${fill.seed}`;
  }
}

function cropRectSignature(fill: Fill): string {
  if (fill.kind === 'image' || fill.kind === 'video') {
    const c = fill.crop;
    return `${c.x}:${c.y}:${c.w}:${c.h}`;
  }
  return '';
}

function effectsSignature(effects: Effect[]): string {
  return effects
    .filter((e) => e.enabled)
    .map((e) => `${e.kind}:${e.amount}:${e.animated}:${e.animationSpeed}:${JSON.stringify(e.params)}`)
    .join('|');
}

function hasActiveEffects(effects: Effect[]): boolean {
  return effects.some((e) => e.enabled && e.amount > 0);
}

function needsContinuousRedraw(module: Module): boolean {
  if (module.fill.kind === 'video') return true;
  if (module.fill.kind === 'generator' && ANIMATED_GENERATORS.has(module.fill.generator)) return true;
  return module.effects.some((e) => e.enabled && e.animated && e.amount > 0);
}

export class FieldRenderer {
  app: Application;
  root: Container;
  private overlayLayer: Container;
  private backgroundRect: Graphics;
  private nodes = new Map<string, ModuleNode>();
  private mediaTextures = new Map<string, MediaTextureEntry>();
  private pendingMedia = new Set<string>();
  private elapsed = 0;
  private onMediaReady?: () => void;
  private lastMedia: Record<string, MediaAsset> = {};
  private canvasSize = { w: 0, h: 0 };
  ready = false;

  constructor() {
    this.app = new Application();
    this.root = new Container();
    this.overlayLayer = new Container();
    this.overlayLayer.zIndex = OVERLAY_Z_INDEX;
    this.overlayLayer.eventMode = 'none';
    // A real, exportable fill — the renderer's own GPU clear colour isn't
    // part of any extractable container, so without this the background
    // would be missing (transparent/white) from exported images.
    this.backgroundRect = new Graphics();
    this.backgroundRect.zIndex = -OVERLAY_Z_INDEX;
  }

  private drawBackground(settings: CanvasSettings) {
    this.backgroundRect.clear();
    this.backgroundRect.rect(0, 0, settings.width, settings.height).fill(settings.backgroundColor);
  }

  get canvasElement(): HTMLCanvasElement {
    return this.app.canvas as HTMLCanvasElement;
  }

  async init(settings: CanvasSettings) {
    await this.app.init({
      width: settings.width,
      height: settings.height,
      backgroundColor: settings.backgroundColor,
      antialias: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: true,
    });
    this.root.sortableChildren = true;
    this.drawBackground(settings);
    this.root.addChild(this.backgroundRect);
    this.root.addChild(this.overlayLayer);
    this.app.stage.addChild(this.root);
    this.app.ticker.add((ticker) => {
      this.elapsed += ticker.deltaMS / 1000;
    });
    this.canvasSize = { w: settings.width, h: settings.height };
    this.ready = true;
  }

  setOnMediaReady(cb: () => void) {
    this.onMediaReady = cb;
  }

  resizeCanvas(settings: CanvasSettings) {
    if (!this.ready) return;
    this.app.renderer.resize(settings.width, settings.height);
    this.app.renderer.background.color = settings.backgroundColor;
    this.drawBackground(settings);
    this.canvasSize = { w: settings.width, h: settings.height };
  }

  private getOrLoadMediaTexture(asset: MediaAsset): MediaTextureEntry | null {
    const cached = this.mediaTextures.get(asset.id);
    if (cached) return cached;
    if (this.pendingMedia.has(asset.id)) return null;
    this.pendingMedia.add(asset.id);

    if (asset.type === 'image') {
      const img = new Image();
      img.onload = () => {
        const texture = Texture.from(img);
        this.mediaTextures.set(asset.id, { texture, width: img.naturalWidth, height: img.naturalHeight, el: img });
        this.pendingMedia.delete(asset.id);
        this.onMediaReady?.();
      };
      img.src = asset.url;
    } else {
      const video = document.createElement('video');
      video.src = asset.url;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
      video.addEventListener('loadeddata', () => {
        const texture = Texture.from(video);
        this.mediaTextures.set(asset.id, { texture, width: video.videoWidth, height: video.videoHeight, el: video });
        this.pendingMedia.delete(asset.id);
        video.play().catch(() => {});
        this.onMediaReady?.();
      });
    }
    return null;
  }

  /** Draws the module's base fill (no effects) into a 2D canvas context at
   *  that canvas's own resolution. Shared by the raster path below and by
   *  the generator/gradient fast paths. Returns false while image/video
   *  media is still loading (a placeholder was drawn instead). */
  private drawBaseFill(ctx: CanvasRenderingContext2D, w: number, h: number, module: Module, media: Record<string, MediaAsset>, palette: Palette | null): boolean {
    const fill = module.fill;
    ctx.clearRect(0, 0, w, h);

    if (fill.kind === 'color') {
      ctx.fillStyle = fill.color;
      ctx.fillRect(0, 0, w, h);
      return true;
    }

    if (fill.kind === 'gradient') {
      const rad = (fill.angle * Math.PI) / 180;
      const grad = ctx.createLinearGradient(w / 2 - Math.cos(rad) * w, h / 2 - Math.sin(rad) * h, w / 2 + Math.cos(rad) * w, h / 2 + Math.sin(rad) * h);
      fill.stops.forEach((s) => grad.addColorStop(s.offset, s.color));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      return true;
    }

    if (fill.kind === 'generator') {
      renderGenerator(ctx, { width: w, height: h, fill, palette, time: this.elapsed });
      return true;
    }

    // image / video
    const asset = media[fill.mediaId];
    if (!asset) {
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(0, 0, w, h);
      return false;
    }
    const entry = this.getOrLoadMediaTexture(asset);
    if (!entry) {
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(0, 0, w, h);
      return false;
    }
    const crop = fill.crop;
    const sx = crop.x * entry.width;
    const sy = crop.y * entry.height;
    const sw = Math.max(1, crop.w * entry.width);
    const sh = Math.max(1, crop.h * entry.height);
    try {
      ctx.drawImage(entry.el, sx, sy, sw, sh, 0, 0, w, h);
    } catch {
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(0, 0, w, h);
    }
    return true;
  }

  private buildContent(module: Module, media: Record<string, MediaAsset>, palette: Palette | null, node?: ModuleNode): Sprite | Graphics {
    const fill = module.fill;
    const hasEffects = hasActiveEffects(module.effects);

    if (!hasEffects && fill.kind === 'color') {
      const g = node?.content instanceof Graphics ? node.content : new Graphics();
      g.clear();
      g.rect(0, 0, module.w, module.h).fill(fill.color);
      return g;
    }

    if (!hasEffects && (fill.kind === 'image' || fill.kind === 'video')) {
      const asset = media[fill.mediaId];
      const sprite = node?.content instanceof Sprite ? node.content : new Sprite();
      if (!asset) {
        sprite.texture = Texture.WHITE;
        sprite.width = module.w;
        sprite.height = module.h;
        sprite.tint = 0x2a2a2a;
        return sprite;
      }
      const entry = this.getOrLoadMediaTexture(asset);
      if (!entry) {
        sprite.texture = Texture.WHITE;
        sprite.tint = 0x1a1a1a;
        sprite.width = module.w;
        sprite.height = module.h;
        return sprite;
      }
      sprite.tint = 0xffffff;
      const crop = fill.crop;
      const frame = new Rectangle(
        Math.round(crop.x * entry.width),
        Math.round(crop.y * entry.height),
        Math.max(1, Math.round(crop.w * entry.width)),
        Math.max(1, Math.round(crop.h * entry.height)),
      );
      sprite.texture = new Texture({ source: entry.texture.source, frame });
      sprite.width = module.w;
      sprite.height = module.h;
      return sprite;
    }

    // gradient, generator, or any fill kind with effects enabled: rasterise
    // to an offscreen canvas so effects can run as plain pixel ops.
    const canvas = node?.generatorCanvas ?? document.createElement('canvas');
    const dim = this.generatorCanvasSize(module);
    canvas.width = dim.w;
    canvas.height = dim.h;
    const ctx = canvas.getContext('2d')!;
    const ready = this.drawBaseFill(ctx, dim.w, dim.h, module, media, palette);
    if (hasEffects) applyEffects(ctx, dim.w, dim.h, module.effects, this.elapsed);
    const sprite = node?.content instanceof Sprite ? node.content : new Sprite();
    sprite.texture = Texture.from(canvas);
    sprite.width = module.w;
    sprite.height = module.h;
    if (node) {
      node.generatorCanvas = canvas;
      node.rasterPlaceholder = !ready;
    }
    return sprite;
  }

  private generatorCanvasSize(module: Module) {
    const scale = Math.min(1, GENERATOR_MAX_DIM / Math.max(module.w, module.h, 1));
    return { w: Math.max(2, Math.round(module.w * scale)), h: Math.max(2, Math.round(module.h * scale)) };
  }

  private applyCommonProps(node: ModuleNode, module: Module) {
    node.container.position.set(module.x + module.w / 2, module.y + module.h / 2);
    node.container.pivot.set(module.w / 2, module.h / 2);
    node.container.rotation = (module.rotation * Math.PI) / 180;
    node.container.visible = module.visible;
    node.container.zIndex = module.zIndex;
    node.content.alpha = module.opacity;
    node.content.blendMode = module.blendMode as BLEND_MODES;
    node.content.position.set(0, 0);
  }

  sync(modules: Module[], media: Record<string, MediaAsset>, palette: Palette | null, overlay?: OverlaySettings) {
    if (!this.ready) return;
    this.lastMedia = media;
    const seen = new Set<string>();

    for (const module of modules) {
      seen.add(module.id);
      let node = this.nodes.get(module.id);
      const hasEffects = hasActiveEffects(module.effects);
      const sig = fillSignature(module.fill) + '|' + cropRectSignature(module.fill) + '|' + effectsSignature(module.effects);

      if (!node) {
        const container = new Container();
        const content = this.buildContent(module, media, palette);
        container.addChild(content);
        this.root.addChild(container);
        node = { container, content, fillSignature: sig, lastGeneratorDraw: 0, mediaId: module.fill.kind === 'image' || module.fill.kind === 'video' ? module.fill.mediaId : undefined };
        this.nodes.set(module.id, node);
      } else if (node.fillSignature !== sig) {
        const rebuilt = this.buildContent(module, media, palette, node);
        if (rebuilt !== node.content) {
          node.container.removeChild(node.content);
          node.content.destroy();
          node.container.addChild(rebuilt);
          node.content = rebuilt;
        }
        node.fillSignature = sig;
      } else if (!hasEffects && (module.fill.kind === 'image' || module.fill.kind === 'video') && node.content instanceof Sprite) {
        // Same media, but a late-loading texture may now be available.
        const rebuilt = this.buildContent(module, media, palette, node);
        if (rebuilt instanceof Sprite) {
          node.content.texture = rebuilt.texture;
          node.content.width = module.w;
          node.content.height = module.h;
          node.content.tint = rebuilt.tint;
        }
      } else if (!hasEffects && module.fill.kind === 'color' && node.content instanceof Graphics) {
        node.content.clear();
        node.content.rect(0, 0, module.w, module.h).fill(module.fill.color);
      } else if (node.content instanceof Sprite && (hasEffects || module.fill.kind === 'gradient' || module.fill.kind === 'generator')) {
        if (node.rasterPlaceholder) {
          // Media for this raster (image/video + effects) wasn't ready last
          // time — retry the full raster now that it might be.
          this.buildContent(module, media, palette, node);
        } else {
          node.content.width = module.w;
          node.content.height = module.h;
        }
      }

      this.applyCommonProps(node, module);

      if (needsContinuousRedraw(module) && node.generatorCtx === undefined && node.generatorCanvas) {
        node.generatorCtx = node.generatorCanvas.getContext('2d')!;
      }
    }

    for (const [id, node] of this.nodes) {
      if (!seen.has(id)) {
        this.root.removeChild(node.container);
        node.content.destroy();
        node.container.destroy();
        this.nodes.delete(id);
      }
    }

    if (overlay) {
      buildOverlay(this.overlayLayer, modules, this.canvasSize.w, this.canvasSize.h, overlay);
    }
  }

  /** Called every frame (or on a throttled interval) to redraw animated procedural fills. */
  tickGenerators(modules: Module[], palette: Palette | null) {
    if (!this.ready) return;
    const now = performance.now();
    for (const module of modules) {
      if (!needsContinuousRedraw(module)) continue;
      const node = this.nodes.get(module.id);
      if (!node || !node.generatorCanvas) continue;
      if (now - node.lastGeneratorDraw < GENERATOR_UPDATE_INTERVAL) continue;
      node.lastGeneratorDraw = now;
      const ctx = node.generatorCanvas.getContext('2d')!;
      const dim = this.generatorCanvasSize(module);
      if (node.generatorCanvas.width !== dim.w || node.generatorCanvas.height !== dim.h) {
        node.generatorCanvas.width = dim.w;
        node.generatorCanvas.height = dim.h;
      }
      this.drawBaseFill(ctx, dim.w, dim.h, module, this.lastMedia, palette);
      if (hasActiveEffects(module.effects)) applyEffects(ctx, dim.w, dim.h, module.effects, this.elapsed);
      if (node.content instanceof Sprite) {
        node.content.texture.source.update();
      }
    }
  }

  async extractDataURL(format: 'png' | 'jpg' | 'webp', quality = 0.92, resolution = 1): Promise<string> {
    return this.app.renderer.extract.base64({ target: this.root, format, quality, resolution });
  }

  destroy() {
    if (!this.ready) return;
    this.ready = false;
    this.app.destroy(true, { children: true, texture: false });
  }
}
