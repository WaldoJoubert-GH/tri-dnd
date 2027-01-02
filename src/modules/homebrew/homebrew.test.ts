import { expect, test } from "bun:test";
import { freeRules } from "../characters/books";
import { sources } from "./copy";
import { ALL_KINDS, COLORS, growth, newChapter, newDraft, newEntry, problems, readDraft, titleOf, toBook, type Entry } from "./model";
import { SCHOOLS, spellKind, splitDice } from "../characters/rules";
import { placeIn, rowFor, splitNames, toHtml } from "./prose";
import { suggestions } from "./suggest";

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

test("a spell says which subclasses and feats give it", () => {
  const e = newEntry("spell", { name: "Brine Lash", text: "x", values: { subclasses: "Evoker, Wreckwarden", feats: "Sea Legs," } });
  expect(toBook(bookOf(e)).spells[0]).toMatchObject({ classes: [], subclasses: ["Evoker", "Wreckwarden"], feats: ["Sea Legs"] });
  const other = toBook(bookOf(newEntry("subclass", { name: "Wreckwarden" }), newEntry("feat", { name: "Sea Legs" })));
  const spell = suggestions("spell", freeRules, [other]);
  expect(spell.subclasses).toContain("Wreckwarden");
  expect(spell.subclasses.length).toBeGreaterThan(10);
  expect(spell.feats).toEqual(expect.arrayContaining(["Sea Legs", "Magic Initiate"]));
});

test("a spell has a school", () => {
  const e = newEntry("spell", { name: "Brine Lash", text: "x", values: { level: "1", school: " Tidecalling " } });
  expect(toBook(bookOf(e)).spells[0].school).toBe("Tidecalling");
  expect(suggestions("spell", freeRules, [toBook(bookOf(e))]).school).toEqual([...SCHOOLS, "Tidecalling"]);
  expect(freeRules.spells.every((s) => SCHOOLS.includes(s.school!))).toBe(true);
  expect([spellKind(1, "Evocation"), spellKind(0, "evocation"), spellKind(2), spellKind(0, "")]).toEqual(["Level 1 evocation", "Evocation cantrip", "Level 2", "Cantrip"]);
});

test("dice that can't be rolled are flagged, and stay off the sheet", () => {
  const d = bookOf(newEntry("spell", { name: "Oops", text: "x", values: { dice: "lots", type: "fire" } }));
  expect(problems(d.own).map((p) => p.text)).toEqual(["“lots” can't be rolled. Write dice like 2d6+3."]);
  expect(toBook(d).spells[0].dice).toBe("");
});

