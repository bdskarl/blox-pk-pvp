import * as THREE from 'three';

export interface RobloxCharacterConfig {
  jerseyColor: string;
  shortsColor: string;
  skinColor: string;
  number: string;
  isKeeper?: boolean;
  hasCrown?: boolean;
}

export type CharacterAnimState =
  | 'idle'
  | 'run_kick'
  | 'dive_left'   // world -X dive
  | 'dive_right'  // world +X dive
  | 'dive_center'
  | 'celebrate'
  | 'defeat';

function createFaceTexture(expression: 'focused' | 'happy' | 'shock'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Transparent background so head base color shines through? Better: draw skin-independent overlay or solid bg
  ctx.fillStyle = '#f8d29d';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle rosy cheeks
  ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
  ctx.beginPath();
  ctx.ellipse(68, 152, 20, 12, 0, 0, Math.PI * 2);
  ctx.ellipse(188, 152, 20, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Roblox iconic eyes
  ctx.fillStyle = '#111827';
  if (expression === 'happy') {
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#111827';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(88, 115, 18, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(168, 115, 18, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(88, 112, 13, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(168, 112, 13, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye highlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(83, 105, 5, 0, Math.PI * 2);
    ctx.arc(163, 105, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  if (expression === 'focused') {
    ctx.beginPath();
    ctx.moveTo(64, 82);
    ctx.lineTo(106, 92);
    ctx.moveTo(192, 82);
    ctx.lineTo(150, 92);
    ctx.stroke();
  } else if (expression === 'shock') {
    ctx.beginPath();
    ctx.moveTo(68, 86);
    ctx.lineTo(106, 76);
    ctx.moveTo(188, 86);
    ctx.lineTo(150, 76);
    ctx.stroke();
  }

  // Mouth
  ctx.strokeStyle = '#111827';
  ctx.fillStyle = '#111827';
  ctx.lineWidth = 9;
  if (expression === 'focused') {
    // Confident smirk
    ctx.beginPath();
    ctx.moveTo(96, 174);
    ctx.quadraticCurveTo(132, 184, 166, 166);
    ctx.stroke();
  } else if (expression === 'happy') {
    ctx.beginPath();
    ctx.arc(128, 158, 36, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(128, 180, 16, Math.PI, 0);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(128, 176, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.68;
}

function createJerseyTexture(color: string, number: string, isBack: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const lightBg = isLightColor(color);
  const numFill = lightBg ? '#0f172a' : '#ffffff';
  const numStroke = lightBg ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.48)';

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);

  // Sporty vertical stripes
  ctx.fillStyle = lightBg ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.14)';
  ctx.fillRect(36, 0, 26, 256);
  ctx.fillRect(194, 0, 26, 256);

  // Collar trim
  ctx.fillStyle = lightBg ? '#0f172a' : '#ffffff';
  ctx.fillRect(0, 0, 256, 18);

  if (isBack) {
    ctx.fillStyle = numFill;
    ctx.font = '900 128px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = numStroke;
    ctx.lineWidth = 10;
    ctx.strokeText(number, 128, 142);
    ctx.fillText(number, 128, 142);
  } else {
    // Chest badge
    ctx.fillStyle = lightBg ? '#2563eb' : '#facc15';
    ctx.beginPath();
    ctx.arc(178, 76, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = numFill;
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number, 88, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RobloxCharacter {
  public readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();

  private headFrontMat: THREE.MeshStandardMaterial;
  private faceTextures: Record<'focused' | 'happy' | 'shock', THREE.CanvasTexture>;
  private torsoMesh: THREE.Mesh;
  private jerseyMat!: THREE.MeshStandardMaterial;

  private state: CharacterAnimState = 'idle';
  private animTime = 0;
  private basePos = new THREE.Vector3();
  private baseRotY = 0;

  constructor(config: RobloxCharacterConfig) {
    this.faceTextures = {
      focused: createFaceTexture('focused'),
      happy: createFaceTexture('happy'),
      shock: createFaceTexture('shock'),
    };

    const skinMat = new THREE.MeshStandardMaterial({ color: config.skinColor, roughness: 0.55 });
    this.headFrontMat = new THREE.MeshStandardMaterial({
      map: this.faceTextures.focused,
      roughness: 0.5,
    });
    const jerseyMat = new THREE.MeshStandardMaterial({ color: config.jerseyColor, roughness: 0.5 });
    this.jerseyMat = jerseyMat;
    const shortsMat = new THREE.MeshStandardMaterial({ color: config.shortsColor, roughness: 0.6 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.7 });

    // Root -> bodyPivot (placed at hip height = 0.92m)
    this.bodyPivot.position.set(0, 0.92, 0);
    this.root.add(this.bodyPivot);

    // Torso (Roblox blocky chest)
    const frontTex = createJerseyTexture(config.jerseyColor, config.number, false);
    const backTex = createJerseyTexture(config.jerseyColor, config.number, true);
    const torsoMats = [
      jerseyMat,
      jerseyMat,
      jerseyMat,
      shortsMat,
      new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.5 }), // +Z front
      new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.5 }),  // -Z back
    ];
    this.torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.84, 0.42), torsoMats);
    this.torsoMesh.position.set(0, 0.42, 0);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.bodyPivot.add(this.torsoMesh);

    // Head (Roblox slightly rounded cube feel + hair cap)
    this.headGroup.position.set(0, 0.88, 0);
    const headMats = [
      skinMat,
      skinMat,
      skinMat,
      skinMat,
      this.headFrontMat, // +Z face
      skinMat,
    ];
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), headMats);
    headMesh.position.set(0, 0.27, 0);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    // Hair cap (blocky stylized hair)
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.58), hairMat);
    hairTop.position.set(0, 0.54, -0.02);
    hairTop.castShadow = true;
    this.headGroup.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.12), hairMat);
    hairBack.position.set(0, 0.36, -0.25);
    this.headGroup.add(hairBack);

    if (config.hasCrown) {
      const crownMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        metalness: 0.6,
        roughness: 0.25,
        emissive: '#713f12',
        emissiveIntensity: 0.3,
      });
      const crownBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), crownMat);
      crownBase.position.set(0, 0.68, 0);
      this.headGroup.add(crownBase);
    }
    this.bodyPivot.add(this.headGroup);

    // Arms (shoulder pivots)
    const makeArm = (side: -1 | 1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.53, 0.78, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.32), jerseyMat);
      sleeve.position.set(0, -0.17, 0);
      sleeve.castShadow = true;
      pivot.add(sleeve);

      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.44, 0.28), skinMat);
      forearm.position.set(0, -0.54, 0);
      forearm.castShadow = true;
      pivot.add(forearm);

      if (config.isKeeper) {
        const glove = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.34), gloveMat);
        glove.position.set(0, -0.78, 0);
        glove.castShadow = true;
        pivot.add(glove);
      }
      this.bodyPivot.add(pivot);
    };
    makeArm(-1, this.leftArmPivot);
    makeArm(1, this.rightArmPivot);

    // Legs (hip pivots)
    const makeLeg = (side: -1 | 1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.2, 0, 0);
      const shortMesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.38), shortsMat);
      shortMesh.position.set(0, -0.18, 0);
      shortMesh.castShadow = true;
      pivot.add(shortMesh);

      const sockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.32), jerseyMat);
      sockMesh.position.set(0, -0.56, 0);
      sockMesh.castShadow = true;
      pivot.add(sockMesh);

      const shoeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.46), shoeMat);
      shoeMesh.position.set(0, -0.84, 0.06);
      shoeMesh.castShadow = true;
      pivot.add(shoeMesh);

      this.bodyPivot.add(pivot);
    };
    makeLeg(-1, this.leftLegPivot);
    makeLeg(1, this.rightLegPivot);
  }

  public updateAppearance(jerseyColor: string, number: string) {
    const cleanNum = String(number ?? '10').replace(/[^0-9]/g, '').slice(0, 2) || '10';
    const frontTex = createJerseyTexture(jerseyColor, cleanNum, false);
    const backTex = createJerseyTexture(jerseyColor, cleanNum, true);
    if (this.jerseyMat) {
      this.jerseyMat.color.set(jerseyColor);
    }
    const mats = this.torsoMesh.material as THREE.MeshStandardMaterial[];
    mats[0].color.set(jerseyColor);
    mats[1].color.set(jerseyColor);
    mats[2].color.set(jerseyColor);
    mats[4].map?.dispose();
    mats[4].map = frontTex;
    mats[4].needsUpdate = true;
    mats[5].map?.dispose();
    mats[5].map = backTex;
    mats[5].needsUpdate = true;
  }

  public setBaseTransform(x: number, y: number, z: number, rotY: number) {
    this.basePos.set(x, y, z);
    this.baseRotY = rotY;
    this.root.position.copy(this.basePos);
    this.root.rotation.set(0, this.baseRotY, 0);
  }

  public setExpression(expr: 'focused' | 'happy' | 'shock') {
    this.headFrontMat.map = this.faceTextures[expr];
    this.headFrontMat.needsUpdate = true;
  }

  public setState(next: CharacterAnimState) {
    this.state = next;
    this.animTime = 0;
    if (next === 'celebrate') this.setExpression('happy');
    else if (next === 'defeat') this.setExpression('shock');
    else this.setExpression('focused');

    if (next === 'idle') {
      this.resetPose();
    }
  }

  private resetPose() {
    this.root.position.copy(this.basePos);
    this.root.rotation.set(0, this.baseRotY, 0);
    this.bodyPivot.position.set(0, 0.92, 0);
    this.bodyPivot.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.leftArmPivot.rotation.set(0, 0, 0);
    this.rightArmPivot.rotation.set(0, 0, 0);
    this.leftLegPivot.rotation.set(0, 0, 0);
    this.rightLegPivot.rotation.set(0, 0, 0);
  }

  public update(dt: number, isKeeperReady = false) {
    this.animTime += dt;
    const t = this.animTime;

    if (this.state === 'idle') {
      this.root.position.copy(this.basePos);
      this.root.rotation.set(0, this.baseRotY, 0);
      if (isKeeperReady) {
        // Bouncy goalie ready stance — tense mind-game sway!
        this.bodyPivot.position.set(Math.sin(t * 3.8) * 0.14, 0.84 + Math.abs(Math.sin(t * 7.6)) * 0.06, 0);
        this.bodyPivot.rotation.set(0.16, 0, Math.sin(t * 3.8) * 0.05);
        this.leftArmPivot.rotation.set(-0.65, 0, 0.55 + Math.sin(t * 7.6) * 0.08);
        this.rightArmPivot.rotation.set(-0.65, 0, -0.55 - Math.sin(t * 7.6) * 0.08);
        this.leftLegPivot.rotation.set(-0.18, 0, 0.14);
        this.rightLegPivot.rotation.set(-0.18, 0, -0.14);
        this.headGroup.rotation.set(-0.1, Math.sin(t * 2.1) * 0.12, 0);
      } else {
        // Kicker tense breathing & looking left/right at keeper
        this.bodyPivot.position.set(0, 0.92 + Math.sin(t * 3.2) * 0.025, 0);
        this.bodyPivot.rotation.set(0.04, 0, 0);
        this.leftArmPivot.rotation.set(0.08, 0, 0.14);
        this.rightArmPivot.rotation.set(0.08, 0, -0.14);
        this.leftLegPivot.rotation.set(0, 0, 0.04);
        this.rightLegPivot.rotation.set(0, 0, -0.04);
        this.headGroup.rotation.set(0, Math.sin(t * 1.9) * 0.22, 0);
      }
      return;
    }

    if (this.state === 'run_kick') {
      // 0..0.48s run up towards z=0.65, 0.48..0.72s big leg swing kick, 0.72s+ follow through
      const runDur = 0.48;
      if (t < runDur) {
        const p = t / runDur;
        const z = THREE.MathUtils.lerp(this.basePos.z, 0.65, p);
        this.root.position.set(this.basePos.x, 0, z);
        const stride = Math.sin(t * 24);
        this.bodyPivot.position.set(0, 0.92 + Math.abs(stride) * 0.08, 0);
        this.bodyPivot.rotation.set(0.18, 0, 0);
        this.leftLegPivot.rotation.set(stride * 0.8, 0, 0);
        this.rightLegPivot.rotation.set(-stride * 0.8, 0, 0);
        this.leftArmPivot.rotation.set(-stride * 0.75, 0, 0.15);
        this.rightArmPivot.rotation.set(stride * 0.75, 0, -0.15);
      } else {
        const kt = Math.min(1, (t - runDur) / 0.24);
        this.root.position.set(this.basePos.x, 0, 0.65 - kt * 0.15);
        // Wind-up then kick!
        const kickAngle = kt < 0.35
          ? THREE.MathUtils.lerp(0.6, 1.15, kt / 0.35)
          : THREE.MathUtils.lerp(1.15, -1.25, (kt - 0.35) / 0.65);
        this.bodyPivot.position.set(0, 0.92, 0);
        this.bodyPivot.rotation.set(THREE.MathUtils.lerp(0.15, -0.18, kt), -0.22 * kt, 0.14 * kt);
        this.rightLegPivot.rotation.set(kickAngle, 0, 0);
        this.leftLegPivot.rotation.set(0.18, 0, 0);
        this.leftArmPivot.rotation.set(-0.6, 0, 0.75);
        this.rightArmPivot.rotation.set(0.5, 0, -0.45);
      }
      return;
    }

    if (this.state === 'dive_left' || this.state === 'dive_right') {
      // Keeper faces +Z, so world -X is keeper's RIGHT side (dir = -1), world +X is keeper's LEFT side (dir = +1)
      const worldDir = this.state === 'dive_left' ? -1 : 1;
      const p = Math.min(1, t / 0.55);
      const easeOut = 1 - Math.pow(1 - p, 2.6);
      const x = worldDir * easeOut * 2.55;
      const arcY = Math.sin(p * Math.PI) * 0.85;
      this.root.position.set(this.basePos.x + x, 0, this.basePos.z);
      this.bodyPivot.position.set(0, 0.75 + arcY, 0);
      // Horizontal full-stretch dive!
      this.bodyPivot.rotation.set(0.1, 0, -worldDir * easeOut * 1.38);
      this.leftArmPivot.rotation.set(-2.6, 0, 0.15);
      this.rightArmPivot.rotation.set(-2.6, 0, -0.15);
      this.leftLegPivot.rotation.set(0.25, 0, 0.1);
      this.rightLegPivot.rotation.set(0.25, 0, -0.1);
      return;
    }

    if (this.state === 'dive_center') {
      const p = Math.min(1, t / 0.45);
      const hop = Math.sin(p * Math.PI) * 0.42;
      this.root.position.set(this.basePos.x, 0, this.basePos.z + Math.sin(p * Math.PI) * 0.35);
      this.bodyPivot.position.set(0, 0.92 + hop, 0);
      this.bodyPivot.rotation.set(-0.1, 0, 0);
      // Big star-jump block
      this.leftArmPivot.rotation.set(-2.2, 0, 0.55);
      this.rightArmPivot.rotation.set(-2.2, 0, -0.55);
      this.leftLegPivot.rotation.set(0, 0, 0.32);
      this.rightLegPivot.rotation.set(0, 0, -0.32);
      return;
    }

    if (this.state === 'celebrate') {
      // Iconic Roblox jump + fist pump spin celebration!
      const hop = Math.abs(Math.sin(t * 7.5)) * 0.65;
      this.bodyPivot.position.set(0, 0.92 + hop, 0);
      this.bodyPivot.rotation.set(0, Math.sin(t * 3.8) * 0.45, Math.sin(t * 7.5) * 0.12);
      this.leftArmPivot.rotation.set(-2.8 + Math.sin(t * 15) * 0.25, 0, 0.35);
      this.rightArmPivot.rotation.set(-2.8 - Math.sin(t * 15) * 0.25, 0, -0.35);
      this.leftLegPivot.rotation.set(Math.sin(t * 7.5) * 0.4, 0, 0.1);
      this.rightLegPivot.rotation.set(-Math.sin(t * 7.5) * 0.4, 0, -0.1);
      return;
    }

    if (this.state === 'defeat') {
      // Dramatic kneel & head-drop
      const p = Math.min(1, t / 0.4);
      this.bodyPivot.position.set(0, THREE.MathUtils.lerp(0.92, 0.56, p), 0);
      this.bodyPivot.rotation.set(0.45 * p, 0, 0);
      this.headGroup.rotation.set(0.45 * p, 0, 0);
      this.leftArmPivot.rotation.set(-0.8 * p, 0, 0.3 * p);
      this.rightArmPivot.rotation.set(-0.8 * p, 0, -0.3 * p);
      this.leftLegPivot.rotation.set(-1.1 * p, 0, 0.1);
      this.rightLegPivot.rotation.set(-1.1 * p, 0, -0.1);
    }
  }
}
