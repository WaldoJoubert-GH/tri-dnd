import { expect, test } from "bun:test";
import { asks, dropFeat, isTaken, missing, openSlots, takeFeat, type Choice } from "./feats";
import { fill, library, type Picks } from "./library";
import { initiative } from "./rules";
import { blank } from "./starters";
import type { Character } from "./types";

const none: Picks = { species: "", className: "", subclass: "", background: "", classKit: "", backgroundKit: "", hitPoints: true };
const made = (level: number, abilities: Partial<Character["abilities"]>, picks: Partial<Picks>) => {
  const c = { ...blank(), level };
  Object.assign(c.abilities, abilities);
  fill(c, { ...none, ...picks });
  return c;
};
const feat = (name: string) => library.feats.find((f) => f.name === name)!;
/** Takes a feat, and checks that removing it puts everything back. */
function take(c: Character, name: string, choice: Choice = {}) {
  const before = structuredClone(c);
  takeFeat(c, feat(name), choice);
  const undone = structuredClone(c);
  dropFeat(undone, undone.features.find((f) => !before.features.some((b) => b.id === f.id))!.id);
  expect(undone).toEqual(before);
  return c;
}
const ids = (c: Character) => openSlots(c).map((s) => s.id);

test("feats come from the class, level, species and background", () => {
  expect(ids(made(8, {}, { className: "Fighter", species: "Human", background: "Acolyte" }))).toEqual(["background", "species", "style", "level:4", "level:6", "level:8"]);
  expect(ids(made(20, {}, { className: "Rogue" }))).toEqual(["level:4", "level:8", "level:10", "level:12", "level:16", "level:19"]);
  expect(ids(made(7, {}, { className: "Fighter", subclass: "Champion" }))).toContain("style:champion");
  expect(ids(blank())).toEqual([]);
  // Savage Attacker has no choices to make, so filling in settles it.
  expect(ids(made(1, {}, { background: "Soldier" }))).toEqual([]);
});

test("a feat fills its slot, and removing it opens the slot again", () => {
  const c = take(made(4, {}, { className: "Wizard" }), "Ability Score Improvement", { slot: "level:4", abilities: ["int", "int"] });
  expect([c.abilities.int, ids(c)]).toEqual([12, []]);
  dropFeat(c, c.features.find((f) => f.feat)!.id);
  expect([c.abilities.int, ids(c)]).toEqual([10, ["level:4"]]);
});

test("raising abilities brings hit points, attacks and armor class along", () => {
  const c = made(4, { str: 15, dex: 13, con: 13 }, { className: "Barbarian", classKit: "A" });
  const [hp, ac, axe] = [c.maxHp, c.ac, { ...c.attacks.find((a) => a.name === "Greataxe")! }];
  take(c, "Ability Score Improvement", { abilities: ["str", "con"] });
  const now = c.attacks.find((a) => a.name === "Greataxe")!;
  expect([c.maxHp, c.hp, c.ac, now.hit]).toEqual([hp + 4, hp + 4, ac + 1, axe.hit + 1]);
  expect(now.dice).toBe("1d12+3");
});

test("numbers set by hand stay", () => {
  const c = made(4, { str: 15 }, { className: "Barbarian", classKit: "A" });
  c.ac = 19;
  c.attacks[0].hit = 9;
  take(c, "Ability Score Improvement", { abilities: ["str", "dex"] });
  expect([c.ac, c.attacks[0].hit]).toEqual([19, 9]);
});

test("scores stop at the feat's maximum, and only what was gained is taken back", () => {
  expect(take(made(4, { str: 19 }, {}), "Ability Score Improvement", { abilities: ["str", "str"] }).abilities.str).toBe(20);
  expect(take(made(19, { str: 20 }, {}), "Boon of Fate", { abilities: ["str"] }).abilities.str).toBe(21);
});

test("fighting styles and Alert count towards their rolls", () => {
  const c = made(1, { dex: 16, str: 14 }, { className: "Fighter", classKit: "B" });
  const [ac, bow] = [c.ac, c.attacks.find((a) => a.name === "Longbow")!.hit];
  expect(take(structuredClone(c), "Archery").attacks.find((a) => a.name === "Longbow")!.hit).toBe(bow + 2);
  expect(take(structuredClone(c), "Defense").ac).toBe(ac + 1);
  expect(initiative(take(structuredClone(c), "Alert"))).toBe(5);
  expect(initiative(take(structuredClone(c), "Alert", { settled: true }))).toBe(3);
});

