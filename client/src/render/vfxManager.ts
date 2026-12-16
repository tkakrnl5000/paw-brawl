import * as THREE from 'three';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

interface ShockRing {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxScale: number;
}

const MAX_PARTICLES = 180;
const MAX_RINGS = 12;

/**
 * Zero-allocation instanced VFX manager (sparks, dust, splashes, explosions, shock rings).
 */
export class VfxManager {
  readonly group = new THREE.Group();
  private readonly _particles: Particle[] = [];
  private readonly _instMesh: THREE.InstancedMesh;
  private readonly _pGeo: THREE.IcosahedronGeometry;
  private readonly _pMat: THREE.MeshBasicMaterial;
  private readonly _rings: ShockRing[] = [];
  private readonly _rGeo: THREE.RingGeometry;
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private _cursor = 0;
  private _ringCursor = 0;
  private _seed = 12345;

  constructor() {
    this._pGeo = new THREE.IcosahedronGeometry(0.14, 0);
    this._pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this._instMesh = new THREE.InstancedMesh(this._pGeo, this._pMat, MAX_PARTICLES);
    this._instMesh.frustumCulled = false;
    this.group.add(this._instMesh);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this._particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.4,
        size: 1,
        gravity: -14,
        r: 1,
        g: 1,
        b: 1,
      });
      this._dummy.position.set(0, -100, 0);
      this._dummy.scale.set(0.001, 0.001, 0.001);
      this._dummy.updateMatrix();
      this._instMesh.setMatrixAt(i, this._dummy.matrix);
      this._instMesh.setColorAt(i, this._color.setRGB(1, 1, 1));
    }
    this._instMesh.instanceMatrix.needsUpdate = true;
    if (this._instMesh.instanceColor) this._instMesh.instanceColor.needsUpdate = true;

    this._rGeo = new THREE.RingGeometry(0.45, 0.72, 24);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff3b0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this._rGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this._rings.push({ active: false, mesh, mat, age: 0, life: 0.3, maxScale: 2.2 });
    }
  }

  private rand(): number {
    this._seed = (this._seed * 1664525 + 1013904223) >>> 0;
    return this._seed / 4294967296;
  }

  private emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    gravity: number,
    r: number,
    g: number,
    b: number,
  ): void {
    const p = this._particles[this._cursor];
    this._cursor = (this._cursor + 1) % MAX_PARTICLES;
    if (!p) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = life;
    p.size = size;
    p.gravity = gravity;
    p.r = r;
    p.g = g;
    p.b = b;
  }

  private emitRing(x: number, y: number, z: number, colorHex: number, maxScale: number, life = 0.28, flat = false): void {
    const ring = this._rings[this._ringCursor];
    this._ringCursor = (this._ringCursor + 1) % MAX_RINGS;
    if (!ring) return;
    ring.active = true;
    ring.age = 0;
    ring.life = life;
    ring.maxScale = maxScale;
    ring.mat.color.setHex(colorHex);
    ring.mat.opacity = 0.9;
    ring.mesh.position.set(x, y, z);
    ring.mesh.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
    ring.mesh.scale.set(0.25, 0.25, 0.25);
    ring.mesh.visible = true;
  }

  spawnHit(x: number, y: number, z: number, heavy: boolean): void {
    const count = heavy ? 16 : 9;
    const spd = heavy ? 8.5 : 5.6;
    for (let i = 0; i < count; i++) {
      const ang = this.rand() * Math.PI * 2;
      const elev = (this.rand() - 0.15) * spd;
      const h = (0.45 + this.rand() * 0.75) * spd;
      const isYellow = i % 2 === 0;
      this.emit(
        x,
        y,
        z,
        Math.cos(ang) * h,
        Math.abs(elev) + 1.8,
        Math.sin(ang) * h,
        0.26 + this.rand() * 0.18,
        heavy ? 1.25 : 0.85,
        -16,
        1.0,
        isYellow ? 0.88 : 0.42,
        isYellow ? 0.24 : 0.18,
      );
    }
    this.emitRing(x, y, z, heavy ? 0xff7043 : 0xffe066, heavy ? 2.8 : 1.7, heavy ? 0.3 : 0.22);
  }

  spawnKo(x: number, y: number, z: number): void {
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const h = 4.5 + this.rand() * 4.5;
      this.emit(
        x,
        y,
        z,
        Math.cos(ang) * h,
        4.0 + this.rand() * 4.0,
        Math.sin(ang) * h,
        0.48 + this.rand() * 0.22,
        1.3,
        -12,
        1.0,
        0.92,
        0.3,
      );
    }
    this.emitRing(x, y, z, 0xffd166, 3.6, 0.38, true);
  }

  spawnExplosion(x: number, y: number, z: number): void {
    for (let i = 0; i < 32; i++) {
      const ang = this.rand() * Math.PI * 2;
      const h = 2.5 + this.rand() * 10.5;
      const vy = 3.0 + this.rand() * 8.5;
      const hot = this.rand();
      this.emit(
        x,
        y + 0.2,
        z,
        Math.cos(ang) * h,
        vy,
        Math.sin(ang) * h,
        0.42 + this.rand() * 0.35,
        1.2 + this.rand() * 1.4,
        -14,
        hot > 0.35 ? 1.0 : 0.35,
        hot > 0.65 ? 0.85 : hot > 0.35 ? 0.38 : 0.35,
        hot > 0.35 ? 0.15 : 0.38,
      );
    }
    this.emitRing(x, y + 0.15, z, 0xff5722, 5.2, 0.42, true);
  }

  spawnSplash(x: number, y: number, z: number): void {
    for (let i = 0; i < 22; i++) {
      const ang = this.rand() * Math.PI * 2;
      const h = 1.5 + this.rand() * 5.2;
      this.emit(
        x,
        y + 0.3,
        z,
        Math.cos(ang) * h,
        5.5 + this.rand() * 5.5,
        Math.sin(ang) * h,
        0.55 + this.rand() * 0.25,
        1.15,
        -18,
        0.82,
        0.95,
        1.0,
      );
    }
    this.emitRing(x, y + 0.2, z, 0xdff6ff, 4.2, 0.45, true);
  }

  spawnSlip(x: number, y: number, z: number): void {
    for (let i = 0; i < 12; i++) {
      const ang = this.rand() * Math.PI * 2;
      const h = 2.8 + this.rand() * 3.5;
      this.emit(
        x,
        y + 0.2,
        z,
        Math.cos(ang) * h,
        3.2 + this.rand() * 2.5,
        Math.sin(ang) * h,
        0.4,
        1.0,
        -12,
        1.0,
        0.9,
        0.22,
      );
    }
  }

  spawnDust(x: number, y: number, z: number, ice = false): void {
    for (let i = 0; i < 3; i++) {
      this.emit(
        x + (this.rand() - 0.5) * 0.35,
        y + 0.08,
        z + (this.rand() - 0.5) * 0.35,
        (this.rand() - 0.5) * 1.4,
        0.8 + this.rand() * 1.2,
        (this.rand() - 0.5) * 1.4,
        0.32,
        0.7,
        -2.5,
        ice ? 0.85 : 0.94,
        ice ? 0.96 : 0.9,
        ice ? 1.0 : 0.82,
      );
    }
  }

  spawnGoal(x: number, y: number, z: number, team: number): void {
    const r = team === 0 ? 0.25 : 1.0;
    const g = team === 0 ? 0.58 : 0.28;
    const b = team === 0 ? 1.0 : 0.25;
    for (let i = 0; i < 36; i++) {
      const ang = this.rand() * Math.PI * 2;
      const h = 3.0 + this.rand() * 9.0;
      const gold = i % 3 === 0;
      this.emit(
        x,
        y,
        z,
        Math.cos(ang) * h,
        5.0 + this.rand() * 7.5,
        Math.sin(ang) * h,
        0.75 + this.rand() * 0.4,
        1.3,
        -11,
        gold ? 1.0 : r,
        gold ? 0.88 : g,
        gold ? 0.25 : b,
      );
    }
    this.emitRing(x, y, z, team === 0 ? 0x3b82f6 : 0xef4444, 6.2, 0.55, true);
  }

  update(dt: number, camera: THREE.Camera): void {
    let anyActive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this._particles[i];
      if (!p) continue;
      if (!p.active) {
        this._dummy.position.set(0, -100, 0);
        this._dummy.scale.set(0.001, 0.001, 0.001);
        this._dummy.updateMatrix();
        this._instMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      anyActive = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this._dummy.position.set(0, -100, 0);
        this._dummy.scale.set(0.001, 0.001, 0.001);
        this._dummy.updateMatrix();
        this._instMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = 1 - p.age / p.life;
      const s = Math.max(0.01, p.size * t);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(p.age * 7, p.age * 5, 0);
      this._dummy.scale.set(s, s, s);
      this._dummy.updateMatrix();
      this._instMesh.setMatrixAt(i, this._dummy.matrix);
      this._instMesh.setColorAt(i, this._color.setRGB(p.r, p.g, p.b));
    }
    if (anyActive) {
      this._instMesh.instanceMatrix.needsUpdate = true;
      if (this._instMesh.instanceColor) this._instMesh.instanceColor.needsUpdate = true;
    }

    for (let i = 0; i < MAX_RINGS; i++) {
      const r = this._rings[i];
      if (!r || !r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = r.age / r.life;
      const sc = 0.35 + (1 - (1 - p) * (1 - p)) * r.maxScale;
      r.mesh.scale.set(sc, sc, sc);
      r.mat.opacity = (1 - p) * 0.85;
      if (Math.abs(r.mesh.rotation.x) < 0.1) {
        r.mesh.lookAt(camera.position);
      }
    }
  }

  dispose(): void {
    this._pGeo.dispose();
    this._pMat.dispose();
    this._rGeo.dispose();
    for (const r of this._rings) r.mat.dispose();
  }
}
