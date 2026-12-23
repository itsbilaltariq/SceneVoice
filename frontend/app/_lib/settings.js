"use client";

import { useSyncExternalStore } from "react";

// User preferences, persisted in localStorage and shared through a tiny external store
// so every component reads the same values without prop drilling.

const KEY = "scenevoice.settings";

export const DEFAULT_SETTINGS = {
  theme: "midnight", // midnight | daylight | contrast
  textScale: "md", // md | lg | xl
  reduceMotion: false,
  speak: true, // built-in voice; turn off when a screen reader is reading the live region
  rate: 1,
  voiceURI: "",
  verbosity: "short", // short | detailed
  earcons: true,
  haptics: true,
  liveInterval: 3, // seconds between live-mode checks
  showBoxes: true,
  adaptive: true, // learn from behaviour (on this device only)
  onboarded: false,
};

let state = DEFAULT_SETTINGS;
let loaded = false;
const listeners = new Set();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || "{}");
    state = { ...DEFAULT_SETTINGS, ...saved };
    // The pre-paint script may have chosen "contrast" from the OS preference.
    if (!saved.theme) state.theme = document.documentElement.dataset.theme || DEFAULT_SETTINGS.theme;
  } catch {
    state = DEFAULT_SETTINGS;
  }
}

function applyToDocument(settings) {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.scale = settings.textScale;
  if (settings.reduceMotion) root.dataset.motion = "reduce";
  else delete root.dataset.motion;
}

export function getSettings() {
  load();
  return state;
}

export function updateSettings(patch) {
  load();
  state = { ...state, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage can be unavailable in private windows; the setting still applies this session
  }
  applyToDocument(state);
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings() {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULT_SETTINGS);
}
