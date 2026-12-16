import {
  ARENA_RADIUS,
  CHARACTER_IDS,
  KOTH_ZONE_RADIUS,
  MAX_PLAYERS,
  PACKET_HEADER_BYTES,
  PACKET_PLAYER_BYTES,
  POS_SCALE,
  VEL_SCALE,
  YAW_SCALE,
} from './constants.js';
import {
  ActionType,
  InputFlag,
  type ActionTypeValue,
  type GameMode,
  type InputState,
  type MapId,
  type MapRuntimeSnapshot,
  type MatchPhase,
  type ModeRuntimeSnapshot,
  type PlayerSnapshot,
  type ProjectileSnapshot,
  type RoomSnapshot,
  type TeamMode,
} from './types.js';

export const PACKET_TYPE_INPUT = 1;
export const PACKET_TYPE_SNAPSHOT = 2;
export const INPUT_PACKET_BYTES = 10;

const TWO_PI = Math.PI * 2;

function clampInt16(v: number): number {
  const r = Math.round(v);
  if (r > 32767) return 32767;
  if (r < -32768) return -32768;
  return r;
}

function clampInt8(v: number): number {
  const r = Math.round(v);
  if (r > 127) return 127;
  if (r < -128) return -128;
  return r;
}

function clampUint8(v: number): number {
  const r = Math.round(v);
  if (r > 255) return 255;
  if (r < 0) return 0;
  return r;
}

function phaseToByte(phase: MatchPhase): number {
  if (phase === 'playing') return 1;
  if (phase === 'ended') return 2;
  return 0;
}

function byteToPhase(b: number): MatchPhase {
  if (b === 1) return 'playing';
  if (b === 2) return 'ended';
  return 'lobby';
}

export function encodeInput(input: InputState, out?: ArrayBuffer): ArrayBuffer {
  const buf = out && out.byteLength >= INPUT_PACKET_BYTES ? out : new ArrayBuffer(INPUT_PACKET_BYTES);
  const view = new DataView(buf);
  view.setUint8(0, PACKET_TYPE_INPUT);
  let flags = 0;
  if (input.jump) flags |= InputFlag.Jump;
  if (input.run) flags |= InputFlag.Run;
  if (input.punch) flags |= InputFlag.Punch;
  if (input.grab) flags |= InputFlag.Grab;
  if (input.dropkick) flags |= InputFlag.Dropkick;
  if (input.isTouch) flags |= InputFlag.IsTouch;
  if (input.headbutt) flags |= InputFlag.Headbutt;
  if (input.specThrow) flags |= InputFlag.SpecThrow;
  view.setUint8(1, flags);
  view.setInt8(2, clampInt8(input.moveX * 127));
  view.setInt8(3, clampInt8(input.moveZ * 127));
  view.setUint32(4, input.seq >>> 0, true);
  view.setInt8(8, clampInt8(((input.aimX ?? 0) / 16) * 127));
  view.setInt8(9, clampInt8(((input.aimZ ?? 0) / 16) * 127));
  return buf;
}

export function decodeInput(buf: ArrayBuffer, dst: InputState): boolean {
  if (buf.byteLength < INPUT_PACKET_BYTES) return false;
  const view = new DataView(buf);
  if (view.getUint8(0) !== PACKET_TYPE_INPUT) return false;
  const flags = view.getUint8(1);
  dst.jump = (flags & InputFlag.Jump) !== 0;
  dst.run = (flags & InputFlag.Run) !== 0;
  dst.punch = (flags & InputFlag.Punch) !== 0;
  dst.grab = (flags & InputFlag.Grab) !== 0;
  dst.dropkick = (flags & InputFlag.Dropkick) !== 0;
  dst.isTouch = (flags & InputFlag.IsTouch) !== 0;
  dst.headbutt = (flags & InputFlag.Headbutt) !== 0;
  dst.specThrow = (flags & InputFlag.SpecThrow) !== 0;
  dst.moveX = Math.max(-1, Math.min(1, view.getInt8(2) / 127));
  dst.moveZ = Math.max(-1, Math.min(1, view.getInt8(3) / 127));
  dst.seq = view.getUint32(4, true);
  dst.aimX = (view.getInt8(8) / 127) * 16;
  dst.aimZ = (view.getInt8(9) / 127) * 16;
  return true;
}

export function encodeSnapshot(
  snapshot: RoomSnapshot,
  out?: ArrayBuffer,
): { buffer: ArrayBuffer; byteLength: number } {
  const count = snapshot.playerCount;
  const byteLength = PACKET_HEADER_BYTES + count * PACKET_PLAYER_BYTES;
  const buffer = out && out.byteLength >= byteLength ? out : new ArrayBuffer(byteLength);
  const view = new DataView(buffer);

  view.setUint8(0, PACKET_TYPE_SNAPSHOT);
  view.setUint8(1, phaseToByte(snapshot.phase));
  view.setInt8(2, snapshot.winnerSlot);
  view.setUint8(3, count);
  view.setUint32(4, snapshot.tick >>> 0, true);
  view.setUint32(8, Math.round(snapshot.timeMs) >>> 0, true);

  let offset = PACKET_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    const p = snapshot.players[i];
    if (!p) continue;
    const slotChar = ((p.slot & 0x0f) << 4) | (p.characterIndex & 0x0f);
    view.setUint8(offset, slotChar);
    view.setUint8(offset + 1, p.action);
    view.setInt16(offset + 2, clampInt16(p.x * POS_SCALE), true);
    view.setInt16(offset + 4, clampInt16(p.y * POS_SCALE), true);
    view.setInt16(offset + 6, clampInt16(p.z * POS_SCALE), true);
    view.setInt16(offset + 8, clampInt16(p.vx * VEL_SCALE), true);
    view.setInt16(offset + 10, clampInt16(p.vy * VEL_SCALE), true);
    view.setInt16(offset + 12, clampInt16(p.vz * VEL_SCALE), true);
    const normYaw = ((p.yaw % TWO_PI) + TWO_PI) % TWO_PI;
    view.setUint16(offset + 14, Math.round(normYaw * YAW_SCALE) & 0xffff, true);
    view.setUint16(offset + 16, p.flags & 0xffff, true);
    view.setUint8(offset + 18, clampUint8(p.stamina));
    view.setUint8(offset + 19, clampUint8(p.damage));
    view.setInt8(offset + 20, p.grabbedSlot);
    view.setUint8(offset + 21, clampUint8(p.actionProgress * 255));
    offset += PACKET_PLAYER_BYTES;
  }

  return { buffer, byteLength };
}

