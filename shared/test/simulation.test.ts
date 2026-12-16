import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  ActionType,
  BrawlerSimulation,
  DROPKICK_DAMAGE,
  KO_THRESHOLD,
  PLAYER_CENTER_OFFSET,
  PUNCH_DAMAGE,
  PlayerFlag,
  RING_OUT_Y,
  RoomEngine,
  SIM_DT,
  STAMINA_MAX,
  createEmptyInput,
  initRapier,
  type RapierModule,
} from '../src/index.js';

let rapier: RapierModule;
const activeSims: BrawlerSimulation[] = [];

function makeSim(count = 2): BrawlerSimulation {
  const sim = new BrawlerSimulation(rapier);
  const chars = ['dog', 'cat', 'duck', 'bear'] as const;
  for (let i = 0; i < count; i++) {
    sim.addPlayer(chars[i % 4] ?? 'dog', false);
  }
  sim.resetMatch('playing');
  activeSims.push(sim);
  return sim;
}

function stepN(sim: BrawlerSimulation, ticks: number): void {
  for (let i = 0; i < ticks; i++) sim.step(SIM_DT);
}

beforeAll(async () => {
  rapier = await initRapier();
});

afterEach(() => {
  while (activeSims.length > 0) {
    activeSims.pop()?.dispose();
  }
});

