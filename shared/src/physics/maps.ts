import {
  ARENA_HALF_HEIGHT,
  ARENA_RADIUS,
  ARENA_SURFACE_Y,
  LEDGE_GRAB_MARGIN,
  RING_OUT_Y,
  SOCCER_FIELD_HALF_X,
  SOCCER_FIELD_HALF_Z,
  SOCCER_GOAL_HALF_WIDTH,
  SPAWN_RADIUS,
} from '../constants.js';
import { createEmptyMapState } from '../protocol.js';
import type { MapId, MapRuntimeSnapshot, TeamMode } from '../types.js';
import type { RapierModule } from './rapierLoader.js';
import type { Collider, RigidBody, World } from '@dimforge/rapier3d-compat';

export interface SurfaceQueryResult {
  frictionScale: number;
  surfaceY: number;
  canLedgeGrab: boolean;
  ledgeInX: number;
  ledgeInZ: number;
  ledgeY: number;
}

export interface SpawnPointResult {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface MapGimmickEvent {
  type: 'wave' | 'ice_crack';
  x: number;
  y: number;
  z: number;
  power: number;
}

export const ICE_TILE_COUNT = 6;
export const ICE_CORE_RADIUS = 4.9;
export const ICE_TILE_DIST = 7.45;
export const ICE_TILE_RADIUS = 3.1;

export const SUB_HALF_X = 11.0;
export const SUB_HALF_Z = 4.1;
export const SUB_BRIDGE_HALF_X = 2.6;
export const SUB_BRIDGE_HALF_Z = 1.65;
export const SUB_BRIDGE_Y = 1.45;

export const PLANE_WING_HALF_X = 9.3;
export const PLANE_WING_HALF_Z = 4.2;
export const PLANE_BODY_HALF_X = 1.9;
export const PLANE_BODY_HALF_Z = 5.8;
export const PLANE_BODY_Y = 0.22;

export const ICHIBAN_PILLARS: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: 5.2, z: 5.2, r: 0.55 },
  { x: -5.2, z: 5.2, r: 0.55 },
  { x: 5.2, z: -5.2, r: 0.55 },
  { x: -5.2, z: -5.2, r: 0.55 },
];

export function getIceTileCenter(index: number): { x: number; z: number } {
  const angle = (index / ICE_TILE_COUNT) * Math.PI * 2 + Math.PI / 6;
  return {
    x: Math.cos(angle) * ICE_TILE_DIST,
    z: Math.sin(angle) * ICE_TILE_DIST,
  };
}

export class ArenaMapController {
  readonly state: MapRuntimeSnapshot;
  private readonly _rapier: RapierModule;
  private readonly _world: World;
  private readonly _bodies: RigidBody[] = [];
  private readonly _iceTileColliders: Collider[] = [];
  private readonly _iceCrackTimers: number[] = [0, 0, 0, 0, 0, 0];
  private _iceNextTimer = 8.5;
  private _iceSeed = 4242;
  private _waveCooldown = 9.0;
  private _waveActive = false;
  private _waveWarnTimer = 0;
  private _windCooldown = 10.0;
  private _windActiveTimer = 0;
  private _windWarnTimer = 0;

  constructor(rapier: RapierModule, world: World, mapId: MapId = 'ichiban') {
    this._rapier = rapier;
    this._world = world;
    this.state = createEmptyMapState(mapId);
    this.build(mapId);
  }

  get mapId(): MapId {
    return this.state.mapId;
  }

  clearBodies(): void {
    for (let i = 0; i < this._bodies.length; i++) {
      const b = this._bodies[i];
      if (b) this._world.removeRigidBody(b);
    }
    this._bodies.length = 0;
    this._iceTileColliders.length = 0;
  }

