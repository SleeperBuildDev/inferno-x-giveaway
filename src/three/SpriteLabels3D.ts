import * as THREE from 'three';
import { FIGHTER_PALETTES, extractMonogram } from './types';

export type LabelVariant =
  | 'normal'
  | 'local'
  | 'winner'
  | 'duelist'
  | 'placeholder';

export type AvatarVariant = 'normal' | 'local' | 'winner';

export interface LabelSpriteEntry {
  texture: THREE.CanvasTexture;
  aspect: number;
  variant: LabelVariant;
}

/**
 * Shared procedural radial glow & flare textures plus high-DPI cached canvas
 * generators for crisp @username pills and 3D Profile Ball monogram emblems.
 */
export class SpriteAssets3D {
  public readonly haloTexture: THREE.CanvasTexture;
  public readonly whiteHaloTexture: THREE.CanvasTexture;
  public readonly beaconTexture: THREE.CanvasTexture;

  private readonly labelCache = new Map<string, LabelSpriteEntry>();
  private readonly avatarCache = new Map<string, THREE.CanvasTexture>();

  constructor() {
    this.haloTexture = this.createRadialGlowTexture([
      [0.0, 'rgba(255, 255, 255, 1.0)'],
      [0.18, 'rgba(255, 236, 120, 0.95)'],
      [0.42, 'rgba(255, 184, 0, 0.48)'],
      [0.72, 'rgba(255, 107, 0, 0.14)'],
      [1.0, 'rgba(255, 107, 0, 0.0)'],
    ]);

    this.whiteHaloTexture = this.createRadialGlowTexture([
      [0.0, 'rgba(255, 255, 255, 1.0)'],
      [0.24, 'rgba(255, 245, 200, 0.85)'],
      [0.55, 'rgba(255, 225, 26, 0.30)'],
      [1.0, 'rgba(255, 184, 0, 0.0)'],
    ]);

    this.beaconTexture = this.createStarFlareTexture();
  }

