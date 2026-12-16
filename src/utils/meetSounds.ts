export type MeetSoundName =
  | 'join'
  | 'leave'
  | 'micOn'
  | 'micOff'
  | 'handRaise'
  | 'micGranted'
  | 'chat'
  | 'reaction'
  | 'present'
  | 'poll';

class MeetSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private enabled = true;
  private volume = 0.65;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedEnabled = window.localStorage.getItem('kls_sounds_enabled');
        const savedVol = window.localStorage.getItem('kls_sounds_volume');
        if (savedEnabled !== null) this.enabled = savedEnabled === 'true';
        if (savedVol !== null) {
          const parsed = Number(savedVol);
          if (!Number.isNaN(parsed)) this.volume = Math.max(0, Math.min(1, parsed));
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  private ensureAudioGraph(): { ctx: AudioContext; dry: GainNode; wet: GainNode } | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.masterGain || !this.reverbInput) {
      const ctx = this.ctx;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, ctx.currentTime);
      compressor.release.setValueAtTime(0.15, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.volume, ctx.currentTime);

      // Soft ambient delay/reverb tail for natural Google Meet bell warmth
      const wetInput = ctx.createGain();
      wetInput.gain.setValueAtTime(0.22, ctx.currentTime);

      const delayA = ctx.createDelay(0.5);
      delayA.delayTime.setValueAtTime(0.072, ctx.currentTime);
      const delayB = ctx.createDelay(0.5);
      delayB.delayTime.setValueAtTime(0.128, ctx.currentTime);

      const dampA = ctx.createBiquadFilter();
      dampA.type = 'lowpass';
      dampA.frequency.setValueAtTime(1800, ctx.currentTime);

      const feedback = ctx.createGain();
      feedback.gain.setValueAtTime(0.26, ctx.currentTime);

      wetInput.connect(delayA);
      delayA.connect(dampA);
      dampA.connect(delayB);
      delayB.connect(feedback);
      feedback.connect(delayA);

      dampA.connect(compressor);
      delayB.connect(compressor);

      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.masterGain = master;
      this.reverbInput = wetInput;
    }

    this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    return { ctx: this.ctx, dry: this.masterGain, wet: this.reverbInput };
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    try {
      window.localStorage.setItem('kls_sounds_enabled', String(next));
    } catch {
      // ignore
    }
  }

  public setVolume(next: number): void {
    this.volume = Math.max(0, Math.min(1, next));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    try {
      window.localStorage.setItem('kls_sounds_volume', String(this.volume));
    } catch {
      // ignore
    }
  }

  /**
   * Warm acoustic marimba/glass bell note using sine fundamental + subtle octave shimmer,
   * smooth attack envelope, exponential decay, and damped low-pass warmth.
   */
  private playBellNote(
    freq: number,
    startOffset: number,
    duration: number,
    peakGain: number,
    options?: { endFreq?: number; shimmer?: number; attack?: number; wetSend?: number },
  ): void {
    if (!this.enabled || this.volume <= 0.01) return;
    const graph = this.ensureAudioGraph();
    if (!graph) return;

    const { ctx, dry, wet } = graph;
    const now = ctx.currentTime + startOffset;
    const attack = options?.attack ?? 0.014;
    const shimmer = options?.shimmer ?? 0.14;
    const wetSend = options?.wetSend ?? 0.45;

    const fundamental = ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(freq, now);
    if (options?.endFreq && options.endFreq !== freq) {
      fundamental.frequency.exponentialRampToValueAtTime(options.endFreq, now + duration * 0.75);
    }

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);
    if (options?.endFreq && options.endFreq !== freq) {
      overtone.frequency.exponentialRampToValueAtTime(options.endFreq * 2, now + duration * 0.75);
    }

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(shimmer, now);

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.setValueAtTime(Math.min(2600, freq * 3.5), now);
    warmthFilter.Q.setValueAtTime(0.7, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.max(0.0005, peakGain), now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const wetTap = ctx.createGain();
    wetTap.gain.setValueAtTime(wetSend, now);

    fundamental.connect(warmthFilter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(warmthFilter);

    warmthFilter.connect(env);
    env.connect(dry);
    env.connect(wetTap);
    wetTap.connect(wet);

    fundamental.start(now);
    overtone.start(now);
    fundamental.stop(now + duration + 0.03);
    overtone.stop(now + duration + 0.03);
  }

  public play(name: MeetSoundName): void {
    switch (name) {
      case 'join':
        // Authentic Google Meet warm crystalline two-note chime (F#4 -> C#5 -> E5)
        this.playBellNote(369.99, 0, 0.24, 0.14, { shimmer: 0.12, wetSend: 0.55 });
        this.playBellNote(554.37, 0.085, 0.34, 0.16, { shimmer: 0.16, wetSend: 0.6 });
        break;
      case 'leave':
        // Soft descending Meet leave chime (E5 -> B4)
        this.playBellNote(587.33, 0, 0.18, 0.13, { shimmer: 0.08, wetSend: 0.45 });
        this.playBellNote(440.0, 0.095, 0.32, 0.14, { shimmer: 0.06, wetSend: 0.5 });
        break;
      case 'micOn':
        // Subtle tactile muted upward pop
        this.playBellNote(480, 0, 0.075, 0.085, {
          endFreq: 640,
          attack: 0.008,
          shimmer: 0.05,
          wetSend: 0.12,
        });
        break;
      case 'micOff':
        // Subtle tactile downward mute pop
        this.playBellNote(540, 0, 0.08, 0.08, {
          endFreq: 380,
          attack: 0.008,
          shimmer: 0.04,
          wetSend: 0.1,
        });
        break;
      case 'handRaise':
        // Gentle translucent Meet hand-raise bell (C5 -> G5)
        this.playBellNote(523.25, 0, 0.19, 0.12, { shimmer: 0.12, wetSend: 0.5 });
        this.playBellNote(783.99, 0.085, 0.3, 0.14, { shimmer: 0.15, wetSend: 0.55 });
        break;
      case 'micGranted':
        // Encouraging soft 3-note permission chime (E5 -> G#5 -> B5)
        this.playBellNote(659.25, 0, 0.15, 0.12, { shimmer: 0.12, wetSend: 0.45 });
        this.playBellNote(830.61, 0.07, 0.17, 0.13, { shimmer: 0.14, wetSend: 0.5 });
        this.playBellNote(987.77, 0.14, 0.28, 0.14, { shimmer: 0.15, wetSend: 0.55 });
        break;
      case 'chat':
        // Ultra-soft droplet notification
        this.playBellNote(740, 0, 0.085, 0.07, {
          endFreq: 932,
          attack: 0.007,
          shimmer: 0.05,
          wetSend: 0.2,
        });
        break;
      case 'reaction':
        // Whisper-light sparkle
        this.playBellNote(880, 0, 0.075, 0.055, {
          endFreq: 1174,
          attack: 0.006,
          shimmer: 0.08,
          wetSend: 0.25,
        });
        break;
      case 'present':
        // Clean presentation chime
        this.playBellNote(493.88, 0, 0.16, 0.12, { shimmer: 0.1, wetSend: 0.45 });
        this.playBellNote(739.99, 0.08, 0.26, 0.14, { shimmer: 0.14, wetSend: 0.5 });
        break;
      case 'poll':
        // Soft classroom poll bell
        this.playBellNote(587.33, 0, 0.16, 0.12, { shimmer: 0.1, wetSend: 0.45 });
        this.playBellNote(880.0, 0.085, 0.26, 0.13, { shimmer: 0.12, wetSend: 0.5 });
        break;
    }
  }
}

export const meetSounds = new MeetSoundEngine();
