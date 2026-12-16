import {
  AIR_ACCEL,
  AIR_DAMPING,
  BALL_RADIUS,
  CARRY_SPEED_MULT,
  CHARACTER_IDS,
  COYOTE_TIME,
  DAMAGE_DECAY_DELAY,
  DAMAGE_DECAY_RATE,
  DROPKICK_ACTIVE_TIME,
  DROPKICK_COOLDOWN,
  DROPKICK_DAMAGE,
  DROPKICK_DURATION,
  DROPKICK_HIT_RADIUS,
  DROPKICK_KNOCKBACK,
  DROPKICK_LUNGE_SPEED,
  DROPKICK_RANGE,
  DROPKICK_STAMINA,
  DROPKICK_UP_IMPULSE,
  DROPKICK_UP_VEL,
  DROPKICK_WINDUP,
  GRAB_CONE_COS,
  GRAB_COOLDOWN,
  GRAB_HOLD_DIST,
  GRAB_HOLD_Y,
  GRAB_MAX_HOLD,
  GRAB_RANGE,
  GRAB_RESIST_MASHES,
  GRAB_STAMINA_DRAIN,
  GRAVITY_Y,
  GROUND_ACCEL,
  GROUND_DAMPING,
  HEADBUTT_ACTIVE_TIME,
  HEADBUTT_COOLDOWN,
  HEADBUTT_DAMAGE,
  HEADBUTT_DURATION,
  HEADBUTT_HIT_RADIUS,
  HEADBUTT_KNOCKBACK,
  HEADBUTT_LUNGE,
  HEADBUTT_RANGE,
  HEADBUTT_STAMINA,
  HEADBUTT_UP_IMPULSE,
  HEADBUTT_WINDUP,
  HEAVY_PUNCH_ACTIVE_TIME,
  HEAVY_PUNCH_COOLDOWN,
  HEAVY_PUNCH_DAMAGE,
  HEAVY_PUNCH_DURATION,
  HEAVY_PUNCH_HIT_RADIUS,
  HEAVY_PUNCH_KNOCKBACK,
  HEAVY_PUNCH_LUNGE,
  HEAVY_PUNCH_RANGE,
  HEAVY_PUNCH_SPEED_MIN,
  HEAVY_PUNCH_STAMINA,
  HEAVY_PUNCH_UP_IMPULSE,
  HEAVY_PUNCH_WINDUP,
  JUMP_BUFFER_TIME,
  JUMP_VELOCITY,
  KNOCKBACK_LOCK_TIME,
  KO_DURATION,
  KO_MASH_REDUCTION,
  KO_THRESHOLD,
  KO_WAKE_INVULN,
  LEDGE_CLIMB_DURATION,
  LEDGE_CLIMB_IN_VEL,
  LEDGE_CLIMB_UP_VEL,
  LEDGE_STAMINA_DRAIN,
  MAX_PLAYERS,
  MOVE_SPEED,
  PLAYER_CENTER_OFFSET,
  PLAYER_HALF_HEIGHT,
  PLAYER_RADIUS,
  PUNCH_ACTIVE_TIME,
  PUNCH_COOLDOWN,
  PUNCH_DAMAGE,
  PUNCH_DURATION,
  PUNCH_HIT_RADIUS,
  PUNCH_KNOCKBACK,
  PUNCH_RANGE,
  PUNCH_STAMINA,
  PUNCH_STEP_IMPULSE,
  PUNCH_UP_IMPULSE,
  PUNCH_WINDUP,
  RESPAWN_DELAY,
  RUN_SPEED,
  SIM_DT,
  SLIDE_DAMPING,
  SLIDE_DURATION,
  SLIP_SLIDE_SPEED,
  SLIP_STUN_DURATION,
  SOFT_AIM_HALF_ANGLE,
  SOFT_AIM_MAX_TURN,
  SOFT_AIM_RANGE,
  SPEC_THROW_COOLDOWN,
  STAMINA_EXHAUST_RECOVER,
  STAMINA_MAX,
  STAMINA_REGEN,
  STAMINA_REGEN_DELAY,
  STAMINA_RUN_DRAIN,
  THROW_DURATION,
  THROW_SPEED,
  THROW_STAMINA,
  THROW_SWING_MAX_BONUS,
  THROW_UP_SPEED,
  TURN_SPEED,
} from '../constants.js';
import { createEmptyPlayerSnapshot } from '../protocol.js';
import {
  ActionType,
  DEFAULT_MATCH_CONFIG,
  PlayerFlag,
  copyInput,
  createEmptyInput,
  type ActionTypeValue,
  type CharacterId,
  type CombatEvent,
  type CombatEventType,
  type InputState,
  type MatchConfig,
  type MatchPhase,
  type PlayerSnapshot,
  type RoomSnapshot,
  type SpectatorItemType,
} from '../types.js';
import { ArenaMapController, type SpawnPointResult, type SurfaceQueryResult } from './maps.js';
import { MatchModeController, type ModePlayerView } from './modes.js';
import { ProjectileSystem, type ProjectileActor, type ProjectileCallbacks } from './projectiles.js';
import type { RapierModule } from './rapierLoader.js';
import type { Collider, Ray, RigidBody, World } from '@dimforge/rapier3d-compat';

export interface SimPlayer {
  slot: number;
  characterIndex: number;
  isBot: boolean;
  team: number;
  body: RigidBody;
  collider: Collider;
  yaw: number;
  yawRate: number;
  alive: boolean;
  spectating: boolean;
  grounded: boolean;
  groundY: number;
  running: boolean;
  isTouch: boolean;
  stamina: number;
  staminaRegenTimer: number;
  staminaExhausted: boolean;
  damage: number;
  timeSinceHit: number;
  stunTimer: number;
  slipTimer: number;
  invulnTimer: number;
  knockbackLockTimer: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  airborneFromJump: boolean;
  action: ActionTypeValue;
  actionElapsed: number;
  actionDuration: number;
  hitTargetsMask: number;
  hitBallThisAction: boolean;
  punchCd: number;
  dropkickCd: number;
  grabCd: number;
  headbuttCd: number;
  climbCd: number;
  climbing: boolean;
  ledgeX: number;
  ledgeY: number;
  ledgeZ: number;
  ledgeInX: number;
  ledgeInZ: number;
  grabbingSlot: number;
  grabbedBySlot: number;
  grabHoldTimer: number;
  grabResistMashes: number;
  hitDirX: number;
  hitDirZ: number;
  spinVel: number;
  respawnTimer: number;
  specCd: number;
  specItem: SpectatorItemType;
  roundsWon: number;
  input: InputState;
  prevJump: boolean;
  prevPunch: boolean;
  prevGrab: boolean;
  prevDropkick: boolean;
  prevHeadbutt: boolean;
  prevSpecThrow: boolean;
}

const MAX_EVENTS = 64;
const RAY_OFFSETS_X = [0, PLAYER_RADIUS * 0.58, -PLAYER_RADIUS * 0.58, 0, 0];
const RAY_OFFSETS_Z = [0, 0, 0, PLAYER_RADIUS * 0.58, -PLAYER_RADIUS * 0.58];

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function approachAngle(current: number, target: number, maxDelta: number): number {
  const diff = wrapAngle(target - current);
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
}

export class BrawlerSimulation {
  readonly rapier: RapierModule;
  readonly world: World;
  readonly map: ArenaMapController;
  readonly modes: MatchModeController;
  readonly projectiles: ProjectileSystem;
  readonly players: SimPlayer[] = [];
  readonly snapshot: RoomSnapshot;
  config: MatchConfig = { ...DEFAULT_MATCH_CONFIG };

  tick = 0;
  timeMs = 0;
  phase: MatchPhase = 'lobby';
  winnerSlot = -1;

  // Pre-allocated scratch structures (zero per-tick GC)
  private readonly _ray: Ray;
  private readonly _vec = { x: 0, y: 0, z: 0 };
  private readonly _pos = { x: 0, y: 0, z: 0 };
  private readonly _surf: SurfaceQueryResult = {
    frictionScale: 1,
    surfaceY: 0,
    canLedgeGrab: false,
    ledgeInX: 0,
    ledgeInZ: 0,
    ledgeY: 0,
  };
  private readonly _spawnScratch: SpawnPointResult = { x: 0, y: 0, z: 0, yaw: 0 };
  private readonly _projActors: ProjectileActor[] = [];
  private readonly _modeViews: ModePlayerView[] = [];
  private readonly _projCallbacks: ProjectileCallbacks;
  private _eventCount = 0;
  private readonly _events: CombatEvent[] = [];
  private _pendingRoundReset = false;
  private _pendingSoccerReset = false;

