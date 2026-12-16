import type { CombatEventType } from '@party/shared';

/**
 * Zero-asset procedural Web Audio SFX synthesizer for crisp Party Animals-style
 * brawler impacts, slips, explosions, splashes, and fanfare.
 */
export class SoundEngine {
  private _ctx: AudioContext | null = null;
  private _noiseBuffer: AudioBuffer | null = null;
  private _muted = false;
  private _volume = 0.55;

  setMuted(muted: boolean): void {
    this._muted = muted;
  }

  isMuted(): boolean {
    return this._muted;
  }

  unlock(): void {
    if (this._muted) return;
    if (!this._ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this._ctx = new AudioCtor();
      this.buildNoiseBuffer();
    }
    if (this._ctx.state === 'suspended') {
      void this._ctx.resume();
    }
  }

  private buildNoiseBuffer(): void {
    if (!this._ctx) return;
    const len = Math.floor(this._ctx.sampleRate * 0.6);
    const buf = this._ctx.createBuffer(1, len, this._ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buf;
  }

  play(type: CombatEventType, power = 1): void {
    if (this._muted) return;
    if (!this._ctx) this.unlock();
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const vol = this._volume * Math.min(1.3, Math.max(0.5, power));

    switch (type) {
      case 'hit':
        this.playTone(ctx, now, 'triangle', 210, 72, 0.09, vol * 0.45);
        this.playNoise(ctx, now, 0.065, 1100, 'bandpass', vol * 0.35);
        break;
      case 'heavy_hit':
        this.playTone(ctx, now, 'sine', 165, 42, 0.16, vol * 0.68);
        this.playTone(ctx, now, 'sawtooth', 320, 95, 0.09, vol * 0.28);
        this.playNoise(ctx, now, 0.11, 800, 'lowpass', vol * 0.48);
        break;
      case 'headbutt':
        this.playTone(ctx, now, 'sine', 340, 145, 0.11, vol * 0.5);
        this.playTone(ctx, now + 0.02, 'triangle', 190, 88, 0.09, vol * 0.35);
        break;
      case 'ko':
        this.playTone(ctx, now, 'sine', 150, 48, 0.22, vol * 0.6);
        this.playTone(ctx, now + 0.05, 'triangle', 740, 1120, 0.16, vol * 0.28);
        this.playTone(ctx, now + 0.14, 'triangle', 980, 1420, 0.18, vol * 0.24);
        break;
      case 'grab':
        this.playTone(ctx, now, 'sine', 280, 420, 0.07, vol * 0.3);
        break;
      case 'throw':
      case 'throw_item':
        this.playNoise(ctx, now, 0.13, 1400, 'bandpass', vol * 0.28);
        this.playTone(ctx, now, 'sine', 240, 520, 0.11, vol * 0.25);
        break;
      case 'jump':
      case 'climb':
        this.playTone(ctx, now, 'sine', 240, 490, 0.09, vol * 0.26);
        break;
      case 'slip':
        this.playTone(ctx, now, 'sine', 420, 1180, 0.12, vol * 0.36);
        this.playTone(ctx, now + 0.11, 'sine', 1050, 260, 0.18, vol * 0.34);
        break;
      case 'explode':
        this.playTone(ctx, now, 'sawtooth', 120, 28, 0.36, vol * 0.65);
        this.playNoise(ctx, now, 0.38, 420, 'lowpass', vol * 0.65);
        break;
      case 'splash':
      case 'ringout':
      case 'wave':
        this.playNoise(ctx, now, 0.32, 680, 'bandpass', vol * 0.45);
        this.playTone(ctx, now, 'sine', 190, 70, 0.22, vol * 0.28);
        break;
      case 'ice_crack':
        this.playNoise(ctx, now, 0.14, 2400, 'highpass', vol * 0.38);
        this.playTone(ctx, now, 'square', 820, 320, 0.08, vol * 0.18);
        break;
      case 'goal':
      case 'round_win':
        this.playTone(ctx, now, 'triangle', 523.25, 523.25, 0.14, vol * 0.35);
        this.playTone(ctx, now + 0.11, 'triangle', 659.25, 659.25, 0.14, vol * 0.35);
        this.playTone(ctx, now + 0.22, 'triangle', 783.99, 783.99, 0.16, vol * 0.38);
        this.playTone(ctx, now + 0.34, 'triangle', 1046.5, 1046.5, 0.32, vol * 0.42);
        break;
      case 'wake':
        this.playTone(ctx, now, 'sine', 380, 620, 0.1, vol * 0.22);
        break;
    }
  }

  private playTone(
    ctx: AudioContext,
    start: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    dur: number,
    gainVal: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainVal, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private playNoise(
    ctx: AudioContext,
    start: number,
    dur: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    gainVal: number,
  ): void {
    if (!this._noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
    src.stop(start + dur + 0.02);
  }
}
