"use client";

import { Cpu, Eye, ScanText, Sparkles } from "lucide-react";
import { Dot, SectionTitle, cx } from "./ui";

const STAGES = [
  { key: "objects", label: "Detect", color: "bg-[#56B4E9]" },
  { key: "text", label: "Read", color: "bg-amber" },
  { key: "describe", label: "Describe", color: "bg-iris" },
];

const MODEL_META = {
  detector: { icon: Eye, role: "Object detection" },
  ocr: { icon: ScanText, role: "Text recognition" },
  vlm: { icon: Sparkles, role: "Scene description" },
};

function stateInfo(model) {
  switch (model?.state) {
    case "ready":
      return { tone: "ok", text: model.load_ms ? `Ready · loaded in ${(model.load_ms / 1000).toFixed(1)} s` : "Ready" };
    case "loading":
      return { tone: "warn", text: "Loading…", pulse: true };
    case "error":
      return { tone: "danger", text: "Failed to load" };
    case "disabled":
      return { tone: "idle", text: "Turned off" };
    default:
      return { tone: "idle", text: "Waiting" };
  }
}

export default function PipelineCard({ health, result, session }) {
  const models = health?.online ? health.models || {} : {};
  const timings = result?.timings;
  const total = timings ? STAGES.reduce((sum, s) => sum + (timings[s.key] || 0), 0) : 0;

  return (
    <section aria-labelledby="pipeline-title" className="card flex flex-col gap-4 p-5 sm:p-6">
      <SectionTitle
        icon={Cpu}
        id="pipeline-title"
        aside={
          health?.online && (
            <span className="text-xs font-semibold text-fg-3">
              {health.device?.toUpperCase()}
              {health.memory_mb ? ` · ${(health.memory_mb / 1024).toFixed(1)} GB RAM` : ""}
            </span>
          )
        }
      >
        On-device models
      </SectionTitle>

      {!health?.online ? (
        <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-fg">
          {health ? "The backend is not reachable. Start it with: uvicorn main:app --port 8000" : "Checking the backend…"}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {["detector", "ocr", "vlm"].map((key) => {
            const model = models[key];
            const meta = MODEL_META[key];
            const Icon = meta.icon;
            const info = stateInfo(model);
            return (
              <li key={key} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-3 text-fg-2">
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-fg">{model?.label || meta.role}</span>
                  <span className="block truncate text-xs font-semibold text-fg-3" title={model?.error || model?.model}>
                    {meta.role} · {model?.error ? model.error : model?.model}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-fg-2">
                  <Dot tone={info.tone} pulse={info.pulse} />
                  <span className="hidden sm:inline">{info.text}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {timings && total > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold text-fg-2">Last scan</span>
            <span className="font-mono font-semibold text-fg">{timings.total} ms</span>
          </div>
          <div
            className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-3"
            role="img"
            aria-label={STAGES.map((s) => `${s.label} ${timings[s.key] || 0} milliseconds`).join(", ")}
          >
            {STAGES.map((stage) =>
              timings[stage.key] ? (
                <span key={stage.key} className={cx("h-full", stage.color)} style={{ width: `${(timings[stage.key] / total) * 100}%` }} />
              ) : null
            )}
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-fg-3">
            {STAGES.map((stage) => (
              <li key={stage.key} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cx("h-2 w-2 rounded-full", stage.color)} />
                {stage.label} <span className="font-mono text-fg-2">{timings[stage.key] ?? "–"} ms</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          { label: "Scans", value: session.scans },
          { label: "Avg time", value: session.scans ? `${(session.avgMs / 1000).toFixed(1)} s` : "–" },
          { label: "Helpful", value: session.rated ? `${Math.round((session.helpful / session.rated) * 100)}%` : "–" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl bg-surface-2 px-2 py-3">
            <dt className="text-xs font-bold uppercase tracking-wider text-fg-3">{stat.label}</dt>
            <dd className="mt-1 font-mono text-lg font-bold text-fg">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
