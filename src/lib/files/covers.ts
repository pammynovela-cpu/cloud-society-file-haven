import { storage } from "@/lib/storage";
import { previewKind } from "./format";
import { fileExtension } from "./validation";

// Covers are small images built in the browser from the file itself. The file is read through
// the signed-in user's own storage access (same rules as opening it), so a cover can only exist
// for a file that user is allowed to view. Nothing is uploaded, stored or made linkable.

export type CoverKind =
  | "folder" | "image" | "pdf" | "video" | "audio"
  | "doc" | "sheet" | "slides" | "archive" | "text" | "other";

const EXTENSION_KIND: Record<string, CoverKind> = {
  doc: "doc", docx: "doc", odt: "doc", rtf: "doc", pages: "doc",
  xls: "sheet", xlsx: "sheet", ods: "sheet", csv: "sheet", numbers: "sheet",
  ppt: "slides", pptx: "slides", odp: "slides", key: "slides",
  zip: "archive", rar: "archive", "7z": "archive", tar: "archive", gz: "archive",
  txt: "text", md: "text", json: "text", xml: "text", html: "text", css: "text", js: "text", ts: "text",
};

type CoverItem = { owner_id: string; kind: string; name: string; mime_type: string | null; size_bytes: number; storage_path: string | null };

export function coverKind(item: Pick<CoverItem, "kind" | "name" | "mime_type">): CoverKind {
  if (item.kind === "folder") return "folder";
  const preview = previewKind(item);
  if (preview) return preview;
  const byExtension = EXTENSION_KIND[fileExtension(item.name)];
  if (byExtension) return byExtension;
  return (item.mime_type ?? "").startsWith("text/") ? "text" : "other";
}

/** Short label shown on a card, e.g. "PDF" or "DOCX". */
export function coverLabel(item: Pick<CoverItem, "kind" | "name" | "mime_type">): string {
  const extension = fileExtension(item.name).toUpperCase();
  if (extension && extension.length <= 5) return extension;
  const kind = coverKind(item);
  return kind === "pdf" ? "PDF" : "";
}

// A cover needs the whole file in memory, so very large files keep their type card.
const MAX_SOURCE_BYTES: Partial<Record<CoverKind, number>> = {
  image: 30 * 1024 * 1024,
  pdf: 25 * 1024 * 1024,
  video: 25 * 1024 * 1024,
};

/** Which real cover can be built for this file, or null when it only gets a type card. */
export function coverSource(item: CoverItem): "image" | "pdf" | "video" | null {
  const kind = coverKind(item);
  if (kind !== "image" && kind !== "pdf" && kind !== "video") return null;
  if (!item.storage_path) return null;
  const limit = MAX_SOURCE_BYTES[kind] ?? 0;
  return item.size_bytes > 0 && item.size_bytes <= limit ? kind : null;
}

const EDGE = 480;
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

/** Drops every cover held in memory. Called on sign-out. */
export function clearCovers() {
  for (const url of cache.values()) URL.revokeObjectURL(url);
  cache.clear();
  pending.clear();
}

let active = 0;
const waiting: Array<() => void> = [];
async function withSlot<T>(job: () => Promise<T>): Promise<T> {
  if (active >= 3) await new Promise<void>((resolve) => waiting.push(resolve));
  active += 1;
  try {
    return await job();
  } finally {
    active -= 1;
    waiting.shift()?.();
  }
}

function fit(width: number, height: number) {
  const scale = Math.min(1, EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Não foi possível gerar a prévia."))),
      "image/webp",
      0.82,
    );
  });
}

function draw(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const size = fit(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível gerar a prévia.");
  context.drawImage(source, 0, 0, size.width, size.height);
  return canvasToBlob(canvas);
}

async function imageCover(file: Blob): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      return await draw(bitmap, bitmap.width, bitmap.height);
    } finally {
      bitmap.close();
    }
  } catch {
    // Formats createImageBitmap cannot read directly (e.g. SVG) still decode through <img>.
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return await draw(image, image.naturalWidth || EDGE, image.naturalHeight || EDGE);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function videoCover(file: Blob): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (run: () => void) => {
      window.clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      run();
    };
    const fail = () => finish(() => reject(new Error("Este vídeo não pôde ser lido para gerar a prévia.")));
    const timer = window.setTimeout(fail, 15_000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = fail;
    video.onloadeddata = () => {
      // A moment into the video avoids the black first frame many files start with.
      const target = Number.isFinite(video.duration) ? Math.min(1, video.duration / 4) : 0;
      if (target > 0) video.currentTime = target;
      else video.dispatchEvent(new Event("seeked"));
    };
    video.onseeked = () => {
      if (!video.videoWidth) return fail();
      draw(video, video.videoWidth, video.videoHeight).then(
        (blob) => finish(() => resolve(blob)),
        fail,
      );
    };
    video.src = url;
  });
}

async function build(source: "image" | "pdf" | "video", path: string, cacheKey: string): Promise<string> {
  const file = await storage.download(path);
  let cover: Blob;
  if (source === "image") cover = await imageCover(file);
  else if (source === "video") cover = await videoCover(file);
  else cover = await (await import("./pdf-cover")).pdfCover(file, EDGE);
  const url = URL.createObjectURL(cover);
  cache.set(cacheKey, url);
  return url;
}

/** Object URL of the cover, or null when this file only gets a type card. Throws when it fails. */
export async function loadCover(item: CoverItem): Promise<string | null> {
  const source = coverSource(item);
  const path = item.storage_path;
  if (!source || !path) return null;
  const cacheKey = `${item.owner_id}:${path}`;
  const ready = cache.get(cacheKey);
  if (ready) return ready;
  const running = pending.get(cacheKey);
  if (running) return running;
  const job = withSlot(() => build(source, path, cacheKey)).finally(() => pending.delete(cacheKey));
  pending.set(cacheKey, job);
  return job;
}