test("Skilled and Magic Initiate add what was chosen", () => {
  const c = made(1, {}, { className: "Fighter", background: "Acolyte" });
  take(c, "Skilled", { skills: ["Stealth", "Arcana"], tools: ["Thieves' Tools"] });
  expect(c.skillProf).toEqual(expect.arrayContaining(["Stealth", "Arcana"]));
  expect(c.training.tools).toContain("Thieves' Tools");
  // The background already wrote the feat down; this takes its place.
  takeFeat(c, feat("Magic Initiate"), { slot: "background", spells: { list: "Cleric", names: ["Light", "Guidance", "Bless"], ability: "wis" } });
  expect(c.features.filter((f) => f.name === "Magic Initiate (Cleric)").length).toBe(1);
  expect([c.spells.map((s) => s.name).sort(), c.castAbility, ids(c)]).toEqual([["Bless", "Guidance", "Light"], "wis", ["style"]]);
  expect(c.resources.find((r) => r.name === "Bless without a slot")).toMatchObject({ max: 1, reset: "long" });
  dropFeat(c, c.features.find((f) => f.feat?.slot === "background")!.id);
  expect([c.spells, c.resources.some((r) => r.name.startsWith("Bless"))]).toEqual([[], false]);
});

test("what a feat needs is checked", () => {
  const c = made(1, { str: 10 }, { className: "Wizard" });
  expect(missing(c, feat("Grappler"))).toEqual(["level 4", "Strength or Dexterity 13"]);
  expect(missing(c, feat("Archery"))).toEqual(["the Fighting Style feature"]);
  expect(missing({ ...c, level: 19 }, feat("Boon of Spell Recall"))).toEqual([]);
  expect(missing(made(19, {}, { className: "Fighter" }), feat("Boon of Spell Recall"))).toEqual(["spellcasting"]);
  takeFeat(c, feat("Alert"), {});
  takeFeat(c, feat("Skilled"), {});
  expect([isTaken(c, feat("Alert")), isTaken(c, feat("Skilled"))]).toEqual([true, false]);
});

test("choices are read from the rules' text", () => {
  expect(asks(feat("Ability Score Improvement")).abilities).toMatchObject({ points: 2, max: 20 });
  expect(asks(feat("Grappler")).abilities).toEqual({ from: ["str", "dex"], points: 1, max: 20 });
  for (const f of library.feats.filter((f) => f.kind === "Epic Boon")) expect(asks(f).abilities).toMatchObject({ points: 1, max: 30 });
  expect([asks(feat("Skilled")).skills, asks(feat("Magic Initiate")).spells?.length, asks(feat("Alert"))]).toEqual([3, 3, {}]);
});

test("a homebrew feat changes what it says, and removing it puts that back", () => {
  const own = { name: "Alert", kind: "Homebrew", text: "" };
  const all: Choice = { max: 30, abilities: ["str"], skills: ["Stealth"], tools: ["Lute"], numbers: { ac: 1, initiative: 2, speed: 10, maxHp: 5 }, uses: { max: 3, reset: "short" } };
  for (const ac of [0, 19]) {
    const c = made(4, { str: 20, dex: 14 }, { className: "Fighter", species: "Human", classKit: "A" });
    if (ac) c.ac = ac;
    const before = structuredClone(c);
    takeFeat(c, own, all);
    expect([c.abilities.str, c.ac, c.speed, c.maxHp, c.hp]).toEqual([21, before.ac + 1, before.speed + 10, before.maxHp + 5, before.hp + 5]);
    // Its own 2, and not what the rules' Alert gives.
    expect(initiative(c)).toBe(initiative(before) + 2);
    expect(c.resources.find((r) => r.name === "Alert")).toMatchObject({ max: 3, reset: "short" });
    expect(isTaken(c, feat("Alert"))).toBe(false);
    // Filling in again keeps the bonuses.
    const again = structuredClone(c);
    fill(again, { ...none, className: "Fighter", species: "Human" });
    expect([again.speed, again.maxHp]).toEqual([c.speed, c.maxHp]);
    dropFeat(c, c.features.find((f) => f.feat?.kind === "Homebrew")!.id);
    expect(c).toEqual(before);
  }
});
