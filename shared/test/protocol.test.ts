import { describe, expect, it } from 'vitest';
import {
  ActionType,
  PlayerFlag,
  createEmptyInput,
  createEmptyPlayerSnapshot,
  decodeInput,
  decodeSnapshot,
  encodeInput,
  encodeSnapshot,
  type RoomSnapshot,
} from '../src/index.js';

describe('Binary quantized protocol', () => {
  it('round-trips InputState accurately', () => {
    const src = createEmptyInput();
    src.moveX = 0.75;
    src.moveZ = -0.5;
    src.jump = true;
    src.dropkick = true;
    src.isTouch = true;
    src.seq = 4219;

    const buf = encodeInput(src);
    const dst = createEmptyInput();
    expect(decodeInput(buf, dst)).toBe(true);
    expect(dst.moveX).toBeCloseTo(0.75, 1);
    expect(dst.moveZ).toBeCloseTo(-0.5, 1);
    expect(dst.jump).toBe(true);
    expect(dst.dropkick).toBe(true);
    expect(dst.isTouch).toBe(true);
    expect(dst.punch).toBe(false);
    expect(dst.seq).toBe(4219);
  });

  it('round-trips RoomSnapshot within quantization precision', () => {
    const p0 = createEmptyPlayerSnapshot(0);
    p0.characterIndex = 2;
    p0.x = 3.45;
    p0.y = 1.23;
    p0.z = -7.89;
    p0.vx = -4.12;
    p0.vy = 6.78;
    p0.vz = 9.01;
    p0.yaw = 2.345;
    p0.flags = PlayerFlag.Alive | PlayerFlag.Grounded | PlayerFlag.Grabbing;
    p0.action = ActionType.Punch;
    p0.actionProgress = 0.5;
    p0.stamina = 77;
    p0.damage = 52;
    p0.grabbedSlot = 3;

    const snap: RoomSnapshot = {
      tick: 1200,
      timeMs: 20000,
      phase: 'playing',
      winnerSlot: -1,
      playerCount: 1,
      players: [p0],
      eventCount: 0,
      events: [],
    };

    const { buffer, byteLength } = encodeSnapshot(snap);
    expect(byteLength).toBe(12 + 22);

    const out: RoomSnapshot = {
      tick: 0,
      timeMs: 0,
      phase: 'lobby',
      winnerSlot: 0,
      playerCount: 0,
      players: [],
      eventCount: 0,
      events: [],
    };
    expect(decodeSnapshot(buffer.slice(0, byteLength), out)).toBe(true);
    expect(out.tick).toBe(1200);
    expect(out.phase).toBe('playing');
    expect(out.winnerSlot).toBe(-1);
    expect(out.playerCount).toBe(1);

    const rp = out.players[0]!;
    expect(rp.slot).toBe(0);
    expect(rp.characterIndex).toBe(2);
    expect(rp.x).toBeCloseTo(3.45, 2);
    expect(rp.y).toBeCloseTo(1.23, 2);
    expect(rp.z).toBeCloseTo(-7.89, 2);
    expect(rp.vx).toBeCloseTo(-4.12, 2);
    expect(rp.yaw).toBeCloseTo(2.345, 3);
    expect(rp.flags).toBe(p0.flags);
    expect(rp.action).toBe(ActionType.Punch);
    expect(rp.stamina).toBe(77);
    expect(rp.damage).toBe(52);
    expect(rp.grabbedSlot).toBe(3);
  });
});
