import { BALL_RADIUS, MAX_PROJECTILES, type ModeRuntimeSnapshot, type ProjectileSnapshot } from '@party/shared';
import * as THREE from 'three';

function createSoccerBallTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#1e293b';
    const rows = 4;
    const cols = 6;
    const rw = size / cols;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r + c) % 2 === 0) {
          ctx.beginPath();
          ctx.arc((c + 0.5) * rw, (r + 0.5) * rh, Math.min(rw, rh) * 0.32, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    for (let r = 1; r < rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rh);
      ctx.lineTo(size, r * rh);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ProjMeshSlot {
  root: THREE.Group;
  fish: THREE.Group;
  banana: THREE.Group;
  bomb: THREE.Group;
  bombMat: THREE.MeshStandardMaterial;
}

/**
 * Renders spectator projectiles (fish, banana peel, ticking bomb),
 * the spectator aim reticle + arc preview, and the Party Soccer ball.
 * Zero per-frame heap allocations.
 */
export class ProjectileRenderer {
  readonly group = new THREE.Group();
  private readonly _slots: ProjMeshSlot[] = [];
  private readonly _ballMesh: THREE.Mesh;
  private readonly _ballTex: THREE.CanvasTexture;
  private readonly _reticleGroup = new THREE.Group();
  private readonly _arcDots: THREE.Mesh[] = [];
  private readonly _geometries: THREE.BufferGeometry[] = [];
  private readonly _materials: THREE.Material[] = [];
  private _elapsed = 0;

  constructor(castShadows: boolean) {
    // Shared projectile geometries
    const fishBodyGeo = new THREE.CapsuleGeometry(0.18, 0.38, 4, 8);
    fishBodyGeo.rotateZ(Math.PI / 2);
    const fishTailGeo = new THREE.ConeGeometry(0.18, 0.24, 4);
    fishTailGeo.rotateZ(-Math.PI / 2);

    const bananaGeo = new THREE.CapsuleGeometry(0.06, 0.24, 4, 6);
    const bombGeo = new THREE.SphereGeometry(0.28, 12, 10);
    const fuseGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6);
    const sparkGeo = new THREE.OctahedronGeometry(0.07, 0);
    this._geometries.push(fishBodyGeo, fishTailGeo, bananaGeo, bombGeo, fuseGeo, sparkGeo);

    const fishMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.15 });
    const fishFinMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
    const bananaMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const fuseMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 });
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xff9800 });
    this._materials.push(fishMat, fishFinMat, bananaMat, fuseMat, sparkMat);

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const root = new THREE.Group();
      root.visible = false;

      // Fish
      const fish = new THREE.Group();
      const fBody = new THREE.Mesh(fishBodyGeo, fishMat);
      fBody.castShadow = castShadows;
      const fTail = new THREE.Mesh(fishTailGeo, fishFinMat);
      fTail.position.x = -0.34;
      fish.add(fBody, fTail);
      root.add(fish);

      // Banana peel (3 splayed petals)
      const banana = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2;
        const petal = new THREE.Mesh(bananaGeo, bananaMat);
        petal.position.set(Math.cos(ang) * 0.15, 0.04, Math.sin(ang) * 0.15);
        petal.rotation.z = Math.cos(ang) * 1.1;
        petal.rotation.x = -Math.sin(ang) * 1.1;
        petal.castShadow = castShadows;
        banana.add(petal);
      }
      root.add(banana);

      // Mini bomb
      const bomb = new THREE.Group();
      const bombMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.25 });
      this._materials.push(bombMat);
      const bSphere = new THREE.Mesh(bombGeo, bombMat);
      bSphere.castShadow = castShadows;
      const bFuse = new THREE.Mesh(fuseGeo, fuseMat);
      bFuse.position.y = 0.29;
      const bSpark = new THREE.Mesh(sparkGeo, sparkMat);
      bSpark.position.y = 0.38;
      bomb.add(bSphere, bFuse, bSpark);
      root.add(bomb);

      this.group.add(root);
      this._slots.push({ root, fish, banana, bomb, bombMat });
    }

    // Party Soccer giant physics ball
    this._ballTex = createSoccerBallTexture();
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 20, 16);
    const ballMat = new THREE.MeshStandardMaterial({ map: this._ballTex, roughness: 0.48, metalness: 0.04 });
    this._ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this._ballMesh.castShadow = castShadows;
    this._ballMesh.visible = false;
    this.group.add(this._ballMesh);
    this._geometries.push(ballGeo);
    this._materials.push(ballMat);

    // Spectator aim reticle + parabolic preview dots
    const ringGeo = new THREE.RingGeometry(0.55, 0.78, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const innerGeo = new THREE.CircleGeometry(0.2, 16);
    innerGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff5252,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    const innerMesh = new THREE.Mesh(innerGeo, ringMat);
    this._reticleGroup.add(ringMesh, innerMesh);
    this._reticleGroup.visible = false;
    this.group.add(this._reticleGroup);

    const dotGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 10; i++) {
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.visible = false;
      this.group.add(dot);
      this._arcDots.push(dot);
    }
    this._geometries.push(ringGeo, innerGeo, dotGeo);
    this._materials.push(ringMat, dotMat);
  }

  update(
    projectiles: readonly ProjectileSnapshot[] | undefined,
    projCount: number,
    modeState: ModeRuntimeSnapshot | undefined,
    showReticle: boolean,
    aimX: number,
    aimZ: number,
    dt: number,
  ): void {
    this._elapsed += dt;

    // 1. Update spectator projectiles
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const slot = this._slots[i];
      if (!slot) continue;
      const p = i < projCount ? projectiles?.[i] : undefined;
      if (!p || !p.active) {
        slot.root.visible = false;
        continue;
      }
      slot.root.visible = true;
      slot.root.position.set(p.x, p.y, p.z);
      slot.fish.visible = p.kind === 'fish';
      slot.banana.visible = p.kind === 'banana';
      slot.bomb.visible = p.kind === 'bomb';

      if (p.kind === 'fish') {
        slot.fish.rotation.y = Math.atan2(p.vx, p.vz) + Math.PI * 0.5;
        slot.fish.rotation.x = this._elapsed * 14;
      } else if (p.kind === 'banana') {
        if (!p.grounded) {
          slot.banana.rotation.x = this._elapsed * 10;
          slot.banana.rotation.z = this._elapsed * 8;
        } else {
          slot.banana.rotation.set(0, this._elapsed * 0.4, 0);
        }
      } else {
        const pulse = p.fuseRatio > 0 ? Math.sin(this._elapsed * (12 + p.fuseRatio * 28)) * 0.5 + 0.5 : 0;
        const sc = 1.0 + p.fuseRatio * 0.35 + pulse * 0.1 * p.fuseRatio;
        slot.bomb.scale.set(sc, sc, sc);
        slot.bombMat.emissive.setRGB(p.fuseRatio * (0.5 + pulse * 0.5), p.fuseRatio * 0.08, 0);
        if (!p.grounded) {
          slot.bomb.rotation.x += dt * 7;
        }
      }
    }

    // 2. Update Party Soccer ball
    if (modeState?.ballActive) {
      this._ballMesh.visible = true;
      this._ballMesh.position.set(modeState.ballX, modeState.ballY, modeState.ballZ);
      this._ballMesh.rotation.z -= (modeState.ballVx / BALL_RADIUS) * dt;
      this._ballMesh.rotation.x += (modeState.ballVz / BALL_RADIUS) * dt;
    } else {
      this._ballMesh.visible = false;
    }

    // 3. Spectator aim reticle + parabolic preview arc
    this._reticleGroup.visible = showReticle;
    if (showReticle) {
      const pulse = 1.0 + Math.sin(this._elapsed * 8) * 0.1;
      this._reticleGroup.position.set(aimX, 0.08, aimZ);
      this._reticleGroup.scale.set(pulse, 1, pulse);

      const d = Math.hypot(aimX, aimZ);
      const dirX = d > 0.25 ? aimX / d : 0;
      const dirZ = d > 0.25 ? aimZ / d : 1;
      const sx = dirX * 13.0;
      const sy = 5.6;
      const sz = dirZ * 13.0;
      for (let i = 0; i < this._arcDots.length; i++) {
        const dot = this._arcDots[i];
        if (!dot) continue;
        dot.visible = true;
        const t = (i + 1) / (this._arcDots.length + 1);
        const ax = sx + (aimX - sx) * t;
        const az = sz + (aimZ - sz) * t;
        const ay = sy * (1 - t) + 0.3 * t + Math.sin(t * Math.PI) * 3.4;
        dot.position.set(ax, ay, az);
      }
    } else {
      for (let i = 0; i < this._arcDots.length; i++) {
        const dot = this._arcDots[i];
        if (dot) dot.visible = false;
      }
    }
  }

  dispose(): void {
    this._ballTex.dispose();
    for (const g of this._geometries) g.dispose();
    for (const m of this._materials) m.dispose();
  }
}