  constructor(rapier: RapierModule, initialConfig?: Partial<MatchConfig>) {
    this.rapier = rapier;
    if (initialConfig) {
      this.config = { ...DEFAULT_MATCH_CONFIG, ...initialConfig };
    }
    this.world = new rapier.World({ x: 0, y: GRAVITY_Y, z: 0 });
    this.world.timestep = SIM_DT;
    this.map = new ArenaMapController(rapier, this.world, this.config.mapId);
    this.modes = new MatchModeController(rapier, this.world);
    this.modes.configure(this.config.mode, this.config.teamMode, this.config.roundsToWin);
    this.projectiles = new ProjectileSystem();
    this._ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

    const snapPlayers: PlayerSnapshot[] = [];
    for (let i = 0; i < MAX_PLAYERS; i++) {
      snapPlayers.push(createEmptyPlayerSnapshot(i));
      this._projActors.push({ slot: i, alive: false, invulnTimer: 0, x: 0, y: 0, z: 0 });
      this._modeViews.push({ slot: i, team: 0, alive: false, stunTimer: 0, roundsWon: 0, x: 0, y: 0, z: 0 });
    }
    for (let i = 0; i < MAX_EVENTS; i++) {
      this._events.push({
        type: 'hit',
        actorSlot: -1,
        targetSlot: -1,
        x: 0,
        y: 0,
        z: 0,
        power: 0,
      });
    }
    this.snapshot = {
      tick: 0,
      timeMs: 0,
      phase: 'lobby',
      winnerSlot: -1,
      playerCount: 0,
      players: snapPlayers,
      eventCount: 0,
      events: this._events,
      mapState: this.map.state,
      modeState: this.modes.state,
      projectileCount: 0,
      projectiles: this.projectiles.snapshots,
    };

    this._projCallbacks = {
      onFishHit: (ownerSlot, targetSlot, dirX, dirZ, damage, knockback, stun, x, y, z) => {
        const target = this.players[targetSlot];
        if (!target || !target.alive) return;
        this.applyExternalHit(ownerSlot, target, dirX, dirZ, damage, knockback, 5.2, stun, x, y, z, 'heavy_hit');
      },
      onBananaSlip: (ownerSlot, targetSlot, x, y, z) => {
        const target = this.players[targetSlot];
        if (!target || !target.alive) return;
        this.triggerSlip(ownerSlot, target, x, y, z);
      },
      onBombExplode: (ownerSlot, x, y, z, radius, damage, knockback, upImpulse) => {
        this.emitEvent('explode', ownerSlot, -1, x, y + 0.3, z, 1.4);
        const rSq = radius * radius;
        for (let i = 0; i < this.players.length; i++) {
          const target = this.players[i];
          if (!target || !target.alive || target.invulnTimer > 0) continue;
          const tt = target.body.translation();
          const dx = tt.x - x;
          const dy = tt.y - y;
          const dz = tt.z - z;
          const dSq = dx * dx + dz * dz;
          if (dSq > rSq || Math.abs(dy) > 2.8) continue;
          const dist = Math.sqrt(dSq);
          const falloff = 1.0 - (dist / radius) * 0.45;
          const nx = dist > 0.05 ? dx / dist : Math.sin(target.yaw);
          const nz = dist > 0.05 ? dz / dist : Math.cos(target.yaw);
          this.applyExternalHit(
            ownerSlot,
            target,
            nx,
            nz,
            damage * falloff,
            knockback * falloff,
            upImpulse * falloff,
            0.9,
            tt.x,
            tt.y,
            tt.z,
            'heavy_hit',
          );
        }
        // Also blast soccer ball if present
        if (this.modes.ballBody) {
          const bt = this.modes.ballBody.translation();
          const dx = bt.x - x;
          const dz = bt.z - z;
          const dist = Math.hypot(dx, dz);
          if (dist < radius + BALL_RADIUS) {
            const nx = dist > 0.05 ? dx / dist : 1;
            const nz = dist > 0.05 ? dz / dist : 0;
            this.modes.kickBall(nx, nz, 18.0, 7.5);
          }
        }
      },
      onThrowEvent: (ownerSlot, x, y, z) => {
        this.emitEvent('throw_item', ownerSlot, -1, x, y, z, 1);
      },
    };
  }

  configure(next: Partial<MatchConfig>): void {
    const merged: MatchConfig = { ...this.config, ...next };
    if (merged.mode === 'soccer') {
      merged.mapId = 'stadium';
      merged.teamMode = 'teams';
    }
    const mapChanged = merged.mapId !== this.map.mapId;
    this.config = merged;
    if (mapChanged) {
      this.map.build(merged.mapId);
    } else {
      this.map.resetHazards();
    }
    this.modes.configure(merged.mode, merged.teamMode, merged.roundsToWin);
    this.projectiles.clear();
    this._pendingRoundReset = false;
    this._pendingSoccerReset = false;
    this.syncSnapshot();
  }

  dispose(): void {
    this.world.free();
  }

  addPlayer(characterId: CharacterId, isBot: boolean, team = 0): SimPlayer {
    const slot = this.players.length;
    if (slot >= MAX_PLAYERS) {
      throw new Error(`Max players (${MAX_PLAYERS}) exceeded.`);
    }
    const charIdx = CHARACTER_IDS.indexOf(characterId);
    const bodyDesc = this.rapier.RigidBodyDesc.dynamic()
      .setTranslation(0, PLAYER_CENTER_OFFSET + 0.4, 0)
      .setLinearDamping(AIR_DAMPING)
      .lockRotations()
      .setCanSleep(false)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = this.rapier.ColliderDesc.capsule(PLAYER_HALF_HEIGHT, PLAYER_RADIUS)
      .setFriction(0.05)
      .setRestitution(0.08)
      .setDensity(1.0);
    const collider = this.world.createCollider(colliderDesc, body);

    const player: SimPlayer = {
      slot,
      characterIndex: charIdx >= 0 ? charIdx : 0,
      isBot,
      team,
      body,
      collider,
      yaw: 0,
      yawRate: 0,
      alive: true,
      spectating: false,
      grounded: false,
      groundY: 0,
      running: false,
      isTouch: false,
      stamina: STAMINA_MAX,
      staminaRegenTimer: 0,
      staminaExhausted: false,
      damage: 0,
      timeSinceHit: 0,
      stunTimer: 0,
      slipTimer: 0,
      invulnTimer: 0,
      knockbackLockTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      airborneFromJump: false,
      action: ActionType.None,
      actionElapsed: 0,
      actionDuration: 0,
      hitTargetsMask: 0,
      hitBallThisAction: false,
      punchCd: 0,
      dropkickCd: 0,
      grabCd: 0,
      headbuttCd: 0,
      climbCd: 0,
      climbing: false,
      ledgeX: 0,
      ledgeY: 0,
      ledgeZ: 0,
      ledgeInX: 0,
      ledgeInZ: 0,
      grabbingSlot: -1,
      grabbedBySlot: -1,
      grabHoldTimer: 0,
      grabResistMashes: 0,
      hitDirX: 0,
      hitDirZ: 0,
      spinVel: 0,
      respawnTimer: 0,
      specCd: 0,
      specItem: this.projectiles.pickNextItem(),
      roundsWon: 0,
      input: createEmptyInput(),
      prevJump: false,
      prevPunch: false,
      prevGrab: false,
      prevDropkick: false,
      prevHeadbutt: false,
      prevSpecThrow: false,
    };
    this.players.push(player);
    this.resetPlayerPositions();
    this.syncSnapshot();
    return player;
  }

