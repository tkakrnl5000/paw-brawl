import {
  BANANA_LIFETIME,
  BANANA_TRIGGER_RADIUS,
  BOMB_BLAST_RADIUS,
  BOMB_DAMAGE,
  BOMB_FUSE_TIME,
  BOMB_KNOCKBACK,
  BOMB_UP_IMPULSE,
  FISH_DAMAGE,
  FISH_KNOCKBACK,
  FISH_STUN,
  GRAVITY_Y,
  MAX_PROJECTILES,
  PLAYER_RADIUS,
} from '../constants.js';
import { createEmptyProjectileSnapshot } from '../protocol.js';
import type { ProjectileSnapshot, SpectatorItemType } from '../types.js';
import type { ArenaMapController, SurfaceQueryResult } from './maps.js';

export interface ProjectileActor {
  slot: number;
  alive: boolean;
  invulnTimer: number;
  x: number;
  y: number;
  z: number;
}

export interface ProjectileCallbacks {
  onFishHit: (
    ownerSlot: number,
    targetSlot: number,
    dirX: number,
    dirZ: number,
    damage: number,
    knockback: number,
    stun: number,
    x: number,
    y: number,
    z: number,
  ) => void;
  onBananaSlip: (ownerSlot: number, targetSlot: number, x: number, y: number, z: number) => void;
  onBombExplode: (
    ownerSlot: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    damage: number,
    knockback: number,
    upImpulse: number,
  ) => void;
  onThrowEvent: (ownerSlot: number, x: number, y: number, z: number) => void;
}

interface InternalProjectile {
  id: number;
  active: boolean;
  kind: SpectatorItemType;
  ownerSlot: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  age: number;
  maxAge: number;
  bounces: number;
}

const ITEMS: readonly SpectatorItemType[] = ['fish', 'banana', 'bomb'];

export class ProjectileSystem {
  readonly snapshots: ProjectileSnapshot[] = [];
  private readonly _pool: InternalProjectile[] = [];
  private readonly _surf: SurfaceQueryResult = {
    frictionScale: 1,
    surfaceY: 0,
    canLedgeGrab: false,
    ledgeInX: 0,
    ledgeInZ: 0,
    ledgeY: 0,
  };
  private _nextId = 1;
  private _rng = 7717;
  activeCount = 0;

