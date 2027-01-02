// What the assistant's tools are made of, and what the ones for a sheet and for a homebrew book share.

import { type Static, int, obj, oneOf, opt, str } from "@earendil-works/pi-schema";
import { freeRules, type Book } from "../characters/books";
import { library, type Subclass } from "../characters/library";
import * as rules from "../characters/rules";

/** Where rules are looked up besides the free ones. */
export interface Shelf { books: Book[]; subclasses: (className: string) => Subclass[] }
/** One line on the card: what changes, and anything else to know. */
export interface Done { summary: string; note?: string }

interface Base {
  name: string; label: string; description: string; parameters: object;
  /** What its fields are called in the window they're changed in, where that isn't plain from their key. */
  labels?: Record<string, string>;
  /** Long text is Markdown. */
  rich?: boolean;
  /** Whether a field applies, with the others as they are. */
  applies?: (key: string, values: Record<string, unknown>) => boolean;
}

/** What the window for a change shows besides what the model gave. */
export interface Details {
  /** What the fields are when they're not given: as it is now, or what a new one starts with. */
  all?: Record<string, unknown>;
  /** What takes the place of what was given, as making the change does too. */
  over?: Record<string, unknown>;
  /** It changes something that's there, which `all` is from. */
  existing?: boolean;
  /** Which thing it's about, and so can't be changed. */
  fixed?: string[];
  hide?: string[];
  /** More to read, such as the text of what's taken away. */
  about?: string;
  /** To pick from. */
  options?: Record<string, string[]>;
  /** The fields, when there are more than the model is told of. */
  parameters?: object;
  labels?: Record<string, string>;
}
/** `T` is what's open, and `S` where things are looked up. */
export type Reader<T, S = Shelf> = Base & { writes: false; run: (doc: T, args: any, shelf: S) => unknown };
/** Changes the copy it's given and says what it did, or throws what's wrong in words the model can act on. */
export type Writer<T, S = Shelf> = Base & { writes: true; run: (doc: T, args: any, shelf: S, edited?: boolean) => Done; details?: (doc: T, args: any, shelf: S) => Details };
export type Tool<T, S = Shelf> = Reader<T, S> | Writer<T, S>;

/** What a conversation is about: a sheet, or a book. */
export interface Subject<T, S = Shelf> {
  prompt: string;
  tools: Tool<T, S>[];
  /** Keeps it possible after a change. */
  tidy: (doc: T) => T;
  /** Cut into the parts that are undone on their own, and put back together. */
  split: (doc: T) => Record<string, unknown>;
  join: (parts: Record<string, unknown>) => T;
}

type Made<S extends object, T, Sh, R> = Omit<Base, "parameters"> & { parameters: S; /** `edited`: the player changed it first. */ run: (doc: T, args: Static<S>, shelf: Sh, edited?: boolean) => R };
/** The makers of tools for one kind of subject. */
export const toolsFor = <T, Sh extends Shelf = Shelf>() => ({
  reads: <S extends object>(t: Made<S, T, Sh, unknown>): Reader<T, Sh> => ({ ...t, writes: false }),
  writes: <S extends object>(t: Made<S, T, Sh, Done> & { details?: (doc: T, args: Static<S>, shelf: Sh) => Details }): Writer<T, Sh> => ({ ...t, writes: true }),
});

// ---- finding things

export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const find = <T extends { name: string }>(list: T[], name: string) => list.find((x) => same(x.name, name));
export const list = (names: string[]) => names.join(", ") || "none";

/** One of several by name, or an error that says what there is. */
export function pickFrom<T extends { name: string }>(all: T[], name: string, what: string, where: string): T {
  const found = find(all, name);
  if (!found) throw new Error(`There's no ${what} called "${name}" ${where}. There are: ${list(all.map((x) => x.name))}.`);
  return found;
}

/** The free rules first, then the player's books. */
export const shelves = (shelf: Shelf) => [freeRules, ...shelf.books];
export function lookUp<K extends "spells" | "weapons" | "gear" | "feats">(shelf: Shelf, kind: K, name: string): { entry: Book[K][number]; book: Book } | undefined {
  for (const book of shelves(shelf)) {
    const entry = find(book[kind] as Book[K][number][], name);
    if (entry) return { entry, book };
  }
}

