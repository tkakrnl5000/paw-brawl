import { createEmptyInput, type InputState } from '@party/shared';

export interface CameraInputDelta {
  dYaw: number;
  dPitch: number;
  dZoom: number;
}

export class InputManager {
  readonly state: InputState = createEmptyInput();

  private readonly _keys = new Set<string>();
  private _mouseLeft = false;
  private _mouseRight = false;
  private _camDragPointerId: number | null = null;
  private _camDragLastX = 0;
  private _camDragLastY = 0;
  private _pendingCamYaw = 0;
  private _pendingCamPitch = 0;
  private _pendingCamZoom = 0;
  private _mouseLookEnabled = true;
  private _cameraSensitivity = 1.0;

  // Spectator aim reticle coordinates (world XZ)
  private _aimX = 0;
  private _aimZ = 0;

  // Touch state (pointerId isolated)
  private _joyPointerId: number | null = null;
  private _joyOriginX = 0;
  private _joyOriginY = 0;
  private _joyX = 0;
  private _joyZ = 0;
  private readonly _joyMaxRadius = 46;
  private readonly _touchButtons = new Map<number, string>();
  private readonly _touchActionHeld: Record<string, boolean> = {
    run: false,
    jump: false,
    punch: false,
    grab: false,
    dropkick: false,
    headbutt: false,
    specThrow: false,
  };
  private readonly _latched: Record<'jump' | 'punch' | 'grab' | 'dropkick' | 'headbutt' | 'specThrow', boolean> = {
    jump: false,
    punch: false,
    grab: false,
    dropkick: false,
    headbutt: false,
    specThrow: false,
  };
  private _latchedTouch = false;

  private readonly _canvas: HTMLCanvasElement;
  private readonly _joyZone: HTMLElement;
  private readonly _joyBase: HTMLElement;
  private readonly _joyKnob: HTMLElement;
  private readonly _camPad: HTMLElement | null;
  private readonly _btnEls: HTMLElement[];
  private _touchEnabled = false;
  private _isBlocked = () => false;
  private _onToggleCameraPreset?: () => void;
  private _onCycleSpectate?: (dir: 1 | -1) => void;
  private readonly _camDeltaScratch: CameraInputDelta = { dYaw: 0, dPitch: 0, dZoom: 0 };

  constructor(
    canvas: HTMLCanvasElement,
    joyZone: HTMLElement,
    joyBase: HTMLElement,
    joyKnob: HTMLElement,
    btnEls: HTMLElement[],
    camPad: HTMLElement | null = null,
  ) {
    this._canvas = canvas;
    this._joyZone = joyZone;
    this._joyBase = joyBase;
    this._joyKnob = joyKnob;
    this._btnEls = btnEls;
    this._camPad = camPad;

    this.bindEvents();
  }

  setBlockedCheck(fn: () => boolean): void {
    this._isBlocked = fn;
  }

  setMouseLookEnabled(enabled: boolean): void {
    this._mouseLookEnabled = enabled;
    if (!enabled && document.pointerLockElement === this._canvas) {
      document.exitPointerLock?.();
    }
  }

  setCameraSensitivity(sens: number): void {
    this._cameraSensitivity = Math.max(0.25, Math.min(2.5, sens));
  }

