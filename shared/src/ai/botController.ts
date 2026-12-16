import { GRAB_RANGE, MAX_PLAYERS, SOCCER_FIELD_HALF_X } from '../constants.js';
import type { BrawlerSimulation, SimPlayer } from '../physics/simulation.js';
import { createEmptyInput, type InputState } from '../types.js';

interface BotMemory {
  input: InputState;
  mashTick: number;
  attackDelay: number;
  dropkickDelay: number;
  headbuttDelay: number;
  specDelay: number;
  strafeSign: number;
  strafeTimer: number;
  seed: number;
}

function nextRand(mem: BotMemory): number {
  mem.seed = (mem.seed * 1664525 + 1013904223) >>> 0;
  return mem.seed / 4294967296;
}

export class BotController {
  private readonly _memories: BotMemory[] = [];
  private readonly _safeCenter = { x: 0, z: 0 };

  constructor() {
    for (let i = 0; i < MAX_PLAYERS; i++) {
      this._memories.push({
        input: createEmptyInput(),
        mashTick: 0,
        attackDelay: 0.25 + i * 0.1,
        dropkickDelay: 2.0 + i * 0.7,
        headbuttDelay: 1.5 + i * 0.5,
        specDelay: 2.5 + i * 0.9,
        strafeSign: i % 2 === 0 ? 1 : -1,
        strafeTimer: 1.5,
        seed: 1337 + i * 97,
      });
    }
  }

  update(sim: BrawlerSimulation, dt: number): void {
    if (sim.phase !== 'playing') return;
    const count = sim.players.length;

    for (let i = 0; i < count; i++) {
      const bot = sim.players[i];
      const mem = this._memories[i];
      if (!bot || !mem || !bot.isBot) continue;

      if (!bot.alive) {
        this.computeSpectatorBotInput(sim, bot, mem, dt);
      } else {
        this.computeBotInput(sim, bot, mem, dt);
      }
      sim.setInput(bot.slot, mem.input);
    }
  }

  private computeSpectatorBotInput(
    sim: BrawlerSimulation,
    bot: SimPlayer,
    mem: BotMemory,
    dt: number,
  ): void {
    const inp = mem.input;
    inp.moveX = 0;
    inp.moveZ = 0;
    inp.jump = false;
    inp.run = false;
    inp.punch = false;
    inp.grab = false;
    inp.dropkick = false;
    inp.headbutt = false;
    inp.specThrow = false;
    inp.seq += 1;

    if (!bot.spectating || !sim.config.botSpectatorThrow) return;
    mem.specDelay -= dt;
    if (mem.specDelay > 0 || bot.specCd > 0) return;

    // Pick a random alive opponent to harass
    let target: SimPlayer | null = null;
    const count = sim.players.length;
    const start = Math.floor(nextRand(mem) * count);
    for (let k = 0; k < count; k++) {
      const cand = sim.players[(start + k) % count];
      if (!cand || !cand.alive) continue;
      if (sim.config.teamMode === 'teams' && cand.team === bot.team) continue;
      target = cand;
      break;
    }
    if (!target) return;

    const tt = target.body.translation();
    inp.aimX = tt.x + (nextRand(mem) - 0.5) * 2.2;
    inp.aimZ = tt.z + (nextRand(mem) - 0.5) * 2.2;
    inp.specThrow = true;
    mem.specDelay = 4.6 + nextRand(mem) * 3.4;
  }

