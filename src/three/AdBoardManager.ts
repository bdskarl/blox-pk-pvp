import * as THREE from 'three';
import { AdBoardSlot } from '../types';

interface BoardLayout {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
}

interface BoardVisual {
  slot: AdBoardSlot;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  imageEl: HTMLImageElement | null;
  mesh: THREE.Mesh;
}

// 3-Tier Times Square-style Mega LED Billboard Wall (13 boards total, zero crowd clutter!)
const LAYOUT_BY_ID: Record<string, BoardLayout> = {
  // Tier 3 — Giant Skyline Mega Wall (top)
  'tier3-left':    { x: -8.75, y: 5.75, z: -15.7, w: 7.8, h: 2.25 },
  'tier3-center':  { x:  0.0,  y: 5.85, z: -15.65, w: 9.2, h: 2.45 },
  'tier3-right':   { x:  8.75, y: 5.75, z: -15.7, w: 7.8, h: 2.25 },

  // Tier 2 — Upper Stadium Prime Row (directly above goal crossbar, 100% clear!)
  'tier2-0':       { x: -10.35, y: 3.3, z: -15.25, w: 4.9, h: 1.8 },
  'tier2-1':       { x: -5.2,   y: 3.3, z: -15.25, w: 4.9, h: 1.8 },
  'tier2-2':       { x:  0.0,   y: 3.35, z: -15.2, w: 5.1, h: 1.9 },
  'tier2-3':       { x:  5.2,   y: 3.3, z: -15.25, w: 4.9, h: 1.8 },
  'tier2-4':       { x:  10.35, y: 3.3, z: -15.25, w: 4.9, h: 1.8 },

  // Tier 1 — Pitch-Side A-Board Row
  'tier1-0':       { x: -10.35, y: 1.12, z: -14.8, w: 4.9, h: 1.65 },
  'tier1-1':       { x: -5.2,   y: 1.12, z: -14.8, w: 4.9, h: 1.65 },
  'tier1-2-champ': { x:  0.0,   y: 1.24, z: -14.75, w: 5.05, h: 1.9 },
  'tier1-3':       { x:  5.2,   y: 1.12, z: -14.8, w: 4.9, h: 1.65 },
  'tier1-4':       { x:  10.35, y: 1.12, z: -14.8, w: 4.9, h: 1.65 },
};

export class AdBoardManager {
  public readonly group = new THREE.Group();
  private visuals = new Map<string, BoardVisual>();
  private scrollPhase = 0;

  constructor(slots: AdBoardSlot[]) {
    this.buildWallStructure();
    this.buildBoards(slots);
  }