  clearPlayers(): void {
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p) continue;
      this.world.removeRigidBody(p.body);
    }
    this.players.length = 0;
    this.winnerSlot = -1;
    this.projectiles.clear();
    this.syncSnapshot();
  }

  resetMatch(phase: MatchPhase = 'playing'): void {
    this.phase = phase;
    this.winnerSlot = -1;
    this._eventCount = 0;
    this._pendingRoundReset = false;
    this._pendingSoccerReset = false;
    this.map.resetHazards();
    this.modes.resetMatchState();
    this.projectiles.clear();
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p) p.roundsWon = 0;
    }
    this.resetPlayerPositions();
    this.syncSnapshot();
  }

  /** Starts the next round in Last Stand BO3/BO5 or resets after Soccer goal. */
  startNextRound(): void {
    this._pendingRoundReset = false;
    this._pendingSoccerReset = false;
    this.modes.state.roundBannerTimer = 0;
    this.modes.state.roundWinnerLabel = '';
    if (this.config.mode === 'last_stand') {
      this.modes.state.roundIndex += 1;
      this.map.resetHazards();
      this.projectiles.clear();
    } else if (this.config.mode === 'soccer') {
      this.modes.resetBall();
    }
    this.resetPlayerPositions();
    this.syncSnapshot();
  }

  /** Allows a spectating human player to fast-forward the current Last Stand round. */
  skipCurrentRound(): void {
    if (this.phase !== 'playing' || this.config.mode !== 'last_stand') return;
    if (this._pendingRoundReset) {
      this.startNextRound();
      return;
    }
    // Award round to a remaining alive player with lowest damage
    let bestSlot = -1;
    let bestDmg = Infinity;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p || !p.alive) continue;
      if (p.damage < bestDmg) {
        bestDmg = p.damage;
        bestSlot = p.slot;
      }
    }
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p || !p.alive) continue;
      if (this.config.teamMode === 'teams') {
        const winTeam = bestSlot >= 0 ? (this.players[bestSlot]?.team ?? 0) : 0;
        if (p.team !== winTeam) this.eliminatePlayer(p, 0, -6, 0, false);
      } else if (p.slot !== bestSlot) {
        this.eliminatePlayer(p, 0, -6, 0, false);
      }
    }
    this.evaluateModeEndConditions(SIM_DT);
    if (this._pendingRoundReset) {
      this.startNextRound();
    }
  }

  resetPlayerPositions(): void {
    const count = this.players.length;
    if (count === 0) return;
    if (this.modes.ballHeldBySlot >= 0) {
      this.modes.releaseBall(false);
    }
    for (let i = 0; i < count; i++) {
      const p = this.players[i];
      if (!p) continue;
      this.map.getSpawnPoint(i, count, p.team, this.config.teamMode, this._spawnScratch);
      this.resetSinglePlayer(
        p,
        this._spawnScratch.x,
        this._spawnScratch.y + PLAYER_CENTER_OFFSET + 0.005,
        this._spawnScratch.z,
        this._spawnScratch.yaw,
      );
    }
  }

  private resetSinglePlayer(p: SimPlayer, x: number, y: number, z: number, yaw: number): void {
    p.body.setEnabled(true);
    p.body.setGravityScale(1.0, true);
    p.collider.setSensor(false);
    this._pos.x = x;
    this._pos.y = y;
    this._pos.z = z;
    p.body.setTranslation(this._pos, true);
    this._vec.x = 0;
    this._vec.y = 0;
    this._vec.z = 0;
    p.body.setLinvel(this._vec, true);
    p.body.setLinearDamping(GROUND_DAMPING);

    p.yaw = yaw;
    p.yawRate = 0;
    p.alive = true;
    p.spectating = false;
    p.grounded = true;
    p.groundY = y - PLAYER_CENTER_OFFSET;
    p.running = false;
    p.stamina = STAMINA_MAX;
    p.staminaRegenTimer = 0;
    p.staminaExhausted = false;
    p.damage = 0;
    p.timeSinceHit = 0;
    p.stunTimer = 0;
    p.slipTimer = 0;
    p.invulnTimer = 0;
    p.knockbackLockTimer = 0;
    p.coyoteTimer = COYOTE_TIME;
    p.jumpBufferTimer = 0;
    p.airborneFromJump = false;
    p.action = ActionType.None;
    p.actionElapsed = 0;
    p.actionDuration = 0;
    p.hitTargetsMask = 0;
    p.hitBallThisAction = false;
    p.punchCd = 0;
    p.dropkickCd = 0;
    p.grabCd = 0;
    p.headbuttCd = 0;
    p.climbCd = 0;
    p.climbing = false;
    p.grabbingSlot = -1;
    p.grabbedBySlot = -1;
    p.grabHoldTimer = 0;
    p.grabResistMashes = 0;
    p.hitDirX = 0;
    p.hitDirZ = 0;
    p.spinVel = 0;
    p.respawnTimer = 0;
    p.specCd = 0;
    p.input.moveX = 0;
    p.input.moveZ = 0;
    p.input.jump = false;
    p.input.run = false;
    p.input.punch = false;
    p.input.grab = false;
    p.input.dropkick = false;
    p.input.headbutt = false;
    p.input.specThrow = false;
    p.prevJump = false;
    p.prevPunch = false;
    p.prevGrab = false;
    p.prevDropkick = false;
    p.prevHeadbutt = false;
    p.prevSpecThrow = false;
  }

  setInput(slot: number, input: InputState): void {
    const p = this.players[slot];
    if (!p) return;
    copyInput(p.input, input);
    p.isTouch = input.isTouch;
  }

  teleportPlayer(slot: number, x: number, y: number, z: number, yaw?: number): void {
    const p = this.players[slot];
    if (!p) return;
    this._pos.x = x;
    this._pos.y = y;
    this._pos.z = z;
    p.body.setTranslation(this._pos, true);
    this._vec.x = 0;
    this._vec.y = 0;
    this._vec.z = 0;
    p.body.setLinvel(this._vec, true);
    if (yaw !== undefined) p.yaw = yaw;
    this.syncSnapshot();
  }

  consumeEventCount(): number {
    const count = this._eventCount;
    this._eventCount = 0;
    return count;
  }

  private emitEvent(
    type: CombatEventType,
    actorSlot: number,
    targetSlot: number,
    x: number,
    y: number,
    z: number,
    power = 1,
  ): void {
    if (this._eventCount >= MAX_EVENTS) return;
    const ev = this._events[this._eventCount++];
    if (!ev) return;
    ev.type = type;
    ev.actorSlot = actorSlot;
    ev.targetSlot = targetSlot;
    ev.x = x;
    ev.y = y;
    ev.z = z;
    ev.power = power;
  }

  step(dt: number = SIM_DT): void {
    this.tick += 1;
    this.timeMs = this.tick * SIM_DT * 1000;
    this.world.timestep = dt;

    const count = this.players.length;

    // Handle inter-round / post-goal banner countdown
    if (this.phase === 'playing' && this.modes.state.roundBannerTimer > 0) {
      this.modes.state.roundBannerTimer = Math.max(0, this.modes.state.roundBannerTimer - dt);
      if (this.modes.state.roundBannerTimer === 0 && (this._pendingRoundReset || this._pendingSoccerReset)) {
        this.startNextRound();
      }
    }

    const canAct = this.phase === 'playing' && !this._pendingRoundReset && !this._pendingSoccerReset;

    // 0. Step map hazards (disabled during lobby / round banner / stadium)
    this.map.stepHazards(dt, canAct, (ev) => {
      this.emitEvent(ev.type, -1, -1, ev.x, ev.y, ev.z, ev.power);
    });

    // 1. Ground checks, respawns, timers, player controls & spectator throws
    for (let i = 0; i < count; i++) {
      const p = this.players[i];
      if (!p) continue;
      if (!p.alive) {
        this.updateEliminatedPlayer(p, dt, canAct);
        continue;
      }

      this.updateGroundState(p, dt);
      this.updateTimers(p, dt);
      if (canAct) {
        this.processPlayerInput(p, dt);
        this.applyMapHazardsToPlayer(p, dt);
      } else {
        p.running = false;
        this.applyIdleDamping(p);
      }
      this.updateAction(p, dt);
    }

    // 2. Maintain held bodies & held soccer ball prior to physics step
    for (let i = 0; i < count; i++) {
      const p = this.players[i];
      if (!p || !p.alive) continue;
      if (p.grabbingSlot >= 0) {
        this.updateGrabHold(p, dt);
      }
      if (this.modes.ballHeldBySlot === p.slot) {
        const t = p.body.translation();
        const v = p.body.linvel();
        this.modes.syncHeldBall(t.x, t.y, t.z, p.yaw, v.x, v.y, v.z);
      }
    }

    // 3. Step Rapier3D physics
    this.world.step();

    // 4. Step spectator projectiles
    for (let i = 0; i < count; i++) {
      const p = this.players[i];
      const act = this._projActors[i];
      if (!p || !act) continue;
      act.slot = p.slot;
      act.alive = p.alive;
      act.invulnTimer = p.invulnTimer;
      if (p.alive) {
        const t = p.body.translation();
        act.x = t.x;
        act.y = t.y;
        act.z = t.z;
      }
    }
    this.projectiles.step(dt, this.map, this._projActors, count, this._projCallbacks);

    // 5. Re-pin held bodies/ball & check ring-outs
    const ringOutY = this.map.getRingOutY();
    for (let i = 0; i < count; i++) {
      const p = this.players[i];
      if (!p || !p.alive) continue;
      if (p.grabbingSlot >= 0) {
        this.syncHeldVictimPosition(p);
      }
      if (this.modes.ballHeldBySlot === p.slot) {
        const t = p.body.translation();
        const v = p.body.linvel();
        this.modes.syncHeldBall(t.x, t.y, t.z, p.yaw, v.x, v.y, v.z);
      }
      const t = p.body.translation();
      if (t.y < ringOutY) {
        this.eliminatePlayer(p, t.x, t.y, t.z, true);
      }
    }

    // 6. Mode evaluation (Last Stand / Soccer / KOTH)
    if (canAct) {
      this.evaluateModeEndConditions(dt);
    } else if (this.config.mode === 'soccer') {
      this.modes.syncBall();
    }

    this.syncSnapshot();
  }

  private evaluateModeEndConditions(dt: number): void {
    const count = this.players.length;
    for (let i = 0; i < count; i++) {
      const p = this.players[i];
      const mv = this._modeViews[i];
      if (!p || !mv) continue;
      mv.slot = p.slot;
      mv.team = p.team;
      mv.alive = p.alive;
      mv.stunTimer = p.stunTimer;
      mv.roundsWon = p.roundsWon;
      if (p.alive) {
        const t = p.body.translation();
        mv.x = t.x;
        mv.y = t.y;
        mv.z = t.z;
      }
    }

    if (this.config.mode === 'soccer') {
      const res = this.modes.stepSoccer(dt);
      if (res.scoredTeam >= 0) {
        this.emitEvent('goal', -1, res.scoredTeam, this.modes.state.ballX, 1.5, this.modes.state.ballZ, 1.5);
        if (res.matchEnded) {
          this.phase = 'ended';
          this.winnerSlot = this.findLeadSlotForTeam(res.winnerTeam);
        } else {
          this._pendingSoccerReset = true;
        }
      } else if (res.matchEnded) {
        this.phase = 'ended';
        this.winnerSlot = this.findLeadSlotForTeam(res.winnerTeam);
      }
      return;
    }

    if (this.config.mode === 'koth') {
      const res = this.modes.stepKoth(dt, this.map, this._modeViews, count);
      if (res.matchEnded) {
        this.phase = 'ended';
        this.winnerSlot = res.winnerTeam >= 0 ? this.findLeadSlotForTeam(res.winnerTeam) : res.winnerSlot;
      }
      return;
    }

    // Last Stand
    const ls = this.modes.evaluateLastStand(this._modeViews, count);
    if (ls.status === 'none') return;

    if (ls.winnerSlot >= 0) {
      const wp = this.players[ls.winnerSlot];
      if (wp) wp.roundsWon += 1;
      this.emitEvent('round_win', ls.winnerSlot, -1, 0, 1.5, 0, 1);
    } else if (ls.winnerTeam >= 0) {
      this.emitEvent('round_win', this.findLeadSlotForTeam(ls.winnerTeam), ls.winnerTeam, 0, 1.5, 0, 1);
    }

    if (ls.status === 'match_ended') {
      this.phase = 'ended';
      this.winnerSlot = ls.winnerTeam >= 0 ? this.findLeadSlotForTeam(ls.winnerTeam) : ls.winnerSlot;
    } else {
      this._pendingRoundReset = true;
    }
  }

  private findLeadSlotForTeam(team: number): number {
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (p && p.team === team) return p.slot;
    }
    return -1;
  }

  private updateEliminatedPlayer(p: SimPlayer, dt: number, canAct: boolean): void {
    // Respawn in Soccer / KOTH
    if (this.config.mode !== 'last_stand') {
      if (p.respawnTimer > 0) {
        p.respawnTimer = Math.max(0, p.respawnTimer - dt);
        if (p.respawnTimer === 0 && canAct) {
          this.map.getSpawnPoint(p.slot, this.players.length, p.team, this.config.teamMode, this._spawnScratch);
          this.resetSinglePlayer(
            p,
            this._spawnScratch.x,
            this._spawnScratch.y + PLAYER_CENTER_OFFSET + 2.2,
            this._spawnScratch.z,
            this._spawnScratch.yaw,
          );
          p.invulnTimer = 1.2;
          p.grounded = false;
        }
      }
      return;
    }

    // Last Stand spectator throw mechanic
    if (!p.spectating || !canAct) return;
    if (p.specCd > 0) p.specCd = Math.max(0, p.specCd - dt);

    const inp = p.input;
    const triggerNow = Boolean(inp.specThrow || inp.punch || inp.jump);
    const triggerEdge = triggerNow && !p.prevSpecThrow;
    p.prevSpecThrow = triggerNow;

    if (triggerEdge && p.specCd <= 0) {
      const ax = Math.max(-13, Math.min(13, inp.aimX ?? 0));
      const az = Math.max(-13, Math.min(13, inp.aimZ ?? 0));
      if (this.projectiles.spawnSpectatorThrow(p.slot, p.specItem, ax, az, this.map, this._projCallbacks)) {
        p.specCd = SPEC_THROW_COOLDOWN;
        p.specItem = this.projectiles.pickNextItem(p.specItem);
      }
    }
  }

  private updateGroundState(p: SimPlayer, dt: number): void {
    if (p.grabbedBySlot >= 0 || p.climbing) {
      p.grounded = false;
      p.coyoteTimer = 0;
      return;
    }
    const t = p.body.translation();
    const rayStartOffset = 0.05;
    const maxToi = PLAYER_CENTER_OFFSET - rayStartOffset + 0.16;
    let hitGround = false;
    let bestGroundY = -100;

    for (let i = 0; i < RAY_OFFSETS_X.length; i++) {
      this._ray.origin.x = t.x + (RAY_OFFSETS_X[i] ?? 0);
      this._ray.origin.y = t.y - rayStartOffset;
      this._ray.origin.z = t.z + (RAY_OFFSETS_Z[i] ?? 0);
      const hit = this.world.castRay(
        this._ray,
        maxToi,
        true,
        this.rapier.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        p.collider,
      );
      if (hit !== null) {
        hitGround = true;
        const hitY = this._ray.origin.y - hit.timeOfImpact;
        if (hitY > bestGroundY) bestGroundY = hitY;
      }
    }

    if (hitGround) {
      p.groundY = bestGroundY;
    } else {
      // Cast longer ray strictly for shadow height projection
      this._ray.origin.x = t.x;
      this._ray.origin.y = t.y - rayStartOffset;
      this._ray.origin.z = t.z;
      const shadowHit = this.world.castRay(
        this._ray,
        12.0,
        true,
        this.rapier.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        p.collider,
      );
      p.groundY = shadowHit !== null ? this._ray.origin.y - shadowHit.timeOfImpact : -99;
    }

    const vel = p.body.linvel();
    const wasGrounded = p.grounded;
    p.grounded = hitGround && vel.y <= 1.8;
    if (p.grounded) {
      p.coyoteTimer = COYOTE_TIME;
      p.airborneFromJump = false;
      // Transition from Dropkick into belly Slide upon landing!
      if (!wasGrounded && p.action === ActionType.Dropkick) {
        p.action = ActionType.Slide;
        p.actionElapsed = 0;
        p.actionDuration = SLIDE_DURATION;
      }
    } else if (p.coyoteTimer > 0) {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }
  }

  private updateTimers(p: SimPlayer, dt: number): void {
    if (p.punchCd > 0) p.punchCd = Math.max(0, p.punchCd - dt);
    if (p.dropkickCd > 0) p.dropkickCd = Math.max(0, p.dropkickCd - dt);
    if (p.grabCd > 0) p.grabCd = Math.max(0, p.grabCd - dt);
    if (p.headbuttCd > 0) p.headbuttCd = Math.max(0, p.headbuttCd - dt);
    if (p.climbCd > 0) p.climbCd = Math.max(0, p.climbCd - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.knockbackLockTimer > 0) p.knockbackLockTimer = Math.max(0, p.knockbackLockTimer - dt);
    if (p.jumpBufferTimer > 0) p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    if (p.slipTimer > 0) p.slipTimer = Math.max(0, p.slipTimer - dt);

    p.spinVel *= Math.max(0, 1 - 4.2 * dt);

    if (p.stunTimer > 0) {
      p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.stunTimer === 0) {
        if (p.damage >= KO_THRESHOLD) p.damage = 0;
        p.invulnTimer = KO_WAKE_INVULN;
        const t = p.body.translation();
        this.emitEvent('wake', p.slot, -1, t.x, t.y, t.z, 1);
      }
    } else if (p.damage > 0) {
      p.timeSinceHit += dt;
      if (p.timeSinceHit >= DAMAGE_DECAY_DELAY) {
        p.damage = Math.max(0, p.damage - DAMAGE_DECAY_RATE * dt);
      }
    }

    if (p.staminaRegenTimer > 0) {
      p.staminaRegenTimer = Math.max(0, p.staminaRegenTimer - dt);
    } else if (!p.running && p.grabbingSlot < 0 && !p.climbing && p.stamina < STAMINA_MAX) {
      p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);
      if (p.staminaExhausted && p.stamina >= STAMINA_EXHAUST_RECOVER) {
        p.staminaExhausted = false;
      }
    }
  }

  private applyMapHazardsToPlayer(p: SimPlayer, dt: number): void {
    const ms = this.map.state;
    const t = p.body.translation();

    if (ms.mapId === 'ichiban' && ms.gasRadius < 10.2) {
      const dist = Math.hypot(t.x, t.z);
      if (dist > ms.gasRadius) {
        p.damage = Math.min(KO_THRESHOLD, p.damage + 26 * dt);
        p.timeSinceHit = 0;
        if (p.damage >= KO_THRESHOLD && p.stunTimer <= 0) {
          p.stunTimer = KO_DURATION;
          this.emitEvent('ko', -1, p.slot, t.x, t.y + 0.5, t.z, 1);
        }
        if (dist > ms.gasRadius + 2.0) {
          this.eliminatePlayer(p, t.x, t.y, t.z, false);
        }
      }
    } else if (ms.mapId === 'submarine') {
      if (ms.waveProgress > 0 && t.y < 1.15 && !p.climbing) {
        const waveFrontX = ms.waveDirX * (-12.0 + ms.waveProgress * 24.0);
        if (Math.abs(t.x - waveFrontX) < 3.4) {
          const mass = p.body.mass();
          this._vec.x = ms.waveDirX * 15.5 * dt * mass;
          this._vec.y = 2.0 * dt * mass;
          this._vec.z = 0;
          p.body.applyImpulse(this._vec, true);
        }
      }
    } else if (ms.mapId === 'airplane') {
      if (Math.abs(ms.airplaneTiltZ) > 0.005 && p.grounded && !p.climbing) {
        const mass = p.body.mass();
        this._vec.x = -Math.sin(ms.airplaneTiltZ) * 19.5 * dt * mass;
        this._vec.y = 0;
        this._vec.z = 0;
        p.body.applyImpulse(this._vec, true);
      }
      if (Math.abs(ms.windZ) > 0.1 && !p.climbing) {
        const mass = p.body.mass();
        const factor = p.grounded ? 0.85 : 1.25;
        this._vec.x = ms.windX * factor * dt * mass;
        this._vec.y = 0;
        this._vec.z = ms.windZ * factor * dt * mass;
        p.body.applyImpulse(this._vec, true);
      }
    }
  }

  private applyIdleDamping(p: SimPlayer): void {
    const t = p.body.translation();
    this.map.fillSurfaceQuery(t.x, t.y, t.z, this._surf);
    p.body.setLinearDamping(p.grounded ? GROUND_DAMPING * this._surf.frictionScale : AIR_DAMPING);
  }

  private processPlayerInput(p: SimPlayer, dt: number): void {
    const inp = p.input;
    const jumpPressed = inp.jump && !p.prevJump;
    const punchPressed = inp.punch && !p.prevPunch;
    const grabPressed = inp.grab && !p.prevGrab;
    const dropkickPressed = inp.dropkick && !p.prevDropkick;
    const headbuttNow = Boolean(inp.headbutt);
    const headbuttPressed = headbuttNow && !p.prevHeadbutt;

    p.prevJump = inp.jump;
    p.prevPunch = inp.punch;
    p.prevGrab = inp.grab;
    p.prevDropkick = inp.dropkick;
    p.prevHeadbutt = headbuttNow;

    const mashCount =
      (jumpPressed ? 1 : 0) +
      (punchPressed ? 1 : 0) +
      (grabPressed ? 1 : 0) +
      (dropkickPressed ? 1 : 0) +
      (headbuttPressed ? 1 : 0);

    // Grabbed victim: mash to recover or break free
    if (p.grabbedBySlot >= 0) {
      p.running = false;
      if (mashCount > 0) {
        if (p.stunTimer > 0) {
          p.stunTimer = Math.max(0.01, p.stunTimer - KO_MASH_REDUCTION * mashCount);
        } else {
          p.grabResistMashes += mashCount;
          if (p.grabResistMashes >= GRAB_RESIST_MASHES) {
            const holder = this.players[p.grabbedBySlot];
            if (holder) this.releaseGrab(holder, false);
          }
        }
      }
      return;
    }

    // Stunned (KO) or slipped: mash to wake up faster
    if (p.stunTimer > 0) {
      p.running = false;
      const t = p.body.translation();
      this.map.fillSurfaceQuery(t.x, t.y, t.z, this._surf);
      p.body.setLinearDamping(p.grounded ? Math.max(1.5, 4.2 * this._surf.frictionScale) : AIR_DAMPING);
      if (mashCount > 0) {
        p.stunTimer = Math.max(0.01, p.stunTimer - KO_MASH_REDUCTION * mashCount);
      }
      return;
    }

    // Normalize movement vector
    let mx = inp.moveX;
    let mz = inp.moveZ;
    const lenSq = mx * mx + mz * mz;
    let moveMag = 0;
    if (lenSq > 0.0025) {
      moveMag = Math.sqrt(lenSq);
      if (moveMag > 1) {
        mx /= moveMag;
        mz /= moveMag;
        moveMag = 1;
      }
    } else {
      mx = 0;
      mz = 0;
    }

    // Currently clinging to a ledge
    if (p.climbing) {
      p.running = false;
      p.stamina = Math.max(0, p.stamina - LEDGE_STAMINA_DRAIN * dt);
      p.staminaRegenTimer = STAMINA_REGEN_DELAY;
      // Pin to ledge
      this._pos.x = p.ledgeX;
      this._pos.y = p.ledgeY;
      this._pos.z = p.ledgeZ;
      p.body.setTranslation(this._pos, true);
      this._vec.x = 0;
      this._vec.y = 0;
      this._vec.z = 0;
      p.body.setLinvel(this._vec, true);

      const moveDotIn = mx * p.ledgeInX + mz * p.ledgeInZ;
      if (jumpPressed || moveDotIn > 0.55) {
        this.performLedgeClimb(p);
        return;
      }
      if (!inp.grab || p.stamina <= 0) {
        this.releaseLedge(p);
      }
      return;
    }

    const t = p.body.translation();
    this.map.fillSurfaceQuery(t.x, t.y, t.z, this._surf);
    const vel = p.body.linvel();

    // Check ledge grab initiation when falling near an edge while holding Grab
    if (
      !p.grounded &&
      p.climbCd <= 0 &&
      p.grabbingSlot < 0 &&
      this.modes.ballHeldBySlot !== p.slot &&
      inp.grab &&
      vel.y < 1.6 &&
      p.stamina > 8 &&
      this._surf.canLedgeGrab
    ) {
      this.startLedgeGrab(p, t.x, t.z, this._surf);
      return;
    }

    if (jumpPressed) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
    }

    const isSliding = p.action === ActionType.Slide;
    const isDropkicking = p.action === ActionType.Dropkick;
    const isCarrying = p.grabbingSlot >= 0 || this.modes.ballHeldBySlot === p.slot;

    const canSprint =
      inp.run && moveMag > 0.25 && !isCarrying && !isSliding && !p.staminaExhausted && p.stamina > 0;
    p.running = canSprint;
    if (canSprint) {
      p.stamina = Math.max(0, p.stamina - STAMINA_RUN_DRAIN * dt);
      p.staminaRegenTimer = STAMINA_REGEN_DELAY;
      if (p.stamina <= 0) {
        p.staminaExhausted = true;
        p.running = false;
      }
    }

    // Rotate yaw & track yawRate for centrifugal swing throws
    const prevYaw = p.yaw;
    if (moveMag > 0.1 && !isDropkicking && !isSliding) {
      const targetYaw = Math.atan2(mx, mz);
      p.yaw = approachAngle(p.yaw, targetYaw, TURN_SPEED * dt);
    }
    const instYawRate = wrapAngle(p.yaw - prevYaw) / Math.max(0.001, dt);
    p.yawRate = p.yawRate * 0.78 + instYawRate * 0.22;

    // Horizontal movement with surface friction & inertia
    if (p.knockbackLockTimer <= 0 && !isDropkicking && !isSliding) {
      let maxSpeed = p.running ? RUN_SPEED : MOVE_SPEED;
      if (isCarrying) maxSpeed *= CARRY_SPEED_MULT;
      const desiredVx = mx * maxSpeed;
      const desiredVz = mz * maxSpeed;
      const accel = p.grounded ? GROUND_ACCEL * this._surf.frictionScale : AIR_ACCEL;
      const dvx = desiredVx - vel.x;
      const dvz = desiredVz - vel.z;
      const dvLen = Math.hypot(dvx, dvz);
      const maxDv = accel * dt;
      if (dvLen > 0.0001) {
        const scale = dvLen > maxDv ? maxDv / dvLen : 1;
        this._vec.x = vel.x + dvx * scale;
        this._vec.y = vel.y;
        this._vec.z = vel.z + dvz * scale;
        p.body.setLinvel(this._vec, true);
      }
      const stopDamp = GROUND_DAMPING * this._surf.frictionScale;
      p.body.setLinearDamping(p.grounded && moveMag < 0.05 ? stopDamp : AIR_DAMPING);
    } else if (isSliding) {
      p.body.setLinearDamping(SLIDE_DAMPING * this._surf.frictionScale);
    } else {
      p.body.setLinearDamping(p.grounded && !isDropkicking ? 4.0 * this._surf.frictionScale : AIR_DAMPING);
    }

    // Jump (with coyote time + input buffering)
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0 && !isDropkicking && !isSliding) {
      const cur = p.body.linvel();
      this._vec.x = cur.x;
      this._vec.y = isCarrying ? JUMP_VELOCITY * 0.8 : JUMP_VELOCITY;
      this._vec.z = cur.z;
      p.body.setLinvel(this._vec, true);
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.airborneFromJump = true;
      this.emitEvent('jump', p.slot, -1, t.x, t.y - PLAYER_CENTER_OFFSET, t.z, 1);
    }

    // Grab / Throw (player or soccer ball)
    if (grabPressed && !isSliding) {
      if (p.grabbingSlot >= 0) {
        this.performThrow(p);
      } else if (this.modes.ballHeldBySlot === p.slot) {
        this.performBallThrow(p);
      } else if (p.grabCd <= 0 && p.action === ActionType.None) {
        this.tryGrab(p);
      }
    }

    if (isSliding) return;

    // Headbutt (Party Animals close-range stagger)
    if (headbuttPressed && !isCarrying && p.action === ActionType.None && p.headbuttCd <= 0) {
      this.startHeadbutt(p);
      return;
    }

    // Dropkick (dedicated input OR punch while intentionally jumping — locked decision A)
    const wantsDropkick = dropkickPressed || (!p.grounded && p.airborneFromJump && punchPressed);
    if (wantsDropkick && !isCarrying && p.action === ActionType.None && p.dropkickCd <= 0) {
      this.startDropkick(p);
      return;
    }

    // Punch or Running Heavy Punch
    if (punchPressed && !wantsDropkick && !isCarrying && p.action === ActionType.None && p.punchCd <= 0) {
      const horizSpd = Math.hypot(vel.x, vel.z);
      if (p.running && p.grounded && horizSpd >= HEAVY_PUNCH_SPEED_MIN) {
        this.startHeavyPunch(p);
      } else {
        this.startPunch(p);
      }
    }
  }

  private startLedgeGrab(p: SimPlayer, x: number, z: number, surf: SurfaceQueryResult): void {
    p.climbing = true;
    p.grounded = false;
    p.action = ActionType.None;
    p.ledgeX = x;
    p.ledgeY = surf.ledgeY - 0.12;
    p.ledgeZ = z;
    p.ledgeInX = surf.ledgeInX;
    p.ledgeInZ = surf.ledgeInZ;
    p.yaw = Math.atan2(surf.ledgeInX, surf.ledgeInZ);
    p.body.setGravityScale(0, true);
    this._vec.x = 0;
    this._vec.y = 0;
    this._vec.z = 0;
    p.body.setLinvel(this._vec, true);
    this.emitEvent('grab', p.slot, -1, x, p.ledgeY, z, 0.7);
  }

  private releaseLedge(p: SimPlayer): void {
    p.climbing = false;
    p.climbCd = 0.45;
    p.body.setGravityScale(1.0, true);
  }

  private performLedgeClimb(p: SimPlayer): void {
    p.climbing = false;
    p.climbCd = 0.55;
    p.body.setGravityScale(1.0, true);
    p.action = ActionType.Climb;
    p.actionElapsed = 0;
    p.actionDuration = LEDGE_CLIMB_DURATION;
    this._vec.x = p.ledgeInX * LEDGE_CLIMB_IN_VEL;
    this._vec.y = LEDGE_CLIMB_UP_VEL;
    this._vec.z = p.ledgeInZ * LEDGE_CLIMB_IN_VEL;
    p.body.setLinvel(this._vec, true);
    this.emitEvent('climb', p.slot, -1, p.ledgeX, p.ledgeY + 0.4, p.ledgeZ, 1);
  }

  private applySoftAim(p: SimPlayer): void {
    if (!p.isTouch) return;
    const t = p.body.translation();
    let bestAngleDiff = SOFT_AIM_HALF_ANGLE;
    let bestYaw = p.yaw;
    let found = false;

    for (let i = 0; i < this.players.length; i++) {
      const other = this.players[i];
      if (!other || !other.alive || other.slot === p.slot || other.grabbedBySlot >= 0) continue;
      if (this.config.teamMode === 'teams' && other.team === p.team) continue;
      const ot = other.body.translation();
      const dx = ot.x - t.x;
      const dz = ot.z - t.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.05 || dist > SOFT_AIM_RANGE) continue;
      const toYaw = Math.atan2(dx, dz);
      const diff = Math.abs(wrapAngle(toYaw - p.yaw));
      if (diff < bestAngleDiff) {
        bestAngleDiff = diff;
        bestYaw = toYaw;
        found = true;
      }
    }

    if (found) {
      p.yaw = approachAngle(p.yaw, bestYaw, SOFT_AIM_MAX_TURN);
    }
  }

  private spendStamina(p: SimPlayer, amount: number): void {
    p.stamina = Math.max(0, p.stamina - amount);
    p.staminaRegenTimer = STAMINA_REGEN_DELAY;
  }

  private startPunch(p: SimPlayer): void {
    this.applySoftAim(p);
    p.action = ActionType.Punch;
    p.actionElapsed = 0;
    p.actionDuration = PUNCH_DURATION;
    p.hitTargetsMask = 0;
    p.hitBallThisAction = false;
    p.punchCd = PUNCH_COOLDOWN;
    this.spendStamina(p, PUNCH_STAMINA);

    const mass = p.body.mass();
    this._vec.x = Math.sin(p.yaw) * PUNCH_STEP_IMPULSE * mass;
    this._vec.y = 0;
    this._vec.z = Math.cos(p.yaw) * PUNCH_STEP_IMPULSE * mass;
    p.body.applyImpulse(this._vec, true);
  }

  private startHeavyPunch(p: SimPlayer): void {
    this.applySoftAim(p);
    p.action = ActionType.HeavyPunch;
    p.actionElapsed = 0;
    p.actionDuration = HEAVY_PUNCH_DURATION;
    p.hitTargetsMask = 0;
    p.hitBallThisAction = false;
    p.punchCd = HEAVY_PUNCH_COOLDOWN;
    this.spendStamina(p, HEAVY_PUNCH_STAMINA);

    const cur = p.body.linvel();
    this._vec.x = Math.sin(p.yaw) * HEAVY_PUNCH_LUNGE;
    this._vec.y = Math.max(cur.y, 2.4);
    this._vec.z = Math.cos(p.yaw) * HEAVY_PUNCH_LUNGE;
    p.body.setLinvel(this._vec, true);
  }

  private startHeadbutt(p: SimPlayer): void {
    this.applySoftAim(p);
    p.action = ActionType.Headbutt;
    p.actionElapsed = 0;
    p.actionDuration = HEADBUTT_DURATION;
    p.hitTargetsMask = 0;
    p.hitBallThisAction = false;
    p.headbuttCd = HEADBUTT_COOLDOWN;
    this.spendStamina(p, HEADBUTT_STAMINA);

    const cur = p.body.linvel();
    this._vec.x = Math.sin(p.yaw) * HEADBUTT_LUNGE;
    this._vec.y = Math.max(cur.y, 2.8);
    this._vec.z = Math.cos(p.yaw) * HEADBUTT_LUNGE;
    p.body.setLinvel(this._vec, true);
    const t = p.body.translation();
    this.emitEvent('headbutt', p.slot, -1, t.x, t.y + 0.3, t.z, 1);
  }

  private startDropkick(p: SimPlayer): void {
    this.applySoftAim(p);
    p.action = ActionType.Dropkick;
    p.actionElapsed = 0;
    p.actionDuration = DROPKICK_DURATION;
    p.hitTargetsMask = 0;
    p.hitBallThisAction = false;
    p.dropkickCd = DROPKICK_COOLDOWN;
    this.spendStamina(p, DROPKICK_STAMINA);

    const cur = p.body.linvel();
    this._vec.x = Math.sin(p.yaw) * DROPKICK_LUNGE_SPEED;
    this._vec.y = Math.max(cur.y, DROPKICK_UP_VEL);
    this._vec.z = Math.cos(p.yaw) * DROPKICK_LUNGE_SPEED;
    p.body.setLinvel(this._vec, true);
    p.grounded = false;
  }

  private updateAction(p: SimPlayer, dt: number): void {
    if (p.action === ActionType.None) return;
    p.actionElapsed += dt;

    if (p.action === ActionType.Punch) {
      if (p.actionElapsed >= PUNCH_WINDUP && p.actionElapsed <= PUNCH_WINDUP + PUNCH_ACTIVE_TIME) {
        this.checkMeleeHit(p, PUNCH_RANGE, PUNCH_HIT_RADIUS, PUNCH_DAMAGE, PUNCH_KNOCKBACK, PUNCH_UP_IMPULSE, 'hit');
      }
    } else if (p.action === ActionType.HeavyPunch) {
      if (p.actionElapsed >= HEAVY_PUNCH_WINDUP && p.actionElapsed <= HEAVY_PUNCH_WINDUP + HEAVY_PUNCH_ACTIVE_TIME) {
        this.checkMeleeHit(
          p,
          HEAVY_PUNCH_RANGE,
          HEAVY_PUNCH_HIT_RADIUS,
          HEAVY_PUNCH_DAMAGE,
          HEAVY_PUNCH_KNOCKBACK,
          HEAVY_PUNCH_UP_IMPULSE,
          'heavy_hit',
        );
      }
    } else if (p.action === ActionType.Headbutt) {
      if (p.actionElapsed >= HEADBUTT_WINDUP && p.actionElapsed <= HEADBUTT_WINDUP + HEADBUTT_ACTIVE_TIME) {
        this.checkMeleeHit(
          p,
          HEADBUTT_RANGE,
          HEADBUTT_HIT_RADIUS,
          HEADBUTT_DAMAGE,
          HEADBUTT_KNOCKBACK,
          HEADBUTT_UP_IMPULSE,
          'heavy_hit',
        );
      }
    } else if (p.action === ActionType.Dropkick) {
      if (p.actionElapsed >= DROPKICK_WINDUP && p.actionElapsed <= DROPKICK_WINDUP + DROPKICK_ACTIVE_TIME) {
        this.checkMeleeHit(
          p,
          DROPKICK_RANGE,
          DROPKICK_HIT_RADIUS,
          DROPKICK_DAMAGE,
          DROPKICK_KNOCKBACK,
          DROPKICK_UP_IMPULSE,
          'heavy_hit',
        );
      }
    }

    if (p.actionElapsed >= p.actionDuration) {
      p.action = ActionType.None;
      p.actionElapsed = 0;
      p.actionDuration = 0;
      p.hitTargetsMask = 0;
      p.hitBallThisAction = false;
    }
  }

  private checkMeleeHit(
    attacker: SimPlayer,
    range: number,
    hitRadius: number,
    damage: number,
    knockback: number,
    upImpulse: number,
    evType: 'hit' | 'heavy_hit',
  ): void {
    const at = attacker.body.translation();
    const fx = Math.sin(attacker.yaw);
    const fz = Math.cos(attacker.yaw);
    const cx = at.x + fx * (range * 0.65);
    const cy = at.y;
    const cz = at.z + fz * (range * 0.65);
    const maxDistSq = (hitRadius + PLAYER_RADIUS) * (hitRadius + PLAYER_RADIUS);

    // Check soccer ball hit!
    if (this.modes.ballBody && !attacker.hitBallThisAction) {
      const bt = this.modes.ballBody.translation();
      const dx = bt.x - cx;
      const dy = bt.y - cy;
      const dz = bt.z - cz;
      const ballDist = hitRadius + BALL_RADIUS + 0.25;
      if (Math.abs(dy) < 2.0 && dx * dx + dz * dz <= ballDist * ballDist) {
        attacker.hitBallThisAction = true;
        const kickSpeed = evType === 'heavy_hit' ? 20.5 : 14.5;
        const kickUp = evType === 'heavy_hit' ? 6.2 : 3.8;
        this.modes.kickBall(fx, fz, kickSpeed, kickUp);
        this.emitEvent(evType, attacker.slot, -1, bt.x, bt.y, bt.z, evType === 'heavy_hit' ? 1.3 : 0.9);
      }
    }

    for (let i = 0; i < this.players.length; i++) {
      const target = this.players[i];
      if (!target || !target.alive || target.slot === attacker.slot) continue;
      if ((attacker.hitTargetsMask & (1 << target.slot)) !== 0) continue;
      if (target.invulnTimer > 0) continue;
      if (this.config.teamMode === 'teams' && target.team === attacker.team) continue;

      const tt = target.body.translation();
      const dx = tt.x - cx;
      const dy = tt.y - cy;
      const dz = tt.z - cz;
      if (Math.abs(dy) > 1.35) continue;
      if (dx * dx + dz * dz > maxDistSq) continue;

      attacker.hitTargetsMask |= 1 << target.slot;
      this.applyHit(attacker, target, fx, fz, damage, knockback, upImpulse, tt.x, tt.y, tt.z, evType);
    }
  }

  private applyHit(
    attacker: SimPlayer,
    target: SimPlayer,
    fx: number,
    fz: number,
    damage: number,
    knockback: number,
    upImpulse: number,
    hx: number,
    hy: number,
    hz: number,
    evType: 'hit' | 'heavy_hit' = 'hit',
  ): void {
    this.applyExternalHit(attacker.slot, target, fx, fz, damage, knockback, upImpulse, 0, hx, hy, hz, evType);
  }

  private applyExternalHit(
    actorSlot: number,
    target: SimPlayer,
    fx: number,
    fz: number,
    damage: number,
    knockback: number,
    upImpulse: number,
    extraStun: number,
    hx: number,
    hy: number,
    hz: number,
    evType: 'hit' | 'heavy_hit',
  ): void {
    if (target.climbing) this.releaseLedge(target);
    if (target.grabbingSlot >= 0) this.releaseGrab(target, false);
    if (this.modes.ballHeldBySlot === target.slot) this.modes.releaseBall(false);
    if (target.grabbedBySlot >= 0) {
      const holder = this.players[target.grabbedBySlot];
      if (holder) this.releaseGrab(holder, false);
    }

    const wasStunned = target.stunTimer > 0;
    if (!wasStunned) {
      target.damage = Math.min(KO_THRESHOLD, target.damage + damage);
      target.timeSinceHit = 0;
    }

    const kbScale = wasStunned ? 1.2 : 1.0 + (target.damage / KO_THRESHOLD) * 0.35;
    const mass = target.body.mass();
    this._vec.x = fx * knockback * kbScale * mass;
    this._vec.y = upImpulse * mass;
    this._vec.z = fz * knockback * kbScale * mass;
    target.body.applyImpulse(this._vec, true);
    target.knockbackLockTimer = KNOCKBACK_LOCK_TIME;
    target.action = ActionType.Hit;
    target.actionElapsed = 0;
    target.actionDuration = 0.2;
    target.hitDirX = fx;
    target.hitDirZ = fz;
    target.spinVel = (evType === 'heavy_hit' ? 11.0 : 6.0) * (fx >= 0 ? 1 : -1);

    this.emitEvent(evType, actorSlot, target.slot, hx, hy + 0.2, hz, kbScale);

    if (extraStun > 0 && target.stunTimer < extraStun) {
      target.stunTimer = extraStun;
    }

    if (!wasStunned && target.damage >= KO_THRESHOLD) {
      target.stunTimer = KO_DURATION;
      this.emitEvent('ko', actorSlot, target.slot, hx, hy + 0.5, hz, 1.3);
    }
  }

  private triggerSlip(actorSlot: number, target: SimPlayer, x: number, y: number, z: number): void {
    if (target.climbing) this.releaseLedge(target);
    if (target.grabbingSlot >= 0) this.releaseGrab(target, false);
    if (this.modes.ballHeldBySlot === target.slot) this.modes.releaseBall(false);

    const fx = Math.sin(target.yaw);
    const fz = Math.cos(target.yaw);
    this._vec.x = fx * SLIP_SLIDE_SPEED;
    this._vec.y = 4.6;
    this._vec.z = fz * SLIP_SLIDE_SPEED;
    target.body.setLinvel(this._vec, true);
    target.stunTimer = Math.max(target.stunTimer, SLIP_STUN_DURATION);
    target.slipTimer = SLIP_STUN_DURATION;
    target.action = ActionType.Slip;
    target.actionElapsed = 0;
    target.actionDuration = SLIP_STUN_DURATION;
    target.hitDirX = -fx;
    target.hitDirZ = -fz;
    target.spinVel = 12.5;
    this.emitEvent('slip', actorSlot, target.slot, x, y + 0.2, z, 1);
  }

  private tryGrab(holder: SimPlayer): void {
    this.applySoftAim(holder);
    const ht = holder.body.translation();
    const fx = Math.sin(holder.yaw);
    const fz = Math.cos(holder.yaw);

    // Check soccer ball grab first if in front
    if (this.modes.ballBody && this.modes.ballHeldBySlot < 0) {
      const bt = this.modes.ballBody.translation();
      const dx = bt.x - ht.x;
      const dz = bt.z - ht.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= GRAB_RANGE + BALL_RADIUS * 0.65 && Math.abs(bt.y - ht.y) < 1.6) {
        const dot = dist > 0.05 ? (dx * fx + dz * fz) / dist : 1;
        if (dot >= GRAB_CONE_COS - 0.15) {
          holder.grabCd = GRAB_COOLDOWN;
          holder.action = ActionType.Grab;
          holder.actionElapsed = 0;
          holder.actionDuration = 0.15;
          this.modes.grabBall(holder.slot);
          this.emitEvent('grab', holder.slot, -1, bt.x, bt.y, bt.z, 1);
          return;
        }
      }
    }

    let bestSlot = -1;
    let bestScore = Infinity;

    for (let i = 0; i < this.players.length; i++) {
      const target = this.players[i];
      if (!target || !target.alive || target.slot === holder.slot) continue;
      if (target.grabbedBySlot >= 0) continue;
      if (this.config.teamMode === 'teams' && target.team === holder.team) continue;
      const tt = target.body.translation();
      const dx = tt.x - ht.x;
      const dy = tt.y - ht.y;
      const dz = tt.z - ht.z;
      if (Math.abs(dy) > 1.35) continue;
      const dist = Math.hypot(dx, dz);
      if (dist > GRAB_RANGE) continue;
      if (dist > 0.05) {
        const dot = (dx * fx + dz * fz) / dist;
        if (dot < GRAB_CONE_COS) continue;
      }
      const score = dist - (target.stunTimer > 0 ? 0.5 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestSlot = target.slot;
      }
    }

    holder.grabCd = GRAB_COOLDOWN;
    if (bestSlot < 0) return;

    const victim = this.players[bestSlot];
    if (!victim) return;
    if (victim.climbing) this.releaseLedge(victim);
    if (victim.grabbingSlot >= 0) this.releaseGrab(victim, false);
    if (this.modes.ballHeldBySlot === victim.slot) this.modes.releaseBall(false);

    holder.grabbingSlot = victim.slot;
    holder.grabHoldTimer = 0;
    holder.action = ActionType.Grab;
    holder.actionElapsed = 0;
    holder.actionDuration = 0.15;

    victim.grabbedBySlot = holder.slot;
    victim.grabResistMashes = 0;
    victim.action = ActionType.None;
    victim.body.setGravityScale(0, true);
    victim.collider.setSensor(true);

    this.syncHeldVictimPosition(holder);
    const vt = victim.body.translation();
    this.emitEvent('grab', holder.slot, victim.slot, vt.x, vt.y, vt.z, 1);
  }

  private updateGrabHold(holder: SimPlayer, dt: number): void {
    const victim = this.players[holder.grabbingSlot];
    if (!victim || !victim.alive || holder.stunTimer > 0) {
      this.releaseGrab(holder, false);
      return;
    }
    holder.grabHoldTimer += dt;
    holder.stamina = Math.max(0, holder.stamina - GRAB_STAMINA_DRAIN * dt);
    holder.staminaRegenTimer = STAMINA_REGEN_DELAY;

    if (holder.grabHoldTimer >= GRAB_MAX_HOLD || holder.stamina <= 0) {
      this.releaseGrab(holder, false);
      return;
    }
    this.syncHeldVictimPosition(holder);
  }

  private syncHeldVictimPosition(holder: SimPlayer): void {
    const victim = this.players[holder.grabbingSlot];
    if (!victim) return;
    const ht = holder.body.translation();
    const hv = holder.body.linvel();
    this._pos.x = ht.x + Math.sin(holder.yaw) * GRAB_HOLD_DIST;
    this._pos.y = ht.y + GRAB_HOLD_Y;
    this._pos.z = ht.z + Math.cos(holder.yaw) * GRAB_HOLD_DIST;
    victim.body.setTranslation(this._pos, true);
    this._vec.x = hv.x;
    this._vec.y = hv.y;
    this._vec.z = hv.z;
    victim.body.setLinvel(this._vec, true);
  }

  private performBallThrow(holder: SimPlayer): void {
    this.spendStamina(holder, THROW_STAMINA);
    holder.action = ActionType.Throw;
    holder.actionElapsed = 0;
    holder.actionDuration = THROW_DURATION;
    holder.grabCd = GRAB_COOLDOWN;

    const fx = Math.sin(holder.yaw);
    const fz = Math.cos(holder.yaw);
    const hv = holder.body.linvel();
    const swingBonus = 1 + Math.min(THROW_SWING_MAX_BONUS, Math.abs(holder.yawRate) * 0.045 + Math.hypot(hv.x, hv.z) * 0.025);
    this.modes.releaseBall(true, fx, fz, 17.5 * swingBonus, 6.8);
    const t = holder.body.translation();
    this.emitEvent('throw', holder.slot, -1, t.x, t.y + 0.5, t.z, swingBonus);
  }

  private performThrow(holder: SimPlayer): void {
    const victim = this.players[holder.grabbingSlot];
    if (!victim) {
      holder.grabbingSlot = -1;
      return;
    }
    this.spendStamina(holder, THROW_STAMINA);
    holder.action = ActionType.Throw;
    holder.actionElapsed = 0;
    holder.actionDuration = THROW_DURATION;
    holder.grabCd = GRAB_COOLDOWN;

    this.releaseGrab(holder, true);

    const fx = Math.sin(holder.yaw);
    const fz = Math.cos(holder.yaw);
    const hv = holder.body.linvel();
    const swingBonus =
      1 + Math.min(THROW_SWING_MAX_BONUS, Math.abs(holder.yawRate) * 0.045 + Math.hypot(hv.x, hv.z) * 0.025);

    this._vec.x = fx * THROW_SPEED * swingBonus;
    this._vec.y = THROW_UP_SPEED * (1 + (swingBonus - 1) * 0.45);
    this._vec.z = fz * THROW_SPEED * swingBonus;
    victim.body.setLinvel(this._vec, true);
    victim.knockbackLockTimer = 0.36;
    victim.hitDirX = fx;
    victim.hitDirZ = fz;
    victim.spinVel = 11.5 * (holder.yawRate >= 0 ? 1 : -1);

    const vt = victim.body.translation();
    this.emitEvent('throw', holder.slot, victim.slot, vt.x, vt.y, vt.z, swingBonus);
  }

  private releaseGrab(holder: SimPlayer, isThrow: boolean): void {
    const victimSlot = holder.grabbingSlot;
    holder.grabbingSlot = -1;
    holder.grabHoldTimer = 0;
    const victim = this.players[victimSlot];
    if (!victim) return;
    victim.grabbedBySlot = -1;
    victim.grabResistMashes = 0;
    victim.body.setGravityScale(1.0, true);
    victim.collider.setSensor(false);
    if (!isThrow) {
      const fx = Math.sin(holder.yaw);
      const fz = Math.cos(holder.yaw);
      this._vec.x = fx * 2.5;
      this._vec.y = 2.0;
      this._vec.z = fz * 2.5;
      victim.body.setLinvel(this._vec, true);
      holder.grabCd = GRAB_COOLDOWN;
    }
  }

  private eliminatePlayer(p: SimPlayer, x: number, y: number, z: number, splash: boolean): void {
    if (p.climbing) this.releaseLedge(p);
    if (p.grabbingSlot >= 0) this.releaseGrab(p, false);
    if (this.modes.ballHeldBySlot === p.slot) this.modes.releaseBall(false);
    if (p.grabbedBySlot >= 0) {
      const holder = this.players[p.grabbedBySlot];
      if (holder) this.releaseGrab(holder, false);
    }
    p.alive = false;
    p.grounded = false;
    p.running = false;
    p.body.setEnabled(false);

    if (this.config.mode === 'last_stand') {
      p.spectating = true;
      p.specCd = 1.2;
      p.prevSpecThrow = false;
    } else {
      p.spectating = false;
      p.respawnTimer = RESPAWN_DELAY;
    }

    this.emitEvent(splash ? 'splash' : 'ringout', p.slot, -1, x, y, z, 1);
  }

  syncSnapshot(): RoomSnapshot {
    const count = this.players.length;
    this.snapshot.tick = this.tick;
    this.snapshot.timeMs = this.timeMs;
    this.snapshot.phase = this.phase;
    this.snapshot.winnerSlot = this.winnerSlot;
    this.snapshot.playerCount = count;
    this.snapshot.eventCount = this._eventCount;
    this.snapshot.mapState = this.map.state;
    this.snapshot.modeState = this.modes.state;
    this.snapshot.projectileCount = this.projectiles.activeCount;
    this.snapshot.projectiles = this.projectiles.snapshots;

    for (let i = 0; i < count; i++) {
      const p = this.players[i];
      const sp = this.snapshot.players[i];
      if (!p || !sp) continue;
      const t = p.body.translation();
      const v = p.body.linvel();

      sp.slot = p.slot;
      sp.characterIndex = p.characterIndex;
      sp.x = t.x;
      sp.y = t.y;
      sp.z = t.z;
      sp.vx = v.x;
      sp.vy = v.y;
      sp.vz = v.z;
      sp.yaw = p.yaw;

      let flags = 0;
      if (p.grounded) flags |= PlayerFlag.Grounded;
      if (p.running) flags |= PlayerFlag.Running;
      if (p.grabbingSlot >= 0 || this.modes.ballHeldBySlot === p.slot) flags |= PlayerFlag.Grabbing;
      if (p.grabbedBySlot >= 0) flags |= PlayerFlag.Grabbed;
      if (p.stunTimer > 0) flags |= PlayerFlag.Stunned;
      if (p.alive) flags |= PlayerFlag.Alive;
      if (p.isBot) flags |= PlayerFlag.IsBot;
      if (p.isTouch) flags |= PlayerFlag.IsTouch;
      if (p.invulnTimer > 0) flags |= PlayerFlag.Invuln;
      if (p.team === 1) flags |= PlayerFlag.TeamB;
      if (p.climbing) flags |= PlayerFlag.Climbing;
      if (p.slipTimer > 0) flags |= PlayerFlag.Slipping;
      if (p.action === ActionType.Slide) flags |= PlayerFlag.Sliding;
      if (p.spectating) flags |= PlayerFlag.Spectating;
      sp.flags = flags;

      sp.action = p.action;
      sp.actionProgress = p.actionDuration > 0 ? Math.min(1, p.actionElapsed / p.actionDuration) : 0;
      sp.stamina = p.stamina;
      sp.damage = p.damage;
      sp.stunRemaining = p.stunTimer;
      sp.grabbedSlot = p.grabbingSlot;
      sp.punchCd = p.punchCd;
      sp.dropkickCd = p.dropkickCd;
      sp.grabCd = p.grabCd;
      sp.headbuttCd = p.headbuttCd;
      sp.team = p.team;
      sp.groundY = p.groundY;
      sp.hitDirX = p.hitDirX;
      sp.hitDirZ = p.hitDirZ;
      sp.spinVel = p.spinVel;
      sp.respawnTimer = p.respawnTimer;
      sp.specCd = p.specCd;
      sp.specItem = p.specItem;
      sp.roundsWon = p.roundsWon;
      sp.grabbingBall = this.modes.ballHeldBySlot === p.slot;
    }

    return this.snapshot;
  }
}