  private computeBotInput(
    sim: BrawlerSimulation,
    bot: SimPlayer,
    mem: BotMemory,
    dt: number,
  ): void {
    const inp = mem.input;
    inp.moveX = 0;
    inp.moveZ = 0;
    inp.jump = false;
    inp.run = false;
    inp.punch = false;
    inp.grab = false;
    inp.dropkick = false;
    inp.headbutt = false;
    inp.specThrow = false;
    inp.isTouch = false;
    inp.seq += 1;

    if (mem.attackDelay > 0) mem.attackDelay -= dt;
    if (mem.dropkickDelay > 0) mem.dropkickDelay -= dt;
    if (mem.headbuttDelay > 0) mem.headbuttDelay -= dt;
    mem.strafeTimer -= dt;
    if (mem.strafeTimer <= 0) {
      mem.strafeSign = nextRand(mem) > 0.5 ? 1 : -1;
      mem.strafeTimer = 1.2 + nextRand(mem) * 1.4;
    }

    // 1. Stunned or grabbed: mash periodically to recover
    if (bot.stunTimer > 0 || bot.grabbedBySlot >= 0) {
      mem.mashTick += 1;
      if (mem.mashTick % 12 === 0) inp.jump = true;
      return;
    }

    // 1.5 Clinging to ledge: climb right back up!
    if (bot.climbing) {
      inp.grab = true;
      inp.jump = true;
      inp.moveX = bot.ledgeInX;
      inp.moveZ = bot.ledgeInZ;
      return;
    }

    const bt = bot.body.translation();

    // Mode-specific Soccer AI
    if (sim.config.mode === 'soccer') {
      this.computeSoccerAI(sim, bot, mem, bt.x, bt.y, bt.z);
      return;
    }

    // 2. Carrying someone: haul toward nearest edge and throw them out
    if (bot.grabbingSlot >= 0) {
      sim.map.getSafeCenter(this._safeCenter);
      const ox = bt.x - this._safeCenter.x;
      const oz = bt.z - this._safeCenter.z;
      const d = Math.hypot(ox, oz);
      const outX = d > 0.1 ? ox / d : 1;
      const outZ = d > 0.1 ? oz / d : 0;

      if (sim.map.isSafePoint(bt.x + outX * 2.1, bt.z + outZ * 2.1, 1.0)) {
        inp.moveX = outX;
        inp.moveZ = outZ;
      } else {
        const fx = Math.sin(bot.yaw);
        const fz = Math.cos(bot.yaw);
        if (fx * outX + fz * outZ > 0.62) {
          inp.grab = true;
        } else {
          inp.moveX = outX * 0.45;
          inp.moveZ = outZ * 0.45;
        }
      }
      return;
    }

    // 3. Edge & hazard self-preservation
    if (!sim.map.isSafePoint(bt.x, bt.z, 1.75)) {
      sim.map.getSafeCenter(this._safeCenter);
      const dx = this._safeCenter.x - bt.x;
      const dz = this._safeCenter.z - bt.z;
      const d = Math.hypot(dx, dz) || 1;
      inp.moveX = dx / d;
      inp.moveZ = dz / d;
      inp.run = bot.stamina > 20;
      if (!bot.grounded && bt.y < 0.7) {
        inp.grab = true; // Attempt ledge grab!
        if (bt.y > -0.2) inp.jump = true;
      }
      return;
    }

    // 3.5 Submarine flood: jump up onto conning tower
    if (sim.map.mapId === 'submarine' && sim.map.state.waterLevel > -0.5 && bt.y < 1.2) {
      const dx = 0 - bt.x;
      const dz = 0 - bt.z;
      const d = Math.hypot(dx, dz) || 1;
      inp.moveX = dx / d;
      inp.moveZ = dz / d;
      inp.run = bot.stamina > 25;
      if (Math.abs(bt.x) < 4.5 && Math.abs(bt.x) > 2.2) inp.jump = true;
      return;
    }

    // 3.8 KOTH priority: move toward capture zone if far from it
    if (sim.config.mode === 'koth') {
      const ms = sim.modes.state;
      const zx = ms.kothX - bt.x;
      const zz = ms.kothZ - bt.z;
      const zDist = Math.hypot(zx, zz);
      if (zDist > ms.kothRadius * 0.92) {
        inp.moveX = zx / zDist;
        inp.moveZ = zz / zDist;
        inp.run = zDist > 4.2 && bot.stamina > 35;
        // Still allow opportunistic attacks if enemy is right in front
        const nearby = this.findTarget(sim, bot, bt.x, bt.z, 2.0);
        if (nearby && mem.attackDelay <= 0 && bot.punchCd <= 0) {
          inp.punch = true;
          mem.attackDelay = 0.45 + nextRand(mem) * 0.3;
        }
        return;
      }
    }

    // 4. Pick combat target
    const target = this.findTarget(sim, bot, bt.x, bt.z, Infinity);
    if (!target) return;

    const tt = target.body.translation();
    const dx = tt.x - bt.x;
    const dz = tt.z - bt.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.01) return;
    const nx = dx / dist;
    const nz = dz / dist;

    // 5. Move toward target with slight strafe
    if (dist > 1.25) {
      const strafeWeight = dist < 3.6 && target.stunTimer <= 0 ? 0.28 * mem.strafeSign : 0;
      inp.moveX = nx - nz * strafeWeight;
      inp.moveZ = nz + nx * strafeWeight;
      inp.run = dist > 3.8 && bot.stamina > 40;
    } else {
      inp.moveX = nx * 0.25;
      inp.moveZ = nz * 0.25;
    }

    // 6. Combat decisions
    if (target.stunTimer > 0 && dist <= GRAB_RANGE + 0.15 && bot.grabCd <= 0) {
      inp.grab = true;
      return;
    }

