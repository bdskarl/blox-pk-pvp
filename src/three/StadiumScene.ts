import * as THREE from 'three';
import { AdBoardSlot, Direction, KickOutcome, TurnRole } from '../types';
import { RobloxCharacter } from './RobloxCharacter';
import { AdBoardManager } from './AdBoardManager';

export interface KickPlaybackRequest {
  kickerWorldDir: Direction; // world coordinates: left=-X, center=0, right=+X
  keeperWorldDir: Direction;
  outcome: KickOutcome;
  onImpact?: () => void;
  onComplete?: () => void;
}

function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const sh = canvas.height / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#228b3b' : '#1e7a34';
    ctx.fillRect(0, i * sh, 512, sh);
  }
  // Subtle blocky Roblox stud texture
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 8; y < 512; y += 32) {
    for (let x = 8; x < 512; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoccerBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0f172a';
  const spots = [
    [32, 32], [96, 32], [160, 32], [224, 32],
    [64, 64], [128, 64], [192, 64],
    [32, 96], [96, 96], [160, 96], [224, 96],
  ];
  spots.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoalNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 3);
  return tex;
}

export class StadiumScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rafId = 0;
  private clock = new THREE.Clock();

  private kicker: RobloxCharacter;
  private keeper: RobloxCharacter;
  private adBoards: AdBoardManager;
  private ball: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private netBackMesh!: THREE.Mesh;

  // Celebration LED flash boost (no rear crowd!)
  private stadiumFlash = 0;
  private rimLight!: THREE.DirectionalLight;

  // Target zone highlight rings inside goal
  private targetZones: Record<Direction, THREE.Mesh>;

  // Camera state
  private camTargetPos = new THREE.Vector3(0.65, 3.65, 8.2);
  private camTargetLook = new THREE.Vector3(0, 2.55, -13.5);
  private camCurrentLook = new THREE.Vector3(0, 2.55, -13.5);
  private camTargetFov = 52;
  private currentViewRole: TurnRole = 'kicker';

  // Kick playback state
  private playback: {
    req: KickPlaybackRequest;
    t: number;
    impactFired: boolean;
    doneFired: boolean;
    startBall: THREE.Vector3;
    targetBall: THREE.Vector3;
    reboundBall: THREE.Vector3;
  } | null = null;

  private netShake = 0;
  private netMat!: THREE.MeshBasicMaterial;

  constructor(container: HTMLElement, initialAds: AdBoardSlot[]) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#091026');
    this.scene.fog = new THREE.FogExp2('#091026', 0.011);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.1, 160);
    this.camera.position.copy(this.camTargetPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.buildPitchAndGoal();
    this.buildStadiumPerimeter();

    // 3-Tier Mega LED Ad Wall directly behind goal (replaces rear crowd!)
    this.adBoards = new AdBoardManager(initialAds);
    this.scene.add(this.adBoards.group);

    // Target highlight panels inside goal (subtle neon guide when player picks direction)
    this.targetZones = this.buildTargetZones();

    // Characters
    this.kicker = new RobloxCharacter({
      jerseyColor: '#2563eb',
      shortsColor: '#f8fafc',
      skinColor: '#f8d29d',
      number: '10',
    });
    this.kicker.setBaseTransform(0, 0, 2.55, Math.PI);
    this.scene.add(this.kicker.root);

    this.keeper = new RobloxCharacter({
      jerseyColor: '#ef4444',
      shortsColor: '#0f172a',
      skinColor: '#f1c27d',
      number: '1',
      isKeeper: true,
    });
    this.keeper.setBaseTransform(0, 0, -10.55, 0);
    this.scene.add(this.keeper.root);

    // Soccer ball
    const ballGeo = new THREE.SphereGeometry(0.24, 24, 24);
    const ballMat = new THREE.MeshStandardMaterial({
      map: createSoccerBallTexture(),
      roughness: 0.35,
    });
    this.ball = new THREE.Mesh(ballGeo, ballMat);
    this.ball.position.set(0, 0.24, 0);
    this.ball.castShadow = true;
    this.scene.add(this.ball);

    const shadowGeo = new THREE.CircleGeometry(0.28, 16);
    const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35 });
    this.ballShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.set(0, 0.02, 0);
    this.scene.add(this.ballShadow);

    window.addEventListener('resize', this.handleResize);
    this.setViewRole('kicker', true);
    this.animate();
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight('#c7d2fe', '#14532d', 0.9);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fffbeb', 1.65);
    key.position.set(12, 22, 14);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 55;
    key.shadow.camera.left = -16;
    key.shadow.camera.right = 16;
    key.shadow.camera.top = 16;
    key.shadow.camera.bottom = -16;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    this.rimLight = new THREE.DirectionalLight('#60a5fa', 0.7);
    this.rimLight.position.set(-14, 14, -18);
    this.scene.add(this.rimLight);
  }

  private buildPitchAndGoal() {
    // Grass Pitch
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 58),
      new THREE.MeshStandardMaterial({ map: createGrassTexture(), roughness: 0.88 }),
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // Crisp white pitch lines
    const lineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const addLine = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.015, z);
      this.scene.add(m);
    };
    // Goal line
    addLine(46, 0.14, 0, -11);
    // Penalty box (16.5m deep, 32m wide visual scale)
    addLine(26, 0.14, 0, 5.2);
    addLine(0.14, 16.2, -13, -2.9);
    addLine(0.14, 16.2, 13, -2.9);
    // 6-yard box
    addLine(14, 0.12, 0, -5.8);
    addLine(0.12, 5.2, -7, -8.4);
    addLine(0.12, 5.2, 7, -8.4);

    // Penalty spot
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), lineMat);
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(0, 0.018, 0);
    this.scene.add(spot);

    // 3D Goalposts (Width 7.32m, Height 2.55m for arcade clarity)
    const postMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.2, roughness: 0.25 });
    const goalW = 7.4;
    const goalH = 2.6;
    const goalD = 2.2;
    const goalZ = -11;

    const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, goalH, 16), postMat);
    leftPost.position.set(-goalW / 2, goalH / 2, goalZ);
    leftPost.castShadow = true;
    this.scene.add(leftPost);

    const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, goalH, 16), postMat);
    rightPost.position.set(goalW / 2, goalH / 2, goalZ);
    rightPost.castShadow = true;
    this.scene.add(rightPost);

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, goalW + 0.18, 16), postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, goalH, goalZ);
    crossbar.castShadow = true;
    this.scene.add(crossbar);

    // Back stanchions
    [-goalW / 2, goalW / 2].forEach((px) => {
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, goalD, 10), postMat);
      topBar.rotation.x = Math.PI / 2;
      topBar.position.set(px, goalH, goalZ - goalD / 2);
      this.scene.add(topBar);

      const backPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, goalH, 10), postMat);
      backPole.position.set(px, goalH / 2, goalZ - goalD);
      this.scene.add(backPole);
    });

    // Semi-transparent Goal Net (fades softly during keeper POV so goalkeeper & dive stay crystal clear)
    const netTex = createGoalNetTexture();
    this.netMat = new THREE.MeshBasicMaterial({
      map: netTex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const netMat = this.netMat;

    this.netBackMesh = new THREE.Mesh(new THREE.PlaneGeometry(goalW, goalH), netMat);
    this.netBackMesh.position.set(0, goalH / 2, goalZ - goalD);
    this.scene.add(this.netBackMesh);

    const netTop = new THREE.Mesh(new THREE.PlaneGeometry(goalW, goalD), netMat);
    netTop.rotation.x = Math.PI / 2;
    netTop.position.set(0, goalH, goalZ - goalD / 2);
    this.scene.add(netTop);

    [-goalW / 2, goalW / 2].forEach((px) => {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(goalD, goalH), netMat);
      sideNet.rotation.y = Math.PI / 2;
      sideNet.position.set(px, goalH / 2, goalZ - goalD / 2);
      this.scene.add(sideNet);
    });
  }

  private buildTargetZones(): Record<Direction, THREE.Mesh> {
    const makeZone = (x: number, color: string) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 2.2),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      mesh.position.set(x, 1.3, -10.92);
      this.scene.add(mesh);
      return mesh;
    };
    return {
      left: makeZone(-2.45, '#38bdf8'),
      center: makeZone(0, '#facc15'),
      right: makeZone(2.45, '#fb7185'),
    };
  }

  private buildStadiumPerimeter() {
    // Sleek dark arena side walls + neon floor trim + floodlight towers (zero crowd behind goal!)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.8 });
    const trimMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

    [-18.5, 18.5].forEach((sx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.8, 36), wallMat);
      sideWall.position.set(sx, 1.9, -2);
      this.scene.add(sideWall);

      const neonLine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 34), trimMat);
      neonLine.position.set(sx + (sx < 0 ? 0.64 : -0.64), 3.65, -2);
      this.scene.add(neonLine);
    });

    // Stadium floodlight towers (4 corners)
    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6 });
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
    [
      [-17.5, -17.5],
      [17.5, -17.5],
      [-18.5, 10],
      [18.5, 10],
    ].forEach(([tx, tz]) => {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.55, 15, 0.55), poleMat);
      pole.position.set(tx, 7.5, tz);
      this.scene.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 0.6), lampMat);
      head.position.set(tx, 15, tz);
      head.lookAt(0, 0, -5);
      this.scene.add(head);
    });
  }

  public setAdBoards(slots: AdBoardSlot[]) {
    this.adBoards.updateSlots(slots);
  }

  public setTeamColors(
    kickerColor: string,
    keeperColor: string,
    kickerNumber = '10',
    keeperNumber = '1',
  ) {
    this.kicker.updateAppearance(kickerColor, kickerNumber);
    this.keeper.updateAppearance(keeperColor, keeperNumber);
  }

  public setSelectedZone(worldDir: Direction | null) {
    (['left', 'center', 'right'] as Direction[]).forEach((d) => {
      const mat = this.targetZones[d].material as THREE.MeshBasicMaterial;
      mat.opacity = worldDir === d ? 0.28 : 0;
    });
  }

  private isPortraitViewport(): boolean {
    return this.camera.aspect < 1.0;
  }

  public setViewRole(role: TurnRole, snap = false) {
    this.currentViewRole = role;
    const portrait = this.isPortraitViewport();
    if (role === 'kicker') {
      // Wide dramatic angle showing kicker, ball, goal, and ALL 3 tiers (13 LED ad boards) behind the goal!
      this.camTargetPos.set(0.65, 3.65, portrait ? 9.2 : 8.2);
      this.camTargetLook.set(0, 2.55, -13.5);
      this.camTargetFov = portrait ? 64 : 54;
    } else if (portrait) {
      // Portrait mobile Keeper POV: higher FOV + lower lookAt.y lifts the goalkeeper ABOVE the mobile bottom HUD,
      // while slight x offset keeps BOTH goalkeeper & kicker clearly framed inside the narrow portrait width!
      this.camTargetPos.set(0.55, 2.38, -14.42);
      this.camTargetLook.set(-0.14, 0.72, -3.6);
      this.camTargetFov = 82;
    } else {
      // Desktop landscape FIFA-style over-the-shoulder Keeper POV (below y=2.6 crossbar!)
      this.camTargetPos.set(1.05, 2.52, -13.95);
      this.camTargetLook.set(-0.25, 1.25, -2.5);
      this.camTargetFov = 64;
    }
    if (snap) {
      this.camera.position.copy(this.camTargetPos);
      this.camCurrentLook.copy(this.camTargetLook);
      this.camera.fov = this.camTargetFov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.camCurrentLook);
    }
  }

  public resetForNextTurn(role: TurnRole) {
    this.playback = null;
    this.netShake = 0;
    this.kicker.setBaseTransform(0, 0, 2.55, Math.PI);
    this.kicker.setState('idle');
    this.keeper.setBaseTransform(0, 0, -10.55, 0);
    this.keeper.setState('idle');
    this.ball.position.set(0, 0.24, 0);
    this.ball.rotation.set(0, 0, 0);
    this.setSelectedZone(null);
    this.setViewRole(role, false);
  }

  public playKick(req: KickPlaybackRequest) {
    this.setSelectedZone(null);
    const dirX = req.kickerWorldDir === 'left' ? -2.55 : req.kickerWorldDir === 'right' ? 2.55 : 0;
    const targetY = req.kickerWorldDir === 'center' ? 1.55 : 1.15 + Math.random() * 0.55;
    const targetZ = req.outcome === 'goal' ? -12.4 : -10.25;

    const reboundX = dirX + (dirX === 0 ? (Math.random() > 0.5 ? 2.4 : -2.4) : Math.sign(dirX) * 2.2);
    this.playback = {
      req,
      t: 0,
      impactFired: false,
      doneFired: false,
      startBall: new THREE.Vector3(0, 0.24, 0),
      targetBall: new THREE.Vector3(dirX, targetY, targetZ),
      reboundBall: new THREE.Vector3(reboundX, 0.24, -6.2),
    };

    this.kicker.setState('run_kick');
  }

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (!this.playback) {
      this.setViewRole(this.currentViewRole, false);
    }
  };

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    this.adBoards.update(dt);
    this.kicker.update(dt, false);
    this.keeper.update(dt, true);

    // Update active kick/dive sequence
    if (this.playback) {
      this.playback.t += dt;
      const t = this.playback.t;
      const kickStart = 0.54;
      const flightDur = 0.44;

      // Trigger keeper dive just as foot strikes the ball
      if (t >= kickStart && !this.playback.impactFired) {
        this.playback.impactFired = true;
        this.playback.req.onImpact?.();
        const kDir = this.playback.req.keeperWorldDir;
        if (kDir === 'left') this.keeper.setState('dive_left');
        else if (kDir === 'right') this.keeper.setState('dive_right');
        else this.keeper.setState('dive_center');
      }

      if (t >= kickStart) {
        const ft = Math.min(1, (t - kickStart) / flightDur);
        if (ft < 1) {
          this.ball.position.lerpVectors(this.playback.startBall, this.playback.targetBall, ft);
          // Realistic slight arc
          this.ball.position.y += Math.sin(ft * Math.PI) * 0.72;
          this.ball.rotation.x -= dt * 16;
          this.ball.rotation.z += dt * 7;
        } else {
          // Ball arrived at goal line!
          if (!this.playback.doneFired) {
            this.playback.doneFired = true;
            if (this.playback.req.outcome === 'goal') {
              this.netShake = 1.0;
              this.stadiumFlash = 1.0;
              this.kicker.setState('celebrate');
              this.keeper.setState('defeat');
            } else {
              this.stadiumFlash = 0.6;
              this.keeper.setState('celebrate');
              this.kicker.setState('defeat');
            }
            this.playback.req.onComplete?.();
          }

          // Post-arrival ball physics
          const postT = Math.min(1, (t - (kickStart + flightDur)) / 0.55);
          if (this.playback.req.outcome === 'goal') {
            this.ball.position.x = this.playback.targetBall.x;
            this.ball.position.z = THREE.MathUtils.lerp(this.playback.targetBall.z, -12.6, postT);
            this.ball.position.y = Math.max(0.24, THREE.MathUtils.lerp(this.playback.targetBall.y, 0.24, postT * postT));
          } else {
            // Deflected save bounce!
            this.ball.position.lerpVectors(this.playback.targetBall, this.playback.reboundBall, postT);
            this.ball.position.y += Math.sin(postT * Math.PI) * 1.1;
            this.ball.rotation.x += dt * 12;
          }
        }
      }

      // Dramatic camera push-in during shot
      const portrait = this.isPortraitViewport();
      if (this.currentViewRole === 'kicker') {
        this.camTargetPos.set(0, 2.75, portrait ? 5.8 : 4.4);
        this.camTargetLook.set(this.ball.position.x * 0.45, 1.45, -11.5);
        this.camTargetFov = portrait ? 64 : 54;
      } else if (portrait) {
        // Portrait mobile save cam: ultra-wide FOV + strong dive tracking so entire diving goalkeeper & gloves stay 100% in frame!
        const keeperDiveX =
          this.playback.req.keeperWorldDir === 'left'
            ? -2.4
            : this.playback.req.keeperWorldDir === 'right'
              ? 2.4
              : 0;
        const focusX = keeperDiveX * 0.72 + this.ball.position.x * 0.28;
        this.camTargetPos.set(-keeperDiveX * 0.28, 2.38, -14.55);
        this.camTargetLook.set(focusX, 1.08, -8.2);
        this.camTargetFov = 90;
      } else {
        // Behind-the-goal broadcast save cam (below crossbar!) so goalkeeper dive & ball impact are 100% unobstructed!
        this.camTargetPos.set(0, 2.22, -14.25);
        this.camTargetLook.set(this.ball.position.x * 0.35, 1.15, -6.5);
        this.camTargetFov = 64;
      }
    }

    // Smoothly fade goal net when looking from behind the goal in keeper POV
    if (this.netMat) {
      const targetNetOpacity = this.currentViewRole === 'keeper' ? 0.08 : 0.78;
      this.netMat.opacity = THREE.MathUtils.lerp(this.netMat.opacity, targetNetOpacity, Math.min(1, dt * 6));
    }

    // Ball ground shadow follows ball
    this.ballShadow.position.set(this.ball.position.x, 0.02, this.ball.position.z);
    const shadowScale = Math.max(0.35, 1 - (this.ball.position.y - 0.24) * 0.18);
    this.ballShadow.scale.setScalar(shadowScale);

    // Goal net ripple
    if (this.netShake > 0.01) {
      this.netShake = Math.max(0, this.netShake - dt * 1.4);
      this.netBackMesh.position.z = -13.2 - Math.sin(this.clock.elapsedTime * 34) * 0.22 * this.netShake;
    } else {
      this.netBackMesh.position.z = -13.2;
    }

    // Stadium celebration rim-light flash
    if (this.stadiumFlash > 0.02) {
      this.stadiumFlash = Math.max(0, this.stadiumFlash - dt * 1.1);
      this.rimLight.intensity = 0.7 + Math.abs(Math.sin(this.clock.elapsedTime * 16)) * 1.4 * this.stadiumFlash;
    } else {
      this.rimLight.intensity = 0.7;
    }

    // Smooth cinematic camera position & FOV lerp
    const lerpSpeed = Math.min(1, dt * 4.5);
    this.camera.position.lerp(this.camTargetPos, lerpSpeed);
    this.camCurrentLook.lerp(this.camTargetLook, lerpSpeed);
    if (Math.abs(this.camera.fov - this.camTargetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.camTargetFov, lerpSpeed);
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.camCurrentLook);

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