  build(mapId: MapId): void {
    this.clearBodies();
    this.state.mapId = mapId;
    this.resetHazards();

    if (mapId === 'ichiban') {
      this.buildIchiban();
    } else if (mapId === 'icebreaker') {
      this.buildIcebreaker();
    } else if (mapId === 'submarine') {
      this.buildSubmarine();
    } else if (mapId === 'airplane') {
      this.buildAirplane();
    } else {
      this.buildStadium();
    }
  }

  resetHazards(): void {
    const s = this.state;
    s.hazardTimer = 0;
    s.warningActive = false;
    s.warningType = '';
    s.gasRadius = ARENA_RADIUS + 1.5;
    s.iceFallenMask = 0;
    s.iceCrackingMask = 0;
    s.waterLevel = -5.5;
    s.waveProgress = 0;
    s.waveDirX = 1;
    s.airplaneTiltZ = 0;
    s.windX = 0;
    s.windZ = 0;

    this._iceNextTimer = 8.0;
    this._waveCooldown = 8.5;
    this._waveActive = false;
    this._waveWarnTimer = 0;
    this._windCooldown = 9.0;
    this._windActiveTimer = 0;
    this._windWarnTimer = 0;

    for (let i = 0; i < ICE_TILE_COUNT; i++) {
      this._iceCrackTimers[i] = 0;
      const col = this._iceTileColliders[i];
      if (col) col.setEnabled(true);
    }
  }

  private addFixedCylinder(
    x: number,
    y: number,
    z: number,
    halfH: number,
    radius: number,
    friction = 0.85,
    restitution = 0.0,
  ): Collider {
    const body = this._world.createRigidBody(this._rapier.RigidBodyDesc.fixed().setTranslation(x, y, z));
    this._bodies.push(body);
    return this._world.createCollider(
      this._rapier.ColliderDesc.cylinder(halfH, radius).setFriction(friction).setRestitution(restitution),
      body,
    );
  }

  private addFixedBox(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    friction = 0.85,
    restitution = 0.0,
  ): Collider {
    const body = this._world.createRigidBody(this._rapier.RigidBodyDesc.fixed().setTranslation(x, y, z));
    this._bodies.push(body);
    return this._world.createCollider(
      this._rapier.ColliderDesc.cuboid(hx, hy, hz).setFriction(friction).setRestitution(restitution),
      body,
    );
  }

  private buildIchiban(): void {
    this.addFixedCylinder(0, ARENA_SURFACE_Y - ARENA_HALF_HEIGHT, 0, ARENA_HALF_HEIGHT, ARENA_RADIUS, 0.85, 0.0);
    for (let i = 0; i < ICHIBAN_PILLARS.length; i++) {
      const pil = ICHIBAN_PILLARS[i];
      if (!pil) continue;
      this.addFixedCylinder(pil.x, 0.9, pil.z, 0.9, pil.r, 0.4, 0.35);
    }
  }

  private buildIcebreaker(): void {
    this.addFixedCylinder(0, -0.75, 0, 0.75, ICE_CORE_RADIUS, 0.08, 0.0);
    for (let i = 0; i < ICE_TILE_COUNT; i++) {
      const c = getIceTileCenter(i);
      const col = this.addFixedCylinder(c.x, -0.75, c.z, 0.75, ICE_TILE_RADIUS, 0.08, 0.0);
      this._iceTileColliders.push(col);
    }
  }

  private buildSubmarine(): void {
    // Main submarine hull deck
    this.addFixedBox(0, -0.8, 0, SUB_HALF_X, 0.8, SUB_HALF_Z, 0.65, 0.0);
    // Central conning tower high ground
    this.addFixedBox(0, SUB_BRIDGE_Y * 0.5, 0, SUB_BRIDGE_HALF_X, SUB_BRIDGE_Y * 0.5, SUB_BRIDGE_HALF_Z, 0.75, 0.0);
    // Stepped ramps on left/right of conning tower so players can walk/jump up smoothly
    for (const side of [-1, 1]) {
      this.addFixedBox(side * (SUB_BRIDGE_HALF_X + 0.55), 0.52, 0, 0.55, 0.52, 1.3, 0.75, 0.0);
      this.addFixedBox(side * (SUB_BRIDGE_HALF_X + 1.45), 0.24, 0, 0.55, 0.24, 1.3, 0.75, 0.0);
    }
  }