    if (
      target.stunTimer <= 0 &&
      dist >= 2.5 &&
      dist <= 4.1 &&
      sim.map.isSafePoint(bt.x + nx * 3.0, bt.z + nz * 3.0, 1.5) &&
      mem.dropkickDelay <= 0 &&
      bot.dropkickCd <= 0 &&
      bot.stamina >= 30
    ) {
      inp.dropkick = true;
      mem.dropkickDelay = 2.6 + nextRand(mem) * 2.2;
      return;
    }

    if (
      target.stunTimer <= 0 &&
      dist <= 1.65 &&
      mem.headbuttDelay <= 0 &&
      bot.headbuttCd <= 0 &&
      bot.stamina >= 25
    ) {
      inp.headbutt = true;
      mem.headbuttDelay = 2.4 + nextRand(mem) * 2.0;
      return;
    }

    if (target.stunTimer <= 0 && dist <= 1.75 && mem.attackDelay <= 0 && bot.punchCd <= 0) {
      inp.punch = true;
      mem.attackDelay = 0.42 + nextRand(mem) * 0.32;
    }
  }

  private computeSoccerAI(
    sim: BrawlerSimulation,
    bot: SimPlayer,
    mem: BotMemory,
    bx: number,
    _by: number,
    bz: number,
  ): void {
    const inp = mem.input;
    const ms = sim.modes.state;
    const targetGoalX = bot.team === 0 ? SOCCER_FIELD_HALF_X + 1.5 : -(SOCCER_FIELD_HALF_X + 1.5);

    // If holding the ball, sprint toward opponent goal and throw it in!
    if (sim.modes.ballHeldBySlot === bot.slot) {
      const gx = targetGoalX - bx;
      const gz = 0 - bz;
      const gd = Math.hypot(gx, gz) || 1;
      inp.moveX = gx / gd;
      inp.moveZ = gz / gd;
      if (gd < 9.5) {
        const fx = Math.sin(bot.yaw);
        const fz = Math.cos(bot.yaw);
        if ((fx * gx + fz * gz) / gd > 0.72) {
          inp.grab = true; // Throw ball!
        }
      }
      return;
    }

    // Approach point slightly behind ball relative to opponent goal
    const bToGx = targetGoalX - ms.ballX;
    const bToGz = 0 - ms.ballZ;
    const bToGd = Math.hypot(bToGx, bToGz) || 1;
    const shootDirX = bToGx / bToGd;
    const shootDirZ = bToGz / bToGd;

    const aimX = ms.ballX - shootDirX * 1.1;
    const aimZ = ms.ballZ - shootDirZ * 1.1;
    const dx = aimX - bx;
    const dz = aimZ - bz;
    const distToAim = Math.hypot(dx, dz);
    const distToBall = Math.hypot(ms.ballX - bx, ms.ballZ - bz);

    if (distToBall < 2.2) {
      // Face ball and strike toward goal
      const toBx = ms.ballX - bx;
      const toBz = ms.ballZ - bz;
      const bd = Math.hypot(toBx, toBz) || 1;
      inp.moveX = toBx / bd;
      inp.moveZ = toBz / bd;
      inp.run = bot.stamina > 20;
      const dotGoal = (toBx * shootDirX + toBz * shootDirZ) / bd;
      if (dotGoal > 0.45 && mem.attackDelay <= 0) {
        if (distToBall > 1.55 && bot.dropkickCd <= 0 && mem.dropkickDelay <= 0) {
          inp.dropkick = true;
          mem.dropkickDelay = 2.5 + nextRand(mem) * 2.0;
        } else if (bot.punchCd <= 0) {
          inp.punch = true;
          mem.attackDelay = 0.42 + nextRand(mem) * 0.25;
        }
      }
    } else {
      const inv = 1 / Math.max(0.01, distToAim);
      inp.moveX = dx * inv;
      inp.moveZ = dz * inv;
      inp.run = distToAim > 3.2 && bot.stamina > 30;
    }
  }

  private findTarget(
    sim: BrawlerSimulation,
    bot: SimPlayer,
    bx: number,
    bz: number,
    maxDist: number,
  ): SimPlayer | null {
    let target: SimPlayer | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < sim.players.length; i++) {
      const other = sim.players[i];
      if (!other || !other.alive || other.slot === bot.slot || other.grabbedBySlot >= 0) continue;
      if (sim.config.teamMode === 'teams' && other.team === bot.team) continue;
      const ot = other.body.translation();
      const d = Math.hypot(ot.x - bx, ot.z - bz);
      if (d > maxDist) continue;
      const score = d - (other.stunTimer > 0 ? 4.2 : 0);
      if (score < bestScore) {
        bestScore = score;
        target = other;
      }
    }
    return target;
  }
}
