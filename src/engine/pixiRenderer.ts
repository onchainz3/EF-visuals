import { Application, Container, Graphics, Rectangle, Sprite, Texture, type BLEND_MODES } from 'pixi.js';
import type { CanvasSettings, Fill, MediaAsset, Module, Palette } from '../types';
import { renderGenerator, ANIMATED_GENERATORS } from './generators';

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

export class FieldRenderer {
  app: Application;
  root: Container;
  private nodes = new Map<string, ModuleNode>();
  private mediaTextures = new Map<string, MediaTextureEntry>();
  private pendingMedia = new Set<string>();
  private elapsed = 0;
  private onMediaReady?: () => void;
  ready = false;

  constructor() {
    this.app = new Application();
    this.root = new Container();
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
    this.app.stage.addChild(this.root);
    this.app.ticker.add((ticker) => {
      this.elapsed += ticker.deltaMS / 1000;
    });
    this.ready = true;
  }

  setOnMediaReady(cb: () => void) {
    this.onMediaReady = cb;
  }

  resizeCanvas(settings: CanvasSettings) {
    if (!this.ready) return;
    this.app.renderer.resize(settings.width, settings.height);
    this.app.renderer.background.color = settings.backgroundColor;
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

  private buildContent(module: Module, media: Record<string, MediaAsset>, palette: Palette | null, node?: ModuleNode): Sprite | Graphics {
    const fill = module.fill;

    if (fill.kind === 'color') {
      const g = new Graphics();
      g.rect(0, 0, module.w, module.h).fill(fill.color);
      return g;
    }

    if (fill.kind === 'gradient') {
      const canvas = node?.generatorCanvas ?? document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(Math.min(module.w, GENERATOR_MAX_DIM)));
      canvas.height = Math.max(1, Math.round(Math.min(module.h, GENERATOR_MAX_DIM)));
      const ctx = canvas.getContext('2d')!;
      const rad = (fill.angle * Math.PI) / 180;
      const w = canvas.width;
      const h = canvas.height;
      const grad = ctx.createLinearGradient(
        w / 2 - Math.cos(rad) * w,
        h / 2 - Math.sin(rad) * h,
        w / 2 + Math.cos(rad) * w,
        h / 2 + Math.sin(rad) * h,
      );
      fill.stops.forEach((s) => grad.addColorStop(s.offset, s.color));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const sprite = node?.content instanceof Sprite ? node.content : new Sprite();
      sprite.texture = Texture.from(canvas);
      sprite.width = module.w;
      sprite.height = module.h;
      if (node) {
        node.generatorCanvas = canvas;
      }
      return sprite;
    }

    if (fill.kind === 'image' || fill.kind === 'video') {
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

    // generator
    const canvas = node?.generatorCanvas ?? document.createElement('canvas');
    const dim = this.generatorCanvasSize(module);
    canvas.width = dim.w;
    canvas.height = dim.h;
    const ctx = canvas.getContext('2d')!;
    renderGenerator(ctx, { width: dim.w, height: dim.h, fill, palette, time: this.elapsed });
    const sprite = node?.content instanceof Sprite ? node.content : new Sprite();
    sprite.texture = Texture.from(canvas);
    sprite.width = module.w;
    sprite.height = module.h;
    if (node) node.generatorCanvas = canvas;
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

  sync(modules: Module[], media: Record<string, MediaAsset>, palette: Palette | null) {
    if (!this.ready) return;
    const seen = new Set<string>();

    for (const module of modules) {
      seen.add(module.id);
      let node = this.nodes.get(module.id);
      const sig = fillSignature(module.fill) + '|' + cropRectSignature(module.fill);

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
      } else if (module.fill.kind === 'image' || module.fill.kind === 'video') {
        // Same media, but crop or size may have changed, or a late-loading
        // texture may now be available.
        const rebuilt = this.buildContent(module, media, palette, node);
        if (node.content instanceof Sprite && rebuilt instanceof Sprite) {
          node.content.texture = rebuilt.texture;
          node.content.width = module.w;
          node.content.height = module.h;
          node.content.tint = rebuilt.tint;
        }
      } else if (module.fill.kind === 'gradient' && node.content instanceof Sprite) {
        node.content.width = module.w;
        node.content.height = module.h;
      } else if (module.fill.kind === 'generator' && node.content instanceof Sprite) {
        node.content.width = module.w;
        node.content.height = module.h;
      } else if (module.fill.kind === 'color' && node.content instanceof Graphics) {
        node.content.clear();
        node.content.rect(0, 0, module.w, module.h).fill(module.fill.color);
      }

      this.applyCommonProps(node, module);

      if (module.fill.kind === 'generator' && ANIMATED_GENERATORS.has(module.fill.generator) && node.generatorCtx === undefined && node.generatorCanvas) {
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
  }

  /** Called every frame (or on a throttled interval) to redraw animated procedural fills. */
  tickGenerators(modules: Module[], palette: Palette | null) {
    if (!this.ready) return;
    const now = performance.now();
    for (const module of modules) {
      if (module.fill.kind !== 'generator') continue;
      if (!ANIMATED_GENERATORS.has(module.fill.generator)) continue;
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
      renderGenerator(ctx, { width: dim.w, height: dim.h, fill: module.fill, palette, time: this.elapsed });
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
