import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  ARENA_RADIUS,
  ActionType,
  BrawlerSimulation,
  HEADBUTT_DAMAGE,
  HEAVY_PUNCH_DAMAGE,
  KOTH_WIN_SCORE,
  PLAYER_CENTER_OFFSET,
  PlayerFlag,
  RING_OUT_Y,
  RoomEngine,
  SIM_DT,
  SOCCER_FIELD_HALF_X,
  createEmptyInput,
  initRapier,
  type MatchConfig,
  type RapierModule,
} from '../src/index.js';

let rapier: RapierModule;
const activeSims: BrawlerSimulation[] = [];

function makeSim(count = 2, cfg?: Partial<MatchConfig>): BrawlerSimulation {
  const sim = new BrawlerSimulation(rapier, cfg);
  const chars = ['dog', 'cat', 'duck', 'bear'] as const;
  for (let i = 0; i < count; i++) {
    const team = cfg?.teamMode === 'teams' || cfg?.mode === 'soccer' ? i % 2 : 0;
    sim.addPlayer(chars[i % 4] ?? 'dog', false, team);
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

describe('Expanded Party Animals Physics, Maps, Modes & Spectator Mechanics', () => {
  it('executes headbutt and running heavy punch with expected damage & knockback', () => {
    const sim = makeSim(2);
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0);
    sim.teleportPlayer(1, 0, PLAYER_CENTER_OFFSET + 0.02, 1.3, Math.PI);
    stepN(sim, 6);

    const inp = createEmptyInput();
    inp.headbutt = true;
    sim.setInput(0, inp);
    stepN(sim, 1);
    expect(sim.players[0]!.action).toBe(ActionType.Headbutt);
    inp.headbutt = false;
    sim.setInput(0, inp);
    stepN(sim, 16);
    expect(sim.players[1]!.damage).toBeCloseTo(HEADBUTT_DAMAGE, 1);

    // Running heavy punch
    const sim2 = makeSim(2);
    sim2.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, -4.0, 0);
    sim2.teleportPlayer(1, 0, PLAYER_CENTER_OFFSET + 0.02, 0.9, Math.PI);
    const runInp = createEmptyInput();
    runInp.moveZ = 1;
    runInp.run = true;
    sim2.setInput(0, runInp);
    stepN(sim2, 26); // Build sprint velocity
    runInp.punch = true;
    sim2.setInput(0, runInp);
    stepN(sim2, 1);
    expect(sim2.players[0]!.action).toBe(ActionType.HeavyPunch);
    runInp.punch = false;
    sim2.setInput(0, runInp);
    stepN(sim2, 16);
    expect(sim2.players[1]!.damage).toBeCloseTo(HEAVY_PUNCH_DAMAGE, 1);
  });

  it('transitions dropkick into belly slide upon landing', () => {
    const sim = makeSim(1);
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0);
    stepN(sim, 6);

    const inp = createEmptyInput();
    inp.dropkick = true;
    sim.setInput(0, inp);
    stepN(sim, 1);
    expect(sim.players[0]!.action).toBe(ActionType.Dropkick);
    inp.dropkick = false;
    sim.setInput(0, inp);

    let sawSlide = false;
    for (let i = 0; i < 45; i++) {
      sim.step(SIM_DT);
      if (sim.players[0]!.action === ActionType.Slide) {
        sawSlide = true;
        break;
      }
    }
    expect(sawSlide).toBe(true);
  });

  it('supports ledge grab and climb recovery at arena edge', () => {
    const sim = makeSim(1);
    // Position just outside the circular arena edge, descending
    sim.teleportPlayer(0, ARENA_RADIUS + 0.3, 0.1, 0, Math.PI);
    const inp = createEmptyInput();
    inp.grab = true;
    sim.setInput(0, inp);
    stepN(sim, 5);

    expect(sim.players[0]!.climbing).toBe(true);
    expect((sim.snapshot.players[0]!.flags & PlayerFlag.Climbing) !== 0).toBe(true);

    // Climb back up with jump
    inp.jump = true;
    sim.setInput(0, inp);
    stepN(sim, 2);
    expect(sim.players[0]!.climbing).toBe(false);
    expect(sim.players[0]!.action).toBe(ActionType.Climb);
    expect(sim.players[0]!.body.linvel().y).toBeGreaterThan(5.0);
  });

  it('runs all 5 maps with active environmental hazards', () => {
    // 1. Ichiban toxic gas shrinks
    const s1 = makeSim(2, { mapId: 'ichiban' });
    stepN(s1, 60 * 20); // 20 seconds (gas shrinks from 11.5m starting at 14s)
    expect(s1.map.state.gasRadius).toBeLessThan(ARENA_RADIUS);

    // 2. Icebreaker outer tiles crack and collapse
    const s2 = makeSim(2, { mapId: 'icebreaker' });
    stepN(s2, 60 * 14);
    expect(s2.map.state.iceFallenMask).toBeGreaterThan(0);

    // 3. Submarine water level rises & wave sweeps
    const s3 = makeSim(2, { mapId: 'submarine' });
    stepN(s3, 60 * 14);
    expect(s3.map.state.waterLevel).toBeGreaterThan(-5.0);

    // 4. Airplane tilts wing and applies slope acceleration
    const s4 = makeSim(2, { mapId: 'airplane' });
    stepN(s4, 60 * 7);
    expect(Math.abs(s4.map.state.airplaneTiltZ)).toBeGreaterThan(0.02);

    // 5. Stadium spawns soccer ball
    const s5 = makeSim(4, { mode: 'soccer', mapId: 'stadium', teamMode: 'teams' });
    expect(s5.modes.ballBody).not.toBeNull();
    expect(s5.snapshot.modeState?.ballActive).toBe(true);
  });

  it('handles Last Stand BO3 multi-round flow cleanly', () => {
    const sim = makeSim(2, { mode: 'last_stand', roundsToWin: 2 });
    sim.teleportPlayer(1, 0, RING_OUT_Y - 1, 14, 0);
    stepN(sim, 2);

    // Round 1 won by slot 0, match continues to round 2
    expect(sim.phase).toBe('playing');
    expect(sim.players[0]!.roundsWon).toBe(1);

    // Advance past round banner into Round 2
    stepN(sim, 60 * 3);
    expect(sim.modes.state.roundIndex).toBe(2);
    expect(sim.players[1]!.alive).toBe(true);

    // Win Round 2 -> match ends
    sim.teleportPlayer(1, 0, RING_OUT_Y - 1, 14, 0);
    stepN(sim, 2);
    expect(sim.phase).toBe('ended');
    expect(sim.winnerSlot).toBe(0);
  });

  it('scores a goal in Party Soccer and advances team score', () => {
    const sim = makeSim(4, { mode: 'soccer', mapId: 'stadium', teamMode: 'teams' });
    expect(sim.modes.ballBody).not.toBeNull();
    // Place ball right into Team 1 (+X) goal so Blue (Team 0) scores
    sim.modes.ballBody!.setTranslation({ x: SOCCER_FIELD_HALF_X + 1.0, y: 1.2, z: 0 }, true);
    stepN(sim, 2);
    expect(sim.modes.state.teamScores[0]).toBe(1);
    expect(sim.modes.state.goalFlashTeam).toBe(0);
  });

  it('accumulates score in King of the Hill and wins at 100%', () => {
    const sim = makeSim(2, { mode: 'koth', mapId: 'ichiban', teamMode: 'ffa' });
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0);
    sim.teleportPlayer(1, 6.5, PLAYER_CENTER_OFFSET + 0.02, 0, Math.PI);
    stepN(sim, 60 * 2);
    expect(sim.modes.state.kothOwner).toBe(0);
    expect(sim.modes.state.kothScores[0]).toBeGreaterThan(20);

    sim.modes.state.kothScores[0] = KOTH_WIN_SCORE - 1;
    stepN(sim, 15);
    expect(sim.phase).toBe('ended');
    expect(sim.winnerSlot).toBe(0);
  });

  it('enables spectator throw after elimination (banana slip & bomb blast)', () => {
    const sim = makeSim(3, { mode: 'last_stand', roundsToWin: 1 });
    sim.teleportPlayer(0, 0, PLAYER_CENTER_OFFSET + 0.02, 0, 0);
    sim.teleportPlayer(1, 4.0, PLAYER_CENTER_OFFSET + 0.02, 0, Math.PI);
    // Eliminate slot 2 -> becomes spectator!
    sim.teleportPlayer(2, 0, RING_OUT_Y - 1, 15, 0);
    stepN(sim, 2);
    expect(sim.players[2]!.alive).toBe(false);
    expect(sim.players[2]!.spectating).toBe(true);

    // Wait initial spectator cooldown and throw a banana onto (0, 0)
    sim.players[2]!.specCd = 0;
    sim.players[2]!.specItem = 'banana';
    const specInp = createEmptyInput();
    specInp.aimX = 0;
    specInp.aimZ = 0;
    specInp.specThrow = true;
    sim.setInput(2, specInp);
    stepN(sim, 1);
    expect(sim.projectiles.activeCount).toBe(1);

    // Release button and let banana land and trip player 0!
    specInp.specThrow = false;
    sim.setInput(2, specInp);
    let slipped = false;
    for (let i = 0; i < 80; i++) {
      sim.step(SIM_DT);
      if (sim.players[0]!.slipTimer > 0) {
        slipped = true;
        break;
      }
    }
    expect(slipped).toBe(true);
  });

  it('RoomEngine configures 6-player team matches and steps all bots cleanly', () => {
    const room = new RoomEngine(rapier);
    room.configureMatch(
      { mode: 'soccer', mapId: 'stadium', teamMode: 'teams', totalPlayers: 6 },
      'cat',
      true,
    );
    expect(room.playersMeta).toHaveLength(6);
    expect(room.sim.config.mapId).toBe('stadium');
    for (let i = 0; i < 60; i++) {
      room.step(SIM_DT);
    }
    expect(room.sim.tick).toBeGreaterThanOrEqual(59);
    room.dispose();
  });
});