  private buildAirplane(): void {
    // Wide main wing
    this.addFixedBox(0, -0.75, 0, PLANE_WING_HALF_X, 0.75, PLANE_WING_HALF_Z, 0.42, 0.0);
    // Central fuselage spine (slightly raised)
    this.addFixedBox(0, PLANE_BODY_Y - 0.75, 0, PLANE_BODY_HALF_X, 0.75, PLANE_BODY_HALF_Z, 0.58, 0.0);
  }

  private buildStadium(): void {
    // Field floor
    this.addFixedBox(0, -0.8, 0, SOCCER_FIELD_HALF_X + 3.0, 0.8, SOCCER_FIELD_HALF_Z + 1.0, 0.85, 0.0);

    const wallH = 2.6;
    const wallT = 0.5;
    // North & South sidelines
    this.addFixedBox(0, wallH, -SOCCER_FIELD_HALF_Z - wallT, SOCCER_FIELD_HALF_X + wallT, wallH, wallT, 0.2, 0.75);
    this.addFixedBox(0, wallH, SOCCER_FIELD_HALF_Z + wallT, SOCCER_FIELD_HALF_X + wallT, wallH, wallT, 0.2, 0.75);

    // East & West end walls split around the goal opening (|z| < SOCCER_GOAL_HALF_WIDTH)
    const sideSegmentHalfZ = (SOCCER_FIELD_HALF_Z - SOCCER_GOAL_HALF_WIDTH) * 0.5;
    const sideCenterZ = SOCCER_GOAL_HALF_WIDTH + sideSegmentHalfZ;
    for (const side of [-1, 1]) {
      const wx = side * (SOCCER_FIELD_HALF_X + wallT);
      this.addFixedBox(wx, wallH, -sideCenterZ, wallT, wallH, sideSegmentHalfZ, 0.2, 0.75);
      this.addFixedBox(wx, wallH, sideCenterZ, wallT, wallH, sideSegmentHalfZ, 0.2, 0.75);
      // Goal back net & side posts
      const goalDepth = 2.5;
      this.addFixedBox(
        side * (SOCCER_FIELD_HALF_X + goalDepth + wallT),
        wallH * 0.75,
        0,
        wallT,
        wallH * 0.75,
        SOCCER_GOAL_HALF_WIDTH + wallT,
        0.4,
        0.25,
      );
      this.addFixedBox(
        side * (SOCCER_FIELD_HALF_X + goalDepth * 0.5),
        wallH * 0.75,
        -SOCCER_GOAL_HALF_WIDTH - 0.25,
        goalDepth * 0.5,
        wallH * 0.75,
        0.25,
        0.3,
        0.5,
      );
      this.addFixedBox(
        side * (SOCCER_FIELD_HALF_X + goalDepth * 0.5),
        wallH * 0.75,
        SOCCER_GOAL_HALF_WIDTH + 0.25,
        goalDepth * 0.5,
        wallH * 0.75,
        0.25,
        0.3,
        0.5,
      );
    }
  }

  private nextRand(): number {
    this._iceSeed = (this._iceSeed * 1664525 + 1013904223) >>> 0;
    return this._iceSeed / 4294967296;
  }

