/**
 * INFERNO X Procedural Web Audio Synthesizer
 * Zero external MP3 dependencies. Starts muted to respect mobile/Telegram WebView autoplay policy.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private padFilter: BiquadFilterNode | null = null;
  private enabled = false;
  private listeners = new Set<(enabled: boolean) => void>();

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

  public async setEnabled(next: boolean): Promise<boolean> {
    if (next === this.enabled) return this.enabled;

    if (next) {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return false;
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
      } catch {
        return false;
      }
      this.enabled = true;
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.65, now, 0.08);
      this.startCosmicPad();
      this.playSoftConfirm();
    } else {
      this.enabled = false;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
      }
      this.stopCosmicPad();
    }

    this.emit();
    return this.enabled;
  }

  public async toggle(): Promise<boolean> {
    return this.setEnabled(!this.enabled);
  }

  private startCosmicPad(): void {
    if (!this.ctx || !this.masterGain || this.padOscs.length > 0) return;
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(1.2, now);

    const padGain = this.ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, now);
    padGain.gain.linearRampToValueAtTime(0.075, now + 1.4);

    filter.connect(padGain);
    padGain.connect(this.masterGain);

    // Warm D-minor/fifth cosmic drone (D2, A2, F#3 detuned softly)
    const freqs = [73.42, 110.0, 146.83];
    const types: OscillatorType[] = ['sine', 'triangle', 'sine'];
    const detunes = [-4, 0, 5];

    this.padOscs = freqs.map((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = types[idx];
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(detunes[idx], now);
      osc.connect(filter);
      osc.start(now);
      return osc;
    });

    this.padFilter = filter;
    this.padGain = padGain;
  }

  private stopCosmicPad(): void {
    if (!this.ctx || this.padOscs.length === 0) return;
    const now = this.ctx.currentTime;
    const oldOscs = this.padOscs;
    const oldGain = this.padGain;
    this.padOscs = [];
    this.padGain = null;
    this.padFilter = null;

    if (oldGain) {
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }

    window.setTimeout(() => {
      for (const osc of oldOscs) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore already stopped
        }
      }
      oldGain?.disconnect();
    }, 350);
  }

  /** Shift ambient cosmic pad filter tension with countdown stage */
  public setPadEnergy(level: 'calm' | 'ignition' | 'hyperdrive' | 'final10' | 'roulette' | 'crowned'): void {
    if (!this.ctx || !this.padFilter || !this.padGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const freqMap: Record<typeof level, number> = {
      calm: 220,
      ignition: 340,
      hyperdrive: 540,
      final10: 780,
      roulette: 960,
      crowned: 420,
    };
    const gainMap: Record<typeof level, number> = {
      calm: 0.065,
      ignition: 0.085,
      hyperdrive: 0.105,
      final10: 0.12,
      roulette: 0.11,
      crowned: 0.08,
    };
    this.padFilter.frequency.setTargetAtTime(freqMap[level], now, 0.35);
    this.padGain.gain.setTargetAtTime(gainMap[level], now, 0.35);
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

    // 1. Filtered noise whoosh sweep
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

    // 2. Twin harmonic chime (D5 -> A5)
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

    // Sub-bass cinematic boom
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

    // Metallic gold sonar ping (pitch climbs from 10 down to 1)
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

    // 1. Rising cosmic sweep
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

    // 2. Crisp crystalline lock chord at peak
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

  /** Punchy 1v1 Ball Clash impact: sub-bass thump + metallic clash + glass/ember shatter crackle */
  public playBallCrash(isFinal = false): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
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
      // Granular crackle spikes for crisp shard shatter texture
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

  /** Crisp roulette spotlight tick; progress 0..1 shifts pitch upward toward lock */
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
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;

    // 1. Supernova low impact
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

    // 2. Heroic rising gold chord (D4, F#4, A4, D5, F#5, A5)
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