  constructor() {
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this._pool.push({
        id: 0,
        active: false,
        kind: 'fish',
        ownerSlot: -1,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: false,
        age: 0,
        maxAge: 5,
        bounces: 0,
      });
      this.snapshots.push(createEmptyProjectileSnapshot(i));
    }
  }

  clear(): void {
    this.activeCount = 0;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = this._pool[i];
      if (p) p.active = false;
      const sp = this.snapshots[i];
      if (sp) sp.active = false;
    }
  }

  pickNextItem(current?: SpectatorItemType): SpectatorItemType {
    this._rng = (this._rng * 1664525 + 1013904223) >>> 0;
    const idx = Math.floor((this._rng / 4294967296) * ITEMS.length);
    const chosen = ITEMS[idx] ?? 'fish';
    if (chosen === current) {
      return ITEMS[(idx + 1) % ITEMS.length] ?? 'banana';
    }
    return chosen;
  }

  spawnSpectatorThrow(
    ownerSlot: number,
    kind: SpectatorItemType,
    targetX: number,
    targetZ: number,
    map: ArenaMapController,
    cb: ProjectileCallbacks,
  ): boolean {
    let slot: InternalProjectile | null = null;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const cand = this._pool[i];
      if (cand && !cand.active) {
        slot = cand;
        break;
      }
    }
    if (!slot) {
      // Recycle oldest projectile
      slot = this._pool[0] ?? null;
    }
    if (!slot) return false;

    const outerR = map.getOuterThrowRadius();
    const tDist = Math.hypot(targetX, targetZ);
    const dirX = tDist > 0.25 ? targetX / tDist : Math.cos(ownerSlot * 1.7 + this._nextId * 0.6);
    const dirZ = tDist > 0.25 ? targetZ / tDist : Math.sin(ownerSlot * 1.7 + this._nextId * 0.6);

    const sx = dirX * outerR;
    const sy = 5.6;
    const sz = dirZ * outerR;

    map.fillSurfaceQuery(targetX, 1.0, targetZ, this._surf);
    const ty = this._surf.surfaceY + 0.35;
    const flightTime = 0.78;

    const vx = (targetX - sx) / flightTime;
    const vz = (targetZ - sz) / flightTime;
    const vy = (ty - sy - 0.5 * GRAVITY_Y * flightTime * flightTime) / flightTime;

    slot.id = this._nextId++;
    slot.active = true;
    slot.kind = kind;
    slot.ownerSlot = ownerSlot;
    slot.x = sx;
    slot.y = sy;
    slot.z = sz;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.grounded = false;
    slot.age = 0;
    slot.bounces = 0;
    slot.maxAge = kind === 'banana' ? BANANA_LIFETIME : kind === 'bomb' ? BOMB_FUSE_TIME + 2.5 : 4.2;

    cb.onThrowEvent(ownerSlot, sx, sy, sz);
    return true;
  }

  step(
    dt: number,
    map: ArenaMapController,
    actors: readonly ProjectileActor[],
    actorCount: number,
    cb: ProjectileCallbacks,
  ): void {
    const ringOutY = map.getRingOutY();

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = this._pool[i];
      if (!p || !p.active) continue;

      p.age += dt;
      if (p.age >= p.maxAge || p.y < ringOutY - 2.0) {
        p.active = false;
        continue;
      }

      // Bomb fuse countdown after landing (or mid-air if long)
      if (p.kind === 'bomb' && p.grounded) {
        if (p.age >= BOMB_FUSE_TIME) {
          cb.onBombExplode(
            p.ownerSlot,
            p.x,
            p.y,
            p.z,
            BOMB_BLAST_RADIUS,
            BOMB_DAMAGE,
            BOMB_KNOCKBACK,
            BOMB_UP_IMPULSE,
          );
          p.active = false;
          continue;
        }
      }

      if (!p.grounded) {
        p.vy += GRAVITY_Y * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        // Check player direct hit while flying (fish hits directly; bomb bounces off players)
        if (p.kind === 'fish') {
          let hit = false;
          for (let a = 0; a < actorCount; a++) {
            const act = actors[a];
            if (!act || !act.alive || act.invulnTimer > 0) continue;
            const dx = act.x - p.x;
            const dy = act.y - p.y;
            const dz = act.z - p.z;
            if (Math.abs(dy) > 1.1) continue;
            if (dx * dx + dz * dz <= (PLAYER_RADIUS + 0.55) * (PLAYER_RADIUS + 0.55)) {
              const spd = Math.hypot(p.vx, p.vz) || 1;
              cb.onFishHit(
                p.ownerSlot,
                act.slot,
                p.vx / spd,
                p.vz / spd,
                FISH_DAMAGE,
                FISH_KNOCKBACK,
                FISH_STUN,
                act.x,
                act.y,
                act.z,
              );
              p.active = false;
              hit = true;
              break;
            }
          }
          if (hit) continue;
        }

        // Ground landing check on safe surface
        map.fillSurfaceQuery(p.x, p.y, p.z, this._surf);
        const onArena = map.isSafePoint(p.x, p.z, -0.35);
        if (onArena && p.y <= this._surf.surfaceY + 0.24 && p.vy < 0) {
          p.y = this._surf.surfaceY + 0.22;
          if (p.kind === 'banana') {
            p.grounded = true;
            p.vx = 0;
            p.vy = 0;
            p.vz = 0;
            p.age = 0;
          } else if (p.kind === 'bomb') {
            p.grounded = true;
            p.vx *= 0.25;
            p.vy = 0;
            p.vz *= 0.25;
            p.age = 0; // Fuse starts ticking on touchdown
          } else {
            // Fish flops once then vanishes
            p.bounces += 1;
            if (p.bounces >= 2) {
              p.active = false;
              continue;
            }
            p.vy = Math.abs(p.vy) * 0.35;
            p.vx *= 0.45;
            p.vz *= 0.45;
          }
        }
      } else {
        // Grounded projectile behavior
        if (p.kind === 'bomb') {
          p.x += p.vx * dt;
          p.z += p.vz * dt;
          p.vx *= Math.max(0, 1 - 5.0 * dt);
          p.vz *= Math.max(0, 1 - 5.0 * dt);
        } else if (p.kind === 'banana') {
          // Check if any alive player steps on the banana peel!
          const trigSq = BANANA_TRIGGER_RADIUS * BANANA_TRIGGER_RADIUS;
          for (let a = 0; a < actorCount; a++) {
            const act = actors[a];
            if (!act || !act.alive || act.invulnTimer > 0) continue;
            const dx = act.x - p.x;
            const dy = act.y - p.y;
            const dz = act.z - p.z;
            if (Math.abs(dy) > 1.05) continue;
            if (dx * dx + dz * dz <= trigSq) {
              cb.onBananaSlip(p.ownerSlot, act.slot, p.x, p.y, p.z);
              p.active = false;
              break;
            }
          }
        }
      }
    }

    this.syncSnapshots();
  }

  syncSnapshots(): void {
    let count = 0;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = this._pool[i];
      if (!p || !p.active) continue;
      const sp = this.snapshots[count++];
      if (!sp) continue;
      sp.id = p.id;
      sp.active = true;
      sp.kind = p.kind;
      sp.ownerSlot = p.ownerSlot;
      sp.x = p.x;
      sp.y = p.y;
      sp.z = p.z;
      sp.vx = p.vx;
      sp.vy = p.vy;
      sp.vz = p.vz;
      sp.grounded = p.grounded;
      sp.fuseRatio = p.kind === 'bomb' && p.grounded ? Math.min(1, p.age / BOMB_FUSE_TIME) : 0;
    }
    for (let i = count; i < MAX_PROJECTILES; i++) {
      const sp = this.snapshots[i];
      if (sp) sp.active = false;
    }
    this.activeCount = count;
  }
}
