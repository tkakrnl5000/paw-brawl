import {
  CHARACTER_IDS,
  PlayerFlag,
  type CombatEvent,
  type MapId,
  type RoomSnapshot,
} from '@party/shared';
import * as THREE from 'three';
import type { RenderQuality } from '../core/deviceProfile.js';
import { AnimalRig } from './animalRig.js';
import { createArenaVisual, type ArenaVisual } from './arenaMesh.js';
import { CameraController, type CameraPreset } from './cameraController.js';
import { ContactShadows } from './contactShadows.js';
import { ProjectileRenderer } from './projectileRenderer.js';
import { VfxManager } from './vfxManager.js';

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly cameraCtrl = new CameraController();

  private readonly _hemi: THREE.HemisphereLight;
  private readonly _sun: THREE.DirectionalLight;
  private readonly _stagePivot = new THREE.Group();
  private _arena: ArenaVisual;
  private readonly _contactShadows: ContactShadows;
  private readonly _vfx: VfxManager;
  private readonly _projectiles: ProjectileRenderer;
  private readonly _rigs: AnimalRig[] = [];

  private _quality: RenderQuality;
  private _resScale = 1.0;
  private _elapsed = 0;
  private _castShadows = true;
  private _dustTimer = 0;

  constructor(canvas: HTMLCanvasElement, quality: RenderQuality, initialMap: MapId = 'ichiban') {
    this._quality = quality;
    this._castShadows = quality.shadows;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: quality.profile === 'mobile' ? 'default' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.enabled = quality.shadows;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#b5e4ff', 42, 118);

    this.camera = new THREE.PerspectiveCamera(quality.fov, 16 / 9, 0.2, 180);
    this.camera.position.set(0, 8.5, 13.5);

    this._hemi = new THREE.HemisphereLight('#d6f0ff', '#f3cfa0', 1.15);
    this.scene.add(this._hemi);

    this._sun = new THREE.DirectionalLight('#fff6e0', 1.95);
    this._sun.position.set(12, 22, 11);
    this._sun.castShadow = quality.shadows;
    this._sun.shadow.mapSize.set(2048, 2048);
    this._sun.shadow.camera.near = 2;
    this._sun.shadow.camera.far = 56;
    const d = 16.5;
    this._sun.shadow.camera.left = -d;
    this._sun.shadow.camera.right = d;
    this._sun.shadow.camera.top = d;
    this._sun.shadow.camera.bottom = -d;
    this._sun.shadow.bias = -0.0005;
    this._sun.shadow.radius = 3;
    this.scene.add(this._sun);

    this.scene.add(this._stagePivot);

    this._arena = createArenaVisual(initialMap);
    this.attachArenaVisual(this._arena);

    this._contactShadows = new ContactShadows();
    this._contactShadows.setVisible(quality.contactShadows);
    this._stagePivot.add(this._contactShadows.mesh);

    this._vfx = new VfxManager();
    this._stagePivot.add(this._vfx.group);

    this._projectiles = new ProjectileRenderer(quality.shadows);
    this._stagePivot.add(this._projectiles.group);

    this.resize(window.innerWidth, window.innerHeight);
  }

  private attachArenaVisual(visual: ArenaVisual): void {
    this.scene.add(visual.skyGroup);
    this._stagePivot.add(visual.stageGroup);
    this.scene.fog = new THREE.Fog(visual.theme.fogColor, 44, 122);
    this._hemi.color.set(visual.theme.hemiSky);
    this._hemi.groundColor.set(visual.theme.hemiGround);
    this._sun.color.set(visual.theme.sunColor);
    this._sun.intensity = visual.theme.sunIntensity;
  }

  setMap(mapId: MapId): void {
    if (this._arena.mapId === mapId) return;
    this.scene.remove(this._arena.skyGroup);
    this._stagePivot.remove(this._arena.stageGroup);
    this._arena.dispose();
    this._arena = createArenaVisual(mapId);
    this.attachArenaVisual(this._arena);
    this._stagePivot.rotation.set(0, 0, 0);
  }

  getCameraYaw(): number {
    return this.cameraCtrl.orbitYaw;
  }

  setCameraPreset(preset: CameraPreset): void {
    this.cameraCtrl.setPreset(preset);
  }

  toggleCameraPreset(): CameraPreset {
    return this.cameraCtrl.togglePreset();
  }

  applyQuality(quality: RenderQuality, resScale = 1.0): void {
    this._quality = quality;
    this._resScale = resScale;
    this._castShadows = quality.shadows;
    this.renderer.shadowMap.enabled = quality.shadows;
    this._sun.castShadow = quality.shadows;
    this._contactShadows.setVisible(quality.contactShadows);
    this.camera.fov = quality.fov;
    this.camera.updateProjectionMatrix();
    for (let i = 0; i < this._rigs.length; i++) {
      this._rigs[i]?.setCastShadows(quality.shadows);
    }
    this.resize(window.innerWidth, window.innerHeight);
  }

  setResolutionScale(scale: number): void {
    this._resScale = scale;
    const dpr = Math.min(window.devicePixelRatio || 1, this._quality.maxDpr) * this._resScale;
    this.renderer.setPixelRatio(dpr);
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const dpr = Math.min(window.devicePixelRatio || 1, this._quality.maxDpr) * this._resScale;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  syncRoster(snapshot: RoomSnapshot, localSlot: number): void {
    if (snapshot.mapState && snapshot.mapState.mapId !== this._arena.mapId) {
      this.setMap(snapshot.mapState.mapId);
    }

    for (let i = 0; i < this._rigs.length; i++) {
      const rig = this._rigs[i];
      if (!rig) continue;
      this._stagePivot.remove(rig.root);
      rig.dispose();
    }
    this._rigs.length = 0;

    const isTeamMode = snapshot.modeState?.teamMode === 'teams';
    for (let i = 0; i < snapshot.playerCount; i++) {
      const p = snapshot.players[i];
      if (!p) continue;
      const charId = CHARACTER_IDS[p.characterIndex % CHARACTER_IDS.length] ?? 'dog';
      const rig = new AnimalRig(charId, p.slot === localSlot, this._castShadows, p.team, isTeamMode);
      this._stagePivot.add(rig.root);
      this._rigs.push(rig);
    }
    this._contactShadows.resetAll();
  }

  /** Routes a combat/world event to VFX, hit flashes, camera punch, and returns hitstop ms. */
  handleCombatEvent(ev: CombatEvent): number {
    let hitstopMs = 0;
    switch (ev.type) {
      case 'hit':
        if (ev.targetSlot >= 0) this._rigs[ev.targetSlot]?.triggerHitFlash(false);
        this._vfx.spawnHit(ev.x, ev.y, ev.z, false);
        this.cameraCtrl.addShake(0.16 * ev.power);
        hitstopMs = 18;
        break;
      case 'heavy_hit':
        if (ev.targetSlot >= 0) this._rigs[ev.targetSlot]?.triggerHitFlash(true);
        this._vfx.spawnHit(ev.x, ev.y, ev.z, true);
        this.cameraCtrl.addShake(0.32 * ev.power);
        this.cameraCtrl.addZoomPunch(0.75);
        hitstopMs = 42;
        break;
      case 'headbutt':
        this._vfx.spawnDust(ev.x, ev.y, ev.z);
        this.cameraCtrl.addShake(0.12);
        break;
      case 'ko':
        if (ev.targetSlot >= 0) this._rigs[ev.targetSlot]?.triggerHitFlash(true);
        this._vfx.spawnKo(ev.x, ev.y, ev.z);
        this.cameraCtrl.addShake(0.42);
        this.cameraCtrl.addZoomPunch(1.35);
        hitstopMs = 55;
        break;
      case 'slip':
        this._vfx.spawnSlip(ev.x, ev.y, ev.z);
        this.cameraCtrl.addShake(0.18);
        break;
      case 'explode':
        this._vfx.spawnExplosion(ev.x, ev.y, ev.z);
        this.cameraCtrl.addShake(0.55);
        this.cameraCtrl.addZoomPunch(1.1);
        hitstopMs = 45;
        break;
      case 'splash':
      case 'ringout':
        this._vfx.spawnSplash(ev.x, Math.max(-5.8, ev.y), ev.z);
        this.cameraCtrl.addShake(0.22);
        break;
      case 'goal':
        this._vfx.spawnGoal(ev.x, ev.y, ev.z, ev.targetSlot);
        this.cameraCtrl.addShake(0.45);
        this.cameraCtrl.addZoomPunch(1.5);
        hitstopMs = 50;
        break;
      case 'wave':
        this.cameraCtrl.addShake(0.26);
        break;
      case 'jump':
      case 'climb':
        this._vfx.spawnDust(ev.x, ev.y, ev.z, this._arena.mapId === 'icebreaker');
        break;
    }
    return hitstopMs;
  }

  update(
    snapshot: RoomSnapshot,
    localSlot: number,
    dt: number,
    aimX: number,
    aimZ: number,
  ): void {
    this._elapsed += dt;
    this._dustTimer += dt;

    if (snapshot.mapState && snapshot.mapState.mapId !== this._arena.mapId) {
      this.setMap(snapshot.mapState.mapId);
    }

    // Sync airplane visual wing tilt seamlessly on the entire stage group!
    const targetTiltZ = snapshot.mapState?.mapId === 'airplane' ? snapshot.mapState.airplaneTiltZ : 0;
    this._stagePivot.rotation.z += (targetTiltZ - this._stagePivot.rotation.z) * (1 - Math.exp(-10 * dt));

    this._arena.update(this._elapsed, dt, snapshot.mapState, snapshot.modeState);

    // Determine who wears the leader crown (KOTH owner or top round winner)
    let crownSlot = -1;
    const ms = snapshot.modeState;
    if (ms?.mode === 'koth' && ms.teamMode === 'ffa' && ms.kothOwner >= 0) {
      crownSlot = ms.kothOwner;
    } else if (ms?.mode === 'last_stand' && ms.roundsToWin > 1) {
      let maxWins = 0;
      for (let i = 0; i < snapshot.playerCount; i++) {
        const p = snapshot.players[i];
        if (p && p.roundsWon > maxWins) {
          maxWins = p.roundsWon;
          crownSlot = p.slot;
        }
      }
    }

    const useContact = this._quality.contactShadows;
    const isIce = this._arena.mapId === 'icebreaker';
    const spawnRunDust = this._dustTimer >= 0.14;
    if (spawnRunDust) this._dustTimer = 0;

    let localSpectating = false;

    for (let i = 0; i < snapshot.playerCount; i++) {
      const p = snapshot.players[i];
      const rig = this._rigs[i];
      if (!p || !rig) continue;

      if (p.slot === localSlot) {
        localSpectating = (p.flags & PlayerFlag.Spectating) !== 0;
      }

      rig.setLeaderCrown(p.slot === crownSlot);
      rig.update(p, dt);

      const alive = (p.flags & PlayerFlag.Alive) !== 0;
      if (alive && spawnRunDust && (p.flags & PlayerFlag.Grounded) !== 0) {
        const spd = Math.hypot(p.vx, p.vz);
        if ((p.flags & PlayerFlag.Running) !== 0 || (p.flags & PlayerFlag.Sliding) !== 0 || (isIce && spd > 4.2)) {
          this._vfx.spawnDust(p.x, p.groundY, p.z, isIce);
        }
      }

      if (useContact) {
        this._contactShadows.updateSlot(p.slot, p.x, p.y, p.z, p.groundY, alive);
      }
    }

    if (useContact) {
      this._contactShadows.updateBall(
        ms?.ballX ?? 0,
        ms?.ballY ?? 0,
        ms?.ballZ ?? 0,
        Boolean(ms?.ballActive),
      );
      this._contactShadows.commit();
    }

    this._projectiles.update(
      snapshot.projectiles,
      snapshot.projectileCount ?? 0,
      ms,
      snapshot.phase === 'playing' && localSpectating,
      aimX,
      aimZ,
      dt,
    );

    this.cameraCtrl.update(
      this.camera,
      snapshot,
      localSlot,
      this._quality.profile === 'mobile',
      aimX,
      aimZ,
      dt,
    );

    this._vfx.update(dt, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this._arena.dispose();
    this._contactShadows.dispose();
    this._vfx.dispose();
    this._projectiles.dispose();
    for (const r of this._rigs) r.dispose();
    this.renderer.dispose();
  }
}
