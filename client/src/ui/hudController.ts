import {
  CHARACTER_IDS,
  CHARACTER_LABELS,
  DROPKICK_COOLDOWN,
  GRAB_COOLDOWN,
  MAP_DESCRIPTIONS,
  MAP_IDS,
  MAP_LABELS,
  MODE_IDS,
  MODE_LABELS,
  PUNCH_COOLDOWN,
  PlayerFlag,
  SPEC_THROW_COOLDOWN,
  STAMINA_MAX,
  type CharacterId,
  type GameMode,
  type MapId,
  type MatchConfig,
  type MatchPhase,
  type PlayerMeta,
  type RoomSnapshot,
  type SpectatorItemType,
  type TeamMode,
} from '@party/shared';
import type { ProfileMode, RenderQuality } from '../core/deviceProfile.js';
import type { CameraPreset } from '../render/cameraController.js';
import { ANIMAL_ICONS } from './animalIcons.js';

const CD_CIRCUMFERENCE = 2 * Math.PI * 19;

const ITEM_LABELS: Record<SpectatorItemType, string> = {
  fish: '🐟 생선 (직격 기절)',
  banana: '🍌 바나나 (미끄럼 함정)',
  bomb: '💣 폭탄 (광역 폭발)',
};

interface FighterPillRefs {
  root: HTMLElement;
  status: HTMLElement;
  fill: HTMLElement;
}

export interface HudCallbacks {
  onSelectCharacter: (charId: CharacterId) => void;
  onConfigChange: (config: MatchConfig) => void;
  onStart: () => void;
  onRestart: () => void;
  onToLobby: () => void;
  onProfileModeChange: (mode: ProfileMode) => void;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onCameraSensitivityChange: (sens: number) => void;
  onToggleMouseLook: (enabled: boolean) => void;
  onToggleAutoFollow: (enabled: boolean) => void;
  onToggleSound: (enabled: boolean) => void;
  onCycleSpectate: (dir: 1 | -1) => void;
  onSkipRound: () => void;
}

export class HudController {
  private readonly _app = document.getElementById('app')!;
  private readonly _rosterStrip = document.getElementById('roster-strip')!;
  private readonly _matchStatusBar = document.getElementById('match-status-bar')!;
  private readonly _eventBanner = document.getElementById('event-banner')!;
  private readonly _lobbyOverlay = document.getElementById('lobby-overlay')!;
  private readonly _lobbyMapDesc = document.getElementById('lobby-map-desc')!;
  private readonly _charOptions = document.getElementById('char-options')!;
  private readonly _modeOptions = document.getElementById('mode-options')!;
  private readonly _mapOptions = document.getElementById('map-options')!;
  private readonly _countOptions = document.getElementById('count-options')!;
  private readonly _teamOptions = document.getElementById('team-options')!;
  private readonly _roundOptions = document.getElementById('round-options')!;
  private readonly _roundsWrap = document.getElementById('rounds-wrap')!;

  private readonly _resultOverlay = document.getElementById('result-overlay')!;
  private readonly _resultTitle = document.getElementById('result-title')!;
  private readonly _resultSubtitle = document.getElementById('result-subtitle')!;
  private readonly _mashPrompt = document.getElementById('mash-prompt')!;
  private readonly _spectatorHud = document.getElementById('spectator-hud')!;
  private readonly _specTargetLabel = document.getElementById('spec-target-label')!;
  private readonly _specItemLabel = document.getElementById('spec-item-label')!;
  private readonly _specCdFill = document.getElementById('spec-cd-fill')!;

