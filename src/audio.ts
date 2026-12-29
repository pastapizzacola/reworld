// Procedural Web Audio API soundscape & tactile interaction feedback
// Zero external audio assets; unlocked cleanly on first user gesture.

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let windGain: GainNode | null = null;
let waterGain: GainNode | null = null;
let currentVolume = 0.6;
let currentMuted = false;

function ensureAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;

  if (!ctx) {
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = currentMuted ? 0 : currentVolume;
      masterGain.connect(ctx.destination);

      // Filtered courtyard breeze loop
      const bufLen = ctx.sampleRate * 4;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * (0.4 + 0.25 * Math.sin((i / bufLen) * Math.PI * 2));
      }

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = "lowpass";
      windFilter.frequency.value = 340;
      windGain = ctx.createGain();
      windGain.gain.value = 0.08;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);
      windSrc.start();

      // Gentle reflecting-pool water shimmer
      const waterSrc = ctx.createBufferSource();
      waterSrc.buffer = noiseBuf;
      waterSrc.loop = true;
      const waterFilter = ctx.createBiquadFilter();
      waterFilter.type = "bandpass";
      waterFilter.frequency.value = 1150;
      waterFilter.Q.value = 2.4;
      waterGain = ctx.createGain();
      waterGain.gain.value = 0.028;
      waterSrc.connect(waterFilter);
      waterFilter.connect(waterGain);
      waterGain.connect(masterGain);
      waterSrc.start();
    } catch {
      ctx = null;
      return null;
    }
  }
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

let iosBufferUnlocked = false;

export function unlockAudio(): void {
  const c = ensureAudio();
  if (!c) return;
  if (c.state === "suspended") {
    void c.resume().catch(() => {});
  }
  // iOS Safari requires playing a silent 1-sample buffer inside a user gesture
  if (!iosBufferUnlocked) {
    try {
      const buf = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(c.destination);
      src.start(0);
      iosBufferUnlocked = true;
    } catch {
      // ignore
    }
  }
}

export function setAudioSettings(volume: number, muted: boolean): void {
  currentVolume = Math.min(1, Math.max(0, volume));
  currentMuted = muted;
  if (masterGain && ctx) {
    masterGain.gain.setTargetAtTime(currentMuted ? 0 : currentVolume, ctx.currentTime, 0.04);
  }
}

export function playFootstep(): void {
  const c = ctx;
  if (!c || !masterGain || currentMuted || c.state !== "running") return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(110 + Math.random() * 24, t);
  osc.frequency.exponentialRampToValueAtTime(48, t + 0.075);
  gain.gain.setValueAtTime(0.06, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.09);
}

export function playClick(pitch = 420): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(pitch, t);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + 0.06);
  g.gain.setValueAtTime(0.11, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.08);
}

export function playStoneSlide(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const filter = c.createBiquadFilter();
  const g = c.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(72, t);
  osc.frequency.linearRampToValueAtTime(52, t + 0.7);
  filter.type = "lowpass";
  filter.frequency.value = 180;
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.11, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
  osc.connect(filter);
  filter.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.9);
}

export function playChime(freq = 587.33, dur = 0.6): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  for (const mult of [1, 2.003]) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * mult, t);
    g.gain.setValueAtTime(mult === 1 ? 0.12 : 0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
}

export function playSilverSightToggle(active: boolean): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(active ? 380 : 620, t);
  osc.frequency.exponentialRampToValueAtTime(active ? 760 : 320, t + 0.36);
  g.gain.setValueAtTime(0.09, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.45);
}

export function playRewindPulse(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  [523.25, 392.0, 329.63].forEach((hz, i) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    const start = t + i * 0.08;
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(hz * 0.85, start + 0.45);
    g.gain.setValueAtTime(0.085, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
    osc.connect(g);
    g.connect(masterGain!);
    osc.start(start);
    osc.stop(start + 0.55);
  });
}

export function playAwakeningChord(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  [261.63, 329.63, 392.0, 523.25, 659.25].forEach((hz, i) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    const start = t + i * 0.12;
    osc.frequency.setValueAtTime(hz, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.085, start + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 2.8);
    osc.connect(g);
    g.connect(masterGain!);
    osc.start(start);
    osc.stop(start + 2.9);
  });
}

// =========================================================================
// RE:WORLD v0.4.5-proto — Observatory physical foley (no uniform win chimes)
// =========================================================================

export function playBronzeDetent(pitchOffset = 0): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(640 + pitchOffset, t);
  osc.frequency.exponentialRampToValueAtTime(280 + pitchOffset * 0.5, t + 0.045);
  g.gain.setValueAtTime(0.09, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.06);
}

export function playChairSlide(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const filter = c.createBiquadFilter();
  const g = c.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(98, t);
  osc.frequency.linearRampToValueAtTime(84, t + 0.12);
  filter.type = "bandpass";
  filter.frequency.value = 260;
  filter.Q.value = 1.8;
  g.gain.setValueAtTime(0.045, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
  osc.connect(filter);
  filter.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.14);
}

export function playRopePull(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(210, t);
  osc.frequency.exponentialRampToValueAtTime(310, t + 0.06);
  g.gain.setValueAtTime(0.04, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.09);
}

export function playGlassSlot(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  [1180, 1740].forEach((hz, idx) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(hz * 0.96, t + 0.18);
    g.gain.setValueAtTime(idx === 0 ? 0.07 : 0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(g);
    g.connect(masterGain!);
    osc.start(t);
    osc.stop(t + 0.24);
  });
}

export function playChainTension(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  for (let i = 0; i < 4; i++) {
    const st = t + i * 0.09;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(220 + i * 45, st);
    osc.frequency.exponentialRampToValueAtTime(140, st + 0.07);
    g.gain.setValueAtTime(0.032, st);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.08);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(st);
    osc.stop(st + 0.09);
  }
}

export function playCounterweightDrop(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + 0.65);
  g.gain.setValueAtTime(0.16, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.76);
}

export function playHeavyWallGrind(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const filter = c.createBiquadFilter();
  const g = c.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(62, t);
  osc.frequency.linearRampToValueAtTime(48, t + 1.4);
  filter.type = "lowpass";
  filter.frequency.value = 160;
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.12, t + 0.14);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
  osc.connect(filter);
  filter.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 1.6);
}

export function playLockedMechanism(dir: -1 | 1): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "triangle";
  const f = dir > 0 ? 195 : 152;
  osc.frequency.setValueAtTime(f, t);
  osc.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.14);
  g.gain.setValueAtTime(0.1, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.18);
}

export function playDistantWaterChannel(): void {
  const c = ensureAudio();
  if (!c || !masterGain || currentMuted) return;
  const t = c.currentTime;
  const bufLen = Math.floor(c.sampleRate * 2.2);
  const buf = c.createBuffer(1, bufLen, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.6;
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(340, t);
  filter.frequency.exponentialRampToValueAtTime(680, t + 1.4);
  filter.Q.value = 1.6;
  const g = c.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.11, t + 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.15);
  src.connect(filter);
  filter.connect(g);
  g.connect(masterGain);
  src.start(t);
  src.stop(t + 2.2);
}
