"use client";

// Frame capture helpers. Frames are downscaled before upload: the models run at
// <= 1024 px anyway, and a smaller JPEG keeps the round trip fast on CPU-only machines.

const MAX_SIDE = 1024;
const THUMB_SIDE = 160;

function drawScaled(source, width, height, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  return { url: canvas.toDataURL("image/jpeg", quality), w, h };
}

/** Grab the current video frame. Returns { image, frame, thumb } or null. */
export function captureVideo(video) {
  if (!video || !video.videoWidth) return null;
  const full = drawScaled(video, video.videoWidth, video.videoHeight, MAX_SIDE, 0.86);
  const thumb = drawScaled(video, video.videoWidth, video.videoHeight, THUMB_SIDE, 0.7);
  return { image: full.url, frame: { w: full.w, h: full.h }, thumb: thumb.url };
}

/** Capture a loaded <img>. */
export function captureImage(img) {
  if (!img || !img.complete || !img.naturalWidth) return null;
  const full = drawScaled(img, img.naturalWidth, img.naturalHeight, MAX_SIDE, 0.88);
  const thumb = drawScaled(img, img.naturalWidth, img.naturalHeight, THUMB_SIDE, 0.7);
  return { image: full.url, frame: { w: full.w, h: full.h }, thumb: thumb.url };
}

/** Read a user-chosen file into a data URL suitable for display. */
export function readImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("That file is not an image. Choose a JPG, PNG or WebP photo."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve({ url: reader.result, name: file.name });
    reader.onerror = () => reject(new Error("The image could not be opened."));
    reader.readAsDataURL(file);
  });
}