  requestPointerLockIfEnabled(): void {
    if (!this._mouseLookEnabled || this._touchEnabled || this._isBlocked()) return;
    if (document.pointerLockElement === this._canvas) return;
    try {
      const res = this._canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          // Ignore browser gesture/policy rejection gracefully
        });
      }
    } catch {
      // Ignore if pointer lock is unavailable
    }
  }

  releasePointerLock(): void {
    if (document.pointerLockElement === this._canvas) {
      document.exitPointerLock?.();
    }
  }

  setCameraCallbacks(onTogglePreset: () => void, onCycleSpectate: (dir: 1 | -1) => void): void {
    this._onToggleCameraPreset = onTogglePreset;
    this._onCycleSpectate = onCycleSpectate;
  }

  setTouchEnabled(enabled: boolean): void {
    this._touchEnabled = enabled;
    if (enabled) this.releasePointerLock();
    if (!enabled) this.clearTouch();
  }

  setAimPosition(x: number, z: number): void {
    this._aimX = Math.max(-11.5, Math.min(11.5, x));
    this._aimZ = Math.max(-11.5, Math.min(11.5, z));
  }

  getAimX(): number {
    return this._aimX;
  }

  getAimZ(): number {
    return this._aimZ;
  }

  private clearTouch(): void {
    this._joyPointerId = null;
    this._camDragPointerId = null;
    this._joyX = 0;
    this._joyZ = 0;
    this._joyBase.classList.remove('is-active');
    this._joyBase.style.left = '';
    this._joyBase.style.top = '';
    this._joyBase.style.bottom = '';
    this._joyKnob.style.transform = 'translate3d(0, 0, 0)';
    this._touchButtons.clear();
    for (const k of Object.keys(this._touchActionHeld)) {
      this._touchActionHeld[k] = false;
    }
    for (const el of this._btnEls) el.classList.remove('is-pressed');
  }

  clearAll(): void {
    this._keys.clear();
    this._mouseLeft = false;
    this._mouseRight = false;
    this._camDragPointerId = null;
    this._pendingCamYaw = 0;
    this._pendingCamPitch = 0;
    this._pendingCamZoom = 0;
    this.consumeLatches();
    this.clearTouch();
  }

  consumeLatches(): void {
    this._latched.jump = false;
    this._latched.punch = false;
    this._latched.grab = false;
    this._latched.dropkick = false;
    this._latched.headbutt = false;
    this._latched.specThrow = false;
    this._latchedTouch = false;
  }

  consumeCameraDelta(dt: number): CameraInputDelta {
    let dYaw = this._pendingCamYaw;
    let dPitch = this._pendingCamPitch;
    const dZoom = this._pendingCamZoom;
    this._pendingCamYaw = 0;
    this._pendingCamPitch = 0;
    this._pendingCamZoom = 0;

    if (!this._isBlocked()) {
      const keyOrbitSpeed = 2.3 * this._cameraSensitivity;
      if (this._keys.has('KeyQ')) dYaw -= keyOrbitSpeed * dt;
      if (this._keys.has('KeyC')) dYaw += keyOrbitSpeed * dt;

      // Gamepad right stick orbit + pitch
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (!gp || !gp.connected) continue;
        const rx = gp.axes[2] ?? 0;
        const ry = gp.axes[3] ?? 0;
        if (Math.abs(rx) > 0.18) dYaw -= rx * 2.6 * this._cameraSensitivity * dt;
        if (Math.abs(ry) > 0.18) dPitch += ry * 1.4 * this._cameraSensitivity * dt;
        break;
      }
    }

    this._camDeltaScratch.dYaw = dYaw;
    this._camDeltaScratch.dPitch = dPitch;
    this._camDeltaScratch.dZoom = dZoom;
    return this._camDeltaScratch;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this._canvas.addEventListener('contextmenu', this.onContextMenu);
    this._canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    this._canvas.addEventListener('wheel', this.onCanvasWheel, { passive: false });
    window.addEventListener('mousemove', this.onWindowMouseMove);
    window.addEventListener('pointermove', this.onWindowPointerMove);
    window.addEventListener('pointerup', this.onWindowPointerUp);
    window.addEventListener('pointercancel', this.onWindowPointerUp);

    this._joyZone.addEventListener('pointerdown', this.onJoyDown);
    this._joyZone.addEventListener('pointermove', this.onJoyMove);
    this._joyZone.addEventListener('pointerup', this.onJoyUp);
    this._joyZone.addEventListener('pointercancel', this.onJoyUp);

    if (this._camPad) {
      this._camPad.addEventListener('pointerdown', this.onCamPadDown);
      this._camPad.addEventListener('pointermove', this.onCamPadMove);
      this._camPad.addEventListener('pointerup', this.onCamPadUp);
      this._camPad.addEventListener('pointercancel', this.onCamPadUp);
    }

    for (const el of this._btnEls) {
      el.addEventListener('pointerdown', this.onTouchBtnDown);
      el.addEventListener('pointerup', this.onTouchBtnUp);
      el.addEventListener('pointercancel', this.onTouchBtnUp);
    }
  }

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly onBlur = (): void => {
    this.clearAll();
  };

  private readonly onCanvasWheel = (e: WheelEvent): void => {
    if (this._isBlocked()) return;
    e.preventDefault();
    this._pendingCamZoom += Math.sign(e.deltaY) * 0.09;
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this._isBlocked()) return;
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'Tab' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (code === 'Space') this._latched.jump = true;
      else if (code === 'KeyJ') this._latched.punch = true;
      else if (code === 'KeyK') this._latched.grab = true;
      else if (code === 'KeyE' || code === 'KeyL') this._latched.dropkick = true;
      else if (code === 'KeyF') this._latched.headbutt = true;
      else if (code === 'KeyV') this._onToggleCameraPreset?.();
      else if (code === 'Tab' || code === 'BracketRight') this._onCycleSpectate?.(1);
      else if (code === 'BracketLeft') this._onCycleSpectate?.(-1);
    }
    this._keys.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this._keys.delete(e.code);
  };

  private readonly onCanvasPointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' || this._isBlocked()) return;
    // Middle-click drag or Alt+left drag orbits camera (works even without pointer lock)
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      e.preventDefault();
      this._camDragPointerId = e.pointerId;
      this._camDragLastX = e.clientX;
      this._camDragLastY = e.clientY;
      return;
    }

    // Engage Party Animals-style 360 mouse-look when clicking the game canvas during active play
    if (this._mouseLookEnabled && document.pointerLockElement !== this._canvas) {
      this.requestPointerLockIfEnabled();
    }

    if (e.button === 0) {
      this._mouseLeft = true;
      this._latched.punch = true;
      this._latched.specThrow = true;
    }
    if (e.button === 2) {
      this._mouseRight = true;
      this._latched.grab = true;
    }
  };

  private readonly onWindowMouseMove = (e: MouseEvent): void => {
    if (this._isBlocked() || this._touchEnabled) return;
    if (document.pointerLockElement === this._canvas) {
      // Party Animals 3rd-person mouse-look: moving mouse right rotates view right
      this._pendingCamYaw -= e.movementX * 0.0042 * this._cameraSensitivity;
      this._pendingCamPitch += e.movementY * 0.0028 * this._cameraSensitivity;
    }
  };

  private readonly onWindowPointerMove = (e: PointerEvent): void => {
    if (e.pointerId === this._camDragPointerId && e.pointerType === 'mouse') {
      const dx = e.clientX - this._camDragLastX;
      const dy = e.clientY - this._camDragLastY;
      this._camDragLastX = e.clientX;
      this._camDragLastY = e.clientY;
      this._pendingCamYaw -= dx * 0.0075 * this._cameraSensitivity;
      this._pendingCamPitch += dy * 0.0045 * this._cameraSensitivity;
    }
  };

  private readonly onWindowPointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this._camDragPointerId) {
      this._camDragPointerId = null;
    }
    if (e.pointerType === 'mouse') {
      if (e.button === 0) this._mouseLeft = false;
      if (e.button === 2) this._mouseRight = false;
    }
  };

  private readonly onCamPadDown = (e: PointerEvent): void => {
    if (!this._touchEnabled || this._camDragPointerId !== null) return;
    e.preventDefault();
    this._camDragPointerId = e.pointerId;
    this._camDragLastX = e.clientX;
    this._camDragLastY = e.clientY;
    this._camPad?.setPointerCapture(e.pointerId);
  };

  private readonly onCamPadMove = (e: PointerEvent): void => {
    if (e.pointerId !== this._camDragPointerId) return;
    e.preventDefault();
    const dx = e.clientX - this._camDragLastX;
    const dy = e.clientY - this._camDragLastY;
    this._camDragLastX = e.clientX;
    this._camDragLastY = e.clientY;
    this._pendingCamYaw -= dx * 0.0085 * this._cameraSensitivity;
    this._pendingCamPitch += dy * 0.0048 * this._cameraSensitivity;
  };

  private readonly onCamPadUp = (e: PointerEvent): void => {
    if (e.pointerId === this._camDragPointerId) {
      this._camDragPointerId = null;
    }
  };

  private readonly onJoyDown = (e: PointerEvent): void => {
    if (!this._touchEnabled || this._joyPointerId !== null) return;
    e.preventDefault();
    this._joyPointerId = e.pointerId;
    this._joyZone.setPointerCapture(e.pointerId);

    const rect = this._joyZone.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const half = this._joyBase.offsetWidth / 2 || 60;
    this._joyOriginX = e.clientX;
    this._joyOriginY = e.clientY;
    this._joyBase.style.left = `${localX - half}px`;
    this._joyBase.style.top = `${localY - half}px`;
    this._joyBase.style.bottom = 'auto';
    this._joyBase.classList.add('is-active');
    this._joyX = 0;
    this._joyZ = 0;
  };

  private readonly onJoyMove = (e: PointerEvent): void => {
    if (e.pointerId !== this._joyPointerId) return;
    e.preventDefault();
    const dx = e.clientX - this._joyOriginX;
    const dy = e.clientY - this._joyOriginY;
    const dist = Math.hypot(dx, dy);
    const r = this._joyMaxRadius;
    const clamped = Math.min(dist, r);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0.01 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0.01 ? Math.sin(angle) * clamped : 0;

    this._joyKnob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
    const dead = 0.12;
    const norm = clamped / r;
    if (norm <= dead) {
      this._joyX = 0;
      this._joyZ = 0;
    } else {
      const scaled = (norm - dead) / (1 - dead);
      this._joyX = Math.cos(angle) * scaled;
      this._joyZ = Math.sin(angle) * scaled;
    }
  };

  private readonly onJoyUp = (e: PointerEvent): void => {
    if (e.pointerId !== this._joyPointerId) return;
    this._joyPointerId = null;
    this._joyX = 0;
    this._joyZ = 0;
    this._joyBase.classList.remove('is-active');
    this._joyBase.style.left = '';
    this._joyBase.style.top = '';
    this._joyBase.style.bottom = '';
    this._joyKnob.style.transform = 'translate3d(0, 0, 0)';
  };

  private readonly onTouchBtnDown = (e: PointerEvent): void => {
    if (!this._touchEnabled) return;
    const el = e.currentTarget as HTMLElement;
    const action = el.dataset.action;
    if (!action) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    this._touchButtons.set(e.pointerId, action);
    this._touchActionHeld[action] = true;
    if (
      action === 'jump' ||
      action === 'punch' ||
      action === 'grab' ||
      action === 'dropkick' ||
      action === 'headbutt' ||
      action === 'specThrow'
    ) {
      this._latched[action] = true;
      this._latchedTouch = true;
    }
    el.classList.add('is-pressed');
  };

  private readonly onTouchBtnUp = (e: PointerEvent): void => {
    const el = e.currentTarget as HTMLElement;
    const action = this._touchButtons.get(e.pointerId);
    if (!action) return;
    this._touchButtons.delete(e.pointerId);
    el.classList.remove('is-pressed');
    let stillHeld = false;
    for (const active of this._touchButtons.values()) {
      if (active === action) {
        stillHeld = true;
        break;
      }
    }
    this._touchActionHeld[action] = stillHeld;
  };

  sample(cameraYaw = 0, isSpectating = false, dt = 1 / 60): InputState {
    const s = this.state;
    if (this._isBlocked()) {
      s.moveX = 0;
      s.moveZ = 0;
      s.jump = false;
      s.run = false;
      s.punch = false;
      s.grab = false;
      s.dropkick = false;
      s.headbutt = false;
      s.specThrow = false;
      return s;
    }

    let rawX = 0;
    let rawZ = 0;
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) rawX -= 1;
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) rawX += 1;
    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) rawZ -= 1;
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) rawZ += 1;

    let jump = this._keys.has('Space') || this._latched.jump;
    let run = this._keys.has('ShiftLeft') || this._keys.has('ShiftRight');
    let punch = this._mouseLeft || this._keys.has('KeyJ') || this._latched.punch;
    let grab = this._mouseRight || this._keys.has('KeyK') || this._latched.grab;
    let dropkick = this._keys.has('KeyE') || this._keys.has('KeyL') || this._latched.dropkick;
    let headbutt = this._keys.has('KeyF') || this._latched.headbutt;
    let specThrow = this._latched.specThrow;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (!gp || !gp.connected) continue;
      const ax0 = gp.axes[0] ?? 0;
      const ax1 = gp.axes[1] ?? 0;
      if (Math.hypot(ax0, ax1) > 0.18) {
        rawX = ax0;
        rawZ = ax1;
      }
      if (gp.buttons[0]?.pressed) jump = true;
      if (gp.buttons[2]?.pressed) punch = true;
      if (gp.buttons[1]?.pressed) grab = true;
      if (gp.buttons[3]?.pressed) dropkick = true;
      if (gp.buttons[5]?.pressed) headbutt = true;
      if (gp.buttons[4]?.pressed || gp.buttons[7]?.pressed) run = true;
      break;
    }

    let isTouch = false;
    if (this._touchEnabled) {
      if (Math.hypot(this._joyX, this._joyZ) > 0.01) {
        rawX = this._joyX;
        rawZ = this._joyZ;
        isTouch = true;
      }
      if (this._touchActionHeld.jump) {
        jump = true;
        isTouch = true;
      }
      if (this._touchActionHeld.run) {
        run = true;
        isTouch = true;
      }
      if (this._touchActionHeld.punch) {
        punch = true;
        isTouch = true;
      }
      if (this._touchActionHeld.grab) {
        grab = true;
        isTouch = true;
      }
      if (this._touchActionHeld.dropkick) {
        dropkick = true;
        isTouch = true;
      }
      if (this._touchActionHeld.headbutt) {
        headbutt = true;
        isTouch = true;
      }
      if (this._touchActionHeld.specThrow) {
        specThrow = true;
        isTouch = true;
      }
    }

    const len = Math.hypot(rawX, rawZ);
    if (len > 1) {
      rawX /= len;
      rawZ /= len;
    }

    const cosY = Math.cos(cameraYaw);
    const sinY = Math.sin(cameraYaw);
    const worldX = rawX * cosY + rawZ * sinY;
    const worldZ = -rawX * sinY + rawZ * cosY;

    if (isSpectating) {
      const aimSpeed = 12.0;
      this._aimX = Math.max(-11.5, Math.min(11.5, this._aimX + worldX * aimSpeed * dt));
      this._aimZ = Math.max(-11.5, Math.min(11.5, this._aimZ + worldZ * aimSpeed * dt));
      s.moveX = 0;
      s.moveZ = 0;
      s.aimX = this._aimX;
      s.aimZ = this._aimZ;
      s.specThrow = specThrow || punch || jump;
    } else {
      s.moveX = worldX;
      s.moveZ = worldZ;
      s.aimX = this._aimX;
      s.aimZ = this._aimZ;
      s.specThrow = false;
    }

    s.jump = jump;
    s.run = run;
    s.punch = punch;
    s.grab = grab;
    s.dropkick = dropkick;
    s.headbutt = headbutt;
    s.isTouch = isTouch || this._latchedTouch || this._touchEnabled;
    s.seq += 1;
    return s;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this._canvas.removeEventListener('contextmenu', this.onContextMenu);
    this._canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    this._canvas.removeEventListener('wheel', this.onCanvasWheel);
    window.removeEventListener('mousemove', this.onWindowMouseMove);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    window.removeEventListener('pointerup', this.onWindowPointerUp);
    window.removeEventListener('pointercancel', this.onWindowPointerUp);
  }
}
