import {
  BALL_RADIUS,
  KOTH_MOVE_INTERVAL,
  KOTH_SCORE_RATE,
  KOTH_WIN_SCORE,
  KOTH_ZONE_RADIUS,
  MAX_PLAYERS,
  ROUND_BANNER_DURATION,
  SOCCER_FIELD_HALF_X,
  SOCCER_GOAL_HALF_WIDTH,
  SOCCER_MATCH_TIME,
  SOCCER_WIN_SCORE,
} from '../constants.js';
import { createEmptyModeState } from '../protocol.js';
import type { GameMode, ModeRuntimeSnapshot, TeamMode } from '../types.js';
import type { ArenaMapController } from './maps.js';
import type { RapierModule } from './rapierLoader.js';
import type { Collider, RigidBody, World } from '@dimforge/rapier3d-compat';

export interface ModePlayerView {
  slot: number;
  team: number;
  alive: boolean;
  stunTimer: number;
  roundsWon: number;
  x: number;
  y: number;
  z: number;
}

export class MatchModeController {
  readonly state: ModeRuntimeSnapshot;
  ballBody: RigidBody | null = null;
  ballCollider: Collider | null = null;
  ballHeldBySlot = -1;

  private readonly _rapier: RapierModule;
  private readonly _world: World;
  private _kothMoveTimer = KOTH_MOVE_INTERVAL;
  private _kothIdx = 0;
  private readonly _vec = { x: 0, y: 0, z: 0 };

  constructor(rapier: RapierModule, world: World) {
    this._rapier = rapier;
    this._world = world;
    this.state = createEmptyModeState('last_stand', 'ffa', 1);
  }

  configure(mode: GameMode, teamMode: TeamMode, roundsToWin: number): void {
    this.removeBall();
    const s = this.state;
    s.mode = mode;
    s.teamMode = mode === 'soccer' ? 'teams' : teamMode;
    s.roundsToWin = Math.max(1, roundsToWin);
    this.resetMatchState();
    if (mode === 'soccer') {
      this.createBall();
    }
  }

  resetMatchState(): void {
    const s = this.state;
    s.roundIndex = 1;
    s.roundTimer = s.mode === 'soccer' ? SOCCER_MATCH_TIME : 0;
    s.roundBannerTimer = 0;
    s.roundWinnerLabel = '';
    s.teamScores[0] = 0;
    s.teamScores[1] = 0;
    s.kothX = 0;
    s.kothZ = 0;
    s.kothRadius = KOTH_ZONE_RADIUS;
    s.kothOwner = -1;
    for (let i = 0; i < MAX_PLAYERS; i++) {
      s.kothScores[i] = 0;
    }
    s.goalFlashTeam = -1;
    s.goalFlashTimer = 0;
    s.winnerTeam = -1;
    this._kothMoveTimer = KOTH_MOVE_INTERVAL;
    this._kothIdx = 0;
    this.ballHeldBySlot = -1;
    if (s.mode === 'soccer') {
      this.resetBall();
    }
  }

  private createBall(): void {
    const bodyDesc = this._rapier.RigidBodyDesc.dynamic()
      .setTranslation(0, BALL_RADIUS + 0.4, 0)
      .setLinearDamping(0.55)
      .setAngularDamping(0.6)
      .setCanSleep(false)
      .setCcdEnabled(true);
    this.ballBody = this._world.createRigidBody(bodyDesc);
    const colDesc = this._rapier.ColliderDesc.ball(BALL_RADIUS)
      .setFriction(0.45)
      .setRestitution(0.78)
      .setDensity(0.45);
    this.ballCollider = this._world.createCollider(colDesc, this.ballBody);
    this.state.ballActive = true;
    this.syncBall();
  }

  removeBall(): void {
    if (this.ballBody) {
      this._world.removeRigidBody(this.ballBody);
      this.ballBody = null;
      this.ballCollider = null;
    }
    this.ballHeldBySlot = -1;
    this.state.ballActive = false;
  }