  stepHazards(dt: number, active: boolean, onEvent?: (ev: MapGimmickEvent) => void): void {
    const s = this.state;
    if (!active) {
      s.warningActive = false;
      s.warningType = '';
      return;
    }

    s.hazardTimer += dt;
    s.warningActive = false;
    s.warningType = '';

    if (s.mapId === 'ichiban') {
      if (s.hazardTimer >= 12.0 && s.hazardTimer < 14.5) {
        s.warningActive = true;
        s.warningType = 'gas';
      }
      if (s.hazardTimer >= 14.0) {
        s.gasRadius = Math.max(2.3, s.gasRadius - 0.34 * dt);
        if (s.gasRadius < 6.0) {
          s.warningActive = true;
          s.warningType = 'gas';
        }
      }
    } else if (s.mapId === 'icebreaker') {
      // Advance currently cracking tiles
      for (let i = 0; i < ICE_TILE_COUNT; i++) {
        const bit = 1 << i;
        if ((s.iceCrackingMask & bit) !== 0) {
          this._iceCrackTimers[i] = (this._iceCrackTimers[i] ?? 0) - dt;
          s.warningActive = true;
          s.warningType = 'ice';
          if ((this._iceCrackTimers[i] ?? 0) <= 0) {
            s.iceCrackingMask &= ~bit;
            s.iceFallenMask |= bit;
            const col = this._iceTileColliders[i];
            if (col) col.setEnabled(false);
          }
        }
      }

      this._iceNextTimer -= dt;
      if (this._iceNextTimer <= 0) {
        this._iceNextTimer = 7.5;
        // Pick an intact outer tile
        let candidate = -1;
        const start = Math.floor(this.nextRand() * ICE_TILE_COUNT);
        for (let k = 0; k < ICE_TILE_COUNT; k++) {
          const idx = (start + k) % ICE_TILE_COUNT;
          const bit = 1 << idx;
          if ((s.iceFallenMask & bit) === 0 && (s.iceCrackingMask & bit) === 0) {
            candidate = idx;
            break;
          }
        }
        if (candidate >= 0) {
          s.iceCrackingMask |= 1 << candidate;
          this._iceCrackTimers[candidate] = 3.0;
          const c = getIceTileCenter(candidate);
          onEvent?.({ type: 'ice_crack', x: c.x, y: 0, z: c.z, power: 1 });
        }
      }
    } else if (s.mapId === 'submarine') {
      // Slowly rising floodwater
      if (s.hazardTimer >= 8.0) {
        const rate = s.waterLevel < -0.6 ? 0.38 : 0.055;
        s.waterLevel = Math.min(0.68, s.waterLevel + rate * dt);
        if (s.waterLevel > -0.35 && !this._waveActive && this._waveWarnTimer <= 0) {
          s.warningActive = true;
          s.warningType = 'flood';
        }
      }

      // Periodic cross-deck waves
      if (this._waveActive) {
        s.waveProgress += dt / 1.75;
        s.warningActive = true;
        s.warningType = 'wave';
        if (s.waveProgress >= 1) {
          this._waveActive = false;
          s.waveProgress = 0;
          this._waveCooldown = 8.5;
        }
      } else if (this._waveWarnTimer > 0) {
        this._waveWarnTimer -= dt;
        s.warningActive = true;
        s.warningType = 'wave';
        if (this._waveWarnTimer <= 0) {
          this._waveActive = true;
          s.waveProgress = 0.01;
          onEvent?.({ type: 'wave', x: 0, y: 0.4, z: 0, power: 1 });
        }
      } else {
        this._waveCooldown -= dt;
        if (this._waveCooldown <= 0) {
          s.waveDirX = this.nextRand() > 0.5 ? 1 : -1;
          this._waveWarnTimer = 2.0;
        }
      }
    } else if (s.mapId === 'airplane') {
      // Smooth periodic wing roll tilt
      if (s.hazardTimer >= 4.0) {
        const t = s.hazardTimer - 4.0;
        const amp = Math.min(0.19, 0.06 + t * 0.005);
        s.airplaneTiltZ = Math.sin(t * 0.52) * amp;
      } else {
        s.airplaneTiltZ = 0;
      }

      // Periodic jetstream wind gust (+Z)
      if (this._windActiveTimer > 0) {
        this._windActiveTimer -= dt;
        s.windX = Math.sin(s.hazardTimer * 1.3) * 1.4;
        s.windZ = 9.2;
        s.warningActive = true;
        s.warningType = 'wind';
        if (this._windActiveTimer <= 0) {
          s.windX = 0;
          s.windZ = 0;
          this._windCooldown = 9.5;
        }
      } else if (this._windWarnTimer > 0) {
        this._windWarnTimer -= dt;
        s.warningActive = true;
        s.warningType = 'wind';
        if (this._windWarnTimer <= 0) {
          this._windActiveTimer = 3.2;
        }
      } else {
        this._windCooldown -= dt;
        if (this._windCooldown <= 0) {
          this._windWarnTimer = 1.8;
        }
      }
    }
  }

