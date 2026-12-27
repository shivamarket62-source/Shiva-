import { GameEvent, WeaponId } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.6;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  playEvent(ev: GameEvent, quiet = false): void {
    const volScale = quiet ? 0.35 : 1.0;
    switch (ev.type) {
      case 'shot':
        this.playShot(ev.weapon, volScale);
        break;
      case 'hit':
        this.playHit(ev.heavy, ev.shielded, volScale);
        break;
      case 'wall_hit':
        this.playImpact(ev.wood, volScale);
        break;
      case 'crate_break':
        this.playCrateBreak(volScale);
        break;
      case 'barrel_explode':
        this.playExplosion(volScale);
        break;
      case 'dash':
        this.playDash(volScale);
        break;
      case 'reload_start':
        this.playClick(380, 0.06, 0.08 * volScale);
        break;
      case 'reload_done':
        this.playClick(640, 0.07, 0.1 * volScale);
        break;
      case 'pickup':
        this.playPickup(volScale);
        break;
      case 'kill':
        this.playKill(volScale);
        break;
      case 'round_end':
        this.playRoundFanfare(ev.winnerId === 0, volScale);
        break;
      case 'match_end':
        this.playMatchFanfare(ev.winnerId === 0, volScale);
        break;
      default:
        break;
    }
  }

  private playShot(weapon: WeaponId, volScale: number): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const pitchVar = 0.92 + Math.random() * 0.16;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = weapon === 'sniper' ? 'lowpass' : 'bandpass';
    const baseFreq = weapon === 'shotgun' ? 680 : weapon === 'sniper' ? 900 : weapon === 'smg' ? 1900 : 1250;
    filter.frequency.setValueAtTime(baseFreq * pitchVar, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + (weapon === 'sniper' ? 0.24 : 0.1));
    filter.Q.value = weapon === 'smg' ? 1.4 : 0.9;

    const gain = ctx.createGain();
    const peak = (weapon === 'sniper' ? 0.28 : weapon === 'shotgun' ? 0.3 : weapon === 'smg' ? 0.13 : 0.18) * volScale;
    const dur = weapon === 'sniper' ? 0.26 : weapon === 'shotgun' ? 0.22 : weapon === 'smg' ? 0.08 : 0.13;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);

    // Punchy low thump oscillator
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const startHz = (weapon === 'sniper' ? 210 : weapon === 'shotgun' ? 150 : 190) * pitchVar;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + dur * 0.75);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(peak * 0.75, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  private playHit(heavy: boolean, shielded: boolean, volScale: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = shielded ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(shielded ? 880 : heavy ? 420 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(shielded ? 440 : 160, now + (heavy ? 0.11 : 0.06));
    const gain = ctx.createGain();
    gain.gain.setValueAtTime((heavy ? 0.2 : 0.12) * volScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.12 : 0.07));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private playImpact(wood: boolean, volScale: number): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = wood ? 540 + Math.random() * 140 : 2100 + Math.random() * 500;
    filter.Q.value = wood ? 1.5 : 2.5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.055 * volScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.06);
  }

  private playCrateBreak(volScale: number): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.19 * volScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.25);
  }

  private playExplosion(volScale: number): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 0.55);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.38 * volScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.6);

    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(115, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.32 * volScale, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    boom.connect(bGain);
    bGain.connect(ctx.destination);
    boom.start(now);
    boom.stop(now + 0.5);
  }

  private playDash(volScale: number): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11 * volScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.18);
  }

  private playClick(freq: number, dur: number, vol: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private playPickup(volScale: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523, 659, 784].forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      const gain = ctx.createGain();
      const t = now + idx * 0.045;
      gain.gain.setValueAtTime(0.1 * volScale, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  private playKill(volScale: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.25);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16 * volScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private playRoundFanfare(win: boolean, volScale: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = win ? [392, 523.25, 659.25] : [311.13, 277.18, 220];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      const gain = ctx.createGain();
      const t = now + i * 0.09;
      gain.gain.setValueAtTime(0.13 * volScale, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  private playMatchFanfare(win: boolean, volScale: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = win ? [392, 523.25, 659.25, 783.99] : [349.23, 311.13, 261.63, 196];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      const gain = ctx.createGain();
      const t = now + i * 0.11;
      gain.gain.setValueAtTime(0.16 * volScale, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }
}

export const sound = new SoundEngine();