  resetBall(): void {
    this.ballHeldBySlot = -1;
    if (!this.ballBody || !this.ballCollider) return;
    this.ballBody.setGravityScale(1.0, true);
    this.ballCollider.setSensor(false);
    this._vec.x = 0;
    this._vec.y = BALL_RADIUS + 1.2;
    this._vec.z = 0;
    this.ballBody.setTranslation(this._vec, true);
    this._vec.x = 0;
    this._vec.y = 0;
    this._vec.z = 0;
    this.ballBody.setLinvel(this._vec, true);
    this.ballBody.setAngvel(this._vec, true);
    this.syncBall();
  }

  kickBall(dirX: number, dirZ: number, speed: number, upSpeed: number): void {
    if (!this.ballBody) return;
    if (this.ballHeldBySlot >= 0) {
      this.releaseBall(false);
    }
    const cur = this.ballBody.linvel();
    this._vec.x = cur.x * 0.25 + dirX * speed;
    this._vec.y = Math.max(cur.y * 0.2, upSpeed);
    this._vec.z = cur.z * 0.25 + dirZ * speed;
    this.ballBody.setLinvel(this._vec, true);
  }

  grabBall(slot: number): void {
    if (!this.ballBody || !this.ballCollider) return;
    this.ballHeldBySlot = slot;
    this.ballBody.setGravityScale(0, true);
    this.ballCollider.setSensor(true);
  }

  syncHeldBall(hx: number, hy: number, hz: number, yaw: number, vx: number, vy: number, vz: number): void {
    if (!this.ballBody || this.ballHeldBySlot < 0) return;
    this._vec.x = hx + Math.sin(yaw) * 1.15;
    this._vec.y = hy + 0.55;
    this._vec.z = hz + Math.cos(yaw) * 1.15;
    this.ballBody.setTranslation(this._vec, true);
    this._vec.x = vx;
    this._vec.y = vy;
    this._vec.z = vz;
    this.ballBody.setLinvel(this._vec, true);
  }

  releaseBall(isThrow: boolean, dirX = 0, dirZ = 0, throwSpeed = 16, upSpeed = 6.5): void {
    if (!this.ballBody || !this.ballCollider) return;
    this.ballHeldBySlot = -1;
    this.ballBody.setGravityScale(1.0, true);
    this.ballCollider.setSensor(false);
    if (isThrow) {
      this._vec.x = dirX * throwSpeed;
      this._vec.y = upSpeed;
      this._vec.z = dirZ * throwSpeed;
      this.ballBody.setLinvel(this._vec, true);
    }
  }

  syncBall(): void {
    const s = this.state;
    if (!this.ballBody) {
      s.ballActive = false;
      return;
    }
    const t = this.ballBody.translation();
    const v = this.ballBody.linvel();
    s.ballActive = true;
    s.ballX = t.x;
    s.ballY = t.y;
    s.ballZ = t.z;
    s.ballVx = v.x;
    s.ballVy = v.y;
    s.ballVz = v.z;
  }

