import { expect, test } from "bun:test";
import { fill, library, picksFrom, weaponAttack, type Picks } from "./library";
import { characterSlots, clamp, parseDice, shortRest } from "./rules";
import { blank } from "./starters";
import type { Character } from "./types";

const none: Picks = { species: "", className: "", subclass: "", background: "", classKit: "", backgroundKit: "", hitPoints: true };
const made = (level: number, abilities: Partial<Character["abilities"]>, picks: Partial<Picks>) => {
  const c = { ...blank(), level };
  Object.assign(c.abilities, abilities);
  fill(c, { ...none, ...picks });
  return c;
};
const uses = (c: Character) => Object.fromEntries(c.resources.map((r) => [r.name, r.max]));

test("a new fighter gets everything from their class, species and background", () => {
  const c = made(1, { str: 16, dex: 12, con: 14 }, { species: "Dwarf", className: "Fighter", background: "Soldier", classKit: "A", backgroundKit: "B" });
  expect([c.species, c.className, c.background, c.hp, c.maxHp, c.ac, c.speed, c.gold]).toEqual(["Dwarf", "Fighter", "Soldier", 13, 13, 16, 30, 54]);
  expect([c.saveProf, c.skillProf, c.defenses]).toEqual([["str", "con"], ["Athletics", "Intimidation"], ["Resistant to poison"]]);
  expect(c.attacks.map((a) => [a.name, a.hit, a.dice])).toEqual([["Greatsword", 5, "2d6+3"], ["Flail", 5, "1d8+3"], ["Javelin", 5, "1d6+3"]]);
  expect(uses(c)).toEqual({ "Second Wind": 2, Stonecunning: 2 });
  expect(c.features.map((f) => f.name)).toEqual(expect.arrayContaining(["Second Wind", "Darkvision", "Savage Attacker"]));
});

test("filling in again after gaining levels adds what's new and repeats nothing", () => {
  const c = made(2, {}, { className: "Fighter" });
  c.resources[0].used = 1;
  c.level = 17;
  fill(c, { ...none, className: "Fighter", subclass: "Champion" });
  expect(c.className).toBe("Fighter (Champion)");
  expect(uses(c)).toEqual({ "Second Wind": 4, "Action Surge": 2, Indomitable: 3 });
  expect(c.resources[0].used).toBe(1);
  expect(new Set(c.features.map((f) => f.name)).size).toBe(c.features.length);
  expect(picksFrom(c, false)).toMatchObject({ className: "Fighter", subclass: "Champion", classKit: "", hitPoints: false });
});

test("a subclass of your own is kept when filling in again", () => {
  const c = made(3, {}, { className: "Ranger", subclass: "Wreckwarden" });
  expect(c.className).toBe("Ranger (Wreckwarden)");
  c.level = 7;
  fill(c, picksFrom(c, false));
  expect(c.className).toBe("Ranger (Wreckwarden)");
  expect(c.features.map((f) => f.name)).toContain("Extra Attack");
});

test("only a resistance to a named damage type becomes a defense", () => {
  const defenses = Object.fromEntries(library.species.map((s) => [s.name, made(5, {}, { species: s.name }).defenses]).filter(([, d]) => d.length));
  expect(defenses).toEqual({ Dwarf: ["Resistant to poison"] });
});

test("a species of your own keeps its speed", () => {
  const c = { ...blank(), species: "Mimic", speed: 15 };
  fill(c, { ...none, className: "Wizard" });
  expect([c.species, c.speed, c.className]).toEqual(["Mimic", 15, "Wizard"]);
});

test("armor class without armor follows the class", () => {
  const scores = { dex: 16, con: 14, wis: 14, cha: 16 };
  const ac = (className: string, level = 1, subclass = "") => made(level, scores, { className, subclass, classKit: "B" }).ac;
  expect([ac("Barbarian"), ac("Monk"), ac("Wizard"), ac("Sorcerer", 3, "Draconic Sorcery")]).toEqual([15, 15, 13, 16]);
});

test("warlocks have a few slots of one level, back on a short rest", () => {
  const c = made(5, { cha: 16 }, { className: "Warlock" });
  expect(characterSlots(c)).toEqual([0, 0, 2]);
  c.slotsUsed = [0, 0, 2];
  shortRest(c);
  expect(clamp(c).slotsUsed).toEqual([0, 0, 0]);
});

test("weapons use the right ability and training", () => {
  const c = made(1, { str: 8, dex: 16 }, { className: "Rogue" });
  const hit = (name: string) => { const a = weaponAttack(c, library.weapons.find((w) => w.name === name)!); return [a.hit, a.dice]; };
  expect([hit("Rapier"), hit("Longbow"), hit("Mace"), hit("Greataxe"), hit("Blowgun")]).toEqual([[5, "1d8+3"], [3, "1d8+3"], [1, "1d6-1"], [-1, "1d12-1"], [3, "4"]]);
});

test("the free rules are all there and fit the sheet", () => {
  expect(library.classes.length).toBe(12);
  expect(library.spells.length).toBeGreaterThan(300);
  for (const s of library.spells) for (const dice of [s.dice, s.perLevel]) if (dice) expect(parseDice(dice)).not.toBeNull();
  const attacks = library.spells.filter((s) => s.attack).map((s) => s.name);
  expect(attacks).toContain("Fire Bolt");
  for (const name of ["Bless", "Hex", "Vicious Mockery"]) expect(attacks).not.toContain(name);
  expect(library.spells.filter((s) => /\*\*|\||---/.test(s.text)).map((s) => s.name)).toEqual([]);
});

test("every class, subclass and level fills in", () => {
  for (const k of library.classes) {
    for (let level = 1; level <= 20; level++) {
      const c = made(level, {}, { className: k.name, subclass: k.subclasses[0].name, species: "Elf", background: "Sage", classKit: "A", backgroundKit: "A" });
      expect(clamp(structuredClone(c))).toEqual({ ...c, hp: Math.min(c.hp, c.maxHp), slotsUsed: characterSlots(c).map(() => 0) });
      for (const a of c.attacks) expect(parseDice(a.dice)).not.toBeNull();
    }
  }
});
