"use client";

import { useSyncExternalStore } from "react";

// Adaptive profile: SceneVoice learns from how the user behaves, on this device only.
//
// Each rule watches one behaviour signal and makes one small, reversible change.
// Every change is announced when it happens and listed in Settings with an Undo,
// so the user always knows and controls what the interface has learned.
//
//   Signal                                              Adaptation
//   "Repeat" pressed soon after a result (x2)           speak 10% slower
//   "Read text" pressed after a result with text (x2)   read all text lines automatically
//   Voice stopped within 4 s of a result (x3)           shorter summaries

const KEY = "scenevoice.profile";
const THRESHOLDS = { repeat: 2, readText: 2, earlyStop: 3 };

const EMPTY = {
  counts: { repeat: 0, readText: 0, earlyStop: 0 },
  prefs: { readAllText: false, concise: false },
  rateAdjust: 0,
  learned: [], // [{ id, message, at }]
  scans: 0,
};

let profile = EMPTY;
let loaded = false;
const listeners = new Set();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || "null");
    if (saved) profile = { ...EMPTY, ...saved, counts: { ...EMPTY.counts, ...saved.counts }, prefs: { ...EMPTY.prefs, ...saved.prefs } };
  } catch {
    profile = EMPTY;
  }
}

function save(next) {
  profile = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    // storage unavailable: learning still works for this session
  }
  listeners.forEach((listener) => listener());
}

export function getProfile() {
  load();
  return profile;
}

function learn(id, message, patch) {
  const now = new Date().toLocaleDateString([], { day: "numeric", month: "short" });
  save({
    ...profile,
    ...patch,
    learned: [...profile.learned.filter((l) => l.id !== id), { id, message, at: now }],
  });
  return message;
}

/**
 * Record a behaviour signal. Returns a sentence to announce when the profile adapts, else "".
 * ctx: { sinceResultMs, resultTextLines, rate }
 */
export function observe(signal, ctx = {}) {
  load();
  const recent = ctx.sinceResultMs != null && ctx.sinceResultMs < 15000;
  const counts = { ...profile.counts };

  if (signal === "scan") {
    save({ ...profile, scans: profile.scans + 1 });
    return "";
  }
  if (signal === "repeat" && recent) {
    counts.repeat += 1;
    if (counts.repeat >= THRESHOLDS.repeat && ctx.rate > 0.75) {
      return learn("slower", "You often ask me to repeat, so I will speak a little slower.", {
        counts: { ...counts, repeat: 0 },
        rateAdjust: Math.round((profile.rateAdjust - 0.1) * 10) / 10,
      });
    }
  } else if (signal === "readText" && recent && ctx.resultTextLines > 2 && !profile.prefs.readAllText) {
    counts.readText += 1;
    if (counts.readText >= THRESHOLDS.readText) {
      return learn("readAllText", "You often ask for the text, so I will now read all of it automatically.", {
        counts: { ...counts, readText: 0 },
        prefs: { ...profile.prefs, readAllText: true },
      });
    }
  } else if (signal === "earlyStop" && ctx.sinceResultMs != null && ctx.sinceResultMs < 4000 && !profile.prefs.concise) {
    counts.earlyStop += 1;
    if (counts.earlyStop >= THRESHOLDS.earlyStop) {
      return learn("concise", "You often stop me early, so I will keep summaries shorter.", {
        counts: { ...counts, earlyStop: 0 },
        prefs: { ...profile.prefs, concise: true },
      });
    }
  } else {
    return "";
  }
  save({ ...profile, counts });
  return "";
}

/** Undo one learned adaptation. */
export function forget(id) {
  load();
  const patch = {};
  if (id === "slower") patch.rateAdjust = 0;
  if (id === "readAllText") patch.prefs = { ...profile.prefs, readAllText: false };
  if (id === "concise") patch.prefs = { ...profile.prefs, concise: false };
  save({ ...profile, ...patch, learned: profile.learned.filter((l) => l.id !== id) });
}

export function resetProfile() {
  save({ ...EMPTY, scans: profile.scans });
}

/** Speech rate after adaptation, clamped to a comfortable range. */
export function effectiveRate(baseRate) {
  load();
  return Math.min(1.8, Math.max(0.6, baseRate + profile.rateAdjust));
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useProfile() {
  return useSyncExternalStore(subscribe, getProfile, () => EMPTY);
}