test("a spell says how its dice change by level", () => {
  const spell = (values: Entry["values"], levels: [number, string][] = [], text = "Zap.") => newEntry("spell", { name: "Zap", text, byLevel: levels.map(([level, dice]) => ({ level, dice })), values: { level: "0", dice: "1d4", type: "cold", ...values } });
  const grown = "This spell's damage increases by 1d4 when you reach 5th level (2d4), 11th level (3d4), and 17th level (4d4).";
  expect(growth(spell({}))).toBe(grown);
  const own = spell({}, [[9, "3d4"], [3, "2d4"]]);
  expect(growth(own)).toBe("This spell's damage increases by 1d4 when you reach 3rd level (2d4) and 9th level (3d4).");
  expect(toBook(bookOf(own)).spells[0]).toMatchObject({ byLevel: [{ level: 3, dice: "2d4" }, { level: 9, dice: "3d4" }], text: `Zap.\n\n${growth(own)}` });
  expect(growth(spell({ level: "2", type: "healing" }, [[5, "2d4"], [8, "1d10+1"]]))).toBe("This spell's healing is 2d4 from 5th level and 1d10+1 from 8th level.");
  expect(growth(spell({ dice: "" }, [[5, "2d4"]]))).toBe("This spell's damage is 2d4 from 5th level.");
  for (const e of [spell({ dice: "" }), spell({ level: "1" }), spell({}, [], grown), spell({}, [[1, "1d4"]]), spell({}, [[5, "2d4"]], "At level 5, 2d4.")]) expect(growth(e)).toBe("");
  expect(growth(spell({}, [[5, "2d4"]], "Within 5 feet."))).not.toBe("");
  const wrong = spell({ level: "1", perLevel: "1d4" }, [[5, "x"], [5, "2d6"], [6, ""]]);
  expect(problems(bookOf(wrong).own).map((p) => p.text)).toEqual(["It has dice for level 5 more than once.", "“x” can't be rolled. Write the dice for level 5 like 2d6+3.", "It has no dice for level 6.", "Higher slots add d4s to d6s. What's added has to be the same kind of dice."]);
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
  const d = bookOf(...ALL_KINDS.map((k) => newEntry(k, { name: k === "text" ? "" : k, text: k, rows: [{ name: "r", level: 5, text: "t" }], byLevel: [{ level: 5, dice: "2d4" }], credit: "Someone" })));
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

test("names in brackets are marked for the book's colour", () => {
  const html = (s: string) => toHtml(s).trim();
  expect(html("Cast [Fireball] or [**Sneak Attack**].")).toBe("<p>Cast <mark>[Fireball]</mark> or <mark>[<strong>Sneak Attack</strong>]</mark>.</p>");
  expect(html("| d4 | What |\n| --- | --- |\n| 1 | [Bless] |")).toContain("<td><mark>[Bless]</mark></td>");
  for (const s of ["[a link](https://example.com)", "\\[Fireball]", "`[Fireball]`", "[ ]", "[open"]) expect(html(s)).not.toContain("<mark>");
  expect(splitNames("Improved [Sneak Attack] [ ]")).toEqual(["Improved ", "[Sneak Attack]", " [ ]"]);
});

test("dice in the text can be rolled", () => {
  const dice = (s: string) => [...toHtml(s).matchAll(/<var>(.*?)<\/var>/g)].map((m) => m[1]);
  expect(dice("Takes 2d4 fire, **1d8 + 2d6+3** cold or d20.\n\n- 3d6 − 1\n- [Smite 2d8]")).toEqual(["2d4", "1d8 + 2d6+3", "d20", "3d6 − 1", "2d8"]);
  expect(dice("abd20 0d6 2d6th d0 `2d6` D&D 3d")).toEqual([]);
  expect(toHtml("| d4 | What |\n| --- | --- |\n| 1 | 2d6 |")).toContain("<th><var>d4</var></th>");
  expect(splitDice("45 (6d8+12)")).toEqual(["45 ", "(6d8+12)", ""]);
  expect(toHtml("5th level (2d4), or (2d4 fire)")).toContain("level <mark>(<var>2d4</var>)</mark>, or (<var>2d4</var> fire)");
});

test("a click in rendered text finds its place in the Markdown", () => {
  const src = "# Deepwalker\n\n- **Hit Dice:** 1d8\n\n### Echo Step\nYou *can* go.";
  const at = (before: string, next?: string) => src.slice(placeIn(src, before, next));
  expect(at("", "D")).toStartWith("Deepwalker");
  expect(at("Deepwalker\n\n", "H")).toStartWith("Hit Dice");
  expect(at("Deepwalker\n\nHit Dice: 1d8\n", "E")).toStartWith("Echo Step");
  expect(at("Deepwalker\n\nHit Dice: 1d8\nEcho Step\nYou ca", "n")).toStartWith("n* go.");
  expect(at("Deepwalker\n\nHit Dice: 1d8\nEcho Step\nYou can go.")).toBe("");
});

test("fields can be filled in with what the books have", () => {
  const spell = suggestions("spell", freeRules, []);
  expect(spell.range.slice(0, 2)).toEqual(["Self", "Touch"]);
  expect(spell.components).toContain("V, S, M");
  expect(spell.components.some((c) => c.includes("("))).toBe(false);
  expect(spell.classes).toContain("Wizard");
  expect(spell.classes.some((c) => c.includes(","))).toBe(false);
  expect(suggestions("subclass", freeRules, []).className).toHaveLength(12);
  expect(suggestions("rule", freeRules, []).replaces).toContain("Rage");

  const mine = toBook(bookOf(newEntry("weapon", { name: "Boathook", values: { dice: "lots", type: "Piercing", properties: "Hooked (ropes, sails), light" } }), newEntry("creature", { name: "Eel", values: { challenge: "2", speed: "5 ft, swim 40 ft" } })));
  const weapon = suggestions("weapon", freeRules, [mine]);
  expect(weapon.properties).toContain("Hooked (ropes, sails)");
  expect(weapon.properties.filter((p) => p.toLowerCase() === "light")).toEqual(["Light"]);
  expect(weapon.type).toEqual(["piercing", "slashing", "bludgeoning"]);
  expect(weapon.dice).not.toContain("lots");
  const creature = suggestions("creature", freeRules, [mine]);
  expect(creature.challenge.filter((c) => c === "2")).toHaveLength(1);
  expect(creature.speed.at(-1)).toBe("5 ft, swim 40 ft");
});
