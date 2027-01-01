// What a throw is made of, and the throw without 3D dice.

import { KINDS, type Kind } from "./style";

/** Dice of one size. With `keep`, two are thrown and the better or worse counts. */
export interface Group { sides: number; count: number; keep?: "high" | "low" }

/** The most dice the window has room for. */
export const MOST_DICE = 40;

/** The dice on the table for a pool: a d100 is two of them. Null when they can't be thrown, such as a d3 or a hundred d6. */
export function tableDice(groups: Group[]): { kind: Kind; group: number; index: number }[] | null {
  const dice = groups.flatMap((g, group) => Array.from({ length: g.count }, (_, index) => ({ kind: `d${g.sides}` as Kind, group, index })).flatMap((d) => (d.kind === "d100" ? [d, { ...d, kind: "d10" as Kind }] : [d])));
  return dice.length && dice.length <= MOST_DICE && dice.every((d) => KINDS.includes(d.kind)) ? dice : null;
}

/** What each die of a pool came to, from the faces of its table dice. Zero and double zero are the highest. */
export function readTable(groups: Group[], dice: { group: number; index: number }[], faces: number[]): number[][] {
  const sums = groups.map((g) => Array<number>(g.count).fill(0));
  dice.forEach((d, i) => (sums[d.group][d.index] += faces[i]));
  return sums.map((values, g) => values.map((v) => v || groups[g].sides));
}

/** The place of the die that counts. */
export const keptIndex = (keep: "high" | "low", values: number[]) => values.indexOf(keep === "high" ? Math.max(...values) : Math.min(...values));

export const rollPlain = (groups: Group[], rng: () => number = Math.random): number[][] =>
  groups.map((g) => Array.from({ length: g.count }, () => 1 + Math.floor(rng() * g.sides)));
