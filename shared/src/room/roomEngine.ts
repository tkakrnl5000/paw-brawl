import { BotController } from '../ai/botController.js';
import {
  CHARACTER_IDS,
  CHARACTER_LABELS,
  MAX_FRAME_DT,
  MAX_PLAYERS,
  PACKET_HEADER_BYTES,
  PACKET_PLAYER_BYTES,
  SIM_DT,
  SNAPSHOT_EVERY_TICKS,
} from '../constants.js';
import { BrawlerSimulation } from '../physics/simulation.js';
import type { RapierModule } from '../physics/rapierLoader.js';
import { encodeSnapshot } from '../protocol.js';
import {
  DEFAULT_MATCH_CONFIG,
  type CharacterId,
  type InputState,
  type MatchConfig,
  type PlayerMeta,
  type RoomSnapshot,
  type RoomTransportCallbacks,
} from '../types.js';

/**
 * Transport-agnostic room engine.
 * In Phase 1+, the client runs this locally via loopback for solo/bot play.
 * In Phase 2, Node.js (`ws`) or Cloudflare Durable Objects wrap this without
 * rewriting physics, combat, or match state logic.
 */
export class RoomEngine {
  readonly sim: BrawlerSimulation;
  readonly bots: BotController;
  readonly playersMeta: PlayerMeta[] = [];

  private _accumulator = 0;
  private _ticksSinceSnapshot = 0;
  private _callbacks: RoomTransportCallbacks = {};
  private readonly _binaryBuffer = new ArrayBuffer(
    PACKET_HEADER_BYTES + MAX_PLAYERS * PACKET_PLAYER_BYTES,
  );

  constructor(rapier: RapierModule, callbacks?: RoomTransportCallbacks) {
    this.sim = new BrawlerSimulation(rapier);
    this.bots = new BotController();
    if (callbacks) this._callbacks = callbacks;
  }

  setCallbacks(callbacks: RoomTransportCallbacks): void {
    this._callbacks = callbacks;
  }

  configureMatch(
    config: Partial<MatchConfig>,
    playerCharacterId: CharacterId,
    startPlaying = false,
  ): void {
    const merged: MatchConfig = {
      ...DEFAULT_MATCH_CONFIG,
      ...config,
    };
    if (merged.mode === 'soccer') {
      merged.mapId = 'stadium';
      merged.teamMode = 'teams';
    }
    const total = Math.max(2, Math.min(MAX_PLAYERS, merged.totalPlayers));
    merged.totalPlayers = total;

    this.sim.clearPlayers();
    this.playersMeta.length = 0;
    this.sim.configure(merged);

    const isTeams = merged.teamMode === 'teams';
    this.addParticipant('local', '나', playerCharacterId, false, 0);

    const others = CHARACTER_IDS.filter((c) => c !== playerCharacterId);
    for (let i = 1; i < total; i++) {
      const charId = others[(i - 1) % others.length] ?? 'dog';
      const team = isTeams ? i % 2 : 0;
      const suffix = i > others.length ? ` ${Math.ceil(i / others.length)}` : '';
      this.addParticipant(`bot-${i}`, `${CHARACTER_LABELS[charId]} 봇${suffix}`, charId, true, team);
    }

    this.sim.resetMatch(startPlaying ? 'playing' : 'lobby');
    this._accumulator = 0;
    this._ticksSinceSnapshot = 0;
    this.emitSnapshot();
  }

  configureSoloMatch(playerCharacterId: CharacterId, botCount = 3, startPlaying = false): void {
    this.configureMatch(
      {
        mode: 'last_stand',
        mapId: 'ichiban',
        teamMode: 'ffa',
        totalPlayers: botCount + 1,
        roundsToWin: 1,
      },
      playerCharacterId,
      startPlaying,
    );
  }

  addParticipant(
    id: string,
    name: string,
    characterId: CharacterId,
    isBot: boolean,
    team = 0,
  ): PlayerMeta {
    const simPlayer = this.sim.addPlayer(characterId, isBot, team);
    const meta: PlayerMeta = {
      slot: simPlayer.slot,
      id,
      name,
      characterId,
      isBot,
      team,
    };
    this.playersMeta.push(meta);
    return meta;
  }

  startMatch(): void {
    this.sim.resetMatch('playing');
    this._accumulator = 0;
    this._ticksSinceSnapshot = 0;
    this.emitSnapshot();
  }

  restartMatch(): void {
    this.startMatch();
  }

  skipRound(): void {
    this.sim.skipCurrentRound();
    this.emitSnapshot();
  }

  pushInput(slot: number, input: InputState): void {
    this.sim.setInput(slot, input);
  }

  step(dtSeconds: number): boolean {
    const clamped = Math.min(MAX_FRAME_DT, Math.max(0, dtSeconds));
    this._accumulator += clamped;
    let stepped = false;

    while (this._accumulator >= SIM_DT) {
      this.bots.update(this.sim, SIM_DT);
      this.sim.step(SIM_DT);
      this._accumulator -= SIM_DT;
      this._ticksSinceSnapshot += 1;
      stepped = true;

      if (this._ticksSinceSnapshot >= SNAPSHOT_EVERY_TICKS) {
        this._ticksSinceSnapshot = 0;
        this.emitSnapshot();
      }
    }

    return stepped;
  }

  getLatestSnapshot(): RoomSnapshot {
    return this.sim.snapshot;
  }

  private emitSnapshot(): void {
    const snap = this.sim.snapshot;
    if (this._callbacks.onBinarySnapshot) {
      const { buffer, byteLength } = encodeSnapshot(snap, this._binaryBuffer);
      this._callbacks.onBinarySnapshot(buffer, byteLength);
    }
    if (this._callbacks.onSnapshot) {
      this._callbacks.onSnapshot(snap);
    }
  }

  dispose(): void {
    this.sim.dispose();
  }
}