  private readonly _pcHud = document.getElementById('pc-hud')!;
  private readonly _pcStaminaFill = document.getElementById('pc-stamina-fill')!;
  private readonly _pcStateText = document.getElementById('pc-state-text')!;
  private readonly _touchLayer = document.getElementById('touch-layer')!;
  private readonly _mobileStaminaFill = document.getElementById('mobile-stamina-fill')!;
  private readonly _btnRestartTop = document.getElementById('btn-restart-top')!;
  private readonly _btnLobbyTop = document.getElementById('btn-lobby-top')!;
  private readonly _btnCamToggle = document.getElementById('btn-cam-toggle')!;
  private readonly _btnSoundToggle = document.getElementById('btn-sound-toggle')!;
  private readonly _soundWavePath = document.getElementById('sound-wave-path')!;
  private readonly _btnSettings = document.getElementById('btn-settings')!;
  private readonly _settingsDialog = document.getElementById('settings-dialog') as HTMLDialogElement;
  private readonly _profileSummary = document.getElementById('profile-summary')!;
  private readonly _grabLabel = document.getElementById('tbtn-grab-label')!;
  private readonly _punchLabel = document.getElementById('tbtn-punch-label')!;
  private readonly _chkSound = document.getElementById('chk-sound') as HTMLInputElement;
  private readonly _chkBotSpec = document.getElementById('chk-bot-spec') as HTMLInputElement;
  private readonly _chkMouseLook = document.getElementById('chk-mouse-look') as HTMLInputElement;
  private readonly _chkAutoFollow = document.getElementById('chk-auto-follow') as HTMLInputElement;
  private readonly _rngCamSens = document.getElementById('rng-cam-sens') as HTMLInputElement;
  private readonly _sensValue = document.getElementById('sens-value')!;

  private readonly _btnPunch = document.getElementById('tbtn-punch')!;
  private readonly _btnGrab = document.getElementById('tbtn-grab')!;
  private readonly _btnDropkick = document.getElementById('tbtn-dropkick')!;
  private readonly _cdPunch = document.getElementById('cd-punch') as unknown as SVGCircleElement;
  private readonly _cdGrab = document.getElementById('cd-grab') as unknown as SVGCircleElement;
  private readonly _cdDropkick = document.getElementById('cd-dropkick') as unknown as SVGCircleElement;

  private readonly _pills: FighterPillRefs[] = [];
  private readonly _callbacks: HudCallbacks;
  private _config: MatchConfig;
  private _lastPhase: MatchPhase | null = null;
  private _lastProfile: 'pc' | 'mobile' = 'pc';
  private _lastGrabbing = false;
  private _lastSpectating = false;
  private _soundEnabled = true;

