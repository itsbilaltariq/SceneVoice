"use client";

import { useSyncExternalStore } from "react";

// Wrapper around the Web Speech API (speechSynthesis).
// Long text is split into sentences: Chrome stops a single utterance after ~15 s,
// and short chunks let Pause / Stop react immediately.

let snapshot = { speaking: false, paused: false };
const listeners = new Set();
let generation = 0;

function emit(patch) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function speechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function splitSentences(text) {
  const parts = text.match(/[^.!?]+[.!?]+["”’)]*|[^.!?]+$/g) || [text];
  const chunks = [];
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    const last = chunks[chunks.length - 1];
    if (last && last.length + part.length < 140) chunks[chunks.length - 1] = `${last} ${part}`;
    else chunks.push(part);
  }
  return chunks;
}

export const speech = {
  speak(text, { rate = 1, voiceURI = "", interrupt = true, queue = false } = {}) {
    if (!speechSupported() || !text) return;
    const synth = window.speechSynthesis;
    if (!queue && !interrupt && (synth.speaking || synth.pending)) return;
    // queue: play after whatever is being said now, instead of cutting it off
    if (!queue) {
      generation += 1;
      synth.cancel();
    }
    const id = generation;
    if (synth.paused) synth.resume();
    const voice = voiceURI ? synth.getVoices().find((v) => v.voiceURI === voiceURI) : null;
    const chunks = splitSentences(text);
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.rate = rate;
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = "en-US";
      }
      if (index === 0) {
        utterance.onstart = () => {
          if (id === generation) emit({ speaking: true, paused: false });
        };
      }
      if (index === chunks.length - 1) {
        const done = () => {
          if (id === generation) emit({ speaking: false, paused: false });
        };
        utterance.onend = done;
        utterance.onerror = done;
      }
      synth.speak(utterance);
    });
  },
  stop() {
    if (!speechSupported()) return;
    generation += 1;
    window.speechSynthesis.cancel();
    emit({ speaking: false, paused: false });
  },
  pause() {
    if (!speechSupported()) return;
    window.speechSynthesis.pause();
    emit({ paused: true });
  },
  resume() {
    if (!speechSupported()) return;
    window.speechSynthesis.resume();
    emit({ paused: false });
  },
};

const SERVER_STATE = { speaking: false, paused: false };

export function useSpeechState() {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => SERVER_STATE
  );
}

// ---- Voices ---------------------------------------------------------------

let voices = [];
const voiceListeners = new Set();

function readVoices() {
  const next = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang?.toLowerCase().startsWith("en"))
    .map((v) => ({ voiceURI: v.voiceURI, name: v.name, lang: v.lang, local: v.localService }));
  if (next.length !== voices.length || next.some((v, i) => v.voiceURI !== voices[i]?.voiceURI)) {
    voices = next;
    voiceListeners.forEach((listener) => listener());
  }
}

function subscribeVoices(listener) {
  voiceListeners.add(listener);
  if (speechSupported()) {
    readVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", readVoices);
  }
  return () => {
    voiceListeners.delete(listener);
    if (speechSupported()) window.speechSynthesis.removeEventListener?.("voiceschanged", readVoices);
  };
}

const NO_VOICES = [];

export function useVoices() {
  return useSyncExternalStore(
    subscribeVoices,
    () => voices,
    () => NO_VOICES
  );
}
