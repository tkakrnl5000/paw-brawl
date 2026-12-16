import { PlayerFlag, type RoomSnapshot } from '@party/shared';
import * as THREE from 'three';

export type CameraPreset = 'follow' | 'arena';

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Party Animals-authentic 3rd-person camera controller:
 * - Wide, breathable 3rd-person framing (no claustrophobic zoom-in)
 * - Smooth directional auto-follow: softly swings behind your character as you turn & run
 * - Full 360-degree horizontal orbit + vertical pitch control (mouse-look / Q,C / drag / R-stick)
 * - Two presets ('follow' Party Animals default vs 'arena' wide tactical overview)
 * - Dynamic combat/ball framing, KO/goal punch-zoom, and directional impact shake
 * Zero per-frame heap allocations.
 */
export class CameraController {
  preset: CameraPreset = 'follow';
  orbitYaw = 0;
  orbitPitch = 0.5; // ~29 deg elevation
  zoomFactor = 1.0;
  spectateSlot = -1;
  autoFollowEnabled = true;

  private _manualHoldTimer = 0;
  private _shake = 0;
  private _shakeDirX = 0;
  private _shakeDirZ = 0;
  private _zoomPunch = 0;
  private _elapsed = 0;
  private _currentRoll = 0;

  // Pre-allocated scratch vectors
  private readonly _target = new THREE.Vector3(0, 1.0, 0);
  private readonly _desired = new THREE.Vector3(0, 9.5, 16.0);
  private readonly _look = new THREE.Vector3(0, 1.0, 0);
  private readonly _upVec = new THREE.Vector3(0, 1, 0);

  reset(initialYaw = 0): void {
    this.orbitYaw = initialYaw;
    this.orbitPitch = 0.5;
    this.zoomFactor = 1.0;
    this._manualHoldTimer = 0;
    this._shake = 0;
    this._zoomPunch = 0;
    this.spectateSlot = -1;
  }

  setPreset(preset: CameraPreset): void {
    this.preset = preset;
  }

  togglePreset(): CameraPreset {
    this.preset = this.preset === 'follow' ? 'arena' : 'follow';
    return this.preset;
  }

  applyManualDelta(dYaw: number, dPitch: number, dZoom: number): void {
    if (Math.abs(dYaw) > 0.0001 || Math.abs(dPitch) > 0.0001) {
      this.orbitYaw = wrapAngle(this.orbitYaw + dYaw);
      this.orbitPitch = Math.max(0.24, Math.min(0.98, this.orbitPitch + dPitch));
      this._manualHoldTimer = 1.5;
    }
    if (dZoom !== 0) {
      this.zoomFactor = Math.max(0.68, Math.min(1.65, this.zoomFactor + dZoom));
    }
  }

  addShake(amount: number, dirX = 0, dirZ = 0): void {
    this._shake = Math.min(0.65, Math.max(this._shake, amount));
    this._shakeDirX = dirX;
    this._shakeDirZ = dirZ;
  }

  addZoomPunch(amount: number): void {
    this._zoomPunch = Math.min(2.0, Math.max(this._zoomPunch, amount));
  }

  cycleSpectateTarget(snapshot: RoomSnapshot, dir: 1 | -1 = 1): number {
    const aliveSlots: number[] = [];
    for (let i = 0; i < snapshot.playerCount; i++) {
      const p = snapshot.players[i];
      if (p && (p.flags & PlayerFlag.Alive) !== 0) {
        aliveSlots.push(p.slot);
      }
    }
    if (aliveSlots.length === 0) {
      this.spectateSlot = -1;
      return -1;
    }
    const curIdx = aliveSlots.indexOf(this.spectateSlot);
    const nextIdx = curIdx < 0 ? 0 : (curIdx + dir + aliveSlots.length) % aliveSlots.length;
    this.spectateSlot = aliveSlots[nextIdx] ?? -1;
    return this.spectateSlot;
  }

