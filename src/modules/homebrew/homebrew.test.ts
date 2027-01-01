import { expect, test } from "bun:test";
import { freeRules } from "../characters/books";
import { sources } from "./copy";
import { ALL_KINDS, COLORS, newChapter, newDraft, newEntry, problems, readDraft, titleOf, toBook, type Entry } from "./model";
import { rowFor } from "./prose";

const bookOf = (...entries: Entry[]) => {
  const d = newDraft();
  return { ...d, name: "Mine", own: { ...d.own, chapters: [newChapter("One", entries)] } };
};

test("a homebrew spell becomes one the sheet can cast", () => {
  const e = newEntry("spell", { name: " Brine Lash ", text: "It **stings**.\n\n- Cold\n- Wet", values: { level: "1", cost: "bonus", range: "30 ft", duration: "1 minute", components: "V, S", classes: "Druid,  Wizard,", dice: "2d8", type: "cold", perLevel: "1d8", attack: true, ritual: true } });
  expect(toBook(bookOf(e)).spells).toEqual([{
    name: "Brine Lash", level: 1, cost: "bonus", range: "30 ft", concentration: false, attack: true, dice: "2d8", type: "cold", perLevel: "1d8", classes: ["Druid", "Wizard"],
    text: "Ritual. Duration: 1 minute. Components: V, S.\n\nIt stings.\n\n• Cold\n• Wet",
  }]);
});

test("dice that can't be rolled are flagged, and stay off the sheet", () => {
  const d = bookOf(newEntry("spell", { name: "Oops", text: "x", values: { dice: "lots", type: "fire" } }));
  expect(problems(d.own).map((p) => p.text)).toEqual(["“lots” can't be rolled. Write dice like 2d6+3."]);
  expect(toBook(d).spells[0].dice).toBe("");
});

test("each kind goes where it's looked up", () => {
  const rows = [{ name: "Later", level: 7, text: "b" }, { name: "First", level: 3, text: "a" }, { name: "", level: 1, text: "unnamed" }];
  const b = toBook(bookOf(
    newEntry("rule", { name: "No rest at sea", text: "Find a harbour.", values: { replaces: "Resting anywhere", status: "trial" } }),
    newEntry("weapon", { name: "Boathook", values: { dice: "1d8", type: "piercing", properties: "finesse, Reach", simple: "martial" } }),
    newEntry("item", { name: "Lantern", text: "Glows.", values: { type: "Wondrous item", rarity: "Rare", attunement: true } }),
    newEntry("feat", { name: "Sea Legs", text: "Steady.", values: { needs: "Level 4+", speed: 5 } }),
    newEntry("species", { name: "Tideborn", rows: [{ name: "Gills", text: "Breathe water." }] }),
    newEntry("subclass", { name: "Wreckwarden", values: { className: "Ranger" }, rows }),
    newEntry("creature", { name: "Bell Drowner" }), newEntry("rule", { text: "No name yet" }), newEntry("text", { text: "Hello" }),
  ));
  expect(b.weapons[0]).toMatchObject({ simple: false, properties: ["Finesse", "Reach"], text: "Finesse, Reach" });
  expect(b.gear).toEqual([{ name: "Lantern", kind: "Magic item", text: "Wondrous item. Rare. Needs attunement.\n\nGlows." }]);
  expect(b.feats).toEqual([{ name: "Sea Legs", kind: "General", text: "Needs: Level 4+.\nSteady.", numbers: { ac: 0, initiative: 0, speed: 5, maxHp: 0 } }]);
  expect(b.features).toEqual([
    { name: "No rest at sea", from: "House rules", note: "House rule, trying it out", text: "Takes the place of: Resting anywhere.\n\nFind a harbour." },
    { name: "Gills", from: "Tideborn", note: "Tideborn", text: "Breathe water." },
    { name: "First", from: "Wreckwarden", note: "Wreckwarden, Ranger level 3", text: "a" },
    { name: "Later", from: "Wreckwarden", note: "Wreckwarden, Ranger level 7", text: "b" },
  ]);
});

test("a saved book opens as it was", () => {
  const d = bookOf(...ALL_KINDS.map((k) => newEntry(k, { name: k === "text" ? "" : k, text: k, rows: [{ name: "r", level: 5, text: "t" }], credit: "Someone" })));
  const bare = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => (k === "id" ? undefined : v)));
  expect(bare(readDraft(JSON.parse(JSON.stringify(toBook(d)))))).toEqual(bare(d));
});

test("a file's contents aren't trusted", () => {
  for (const bad of [null, 3, {}, { name: "x" }, { name: "x", own: { chapters: 1 } }, { name: "Kezia", level: 3 }]) expect(() => readDraft(bad)).toThrow("homebrew book");
  const d = readDraft({ key: "srd", name: "x", edition: "1974", own: { color: "red;}", paper: "gold", chapters: [null, { title: 4, entries: [{ kind: "constructor" }, { kind: "spell", name: 5, values: { level: "99", attack: "yes" }, rows: [{}] }, 7] }] } });
  expect(d.key).toStartWith("own:");
  expect([d.edition, d.own.color, d.own.paper]).toEqual(["2024", COLORS[0], "plain"]);
  expect(d.own.chapters.map((c) => [c.title, c.entries.length])).toEqual([["", 1]]);
  expect(d.own.chapters[0].entries[0]).toMatchObject({ name: "", rows: [], values: { level: "0", attack: false } });
});

test("a copy from the free rules comes back the same, with credit", () => {
  const copied = (kind: "spell" | "weapon" | "item" | "feat") => toBook(bookOf(...sources(kind, freeRules, []).map((s) => s.make())));
  const uncredited = <T extends { text: string }>(list: T[]) => list.map((x) => ({ ...x, text: x.text.replace(/\n*Based on the System Reference Document.*$/, "") }));
  const spells = copied("spell").spells;
  expect(spells[0].text).toContain("CC BY 4.0");
  expect(uncredited(spells)).toEqual(freeRules.spells);
  const plainWeapon = (w: { properties: string[]; text: string }) => ({ ...w, properties: [], text: w.text });
  expect(uncredited(copied("weapon").weapons).map(plainWeapon)).toEqual(freeRules.weapons.map(plainWeapon));
  expect(uncredited(copied("feat").feats).map(({ name, text }) => ({ name, text }))).toEqual(freeRules.feats.map(({ name, text }) => ({ name, text })));
  expect(copied("item").gear.map((g) => g.name)).toEqual(freeRules.gear.map((g) => g.name));
  expect(sources("subclass", freeRules, []).length).toBeGreaterThan(10);
});

test("the player's own entries are copied as written", () => {
  const b = toBook(bookOf(newEntry("rule", { name: "A", text: "**b**", values: { status: "trial" } })));
  expect(sources("rule", freeRules, [b]).map((s) => s.make())).toMatchObject([{ name: "A", text: "**b**", credit: "", values: { status: "trial" } }]);
});

test("writing is listed by its first words", () => {
  expect(titleOf(newEntry("text", { text: "### Wounds\n\n| d6 |" }))).toBe("Wounds");
  expect(titleOf(newEntry("text", { text: `${"sea ".repeat(30)}` }))).toMatch(/^sea .*sea…$/);
  expect(titleOf(newEntry("text"))).toBe("Empty writing");
});

test("a roll finds its row in a table", () => {
  const firsts = ["1", "2-3", "4–5", "06 - 99", "00"];
  expect([1, 3, 4, 50, 100, 200].map((n) => rowFor(n, firsts))).toEqual([0, 1, 2, 3, 4, -1]);
});
