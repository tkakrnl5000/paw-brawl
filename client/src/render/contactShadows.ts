import { MAX_PLAYERS, PLAYER_CENTER_OFFSET } from '@party/shared';
import * as THREE from 'three';

function createBlobTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(18, 30, 50, 0.52)');
    grad.addColorStop(0.6, 'rgba(18, 30, 50, 0.22)');
    grad.addColorStop(1, 'rgba(18, 30, 50, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

const TOTAL_SLOTS = MAX_PLAYERS + 1; // +1 reserved for soccer ball

/**
 * Single-draw-call InstancedMesh contact blob shadows for the mobile profile.
 * Supports multi-level terrain heights via `groundY`. Zero per-frame allocations.
 */
export class ContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private readonly _geo: THREE.PlaneGeometry;
  private readonly _mat: THREE.MeshBasicMaterial;
  private readonly _tex: THREE.CanvasTexture;
  private readonly _dummy = new THREE.Object3D();

  constructor() {
    this._tex = createBlobTexture();
    this._geo = new THREE.PlaneGeometry(1.45, 1.45);
    this._geo.rotateX(-Math.PI / 2);
    this._mat = new THREE.MeshBasicMaterial({
      map: this._tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.mesh = new THREE.InstancedMesh(this._geo, this._mat, TOTAL_SLOTS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.resetAll();
  }

  setVisible(visible: boolean): void {
    this.mesh.visible = visible;
  }

  resetAll(): void {
    this._dummy.position.set(0, -100, 0);
    this._dummy.scale.set(0.001, 0.001, 0.001);
    this._dummy.updateMatrix();
    for (let i = 0; i < TOTAL_SLOTS; i++) {
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  updateSlot(slot: number, x: number, y: number, z: number, groundY: number, alive: boolean): void {
    const feetY = y - PLAYER_CENTER_OFFSET;
    if (!alive || groundY < -50 || feetY < groundY - 0.6) {
      this._dummy.position.set(0, -100, 0);
      this._dummy.scale.set(0.001, 0.001, 0.001);
    } else {
      const height = Math.max(0, feetY - groundY);
      const scale = Math.max(0.42, 1.0 - height * 0.14);
      this._dummy.position.set(x, groundY + 0.025, z);
      this._dummy.scale.set(scale, 1, scale);
    }
    this._dummy.updateMatrix();
    this.mesh.setMatrixAt(slot, this._dummy.matrix);
  }

  updateBall(x: number, y: number, z: number, active: boolean): void {
    const idx = MAX_PLAYERS;
    if (!active || y < -1.0) {
      this._dummy.position.set(0, -100, 0);
      this._dummy.scale.set(0.001, 0.001, 0.001);
    } else {
      const height = Math.max(0, y - 1.0);
      const scale = Math.max(0.75, 1.55 - height * 0.12);
      this._dummy.position.set(x, 0.03, z);
      this._dummy.scale.set(scale, 1, scale);
    }
    this._dummy.updateMatrix();
    this.mesh.setMatrixAt(idx, this._dummy.matrix);
  }

  commit(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this._geo.dispose();
    this._mat.dispose();
    this._tex.dispose();
  }
}