  getRingOutY(): number {
    if (this.state.mapId === 'submarine') {
      return Math.max(RING_OUT_Y, this.state.waterLevel - 0.2);
    }
    return RING_OUT_Y;
  }

  getOuterThrowRadius(): number {
    const id = this.state.mapId;
    if (id === 'stadium') return 14.5;
    if (id === 'submarine' || id === 'airplane') return 13.5;
    return 13.0;
  }

  fillSurfaceQuery(x: number, y: number, z: number, out: SurfaceQueryResult): void {
    out.frictionScale = 1.0;
    out.surfaceY = ARENA_SURFACE_Y;
    out.canLedgeGrab = false;
    out.ledgeInX = 0;
    out.ledgeInZ = 0;
    out.ledgeY = ARENA_SURFACE_Y;

    const id = this.state.mapId;
    if (id === 'ichiban') {
      const r = Math.hypot(x, z);
      if (r > ARENA_RADIUS - 0.25 && r < ARENA_RADIUS + LEDGE_GRAB_MARGIN && y > -1.3 && y < 0.75) {
        const inv = 1 / Math.max(0.01, r);
        out.canLedgeGrab = true;
        out.ledgeInX = -x * inv;
        out.ledgeInZ = -z * inv;
        out.ledgeY = ARENA_SURFACE_Y;
      }
      return;
    }

    if (id === 'icebreaker') {
      out.frictionScale = 0.28;
      // Check core ledge if outer tiles around it have fallen
      const r = Math.hypot(x, z);
      if (r > ICE_CORE_RADIUS - 0.2 && r < ICE_CORE_RADIUS + LEDGE_GRAB_MARGIN && y > -1.3 && y < 0.75) {
        const inv = 1 / Math.max(0.01, r);
        out.canLedgeGrab = true;
        out.ledgeInX = -x * inv;
        out.ledgeInZ = -z * inv;
        out.ledgeY = 0;
      } else {
        // Outer intact tiles ledge check
        for (let i = 0; i < ICE_TILE_COUNT; i++) {
          if ((this.state.iceFallenMask & (1 << i)) !== 0) continue;
          const c = getIceTileCenter(i);
          const dx = x - c.x;
          const dz = z - c.z;
          const d = Math.hypot(dx, dz);
          if (d > ICE_TILE_RADIUS - 0.2 && d < ICE_TILE_RADIUS + LEDGE_GRAB_MARGIN && y > -1.3 && y < 0.75) {
            const inv = 1 / Math.max(0.01, d);
            out.canLedgeGrab = true;
            out.ledgeInX = -dx * inv;
            out.ledgeInZ = -dz * inv;
            out.ledgeY = 0;
            break;
          }
        }
      }
      return;
    }

    if (id === 'submarine') {
      out.frictionScale = 0.85;
      if (Math.abs(x) <= SUB_BRIDGE_HALF_X + 0.1 && Math.abs(z) <= SUB_BRIDGE_HALF_Z + 0.1 && y >= 0.9) {
        out.surfaceY = SUB_BRIDGE_Y;
      }
      // Hull edge grab
      const overX = Math.abs(x) - SUB_HALF_X;
      const overZ = Math.abs(z) - SUB_HALF_Z;
      const nearX = overX > -0.25 && overX < LEDGE_GRAB_MARGIN && Math.abs(z) <= SUB_HALF_Z + 0.35;
      const nearZ = overZ > -0.25 && overZ < LEDGE_GRAB_MARGIN && Math.abs(x) <= SUB_HALF_X + 0.35;
      if ((nearX || nearZ) && y > -1.3 && y < 0.75) {
        out.canLedgeGrab = true;
        out.ledgeInX = nearX ? -Math.sign(x) : 0;
        out.ledgeInZ = nearZ ? -Math.sign(z) : 0;
        const l = Math.hypot(out.ledgeInX, out.ledgeInZ) || 1;
        out.ledgeInX /= l;
        out.ledgeInZ /= l;
        out.ledgeY = 0;
      }
      return;
    }

    if (id === 'airplane') {
      out.frictionScale = 0.62;
      if (Math.abs(x) <= PLANE_BODY_HALF_X + 0.1 && Math.abs(z) <= PLANE_BODY_HALF_Z + 0.1) {
        out.surfaceY = PLANE_BODY_Y;
      }
      const overX = Math.abs(x) - PLANE_WING_HALF_X;
      const overZ = Math.abs(z) - PLANE_WING_HALF_Z;
      const nearWingX = overX > -0.25 && overX < LEDGE_GRAB_MARGIN && Math.abs(z) <= PLANE_WING_HALF_Z + 0.35;
      const nearWingZ = overZ > -0.25 && overZ < LEDGE_GRAB_MARGIN && Math.abs(x) <= PLANE_WING_HALF_X + 0.35;
      if ((nearWingX || nearWingZ) && y > -1.3 && y < 0.75) {
        out.canLedgeGrab = true;
        out.ledgeInX = nearWingX ? -Math.sign(x) : 0;
        out.ledgeInZ = nearWingZ ? -Math.sign(z) : 0;
        const l = Math.hypot(out.ledgeInX, out.ledgeInZ) || 1;
        out.ledgeInX /= l;
        out.ledgeInZ /= l;
        out.ledgeY = 0;
      }
      return;
    }

    // Stadium has bounce walls (no ring-out ledge)
    out.frictionScale = 0.95;
  }

