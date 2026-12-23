"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { effectiveRate, getProfile, observe } from "../_lib/adaptive";
import { analyze, fetchHealth, sendFeedback } from "../_lib/api";
import { cue } from "../_lib/feedback";
import { captureImage, captureVideo, readImageFile } from "../_lib/image";
import { composeChange, composeNarration, readTextNarration } from "../_lib/narration";
import { getSettings, updateSettings, useSettings } from "../_lib/settings";
import { speech, speechSupported, useSpeechState } from "../_lib/speech";
import ControlDock from "./ControlDock";
import { HelpDialog, SettingsDialog, WelcomeDialog } from "./Dialogs";
import InsightTabs from "./InsightTabs";
import NarrationCard from "./NarrationCard";
import PipelineCard from "./PipelineCard";
import TopBar from "./TopBar";
import Viewfinder, { SAMPLES } from "./Viewfinder";

const HELP_SPOKEN =
  "SceneVoice help. Press Space or D to describe the scene. R reads the text. A repeats the last message. P pauses or resumes. S stops the voice. L turns live mode on or off. O switches between brief and detailed results. V starts a voice command. U chooses a photo. Question mark opens the help on screen.";
const WELCOME_SPOKEN =
  "Welcome to SceneVoice. Point your camera at something, then press Space, or the big Describe scene button. You will hear the objects, any text, and a short summary. Press H at any time to hear the help.";
const LIVE_RECENT_MS = 8000;
const MAX_HISTORY = 12;

const noopSubscribe = () => () => {};

/** Speech rate including what the adaptive profile has learned. */
function voiceRate(settings) {
  return settings.adaptive ? effectiveRate(settings.rate) : settings.rate;
}

/** Narration preferences learned by the adaptive profile. */
function learnedPrefs(settings) {
  return settings.adaptive ? getProfile().prefs : {};
}

function timeNow() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function makeId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function isInteractive(element) {
  if (!element || element === document.body) return false;
  const tag = element.tagName;
  if (["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A", "VIDEO"].includes(tag) || element.isContentEditable) return true;
  const role = element.getAttribute("role");
  return ["button", "radio", "tab", "switch", "checkbox", "slider", "link"].includes(role);
}

function isTextEntry(element) {
  if (!element) return false;
  const tag = element.tagName;
  return (tag === "INPUT" && !["range", "checkbox", "radio", "button"].includes(element.type)) || tag === "TEXTAREA" || tag === "SELECT" || element.isContentEditable;
}

