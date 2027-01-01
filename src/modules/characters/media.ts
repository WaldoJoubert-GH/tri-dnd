// Tokens and backgrounds: picking them, reading them back as blob: URLs, and taking them along in an
// exported sheet. src-tauri/src/media.rs keeps the files. Not data URLs: Chromium drops a CSS
// background whose data URL runs to megabytes.

import { invoke } from "@tauri-apps/api/core";
import { animatedImage } from "../../shared/animated";
import { complete } from "./complete";
import type { Character } from "./types";

const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", bmp: "image/bmp", svg: "image/svg+xml", mp4: "video/mp4", webm: "video/webm",
};
const SAME: Record<string, string> = { jpeg: "jpg", apng: "png", m4v: "mp4" };
export const IMAGE_TYPES = ".png,.apng,.jpg,.jpeg,.gif,.webp,.avif,.bmp,.svg";
export const BACKGROUND_TYPES = `${IMAGE_TYPES},.mp4,.m4v,.webm`;

const extOf = (name: string) => {
  const ext = name.split(".").pop()!.toLowerCase();
  return SAME[ext] ?? ext;
};

const add = async (blob: Blob, ext: string) => invoke<string>("media_add", new Uint8Array(await blob.arrayBuffer()), { headers: { ext } });
const read = async (name: string) => new Blob([await invoke<ArrayBuffer>("media_read", { name })], { type: MIME[extOf(name)] });

/** `still` is a frame of a moving file: shown while it's paused, and what an effect is drawn from. */
export type Loaded = { url: string; video: boolean; still?: string };
export const stillUrl = (f: Loaded) => f.still ?? f.url;

export function release(f: Loaded | undefined) {
  if (!f) return;
  URL.revokeObjectURL(f.url);
  if (f.still) URL.revokeObjectURL(f.still);
}

/** Draws part of a picture, at most `max` pixels on its longest side, as WebP. */
function draw(from: CanvasImageSource, x: number, y: number, w: number, h: number, max: number): Promise<Blob> {
  const k = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(from, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("That picture couldn't be read."))), "image/webp", 0.9));
}

async function decode(url: string) {
  const im = new Image();
  im.src = url;
  await im.decode().catch(() => { throw new Error("That picture couldn't be read."); });
  // An SVG with no size of its own has none here either.
  return { im, w: im.naturalWidth || 512, h: im.naturalHeight || 512 };
}

