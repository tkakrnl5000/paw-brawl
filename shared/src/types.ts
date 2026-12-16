import type { CHARACTER_IDS, MAP_IDS, MODE_IDS } from './constants.js';

export type CharacterId = (typeof CHARACTER_IDS)[number];
export type MapId = (typeof MAP_IDS)[number];
export type GameMode = (typeof MODE_IDS)[number];
export type TeamMode = 'ffa' | 'teams';
export type SpectatorItemType = 'fish' | 'banana' | 'bomb';

export const ActionType = {
  None: 0,
  Punch: 1,
  Dropkick: 2,
  Grab: 3,
  Throw: 4,
  Hit: 5,
  Headbutt: 6,
  HeavyPunch: 7,
  Slide: 8,
  Climb: 9,
  Slip: 10,
} as const;

export type ActionTypeValue = (typeof ActionType)[keyof typeof ActionType];

export const PlayerFlag = {
  Grounded: 1 << 0,
  Running: 1 << 1,
  Grabbing: 1 << 2,
  Grabbed: 1 << 3,
  Stunned: 1 << 4,
  Alive: 1 << 5,
  IsBot: 1 << 6,
  IsTouch: 1 << 7,
  Invuln: 1 << 8,
  TeamB: 1 << 9,
  Climbing: 1 << 10,
  Slipping: 1 << 11,
  Sliding: 1 << 12,
  Spectating: 1 << 13,
} as const;

export const InputFlag = {
  Jump: 1 << 0,
  Run: 1 << 1,
  Punch: 1 << 2,
  Grab: 1 << 3,
  Dropkick: 1 << 4,
  IsTouch: 1 << 5,
  Headbutt: 1 << 6,
  SpecThrow: 1 << 7,
} as const;

export type MatchPhase = 'lobby' | 'playing' | 'ended';

export interface MatchConfig {
  mode: GameMode;
  mapId: MapId;
  teamMode: TeamMode;
  totalPlayers: number;
  roundsToWin: number;
  botSpectatorThrow: boolean;
}

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  mode: 'last_stand',
  mapId: 'ichiban',
  teamMode: 'ffa',
  totalPlayers: 4,
  roundsToWin: 1,
  botSpectatorThrow: true,
};

export interface InputState {
  moveX: number;
  moveZ: number;
  jump: boolean;
  run: boolean;
  punch: boolean;
  grab: boolean;
  dropkick: boolean;
  headbutt?: boolean;
  specThrow?: boolean;
  aimX?: number;
  aimZ?: number;
  isTouch: boolean;
  seq: number;
}

export interface PlayerMeta {
  slot: number;
  id: string;
  name: string;
  characterId: CharacterId;
  isBot: boolean;
  team: number;
}

export interface PlayerSnapshot {
  slot: number;
  characterIndex: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  flags: number;
  action: ActionTypeValue;
  actionProgress: number;
  stamina: number;
  damage: number;
  stunRemaining: number;
  grabbedSlot: number;
  punchCd: number;
  dropkickCd: number;
  grabCd: number;
  headbuttCd: number;
  team: number;
  groundY: number;
  hitDirX: number;
  hitDirZ: number;
  spinVel: number;
  respawnTimer: number;
  specCd: number;
  specItem: SpectatorItemType;
  roundsWon: number;
  grabbingBall: boolean;
}

export interface ProjectileSnapshot {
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
  fuseRatio: number;
}

export type MapWarningType = '' | 'gas' | 'ice' | 'wave' | 'flood' | 'wind';

export interface MapRuntimeSnapshot {
  mapId: MapId;
  hazardTimer: number;
  warningActive: boolean;
  warningType: MapWarningType;
  /** Ichiban shrinking toxic gas radius. */
  gasRadius: number;
  /** Icebreaker 6-bit mask of fallen outer tiles (bit i = 1 means fallen). */
  iceFallenMask: number;
  /** Icebreaker 6-bit mask of cracking tiles (warning). */
  iceCrackingMask: number;
  /** Submarine water level (rises from -5.5 toward +0.65). */
  waterLevel: number;
  /** Submarine wave progress (0 = none, 0..1 sweeping across deck). */
  waveProgress: number;
  waveDirX: number;
  /** Airplane wing tilt angle in radians (rotates around Z). */
  airplaneTiltZ: number;
  /** Airplane wind force vector. */
  windX: number;
  windZ: number;
}

export interface ModeRuntimeSnapshot {
  mode: GameMode;
  teamMode: TeamMode;
  roundIndex: number;
  roundsToWin: number;
  roundTimer: number;
  roundBannerTimer: number;
  roundWinnerLabel: string;
  teamScores: [number, number];
  /** King of the Hill zone */
  kothX: number;
  kothZ: number;
  kothRadius: number;
  kothOwner: number; // -1 none/contested, else slot (FFA) or team 0/1
  kothScores: number[];
  /** Party Soccer ball */
  ballActive: boolean;
  ballX: number;
  ballY: number;
  ballZ: number;
  ballVx: number;
  ballVy: number;
  ballVz: number;
  goalFlashTeam: number; // -1 none, 0 blue, 1 red
  goalFlashTimer: number;
  winnerTeam: number; // -1 none, 0 blue, 1 red
}

export type CombatEventType =
  | 'hit'
  | 'heavy_hit'
  | 'headbutt'
  | 'ko'
  | 'grab'
  | 'throw'
  | 'ringout'
  | 'jump'
  | 'wake'
  | 'slip'
  | 'climb'
  | 'splash'
  | 'throw_item'
  | 'explode'
  | 'goal'
  | 'round_win'
  | 'wave'
  | 'ice_crack';

export interface CombatEvent {
  type: CombatEventType;
  actorSlot: number;
  targetSlot: number;
  x: number;
  y: number;
  z: number;
  power: number;
}

export interface RoomSnapshot {
  tick: number;
  timeMs: number;
  phase: MatchPhase;
  winnerSlot: number;
  playerCount: number;
  players: PlayerSnapshot[];
  eventCount: number;
  events: CombatEvent[];
  mapState?: MapRuntimeSnapshot;
  modeState?: ModeRuntimeSnapshot;
  projectileCount?: number;
  projectiles?: ProjectileSnapshot[];
}

export interface RoomTransportCallbacks {
  onSnapshot?: (snapshot: RoomSnapshot) => void;
  onBinarySnapshot?: (buffer: ArrayBuffer, byteLength: number) => void;
}

export function createEmptyInput(): InputState {
  return {
    moveX: 0,
    moveZ: 0,
    jump: false,
    run: false,
    punch: false,
    grab: false,
    dropkick: false,
    headbutt: false,
    specThrow: false,
    aimX: 0,
    aimZ: 0,
    isTouch: false,
    seq: 0,
  };
}

export function copyInput(dst: InputState, src: InputState): void {
  dst.moveX = src.moveX;
  dst.moveZ = src.moveZ;
  dst.jump = src.jump;
  dst.run = src.run;
  dst.punch = src.punch;
  dst.grab = src.grab;
  dst.dropkick = src.dropkick;
  dst.headbutt = Boolean(src.headbutt);
  dst.specThrow = Boolean(src.specThrow);
  dst.aimX = src.aimX ?? 0;
  dst.aimZ = src.aimZ ?? 0;
  dst.isTouch = src.isTouch;
  dst.seq = src.seq;
}
