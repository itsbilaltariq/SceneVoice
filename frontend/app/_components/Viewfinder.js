"use client";

import { useState } from "react";
import { Camera, CameraOff, ImagePlus, Images, Loader2, RefreshCw, SwitchCamera, Upload, Video } from "lucide-react";
import { BOX_COLORS } from "../_lib/narration";
import { GhostButton, IconButton, PrimaryButton, Segmented, cx } from "./ui";

export const SAMPLES = [
  { id: "street", label: "City street", src: "/samples/street.jpg" },
  { id: "people", label: "Two people", src: "/samples/people.jpg" },
  { id: "exit", label: "Exit sign", src: "/samples/exit_sign.svg" },
  { id: "pharmacy", label: "Medicine label", src: "/samples/medicine.svg" },
  { id: "bus", label: "Bus stop sign", src: "/samples/bus_stop.svg" },
];

const SOURCE_OPTIONS = [
  { value: "camera", label: "Camera", icon: Camera },
  { value: "upload", label: "Photo", icon: Upload },
  { value: "sample", label: "Samples", icon: Images },
];

function Corners() {
  const base = "pointer-events-none absolute h-7 w-7 border-accent";
  return (
    <>
      <span aria-hidden="true" className={cx(base, "left-3 top-3 rounded-tl-xl border-l-[3px] border-t-[3px]")} />
      <span aria-hidden="true" className={cx(base, "right-3 top-3 rounded-tr-xl border-r-[3px] border-t-[3px]")} />
      <span aria-hidden="true" className={cx(base, "bottom-3 left-3 rounded-bl-xl border-b-[3px] border-l-[3px]")} />
      <span aria-hidden="true" className={cx(base, "bottom-3 right-3 rounded-br-xl border-b-[3px] border-r-[3px]")} />
    </>
  );
}

