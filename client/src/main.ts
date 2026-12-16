import {
  DEFAULT_MATCH_CONFIG,
  PlayerFlag,
  RoomEngine,
  initRapier,
  type CharacterId,
  type MatchConfig,
} from '@party/shared';
import './style.css';
import { SoundEngine } from './audio/soundEngine.js';
import { DynamicScaler, resolveQuality, type ProfileMode } from './core/deviceProfile.js';
import { InputManager } from './input/inputManager.js';
import { SceneManager } from './render/sceneManager.js';
import { HudController } from './ui/hudController.js';

const LOCAL_SLOT = 0;

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const joyZone = document.getElementById('joy-zone')!;
  const joyBase = document.getElementById('joy-base')!;
  const joyKnob = document.getElementById('joy-knob')!;
  const camPad = document.getElementById('cam-pad');
  const touchBtns = Array.from(document.querySelectorAll<HTMLElement>('.touch-btn'));

  let selectedChar: CharacterId = 'dog';
  let matchConfig: MatchConfig = {
    ...DEFAULT_MATCH_CONFIG,
    roundsToWin: 2, // Default BO3 in interactive app
  };
  let profileMode: ProfileMode = 'auto';
  let quality = resolveQuality(profileMode);

  const rapier = await initRapier();
  const room = new RoomEngine(rapier);
  room.configureMatch(matchConfig, selectedChar, false);

  const scaler = new DynamicScaler();
  scaler.configure(quality.dynamicScale, quality.minScale);

  const scene = new SceneManager(canvas, quality, matchConfig.mapId);
  scene.syncRoster(room.getLatestSnapshot(), LOCAL_SLOT);

  const sound = new SoundEngine();
  const unlockAudio = (): void => sound.unlock();
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });

  const input = new InputManager(canvas, joyZone, joyBase, joyKnob, touchBtns, camPad);
  input.setTouchEnabled(quality.profile === 'mobile');

  const applyProfile = (mode: ProfileMode): void => {
    profileMode = mode;
    quality = resolveQuality(mode);
    scaler.configure(quality.dynamicScale, quality.minScale);
    scene.applyQuality(quality, scaler.scale);
    input.setTouchEnabled(quality.profile === 'mobile');
    hud.setQuality(quality, profileMode);
  };

  const snapAimToSpectateTarget = (): void => {
    const snap = room.getLatestSnapshot();
    const target = snap.players[scene.cameraCtrl.spectateSlot];
    if (target && (target.flags & PlayerFlag.Alive) !== 0) {
      input.setAimPosition(target.x, target.z);
    }
  };

  const hud = new HudController(
    {
      onSelectCharacter(charId) {
        selectedChar = charId;
        room.configureMatch(matchConfig, selectedChar, false);
        scene.syncRoster(room.getLatestSnapshot(), LOCAL_SLOT);
      },
      onConfigChange(nextConfig) {
        matchConfig = nextConfig;
        if (room.sim.phase === 'lobby') {
          room.configureMatch(matchConfig, selectedChar, false);
          scene.syncRoster(room.getLatestSnapshot(), LOCAL_SLOT);
        } else {
          room.sim.config.botSpectatorThrow = nextConfig.botSpectatorThrow;
        }
      },
      onStart() {
        sound.unlock();
        input.clearAll();
        room.configureMatch(matchConfig, selectedChar, true);
        const startSnap = room.getLatestSnapshot();
        const lp = startSnap.players[LOCAL_SLOT];
        const behindYaw = lp ? lp.yaw + Math.PI : 0;
        scene.cameraCtrl.reset(behindYaw);
        scene.syncRoster(startSnap, LOCAL_SLOT);
        hud.rebuildRoster(room.playersMeta, LOCAL_SLOT, room.sim.config.teamMode);
      },
      onRestart() {
        sound.unlock();
        input.clearAll();
        room.restartMatch();
        const startSnap = room.getLatestSnapshot();
        const lp = startSnap.players[LOCAL_SLOT];
        const behindYaw = lp ? lp.yaw + Math.PI : 0;
        scene.cameraCtrl.reset(behindYaw);
        scene.syncRoster(startSnap, LOCAL_SLOT);
        hud.rebuildRoster(room.playersMeta, LOCAL_SLOT, room.sim.config.teamMode);
      },
      onToLobby() {
        input.releasePointerLock();
        input.clearAll();
        room.configureMatch(matchConfig, selectedChar, false);
        scene.syncRoster(room.getLatestSnapshot(), LOCAL_SLOT);
      },
      onProfileModeChange(mode) {
        applyProfile(mode);
      },
      onCameraPresetChange(preset) {
        scene.setCameraPreset(preset);
      },
      onCameraSensitivityChange(sens) {
        input.setCameraSensitivity(sens);
      },
      onToggleMouseLook(enabled) {
        input.setMouseLookEnabled(enabled);
      },
      onToggleAutoFollow(enabled) {
        scene.cameraCtrl.autoFollowEnabled = enabled;
      },
      onToggleSound(enabled) {
        sound.setMuted(!enabled);
        if (enabled) sound.unlock();
      },
      onCycleSpectate(dir) {
        scene.cameraCtrl.cycleSpectateTarget(room.getLatestSnapshot(), dir);
        snapAimToSpectateTarget();
      },
      onSkipRound() {
        room.skipRound();
      },
    },
    selectedChar,
    matchConfig,
  );

  input.setCameraCallbacks(
    () => {
      const next = scene.toggleCameraPreset();
      hud.setCameraPresetUI(next);
    },
    (dir) => {
      scene.cameraCtrl.cycleSpectateTarget(room.getLatestSnapshot(), dir);
      snapAimToSpectateTarget();
    },
  );

  hud.setQuality(quality, profileMode);
  hud.rebuildRoster(room.playersMeta, LOCAL_SLOT, room.sim.config.teamMode);
  input.setBlockedCheck(() => hud.isSettingsOpen() || room.sim.phase !== 'playing');

  const handleResize = (): void => {
    if (profileMode === 'auto') {
      const next = resolveQuality('auto');
      if (next.profile !== quality.profile) {
        applyProfile('auto');
        return;
      }
    }
    scene.resize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);

  let lastTime = performance.now();
  let hitstopRemainingMs = 0;
  let wasSpectating = false;

  const frame = (now: number): void => {
    const rawMs = now - lastTime;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));

    // Release pointer lock automatically when settings dialog opens or match ends
    if (hud.isSettingsOpen() || room.sim.phase !== 'playing') {
      input.releasePointerLock();
    }

    // Apply manual camera orbit, pitch & zoom
    const camDelta = input.consumeCameraDelta(dt);
    if (room.sim.phase === 'playing') {
      scene.cameraCtrl.applyManualDelta(camDelta.dYaw, camDelta.dPitch, camDelta.dZoom);
    }

    const preSnap = room.getLatestSnapshot();
    const localP = preSnap.players[LOCAL_SLOT];
    const isSpectating =
      preSnap.phase === 'playing' &&
      Boolean(localP) &&
      (localP!.flags & PlayerFlag.Spectating) !== 0;

    if (isSpectating && !wasSpectating) {
      scene.cameraCtrl.cycleSpectateTarget(preSnap, 1);
      snapAimToSpectateTarget();
    }
    wasSpectating = isSpectating;

    // Brief hitstop freeze on heavy hits/KO/explosions/goals for punchy impact feel
    if (hitstopRemainingMs > 0) {
      hitstopRemainingMs = Math.max(0, hitstopRemainingMs - rawMs);
    } else if (!hud.isSettingsOpen()) {
      const sampled = input.sample(scene.getCameraYaw(), isSpectating, dt);
      room.pushInput(LOCAL_SLOT, sampled);
      if (room.step(dt)) {
        input.consumeLatches();
      }
    }

    const snap = room.getLatestSnapshot();
    const evCount = room.sim.consumeEventCount();
    for (let i = 0; i < evCount; i++) {
      const ev = snap.events[i];
      if (!ev) continue;
      const stopMs = scene.handleCombatEvent(ev);
      if (stopMs > hitstopRemainingMs) hitstopRemainingMs = stopMs;
      sound.play(ev.type, ev.power);
    }

    const renderDt = hitstopRemainingMs > 0 ? dt * 0.12 : dt;
    scene.update(snap, LOCAL_SLOT, renderDt, input.getAimX(), input.getAimZ());
    hud.update(snap, room.playersMeta, LOCAL_SLOT, scene.cameraCtrl.spectateSlot);

    if (scaler.record(rawMs)) {
      scene.setResolutionScale(scaler.scale);
    }

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  console.error('Failed to initialize PAW BRAWL:', err);
});