describe('BrawlerSimulation core physics & combat', () => {
  it('moves, jumps, and consumes stamina when sprinting', () => {
    const sim = makeSim(1);
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.05, 0, 0);
    stepN(sim, 10);

    const inp = createEmptyInput();
    inp.moveZ = 1;
    inp.run = true;
    sim.setInput(0, inp);
    stepN(sim, 45);

    const p0 = sim.players[0]!;
    expect(p0.body.translation().z).toBeGreaterThan(2.5);
    expect(p0.stamina).toBeLessThan(STAMINA_MAX - 10);

    inp.jump = true;
    sim.setInput(0, inp);
    stepN(sim, 8);
    expect(p0.body.translation().y).toBeGreaterThan(PLAYER_CENTER_OFFSET + 0.4);
  });

  it('punches reliably right after match reset without accidentally dropkicking', () => {
    const sim = makeSim(2);
    sim.resetMatch('playing');
    const inp = createEmptyInput();
    inp.punch = true;
    sim.setInput(0, inp);
    stepN(sim, 1);
    expect(sim.players[0]!.action).toBe(ActionType.Punch);
    expect(sim.snapshot.players[0]!.punchCd).toBeGreaterThan(0.35);
    expect(sim.snapshot.players[0]!.dropkickCd).toBe(0);
  });

  it('punches when popped airborne without jumping (does not hijack into dropkick)', () => {
    const sim = makeSim(1);
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.5, 0, 0);
    stepN(sim, 8);
    expect(sim.players[0]!.grounded).toBe(false);
    const inp = createEmptyInput();
    inp.punch = true;
    sim.setInput(0, inp);
    stepN(sim, 1);
    expect(sim.players[0]!.action).toBe(ActionType.Punch);
    expect(sim.snapshot.players[0]!.punchCd).toBeGreaterThan(0.35);
  });

  it('lands punch with damage, knockback, and hits only once per swing', () => {
    const sim = makeSim(2);
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0); // facing +Z
    sim.teleportPlayer(1, 0, PLAYER_CENTER_OFFSET + 0.02, 1.35, Math.PI);
    stepN(sim, 6);

    const inp = createEmptyInput();
    inp.punch = true;
    sim.setInput(0, inp);
    stepN(sim, 1);
    inp.punch = false;
    sim.setInput(0, inp);
    stepN(sim, 14);

    const victim = sim.players[1]!;
    expect(victim.damage).toBeCloseTo(PUNCH_DAMAGE, 1);
    expect(victim.body.translation().z).toBeGreaterThan(2.0);
  });

  it('triggers dropkick on dedicated button AND when pressing punch while airborne', () => {
    const sim = makeSim(2);
    sim.teleportPlayer(0, -2, PLAYER_CENTER_OFFSET + 0.02, 0, 0);
    sim.teleportPlayer(1, -2, PLAYER_CENTER_OFFSET + 0.02, 1.5, Math.PI);
    stepN(sim, 6);

    // 1. Dedicated dropkick
    const inp0 = createEmptyInput();
    inp0.dropkick = true;
    sim.setInput(0, inp0);
    stepN(sim, 1);
    expect(sim.players[0]!.action).toBe(ActionType.Dropkick);
    inp0.dropkick = false;
    sim.setInput(0, inp0);
    stepN(sim, 15);
    expect(sim.players[1]!.damage).toBeCloseTo(DROPKICK_DAMAGE, 1);

    // 2. Airborne punch -> dropkick (locked decision A)
    const sim2 = makeSim(1);
    sim2.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0);
    stepN(sim2, 6);
    const inp = createEmptyInput();
    inp.jump = true;
    sim2.setInput(0, inp);
    stepN(sim2, 4);
    expect(sim2.players[0]!.grounded).toBe(false);
    inp.jump = false;
    inp.punch = true;
    sim2.setInput(0, inp);
    stepN(sim2, 1);
    expect(sim2.players[0]!.action).toBe(ActionType.Dropkick);
  });

  it('stuns (KO) at threshold and mashing speeds up recovery', () => {
    const simIdle = makeSim(2);
    const simMash = makeSim(2);

    for (const sim of [simIdle, simMash]) {
      sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0);
      sim.teleportPlayer(1, 0, PLAYER_CENTER_OFFSET + 0.02, 1.25, Math.PI);
      sim.players[1]!.damage = KO_THRESHOLD - 5;
      stepN(sim, 4);
      const inp = createEmptyInput();
      inp.punch = true;
      sim.setInput(0, inp);
      stepN(sim, 1);
      inp.punch = false;
      sim.setInput(0, inp);
      stepN(sim, 8);
      expect(sim.players[1]!.stunTimer).toBeGreaterThan(2.0);
    }

    // Mash 6 times on simMash
    const mashInp = createEmptyInput();
    for (let i = 0; i < 6; i++) {
      mashInp.jump = true;
      simMash.setInput(1, mashInp);
      stepN(simMash, 1);
      mashInp.jump = false;
      simMash.setInput(1, mashInp);
      stepN(simMash, 1);
      stepN(simIdle, 2);
    }

    expect(simMash.players[1]!.stunTimer).toBeLessThan(simIdle.players[1]!.stunTimer - 1.2);
  });

  it('grabs, lifts, and throws an opponent', () => {
    const sim = makeSim(2);
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0); // facing +Z
    sim.teleportPlayer(1, 0, PLAYER_CENTER_OFFSET + 0.02, 1.3, Math.PI);
    sim.players[1]!.stunTimer = 2.5;
    stepN(sim, 4);

    const inp = createEmptyInput();
    inp.grab = true;
    sim.setInput(0, inp);
    stepN(sim, 1);
    inp.grab = false;
    sim.setInput(0, inp);
    stepN(sim, 3);

    expect(sim.players[0]!.grabbingSlot).toBe(1);
    expect(sim.players[1]!.grabbedBySlot).toBe(0);
    expect(sim.players[1]!.body.translation().y).toBeGreaterThan(sim.players[0]!.body.translation().y + 0.25);

    const snap = sim.snapshot;
    expect((snap.players[0]!.flags & PlayerFlag.Grabbing) !== 0).toBe(true);
    expect((snap.players[1]!.flags & PlayerFlag.Grabbed) !== 0).toBe(true);

    // Wait cooldown then throw
    stepN(sim, 2);
    inp.grab = true;
    sim.setInput(0, inp);
    stepN(sim, 1);
    inp.grab = false;
    sim.setInput(0, inp);

    expect(sim.players[0]!.grabbingSlot).toBe(-1);
    expect(sim.players[1]!.grabbedBySlot).toBe(-1);
    expect(sim.players[1]!.body.linvel().z).toBeGreaterThan(10.0);
  });

  it('applies soft aim assist only for mobile touch input', () => {
    const simPc = makeSim(2);
    const simTouch = makeSim(2);
    const targetAngle = (24 * Math.PI) / 180;
    const tx = Math.sin(targetAngle) * 1.6;
    const tz = Math.cos(targetAngle) * 1.6;

    for (const [sim, isTouch] of [
      [simPc, false],
      [simTouch, true],
    ] as const) {
      sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0);
      sim.teleportPlayer(1, tx, PLAYER_CENTER_OFFSET + 0.02, tz, Math.PI);
      stepN(sim, 4);
      const inp = createEmptyInput();
      inp.isTouch = isTouch;
      inp.punch = true;
      sim.setInput(0, inp);
      stepN(sim, 1);
    }

    expect(Math.abs(simPc.players[0]!.yaw)).toBeLessThan(0.01);
    expect(simTouch.players[0]!.yaw).toBeGreaterThan(0.3);
  });

  it('eliminates player on ring-out and ends the match with the last survivor', () => {
    const sim = makeSim(2);
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.05, 0, 0);
    sim.teleportPlayer(1, 0, RING_OUT_Y - 1.0, 15, 0);
    sim.step(SIM_DT);

    expect(sim.players[1]!.alive).toBe(false);
    expect(sim.phase).toBe('ended');
    expect(sim.winnerSlot).toBe(0);
  });

  it('RoomEngine supports all 6 characters and picks distinct bots in solo mode', () => {
    const room = new RoomEngine(rapier);
    for (const chosen of ['dog', 'cat', 'duck', 'bear', 'frog', 'rabbit'] as const) {
      room.configureSoloMatch(chosen, 3, true);
      expect(room.playersMeta).toHaveLength(4);
      const uniqueChars = new Set(room.playersMeta.map((m) => m.characterId));
      expect(uniqueChars.size).toBe(4);
      expect(room.playersMeta[0]!.characterId).toBe(chosen);
    }

    for (let i = 0; i < 60; i++) {
      room.step(SIM_DT);
    }
    expect(room.sim.tick).toBeGreaterThanOrEqual(59);
    room.dispose();
  });
});