  /** Used by Bot AI & KOTH zone placement to check whether (x, z) is safe solid ground. */
  isSafePoint(x: number, z: number, margin = 1.6): boolean {
    const id = this.state.mapId;
    if (id === 'ichiban') {
      const maxR = Math.min(ARENA_RADIUS - margin, this.state.gasRadius - 0.8);
      return Math.hypot(x, z) <= Math.max(1.2, maxR);
    }
    if (id === 'icebreaker') {
      if (Math.hypot(x, z) <= ICE_CORE_RADIUS - margin * 0.5) return true;
      for (let i = 0; i < ICE_TILE_COUNT; i++) {
        const bit = 1 << i;
        if ((this.state.iceFallenMask & bit) !== 0 || (this.state.iceCrackingMask & bit) !== 0) continue;
        const c = getIceTileCenter(i);
        if (Math.hypot(x - c.x, z - c.z) <= ICE_TILE_RADIUS - margin * 0.55) return true;
      }
      return false;
    }
    if (id === 'submarine') {
      if (this.state.waterLevel > -0.25) {
        return Math.abs(x) <= SUB_BRIDGE_HALF_X - 0.3 && Math.abs(z) <= SUB_BRIDGE_HALF_Z - 0.25;
      }
      return Math.abs(x) <= SUB_HALF_X - margin && Math.abs(z) <= SUB_HALF_Z - margin * 0.7;
    }
    if (id === 'airplane') {
      const inWing = Math.abs(x) <= PLANE_WING_HALF_X - margin && Math.abs(z) <= PLANE_WING_HALF_Z - margin * 0.7;
      const inBody = Math.abs(x) <= PLANE_BODY_HALF_X - 0.3 && Math.abs(z) <= PLANE_BODY_HALF_Z - margin * 0.6;
      return inWing || inBody;
    }
    return Math.abs(x) <= SOCCER_FIELD_HALF_X - 1.2 && Math.abs(z) <= SOCCER_FIELD_HALF_Z - 1.2;
  }

