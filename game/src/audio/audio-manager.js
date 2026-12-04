// Audio: original synthesized effects via Web Audio API. No audio files,
// no network. Everything starts after the first user gesture (autoplay
// policy); the game plays fine with audio blocked or muted.

let ctx = null;
let master = null;
let muted = false;
let volume = 0.7;
let amb = null; // ambient drone nodes, started after the first gesture

export function initAudio(settings) {
  muted = Boolean(settings?.muted);
  volume = settings?.volume ?? 0.7;
}

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  master.connect(ctx.destination);
  return ctx;
}

export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
  startAmbience();
}

/** Test/QA introspection: is audio available, and what is its state? */
export function audioState() {
  const AC = window.AudioContext ?? window.webkitAudioContext;
  return {
    supported: Boolean(AC),
    state: ctx ? ctx.state : 'no-context',
    muted,
    volume,
    ambience: Boolean(amb),
  };
}

/** Gentle ambient drone: two detuned low sines under a slow LFO swell.
 * Starts only after a user gesture (autoplay policy); every call is
 * guarded so a blocked autoplay can never break the game. */
export function startAmbience() {
  try {
    const c = ensureContext();
    if (!c || amb || muted) return;
    const o1 = c.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = 55;
    const o2 = c.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 82.4;
    const g = c.createGain();
    g.gain.value = 0.014;
    const lfo = c.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 0.008;
    lfo.connect(lfoGain);
    lfoGain.connect(g.gain);
    o1.connect(g);
    o2.connect(g);
    g.connect(master);
    o1.start();
    o2.start();
    lfo.start();
    amb = { o1, o2, lfo, g };
  } catch {
    /* audio unavailable: the game continues silent */
  }
}

export function stopAmbience() {
  try {
    if (!amb) return;
    amb.o1.stop();
    amb.o2.stop();
    amb.lfo.stop();
    amb.g.disconnect();
    amb = null;
  } catch {
    amb = null;
  }
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : volume;
  if (!muted) startAmbience();
}

export function setVolume(value) {
  volume = Math.max(0, Math.min(1, value));
  if (master) master.gain.value = muted ? 0 : volume;
}

function beep(freq, durationMs, type = 'sine', gainValue = 0.12, slideTo = null) {
  const c = ensureContext();
  if (!c || muted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + durationMs / 1000);
  g.gain.setValueAtTime(gainValue, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + durationMs / 1000);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + durationMs / 1000 + 0.02);
}

export const sfx = {
  click() {
    beep(660, 60, 'square', 0.05);
  },
  travel() {
    beep(220, 500, 'sawtooth', 0.06, 440);
  },
  scanPulse() {
    beep(880, 140, 'sine', 0.09, 1320);
  },
  scanSuccess() {
    beep(523, 120, 'sine', 0.1);
    setTimeout(() => beep(784, 160, 'sine', 0.1), 120);
  },
  scanFail() {
    beep(220, 180, 'sine', 0.08, 160);
  },
  discovery() {
    beep(523, 120, 'sine', 0.1);
    setTimeout(() => beep(659, 120, 'sine', 0.1), 110);
    setTimeout(() => beep(880, 240, 'sine', 0.1), 220);
  },
  mission() {
    beep(392, 140, 'triangle', 0.09);
    setTimeout(() => beep(523, 200, 'triangle', 0.09), 130);
  },
  dock() {
    beep(392, 160, 'triangle', 0.07);
    setTimeout(() => beep(523, 220, 'triangle', 0.07), 150);
  },
};
