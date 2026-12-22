"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, Lightbulb, Loader2, Radio, Sparkles, ThumbsDown, ThumbsUp, Volume2, Wand2 } from "lucide-react";
import { Badge, SectionTitle, cx } from "./ui";

function VoiceBars({ active, paused }) {
  return (
    <span aria-hidden="true" className="flex h-5 items-center gap-[3px]">
      {[0, 1, 2, 3, 4].map((bar) => (
        <span
          key={bar}
          className={cx("w-[3px] rounded-full bg-accent", active && !paused ? "voice-bar" : "")}
          style={{ height: active ? "100%" : "30%", animationDelay: `${bar * 0.12}s` }}
        />
      ))}
    </span>
  );
}

function sourceBadge(result) {
  if (!result) return null;
  if (result.source?.startsWith("vlm")) {
    return (
      <Badge tone="iris">
        <Sparkles aria-hidden="true" className="h-3.5 w-3.5" /> {result.sourceLabel || "Vision-language model"}
      </Badge>
    );
  }
  if (result.source === "mock") return <Badge tone="amber">Demo data</Badge>;
  return (
    <Badge tone="neutral">
      <Wand2 aria-hidden="true" className="h-3.5 w-3.5" /> Built from detections
    </Badge>
  );
}

export default function NarrationCard({ result, status, speaking, paused, liveLine, feedback, onFeedback }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!result?.narration) return;
    try {
      await navigator.clipboard.writeText(result.narration);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard may be blocked
    }
  };

  const loading = status.tone === "loading";
  const problem = status.tone === "error" || status.tone === "warn";

  return (
    <section aria-labelledby="narration-title" className="card relative flex flex-col gap-4 overflow-hidden p-5 sm:p-6">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-iris-soft blur-2xl" />
      <SectionTitle
        icon={Volume2}
        id="narration-title"
        aside={
          <span className="flex items-center gap-2 text-sm font-semibold text-fg-3">
            {speaking && (
              <>
                <VoiceBars active paused={paused} />
                {paused ? "Paused" : "Speaking"}
              </>
            )}
          </span>
        }
      >
        What I see
      </SectionTitle>

      {loading && !result && (
        <div className="flex flex-col gap-3" aria-hidden="true">
          <div className="h-6 w-11/12 animate-pulse rounded-lg bg-surface-3" />
          <div className="h-6 w-4/5 animate-pulse rounded-lg bg-surface-3" />
          <div className="h-6 w-2/3 animate-pulse rounded-lg bg-surface-3" />
        </div>
      )}

      {result ? (
        <div className={cx("relative flex flex-col gap-4", loading && "opacity-50")}>
          <p className="rise text-[1.375rem] font-semibold leading-snug text-fg sm:text-2xl" key={result.id}>
            {result.narration}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {sourceBadge(result)}
            {result.timings?.total != null && <Badge>{(result.timings.total / 1000).toFixed(1)} s</Badge>}
            {result.at && <Badge>{result.at}</Badge>}
          </div>
        </div>
      ) : (
        !loading && (
          <div className="relative flex flex-col gap-4">
            <p className="text-[1.375rem] font-semibold leading-snug text-fg">
              Point your camera at something and press <span className="text-accent">Describe scene</span>.
            </p>
            <ul className="grid gap-2 text-fg-2 sm:grid-cols-3">
              {["Hold the phone at chest height", "Good light helps read text", "About an arm’s length away"].map((tip) => (
                <li key={tip} className="flex items-start gap-2 rounded-2xl bg-surface-2 px-3 py-2.5 text-sm font-semibold">
                  <Lightbulb aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        )
      )}

      {liveLine && (
        <p className="flex items-center gap-2 rounded-2xl bg-danger-soft px-4 py-2.5 font-semibold text-fg">
          <Radio aria-hidden="true" className="h-4 w-4 shrink-0 text-danger" />
          {liveLine}
        </p>
      )}

      <div
        className={cx(
          "flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold",
          problem ? "bg-danger-soft text-fg" : loading ? "bg-accent-soft text-fg" : "bg-surface-2 text-fg-2"
        )}
      >
        {loading ? (
          <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 text-accent motion-safe:animate-spin" />
        ) : problem ? (
          <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0 text-danger" />
        ) : (
          <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-ok" />
        )}
        <span className="min-w-0 flex-1">{status.text}</span>
      </div>

      {result && result.scanId && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <span className="mr-auto text-sm font-semibold text-fg-3">Was this description helpful?</span>
          <button
            type="button"
            onClick={() => onFeedback(true)}
            aria-pressed={feedback === true}
            aria-label="Yes, helpful"
            className={cx(
              "grid h-11 w-11 place-items-center rounded-xl border transition-colors",
              feedback === true ? "border-ok bg-ok-soft text-ok" : "border-line bg-surface-2 text-fg-2 hover:text-fg"
            )}
          >
            <ThumbsUp aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => onFeedback(false)}
            aria-pressed={feedback === false}
            aria-label="No, not helpful"
            className={cx(
              "grid h-11 w-11 place-items-center rounded-xl border transition-colors",
              feedback === false ? "border-danger bg-danger-soft text-danger" : "border-line bg-surface-2 text-fg-2 hover:text-fg"
            )}
          >
            <ThumbsDown aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={copy}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 text-sm font-semibold text-fg-2 hover:text-fg"
          >
            {copied ? <Check aria-hidden="true" className="h-4 w-4 text-ok" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
    </section>
  );
}