  update(
    camera: THREE.PerspectiveCamera,
    snapshot: RoomSnapshot,
    localSlot: number,
    isMobile: boolean,
    aimX: number,
    aimZ: number,
    dt: number,
  ): void {
    this._elapsed += dt;
    if (this._manualHoldTimer > 0) {
      this._manualHoldTimer = Math.max(0, this._manualHoldTimer - dt);
    }

    const smooth = 1 - Math.exp(-7.2 * dt);
    const mapState = snapshot.mapState;
    const modeState = snapshot.modeState;

    if (snapshot.phase === 'lobby') {
      const orbit = this._elapsed * 0.16;
      const lobbyDist = mapState?.mapId === 'stadium' ? 24.0 : 19.2;
      this._desired.set(Math.sin(orbit) * lobbyDist, 9.8, Math.cos(orbit) * lobbyDist);
      this._target.set(0, 0.8, 0);
      this.orbitYaw = wrapAngle(orbit);
    } else {
      let sumX = 0;
      let sumZ = 0;
      let aliveCount = 0;
      let focusPlayerX = 0;
      let focusPlayerY = 0.8;
      let focusPlayerZ = 0;
      let focusVx = 0;
      let focusVz = 0;
      let focusYaw = 0;
      let focusStunned = false;
      let hasFocusPlayer = false;
      let localAlive = false;
      let localSpectating = false;

      for (let i = 0; i < snapshot.playerCount; i++) {
        const p = snapshot.players[i];
        if (!p) continue;
        const alive = (p.flags & PlayerFlag.Alive) !== 0;
        if (p.slot === localSlot) {
          localAlive = alive;
          localSpectating = (p.flags & PlayerFlag.Spectating) !== 0;
        }
        if (!alive) continue;
        sumX += p.x;
        sumZ += p.z;
        aliveCount += 1;
        if (p.slot === localSlot) {
          focusPlayerX = p.x;
          focusPlayerY = Math.max(0, p.y);
          focusPlayerZ = p.z;
          focusVx = p.vx;
          focusVz = p.vz;
          focusYaw = p.yaw;
          focusStunned = (p.flags & PlayerFlag.Stunned) !== 0;
          hasFocusPlayer = true;
        }
      }

      if (!localAlive && aliveCount > 0) {
        let specP = this.spectateSlot >= 0 ? snapshot.players[this.spectateSlot] : undefined;
        if (!specP || (specP.flags & PlayerFlag.Alive) === 0) {
          this.cycleSpectateTarget(snapshot, 1);
          specP = this.spectateSlot >= 0 ? snapshot.players[this.spectateSlot] : undefined;
        }
        if (specP) {
          focusPlayerX = specP.x;
          focusPlayerY = Math.max(0, specP.y);
          focusPlayerZ = specP.z;
          focusVx = specP.vx;
          focusVz = specP.vz;
          focusYaw = specP.yaw;
          focusStunned = (specP.flags & PlayerFlag.Stunned) !== 0;
          hasFocusPlayer = true;
        }
      }

      // Party Animals soft directional auto-follow:
      // Gently swings camera behind movement direction when turning/running laterally,
      // without whipping 180 deg when walking straight toward the camera.
      if (
        this.autoFollowEnabled &&
        this.preset === 'follow' &&
        localAlive &&
        !localSpectating &&
        !focusStunned &&
        this._manualHoldTimer <= 0
      ) {
        const horizSpd = Math.hypot(focusVx, focusVz);
        if (horizSpd > 1.8) {
          const moveDirX = focusVx / horizSpd;
          const moveDirZ = focusVz / horizSpd;
          // Camera forward vector on XZ is (-sin(orbitYaw), -cos(orbitYaw))
          const camFwdX = -Math.sin(this.orbitYaw);
          const camFwdZ = -Math.cos(this.orbitYaw);
          const camRightX = Math.cos(this.orbitYaw);
          const camRightZ = -Math.sin(this.orbitYaw);

          const fwdDot = moveDirX * camFwdX + moveDirZ * camFwdZ;
          const rightDot = moveDirX * camRightX + moveDirZ * camRightZ;

          // Swing softly in the turning direction when moving forward or diagonally/sideways
          if (fwdDot > -0.45 && Math.abs(rightDot) > 0.14) {
            const turnStrength = Math.min(1, horizSpd / 7.0) * 0.95;
            this.orbitYaw = wrapAngle(this.orbitYaw - rightDot * turnStrength * dt);
          }
        }
      }

      const sinY = Math.sin(this.orbitYaw);
      const cosY = Math.cos(this.orbitYaw);
      const horizPitch = Math.cos(this.orbitPitch);
      const vertPitch = Math.sin(this.orbitPitch);

      if (aliveCount > 0 && hasFocusPlayer) {
        const cx = sumX / aliveCount;
        const cz = sumZ / aliveCount;
        let focusX = focusPlayerX;
        let focusZ = focusPlayerZ;

        // Subtle look-ahead in character facing direction so character sits cleanly in lower-center
        const lookAheadX = !localSpectating ? Math.sin(focusYaw) * 1.15 : 0;
        const lookAheadZ = !localSpectating ? Math.cos(focusYaw) * 1.15 : 0;

        if (localSpectating) {
          focusX = focusPlayerX * 0.55 + aimX * 0.45;
          focusZ = focusPlayerZ * 0.55 + aimZ * 0.45;
        } else if (modeState?.mode === 'soccer' && modeState.ballActive) {
          focusX = focusPlayerX * 0.62 + modeState.ballX * 0.38;
          focusZ = focusPlayerZ * 0.62 + modeState.ballZ * 0.38;
        } else if (this.preset === 'arena') {
          focusX = focusPlayerX * 0.48 + cx * 0.52;
          focusZ = focusPlayerZ * 0.48 + cz * 0.52;
        } else {
          // Party Animals follow: anchored to player with subtle arena/crowd awareness
          focusX = focusPlayerX * 0.8 + cx * 0.2 + lookAheadX;
          focusZ = focusPlayerZ * 0.8 + cz * 0.2 + lookAheadZ;
        }

        // Compute combat spread for breathable dynamic zoom-out
        let maxSpread = 0;
        for (let i = 0; i < snapshot.playerCount; i++) {
          const p = snapshot.players[i];
          if (!p || (p.flags & PlayerFlag.Alive) === 0) continue;
          const d = Math.hypot(p.x - focusX, p.z - focusZ);
          if (d > maxSpread) maxSpread = d;
        }
        if (modeState?.mode === 'soccer' && modeState.ballActive) {
          const bd = Math.hypot(modeState.ballX - focusX, modeState.ballZ - focusZ);
          if (bd > maxSpread) maxSpread = bd;
        }

        const speedBoost = Math.min(1.6, Math.hypot(focusVx, focusVz) * 0.14);
        let baseDist: number;
        let pitchRad = this.orbitPitch;

        if (this.preset === 'follow' && !localSpectating) {
          const minD = isMobile ? 12.6 : 13.4;
          const maxD = modeState?.mode === 'soccer' ? 19.5 : 17.8;
          baseDist = Math.max(minD, Math.min(maxD, 11.4 + maxSpread * 0.42 + speedBoost));
        } else {
          const minD = isMobile ? 15.8 : 16.8;
          const maxD = modeState?.mode === 'soccer' ? 25.0 : 23.0;
          baseDist = Math.max(minD, Math.min(maxD, 13.8 + maxSpread * 0.65));
          pitchRad = Math.max(this.orbitPitch, 0.58);
        }

        const cP = Math.cos(pitchRad);
        const sP = Math.sin(pitchRad);
        const dist = Math.max(8.5, baseDist * this.zoomFactor - this._zoomPunch);
        const horizDist = dist * cP;
        const height = Math.max(3.2, focusPlayerY + dist * sP + 1.1);
        const lookY = focusPlayerY * 0.6 + 1.05;

        this._target.set(focusX, lookY, focusZ);
        this._desired.set(
          this._target.x + sinY * horizDist,
          height,
          this._target.z + cosY * horizDist,
        );
      } else {
        const dist = 18.5 * this.zoomFactor;
        this._target.set(0, 0.9, 0);
        this._desired.set(
          sinY * dist * horizPitch,
          Math.max(4.5, dist * vertPitch + 1.5),
          cosY * dist * horizPitch,
        );
      }
    }

    camera.position.lerp(this._desired, smooth);
    this._look.lerp(this._target, smooth);

    // Subtle airplane roll feel
    const targetRoll = mapState?.mapId === 'airplane' ? mapState.airplaneTiltZ * 0.18 : 0;
    this._currentRoll += (targetRoll - this._currentRoll) * smooth;
    this._upVec.set(-Math.sin(this._currentRoll), Math.cos(this._currentRoll), 0);
    camera.up.copy(this._upVec);

    if (this._zoomPunch > 0.001) {
      this._zoomPunch = Math.max(0, this._zoomPunch - dt * 5.2);
    }

    if (this._shake > 0.001) {
      const s = this._shake;
      camera.position.x += (Math.sin(this._elapsed * 97) * 0.55 + this._shakeDirX * 0.45) * s;
      camera.position.y += Math.sin(this._elapsed * 83) * s * 0.65;
      camera.position.z += (Math.cos(this._elapsed * 73) * 0.45 + this._shakeDirZ * 0.45) * s;
      this._shake = Math.max(0, this._shake - dt * 2.1);
    }

    camera.lookAt(this._look);
  }
}