  private buildWallStructure() {
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#0b1120',
      metalness: 0.6,
      roughness: 0.45,
    });
    const trussMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.5,
      roughness: 0.5,
    });
    const neonTrimMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

    // Massive sleek dark stadium mega-wall backing (replaces the old crowd stands!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(28.4, 7.6, 0.7), steelMat);
    backWall.position.set(0, 3.8, -16.25);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    // Structural steel outer pillars framing the billboard mega-wall (never overlap LED text!)
    [-13.95, 13.95].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.2, 0.9), trussMat);
      pillar.position.set(px, 4.1, -15.85);
      this.group.add(pillar);
    });

    // Horizontal tier ledges & glowing cyan/magenta architectural accent strips
    [0.15, 2.22, 4.42, 7.35].forEach((ly, idx) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.2, 0.95), trussMat);
      beam.position.set(0, ly, -15.65 + (3 - idx) * 0.22);
      this.group.add(beam);
    });

    // Top skyline crown light strip
    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(28.2, 0.12, 0.14), neonTrimMat);
    topStrip.position.set(0, 7.45, -15.45);
    this.group.add(topStrip);
  }

  private buildBoards(slots: AdBoardSlot[]) {
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#090d1a',
      metalness: 0.45,
      roughness: 0.4,
    });

    slots.forEach((slot) => {
      const layout = LAYOUT_BY_ID[slot.id];
      if (!layout) return;

      const isChamp = Boolean(slot.isChampionSlot);

      // Sleek metallic LED casing
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(layout.w + 0.16, layout.h + 0.16, 0.24),
        frameMat,
      );
      frame.position.set(layout.x, layout.y, layout.z);
      frame.castShadow = true;
      this.group.add(frame);

      // High-res Canvas2D LED display (wider canvas for giant Tier 3 boards!)
      const canvas = document.createElement('canvas');
      canvas.width = slot.tier === 3 ? 768 : 512;
      canvas.height = slot.tier === 3 ? 224 : 192;
      const ctx = canvas.getContext('2d')!;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;

      const screenMat = new THREE.MeshStandardMaterial({
        map: texture,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: texture,
        emissiveIntensity: isChamp ? 0.92 : slot.tier === 3 ? 0.85 : 0.78,
        roughness: 0.22,
      });

      const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(layout.w, layout.h), screenMat);
      screenMesh.position.set(layout.x, layout.y, layout.z + 0.13);
      this.group.add(screenMesh);

      const visual: BoardVisual = {
        slot,
        canvas,
        ctx,
        texture,
        imageEl: null,
        mesh: screenMesh,
      };
      this.visuals.set(slot.id, visual);
      this.loadImageIfNeeded(visual);
      this.drawBoard(visual, 0);
    });
  }

  private loadImageIfNeeded(visual: BoardVisual) {
    if (!visual.slot.imageUrl) {
      visual.imageEl = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      visual.imageEl = img;
      this.drawBoard(visual, this.scrollPhase);
    };
    img.onerror = () => {
      visual.imageEl = null;
    };
    img.src = visual.slot.imageUrl;
  }

  public updateSlots(slots: AdBoardSlot[]) {
    for (const slot of slots) {
      const v = this.visuals.get(slot.id);
      if (!v) continue;
      const imgChanged = v.slot.imageUrl !== slot.imageUrl;
      v.slot = slot;
      if (imgChanged) {
        this.loadImageIfNeeded(v);
      }
      this.drawBoard(v, this.scrollPhase);
    }
  }

  private drawBoard(v: BoardVisual, phase: number) {
    const { ctx, canvas, slot, imageEl } = v;
    const w = canvas.width;
    const h = canvas.height;
    const isGiant = slot.tier === 3;

    // Vivid diagonal LED background gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, slot.bgColor);
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (imageEl) {
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.drawImage(imageEl, 0, 0, w, h);
      ctx.restore();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(0, 0, w, h);
    }

    // Glowing top & bottom LED borders
    ctx.fillStyle = slot.accentColor;
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);

    // Subtle moving LED shimmer sweep
    const barShift = ((phase * 130) + slot.positionIndex * 70) % (w + 180) - 90;
    const shimmerGrad = ctx.createLinearGradient(barShift - 90, 0, barShift + 90, 0);
    shimmerGrad.addColorStop(0, 'rgba(255,255,255,0)');
    shimmerGrad.addColorStop(0.5, 'rgba(255,255,255,0.2)');
    shimmerGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shimmerGrad;
    ctx.fillRect(0, 10, w, h - 20);

    // Tier / Champion Badge
    const badgeText = slot.isChampionSlot
      ? 'CHAMPION #1'
      : slot.tier === 3
        ? 'MEGA AD'
        : slot.tier === 2
          ? 'PRIME LED'
          : 'AD SLOT';
    ctx.fillStyle = slot.accentColor;
    ctx.fillRect(16, 20, slot.isChampionSlot ? 132 : 94, 26);
    ctx.fillStyle = '#09090b';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 24, 33);

    // Brand Title (extra huge on Tier 3 Mega Billboards!)
    ctx.fillStyle = slot.textColor;
    ctx.font = isGiant
      ? '900 58px system-ui, sans-serif'
      : slot.isChampionSlot
        ? '900 38px system-ui, sans-serif'
        : '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = slot.accentColor;
    ctx.shadowBlur = 14;
    ctx.fillText(slot.brandName, w / 2, h * 0.5, w - 42);
    ctx.shadowBlur = 0;

    // Tagline
    ctx.fillStyle = '#e2e8f0';
    ctx.font = isGiant ? '800 28px system-ui, sans-serif' : '700 22px system-ui, sans-serif';
    ctx.fillText(slot.tagline, w / 2, h * 0.79, w - 38);

    // LED pixel matrix scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }

    v.texture.needsUpdate = true;
  }

  public update(dt: number) {
    this.scrollPhase += dt;
    if (Math.floor((this.scrollPhase - dt) * 10) !== Math.floor(this.scrollPhase * 10)) {
      for (const v of this.visuals.values()) {
        this.drawBoard(v, this.scrollPhase);
      }
    }
  }
}