export const readDice = (text: string) => {
  const dice = rules.parseDice(text);
  if (!dice) throw new Error(`"${text}" isn't dice. Write them like 2d6+3.`);
  return rules.formatDice(dice).replace("−", "-");
};
export const short = (text: string, most = 90) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);
export const written = (text: string) => text.trim().replace(/\s+/g, " ");
/** The text that a change takes the place of. */
export const replaces = (old: string) => (old.trim() ? `Replaces: ${short(written(old))}` : undefined);

export const sentences = (...parts: (string | undefined | null | false)[]) => parts.flatMap((p) => p || []).map((p) => p.replace(/\.$/, "")).join(". ") || undefined;

// ---- looking in the rules

const KINDS = ["spells", "weapons", "gear", "feats", "classes", "species", "backgrounds"] as const;
const MOST_FOUND = 40;

export const searchRules = toolsFor<unknown>().reads({
  name: "search_rules", label: "looked in the rules",
  description: `Looks in the 2024 free rules and the player's own books. Lists up to ${MOST_FOUND} matches, with their full text when there are three or fewer. Use it before suggesting a spell, weapon, feat, class or other choice.`,
  parameters: obj({
    kind: oneOf([...KINDS]),
    text: opt(str({ description: "Part of the name. Leave out to list all." })),
    className: opt(str({ description: "For spells: only those of this class." })),
    level: opt(int({ minimum: 0, maximum: 9, description: "For spells: only of this level. 0 is a cantrip." })),
  }),
  run: (_, a, shelf) => {
    const wanted = (a.text ?? "").trim().toLowerCase();
    const hit = (x: { name: string }) => x.name.toLowerCase().includes(wanted);
    const result = (all: { name: string; from?: string; brief: string; full: unknown }[]) => {
      const exact = all.filter((x) => x.name.toLowerCase() === wanted);
      const few = exact.length ? exact : all;
      if (few.length <= 3) return few.map(({ name, from, full }) => ({ name, from, ...(full as object) }));
      return { found: all.length, showing: Math.min(all.length, MOST_FOUND), entries: all.slice(0, MOST_FOUND).map((x) => `${x.name}${x.brief && `: ${x.brief}`}${x.from ? ` [${x.from}]` : ""}`) };
    };
    const from = (b: Book) => (b === freeRules ? undefined : b.name);
    const books = shelves(shelf);
    switch (a.kind) {
      case "spells":
        return result(books.flatMap((b) => b.spells
          .filter((s) => hit(s) && (a.level === undefined || s.level === a.level) && (!a.className || [...s.classes, ...(s.subclasses ?? [])].some((x) => same(x, a.className!))))
          .map((s) => ({ name: s.name, from: from(b), brief: [rules.spellKind(s.level, s.school), s.dice && `${s.dice} ${s.type}`, s.concentration && "concentration"].filter(Boolean).join(", "), full: s }))));
      case "weapons":
        return result(books.flatMap((b) => b.weapons.filter(hit).map((w) => ({ name: w.name, from: from(b), brief: `${w.simple ? "simple" : "martial"}, ${w.dice} ${w.type}, ${w.range}`, full: w }))));
      case "gear":
        return result([...books.flatMap((b) => b.gear.filter(hit).map((g) => ({ name: g.name, from: from(b), brief: g.kind, full: g }))), ...library.armor.filter((x) => hit(x) && !find(library.gear, x.name)).map((x) => ({ name: x.name, brief: `${x.kind}, armor class ${x.ac}`, full: x }))]);
      case "feats":
        return result(books.flatMap((b) => b.feats.filter(hit).map((f) => ({ name: f.name, from: from(b), brief: f.kind, full: f }))));
      case "species":
        return result(library.species.filter(hit).map((s) => ({ name: s.name, brief: `speed ${s.speed}, ${list(s.traits.map((t) => t.name))}`, full: s })));
      case "backgrounds":
        return result(library.backgrounds.filter(hit).map((b) => ({ name: b.name, brief: `${list(b.abilities)}; ${list(b.skills)}; ${b.feat}`, full: b })));
      case "classes":
        return result(library.classes.filter(hit).map((k) => ({
          name: k.name, brief: `d${k.hitDie}, saves ${list(k.saves)}, ${k.caster === "none" ? "no spells" : "casts spells"}`,
          // Without the text of every feature, which is most of the free rules.
          full: { ...k, cantrips: undefined, prepared: undefined, features: k.features.map((f) => `Level ${f.level}: ${f.name}`), subclasses: [...shelf.subclasses(k.name), ...k.subclasses].map((s) => ({ name: s.name, features: s.features.map((f) => `Level ${f.level}: ${f.name}`) })) },
        })));
    }
  },
});
