"use client";

import { Accessibility, Brain, Camera, CircleHelp, Ear, Keyboard, Mic, Moon, Play, RotateCcw, ScanEye, Settings2, Sun, Contrast, Undo2 } from "lucide-react";
import { forget, resetProfile, useProfile } from "../_lib/adaptive";
import { updateSettings, useSettings } from "../_lib/settings";
import { speech, useVoices } from "../_lib/speech";
import { GhostButton, Modal, PrimaryButton, Segmented, Switch, cx } from "./ui";

export const SHORTCUTS = [
  { keys: ["Space", "D"], action: "Describe the scene" },
  { keys: ["R"], action: "Read all detected text" },
  { keys: ["A"], action: "Repeat the last message" },
  { keys: ["P"], action: "Pause or resume the voice" },
  { keys: ["S", "Esc"], action: "Stop the voice" },
  { keys: ["L"], action: "Turn live mode on or off" },
  { keys: ["O"], action: "Switch brief and detailed results" },
  { keys: ["V"], action: "Give a voice command" },
  { keys: ["C"], action: "Switch front and back camera" },
  { keys: ["U"], action: "Choose a photo" },
  { keys: ["H"], action: "Hear the help" },
  { keys: ["?"], action: "Open this help" },
];

export const VOICE_COMMANDS = ["describe", "read text", "repeat", "stop", "pause", "resume", "live on / live off", "brief / detailed", "help"];

const THEMES = [
  { id: "midnight", label: "Midnight", icon: Moon, swatch: ["#070b14", "#141c30", "#4fe3c1"] },
  { id: "daylight", label: "Daylight", icon: Sun, swatch: ["#f3f5f9", "#ffffff", "#0a7a64"] },
  { id: "contrast", label: "High contrast", icon: Contrast, swatch: ["#000000", "#000000", "#ffe600"] },
];

function Group({ title, children }) {
  return (
    <fieldset className="flex flex-col gap-3 border-b border-line pb-5 last:border-b-0 last:pb-0">
      <legend className="mb-3 text-sm font-bold uppercase tracking-[0.12em] text-fg-3">{title}</legend>
      {children}
    </fieldset>
  );
}