function useHealth() {
  const [health, setHealth] = useState(null);
  useEffect(() => {
    let stopped = false;
    let timer;
    const poll = async () => {
      try {
        const data = await fetchHealth();
        if (stopped) return;
        setHealth({ ...data, online: true });
        const settled = Object.values(data.models || {}).every((m) => m.state !== "loading" && m.state !== "idle");
        timer = setTimeout(poll, settled ? 15000 : 2500);
      } catch {
        if (stopped) return;
        setHealth({ online: false });
        timer = setTimeout(poll, 4000);
      }
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  return health;
}

export default function SceneApp() {
  const settings = useSettings();
  const { speaking, paused } = useSpeechState();
  const health = useHealth();
  const voiceSupported = useSyncExternalStore(
    noopSubscribe,
    () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
    () => false
  );

  const videoRef = useRef(null);
  const imgRef = useRef(null);
  const fileInputRef = useRef(null);
  const streamRef = useRef(null);
  const busyRef = useRef(false);
  const lastSpokenRef = useRef("");
  const handlersRef = useRef({});
  const recognitionRef = useRef(null);
  const autoDescribeRef = useRef(false);
  const facingRef = useRef("environment");

  const [source, setSource] = useState("camera");
  const [camera, setCamera] = useState({ state: "idle", error: null });
  const [uploaded, setUploaded] = useState(null);
  const [sampleId, setSampleId] = useState(SAMPLES[0].id);
  const [pinned, setPinned] = useState(null);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [liveOverlay, setLiveOverlay] = useState(null);
  const [live, setLive] = useState(false);
  const [liveLine, setLiveLine] = useState("");
  const [status, setStatus] = useState({ tone: "idle", text: "Ready. Press Space or tap Describe scene." });
  const [announcement, setAnnouncement] = useState({ text: "", n: 0 });
  const [highlight, setHighlight] = useState(null);
  const [listening, setListening] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [feedback, setFeedback] = useState({});
  const [session, setSession] = useState({ scans: 0, totalMs: 0 });

  const sample = SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0];
  const still = source === "upload" ? uploaded : source === "sample" ? { url: sample.src, name: sample.label } : null;

  // ---- Output: speech, screen reader and status line ---------------------------

  const say = useCallback((text, { tone = "idle", status: statusText, voice = true, interrupt = true, remember = true } = {}) => {
    const s = getSettings();
    setStatus({ tone, text: statusText ?? text });
    setAnnouncement((a) => ({ text, n: a.n + 1 }));
    if (remember) lastSpokenRef.current = text;
    if (voice && s.speak) speech.speak(text, { rate: voiceRate(s), voiceURI: s.voiceURI, interrupt });
  }, []);

  // ---- Adaptive behaviour ---------------------------------------------------------

  const lastResultAtRef = useRef(null);
  const sinceResult = () => (lastResultAtRef.current == null ? null : performance.now() - lastResultAtRef.current);

  /** Feed a behaviour signal to the adaptive profile; announce any adaptation it makes. */
  const learnFrom = (signal, ctx = {}) => {
    const s = getSettings();
    if (!s.adaptive) return;
    const message = observe(signal, { sinceResultMs: sinceResult(), rate: voiceRate(s), ...ctx });
    if (message) {
      setTimeout(() => {
        setAnnouncement((a) => ({ text: message, n: a.n + 1 }));
        setStatus({ tone: "ok", text: `Adapted: ${message} You can undo this in Settings.` });
        if (s.speak) speech.speak(message, { rate: voiceRate(getSettings()), voiceURI: s.voiceURI, queue: true });
      }, 50);
    }
  };

  // ---- Camera --------------------------------------------------------------------

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamera({ state: "idle", error: null });
  }, []);

  const startCamera = useCallback(async (facing = facingRef.current) => {
    if (!window.isSecureContext) {
      setCamera({ state: "error", error: "insecure" });
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera({ state: "error", error: "missing" });
      return;
    }
    setCamera({ state: "starting", error: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      facingRef.current = facing;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }
      setCamera({ state: "ready", error: null });
    } catch (error) {
      const name = error?.name;
      const kind =
        name === "NotAllowedError" || name === "SecurityError"
          ? "blocked"
          : name === "NotReadableError" || name === "AbortError"
            ? "busy"
            : "missing";
      setCamera({ state: "error", error: kind });
      const s = getSettings();
      if (s.speak && kind === "blocked") speech.speak("Camera access is blocked. You can allow it in the browser, or choose a photo instead.", { rate: s.rate, voiceURI: s.voiceURI });
    }
  }, []);

  useEffect(() => {
    // Deferred so React's dev double-mount does not open the camera twice.
    const timer = setTimeout(() => startCamera(), 0);
    const streams = streamRef;
    return () => {
      clearTimeout(timer);
      streams.current?.getTracks().forEach((track) => track.stop());
    };
  }, [startCamera]);

  const switchCamera = () => {
    const next = facingRef.current === "environment" ? "user" : "environment";
    startCamera(next);
    say(next === "user" ? "Front camera" : "Back camera", { voice: true });
  };

  // ---- Sources -------------------------------------------------------------------

  const openPicker = () => fileInputRef.current?.click();

  const changeSource = (next) => {
    if (next === source) {
      if (next === "upload") openPicker();
      return;
    }
    setPinned(null);
    setLiveOverlay(null);
    if (next !== "camera") {
      setLive(false);
      stopCamera();
    }
    setSource(next);
    if (next === "camera") {
      startCamera();
      say("Camera", { voice: false, status: "Camera selected. Press Space to describe what it sees." });
    } else if (next === "upload") {
      if (!uploaded) openPicker();
      say("Photo", { voice: false, status: uploaded ? `Photo: ${uploaded.name}. Press Space to describe it.` : "Choose a photo to describe." });
    } else {
      say(`Samples. ${sample.label} selected.`, { voice: false, status: `Sample: ${sample.label}. Press Space to describe it.` });
    }
  };

  const loadFile = async (file) => {
    try {
      const image = await readImageFile(file);
      setPinned(null);
      setLive(false);
      if (source === "camera") stopCamera();
      setUploaded(image);
      setSource("upload");
      autoDescribeRef.current = true;
      say(`Photo loaded. Describing it now.`, { voice: false, status: `Photo loaded: ${image.name}` });
    } catch (error) {
      cue("error", getSettings());
      say(error.message, { tone: "warn" });
    }
  };

  const pickSample = (id) => {
    if (id === sampleId && !pinned) {
      describe();
      return;
    }
    setPinned(null);
    setSampleId(id);
    autoDescribeRef.current = true;
  };

  const onImageLoad = () => {
    if (autoDescribeRef.current) {
      autoDescribeRef.current = false;
      handlersRef.current.describe?.();
    }
  };

  useEffect(() => {
    const onPaste = (event) => {
      const file = [...(event.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
      if (file) {
        event.preventDefault();
        handlersRef.current.loadFile?.(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  // ---- Describe ------------------------------------------------------------------

  const grab = () => {
    if (source === "camera" && !pinned) return captureVideo(videoRef.current);
    if (source === "camera" && pinned) return captureVideo(videoRef.current) ?? captureImage(imgRef.current);
    return captureImage(imgRef.current);
  };

  const describe = async () => {
    const s = getSettings();
    if (busyRef.current) {
      say("Still working on the last scene.", { tone: "loading", interrupt: false });
      return;
    }
    let capture = grab();
    if (!capture && source !== "camera" && imgRef.current) {
      // The photo may still be decoding (e.g. a key press right after picking a sample).
      await imgRef.current.decode().catch(() => {});
      capture = grab();
    }
    if (!capture) {
      cue("error", s);
      say(
        source === "camera"
          ? camera.state === "error"
            ? "The camera is not available. Choose a photo or a sample instead."
            : "The camera is not ready yet. Try again in a moment."
          : source === "upload"
            ? "Choose a photo first. Press U to browse."
            : "The sample is still loading. Try again in a moment.",
        { tone: "warn" }
      );
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setElapsed(0);
    setLive(false);
    setLiveOverlay(null);
    setLiveLine("");
    cue("capture", s);
    speech.stop();

    const id = makeId();
    let imageKey = still?.url;
    if (source === "camera") {
      setPinned({ url: capture.image, key: id });
      imageKey = id;
    } else if (pinned) {
      imageKey = pinned.key;
    }
    setStatus({ tone: "loading", text: "Looking at the scene…" });
    setAnnouncement((a) => ({ text: "Looking at the scene", n: a.n + 1 }));

    try {
      const data = await analyze({ image: capture.image, tasks: ["objects", "text", "describe"] });
      const next = {
        id,
        imageKey,
        scanId: data.scan_id,
        objects: Array.isArray(data.objects) ? data.objects : [],
        text: Array.isArray(data.text) ? data.text : [],
        description: typeof data.description === "string" ? data.description : "",
        source: data.description_source,
        sourceLabel: data.description_model,
        frame: data.frame ?? capture.frame,
        timings: data.processing_ms ?? {},
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
        at: timeNow(),
        thumb: capture.thumb,
        image: capture.image,
      };
      next.narration = composeNarration(next, s.verbosity, learnedPrefs(s));
      setResult(next);
      setHistory((items) => [next, ...items].slice(0, MAX_HISTORY));
      setSession((x) => ({ scans: x.scans + 1, totalMs: x.totalMs + (next.timings.total || 0) }));
      const counts = `Found ${next.objects.length} ${next.objects.length === 1 ? "object" : "objects"} and ${next.text.length} text ${next.text.length === 1 ? "line" : "lines"} in ${((next.timings.total || 0) / 1000).toFixed(1)} s.`;
      cue(next.objects.length || next.text.length || next.description ? "success" : "error", s);
      say(next.narration, {
        tone: next.warnings.length ? "warn" : "ok",
        status: next.warnings.length ? `${counts} ${next.warnings[0]}` : counts,
      });
      lastResultAtRef.current = performance.now();
      learnFrom("scan");
    } catch (error) {
      cue("error", s);
      say(error.message, { tone: "error" });
      if (source === "camera") setPinned(null);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!busy) return;
    const started = performance.now();
    const timer = setInterval(() => setElapsed(Math.floor((performance.now() - started) / 1000)), 500);
    return () => clearInterval(timer);
  }, [busy]);

  // ---- Other actions -------------------------------------------------------------

  const readText = () => {
    const s = getSettings();
    say(readTextNarration(result), { tone: result?.text.length ? "ok" : "idle" });
    if (result?.text.length) cue("toggle", s);
    learnFrom("readText", { resultTextLines: result?.text.length || 0 });
  };

  const replay = () => {
    if (!lastSpokenRef.current) {
      say("Nothing to repeat yet. Describe a scene first.");
      return;
    }
    say(lastSpokenRef.current, { status: "Repeating the last message." });
    learnFrom("repeat");
  };

  const stop = () => {
    if (speaking) learnFrom("earlyStop");
    speech.stop();
    setStatus({ tone: "idle", text: "Voice stopped." });
  };

  const togglePause = () => {
    if (!speechSupported()) return;
    if (paused) speech.resume();
    else if (speaking) speech.pause();
  };

  const setVerbosity = (verbosity) => {
    updateSettings({ verbosity });
    cue("toggle", getSettings());
    if (result) {
      const narration = composeNarration(result, verbosity, learnedPrefs(getSettings()));
      const updated = { ...result, narration };
      setResult(updated);
      setHistory((items) => items.map((item) => (item.id === updated.id ? updated : item)));
      say(narration, { status: verbosity === "detailed" ? "Detailed results." : "Brief results." });
    } else {
      say(verbosity === "detailed" ? "Detailed results" : "Brief results");
    }
  };

  const toggleVerbosity = () => setVerbosity(getSettings().verbosity === "short" ? "detailed" : "short");

  const toggleLive = () => {
    const s = getSettings();
    if (live) {
      setLive(false);
      setLiveOverlay(null);
      setLiveLine("");
      cue("toggle", s);
      say("Live mode off.");
      return;
    }
    if (source !== "camera" || camera.state !== "ready") {
      say("Live mode needs the camera. Switch to the camera first.", { tone: "warn" });
      return;
    }
    setPinned(null);
    setLive(true);
    cue("toggle", s);
    say("Live mode on. I will tell you when something new comes into view.");
  };

  const speakHelp = () => say(HELP_SPOKEN, { status: "Reading the help aloud." });

  const restore = (item) => {
    setPinned({ url: item.image, key: item.id });
    setLive(false);
    setResult({ ...item, imageKey: item.id });
    say(item.narration, { status: `Showing the scan from ${item.at}.` });
  };

  const backToLive = () => {
    setPinned(null);
    say(source === "camera" ? "Back to the live camera." : "Back to the current image.", { voice: false });
  };

  const rate = (helpful) => {
    if (!result?.scanId) return;
    setFeedback((f) => ({ ...f, [result.scanId]: helpful }));
    sendFeedback(result.scanId, helpful).catch(() => {});
    setAnnouncement((a) => ({ text: "Thanks for the feedback.", n: a.n + 1 }));
  };

  const speakSnippet = (text) => say(text, { status: text });

  // ---- Live mode loop ---------------------------------------------------------------

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    let timer;
    const lastSeen = new Map();
    const tick = async () => {
      if (cancelled) return;
      if (!busyRef.current) {
        const capture = captureVideo(videoRef.current);
        if (capture) {
          try {
            const data = await analyze({ image: capture.image, tasks: ["objects"], timeoutMs: 15000 });
            if (cancelled) return;
            const objects = Array.isArray(data.objects) ? data.objects : [];
            const frame = data.frame ?? capture.frame;
            setLiveOverlay({ objects, text: [], frame });
            const now = performance.now();
            const recent = [...lastSeen.entries()].filter(([, t]) => now - t < LIVE_RECENT_MS).map(([label]) => ({ label }));
            const change = composeChange(recent, objects, frame);
            objects.forEach((o) => lastSeen.set(o.label, now));
            if (change) {
              const s = getSettings();
              setLiveLine(change);
              cue("change", s);
              setAnnouncement((a) => ({ text: change, n: a.n + 1 }));
              lastSpokenRef.current = change;
              if (s.speak) speech.speak(change, { rate: voiceRate(s), voiceURI: s.voiceURI, interrupt: false });
            }
          } catch (error) {
            if (cancelled) return;
            if (error.offline) {
              setLive(false);
              say(error.message, { tone: "error" });
              return;
            }
          }
        }
      }
      if (!cancelled) timer = setTimeout(tick, getSettings().liveInterval * 1000);
    };
    tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [live, say]);

  // ---- Voice commands ---------------------------------------------------------------

  useEffect(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;
    recognition.onresult = (event) => {
      const alternatives = [...event.results[0]].map((alt) => alt.transcript.toLowerCase().trim());
      const heard = alternatives[0] || "";
      setListening(false);
      const h = handlersRef.current;
      const has = (...words) => alternatives.some((t) => words.some((w) => t.includes(w)));
      if (has("describe", "what do you see", "what's in front", "scan", "look")) h.describe();
      else if (has("read")) h.readText();
      else if (has("repeat", "again")) h.replay();
      else if (has("resume", "continue")) speech.resume();
      else if (has("pause")) speech.pause();
      else if (has("stop", "quiet", "silence")) h.stop();
      else if (has("live off", "stop live")) h.live(false);
      else if (has("live")) h.live(true);
      else if (has("detail", "more")) h.verbosity("detailed");
      else if (has("brief", "short", "less")) h.verbosity("short");
      else if (has("help")) h.help();
      else h.say(`I heard “${heard}”. Try describe, read text, repeat, stop, live, or help.`, { tone: "warn" });
    };
    recognition.onerror = (event) => {
      setListening(false);
      if (event.error !== "aborted" && event.error !== "no-speech") {
        handlersRef.current.say?.("Voice commands did not work. Use the buttons or keyboard instead.", { tone: "warn" });
      }
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    return () => recognition.abort();
  }, []);

  const toggleListening = () => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    if (listening) {
      recognition.stop();
      setListening(false);
      return;
    }
    speech.stop();
    cue("toggle", getSettings());
    setStatus({ tone: "loading", text: "Listening for a command…" });
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  // ---- Keyboard ------------------------------------------------------------------------

  useEffect(() => {
    handlersRef.current = {
      describe,
      readText,
      replay,
      stop,
      help: speakHelp,
      say,
      loadFile,
      togglePause,
      toggleVerbosity,
      verbosity: setVerbosity,
      live: (on) => (on !== live ? toggleLive() : undefined),
      toggleLive,
      voice: toggleListening,
      switchCamera,
      openPicker,
      openHelp: () => setDialog("help"),
    };
  });

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      const target = event.target;
      if (isTextEntry(target)) return;
      const h = handlersRef.current;
      const key = event.key.toLowerCase();
      if (event.key === " ") {
        // Space keeps its normal meaning on a focused button; elsewhere it describes.
        if (isInteractive(target)) return;
        event.preventDefault();
        h.describe();
        return;
      }
      const actions = {
        d: h.describe,
        r: h.readText,
        a: h.replay,
        p: h.togglePause,
        s: h.stop,
        escape: h.stop,
        l: h.toggleLive,
        o: h.toggleVerbosity,
        v: h.voice,
        c: h.switchCamera,
        u: h.openPicker,
        h: h.help,
        "?": h.openHelp,
      };
      const action = actions[key];
      if (action) {
        event.preventDefault();
        action();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // ---- First visit -----------------------------------------------------------------------

  useEffect(() => {
    if (!getSettings().onboarded) {
      const timer = setTimeout(() => setDialog("welcome"), 400);
      return () => clearTimeout(timer);
    }
  }, []);

  const finishWelcome = (withGuide) => {
    updateSettings({ onboarded: true });
    setDialog(null);
    if (withGuide) say(WELCOME_SPOKEN, { status: "Welcome. Press Space to describe the scene." });
  };

  // ---- Render ------------------------------------------------------------------------------

  const currentKey = pinned?.key ?? (source === "camera" ? null : still?.url);
  const overlay = live && liveOverlay ? liveOverlay : result && result.imageKey === currentKey ? result : null;
  const sessionStats = (() => {
    const rated = Object.values(feedback);
    return {
      scans: session.scans,
      avgMs: session.scans ? session.totalMs / session.scans : 0,
      rated: rated.length,
      helpful: rated.filter(Boolean).length,
    };
  })();

  return (
    <>
      <TopBar health={health} onHelp={() => setDialog("help")} onSettings={() => setDialog("settings")} />

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 items-start gap-4 px-4 pb-32 pt-4 sm:gap-6 sm:px-6 sm:pt-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(380px,1fr)] lg:pb-10">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
          <Viewfinder
            source={source}
            onSourceChange={changeSource}
            videoRef={videoRef}
            imgRef={imgRef}
            camera={camera}
            onRetryCamera={() => startCamera()}
            onSwitchCamera={switchCamera}
            still={still}
            frozen={pinned}
            onBackToLive={backToLive}
            overlay={overlay}
            showBoxes={settings.showBoxes}
            highlight={highlight}
            busy={busy}
            live={live}
            sampleId={sampleId}
            onPickSample={pickSample}
            onUploadClick={openPicker}
            onFiles={(files) => loadFile(files[0])}
            onImageLoad={onImageLoad}
          />
          <ControlDock
            busy={busy}
            busyLabel={`Analysing${elapsed ? ` · ${elapsed} s` : "…"}`}
            onDescribe={describe}
            onReadText={readText}
            onReplay={replay}
            onTogglePause={togglePause}
            speaking={speaking}
            paused={paused}
            onStop={stop}
            live={live}
            onToggleLive={toggleLive}
            liveAvailable={source === "camera" && camera.state === "ready"}
            listening={listening}
            onVoice={toggleListening}
            voiceSupported={voiceSupported}
            verbosity={settings.verbosity}
            onVerbosity={setVerbosity}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
          <NarrationCard
            result={result}
            status={status}
            speaking={speaking}
            paused={paused}
            liveLine={live ? liveLine : ""}
            feedback={result?.scanId ? feedback[result.scanId] : undefined}
            onFeedback={rate}
          />
          <InsightTabs result={live && liveOverlay ? { ...liveOverlay, frame: liveOverlay.frame } : result} history={history} onHighlight={setHighlight} onSpeak={speakSnippet} onRestore={restore} />
          <PipelineCard health={health} result={result} session={sessionStats} />
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[1440px] px-4 pb-36 sm:px-6 lg:pb-8">
        <div className="flex flex-col gap-2 border-t border-line pt-5 text-sm text-fg-3 md:flex-row md:items-center md:justify-between">
          <p>SceneVoice is an information aid, not a mobility aid. AI results can be wrong, so check anything important.</p>
          <p className="font-semibold">HCI &amp; Computer Graphics · BSCS-14 C · Nadeem Mushtaq, Muhammad Bilal Tariq, Monis Ahmad</p>
        </div>
      </footer>

      {/* Stable live region: the zero-width space makes repeated messages re-announce. */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement.text}
        {announcement.n % 2 ? "\u200b" : ""}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) loadFile(file);
          event.target.value = "";
        }}
      />

      <SettingsDialog open={dialog === "settings"} onClose={() => setDialog(null)} />
      <HelpDialog
        open={dialog === "help"}
        onClose={() => setDialog(null)}
        onSpeakHelp={() => {
          setDialog(null);
          speakHelp();
        }}
      />
      <WelcomeDialog open={dialog === "welcome"} onStart={() => finishWelcome(true)} onClose={() => finishWelcome(false)} />
    </>
  );
}
