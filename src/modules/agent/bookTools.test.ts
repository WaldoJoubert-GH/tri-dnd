import { expect, test } from "bun:test";
import { validateToolArguments } from "@earendil-works/pi-ai";
import { SRD_CREDIT } from "../homebrew/copy";
import { KINDS, newChapter, newDraft, newEntry, readDraft, toBook, type Draft } from "../homebrew/model";
import { BOOK, type BookShelf } from "./bookTools";
import { undone } from "./session";
import type { Done } from "./tool";

const shelf: BookShelf = { books: [], subclasses: () => [] };
function use(d: Draft, name: string, args: Record<string, unknown> = {}, from = shelf) {
  const tool = BOOK.tools.find((t) => t.name === name)!;
  return tool.run(d, validateToolArguments(tool, { type: "toolCall", id: "1", name, arguments: args }), from) as Done & Record<string, any>;
}
const book = () => {
  const d = newDraft();
  d.name = "Salt";
  d.own.chapters = [newChapter("Rules", [newEntry("rule", { name: "Flanking", text: "Gives +2." })]), newChapter("Magic", [newEntry("spell", { text: "Wet." })])];
  return d;
};
const unnamed = (d: Draft) => d.own.chapters[1].entries[0];

test("every kind can be written, with all of its fields", () => {
  for (const [kind, { one, fields }] of Object.entries(KINDS)) {
    const tool = BOOK.tools.find((t) => t.label === one)!;
    expect([kind, Object.keys((tool.parameters as any).properties)]).toEqual([kind, expect.arrayContaining(fields.map((f) => f.key))]);
  }
  expect(new Set(BOOK.tools.map((t) => t.name)).size).toBe(BOOK.tools.length);
  // Not every provider takes an empty choice.
  expect(JSON.stringify(BOOK.tools.map((t) => t.parameters))).not.toContain('""');
});

test("a new spell goes where it's asked, and can be cast from the sheet", () => {
  const d = book();
  const done = use(d, "write_spell", { name: "Brine Lash", chapter: "magic", level: "Level 1", school: "Evocation", cost: "Bonus action", range: "30 ft", dice: "2d8", type: "cold", perLevel: "1d8", attack: true, classes: "Druid, Wizard", text: "It stings." });
  expect(done.summary).toBe("New: Brine Lash");
  expect(done.note).toBe("Level 1, School Evocation, Casting time Bonus action, Range 30 ft, Classes Druid, Wizard, Dice 2d8, Damage or healing cold, More per slot level 1d8, Spell attack. It stings");
  expect(d.own.chapters[1].entries.length).toBe(2);
  expect(toBook(d).spells[0]).toMatchObject({ name: "Brine Lash", level: 1, cost: "bonus", dice: "2d8", attack: true, classes: ["Druid", "Wizard"] });
  // Nothing in it is lost when the book is read again.
  expect(readDraft(d).own.chapters[1].entries[1].values).toEqual(d.own.chapters[1].entries[1].values);
});

test("changing an entry leaves the rest of it alone", () => {
  const d = book();
  expect(use(d, "write_house_rule", { change: "flanking", status: "Trying it out", text: "Gives +1." })).toEqual({ summary: "Flanking: Status In play → Trying it out, description", note: "Gives +1. Replaces: Gives +2" });
  expect(d.own.chapters[0].entries[0]).toMatchObject({ name: "Flanking", text: "Gives +1.", values: { status: "trial" } });
  expect(() => use(d, "write_house_rule", { change: "Flanking", text: "Gives +1." })).toThrow("already like that");
  expect(() => use(d, "write_house_rule", { change: "Falling" })).toThrow("There are: Flanking.");
  expect(() => use(d, "write_house_rule", { name: "flanking", text: "x" })).toThrow("already a house rule");
  expect(() => use(d, "write_feat", { text: "x" })).toThrow("Give it a name");
});

test("the one on screen can be named without its name", () => {
  const d = book(), open = { ...shelf, open: unnamed(d).id };
  expect(use(d, "read_book", {}, open).onScreen).toBe("Unnamed spell (spell)");
  use(d, "write_spell", { change: "open", name: "Mist" }, open);
  expect(unnamed(d)).toMatchObject({ name: "Mist", text: "Wet." });
  expect(use(d, "write_spell", { change: "open", name: "Fog", level: "Level 2", dice: "2d6", type: "cold", ritual: true }, open).summary).toBe("Mist → Fog: Cantrip → Level 2, Dice 2d6, Damage or healing cold, Ritual");
  expect(use(d, "write_spell", { change: "open", dice: "" }, open).summary).toBe("Fog: Dice 2d6 → nothing");
  use(d, "write_spell", { change: "open", name: "Mist" }, open);
  expect(() => use(d, "write_feat", { change: "open", name: "x" }, open)).toThrow("No feat is open");
  // New things go to the chapter that's on screen.
  use(d, "write_item", { name: "Ring", rarity: "None", sort: "Magic item", text: "x" }, { ...shelf, open: d.own.chapters[0].id });
  expect(d.own.chapters[0].entries.at(-1)).toMatchObject({ name: "Ring", values: { rarity: "" } });
});