  constructor(callbacks: HudCallbacks, initialChar: CharacterId, initialConfig: MatchConfig) {
    this._callbacks = callbacks;
    this._config = { ...initialConfig };

    this.buildCharacterPicker(initialChar, callbacks.onSelectCharacter);
    this.buildMatchConfigControls();
    this.syncConfigUI();

    document.getElementById('btn-start')!.addEventListener('click', callbacks.onStart);
    document.getElementById('btn-rematch')!.addEventListener('click', callbacks.onRestart);
    this._btnRestartTop.addEventListener('click', callbacks.onRestart);
    this._btnLobbyTop.addEventListener('click', callbacks.onToLobby);
    document.getElementById('btn-to-lobby')!.addEventListener('click', callbacks.onToLobby);

    document.getElementById('btn-spec-prev')!.addEventListener('click', () => callbacks.onCycleSpectate(-1));
    document.getElementById('btn-spec-next')!.addEventListener('click', () => callbacks.onCycleSpectate(1));
    document.getElementById('btn-spec-skip')!.addEventListener('click', callbacks.onSkipRound);

    this._btnCamToggle.addEventListener('click', () => {
      const next: CameraPreset = this.getSelectedCameraPreset() === 'arena' ? 'follow' : 'arena';
      this.setCameraPresetUI(next);
      callbacks.onCameraPresetChange(next);
    });

    this._btnSoundToggle.addEventListener('click', () => {
      this.setSoundEnabled(!this._soundEnabled);
      callbacks.onToggleSound(this._soundEnabled);
    });

    this._chkSound.addEventListener('change', () => {
      this.setSoundEnabled(this._chkSound.checked);
      callbacks.onToggleSound(this._soundEnabled);
    });

    this._chkBotSpec.addEventListener('change', () => {
      this._config.botSpectatorThrow = this._chkBotSpec.checked;
      callbacks.onConfigChange({ ...this._config });
    });

    this._chkMouseLook.addEventListener('change', () => {
      callbacks.onToggleMouseLook(this._chkMouseLook.checked);
    });

    this._chkAutoFollow.addEventListener('change', () => {
      callbacks.onToggleAutoFollow(this._chkAutoFollow.checked);
    });

    // Restore persisted camera sensitivity if present
    try {
      const saved = Number(localStorage.getItem('paw_brawl_cam_sens'));
      if (Number.isFinite(saved) && saved >= 0.3 && saved <= 2.5) {
        this._rngCamSens.value = saved.toFixed(1);
        this._sensValue.textContent = `${saved.toFixed(1)}x`;
        callbacks.onCameraSensitivityChange(saved);
      }
    } catch {
      // Ignore storage restrictions
    }

    this._rngCamSens.addEventListener('input', () => {
      const val = Number(this._rngCamSens.value);
      this._sensValue.textContent = `${val.toFixed(1)}x`;
      callbacks.onCameraSensitivityChange(val);
      try {
        localStorage.setItem('paw_brawl_cam_sens', val.toFixed(1));
      } catch {
        // Ignore storage restrictions
      }
    });

    this._btnSettings.addEventListener('click', () => {
      if (!this._settingsDialog.open) this._settingsDialog.showModal();
    });
    this._settingsDialog.addEventListener('close', () => {
      this._settingsDialog.returnValue = '';
    });
    this.installClosedByFallback(this._settingsDialog);

    this._settingsDialog.querySelectorAll<HTMLInputElement>('input[name="profile-mode"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        if (radio.checked) callbacks.onProfileModeChange(radio.value as ProfileMode);
      });
    });

    this._settingsDialog.querySelectorAll<HTMLInputElement>('input[name="camera-preset"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        if (radio.checked) callbacks.onCameraPresetChange(radio.value as CameraPreset);
      });
    });
  }

  private getSelectedCameraPreset(): CameraPreset {
    const checked = this._settingsDialog.querySelector<HTMLInputElement>('input[name="camera-preset"]:checked');
    return checked?.value === 'arena' ? 'arena' : 'follow';
  }

  setCameraPresetUI(preset: CameraPreset): void {
    const radio = this._settingsDialog.querySelector<HTMLInputElement>(
      `input[name="camera-preset"][value="${preset}"]`,
    );
    if (radio) radio.checked = true;
  }

  private setSoundEnabled(enabled: boolean): void {
    this._soundEnabled = enabled;
    this._chkSound.checked = enabled;
    this._soundWavePath.style.display = enabled ? '' : 'none';
  }

  private installClosedByFallback(dialog: HTMLDialogElement): void {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    });
  }

  isSettingsOpen(): boolean {
    return this._settingsDialog.open;
  }

  private buildMatchConfigControls(): void {
    // Mode chips
    this._modeOptions.innerHTML = '';
    for (const mode of MODE_IDS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.mode = mode;
      btn.textContent = MODE_LABELS[mode];
      btn.addEventListener('click', () => {
        this._config.mode = mode as GameMode;
        if (mode === 'soccer') {
          this._config.mapId = 'stadium';
          this._config.teamMode = 'teams';
        } else if (this._config.mapId === 'stadium') {
          this._config.mapId = 'ichiban';
        }
        this.syncConfigUI();
        this._callbacks.onConfigChange({ ...this._config });
      });
      this._modeOptions.appendChild(btn);
    }

    // Map chips
    this._mapOptions.innerHTML = '';
    for (const mapId of MAP_IDS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.map = mapId;
      btn.textContent = MAP_LABELS[mapId];
      btn.addEventListener('click', () => {
        this._config.mapId = mapId as MapId;
        if (mapId === 'stadium') {
          this._config.mode = 'soccer';
          this._config.teamMode = 'teams';
        } else if (this._config.mode === 'soccer') {
          this._config.mode = 'last_stand';
        }
        this.syncConfigUI();
        this._callbacks.onConfigChange({ ...this._config });
      });
      this._mapOptions.appendChild(btn);
    }

    // Player count chips
    this._countOptions.innerHTML = '';
    for (const n of [4, 6, 8]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.count = String(n);
      btn.textContent = `${n}인`;
      btn.addEventListener('click', () => {
        this._config.totalPlayers = n;
        this.syncConfigUI();
        this._callbacks.onConfigChange({ ...this._config });
      });
      this._countOptions.appendChild(btn);
    }

    // Team mode chips
    this._teamOptions.innerHTML = '';
    for (const [tm, label] of [
      ['ffa', '개인전'],
      ['teams', '팀전'],
    ] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.team = tm;
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (this._config.mode === 'soccer') return;
        this._config.teamMode = tm as TeamMode;
        this.syncConfigUI();
        this._callbacks.onConfigChange({ ...this._config });
      });
      this._teamOptions.appendChild(btn);
    }

    // Rounds chips (Last Stand)
    this._roundOptions.innerHTML = '';
    for (const [r, label] of [
      [1, '단판'],
      [2, 'BO3'],
      [3, 'BO5'],
    ] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.rounds = String(r);
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this._config.roundsToWin = r;
        this.syncConfigUI();
        this._callbacks.onConfigChange({ ...this._config });
      });
      this._roundOptions.appendChild(btn);
    }
  }

  private syncConfigUI(): void {
    this._lobbyMapDesc.textContent = `${MAP_LABELS[this._config.mapId]} · ${MAP_DESCRIPTIONS[this._config.mapId]}`;

    this._modeOptions.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mode === this._config.mode);
    });
    this._mapOptions.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.map === this._config.mapId);
    });
    this._countOptions.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.count) === this._config.totalPlayers);
    });
    this._teamOptions.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((b) => {
      const isSoccer = this._config.mode === 'soccer';
      b.disabled = isSoccer && b.dataset.team === 'ffa';
      b.classList.toggle('is-active', b.dataset.team === this._config.teamMode);
    });
    this._roundsWrap.hidden = this._config.mode !== 'last_stand';
    this._roundOptions.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.rounds) === this._config.roundsToWin);
    });
  }

  private buildCharacterPicker(initial: CharacterId, onSelect: (id: CharacterId) => void): void {
    this._charOptions.innerHTML = '';
    for (const id of CHARACTER_IDS) {
      const label = document.createElement('label');
      label.className = 'char-card';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'character';
      input.value = id;
      input.checked = id === initial;
      input.addEventListener('change', () => {
        if (input.checked) onSelect(id);
      });
      label.appendChild(input);
      label.insertAdjacentHTML('beforeend', ANIMAL_ICONS[id]);
      const span = document.createElement('span');
      span.textContent = CHARACTER_LABELS[id];
      label.appendChild(span);
      this._charOptions.appendChild(label);
    }
  }

  setQuality(quality: RenderQuality, mode: ProfileMode): void {
    this._lastProfile = quality.profile;
    this._app.dataset.profile = quality.profile;
    const modeLabel =
      mode === 'auto'
        ? `자동 → ${quality.profile === 'mobile' ? '모바일' : 'PC'}`
        : quality.profile === 'mobile'
          ? '모바일'
          : 'PC';
    this._profileSummary.textContent =
      quality.profile === 'mobile'
        ? `현재: ${modeLabel} (터치 조작, 우측 상단 드래그 카메라 회전, 근거리 자동 보정, 컨택트 그림자)`
        : `현재: ${modeLabel} (키보드/마우스/게임패드, 실시간 그림자, DPR 최대 ${quality.maxDpr}x)`;
    this.syncVisibility(this._lastPhase ?? 'lobby');
  }

  rebuildRoster(metas: PlayerMeta[], localSlot: number, teamMode: TeamMode = 'ffa'): void {
    this._rosterStrip.innerHTML = '';
    this._pills.length = 0;

    // For 6-8 player matches, show compact pills
    const compact = metas.length > 4;
    for (const meta of metas) {
      const pill = document.createElement('div');
      const teamCls = teamMode === 'teams' ? (meta.team === 0 ? ' team-a' : ' team-b') : '';
      pill.className = `fighter-pill${meta.slot === localSlot ? ' is-local' : ''}${teamCls}`;
      if (compact) pill.style.minWidth = '96px';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'fighter-icon';
      iconWrap.innerHTML = ANIMAL_ICONS[meta.characterId];

      const info = document.createElement('div');
      info.className = 'fighter-info';

      const head = document.createElement('div');
      head.className = 'fighter-head';

      const name = document.createElement('span');
      name.className = 'fighter-name';
      name.textContent = meta.name;

      const status = document.createElement('span');
      status.className = 'fighter-status';
      status.textContent = '0%';

      head.append(name, status);

      const track = document.createElement('div');
      track.className = 'dmg-track';
      const fill = document.createElement('div');
      fill.className = 'dmg-fill';
      track.appendChild(fill);

      info.append(head, track);
      pill.append(iconWrap, info);
      this._rosterStrip.appendChild(pill);
      this._pills.push({ root: pill, status, fill });
    }
  }

  private syncVisibility(phase: MatchPhase): void {
    const isPlaying = phase === 'playing';
    const isLobby = phase === 'lobby';
    const isEnded = phase === 'ended';
    const isMobile = this._lastProfile === 'mobile';

    this._app.dataset.phase = phase;
    this._lobbyOverlay.hidden = !isLobby;
    this._resultOverlay.hidden = !isEnded;
    this._rosterStrip.hidden = isLobby;
    this._matchStatusBar.hidden = isLobby;
    this._btnRestartTop.hidden = isLobby;
    this._btnLobbyTop.hidden = isLobby;
    this._btnCamToggle.hidden = isLobby;
    this._pcHud.hidden = !isPlaying || isMobile || this._lastSpectating;
    this._touchLayer.hidden = !isPlaying || !isMobile;
    if (!isPlaying) {
      this._mashPrompt.hidden = true;
      this._spectatorHud.hidden = true;
      this._eventBanner.hidden = true;
    }
  }

  update(
    snapshot: RoomSnapshot,
    metas: PlayerMeta[],
    localSlot: number,
    spectateSlot: number,
  ): void {
    const ms = snapshot.modeState;
    const mapS = snapshot.mapState;

    if (snapshot.phase !== this._lastPhase) {
      this._lastPhase = snapshot.phase;
      this.syncVisibility(snapshot.phase);
      if (snapshot.phase === 'ended') {
        this.renderEndResult(snapshot, metas, localSlot);
      }
    }

    if (snapshot.phase === 'lobby') return;

    // 1. Update Match Status Bar
    if (ms) {
      if (ms.mode === 'soccer') {
        const secs = Math.ceil(ms.roundTimer);
        const mm = Math.floor(secs / 60);
        const ss = String(secs % 60).padStart(2, '0');
        this._matchStatusBar.innerHTML = `⚽ 파티 사커 · <span class="score-blue">블루 ${ms.teamScores[0]}</span> : <span class="score-red">${ms.teamScores[1]} 레드</span> · ${mm}:${ss}`;
      } else if (ms.mode === 'koth') {
        if (ms.teamMode === 'teams') {
          this._matchStatusBar.innerHTML = `👑 왕관 점령전 · <span class="score-blue">블루 ${Math.floor(ms.teamScores[0])}%</span> vs <span class="score-red">레드 ${Math.floor(ms.teamScores[1])}%</span>`;
        } else {
          let leaderName = '경합 중';
          let topScore = 0;
          for (let i = 0; i < snapshot.playerCount; i++) {
            const sc = ms.kothScores[i] ?? 0;
            if (sc > topScore) {
              topScore = sc;
              leaderName = metas[i]?.name ?? '선수';
            }
          }
          const myScore = Math.floor(ms.kothScores[localSlot] ?? 0);
          this._matchStatusBar.innerHTML = `👑 왕관 점령전 · 나 <span class="score-gold">${myScore}%</span> · 1위 ${leaderName} (${Math.floor(topScore)}%)`;
        }
      } else {
        const mapName = mapS ? MAP_LABELS[mapS.mapId] : '';
        if (ms.teamMode === 'teams') {
          this._matchStatusBar.innerHTML = `🏆 ROUND ${ms.roundIndex} (${ms.roundsToWin}선승) · <span class="score-blue">블루 ${ms.teamScores[0]}</span> : <span class="score-red">${ms.teamScores[1]} 레드</span> · ${mapName}`;
        } else {
          const myWins = snapshot.players[localSlot]?.roundsWon ?? 0;
          this._matchStatusBar.innerHTML =
            ms.roundsToWin > 1
              ? `🏆 ROUND ${ms.roundIndex} (${ms.roundsToWin}선승) · 내 왕관 <span class="score-gold">★ ${myWins}</span> · ${mapName}`
              : `🏆 라스트 스탠드 · ${mapName}`;
        }
      }
    }

    // 2. Update Event / Hazard / Round Banner
    let bannerText = '';
    let bannerCls = 'event-banner';
    if (ms && ms.goalFlashTimer > 0) {
      bannerText = `⚽ ${ms.roundWinnerLabel || 'GOAL!!'}`;
      bannerCls = 'event-banner is-goal';
    } else if (ms && ms.roundBannerTimer > 0 && ms.roundWinnerLabel) {
      bannerText = `🏆 ${ms.roundWinnerLabel}`;
    } else if (mapS?.warningActive) {
      bannerCls = 'event-banner is-warn';
      if (mapS.warningType === 'gas') bannerText = '☣️ 독가스가 좁혀오고 있습니다!';
      else if (mapS.warningType === 'ice') bannerText = '❄️ 외곽 빙하가 부서집니다!';
      else if (mapS.warningType === 'wave') bannerText = '🌊 거대 파도 접근! 함교로 피하세요!';
      else if (mapS.warningType === 'flood') bannerText = '🌊 잠수함 침수 중! 높은 곳으로!';
      else if (mapS.warningType === 'wind') bannerText = '💨 강풍 & 날개 기울어짐 주의!';
    }
    this._eventBanner.hidden = bannerText === '';
    if (bannerText) {
      this._eventBanner.textContent = bannerText;
      this._eventBanner.className = bannerCls;
    }

    // 3. Update Roster Pills & Local Player State
    for (let i = 0; i < snapshot.playerCount; i++) {
      const p = snapshot.players[i];
      const pill = this._pills[i];
      if (!p || !pill) continue;
      const alive = (p.flags & PlayerFlag.Alive) !== 0;
      const stunned = (p.flags & PlayerFlag.Stunned) !== 0;
      pill.root.classList.toggle('is-out', !alive);
      pill.root.classList.toggle('is-stunned', alive && stunned);

      const dmgPct = Math.round(p.damage);
      pill.fill.style.width = `${alive ? dmgPct : 0}%`;
      pill.fill.style.backgroundColor =
        dmgPct >= 75 ? '#e53935' : dmgPct >= 45 ? '#f5a623' : '#20b987';
      const crown = p.roundsWon > 0 ? `★${p.roundsWon} ` : '';
      pill.status.textContent = !alive
        ? p.respawnTimer > 0
          ? `${p.respawnTimer.toFixed(1)}s`
          : 'OUT'
        : stunned
          ? 'KO!'
          : `${crown}${dmgPct}%`;

      if (p.slot === localSlot) {
        const spectating = !alive && (p.flags & PlayerFlag.Spectating) !== 0;
        if (spectating !== this._lastSpectating) {
          this._lastSpectating = spectating;
          this._spectatorHud.hidden = !spectating || snapshot.phase !== 'playing';
          this._pcHud.hidden = snapshot.phase !== 'playing' || this._lastProfile === 'mobile' || spectating;
          this._punchLabel.textContent = spectating ? '투척!' : '펀치';
        }

        if (spectating) {
          const specMeta = metas.find((m) => m.slot === spectateSlot);
          this._specTargetLabel.textContent = specMeta ? `시점: ${specMeta.name}` : '전체 관전';
          this._specItemLabel.textContent = ITEM_LABELS[p.specItem];
          const readyRatio = Math.max(0, Math.min(1, 1 - p.specCd / SPEC_THROW_COOLDOWN));
          this._specCdFill.style.transform = `scaleX(${readyRatio.toFixed(3)})`;
          this._specCdFill.style.backgroundColor = readyRatio >= 0.99 ? '#4ade80' : '#f5a623';
        }

        const stamPct = Math.max(0, Math.min(100, (p.stamina / STAMINA_MAX) * 100));
        const fillEl = this._lastProfile === 'mobile' ? this._mobileStaminaFill : this._pcStaminaFill;
        fillEl.style.transform = `scaleX(${(stamPct / 100).toFixed(3)})`;
        fillEl.classList.toggle('is-low', stamPct < 35 && stamPct > 12);
        fillEl.classList.toggle('is-empty', stamPct <= 12);

        const grabbing = (p.flags & PlayerFlag.Grabbing) !== 0;
        const grabbed = (p.flags & PlayerFlag.Grabbed) !== 0;
        const climbing = (p.flags & PlayerFlag.Climbing) !== 0;
        this._mashPrompt.hidden = !(alive && (stunned || grabbed || climbing));
        if (climbing) {
          this._mashPrompt.textContent = 'Space 또는 안쪽 이동으로 기어오르세요!';
        } else {
          this._mashPrompt.textContent = '버튼을 연타해 일어나세요!';
        }

        this._pcStateText.textContent = !alive
          ? p.respawnTimer > 0
            ? `부활 대기 (${p.respawnTimer.toFixed(1)}s)`
            : '관전 중'
          : climbing
            ? '절벽 매달리기!'
            : grabbing
              ? p.grabbingBall
                ? '공 보유 (던지기!)'
                : '잡기 중 (스윙 던지기!)'
              : stunned
                ? '기절!'
                : '스태미나';

        if (grabbing !== this._lastGrabbing) {
          this._lastGrabbing = grabbing;
          this._grabLabel.textContent = grabbing ? '던지기' : '잡기';
        }

        if (this._lastProfile === 'mobile') {
          this.setCooldownRing(
            this._btnPunch,
            this._cdPunch,
            spectating ? p.specCd : p.punchCd,
            spectating ? SPEC_THROW_COOLDOWN : PUNCH_COOLDOWN,
          );
          this.setCooldownRing(this._btnGrab, this._cdGrab, p.grabCd, GRAB_COOLDOWN);
          this.setCooldownRing(this._btnDropkick, this._cdDropkick, p.dropkickCd, DROPKICK_COOLDOWN);
        }
      }
    }
  }

  private renderEndResult(snapshot: RoomSnapshot, metas: PlayerMeta[], localSlot: number): void {
    const ms = snapshot.modeState;
    const localMeta = metas.find((m) => m.slot === localSlot);
    if (ms && ms.teamMode === 'teams' && ms.winnerTeam >= 0) {
      const won = localMeta?.team === ms.winnerTeam;
      this._resultTitle.textContent = won ? '팀 승리!' : '팀 패배';
      const teamName = ms.winnerTeam === 0 ? '블루 팀' : '레드 팀';
      this._resultSubtitle.textContent =
        ms.mode === 'soccer'
          ? `${teamName} 승리! (${ms.teamScores[0]} : ${ms.teamScores[1]})`
          : `${teamName}이 최종 우승했습니다!`;
      return;
    }

    const winner = metas.find((m) => m.slot === snapshot.winnerSlot);
    if (!winner) {
      this._resultTitle.textContent = '무승부!';
      this._resultSubtitle.textContent = '치열한 접전 끝에 승부가 가려지지 않았습니다';
    } else if (winner.slot === localSlot) {
      this._resultTitle.textContent = '최종 우승!';
      this._resultSubtitle.textContent = `${CHARACTER_LABELS[winner.characterId]}로 왕좌를 차지했습니다!`;
    } else {
      this._resultTitle.textContent = '패배';
      this._resultSubtitle.textContent = `${winner.name}이 최종 우승했습니다`;
    }
  }

  private setCooldownRing(
    btn: HTMLElement,
    circle: SVGCircleElement,
    remaining: number,
    total: number,
  ): void {
    const ratio = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
    circle.style.strokeDashoffset = (CD_CIRCUMFERENCE * (1 - ratio)).toFixed(2);
    btn.classList.toggle('is-cooling', ratio > 0.02);
  }
}
