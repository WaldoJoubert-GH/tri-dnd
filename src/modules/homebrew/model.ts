// What a homebrew book is made of: chapters of entries, each kind with its own fields. A book is saved as one of the
// books the rules are looked up in (characters/books.ts), with what was written under `own`.

import type { Book, Edition } from "../characters/books";
import type { Weapon } from "../characters/library";
import { plain } from "../characters/open5e";
import { ABILITY_LABEL, ABILITIES, CANTRIP_LEVELS, formatDice, ownLevels, SCHOOLS, parseDice, spellDice } from "../characters/rules";
import { newId } from "../characters/starters";
import type { Cost, FeatNumbers, LevelDice } from "../characters/types";

export type Kind = "text" | "rule" | "spell" | "weapon" | "item" | "feat" | "species" | "subclass" | "creature";
export type Value = string | number | boolean;

export interface FieldDef {
  key: string;
  label: string;
  /** `dice` is text that has to be dice. */
  type: "text" | "dice" | "number" | "select" | "check";
  options?: [value: string, label: string][];
  placeholder?: string;
  hint?: string;
  wide?: boolean;
  /** Several, with commas between them. */
  many?: boolean;
  /** Listed to pick from before what the books have (suggest.ts). */
  suggest?: string[];
  /** Picked from the names of these entries, this book's too. */
  names?: Kind;
  /** The part of what another book has that's worth listing. */
  short?: (v: string) => string;
  /** What a new entry has. Without it: nothing, or the first option. */
  first?: number;
  /** Only asked for when this is so. */
  when?: (e: Entry) => boolean;
}

/** One of a species' traits, a subclass's features or a creature's actions. */
export interface Row { id: string; name: string; /** For a subclass. */ level: number; text: string }

export interface Entry {
  id: string;
  kind: Kind;
  /** Empty for writing. */
  name: string;
  /** Markdown. */
  text: string;
  values: Record<string, Value>;
  rows: Row[];
  /** A spell's dice from a character level on. */
  byLevel: LevelDice[];
  /** The book it was copied from, and its licence: an open one asks for credit. */
  credit: string;
}

export interface Chapter { id: string; title: string; entries: Entry[] }
export const PAPERS = ["plain", "parchment", "night"] as const;
export type Paper = (typeof PAPERS)[number];
/** What the player wrote. */
export interface Own { by: string; about: string; color: string; paper: Paper; chapters: Chapter[] }
/** A book as it's edited. */
export interface Draft { key: string; name: string; edition: Edition; own: Own }

export const COLORS = ["#1f5f6b", "#7a2e3b", "#3d4f8f", "#4d6b3c", "#8a5a1f", "#5b3f7d", "#39424e", "#c9a24a"];
/** The heading house rules have in the rules lookup. */
export const HOUSE_RULES = "House rules";

const text = (key: string, label: string, more: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: "text", ...more });
const dice = (key: string, label: string, placeholder: string): FieldDef => ({ key, label, type: "dice", placeholder });
const number = (key: string, label: string, first = 0): FieldDef => ({ key, label, type: "number", first });
const check = (key: string, label: string): FieldDef => ({ key, label, type: "check" });
const select = (key: string, label: string, options: [string, string][]): FieldDef => ({ key, label, type: "select", options });
const same = (...all: string[]) => all.map((x): [string, string] => [x, x]);

const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];
const CREATURES = ["aberration", "beast", "celestial", "construct", "dragon", "elemental", "fey", "fiend", "giant", "humanoid", "monstrosity", "ooze", "plant", "undead"];

export const levelName = (l: number) => (l ? `Level ${l}` : "Cantrip");