  /** Returns scoring team (0 = Blue scored into +X goal, 1 = Red scored into -X goal) or -1. */
  stepSoccer(dt: number): { scoredTeam: number; matchEnded: boolean; winnerTeam: number } {
    const s = this.state;
    this.syncBall();

    if (s.goalFlashTimer > 0) {
      s.goalFlashTimer = Math.max(0, s.goalFlashTimer - dt);
      if (s.goalFlashTimer === 0) s.goalFlashTeam = -1;
    }

    if (s.roundTimer > 0) {
      s.roundTimer = Math.max(0, s.roundTimer - dt);
      if (s.roundTimer === 0 && s.teamScores[0] !== s.teamScores[1]) {
        s.winnerTeam = s.teamScores[0] > s.teamScores[1] ? 0 : 1;
        return { scoredTeam: -1, matchEnded: true, winnerTeam: s.winnerTeam };
      }
    }

    if (!this.ballBody) return { scoredTeam: -1, matchEnded: false, winnerTeam: -1 };
    const t = this.ballBody.translation();

    // Prevent ball flying off stadium
    if (t.y < -4.0 || Math.abs(t.x) > SOCCER_FIELD_HALF_X + 4.0 || Math.abs(t.z) > 12.0) {
      this.resetBall();
      return { scoredTeam: -1, matchEnded: false, winnerTeam: -1 };
    }

    if (Math.abs(t.z) < SOCCER_GOAL_HALF_WIDTH) {
      if (t.x > SOCCER_FIELD_HALF_X + 0.55) {
        // Blue (Team 0, left) scores into right (+X) goal
        s.teamScores[0] += 1;
        s.goalFlashTeam = 0;
        s.goalFlashTimer = 2.0;
        s.roundBannerTimer = 2.0;
        s.roundWinnerLabel = '블루 팀 골!!';
        const ended = s.teamScores[0] >= SOCCER_WIN_SCORE || s.roundTimer <= 0;
        if (ended) s.winnerTeam = 0;
        return { scoredTeam: 0, matchEnded: ended, winnerTeam: ended ? 0 : -1 };
      }
      if (t.x < -(SOCCER_FIELD_HALF_X + 0.55)) {
        // Red (Team 1, right) scores into left (-X) goal
        s.teamScores[1] += 1;
        s.goalFlashTeam = 1;
        s.goalFlashTimer = 2.0;
        s.roundBannerTimer = 2.0;
        s.roundWinnerLabel = '레드 팀 골!!';
        const ended = s.teamScores[1] >= SOCCER_WIN_SCORE || s.roundTimer <= 0;
        if (ended) s.winnerTeam = 1;
        return { scoredTeam: 1, matchEnded: ended, winnerTeam: ended ? 1 : -1 };
      }
    }

    return { scoredTeam: -1, matchEnded: false, winnerTeam: -1 };
  }

  stepKoth(
    dt: number,
    map: ArenaMapController,
    players: readonly ModePlayerView[],
    count: number,
  ): { matchEnded: boolean; winnerSlot: number; winnerTeam: number } {
    const s = this.state;
    s.roundTimer += dt;
    this._kothMoveTimer -= dt;
    if (this._kothMoveTimer <= 0) {
      this._kothMoveTimer = KOTH_MOVE_INTERVAL;
      const cands = map.getKothCandidates();
      if (cands.length > 0) {
        this._kothIdx = (this._kothIdx + 1) % cands.length;
        const c = cands[this._kothIdx]!;
        s.kothX = c.x;
        s.kothZ = c.z;
      }
    }

    const rSq = s.kothRadius * s.kothRadius;
    if (s.teamMode === 'teams') {
      let hasA = false;
      let hasB = false;
      for (let i = 0; i < count; i++) {
        const p = players[i];
        if (!p || !p.alive || p.stunTimer > 0) continue;
        const dx = p.x - s.kothX;
        const dz = p.z - s.kothZ;
        if (dx * dx + dz * dz <= rSq) {
          if (p.team === 0) hasA = true;
          else hasB = true;
        }
      }
      if (hasA && !hasB) {
        s.kothOwner = 0;
        s.teamScores[0] = Math.min(KOTH_WIN_SCORE, s.teamScores[0] + KOTH_SCORE_RATE * dt);
        if (s.teamScores[0] >= KOTH_WIN_SCORE) {
          s.winnerTeam = 0;
          return { matchEnded: true, winnerSlot: -1, winnerTeam: 0 };
        }
      } else if (hasB && !hasA) {
        s.kothOwner = 1;
        s.teamScores[1] = Math.min(KOTH_WIN_SCORE, s.teamScores[1] + KOTH_SCORE_RATE * dt);
        if (s.teamScores[1] >= KOTH_WIN_SCORE) {
          s.winnerTeam = 1;
          return { matchEnded: true, winnerSlot: -1, winnerTeam: 1 };
        }
      } else {
        s.kothOwner = -1;
      }
    } else {
      let occupier = -1;
      let insideCount = 0;
      for (let i = 0; i < count; i++) {
        const p = players[i];
        if (!p || !p.alive || p.stunTimer > 0) continue;
        const dx = p.x - s.kothX;
        const dz = p.z - s.kothZ;
        if (dx * dx + dz * dz <= rSq) {
          occupier = p.slot;
          insideCount += 1;
        }
      }
      if (insideCount === 1 && occupier >= 0) {
        s.kothOwner = occupier;
        const next = Math.min(KOTH_WIN_SCORE, (s.kothScores[occupier] ?? 0) + KOTH_SCORE_RATE * dt);
        s.kothScores[occupier] = next;
        if (next >= KOTH_WIN_SCORE) {
          return { matchEnded: true, winnerSlot: occupier, winnerTeam: -1 };
        }
      } else {
        s.kothOwner = -1;
      }
    }

    return { matchEnded: false, winnerSlot: -1, winnerTeam: -1 };
  }