/** A frame a second in, as many videos fade in from black. Fails when this system can't play it. */
async function videoStill(url: string): Promise<Blob> {
  const v = document.createElement("video");
  v.muted = true;
  v.preload = "auto";
  const wait = (type: string) =>
    new Promise<void>((done, fail) => {
      const no = () => { clearTimeout(timer); fail(new Error("This system can't play that video.")); };
      const timer = window.setTimeout(no, 15_000);
      v.addEventListener(type, () => { clearTimeout(timer); done(); }, { once: true });
      v.addEventListener("error", no, { once: true });
    });
  try {
    const loaded = wait("loadeddata");
    v.src = url;
    await loaded;
    if (!v.videoWidth) throw new Error("This system can't play that video.");
    const moved = wait("seeked");
    v.currentTime = Number.isFinite(v.duration) ? Math.min(1, v.duration / 2) : 0;
    await moved;
    return await draw(v, 0, 0, v.videoWidth, v.videoHeight, 2560);
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}

async function prepare(blob: Blob): Promise<Loaded> {
  const url = URL.createObjectURL(blob);
  const video = blob.type.startsWith("video/");
  try {
    if (video) return { url, video, still: URL.createObjectURL(await videoStill(url)) };
    const { im, w, h } = await decode(url);
    // An APNG's animation chunk can sit after a colour profile, so read well past the header.
    const moving = animatedImage(new Uint8Array(await blob.slice(0, 1 << 20).arrayBuffer()));
    return { url, video, still: moving ? URL.createObjectURL(await draw(im, 0, 0, w, h, 2560)) : undefined };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

/** Loads a background. Whoever asked lets go of it with `release`. */
export const loadBackground = async (name: string) => prepare(await read(name));

/** Keeps a picked file as a background, once it's known to show. Returns its name. */
export async function addBackground(file: File) {
  const ext = extOf(file.name);
  if (!(ext in MIME)) throw new Error(`${file.name} isn't an image, a GIF, an MP4 or a WebM.`);
  release(await prepare(new Blob([file], { type: MIME[ext] })));
  return add(file, ext);
}

/** Keeps a picked image as a token: a square, from the middle, or near the top of a tall one, where the face is. */
export async function addToken(file: File) {
  const url = URL.createObjectURL(new Blob([file], { type: MIME[extOf(file.name)] ?? file.type }));
  try {
    const { im, w, h } = await decode(url);
    const side = Math.min(w, h);
    return await add(await draw(im, (w - side) / 2, (h - side) * 0.15, side, side, 512), "webp");
  } finally {
    URL.revokeObjectURL(url);
  }
}

const tokens = new Map<string, Promise<string | undefined>>();
/** A token's URL, kept for as long as the app runs: they're small, and lists show them again and again. */
export function tokenUrl(name: string) {
  let url = tokens.get(name);
  if (!url) {
    url = read(name).then((b) => URL.createObjectURL(b), (e) => {
      console.error("token failed to load:", e);
      tokens.delete(name);
      return undefined;
    });
    tokens.set(name, url);
  }
  return url;
}

// ---- in exported files

const dataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });

/** The sheet as JSON with its pictures in `media`. A video is left out, for its size, and so is a file that can't be read. */
export async function pack(json: string) {
  const c = JSON.parse(json) as Character;
  const media: Record<string, string> = {};
  for (const name of new Set([c.token, c.look.file])) {
    if (!name || MIME[extOf(name)]?.startsWith("video/")) continue;
    try {
      media[name] = await dataUrl(await read(name));
    } catch (e) {
      console.error("picture left out of the export:", e);
    }
  }
  return JSON.stringify(Object.keys(media).length ? { ...c, media } : c);
}

/** Several sheets as one file. */
export const packAll = async (sheets: string[]) => {
  const characters: unknown[] = [];
  for (const json of sheets) characters.push(JSON.parse(await pack(json)));
  return JSON.stringify({ characters });
};

/** The sheets in an exported file, one or several. Refuses the file when any of them isn't a sheet, so none is half imported. */
export function sheetsIn(json: string): string[] {
  let raw: { characters?: unknown } | null = null;
  try {
    raw = JSON.parse(json);
  } catch {
    // complete() says what's wrong with it
  }
  const sheets = Array.isArray(raw?.characters) ? raw.characters.map((c) => JSON.stringify(c) ?? "") : [json];
  if (!sheets.length) throw new Error("There are no characters in this file.");
  sheets.forEach(complete);
  return sheets;
}

/** Reads an exported sheet, and keeps the pictures in it. */
export async function unpack(json: string): Promise<Character> {
  const c = complete(json) as Character & { media?: Record<string, unknown> };
  const { media } = c;
  delete c.media;
  const keep = async (name: string) => {
    const url = media && typeof media === "object" && Object.hasOwn(media, name) ? media[name] : undefined;
    const data = typeof url === "string" ? /^data:image\/[\w.+-]+;base64,(.+)$/.exec(url)?.[1] : undefined;
    const ext = extOf(name);
    // Without its picture, the name may still be one of this app's own files.
    if (!data || !(ext in MIME)) return read(name).then(() => name, () => "");
    return add(new Blob([Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))]), ext);
  };
  if (c.token) c.token = await keep(c.token);
  if (c.look.file) c.look.file = await keep(c.look.file);
  if (!c.look.file && c.look.bg === "file") c.look.bg = "none";
  return c;
}