interface KindDef { one: string; many: string; about: string; fields: FieldDef[]; /** What its rows are called. */ row?: { one: string; many: string } }
export const KINDS: Record<Kind, KindDef> = {
  text: { one: "Writing", many: "Writing", about: "Paragraphs, lists, tables and read-aloud boxes", fields: [] },
  rule: {
    one: "House rule", many: HOUSE_RULES, about: "Something your table plays differently",
    fields: [text("replaces", "Takes the place of", { placeholder: "The usual rule, if there is one", wide: true }), select("status", "Status", [["play", "In play"], ["trial", "Trying it out"]])],
  },
  spell: {
    one: "Spell", many: "Spells", about: "Cast and rolled from the sheet",
    fields: [
      select("level", "Level", Array.from({ length: 10 }, (_, l) => [String(l), levelName(l)])),
      text("school", "School", { placeholder: "Evocation", suggest: SCHOOLS }),
      select("cost", "Casting time", [["action", "Action"], ["bonus", "Bonus action"], ["reaction", "Reaction"], ["other", "Longer"]]),
      text("time", "How long", { placeholder: "10 minutes", when: (e) => e.values.cost === "other" }),
      text("range", "Range", { placeholder: "60 ft" }), text("duration", "Duration", { placeholder: "Instantaneous" }),
      text("components", "Components", { placeholder: "V, S, M (a feather)", short: (v) => v.replace(/\s*\(.*$/s, "") }), text("classes", "Classes", { placeholder: "Druid, Wizard", many: true }),
      text("subclasses", "Subclasses", { placeholder: "Evoker", many: true, names: "subclass" }), text("feats", "Feats", { placeholder: "Magic Initiate", many: true, names: "feat" }),
      dice("dice", "Dice", "2d6"), text("type", "Damage or healing", { placeholder: "cold", hint: "“healing” adds the caster's modifier." }), { ...dice("perLevel", "More per slot level", "1d6"), when: (e) => e.values.level !== "0" },
      check("attack", "Spell attack"), check("concentration", "Concentration"), check("ritual", "Ritual"),
    ],
  },
  weapon: {
    one: "Weapon", many: "Weapons", about: "Becomes an attack on the sheet",
    fields: [dice("dice", "Damage dice", "1d8"), text("type", "Damage type", { placeholder: "piercing" }), text("range", "Range", { placeholder: "5 ft" }), text("properties", "Properties", { placeholder: "Finesse, Light", many: true }), select("simple", "Category", [["simple", "Simple"], ["martial", "Martial"]]), check("ranged", "Ranged")],
  },
  item: {
    one: "Item", many: "Items", about: "Magic items and other gear",
    fields: [select("sort", "Kind", same("Magic item", "Adventuring Gear")), text("type", "Type", { placeholder: "Ring, potion, wondrous item" }), select("rarity", "Rarity", [["", "None"], ...same("Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact")]), check("attunement", "Needs attunement")],
  },
  feat: {
    one: "Feat", many: "Feats", about: "Adds its bonuses to the sheet",
    fields: [select("sort", "Kind", same("General", "Origin", "Fighting Style", "Epic Boon")), text("needs", "Needs", { placeholder: "Level 4+" }), number("ac", "Armor class"), number("initiative", "Initiative"), number("speed", "Speed in feet"), number("maxHp", "Maximum hit points")],
  },
  species: { one: "Species", many: "Species", about: "A people to play, with their traits", fields: [text("size", "Size", { placeholder: "Medium", suggest: SIZES, short: (v) => /^\w*/.exec(v)![0] }), number("speed", "Speed in feet", 30)], row: { one: "trait", many: "Traits" } },
  subclass: { one: "Subclass", many: "Subclasses", about: "Features by level for one class", fields: [text("className", "Class", { placeholder: "Ranger", wide: true })], row: { one: "feature", many: "Features" } },
  creature: {
    one: "Creature", many: "Creatures", about: "A stat block for the DM",
    fields: [text("sort", "Size and type", { placeholder: "Large monstrosity", suggest: SIZES.flatMap((s) => CREATURES.map((c) => `${s} ${c}`)) }), text("challenge", "Challenge", { placeholder: "2", suggest: ["0", "1/8", "1/4", "1/2", ...Array.from({ length: 30 }, (_, i) => String(i + 1))] }), number("ac", "Armor class", 12), dice("hp", "Hit points", "6d8+12"), text("speed", "Speed", { placeholder: "30 ft", suggest: ["20 ft", "30 ft", "40 ft", "50 ft", "30 ft, climb 30 ft", "30 ft, fly 60 ft", "30 ft, swim 30 ft"] }), ...ABILITIES.map((a) => number(a, ABILITY_LABEL[a], 10))],
    row: { one: "action", many: "Actions" },
  },
};
export const ALL_KINDS = Object.keys(KINDS) as Kind[];

// ---- making them, and reading them from a file or the database

const words = (v: unknown, most = 100_000) => (typeof v === "string" ? v.slice(0, most) : "");
const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

function valueOf(f: FieldDef, v: unknown): Value {
  if (f.type === "check") return v === true;
  if (f.type === "number") return Number.isFinite(v) ? Math.trunc(v as number) : (f.first ?? 0);
  if (f.type === "select") return f.options!.some(([x]) => x === v) ? (v as string) : f.options![0][0];
  return words(v, 500);
}

export const newRow = (r: Partial<Row> = {}): Row => ({ id: newId(), name: words(r.name, 500), level: Math.min(20, Math.max(1, Math.trunc(Number(r.level)) || 3)), text: words(r.text) });

/** An entry with all its fields, whatever it's given. */
export function newEntry(kind: Kind, e: Partial<Omit<Entry, "rows">> & { rows?: Partial<Row>[] } = {}): Entry {
  return {
    id: newId(), kind, name: words(e.name, 500), text: words(e.text), credit: words(e.credit, 500),
    values: Object.fromEntries(KINDS[kind].fields.map((f) => [f.key, valueOf(f, e.values?.[f.key])])),
    rows: KINDS[kind].row ? list(e.rows).map(newRow) : [],
    byLevel: kind === "spell" ? list(e.byLevel).map((x) => ({ level: Math.min(20, Math.max(1, Math.trunc(Number(x.level)) || 1)), dice: words(x.dice, 500) })) : [],
  };
}
export const newChapter = (title = "", entries: Entry[] = []): Chapter => ({ id: newId(), title, entries });

export const newDraft = (color = COLORS[0]): Draft => ({ key: `own:${newId()}`, name: "", edition: "2024", own: { by: "", about: "", color, paper: "plain", chapters: [newChapter(HOUSE_RULES)] } });

/** A saved or shared book to edit. Files come from other people, so nothing in it is taken as it is. */
export function readDraft(raw: unknown): Draft {
  const b = raw as Partial<Draft> | null, own = b?.own as Partial<Own> | undefined;
  if (!b || typeof b !== "object" || typeof b.name !== "string" || !own || !Array.isArray(own.chapters)) throw new Error("This isn't a homebrew book.");
  const chapters = list(own.chapters).map((c) => newChapter(words(c.title, 500), list(c.entries).filter((e) => Object.hasOwn(KINDS, e.kind)).map((e) => newEntry(e.kind, e))));
  return {
    key: typeof b.key === "string" && /^own:\w+$/.test(b.key) ? b.key : `own:${newId()}`,
    name: words(b.name, 500),
    edition: b.edition === "2014" ? "2014" : "2024",
    own: {
      by: words(own.by, 500), about: words(own.about),
      color: typeof own.color === "string" && /^#[0-9a-f]{6}$/i.test(own.color) ? own.color : COLORS[0],
      paper: PAPERS.includes(own.paper as Paper) ? (own.paper as Paper) : "plain",
      chapters: chapters.length ? chapters : [newChapter()],
    },
  };
}

export const entriesOf = (own: Own) => own.chapters.flatMap((c) => c.entries);

/** What an entry is called in a list. */
export function titleOf(e: Entry) {
  if (e.kind !== "text") return e.name.trim() || `Unnamed ${KINDS[e.kind].one.toLowerCase()}`;
  const line = plain(e.text.replace(/^> ?/gm, "")).split("\n")[0];
  return line.length > 48 ? `${line.slice(0, 48).replace(/\s+\S*$/, "")}…` : line || "Empty writing";
}

// ---- what's worth a look before playing with it

export interface Problem { id: string; title: string; text: string }

export function problems(own: Own): Problem[] {
  const out: Problem[] = [];
  const seen = new Set<string>();
  for (const e of entriesOf(own)) {
    const say = (text: string) => out.push({ id: e.id, title: titleOf(e), text });
    if (e.kind === "text") continue;
    const name = e.name.trim().toLowerCase();
    if (!name) say("It needs a name before it shows up in the rules.");
    else if (seen.has(`${e.kind}:${name}`)) say(`There's another ${KINDS[e.kind].one.toLowerCase()} with this name.`);
    seen.add(`${e.kind}:${name}`);
    for (const f of KINDS[e.kind].fields) {
      if (f.when && !f.when(e)) continue;
      const v = String(e.values[f.key]).trim();
      if (f.type === "dice" && v && !parseDice(v)) say(`“${v}” can't be rolled. Write ${f.label.toLowerCase()} like 2d6+3.`);
    }
    if (e.kind === "spell") {
      const levels = e.byLevel.map((x) => x.level), twice = levels.find((l, i) => levels.indexOf(l) !== i);
      if (twice) say(`It has dice for level ${twice} more than once.`);
      for (const x of e.byLevel) if (!parseDice(x.dice)) say(x.dice.trim() ? `“${x.dice}” can't be rolled. Write the dice for level ${x.level} like 2d6+3.` : `It has no dice for level ${x.level}.`);
      const more = e.values.level !== "0" && parseDice(String(e.values.perLevel));
      const other = more && more.count ? [String(e.values.dice), ...e.byLevel.map((x) => x.dice)].map(parseDice).find((d) => d && d.sides !== more.sides) : null;
      if (more && other) say(`Higher slots add d${more.sides}s to ${other.count ? `d${other.sides}s` : "a fixed number"}. What's added has to be the same kind of dice.`);
    }
    if ((e.kind === "spell" || e.kind === "weapon") && (e.values.dice || e.byLevel.length) && !String(e.values.type).trim()) say("It has dice, but doesn't say what they're for. Add a type such as fire.");
    if (e.kind === "weapon" && !e.values.dice) say("It has no damage dice.");
    if (e.kind !== "weapon" && !e.text.trim() && !e.rows.length) say("It has no description yet.");
  }
  return out;
}

// ---- as a book to look things up in

/** Markdown as the plain text a sheet shows. */
export const sheetText = (md: string) => plain(md.replace(/^> ?/gm, ""));
const commas = (v: Value) => String(v).split(",").map((x) => x.trim()).filter(Boolean);
const str = (v: Value) => String(v).trim();
const joined = (...parts: (string | false)[]) => parts.filter(Boolean).join("\n\n");
const credit = (e: Entry) => e.credit && `Based on ${e.credit}.`;

const ordinal = (n: number) => `${n}${n > 3 && n < 21 ? "th" : ["th", "st", "nd", "rd"][n]}`;
const LIST = new Intl.ListFormat("en", { type: "conjunction" });

/** How a spell's dice change with its caster's level, in the rules' words. Empty when they don't, or its text already says so. */
export function growth(e: Entry): string {
  if (e.kind !== "spell") return "";
  const s = { level: Number(e.values.level), dice: str(e.values.dice), perLevel: "", byLevel: e.byLevel };
  const own = ownLevels(s), base = parseDice(s.dice);
  const levels = own.length ? [...new Set(own.map((x) => x.level))] : s.level === 0 && base ? CANTRIP_LEVELS : [];
  // Each with what it was before.
  const all = levels.map((level, i) => ({ level, now: spellDice(s, s.level, level)!, was: i ? spellDice(s, s.level, levels[i - 1])! : base }))
    .filter((x) => !x.was || formatDice(x.now) !== formatDice(x.was));
  const says = (x: (typeof all)[number]) => new RegExp(`\\b${x.level}(st|nd|rd|th)?\\b`).test(e.text) && (!own.length || e.text.replace(/\s/g, "").includes(formatDice(x.now)));
  if (!all.length || all.every(says)) return "";
  const what = /^(healing|(temporary )?hit points)$/i.test(str(e.values.type)) ? "healing" : "damage";
  const more = all.map(({ now, was }) => (was && now.sides === was.sides && now.bonus === was.bonus ? now.count - was.count : 0));
  return more[0] > 0 && more.every((n) => n === more[0])
    ? `This spell's ${what} increases by ${more[0]}d${all[0].now.sides} when you reach ${LIST.format(all.map((x) => `${ordinal(x.level)} level (${formatDice(x.now)})`))}.`
    : `This spell's ${what} is ${LIST.format(all.map((x) => `${formatDice(x.now)} from ${ordinal(x.level)} level`))}.`;
}

export const spellOf = (e: Entry) => {
  const v = e.values;
  const facts = [v.cost === "other" && str(v.time) && `Casting time: ${str(v.time)}.`, v.ritual && "Ritual.", str(v.duration) && `Duration: ${str(v.duration)}.`, str(v.components) && `Components: ${str(v.components)}.`].filter(Boolean).join(" ");
  // Dice that can't be rolled would only fail on the sheet.
  const rolls = parseDice(str(v.dice)) ? str(v.dice) : "", byLevel = ownLevels(e);
  const subclasses = commas(v.subclasses), feats = commas(v.feats);
  return {
    name: e.name.trim(), level: Number(v.level), ...(str(v.school) && { school: str(v.school) }), cost: v.cost as Cost, range: str(v.range), concentration: Boolean(v.concentration), attack: Boolean(v.attack),
    dice: rolls, type: rolls || byLevel.length ? str(v.type) : "", perLevel: (rolls || byLevel.length) && parseDice(str(v.perLevel)) ? str(v.perLevel) : "", classes: commas(v.classes),
    text: joined(facts, sheetText(e.text), growth(e), credit(e)),
    ...(subclasses.length && { subclasses }), ...(feats.length && { feats }),
    ...(byLevel.length && { byLevel }),
  };
};

export function weaponOf(e: Entry): Weapon {
  const v = e.values;
  // The sheet knows properties such as Finesse by their name.
  const properties = commas(v.properties).map((p) => p[0].toUpperCase() + p.slice(1));
  return { name: e.name.trim(), dice: parseDice(str(v.dice)) ? str(v.dice) : "0", type: str(v.type), simple: v.simple === "simple", range: str(v.range), ranged: Boolean(v.ranged), properties, text: joined(properties.join(", "), sheetText(e.text), credit(e)) };
}

export const numbersOf = (e: Entry): FeatNumbers => ({ ac: Number(e.values.ac), initiative: Number(e.values.initiative), speed: Number(e.values.speed), maxHp: Number(e.values.maxHp) });
export const featOf = (e: Entry) => ({ name: e.name.trim(), kind: str(e.values.sort), text: [str(e.values.needs) && `Needs: ${str(e.values.needs).replace(/\.$/, "")}.`, joined(sheetText(e.text), credit(e))].filter(Boolean).join("\n"), numbers: numbersOf(e) });

const gearOf = (e: Entry) => {
  const facts = [str(e.values.type), str(e.values.rarity), e.values.attunement && "Needs attunement"].filter(Boolean).map((x) => `${x}.`).join(" ");
  return { name: e.name.trim(), kind: str(e.values.sort), text: joined(facts, sheetText(e.text), credit(e)) };
};

/** Traits, subclass features and house rules, which the lookup has under Features. */
function featuresOf(e: Entry): NonNullable<Book["features"]> {
  const name = e.name.trim();
  if (e.kind === "rule") {
    const instead = str(e.values.replaces);
    return [{ name, from: HOUSE_RULES, note: e.values.status === "trial" ? "House rule, trying it out" : "House rule", text: joined(instead && `Takes the place of: ${instead}.`, sheetText(e.text)) }];
  }
  const row = (r: Row, note: string) => ({ name: r.name.trim(), from: name, note, text: joined(sheetText(r.text), credit(e)) });
  const rows = e.rows.filter((r) => r.name.trim());
  if (e.kind === "species") return rows.map((r) => row(r, name));
  const cls = str(e.values.className);
  return rows.toSorted((a, b) => a.level - b.level).map((r) => row(r, `${name}, ${cls ? `${cls} ` : ""}level ${r.level}`));
}

export function toBook(d: Draft): Book {
  const named = entriesOf(d.own).filter((e) => e.name.trim());
  const of = (k: Kind) => named.filter((e) => e.kind === k);
  return {
    key: d.key, name: d.name.trim() || "Untitled book", edition: d.edition, licence: "",
    spells: of("spell").map(spellOf), weapons: of("weapon").map(weaponOf), gear: of("item").map(gearOf), feats: of("feat").map(featOf),
    features: named.filter((e) => e.kind === "rule" || e.kind === "species" || e.kind === "subclass").flatMap(featuresOf),
    own: d.own,
  };
}
