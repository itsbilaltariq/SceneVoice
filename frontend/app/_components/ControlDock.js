"use client";

import { AudioLines, ListCollapse, ListTree, Loader2, Mic, MicOff, Pause, Play, Radio, RotateCcw, ScanEye, ScanText, Square } from "lucide-react";
import { Segmented, ToolButton, cx } from "./ui";

function DescribeButton({ busy, busyLabel, onDescribe, compact }) {
  return (
    <button
      type="button"
      onClick={onDescribe}
      aria-disabled={busy}
      aria-describedby="describe-hint"
      className={cx(
        "group relative flex w-full items-center gap-4 overflow-hidden rounded-[1.375rem] text-left font-bold transition-[background-color,transform] active:scale-[0.99]",
        compact ? "min-h-16 px-4" : "min-h-[5.5rem] px-5 sm:px-6",
        busy ? "cursor-progress bg-surface-3 text-fg" : "bg-accent text-accent-ink hover:bg-accent-hover"
      )}
    >
      <span
        className={cx(
          "grid shrink-0 place-items-center rounded-2xl",
          compact ? "h-11 w-11" : "h-14 w-14",
          busy ? "bg-surface-2 text-accent" : "pulse-ring bg-accent-ink/10"
        )}
      >
        {busy ? (
          <Loader2 aria-hidden="true" className="h-7 w-7 motion-safe:animate-spin" strokeWidth={2.4} />
        ) : (
          <ScanEye aria-hidden="true" className="h-7 w-7" strokeWidth={2.4} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block leading-tight", compact ? "text-lg" : "text-[1.375rem] sm:text-2xl")}>
          {busy ? busyLabel || "Analysing scene" : "Describe scene"}
        </span>
        {!compact && (
          <span id="describe-hint" className={cx("mt-0.5 block text-sm font-semibold", busy ? "text-fg-3" : "opacity-75")}>
            {busy ? "Hold the camera steady" : "Objects, text and a spoken summary"}
          </span>
        )}
      </span>
      {!compact && (
        <span aria-hidden="true" className={cx("kbd hidden sm:inline-flex", !busy && "border-accent-ink/30 bg-accent-ink/10 text-accent-ink")}>
          Space
        </span>
      )}
    </button>
  );
}

export default function ControlDock(props) {
  const {
    busy,
    busyLabel,
    onDescribe,
    onReadText,
    onReplay,
    onTogglePause,
    speaking,
    paused,
    onStop,
    live,
    onToggleLive,
    liveAvailable,
    listening,
    onVoice,
    voiceSupported,
    verbosity,
    onVerbosity,
  } = props;

  return (
    <>
      <section id="main" aria-label="Controls" className="card flex scroll-mt-4 flex-col gap-3 p-3 sm:p-4">
        <DescribeButton busy={busy} busyLabel={busyLabel} onDescribe={onDescribe} />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <ToolButton icon={ScanText} label="Read text" shortcut="R" onClick={onReadText} />
          <ToolButton icon={RotateCcw} label="Repeat" shortcut="A" onClick={onReplay} />
          <ToolButton
            icon={paused ? Play : Pause}
            label={paused ? "Resume" : "Pause"}
            shortcut="P"
            onClick={onTogglePause}
            disabled={!speaking}
          />
          <ToolButton icon={Square} label="Stop voice" shortcut="S" onClick={onStop} tone="danger" />
          <ToolButton
            icon={Radio}
            label={live ? "Live: on" : "Live mode"}
            shortcut="L"
            onClick={onToggleLive}
            active={live}
            aria-pressed={live}
            disabled={!liveAvailable && !live}
            title={liveAvailable ? "Announce new objects automatically" : "Live mode needs the camera"}
          />
          {voiceSupported ? (
            <ToolButton
              icon={listening ? MicOff : Mic}
              label={listening ? "Listening" : "Voice command"}
              shortcut="V"
              onClick={onVoice}
              active={listening}
              aria-pressed={listening}
            />
          ) : (
            <ToolButton icon={MicOff} label="Voice unavailable" disabled title="Speech recognition needs Chrome or Edge" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-surface-2 px-3 py-2">
          <span id="verbosity-label" className="flex items-center gap-2 text-sm font-semibold text-fg-2">
            <AudioLines aria-hidden="true" className="h-4 w-4" />
            Detail level <span className="kbd">O</span>
          </span>
          <Segmented
            label="Detail level"
            value={verbosity}
            onChange={onVerbosity}
            size="sm"
            className="ml-auto min-w-[15rem] flex-1 sm:flex-none"
            options={[
              { value: "short", label: "Brief", icon: ListCollapse },
              { value: "detailed", label: "Detailed", icon: ListTree },
            ]}
          />
        </div>
      </section>

      {/* Thumb-reach quick actions on phones. */}
      <nav
        aria-label="Quick actions"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/90 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-lg lg:hidden"
      >
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <div className="flex-1">
            <DescribeButton busy={busy} busyLabel={busyLabel} onDescribe={onDescribe} compact />
          </div>
          <button
            type="button"
            onClick={onReadText}
            aria-label="Read text"
            className="grid h-16 w-16 place-items-center rounded-[1.375rem] border border-line bg-surface-2 text-fg"
          >
            <ScanText aria-hidden="true" className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop voice"
            className="grid h-16 w-16 place-items-center rounded-[1.375rem] bg-danger text-danger-ink"
          >
            <Square aria-hidden="true" className="h-6 w-6" fill="currentColor" />
          </button>
        </div>
      </nav>
    </>
  );
}