export function SettingsDialog({ open, onClose }) {
  const settings = useSettings();
  const voices = useVoices();
  const profile = useProfile();
  return (
    <Modal open={open} onClose={onClose} title="Settings" description="Saved on this device." icon={Settings2}>
      <div className="flex flex-col gap-5">
        <Group title="Appearance">
          <div role="radiogroup" aria-label="Colour theme" className="grid grid-cols-3 gap-2">
            {THEMES.map((theme) => {
              const selected = settings.theme === theme.id;
              const Icon = theme.icon;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => updateSettings({ theme: theme.id })}
                  className={cx(
                    "flex flex-col gap-2 rounded-2xl border-2 p-2 text-left transition-colors",
                    selected ? "border-accent" : "border-line hover:border-line-strong"
                  )}
                >
                  <span aria-hidden="true" className="flex h-14 overflow-hidden rounded-xl border border-line" style={{ background: theme.swatch[0] }}>
                    <span className="m-2 flex-1 rounded-lg" style={{ background: theme.swatch[1], border: theme.id === "contrast" ? "1px solid #fff" : "none" }} />
                    <span className="my-2 mr-2 w-4 rounded-lg" style={{ background: theme.swatch[2] }} />
                  </span>
                  <span className="flex items-center gap-1.5 px-1 text-sm font-bold text-fg">
                    <Icon aria-hidden="true" className="h-4 w-4" /> {theme.label}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-col gap-2">
            <span className="font-semibold text-fg">Text size</span>
            <Segmented
              label="Text size"
              value={settings.textScale}
              onChange={(textScale) => updateSettings({ textScale })}
              options={[
                { value: "md", label: "Default" },
                { value: "lg", label: "Large" },
                { value: "xl", label: "Extra large" },
              ]}
            />
          </div>
          <Switch
            label="Reduce motion"
            description="Turns off scanning and pulse animations."
            checked={settings.reduceMotion}
            onChange={(reduceMotion) => updateSettings({ reduceMotion })}
          />
        </Group>

        <Group title="Voice">
          <Switch
            label="Speak results aloud"
            description="Turn off if you use a screen reader; results are still announced to it."
            checked={settings.speak}
            onChange={(speak) => updateSettings({ speak })}
          />
          <div className="flex flex-col gap-2">
            <label htmlFor="voice-select" className="font-semibold text-fg">
              Voice
            </label>
            <select
              id="voice-select"
              value={settings.voiceURI}
              onChange={(event) => updateSettings({ voiceURI: event.target.value })}
              className="min-h-12 rounded-2xl border border-line bg-surface-2 px-3 font-semibold text-fg"
            >
              <option value="">System default</option>
              {voices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label htmlFor="rate" className="font-semibold text-fg">
                Speaking speed
              </label>
              <span className="font-mono text-sm font-semibold text-fg-2">{settings.rate.toFixed(1)}×</span>
            </div>
            <input
              id="rate"
              type="range"
              min="0.6"
              max="1.8"
              step="0.1"
              value={settings.rate}
              onChange={(event) => updateSettings({ rate: Number(event.target.value) })}
              className="w-full"
            />
            <GhostButton
              className="self-start"
              onClick={() =>
                speech.speak("This is how SceneVoice sounds. A cup on your left, close to you.", {
                  rate: settings.rate,
                  voiceURI: settings.voiceURI,
                })
              }
            >
              <Play aria-hidden="true" className="h-4 w-4" /> Test voice
            </GhostButton>
          </div>
        </Group>

        <Group title="Feedback">
          <Switch label="Sound cues" description="Short tones when a scan starts, finishes or fails." checked={settings.earcons} onChange={(earcons) => updateSettings({ earcons })} />
          <Switch label="Vibration" description="On phones that support it." checked={settings.haptics} onChange={(haptics) => updateSettings({ haptics })} />
          <Switch label="Show boxes on the image" description="Coloured outlines around detected objects and text." checked={settings.showBoxes} onChange={(showBoxes) => updateSettings({ showBoxes })} />
        </Group>

        <Group title="Personalisation">
          <Switch
            label="Learn from how I use SceneVoice"
            description="Small, announced adjustments based on what you do. Stored only on this device."
            checked={settings.adaptive}
            onChange={(adaptive) => updateSettings({ adaptive })}
          />
          <div className="rounded-2xl border border-line p-3">
            <p className="mb-2 flex items-center gap-2 text-sm font-bold text-fg">
              <Brain aria-hidden="true" className="h-4 w-4 text-iris" /> What SceneVoice has learned
            </p>
            {profile.learned.length ? (
              <ul className="flex flex-col gap-2">
                {profile.learned.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2">
                    <span className="min-w-0 flex-1 text-sm text-fg-2">
                      {item.message} <span className="text-fg-3">({item.at})</span>
                    </span>
                    <GhostButton onClick={() => forget(item.id)} className="min-h-10 shrink-0 px-3 text-sm" aria-label={`Undo: ${item.message}`}>
                      <Undo2 aria-hidden="true" className="h-4 w-4" /> Undo
                    </GhostButton>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-fg-3">
                Nothing yet. For example, if you often press Repeat, SceneVoice will start speaking more slowly.
              </p>
            )}
            {profile.learned.length > 0 && (
              <GhostButton onClick={resetProfile} className="mt-3 min-h-10 px-3 text-sm">
                <RotateCcw aria-hidden="true" className="h-4 w-4" /> Reset everything learned
              </GhostButton>
            )}
          </div>
        </Group>

        <Group title="Live mode">
          <div className="flex flex-col gap-2">
            <span className="font-semibold text-fg">Check the scene every</span>
            <Segmented
              label="Live mode interval"
              value={String(settings.liveInterval)}
              onChange={(value) => updateSettings({ liveInterval: Number(value) })}
              options={[
                { value: "2", label: "2 s" },
                { value: "3", label: "3 s" },
                { value: "5", label: "5 s" },
              ]}
            />
            <p className="text-sm text-fg-3">Live mode only speaks when something new comes into view.</p>
          </div>
        </Group>
      </div>
    </Modal>
  );
}

export function HelpDialog({ open, onClose, onSpeakHelp }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Help"
      description="Everything works with the keyboard, voice, touch or a screen reader."
      icon={CircleHelp}
      wide
      footer={
        <PrimaryButton onClick={onSpeakHelp}>
          <Ear aria-hidden="true" className="h-5 w-5" /> Read help aloud
        </PrimaryButton>
      }
    >
      <div className="grid gap-6 md:grid-cols-[1.3fr_1fr]">
        <section aria-labelledby="keys-title">
          <h3 id="keys-title" className="mb-3 flex items-center gap-2 font-bold text-fg">
            <Keyboard aria-hidden="true" className="h-5 w-5 text-accent" /> Keyboard shortcuts
          </h3>
          <dl className="flex flex-col divide-y divide-line rounded-2xl border border-line">
            {SHORTCUTS.map((shortcut) => (
              <div key={shortcut.action} className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dd className="text-fg-2">{shortcut.action}</dd>
                <dt className="flex shrink-0 items-center gap-1.5">
                  {shortcut.keys.map((key, i) => (
                    <span key={key} className="flex items-center gap-1.5">
                      {i > 0 && <span className="text-xs text-fg-3">or</span>}
                      <kbd className="kbd">{key}</kbd>
                    </span>
                  ))}
                </dt>
              </div>
            ))}
          </dl>
        </section>
        <div className="flex flex-col gap-6">
          <section aria-labelledby="voice-title">
            <h3 id="voice-title" className="mb-3 flex items-center gap-2 font-bold text-fg">
              <Mic aria-hidden="true" className="h-5 w-5 text-accent" /> Voice commands
            </h3>
            <p className="mb-3 text-fg-2">Press V or the microphone, then say:</p>
            <ul className="flex flex-wrap gap-2">
              {VOICE_COMMANDS.map((command) => (
                <li key={command} className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold text-fg">
                  “{command}”
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="tips-title">
            <h3 id="tips-title" className="mb-3 flex items-center gap-2 font-bold text-fg">
              <Accessibility aria-hidden="true" className="h-5 w-5 text-accent" /> Good to know
            </h3>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-fg-2">
              <li>Results come from AI models and can be wrong. Confirm anything important.</li>
              <li>SceneVoice is an information aid. It does not replace a cane, guide dog or a person’s help.</li>
              <li>Images are analysed on this computer’s backend and are not uploaded anywhere else.</li>
            </ul>
          </section>
        </div>
      </div>
    </Modal>
  );
}

export function WelcomeDialog({ open, onStart, onClose }) {
  const settings = useSettings();
  const steps = [
    { icon: Camera, title: "Point", text: "Aim your camera at what you want to know about." },
    { icon: ScanEye, title: "Describe", text: "Press Space, tap the big button, or say “describe”." },
    { icon: Ear, title: "Listen", text: "Hear the objects, any text, and a short summary." },
  ];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Welcome to SceneVoice"
      description="Hear what your camera sees, in a few seconds."
      icon={ScanEye}
      footer={
        <>
          <GhostButton onClick={onClose}>Skip</GhostButton>
          <PrimaryButton onClick={onStart}>Start and hear the guide</PrimaryButton>
        </>
      }
    >
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <li key={step.title} className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-4">
              <span className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-ink">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="font-mono text-sm font-bold text-fg-3">0{index + 1}</span>
              </span>
              <span className="text-lg font-bold text-fg">{step.title}</span>
              <span className="text-sm text-fg-2">{step.text}</span>
            </li>
          );
        })}
      </ol>
      <div className="mt-5 rounded-2xl border border-line p-4">
        <Switch
          label="I use a screen reader"
          description="Your screen reader will announce results instead of the built-in voice."
          checked={!settings.speak}
          onChange={(usesReader) => updateSettings({ speak: !usesReader })}
        />
      </div>
    </Modal>
  );
}
