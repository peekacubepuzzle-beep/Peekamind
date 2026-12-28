import { GameSettings } from './types';

/**
 * 100% procedural Web Audio synthesizer for Peekamind.
 * Warm toy-marimba, celesta chimes, wooden snaps, gentle chirps,
 * and subtle world ambience with zero external audio files.
 */
class PeekamindAudioManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientInterval: number | null = null;
  private activeAmbientNote = 261.63;
  private settings: Pick<GameSettings, 'musicVolume' | 'sfxVolume' | 'muted' | 'haptics'> = {
    musicVolume: 0.35,
    sfxVolume: 0.7,
    muted: false,
    haptics: true,
  };

  public applySettings(s: Pick<GameSettings, 'musicVolume' | 'sfxVolume' | 'muted' | 'haptics'>) {
    this.settings = { ...s };
    if (this.musicGain && this.ctx) {
      const target = s.muted ? 0 : s.musicVolume * 0.16;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
    if (this.sfxGain && this.ctx) {
      const target = s.muted ? 0 : s.sfxVolume * 0.45;
      this.sfxGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.applySettings(this.settings);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setWorldAmbience(baseFreq: number) {
    this.activeAmbientNote = baseFreq;
    if (this.ambientInterval) {
      window.clearInterval(this.ambientInterval);
      this.ambientInterval = null;
    }
    if (typeof window === 'undefined') return;
    const pentatonic = [1, 1.125, 1.25, 1.5, 1.667, 2];
    let step = 0;
    this.ambientInterval = window.setInterval(() => {
      if (this.settings.muted || this.settings.musicVolume <= 0.01) return;
      if (document.hidden || !this.ctx || this.ctx.state !== 'running' || !this.musicGain) return;
      const ratio = pentatonic[(step * 2 + (step % 3)) % pentatonic.length];
      step += 1;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(this.activeAmbientNote * ratio * (step % 4 === 0 ? 0.5 : 1), now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.18, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.9);
    }, 2200);
  }

  public stopAmbience() {
    if (this.ambientInterval) {
      window.clearInterval(this.ambientInterval);
      this.ambientInterval = null;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.25,
    delay = 0,
    slideTo?: number,
  ) {
    if (this.settings.muted || this.settings.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public vibrate(pattern: number | number[]) {
    if (!this.settings.haptics || this.settings.muted) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported browsers
      }
    }
  }

  public playClick() {
    const jitter = 0.96 + Math.random() * 0.08;
    this.playTone(540 * jitter, 0.065, 'triangle', 0.2, 0, 680 * jitter);
  }

  public playPlaceCube() {
    const jitter = 0.95 + Math.random() * 0.1;
    this.playTone(320 * jitter, 0.09, 'sine', 0.3, 0, 440 * jitter);
    this.playTone(640 * jitter, 0.07, 'triangle', 0.14, 0.025);
    this.vibrate(14);
  }

  public playMechanical() {
    this.playTone(190, 0.07, 'square', 0.08, 0, 140);
    this.playTone(380, 0.06, 'triangle', 0.12, 0.05, 520);
  }

  public playCoin() {
    this.playTone(987.77, 0.12, 'sine', 0.22, 0);
    this.playTone(1318.5, 0.18, 'sine', 0.18, 0.055);
  }

  public playChirp() {
    this.playTone(520, 0.08, 'sine', 0.22, 0, 760);
    this.playTone(760, 0.1, 'sine', 0.16, 0.07, 940);
  }

  public playHint() {
    this.playTone(523.25, 0.18, 'sine', 0.18, 0);
    this.playTone(659.25, 0.22, 'sine', 0.16, 0.08);
  }

  public playGentleMiss() {
    // Warm, non-harsh descending interval
    this.playTone(330, 0.16, 'triangle', 0.2, 0, 293.66);
    this.playTone(261.63, 0.24, 'sine', 0.18, 0.08);
    this.vibrate([18, 30, 18]);
  }

  public playSuccess() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.36, 'triangle', 0.26, i * 0.085);
      this.playTone(n * 2, 0.28, 'sine', 0.09, i * 0.085 + 0.02);
    });
    this.vibrate([20, 40, 35]);
  }

  public playAchievement() {
    const notes = [587.33, 739.99, 880, 1174.66, 1396.91];
    notes.forEach((n, i) => {
      this.playTone(n, 0.42, 'sine', 0.22, i * 0.095);
    });
  }

  public playTransition() {
    this.playTone(392, 0.16, 'sine', 0.12, 0, 587.33);
  }
}

export const audioManager = new PeekamindAudioManager();