test("dice have to be dice, and what's missing is said", () => {
  const d = book();
  expect(() => use(d, "write_weapon", { name: "Hook", dice: "lots" })).toThrow("isn't dice");
  expect(use(d, "write_weapon", { name: "Hook" }).note).toContain("Worth a look: It has no damage dice");
});

test("a subclass and a creature are written with their rows", () => {
  const d = book();
  expect(use(d, "write_subclass", { name: "Wreckwarden", className: "Ranger", rows: [{ name: "Salvage", level: 3, text: "x" }, { name: "Undertow", level: 7, text: "y" }] }).note).toContain("Features: Salvage (level 3), Undertow (level 7)");
  use(d, "write_creature", { name: "Gull", sort: "Tiny beast", hp: "1d4", rows: [{ name: "Peck", text: "Ow" }] });
  use(d, "write_creature", { change: "Gull", str: 3 });
  const gull = d.own.chapters.at(-1)!.entries.at(-1)!;
  expect([gull.rows.map((r) => r.name), gull.values.str, gull.values.dex]).toEqual([["Peck"], 3, 10]);
});

test("a copy from the rules keeps its credit", () => {
  const d = book();
  use(d, "copy_from_rules", { kind: "spell", name: "fireball", newName: "Iceball" });
  use(d, "write_spell", { change: "Iceball", type: "cold" });
  expect(d.own.chapters.at(-1)!.entries.at(-1)).toMatchObject({ name: "Iceball", credit: SRD_CREDIT, values: { type: "cold", dice: "8d6" } });
  expect(() => use(d, "copy_from_rules", { kind: "feat", name: "Nope" })).toThrow("no feat");
});

test("chapters and the book itself can be changed", () => {
  const d = book();
  use(d, "write_chapter", { title: "Monsters" });
  use(d, "move_entry", { name: "Flanking", chapter: "monsters" });
  use(d, "write_chapter", { change: "Rules", title: "House rules" });
  use(d, "set_book", { title: "Salt and Iron", paper: "night" });
  expect(d.own.chapters.map((c) => [c.title, c.entries.length])).toEqual([["House rules", 0], ["Magic", 1], ["Monsters", 1]]);
  expect([d.name, d.own.paper]).toEqual(["Salt and Iron", "night"]);
  expect(() => use(d, "move_entry", { name: "Flanking", chapter: "Nowhere" })).toThrow("There are: House rules, Magic, Monsters");
});

test("undo puts an entry back and keeps what was written elsewhere", () => {
  const before = book(), after = structuredClone(before);
  use(after, "remove_from_book", { name: "Flanking" });
  const now = structuredClone(after);
  now.own.chapters[1].entries[0].text = "Very wet.";
  const back = undone(BOOK, now, before, after)!;
  expect(back.own.chapters.map((c) => c.entries.map((e) => e.text))).toEqual([["Gives +2."], ["Very wet."]]);
  expect(undone(BOOK, before, before, before)).toEqual(before);
  // Changed again since.
  const added = structuredClone(before);
  use(added, "write_item", { name: "Ring", text: "x" });
  const edited = structuredClone(added);
  edited.own.chapters[1].entries.at(-1)!.text = "y";
  expect(undone(BOOK, edited, before, added)).toBeNull();
});

const details = (d: Draft, name: string, args: object, from = shelf) => {
  const t = BOOK.tools.find((t) => t.name === name)!;
  return { d: (t.writes && t.details!(d, args, from)) || {}, run: (a: object) => t.writes && t.run(d, a, from, true), applies: t.applies };
};

test("a change's window has every field of the entry, as it is now", () => {
  const d = book(), open = { ...shelf, open: unnamed(d).id };
  const w = details(d, "write_spell", { change: "open", dice: "2d6" }, open);
  expect(w.d).toMatchObject({ existing: true, all: { name: "", level: "Cantrip", dice: "", text: "Wet.", byLevel: [] } });
  expect([w.applies!("time", { cost: "Action" }), w.applies!("time", { cost: "Longer" })]).toEqual([false, true]);
  // All of them can be given back.
  w.run({ ...w.d.all, change: "open", dice: "2d6", type: "cold" });
  expect(unnamed(d)).toMatchObject({ text: "Wet.", values: { dice: "2d6", level: "0" } });
  expect(details(d, "write_feat", { name: "x" }).d).toMatchObject({ all: { chapter: "Magic", sort: "General", ac: 0 }, options: { chapter: ["Rules", "Magic"] } });
});

test("a copy from the rules can be changed before it's added, and keeps its credit", () => {
  const d = book(), w = details(d, "copy_from_rules", { kind: "spell", name: "Fireball" });
  expect(w.d.all).toMatchObject({ newName: "Fireball", dice: "8d6", type: "fire", level: "Level 3" });
  w.run({ kind: "spell", name: "Fireball", newName: "Iceball", type: "cold" });
  expect(d.own.chapters.at(-1)!.entries.at(-1)).toMatchObject({ name: "Iceball", credit: SRD_CREDIT, values: { type: "cold", dice: "8d6" } });
});
