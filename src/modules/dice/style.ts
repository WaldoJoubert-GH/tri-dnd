// How a character's dice look: one style for all of them, and for any kind of die a style of its own.
// Saved with the sheet. Numbers are percentages.

export const KINDS = ["d20", "d12", "d10", "d100", "d8", "d6", "d4"] as const;
/** A d100 is thrown as two dice: this one for the tens, and a d10. */
export type Kind = (typeof KINDS)[number];

export const PATTERNS = { plain: "Plain", marble: "Marble", swirl: "Swirl", speckled: "Speckled", nebula: "Nebula", twotone: "Two-tone" };
export const FINISHES = { glossy: "Glossy", matte: "Matte", metal: "Metal", gem: "Gem", pearl: "Pearl" };
export const FONTS = { classic: "Classic", clean: "Clean", heavy: "Heavy", typewriter: "Typewriter", handwritten: "Handwritten" };
export const SYMBOLS = { none: "The number", star: "Star", crown: "Crown", swords: "Swords", skull: "Skull", sun: "Sun", heart: "Heart" };

export interface DieStyle {
  body: string;
  second: string;
  ink: string;
  pattern: keyof typeof PATTERNS;
  finish: keyof typeof FINISHES;
  /** How large the pattern is drawn. */
  zoom: number;
  /** How far you see into the die. */
  depth: number;
  glitter: number;
  /** How rounded the edges are. */
  round: number;
  font: keyof typeof FONTS;
  size: number;
  /** What stands on the highest face. */
  symbol: keyof typeof SYMBOLS;
  /** Pips on the d6. */
  pips: boolean;
  metalInk: boolean;
}

export interface DiceLook {
  all: DieStyle;
  own: Partial<Record<Kind, DieStyle>>;
}

export const LIMITS = { zoom: [50, 250], depth: [0, 100], glitter: [0, 100], round: [0, 100], size: [70, 120] } as const;

const ember: DieStyle = {
  body: "#d9541e", second: "#3a1030", ink: "#fff1d6", pattern: "swirl", finish: "glossy",
  zoom: 100, depth: 35, glitter: 0, round: 25, font: "classic", size: 100, symbol: "none", pips: false, metalInk: false,
};
export const SETS: Record<string, DieStyle> = {
  Ember: ember,
  Glacier: { ...ember, body: "#d3eef6", second: "#1f78ac", ink: "#0b2942", pattern: "marble", depth: 70 },
  Nebula: { ...ember, body: "#140f3d", second: "#d04fd8", ink: "#f8ecff", pattern: "nebula", depth: 80, glitter: 50 },
  Ivory: { ...ember, body: "#efe4cc", second: "#b08d5b", ink: "#3b1f14", pattern: "marble", finish: "matte", zoom: 145, round: 50 },
  Brass: { ...ember, body: "#c9973f", second: "#8a5a20", ink: "#1c1206", pattern: "plain", finish: "metal", round: 15 },
  Gunmetal: { ...ember, body: "#4a5160", second: "#20242c", ink: "#7fd6ff", pattern: "plain", finish: "metal", font: "clean", round: 5 },
  Emerald: { ...ember, body: "#0a9a5c", second: "#06503a", ink: "#ffe2a0", finish: "gem", metalInk: true, round: 5 },
  Pebble: { ...ember, body: "#7f8a84", second: "#2f3834", ink: "#ffffff", pattern: "speckled", finish: "matte", round: 75, font: "heavy" },
};

export const plainDice = (): DiceLook => ({ all: { ...ember }, own: {} });
export const styleOf = (look: DiceLook, kind: Kind): DieStyle => look.own[kind] ?? look.all;

/** The look with a change to all dice, or to one kind. A whole style for all dice replaces the kinds' own. */
export function restyled(look: DiceLook, kind: Kind | "all", patch: Partial<DieStyle>): DiceLook {
  if (kind !== "all") return { ...look, own: { ...look.own, [kind]: { ...styleOf(look, kind), ...patch } } };
  const whole = Object.keys(ember).every((k) => k in patch);
  const own = whole ? {} : Object.fromEntries(Object.entries(look.own).map(([k, s]) => [k, { ...s, ...patch }]));
  return { all: { ...look.all, ...patch }, own };
}

function readStyle(raw: unknown, base: DieStyle): DieStyle {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const color = (k: "body" | "second" | "ink") => (typeof r[k] === "string" && /^#[0-9a-f]{6}$/i.test(r[k]) ? r[k] : base[k]);
  const one = <T extends object>(k: keyof DieStyle, of: T) => (typeof r[k] === "string" && Object.hasOwn(of, r[k]) ? r[k] : base[k]) as keyof T;
  const num = (k: keyof typeof LIMITS) => (typeof r[k] === "number" && Number.isFinite(r[k]) ? Math.round(Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], r[k]))) : base[k]);
  const on = (k: "pips" | "metalInk") => (typeof r[k] === "boolean" ? r[k] : base[k]);
  return {
    body: color("body"), second: color("second"), ink: color("ink"),
    pattern: one("pattern", PATTERNS), finish: one("finish", FINISHES), font: one("font", FONTS), symbol: one("symbol", SYMBOLS),
    zoom: num("zoom"), depth: num("depth"), glitter: num("glitter"), round: num("round"), size: num("size"),
    pips: on("pips"), metalInk: on("metalInk"),
  };
}

/** Dice from a saved or imported sheet, with anything missing or impossible at its default. */
export function readDice(raw: unknown): DiceLook {
  const r = (raw && typeof raw === "object" ? raw : {}) as { all?: unknown; own?: Record<string, unknown> };
  const all = readStyle(r.all, ember);
  const own: DiceLook["own"] = {};
  for (const k of KINDS) if (r.own?.[k] && typeof r.own[k] === "object") own[k] = readStyle(r.own[k], all);
  return { all, own };
}

/** #rrggbb from a hue in degrees and a saturation and lightness from 0 to 1. */
function hsl(hue: number, s: number, l: number) {
  const part = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}

/** Any style, with numbers that stand out from the die. */
export function surprise(rng: () => number = Math.random): DieStyle {
  const pick = <T>(list: T[]) => list[Math.floor(rng() * list.length)];
  const keys = <T extends object>(of: T) => Object.keys(of) as (keyof T)[];
  const within = (a: number, b: number) => a + rng() * (b - a);
  const hue = rng() * 360;
  const dark = rng() < 0.6;
  return {
    ...ember,
    body: hsl(hue, within(0.4, 0.85), dark ? within(0.16, 0.34) : within(0.66, 0.82)),
    second: hsl(hue + pick([30, 160, 200, 320]), within(0.5, 0.9), dark ? within(0.3, 0.45) : within(0.58, 0.74)),
    ink: dark ? hsl(hue + 180, 0.7, 0.92) : hsl(hue + 180, 0.6, 0.1),
    pattern: pick(keys(PATTERNS)), finish: pick(keys(FINISHES)), font: pick(keys(FONTS)),
    zoom: Math.round(within(60, 180)), depth: Math.round(within(0, 100)), glitter: rng() < 0.35 ? Math.round(within(20, 70)) : 0, round: Math.round(within(5, 80)),
    metalInk: dark && rng() < 0.3,
  };
}
