"use client";

import { CircleHelp, Settings2 } from "lucide-react";
import { Dot, IconButton } from "./ui";

export function LogoMark({ className = "h-10 w-10" }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <rect width="40" height="40" rx="12" fill="var(--accent)" />
      <path
        d="M7 20c3.4-5.6 8-8.4 13-8.4S29.6 14.4 33 20c-3.4 5.6-8 8.4-13 8.4S10.4 25.6 7 20Z"
        fill="none"
        stroke="var(--accent-ink)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <rect x="15.6" y="16.4" width="2.2" height="7.2" rx="1.1" fill="var(--accent-ink)" />
      <rect x="19" y="14.4" width="2.2" height="11.2" rx="1.1" fill="var(--accent-ink)" />
      <rect x="22.4" y="17.4" width="2.2" height="5.2" rx="1.1" fill="var(--accent-ink)" />
    </svg>
  );
}

export function serviceSummary(health) {
  if (!health) return { tone: "idle", text: "Connecting", detail: "Checking the scene service" };
  if (!health.online) return { tone: "danger", text: "Service offline", detail: "Start the backend on port 8000" };
  if (health.mode === "mock") return { tone: "warn", text: "Demo data", detail: "Backend is in mock mode" };
  const models = Object.values(health.models || {});
  const ready = models.filter((m) => m.state === "ready").length;
  const failed = models.filter((m) => m.state === "error").length;
  if (failed) return { tone: "warn", text: `${ready}/${models.length} models ready`, detail: "Some models failed to load" };
  if (ready < models.length) return { tone: "warn", text: `Warming up ${ready}/${models.length}`, detail: "Models are loading", pulse: true };
  return { tone: "ok", text: "Ready", detail: "All models loaded" };
}

export default function TopBar({ health, onHelp, onSettings }) {
  const summary = serviceSummary(health);
  return (
    <header className="mx-auto flex w-full max-w-[1440px] items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-6">
      <a href="#main" className="sr-only-focusable rounded-xl bg-accent px-4 py-2 font-bold text-accent-ink">
        Skip to main controls
      </a>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <LogoMark />
        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-none tracking-tight text-fg sm:text-[1.375rem]">SceneVoice</h1>
          <p className="mt-1 hidden truncate text-sm text-fg-3 sm:block">Hear what your camera sees</p>
        </div>
      </div>

      <div
        className="hidden items-center gap-2.5 rounded-full border border-line bg-surface px-3.5 py-2 text-sm font-semibold text-fg-2 md:inline-flex"
        title={summary.detail}
      >
        <Dot tone={summary.tone} pulse={summary.pulse} />
        <span>{summary.text}</span>
      </div>

      <IconButton icon={CircleHelp} label="Help and keyboard shortcuts (?)" onClick={onHelp} />
      <IconButton icon={Settings2} label="Settings" onClick={onSettings} />
    </header>
  );
}