  /** Evaluates Last Stand round end. Returns 'none' | 'next_round' | 'match_ended'. */
  evaluateLastStand(
    players: readonly ModePlayerView[],
    count: number,
  ): { status: 'none' | 'round_over' | 'match_ended'; winnerSlot: number; winnerTeam: number } {
    if (count < 2) return { status: 'none', winnerSlot: -1, winnerTeam: -1 };
    const s = this.state;

    if (s.teamMode === 'teams') {
      let aliveA = 0;
      let aliveB = 0;
      for (let i = 0; i < count; i++) {
        const p = players[i];
        if (!p || !p.alive) continue;
        if (p.team === 0) aliveA += 1;
        else aliveB += 1;
      }
      if (aliveA > 0 && aliveB > 0) return { status: 'none', winnerSlot: -1, winnerTeam: -1 };

      const winTeam: 0 | 1 | -1 = aliveA > 0 ? 0 : aliveB > 0 ? 1 : -1;
      if (winTeam === 0 || winTeam === 1) {
        s.teamScores[winTeam] += 1;
        s.roundWinnerLabel = winTeam === 0 ? '블루 팀 라운드 승리!' : '레드 팀 라운드 승리!';
        if (s.teamScores[winTeam] >= s.roundsToWin) {
          s.winnerTeam = winTeam;
          return { status: 'match_ended', winnerSlot: -1, winnerTeam: winTeam };
        }
      } else {
        s.roundWinnerLabel = '무승부 라운드!';
      }
      s.roundBannerTimer = ROUND_BANNER_DURATION;
      return { status: 'round_over', winnerSlot: -1, winnerTeam: winTeam };
    }

    let aliveCount = 0;
    let lastAlive = -1;
    for (let i = 0; i < count; i++) {
      const p = players[i];
      if (!p || !p.alive) continue;
      aliveCount += 1;
      lastAlive = p.slot;
    }
    if (aliveCount > 1) return { status: 'none', winnerSlot: -1, winnerTeam: -1 };

    if (aliveCount === 1 && lastAlive >= 0) {
      const p = players[lastAlive];
      const nextWins = (p?.roundsWon ?? 0) + 1;
      s.roundWinnerLabel = `라운드 ${s.roundIndex} 승리!`;
      if (nextWins >= s.roundsToWin) {
        return { status: 'match_ended', winnerSlot: lastAlive, winnerTeam: -1 };
      }
      s.roundBannerTimer = ROUND_BANNER_DURATION;
      return { status: 'round_over', winnerSlot: lastAlive, winnerTeam: -1 };
    }

    // Simultaneous KO draw
    if (s.roundsToWin <= 1) {
      return { status: 'match_ended', winnerSlot: -1, winnerTeam: -1 };
    }
    s.roundWinnerLabel = '동시 링아웃! 무승부';
    s.roundBannerTimer = ROUND_BANNER_DURATION;
    return { status: 'round_over', winnerSlot: -1, winnerTeam: -1 };
  }
}
