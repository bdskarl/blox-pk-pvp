import * as THREE from 'three';
import { AdBoardSlot } from '../types';

interface BoardVisual {
  slot: AdBoardSlot;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  imageEl: HTMLImageElement | null;
  mesh: THREE.Mesh;
}

export class AdBoardManager {
  public readonly group = new THREE.Group();
  private visuals: BoardVisual[] = [];
  private scrollPhase = 0;

  constructor(slots: AdBoardSlot[]) {
    this.buildBoards(slots);
  }

  private buildBoards(slots: AdBoardSlot[]) {
    const boardWidth = 4.9;
    const boardHeight = 1.65;
    const spacing = 5.15;
    const zPos = -14.7;

    const frameMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.4,
      roughness: 0.4,
    });
    const legMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      metalness: 0.5,
      roughness: 0.5,
    });

    // Long continuous stadium perimeter base behind boards
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(spacing * slots.length + 6, 0.4, 0.6),
      frameMat,
    );
    wall.position.set(0, 0.2, zPos - 0.15);
    wall.receiveShadow = true;
    this.group.add(wall);

    slots.forEach((slot, i) => {
      const offsetX = (i - (slots.length - 1) / 2) * spacing;
      const isChamp = Boolean(slot.isChampionSlot);
      const h = isChamp ? boardHeight + 0.32 : boardHeight;

      // Backing frame
      const frame = new THREE.Mesh(new THREE.BoxGeometry(boardWidth + 0.18, h + 0.18, 0.26), frameMat);
      frame.position.set(offsetX, h / 2 + 0.25, zPos);
      frame.castShadow = true;
      this.group.add(frame);

      // Support legs
      [-1.8, 1.8].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.5), legMat);
        leg.position.set(offsetX + lx, 0.2, zPos - 0.15);
        this.group.add(leg);
      });

      // Dynamic LED Canvas Screen
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 192;
      const ctx = canvas.getContext('2d')!;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;

      const screenMat = new THREE.MeshStandardMaterial({
        map: texture,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: texture,
        emissiveIntensity: isChamp ? 0.85 : 0.72,
        roughness: 0.25,
      });

      const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(boardWidth, h), screenMat);
      screenMesh.position.set(offsetX, h / 2 + 0.25, zPos + 0.14);
      this.group.add(screenMesh);

      const visual: BoardVisual = {
        slot,
        canvas,
        ctx,
        texture,
        imageEl: null,
        mesh: screenMesh,
      };
      this.visuals.push(visual);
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
    slots.forEach((slot, idx) => {
      const v = this.visuals[idx];
      if (!v) return;
      const imgChanged = v.slot.imageUrl !== slot.imageUrl;
      v.slot = slot;
      if (imgChanged) {
        this.loadImageIfNeeded(v);
      }
      this.drawBoard(v, this.scrollPhase);
    });
  }

  private drawBoard(v: BoardVisual, phase: number) {
    const { ctx, canvas, slot, imageEl } = v;
    const w = canvas.width;
    const h = canvas.height;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, slot.bgColor);
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Optional uploaded sponsor image cover
    if (imageEl) {
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.drawImage(imageEl, 0, 0, w, h);
      ctx.restore();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, w, h);
    }

    // Animated neon top/bottom LED strips
    const barShift = (phase * 140) % w;
    ctx.fillStyle = slot.accentColor;
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);

    // Shimmer pulse highlight
    const shimmerGrad = ctx.createLinearGradient(barShift - 90, 0, barShift + 90, 0);
    shimmerGrad.addColorStop(0, 'rgba(255,255,255,0)');
    shimmerGrad.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    shimmerGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shimmerGrad;
    ctx.fillRect(0, 10, w, h - 20);

    // Champion badge or AD badge
    ctx.fillStyle = slot.accentColor;
    ctx.fillRect(18, 22, slot.isChampionSlot ? 114 : 68, 28);
    ctx.fillStyle = '#09090b';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(slot.isChampionSlot ? 'CHAMPION' : 'AD SLOT', 28, 36);

    // Brand Title
    ctx.fillStyle = slot.textColor;
    ctx.font = slot.isChampionSlot ? '900 38px system-ui, sans-serif' : '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = slot.accentColor;
    ctx.shadowBlur = 12;
    ctx.fillText(slot.brandName, w / 2, h * 0.49, w - 40);
    ctx.shadowBlur = 0;

    // Tagline
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(slot.tagline, w / 2, h * 0.77, w - 36);

    // Subtle LED pixel scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }

    v.texture.needsUpdate = true;
  }

  public update(dt: number) {
    this.scrollPhase += dt;
    // Redraw at ~12fps for smooth shimmer without wasting CPU
    if (Math.floor((this.scrollPhase - dt) * 12) !== Math.floor(this.scrollPhase * 12)) {
      for (const v of this.visuals) {
        this.drawBoard(v, this.scrollPhase);
      }
    }
  }
}