  private createRadialGlowTexture(
    stops: Array<[number, string]>
  ): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const half = size / 2;
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      for (const [offset, color] of stops) {
        grad.addColorStop(offset, color);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createStarFlareTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const c = size / 2;
      ctx.clearRect(0, 0, size, size);

      const baseGrad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.6);
      baseGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      baseGrad.addColorStop(0.25, 'rgba(255, 225, 26, 0.65)');
      baseGrad.addColorStop(0.65, 'rgba(255, 184, 0, 0.12)');
      baseGrad.addColorStop(1, 'rgba(255, 184, 0, 0)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, size, size);

      ctx.save();
      ctx.translate(c, c);
      for (const angle of [0, Math.PI / 2]) {
        ctx.save();
        ctx.rotate(angle);
        const rayGrad = ctx.createLinearGradient(-c, 0, c, 0);
        rayGrad.addColorStop(0, 'rgba(255, 225, 26, 0)');
        rayGrad.addColorStop(0.35, 'rgba(255, 225, 26, 0.45)');
        rayGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
        rayGrad.addColorStop(0.65, 'rgba(255, 225, 26, 0.45)');
        rayGrad.addColorStop(1, 'rgba(255, 225, 26, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(-c * 0.95, 0);
        ctx.quadraticCurveTo(0, -4.2, c * 0.95, 0);
        ctx.quadraticCurveTo(0, 4.2, -c * 0.95, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * High-DPI 3D Profile Ball face texture: vibrant jewel-plasma metallic orb,
   * glossy specular crystal highlight, Electric Gold outer rim, and bold monogram initials.
   */
  public getProfileBallTexture(
    username: string,
    paletteIndex: number,
    variant: AvatarVariant
  ): THREE.CanvasTexture {
    const monogram = extractMonogram(username);
    const key = `${variant}::${paletteIndex}::${monogram}`;
    const existing = this.avatarCache.get(key);
    if (existing) return existing;

    const size = 160;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      const c = size / 2;
      const r = size * 0.41;
      const pal =
        FIGHTER_PALETTES[paletteIndex % FIGHTER_PALETTES.length] ??
        FIGHTER_PALETTES[0];

      ctx.clearRect(0, 0, size, size);

      // Soft outer gold plasma bloom
      const outerBloom = ctx.createRadialGradient(c, c, r * 0.72, c, c, c);
      outerBloom.addColorStop(
        0,
        variant === 'winner'
          ? 'rgba(255, 225, 26, 0.65)'
          : 'rgba(255, 225, 26, 0.34)'
      );
      outerBloom.addColorStop(1, 'rgba(255, 184, 0, 0)');
      ctx.fillStyle = outerBloom;
      ctx.fillRect(0, 0, size, size);

      // Core metallic 3D shaded orb
      ctx.save();
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.clip();

      const sphereGrad = ctx.createRadialGradient(
        c - r * 0.32,
        c - r * 0.36,
        r * 0.08,
        c,
        c,
        r * 1.12
      );
      if (variant === 'winner') {
        sphereGrad.addColorStop(0, '#FFFFFF');
        sphereGrad.addColorStop(0.28, '#FFE84D');
        sphereGrad.addColorStop(0.68, '#D97706');
        sphereGrad.addColorStop(1, '#3B1A00');
      } else {
        sphereGrad.addColorStop(0, pal.cssHighlight);
        sphereGrad.addColorStop(0.38, pal.cssMid);
        sphereGrad.addColorStop(0.84, pal.cssDeep);
        sphereGrad.addColorStop(1, '#050507');
      }
      ctx.fillStyle = sphereGrad;
      ctx.fillRect(0, 0, size, size);

      // Lower golden rim bounce light
      const bounceGrad = ctx.createRadialGradient(
        c + r * 0.25,
        c + r * 0.55,
        2,
        c + r * 0.25,
        c + r * 0.55,
        r * 0.75
      );
      bounceGrad.addColorStop(0, 'rgba(255, 225, 26, 0.48)');
      bounceGrad.addColorStop(1, 'rgba(255, 225, 26, 0)');
      ctx.fillStyle = bounceGrad;
      ctx.fillRect(0, 0, size, size);

      // Studio upper-left glass specular crescent
      ctx.beginPath();
      ctx.ellipse(
        c - r * 0.22,
        c - r * 0.44,
        r * 0.42,
        r * 0.2,
        -0.42,
        0,
        Math.PI * 2
      );
      const specGrad = ctx.createLinearGradient(c - r, c - r, c, c);
      specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
      specGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = specGrad;
      ctx.fill();

      // Subtle dark scrim behind initials for 4.5:1+ razor contrast on every palette
      const scrimGrad = ctx.createRadialGradient(c, c, 0, c, c, r * 0.78);
      scrimGrad.addColorStop(0, 'rgba(5, 5, 7, 0.46)');
      scrimGrad.addColorStop(1, 'rgba(5, 5, 7, 0.0)');
      ctx.fillStyle = scrimGrad;
      ctx.fillRect(0, 0, size, size);

      ctx.restore();

      // Precision Electric Gold outer fighter ring
      const rimGrad = ctx.createLinearGradient(c - r, c - r, c + r, c + r);
      rimGrad.addColorStop(0, '#FFFFFF');
      rimGrad.addColorStop(0.28, '#FFE11A');
      rimGrad.addColorStop(0.7, '#FFB800');
      rimGrad.addColorStop(1, '#FFF3B0');

      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = variant === 'winner' ? 7.5 : variant === 'local' ? 6.5 : 4.8;
      ctx.stroke();

      // Double inner filigree hairline for local / winner
      if (variant === 'local' || variant === 'winner') {
        ctx.beginPath();
        ctx.arc(c, c, r - 8.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 232, 84, 0.72)';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }

      // Bold high-contrast Monogram Initial Emblem
      ctx.save();
      ctx.font =
        '800 50px "Chakra Petch", "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(5, 5, 7, 0.92)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = variant === 'winner' ? '#FFFCE8' : '#FFFFFF';
      ctx.fillText(monogram, c, c + 3);
      ctx.restore();

      // Tiny royal 3-point crown perched at top rim for local / winner
      if (variant === 'local' || variant === 'winner') {
        this.drawMiniCrown(ctx, c, c - r - 2, 13, '#FFE11A');
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;

    this.avatarCache.set(key, texture);
    return texture;
  }

  /**
   * Retrieve or render a crisp high-DPI canvas pill sprite texture for a username.
   */
  public getLabelTexture(
    rawText: string,
    variant: LabelVariant
  ): LabelSpriteEntry {
    const key = `${variant}::${rawText}`;
    const existing = this.labelCache.get(key);
    if (existing) return existing;

    const entry = this.renderPillTexture(rawText, variant);
    this.labelCache.set(key, entry);
    return entry;
  }

  /**
   * Prune unused label & avatar textures so VRAM stays minimal on long live sessions.
   */
  public pruneUnused(
    activeLabelKeys: Set<string>,
    activeAvatarKeys: Set<string>
  ): void {
    for (const [key, item] of this.labelCache.entries()) {
      if (!activeLabelKeys.has(key)) {
        item.texture.dispose();
        this.labelCache.delete(key);
      }
    }
    for (const [key, tex] of this.avatarCache.entries()) {
      if (!activeAvatarKeys.has(key)) {
        tex.dispose();
        this.avatarCache.delete(key);
      }
    }
  }

  private renderPillTexture(
    rawText: string,
    variant: LabelVariant
  ): LabelSpriteEntry {
    const scale = 2;
    const maxLen = variant === 'placeholder' ? 28 : 16;
    const text =
      rawText.length > maxLen ? `${rawText.slice(0, maxLen - 1)}…` : rawText;

    const fontWeight =
      variant === 'winner' || variant === 'local' || variant === 'duelist'
        ? 700
        : 600;
    const fontSize =
      variant === 'winner'
        ? 29
        : variant === 'duelist'
          ? 27
          : variant === 'local'
            ? 25
            : variant === 'placeholder'
              ? 21
              : 23;
    const fontFamily =
      '"Space Grotesk", "Chakra Petch", ui-sans-serif, system-ui, -apple-system, sans-serif';
    const font = `${fontWeight} ${fontSize}px ${fontFamily}`;

    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    let textWidth = text.length * fontSize * 0.62;
    if (measureCtx) {
      measureCtx.font = font;
      textWidth = measureCtx.measureText(text).width;
    }

    const hasCrown = variant === 'local' || variant === 'winner';
    const iconSlot = hasCrown
      ? 30
      : variant === 'normal' || variant === 'duelist'
        ? 16
        : 0;
    const padX = variant === 'winner' || variant === 'duelist' ? 22 : 17;
    const padY = variant === 'winner' || variant === 'duelist' ? 13 : 10;
    const glowMargin =
      variant === 'winner'
        ? 16
        : variant === 'duelist' || variant === 'local'
          ? 12
          : 8;

    const pillW = Math.ceil(textWidth + iconSlot + padX * 2);
    const pillH = Math.ceil(fontSize + padY * 2);
    const logicalW = pillW + glowMargin * 2;
    const logicalH = pillH + glowMargin * 2;

    const canvas = document.createElement('canvas');
    canvas.width = logicalW * scale;
    canvas.height = logicalH * scale;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.scale(scale, scale);
      ctx.clearRect(0, 0, logicalW, logicalH);

      const x = glowMargin;
      const y = glowMargin;
      const radius = pillH * 0.5;

      if (variant === 'winner' || variant === 'local' || variant === 'duelist') {
        ctx.save();
        ctx.shadowColor =
          variant === 'winner'
            ? 'rgba(255, 225, 26, 0.88)'
            : variant === 'duelist'
              ? 'rgba(255, 184, 0, 0.72)'
              : 'rgba(255, 225, 26, 0.55)';
        ctx.shadowBlur = variant === 'winner' ? 16 : 11;
        this.drawRoundedRect(ctx, x, y, pillW, pillH, radius);
        ctx.fillStyle = 'rgba(14, 12, 8, 0.94)';
        ctx.fill();
        ctx.restore();
      }

      this.drawRoundedRect(ctx, x, y, pillW, pillH, radius);
      const bgGrad = ctx.createLinearGradient(x, y, x, y + pillH);
      if (variant === 'winner') {
        bgGrad.addColorStop(0, 'rgba(42, 30, 6, 0.96)');
        bgGrad.addColorStop(1, 'rgba(12, 10, 6, 0.96)');
      } else if (variant === 'duelist') {
        bgGrad.addColorStop(0, 'rgba(24, 18, 8, 0.95)');
        bgGrad.addColorStop(1, 'rgba(8, 9, 14, 0.95)');
      } else if (variant === 'local') {
        bgGrad.addColorStop(0, 'rgba(26, 22, 8, 0.92)');
        bgGrad.addColorStop(1, 'rgba(9, 10, 14, 0.92)');
      } else if (variant === 'placeholder') {
        bgGrad.addColorStop(0, 'rgba(12, 13, 18, 0.65)');
        bgGrad.addColorStop(1, 'rgba(7, 8, 12, 0.72)');
      } else {
        bgGrad.addColorStop(0, 'rgba(14, 16, 24, 0.88)');
        bgGrad.addColorStop(1, 'rgba(7, 8, 13, 0.88)');
      }
      ctx.fillStyle = bgGrad;
      ctx.fill();

      this.drawRoundedRect(ctx, x, y, pillW, pillH, radius);
      const borderGrad = ctx.createLinearGradient(x, y, x + pillW, y + pillH);
      if (variant === 'winner') {
        borderGrad.addColorStop(0, '#FFFFFF');
        borderGrad.addColorStop(0.35, '#FFE11A');
        borderGrad.addColorStop(0.75, '#FFB800');
        borderGrad.addColorStop(1, '#FFF3B0');
        ctx.lineWidth = 2.6;
      } else if (variant === 'duelist') {
        borderGrad.addColorStop(0, '#FFE11A');
        borderGrad.addColorStop(0.5, '#FFFFFF');
        borderGrad.addColorStop(1, '#FFB800');
        ctx.lineWidth = 2.2;
      } else if (variant === 'local') {
        borderGrad.addColorStop(0, '#FFE11A');
        borderGrad.addColorStop(0.5, '#FFB800');
        borderGrad.addColorStop(1, '#FFE11A');
        ctx.lineWidth = 2.0;
      } else if (variant === 'placeholder') {
        borderGrad.addColorStop(0, 'rgba(255, 225, 26, 0.28)');
        borderGrad.addColorStop(1, 'rgba(255, 184, 0, 0.14)');
        ctx.lineWidth = 1.2;
      } else {
        borderGrad.addColorStop(0, 'rgba(255, 225, 26, 0.52)');
        borderGrad.addColorStop(0.5, 'rgba(255, 184, 0, 0.28)');
        borderGrad.addColorStop(1, 'rgba(255, 225, 26, 0.45)');
        ctx.lineWidth = 1.35;
      }
      ctx.strokeStyle = borderGrad;
      ctx.stroke();

      const centerY = y + pillH * 0.5;
      if (hasCrown) {
        this.drawMiniCrown(
          ctx,
          x + padX + 9,
          centerY + 1,
          variant === 'winner' ? 10.5 : 9,
          '#FFE11A'
        );
      } else if (variant === 'normal' || variant === 'duelist') {
        ctx.beginPath();
        ctx.arc(
          x + padX + 4,
          centerY,
          variant === 'duelist' ? 4.2 : 3.6,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = '#FFE11A';
        ctx.fill();
      }

      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      if (variant === 'winner') {
        ctx.fillStyle = '#FFE11A';
      } else if (variant === 'duelist') {
        ctx.fillStyle = '#FFFFFF';
      } else if (variant === 'local') {
        ctx.fillStyle = '#FFE854';
      } else if (variant === 'placeholder') {
        ctx.fillStyle = 'rgba(255, 232, 148, 0.72)';
      } else {
        ctx.fillStyle = '#F8FAFC';
      }
      ctx.fillText(text, x + padX + iconSlot, centerY + 0.5);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;

    return {
      texture,
      aspect: logicalW / logicalH,
      variant,
    };
  }

  private drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  private drawMiniCrown(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.45);
    ctx.lineTo(-r * 1.0, -r * 0.35);
    ctx.lineTo(-r * 0.38, r * 0.08);
    ctx.lineTo(0, -r * 0.68);
    ctx.lineTo(r * 0.38, r * 0.08);
    ctx.lineTo(r * 1.0, -r * 0.35);
    ctx.lineTo(r * 0.85, r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-r * 0.78, r * 0.58, r * 1.56, r * 0.16);
    ctx.restore();
  }

  public dispose(): void {
    this.haloTexture.dispose();
    this.whiteHaloTexture.dispose();
    this.beaconTexture.dispose();
    for (const item of this.labelCache.values()) {
      item.texture.dispose();
    }
    this.labelCache.clear();
    for (const tex of this.avatarCache.values()) {
      tex.dispose();
    }
    this.avatarCache.clear();
  }
}