export function createEmptyPlayerSnapshot(slot: number): PlayerSnapshot {
  return {
    slot,
    characterIndex: slot % CHARACTER_IDS.length,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    flags: 0,
    action: ActionType.None,
    actionProgress: 0,
    stamina: 100,
    damage: 0,
    stunRemaining: 0,
    grabbedSlot: -1,
    punchCd: 0,
    dropkickCd: 0,
    grabCd: 0,
    headbuttCd: 0,
    team: 0,
    groundY: 0,
    hitDirX: 0,
    hitDirZ: 0,
    spinVel: 0,
    respawnTimer: 0,
    specCd: 0,
    specItem: 'fish',
    roundsWon: 0,
    grabbingBall: false,
  };
}

export function createEmptyMapState(mapId: MapId = 'ichiban'): MapRuntimeSnapshot {
  return {
    mapId,
    hazardTimer: 0,
    warningActive: false,
    warningType: '',
    gasRadius: ARENA_RADIUS + 1.5,
    iceFallenMask: 0,
    iceCrackingMask: 0,
    waterLevel: -5.5,
    waveProgress: 0,
    waveDirX: 1,
    airplaneTiltZ: 0,
    windX: 0,
    windZ: 0,
  };
}

export function createEmptyModeState(
  mode: GameMode = 'last_stand',
  teamMode: TeamMode = 'ffa',
  roundsToWin = 1,
): ModeRuntimeSnapshot {
  const kothScores: number[] = [];
  for (let i = 0; i < MAX_PLAYERS; i++) kothScores.push(0);
  return {
    mode,
    teamMode,
    roundIndex: 1,
    roundsToWin,
    roundTimer: 0,
    roundBannerTimer: 0,
    roundWinnerLabel: '',
    teamScores: [0, 0],
    kothX: 0,
    kothZ: 0,
    kothRadius: KOTH_ZONE_RADIUS,
    kothOwner: -1,
    kothScores,
    ballActive: false,
    ballX: 0,
    ballY: 1.5,
    ballZ: 0,
    ballVx: 0,
    ballVy: 0,
    ballVz: 0,
    goalFlashTeam: -1,
    goalFlashTimer: 0,
    winnerTeam: -1,
  };
}

export function createEmptyProjectileSnapshot(id: number): ProjectileSnapshot {
  return {
    id,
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
    fuseRatio: 0,
  };
}

export function decodeSnapshot(buffer: ArrayBuffer, dst: RoomSnapshot): boolean {
  if (buffer.byteLength < PACKET_HEADER_BYTES) return false;
  const view = new DataView(buffer);
  if (view.getUint8(0) !== PACKET_TYPE_SNAPSHOT) return false;
  dst.phase = byteToPhase(view.getUint8(1));
  dst.winnerSlot = view.getInt8(2);
  const count = view.getUint8(3);
  if (buffer.byteLength < PACKET_HEADER_BYTES + count * PACKET_PLAYER_BYTES) return false;
  dst.tick = view.getUint32(4, true);
  dst.timeMs = view.getUint32(8, true);
  dst.playerCount = count;
  dst.eventCount = 0;

  let offset = PACKET_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    let p = dst.players[i];
    if (!p) {
      p = createEmptyPlayerSnapshot(i);
      dst.players.push(p);
    }
    const slotChar = view.getUint8(offset);
    p.slot = (slotChar >> 4) & 0x0f;
    p.characterIndex = slotChar & 0x0f;
    p.action = view.getUint8(offset + 1) as ActionTypeValue;
    p.x = view.getInt16(offset + 2, true) / POS_SCALE;
    p.y = view.getInt16(offset + 4, true) / POS_SCALE;
    p.z = view.getInt16(offset + 6, true) / POS_SCALE;
    p.vx = view.getInt16(offset + 8, true) / VEL_SCALE;
    p.vy = view.getInt16(offset + 10, true) / VEL_SCALE;
    p.vz = view.getInt16(offset + 12, true) / VEL_SCALE;
    p.yaw = view.getUint16(offset + 14, true) / YAW_SCALE;
    p.flags = view.getUint16(offset + 16, true);
    p.stamina = view.getUint8(offset + 18);
    p.damage = view.getUint8(offset + 19);
    p.grabbedSlot = view.getInt8(offset + 20);
    p.actionProgress = view.getUint8(offset + 21) / 255;
    offset += PACKET_PLAYER_BYTES;
  }

  return true;
}
