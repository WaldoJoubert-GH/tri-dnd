// What a field can be filled in with: what the free rules and the other books have in it.

import type { Book } from "../characters/books";
import { library } from "../characters/library";
import { parseDice } from "../characters/rules";
import { sources } from "./copy";
import { KINDS, type Kind } from "./model";

/** The parts of a list written with commas. One in brackets doesn't end a part. */
export const parts = (text: string) => text.split(/,(?![^(]*\))/).map((x) => x.trim());

/** The most used first, each in its most used spelling. */
function ranked(all: string[]) {
  const found = new Map<string, Map<string, number>>();
  for (const v of all) {
    const spellings = found.get(v.toLowerCase()) ?? new Map<string, number>();
    found.set(v.toLowerCase(), spellings.set(v, (spellings.get(v) ?? 0) + 1));
  }
  return [...found.values()]
    .map((spellings) => ({ text: [...spellings].sort((a, b) => b[1] - a[1])[0][0], times: [...spellings.values()].reduce((a, b) => a + b) }))
    .sort((a, b) => b.times - a.times || a.text.localeCompare(b.text, undefined, { numeric: true }))
    .map((x) => x.text);
}

/** What a house rule can take the place of. */
const replaceable = (free: Book, books: Book[]) => [
  ...library.classes.flatMap((c) => [...c.features, ...c.subclasses.flatMap((s) => s.features)]), ...library.species.flatMap((s) => s.traits),
  ...[free, ...books].flatMap((b) => [...b.feats, ...(b.features ?? [])]),
].map((x) => x.name);

/** By the key of each field that's written in. */
export function suggestions(kind: Kind, free: Book, books: Book[]): Record<string, string[]> {
  const fields = KINDS[kind].fields.filter((f) => f.type === "text" || f.type === "dice");
  if (!fields.length) return {};
  const entries = sources(kind, free, books).map((s) => s.make());
  return Object.fromEntries(fields.map((f) => {
    const values = entries.map((e) => String(e.values[f.key]));
    if (f.names) values.push(...sources(f.names, free, books).map((s) => s.name.trim()));
    if (kind === "rule") values.push(...replaceable(free, books));
    const all = values.flatMap((v) => (f.many ? parts(v) : [f.short ? f.short(v) : v.trim()])).filter((v) => v && (f.type !== "dice" || parseDice(v)));
    const first = f.suggest ?? [], listed = new Set(first.map((v) => v.toLowerCase()));
    return [f.key, [...first, ...ranked(all).filter((v) => !listed.has(v.toLowerCase()))]];
  }));
}
