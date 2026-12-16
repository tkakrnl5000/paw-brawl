export type ProfileKind = 'pc' | 'mobile';
export type ProfileMode = 'auto' | ProfileKind;

export interface RenderQuality {
  profile: ProfileKind;
  maxDpr: number;
  shadows: boolean;
  contactShadows: boolean;
  fov: number;
  dynamicScale: boolean;
  minScale: number;
}

export function detectDeviceProfile(): ProfileKind {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = navigator.maxTouchPoints > 0;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  if (coarse && hasTouch) return 'mobile';
  if (hasTouch && shortSide <= 820) return 'mobile';
  return 'pc';
}

export function resolveQuality(mode: ProfileMode): RenderQuality {
  const profile: ProfileKind = mode === 'auto' ? detectDeviceProfile() : mode;
  if (profile === 'mobile') {
    const cores = navigator.hardwareConcurrency || 4;
    return {
      profile: 'mobile',
      maxDpr: cores <= 4 ? 1.25 : 1.4,
      shadows: false,
      contactShadows: true,
      fov: 60,
      dynamicScale: true,
      minScale: 0.75,
    };
  }
  return {
    profile: 'pc',
    maxDpr: 2.0,
    shadows: true,
    contactShadows: false,
    fov: 58,
    dynamicScale: false,
    minScale: 1.0,
  };
}

export class DynamicScaler {
  private _scale = 1.0;
  private _emaMs = 16.6;
  private _sampleCount = 0;
  private _enabled = false;
  private _minScale = 0.75;

  configure(enabled: boolean, minScale: number): void {
    this._enabled = enabled;
    this._minScale = minScale;
    this._scale = 1.0;
    this._emaMs = 16.6;
    this._sampleCount = 0;
  }

  get scale(): number {
    return this._scale;
  }

  /** Returns true when resolution scale changed. */
  record(frameMs: number): boolean {
    if (!this._enabled) return false;
    const clamped = Math.min(60, Math.max(4, frameMs));
    this._emaMs = this._emaMs * 0.9 + clamped * 0.1;
    this._sampleCount += 1;
    if (this._sampleCount < 45) return false;
    this._sampleCount = 0;

    const prev = this._scale;
    if (this._emaMs > 21.5) {
      this._scale = Math.max(this._minScale, Math.round((this._scale - 0.12) * 100) / 100);
    } else if (this._emaMs < 14.0 && this._scale < 1.0) {
      this._scale = Math.min(1.0, Math.round((this._scale + 0.08) * 100) / 100);
    }
    return this._scale !== prev;
  }
}
