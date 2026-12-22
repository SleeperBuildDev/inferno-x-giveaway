/**
 * INFERNO X Audio Engine
 * - Looping low-volume BGM track (`assets/bgm-dixie-phonk.mp3`) with stage volume swells,
 *   impact ducking on 1v1 Ball Crashes, smart mobile autoplay/first-tap unlock, and visibility pause.
 * - Pure Web Audio API one-shot SFX (comet join, hyperdrive ticks, 10..1 bass/sonar,
 *   1v1 ball crash shatter, winner fanfare). No synthetic drone pad so zero clash with BGM!
 */

export type AudioStage =
  | 'calm'
  | 'ignition'
  | 'hyperdrive'
  | 'final10'
  | 'roulette'
  | 'crowned';

const BGM_ELEMENT_ID = 'inferno-x-bgm-audio';

const STAGE_BGM_VOLUME: Record<AudioStage, number> = {
  calm: 0.16,
  ignition: 0.16,
  hyperdrive: 0.22,
  final10: 0.22,
  roulette: 0.22,
  crowned: 0.15,
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmAudio: HTMLAudioElement | null = null;

  private enabled = false;
  private userMuted = false;
  private currentStage: AudioStage = 'calm';

  private volumeRampRaf: number | null = null;
  private duckRestoreTimer: number | null = null;
  private listeners = new Set<(enabled: boolean) => void>();

  // Lifecycle handlers (ensures zero duplicate listeners across HMR / StrictMode)
  private unlockCleanup: (() => void) | null = null;
  private visibilityCleanup: (() => void) | null = null;
  private initializedRefCount = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public subscribe(listener: (enabled: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.enabled);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.enabled);
    }
  }

  private getBgmUrl(): string {
    const base = import.meta.env.BASE_URL || '/';
    return `${base}assets/bgm-dixie-phonk.mp3`;
  }

  private ensureBgmAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;

    if (this.bgmAudio && document.contains(this.bgmAudio)) {
      return this.bgmAudio;
    }

    const existing = document.getElementById(BGM_ELEMENT_ID) as HTMLAudioElement | null;
    if (existing) {
      this.bgmAudio = existing;
      this.bgmAudio.loop = true;
      this.bgmAudio.preload = 'auto';
      return this.bgmAudio;
    }

    const audio = document.createElement('audio');
    audio.id = BGM_ELEMENT_ID;
    audio.setAttribute('data-role', 'inferno-bgm');
    audio.src = this.getBgmUrl();
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = STAGE_BGM_VOLUME[this.currentStage];
    audio.muted = false;
    audio.setAttribute('playsinline', '');
    audio.style.display = 'none';
    document.body.appendChild(audio);

    this.bgmAudio = audio;
    return audio;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private cancelVolumeRamp(): void {
    if (this.volumeRampRaf !== null) {
      window.cancelAnimationFrame(this.volumeRampRaf);
      this.volumeRampRaf = null;
    }
  }

  private rampBgmVolume(targetVol: number, durationMs = 420): void {
    const audio = this.bgmAudio;
    if (!audio || typeof window === 'undefined') return;
    this.cancelVolumeRamp();

    const clampedTarget = Math.max(0, Math.min(0.25, targetVol));
    const startVol = audio.volume;
    if (durationMs <= 16 || Math.abs(clampedTarget - startVol) < 0.003) {
      audio.volume = clampedTarget;
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      audio.volume = Math.max(0, Math.min(0.25, startVol + (clampedTarget - startVol) * eased));
      if (t < 1) {
        this.volumeRampRaf = window.requestAnimationFrame(tick);
      } else {
        this.volumeRampRaf = null;
      }
    };
    this.volumeRampRaf = window.requestAnimationFrame(tick);
  }

  private duckBgmForImpact(isFinal: boolean): void {
    if (!this.bgmAudio || !this.enabled) return;
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }

    const duckVol = isFinal ? 0.06 : 0.09;
    this.rampBgmVolume(duckVol, 55);

    this.duckRestoreTimer = window.setTimeout(() => {
      this.duckRestoreTimer = null;
      if (this.enabled && !this.userMuted) {
        this.rampBgmVolume(STAGE_BGM_VOLUME[this.currentStage], 520);
      }
    }, isFinal ? 560 : 300);
  }

  private clearUnlockListeners(): void {
    if (this.unlockCleanup) {
      this.unlockCleanup();
      this.unlockCleanup = null;
    }
  }

  private attachUnlockListeners(): void {
    if (typeof window === 'undefined' || this.unlockCleanup || this.userMuted || this.enabled) {
      return;
    }

    const onFirstPointerDown = (ev: PointerEvent) => {
      if (this.userMuted || this.enabled) {
        this.clearUnlockListeners();
        return;
      }
      // Avoid double-toggle when the user's very first tap is directly on the Header Sound button
      const target = ev.target as Element | null;
      if (target?.closest?.('[data-sound-toggle="true"]')) {
        return;
      }
      this.clearUnlockListeners();
      void this.startAudioEngine(false);
    };

    const onFirstKeyDown = () => {
      if (this.userMuted || this.enabled) {
        this.clearUnlockListeners();
        return;
      }
      this.clearUnlockListeners();
      void this.startAudioEngine(false);
    };

    window.addEventListener('pointerdown', onFirstPointerDown, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstKeyDown, { capture: true, passive: true });

    this.unlockCleanup = () => {
      window.removeEventListener('pointerdown', onFirstPointerDown, { capture: true });
      window.removeEventListener('keydown', onFirstKeyDown, { capture: true });
    };
  }

  private attachVisibilityHandler(): void {
    if (typeof document === 'undefined' || this.visibilityCleanup) return;

    const onVisibilityChange = () => {
      const audio = this.bgmAudio;
      if (!audio) return;
      if (document.hidden) {
        if (!audio.paused) {
          audio.pause();
        }
      } else if (this.enabled && !this.userMuted) {
        audio.muted = false;
        audio.volume = STAGE_BGM_VOLUME[this.currentStage];
        void audio.play().catch(() => {
          // If browser requires fresh gesture after backgrounding, wait cleanly
        });
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    this.visibilityCleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  /**
   * Initialize smart autoplay + visibility lifecycle (call once in App.tsx mount effect).
   * Attempts low-volume playback immediately; if blocked by autoplay policy, starts on
   * the user's very first pointer/key interaction unless they explicitly muted.
   */
  public initAutoplay(): () => void {
    this.initializedRefCount += 1;
    this.ensureBgmAudio();
    this.attachVisibilityHandler();

    if (!this.userMuted && !this.enabled) {
      void this.tryAutoplayOnMount();
    }

    return () => {
      this.initializedRefCount = Math.max(0, this.initializedRefCount - 1);
      if (this.initializedRefCount === 0) {
        this.clearUnlockListeners();
        if (this.visibilityCleanup) {
          this.visibilityCleanup();
          this.visibilityCleanup = null;
        }
        if (this.duckRestoreTimer !== null) {
          window.clearTimeout(this.duckRestoreTimer);
          this.duckRestoreTimer = null;
        }
        this.cancelVolumeRamp();
        if (this.bgmAudio && !this.bgmAudio.paused) {
          this.bgmAudio.pause();
        }
      }
    };
  }

  private async tryAutoplayOnMount(): Promise<void> {
    if (this.userMuted || this.enabled || typeof document === 'undefined' || document.hidden) {
      if (!this.userMuted && !this.enabled) {
        this.attachUnlockListeners();
      }
      return;
    }

    const audio = this.ensureBgmAudio();
    if (!audio) return;

    // Arm unlock listeners immediately so even an instant tap before play() settles unlocks cleanly
    this.attachUnlockListeners();

    audio.muted = false;
    audio.loop = true;
    audio.volume = STAGE_BGM_VOLUME[this.currentStage];

    try {
      await audio.play();
      // Autoplay succeeded!
      if (this.userMuted) {
        audio.pause();
        return;
      }
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.65, now, 0.08);
      }
      this.enabled = true;
      this.clearUnlockListeners();
      this.emit();
    } catch {
      // Blocked by autoplay policy — only keep muted state if a user gesture didn't already unlock it
      if (!this.enabled && !this.userMuted && audio.paused) {
        this.enabled = false;
        this.emit();
        this.attachUnlockListeners();
      }
    }
  }

  private async startAudioEngine(playConfirmTone: boolean): Promise<boolean> {
    this.userMuted = false;
    this.clearUnlockListeners();

    const audio = this.ensureBgmAudio();
    const ctx = this.ensureContext();

    if (ctx && this.masterGain) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.65, now, 0.08);
      } catch {
        // Continue with HTMLAudio BGM even if WebAudio resume is constrained
      }
    }

    let bgmStarted = false;
    if (audio) {
      audio.loop = true;
      audio.muted = false;
      audio.volume = STAGE_BGM_VOLUME[this.currentStage];
      try {
        await audio.play();
        bgmStarted = true;
      } catch {
        bgmStarted = false;
      }
    }

    if (bgmStarted || (ctx && ctx.state === 'running')) {
      this.enabled = true;
      if (playConfirmTone) {
        this.playSoftConfirm();
      }
      this.emit();
      return true;
    }

    this.enabled = false;
    this.emit();
    this.attachUnlockListeners();
    return false;
  }

  public async setEnabled(next: boolean): Promise<boolean> {
    if (next) {
      return this.startAudioEngine(true);
    }

    // Explicit mute: disable BOTH BGM and Web Audio SFX and prevent first-tap re-enable
    this.userMuted = true;
    this.enabled = false;
    this.clearUnlockListeners();

    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
    this.cancelVolumeRamp();

    if (this.bgmAudio) {
      this.bgmAudio.muted = true;
      if (!this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }

    this.emit();
    return false;
  }

  public async toggle(): Promise<boolean> {
    return this.setEnabled(!this.enabled);
  }

  /** Smoothly adjusts BGM energy volume across giveaway stages (calm/ignition -> hyperdrive/battle -> crowned) */
  public setPadEnergy(level: AudioStage): void {
    this.currentStage = level;
    if (!this.bgmAudio || !this.enabled || this.userMuted) return;
    if (this.duckRestoreTimer !== null) return;
    this.rampBgmVolume(STAGE_BGM_VOLUME[level], 650);
  }

  private playSoftConfirm(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.12);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  /** Comet whoosh + golden crystalline chime when a user enters orbit */
  public playCometJoin(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;

    const bufferLen = Math.floor(this.ctx.sampleRate * 0.45);
    const noiseBuffer = this.ctx.createBuffer(1, bufferLen, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferLen) * Math.PI);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.22);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.44);
    filter.Q.setValueAtTime(2.6, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.16, now + 0.14);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);

    const chimeNotes = [587.33, 880.0];
    chimeNotes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + 0.14 + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  }

  /** Crisp clock tick pulse during hyperdrive (T-60s..T-11s) */
  public playHyperdriveTick(urgent = false): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(urgent ? 1320 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 440 : 360, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(urgent ? 0.16 : 0.09, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Heavy cinematic sub-bass drop + rising sonar ping on 10..1 */
  public playFinalCountdownHit(second: number): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const intensity = 1 + (10 - Math.max(1, Math.min(10, second))) * 0.06;

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118 * intensity * 0.9, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.34);

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.36, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.45);

    const pingFreq = 440 + (10 - Math.max(1, Math.min(10, second))) * 52;
    const ping = this.ctx.createOscillator();
    const pingGain = this.ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(pingFreq, now);

    pingGain.gain.setValueAtTime(0.0001, now);
    pingGain.gain.linearRampToValueAtTime(0.2, now + 0.008);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    ping.connect(pingGain);
    pingGain.connect(this.masterGain);
    ping.start(now);
    ping.stop(now + 0.38);
  }

  /** Ascending gravitational sweep + harmonic lock as Profile Balls align for battle */
  public playAlignSweep(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.95);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.95);
    filter.Q.setValueAtTime(3.2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.2);

    [587.33, 880.0, 1174.66].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + 0.85 + idx * 0.045;
      const chime = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(freq, start);
      cGain.gain.setValueAtTime(0.0001, start);
      cGain.gain.linearRampToValueAtTime(0.09, start + 0.015);
      cGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      chime.connect(cGain);
      cGain.connect(this.masterGain);
      chime.start(start);
      chime.stop(start + 0.48);
    });
  }

  /** Subtle quick whoosh when a new challenger steps into the 1v1 duel stage */
  public playBattleStep(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Punchy 1v1 Ball Clash impact + brief BGM ducking so crash SFX punch cleanly */
  public playBallCrash(isFinal = false): void {
    if (!this.enabled) return;
    this.duckBgmForImpact(isFinal);

    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const boost = isFinal ? 1.38 : 1.0;

    // 1. Punchy sub-bass impact thump
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isFinal ? 175 : 150, now);
    sub.frequency.exponentialRampToValueAtTime(isFinal ? 28 : 38, now + (isFinal ? 0.55 : 0.24));

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(Math.min(0.55, 0.34 * boost), now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 0.65 : 0.28));

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + (isFinal ? 0.68 : 0.3));

    // 2. Metallic resonant clash partials
    const clashFreqs = isFinal ? [480, 865, 1340, 1920] : [540, 990, 1520];
    clashFreqs.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + (isFinal ? 0.42 : 0.18));

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime((0.085 / (idx + 1)) * boost, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 0.45 : 0.2));

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + (isFinal ? 0.48 : 0.22));
    });

    // 3. Glass / ember shatter crackle burst
    const shatterDur = isFinal ? 0.52 : 0.26;
    const bufferLen = Math.floor(this.ctx.sampleRate * shatterDur);
    const noiseBuffer = this.ctx.createBuffer(1, bufferLen, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferLen; i++) {
      const progress = i / bufferLen;
      const env = Math.pow(1 - progress, 1.8);
      const crackle = Math.random() > 0.68 ? 1.0 : 0.25;
      data[i] = (Math.random() * 2 - 1) * env * crackle;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(isFinal ? 2600 : 3200, now);
    hp.frequency.exponentialRampToValueAtTime(1100, now + shatterDur);
    hp.Q.setValueAtTime(1.4, now);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(Math.min(0.32, 0.2 * boost), now + 0.01);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + shatterDur);

    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
  }

  /** Crisp roulette tick */
  public playRouletteTick(progress = 0): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, progress));

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 620 + clamped * 560;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, now + 0.045);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14 + clamped * 0.08, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Radiant harmonic gold fanfare chord + supernova impact on winner coronation */
  public playWinnerFanfare(): void {
    if (!this.enabled) return;
    this.duckBgmForImpact(true);

    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(140, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.7);
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.linearRampToValueAtTime(0.42, now + 0.015);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    boom.connect(boomGain);
    boomGain.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.9);

    const chord = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      const harmonic = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, t);
      filter.frequency.exponentialRampToValueAtTime(1100, t + 2.2);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);

      osc.connect(filter);
      harmonic.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      harmonic.start(t);
      osc.stop(t + 2.5);
      harmonic.stop(t + 2.5);
    });
  }

  /** Subtle tactile UI click */
  public playUiTap(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.03);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }
}

export const soundEngine = new SoundEngine();
