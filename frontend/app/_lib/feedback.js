"use client";

// Non-speech feedback: short "earcons" (Web Audio tones) and vibration.
// They confirm an action instantly, before the slower spoken result arrives.

let context = null;

function tone(frequencies, { duration = 0.1, type = "sine", gap = 0.08, volume = 0.07 } = {}) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    context ??= new AudioCtx();
    if (context.state === "suspended") context.resume();
    const start = context.currentTime;
    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = start + index * gap;
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + duration + 0.03);
    });
  } catch {
    // audio is optional
  }
}

const PATTERNS = {
  capture: () => tone([740], { duration: 0.07, type: "triangle" }),
  success: () => tone([523.25, 783.99], { duration: 0.14 }),
  change: () => tone([987.77], { duration: 0.08, type: "triangle", volume: 0.05 }),
  error: () => tone([329.63, 246.94], { duration: 0.2, gap: 0.14 }),
  toggle: () => tone([880], { duration: 0.05, type: "triangle", volume: 0.05 }),
};

const VIBRATIONS = { capture: 15, success: [20, 60, 20], error: [80, 50, 80], change: 25, toggle: 10 };

export function cue(kind, settings) {
  if (typeof window === "undefined") return;
  if (settings?.earcons !== false) PATTERNS[kind]?.();
  if (settings?.haptics !== false && navigator.vibrate) {
    try {
      navigator.vibrate(VIBRATIONS[kind] ?? 10);
    } catch {
      // ignore
    }
  }
}