  getSafeCenter(out: { x: number; z: number }): void {
    out.x = 0;
    out.z = 0;
    if (this.state.mapId === 'airplane') {
      // Lean uphill slightly when tilted
      out.x = Math.sign(this.state.airplaneTiltZ) * 1.2;
      out.z = -0.8;
    }
  }

  getSpawnPoint(index: number, total: number, team: number, teamMode: TeamMode, out: SpawnPointResult): void {
    const id = this.state.mapId;
    if (id === 'stadium') {
      const side = team === 0 ? -1 : 1;
      const teamIndex = Math.floor(index / 2);
      const perSide = Math.max(1, Math.ceil(total / 2));
      const spreadZ = perSide === 1 ? 0 : ((teamIndex / (perSide - 1)) * 2 - 1) * 3.8;
      out.x = side * (4.5 + (teamIndex % 2) * 1.8);
      out.y = 0;
      out.z = spreadZ;
      out.yaw = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      return;
    }

    if (id === 'submarine') {
      if (teamMode === 'teams') {
        const side = team === 0 ? -1 : 1;
        const lane = Math.floor(index / 2);
        out.x = side * (4.8 + (lane % 2) * 2.2);
        out.y = 0;
        out.z = (lane % 2 === 0 ? -1.3 : 1.3) * (lane >= 2 ? 0.5 : 1);
        out.yaw = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      } else {
        const frac = total <= 1 ? 0 : (index / (total - 1)) * 2 - 1;
        out.x = frac * 7.6;
        out.y = Math.abs(out.x) < SUB_BRIDGE_HALF_X ? SUB_BRIDGE_Y : 0;
        out.z = (index % 2 === 0 ? -1 : 1) * 1.4;
        out.yaw = out.z > 0 ? Math.PI : 0;
      }
      return;
    }

    if (id === 'airplane') {
      const frac = total <= 1 ? 0 : (index / (total - 1)) * 2 - 1;
      out.x = frac * 6.5;
      out.y = Math.abs(out.x) < PLANE_BODY_HALF_X ? PLANE_BODY_Y : 0;
      out.z = (index % 2 === 0 ? -1.4 : 1.4);
      out.yaw = out.z > 0 ? Math.PI : 0;
      return;
    }

    // Circular maps (ichiban / icebreaker)
    const radius = total === 1 ? 0 : id === 'icebreaker' ? 3.5 : SPAWN_RADIUS;
    const angle = (index / Math.max(1, total)) * Math.PI * 2 + Math.PI * 0.25;
    out.x = Math.sin(angle) * radius;
    out.y = 0;
    out.z = Math.cos(angle) * radius;
    out.yaw = angle + Math.PI;
  }

  getKothCandidates(): ReadonlyArray<{ x: number; z: number }> {
    const id = this.state.mapId;
    if (id === 'submarine') {
      return [
        { x: 0, z: 0 },
        { x: -6.2, z: 0 },
        { x: 6.2, z: 0 },
      ];
    }
    if (id === 'airplane') {
      return [
        { x: 0, z: 0 },
        { x: -4.8, z: 0.4 },
        { x: 4.8, z: -0.4 },
        { x: 0, z: -2.8 },
      ];
    }
    if (id === 'icebreaker') {
      return [
        { x: 0, z: 0 },
        { x: 2.3, z: 0.8 },
        { x: -2.3, z: -0.8 },
        { x: 0.5, z: 2.3 },
      ];
    }
    return [
      { x: 0, z: 0 },
      { x: 4.0, z: 0 },
      { x: -4.0, z: 0 },
      { x: 0, z: 4.0 },
      { x: 0, z: -4.0 },
    ];
  }
}
