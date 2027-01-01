// How a character's sheet looks, kept with the sheet: tri-code's project appearance, for characters.
// Their accent is `color`.

import type { Fx } from "../../shared/backdrop";

export type Corners = "sharp" | "soft" | "round";
/** When a moving background plays. */
export type Play = "front" | "always" | "still";

export interface Look {
  /** A key of BACKGROUNDS, or `file` for their own. */
  bg: string;
  /** Their own background's file (media.ts) and the name it was picked by. Kept while a preset is chosen. */
  file: string;
  fileName: string;
  /** How far the background fades into the page, in percent. */
  dim: number;
  fx: Fx;
  /** How much of the background shows through the panels, in percent, and whether that is blurred. */
  clear: number;
  blur: boolean;
  corners: Corners;
  panels: "flat" | "lifted";
  /** Unset plays in front, or never when the system asks for less motion. */
  play?: Play;
}

export const DIM_MAX = 85;
export const CLEAR_MAX = 85;
export const DEFAULT_COLOR = "#7aa2f7";
/** A saved colour, or the default. The first default was a violet, which nobody had picked. */
export const colorOf = (saved: unknown) => (typeof saved === "string" && /^#[0-9a-f]{6}$/i.test(saved) && saved !== "#8b5cf6" ? saved : DEFAULT_COLOR);
export const ACCENTS = [DEFAULT_COLOR, "#f7768e", "#9ece6a", "#bb9af7", "#7dcfff", "#ff9e64", "#f5a3d0", "#73daca"];
export const RADIUS: Record<Corners, string> = { sharp: "0rem", soft: "0.625rem", round: "1.125rem" };

export const plain = (): Look => ({
  bg: "none", file: "", fileName: "", dim: 0, fx: { kind: "dither", strength: 0 }, clear: 30, blur: true, corners: "soft", panels: "flat",
});

const tint = (a: string, p: number) => `color-mix(in srgb, ${a} ${p}%, transparent)`;

/** Drawn in CSS from the accent; shared/backdrop.ts draws the same on a canvas for the effects. */
export const BACKGROUNDS: Record<string, { name: string; css: (accent: string) => string }> = {
  none: { name: "None", css: () => "var(--canvas)" },
  aurora: { name: "Aurora", css: (a) => `radial-gradient(60% 80% at 12% 8%, ${tint(a, 48)}, transparent 70%), radial-gradient(50% 70% at 92% 95%, ${tint(a, 32)}, transparent 70%), var(--canvas)` },
  blueprint: { name: "Blueprint", css: (a) => `linear-gradient(${tint(a, 13)} 1px, transparent 1px) 0 0 / 32px 32px, linear-gradient(90deg, ${tint(a, 13)} 1px, transparent 1px) 0 0 / 32px 32px, radial-gradient(80% 80% at 50% 0%, ${tint(a, 12)}, transparent), var(--canvas)` },
  rings: { name: "Rings", css: (a) => `repeating-radial-gradient(circle at 78% 115%, transparent 0 26px, ${tint(a, 22)} 26px 27px), var(--canvas)` },
  dusk: { name: "Dusk", css: () => "linear-gradient(185deg, var(--dusk-a) 0%, var(--dusk-b) 40%, var(--dusk-c) 72%, var(--dusk-d) 100%)" },
};

/** Whether the sheet has a background at all. */
export const hasBackground = (l: Look) => l.bg !== "none" && (l.bg !== "file" || !!l.file);

/** A look from a saved or imported sheet, with anything missing or impossible at its default. */
export function readLook(raw: unknown): Look {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const d = plain();
  const percent = (v: unknown, max: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(0, v))) : or);
  const one = <T extends string>(v: unknown, of: readonly T[], or: T) => (of.includes(v as T) ? (v as T) : or);
  const file = typeof r.file === "string" ? r.file : "";
  const look: Look = {
    bg: typeof r.bg === "string" && (Object.hasOwn(BACKGROUNDS, r.bg) || (r.bg === "file" && file)) ? r.bg : "none",
    file,
    fileName: typeof r.fileName === "string" ? r.fileName : "",
    dim: percent(r.dim, DIM_MAX, d.dim),
    fx: { kind: one(r.fx?.kind, ["dither", "halftone"], "dither"), strength: percent(r.fx?.strength, 100, 0) },
    clear: percent(r.clear, CLEAR_MAX, d.clear),
    blur: typeof r.blur === "boolean" ? r.blur : d.blur,
    corners: one(r.corners, ["sharp", "soft", "round"], d.corners),
    panels: one(r.panels, ["flat", "lifted"], d.panels),
  };
  if (r.fx?.tone === "accent") look.fx.tone = "accent";
  if (["front", "always", "still"].includes(r.play)) look.play = r.play;
  return look;
}