function Overlay({ overlay, highlight }) {
  const { frame, objects = [], text = [] } = overlay;
  const longest = Math.max(frame.w, frame.h);
  const stroke = Math.max(2, longest / 260);
  const font = Math.max(14, longest / 32);
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${frame.w} ${frame.h}`}
      preserveAspectRatio="xMidYMid meet"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {text.map((item, index) => {
        const [x, y, w, h] = item.box;
        return (
          <g key={`t${index}`}>
            <rect x={x} y={y} width={w} height={h} rx={stroke} fill="rgb(255 199 106 / 0.14)" stroke="#000" strokeOpacity="0.55" strokeWidth={stroke * 2.2} />
            <rect x={x} y={y} width={w} height={h} rx={stroke} fill="none" stroke="#FFC76A" strokeWidth={stroke} strokeDasharray={`${stroke * 3} ${stroke * 2}`} />
          </g>
        );
      })}
      {objects.map((object, index) => {
        const [x, y, w, h] = object.box;
        const color = BOX_COLORS[index % BOX_COLORS.length];
        const label = `${object.label} ${Math.round(object.confidence * 100)}%`;
        const chipW = label.length * font * 0.56 + font * 0.9;
        const chipH = font * 1.5;
        const chipY = y - chipH - stroke < 0 ? y + stroke : y - chipH - stroke / 2;
        const dimmed = highlight !== null && highlight !== index;
        return (
          <g key={`o${index}`} opacity={dimmed ? 0.25 : 1} style={{ transition: "opacity 160ms" }}>
            <rect x={x} y={y} width={w} height={h} rx={stroke * 2} fill="none" stroke="#000" strokeOpacity="0.55" strokeWidth={stroke * 2.4} />
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={stroke * 2}
              fill={highlight === index ? `${color}22` : "none"}
              stroke={color}
              strokeWidth={highlight === index ? stroke * 1.6 : stroke}
            />
            <rect x={x - stroke / 2} y={chipY} width={chipW} height={chipH} rx={chipH / 3} fill={color} />
            <text
              x={x - stroke / 2 + font * 0.45}
              y={chipY + chipH * 0.7}
              fontSize={font}
              fontWeight="700"
              fill="#0b1324"
              fontFamily="var(--font-sans), sans-serif"
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Viewfinder({
  source,
  onSourceChange,
  videoRef,
  imgRef,
  camera,
  onRetryCamera,
  onSwitchCamera,
  still,
  frozen,
  onBackToLive,
  overlay,
  showBoxes,
  highlight,
  busy,
  live,
  sampleId,
  onPickSample,
  onUploadClick,
  onFiles,
  onImageLoad,
}) {
  const [dragging, setDragging] = useState(false);
  const showVideo = source === "camera" && !frozen;
  const displayUrl = frozen?.url ?? (source === "camera" ? null : still?.url);
  const cameraProblem = source === "camera" && camera.state === "error" && !frozen;

  const chip = (() => {
    if (frozen) return { text: source === "camera" ? "Captured frame" : "Earlier scan", tone: "bg-iris text-[#0b1324]" };
    if (source === "camera" && live) return { text: "Live mode", tone: "bg-danger text-danger-ink", dot: true };
    if (source === "camera" && camera.state === "ready") return { text: "Camera on", tone: "bg-black/70 text-white", dot: true };
    if (still?.name) return { text: still.name, tone: "bg-black/70 text-white" };
    return null;
  })();

  return (
    <section aria-labelledby="viewfinder-title" className="card flex flex-col gap-3 p-3 sm:p-4">
      <h2 id="viewfinder-title" className="sr-only">
        Image source and preview
      </h2>
      <div className="flex items-center gap-2">
        <Segmented label="Image source" value={source} onChange={onSourceChange} options={SOURCE_OPTIONS} size="sm" className="flex-1 sm:flex-none" />
        <div className="ml-auto flex items-center gap-2">
          {source === "camera" && camera.state === "ready" && (
            <IconButton icon={SwitchCamera} label="Switch between front and back camera (C)" onClick={onSwitchCamera} />
          )}
          {source === "upload" && <IconButton icon={ImagePlus} label="Choose another photo (U)" onClick={onUploadClick} />}
        </div>
      </div>

      <div
        className={cx(
          "relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-black sm:aspect-video",
          dragging && "ring-4 ring-accent"
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer.files?.length) onFiles(event.dataTransfer.files);
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-label="Live camera preview"
          className={cx("absolute inset-0 h-full w-full object-contain", !showVideo && "invisible")}
        />
        {displayUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={displayUrl}
            alt={frozen ? "Analysed frame" : still?.name || "Selected image"}
            onLoad={onImageLoad}
            className="absolute inset-0 h-full w-full object-contain"
          />
        )}

        {showBoxes && overlay?.frame && <Overlay overlay={overlay} highlight={highlight} />}
        <Corners />

        {busy && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="scan-sweep absolute inset-x-0 top-0 h-1/2" />
          </div>
        )}

        {chip && (
          <span className={cx("absolute left-4 top-4 inline-flex max-w-[70%] items-center gap-2 truncate rounded-full px-3 py-1 text-sm font-bold", chip.tone)}>
            {chip.dot && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current motion-safe:animate-pulse" />}
            {chip.text}
          </span>
        )}

        {source === "camera" && camera.state === "starting" && (
          <div className="absolute inset-0 grid place-items-center text-white">
            <p className="flex items-center gap-3 rounded-2xl bg-black/60 px-5 py-3 font-semibold">
              <Loader2 aria-hidden="true" className="h-5 w-5 motion-safe:animate-spin" />
              Starting camera
            </p>
          </div>
        )}

        {source === "camera" && camera.state === "idle" && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
            <div className="flex max-w-sm flex-col items-center gap-4">
              <Video aria-hidden="true" className="h-10 w-10 opacity-80" />
              <p className="text-lg font-semibold">Turn on the camera to describe what is in front of you.</p>
              <PrimaryButton onClick={onRetryCamera}>
                <Camera aria-hidden="true" className="h-5 w-5" /> Turn on camera
              </PrimaryButton>
            </div>
          </div>
        )}

        {cameraProblem && (
          <div role="alert" className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-white">
            <div className="flex max-w-md flex-col items-center gap-4">
              <CameraOff aria-hidden="true" className="h-10 w-10 text-[#ff9aa9]" />
              <p className="text-lg font-semibold">
                {camera.error === "blocked"
                  ? "Camera access is blocked. Allow the camera in your browser's site settings, then try again."
                  : camera.error === "busy"
                    ? "Another app is using the camera. Close it, then try again."
                    : camera.error === "insecure"
                      ? "The camera needs a secure page. Open the app on localhost or over HTTPS."
                      : "No camera was found. Connect one, or use a photo or a sample instead."}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <PrimaryButton onClick={onRetryCamera}>
                  <RefreshCw aria-hidden="true" className="h-5 w-5" /> Try again
                </PrimaryButton>
                <GhostButton onClick={() => onSourceChange("sample")} className="border-white/30 bg-white/10 text-white hover:bg-white/20">
                  <Images aria-hidden="true" className="h-5 w-5" /> Use a sample
                </GhostButton>
              </div>
            </div>
          </div>
        )}

        {source === "upload" && !still && (
          <button
            type="button"
            onClick={onUploadClick}
            className="absolute inset-3 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-white/30 text-center text-white transition-colors hover:border-accent hover:bg-white/5"
          >
            <Upload aria-hidden="true" className="h-10 w-10 opacity-85" />
            <span className="text-lg font-bold">Choose a photo</span>
            <span className="max-w-xs text-sm text-white/75">Drop an image here, paste one with Ctrl+V, or press U to browse.</span>
          </button>
        )}
      </div>

      {frozen && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-iris-soft px-4 py-2.5">
          <p className="text-sm font-semibold text-fg">Showing the frame that was analysed.</p>
          <GhostButton onClick={onBackToLive} className="min-h-10 px-4 text-sm">
            <Video aria-hidden="true" className="h-4 w-4" /> {source === "camera" ? "Back to live view" : "Back to current image"}
          </GhostButton>
        </div>
      )}

      {source === "sample" && (
        <div role="radiogroup" aria-label="Sample scenes" className="flex gap-2 overflow-x-auto pb-1">
          {SAMPLES.map((sample) => {
            const selected = sample.id === sampleId;
            return (
              <button
                key={sample.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onPickSample(sample.id)}
                className={cx(
                  "group flex shrink-0 items-center gap-2.5 rounded-2xl border p-1.5 pr-3.5 text-left text-sm font-semibold transition-colors",
                  selected ? "border-accent bg-accent-soft text-fg" : "border-line bg-surface-2 text-fg-2 hover:border-line-strong hover:text-fg"
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sample.src} alt="" className="h-10 w-14 rounded-xl bg-black object-cover" />
                {sample.label}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
