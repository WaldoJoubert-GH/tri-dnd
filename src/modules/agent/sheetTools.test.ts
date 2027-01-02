import { expect, test } from "bun:test";
import { validateToolArguments } from "@earendil-works/pi-ai";
import { armorClass, fill, library, type Picks } from "../characters/library";
import { skillBonus } from "../characters/rules";
import { blank } from "../characters/starters";
import type { Character } from "../characters/types";
import { TOOLS } from "./sheetTools";
import type { Done, Shelf } from "./tool";

const shelf: Shelf = { books: [], subclasses: () => [] };
/** Runs a tool the way the session does: its arguments are checked first. */
function use(c: Character, name: string, args: Record<string, unknown> = {}, from = shelf) {
  const tool = TOOLS.find((t) => t.name === name)!;
  return tool.run(c, validateToolArguments(tool, { type: "toolCall", id: "1", name, arguments: args }), from) as Done & Record<string, any>;
}
const made = (level: number, picks: Partial<Picks>, abilities: Partial<Character["abilities"]> = {}) => {
  const c = { ...blank(), name: "Maren", level };
  Object.assign(c.abilities, abilities);
  fill(c, { species: "", className: "", subclass: "", background: "", classKit: "", backgroundKit: "", hitPoints: true, ...picks });
  return c;
};

test("every tool has its own name and a description", () => {
  expect(new Set(TOOLS.map((t) => t.name)).size).toBe(TOOLS.length);
  for (const t of TOOLS) expect([t.name, /^[a-z_]+$/.test(t.name), t.description.length > 20]).toEqual([t.name, true, true]);
});

test("damage, healing and slots follow the sheet's rules", () => {
  const c = made(3, { className: "Wizard" }, { con: 14, int: 16 });
  c.temp = 4;
  c.concentration = "Fly";
  expect(use(c, "set_hit_points", { how: "damage", amount: 9 })).toEqual({ summary: "Hit points 20 → 15 of 20", note: "Temporary hit points 4 → 0. DC 10 Constitution save to keep concentrating on Fly" });
  use(c, "set_hit_points", { how: "heal", amount: 50 });
  expect(c.hp).toBe(20);
  expect(use(c, "use_spell_slot", { level: 2 }).summary).toBe("Level 2 spell slots 2 → 1 of 2");
  expect(c.slotsUsed).toEqual([0, 1]);
  use(c, "use_spell_slot", { level: 2 });
  expect(() => use(c, "use_spell_slot", { level: 2 })).toThrow("All level 2 slots are spent");
  expect(() => use(c, "use_spell_slot", { level: 5 })).toThrow("no level 5");
  use(c, "take_rest", { kind: "long" });
  expect(c.slotsUsed).toEqual([]);
});

test("numbers are set or added to, and never go below nothing", () => {
  const c = made(1, {});
  c.gold = 12;
  expect(use(c, "set_number", { what: "gold", by: -5 }).summary).toBe("Gold 12 → 7");
  expect(() => use(c, "set_number", { what: "gold", by: -50 })).toThrow("only 7 gold");
  expect(() => use(c, "set_number", { what: "gold" })).toThrow("either");
});

test("a new character is filled in from the rules", () => {
  const c = { ...blank(), name: "Maren" };
  const done = use(c, "set_basics", { species: "dwarf", className: "fighter", background: "soldier", startingEquipment: true, averageHitPoints: true });
  expect([c.species, c.className, c.background, c.hitDie, c.maxHp, c.hp]).toEqual(["Dwarf", "Fighter", "Soldier", 10, 11, 11]);
  expect(c.ac).toBe(armorClass(c, "Fighter", ""));
  expect(done.summary).toBe("Species: Dwarf, Class: Fighter, Background: Soldier, Starting equipment, Average hit points");
  expect(done.note).toContain("Still to choose: Fighting Style");
  expect(() => use(c, "set_basics", { subclass: "Champion" })).toThrow("start at level 3");
});

test("a class or species that isn't in the rules is kept as it's written", () => {
  const c = made(1, {});
  use(c, "set_basics", { className: "Blood Hunter", species: "Warforged" });
  expect([c.className, c.species, c.features]).toEqual(["Blood Hunter", "Warforged", []]);
});

test("changing class lets go of the old subclass", () => {
  const c = made(3, { className: "Fighter", subclass: "Champion" });
  use(c, "set_basics", { className: "Wizard" });
  expect(c.className).toBe("Wizard");
});

test("a homebrew subclass brings its own features", () => {
  const c = made(3, { className: "Fighter" });
  use(c, "set_basics", { subclass: "storm blade" }, { books: [], subclasses: (n) => (n === "Fighter" ? [{ name: "Storm Blade", features: [{ name: "Gale", level: 3, text: "Whoosh" }] }] : []) });
  expect(c.className).toBe("Fighter (Storm Blade)");
  expect(c.features.map((f) => f.name)).toContain("Gale");
});

test("a new level raises hit points, attacks and uses, and says what's left to choose", () => {
  const c = made(4, { className: "Fighter", species: "Dwarf", classKit: "A" }, { str: 16, con: 14 });
  c.maxHp = 50;
  c.hp = 31;
  const before = c.attacks.map((a) => a.hit);
  const done = use(c, "set_level", { level: 5 });
  // d10 average of 6, 2 from Constitution and 1 for a dwarf, on top of what was rolled before.
  expect([c.level, c.maxHp, c.hp]).toEqual([5, 59, 40]);
  expect(c.attacks.map((a) => a.hit)).toEqual(before.map((h) => h + 1));
  expect(c.features.map((f) => f.name)).toContain("Extra Attack");
  expect(done.summary).toBe("Level 4 → 5, maximum hit points 50 → 59");
  expect(done.note).toContain("Fighter subclass");
  use(c, "set_level", { level: 6, hitPointsGained: 4 });
  expect(c.maxHp).toBe(63);
});

test("better Dexterity brings armor class along, unless it was set by hand", () => {
  const c = made(1, {});
  expect(use(c, "set_abilities", { dex: 16 }).note).toBe("Armor class 10 → 13");
  c.ac = 18;
  use(c, "set_abilities", { dex: 18 });
  expect(c.ac).toBe(18);
});

test("putting on armor changes armor class", () => {
  const c = made(1, {});
  expect(use(c, "add_item", { name: "chain mail", equipped: true })).toEqual({ summary: "Chain Mail, equipped", note: "Armor class 10 → 16" });
  expect(use(c, "change_item", { name: "Chain Mail", equipped: false }).note).toBe("Armor class 16 → 10");
  expect(use(c, "add_item", { name: "Rope", quantity: 2 }).summary).toBe("Rope ×2");
  expect(use(c, "add_item", { name: "rope" }).summary).toBe("Rope ×2 → ×3");
});

test("skills go from nothing to expertise and back", () => {
  const c = made(1, {});
  use(c, "set_skill", { skill: "Stealth", training: "expertise" });
  expect([skillBonus(c, "Stealth"), c.skillProf]).toEqual([4, []]);
  use(c, "set_skill", { skill: "Stealth", training: "none" });
  expect(skillBonus(c, "Stealth")).toBe(0);
});

test("a weapon's numbers come from the rules, and anything else needs them given", () => {
  const c = made(1, { className: "Fighter" }, { str: 16 });
  expect(use(c, "write_attack", { name: "longsword" }).summary).toBe("Longsword: +5 to hit, 1d8+3 Slashing".replace("Slashing", library.weapons.find((w) => w.name === "Longsword")!.type));
  expect(() => use(c, "write_attack", { name: "Bite" })).toThrow("hit bonus and dice");
  expect(() => use(c, "write_attack", { name: "Bite", hit: 5, dice: "lots" })).toThrow("isn't dice");
  use(c, "write_attack", { name: "Bite", hit: 5, dice: "1d6+3", type: "piercing" });
  use(c, "write_attack", { name: "bite", dice: "2d6-1" });
  expect(c.attacks.filter((a) => a.name === "Bite").map((a) => [a.hit, a.dice, a.type])).toEqual([[5, "2d6-1", "piercing"]]);
});

test("spells come from the rules, with a word when they don't fit the class", () => {
  const c = made(1, { className: "Wizard" });
  use(c, "add_spell", { name: "magic missile" });
  expect([c.spells[0].name, "classes" in c.spells[0]]).toEqual(["Magic Missile", false]);
  expect(() => use(c, "add_spell", { name: "Magic Missile" })).toThrow("already");
  expect(use(c, "add_spell", { name: "Cure Wounds" }).note).toContain("Not a Wizard spell");
  expect(() => use(c, "add_spell", { name: "Made Up" })).toThrow("isn't in the rules");
  expect(use(c, "add_spell", { name: "Made Up", level: 1, text: "Sparkles." }).note).toContain("Homebrew");
});

test("a spell from another book says where it's from", () => {
  const c = made(1, {});
  const { classes, ...bolt } = library.spells.find((s) => s.name === "Fire Bolt")!;
  const books = [{ key: "x", name: "Deep Magic", edition: "2014" as const, licence: "OGL 1.0a", spells: [{ ...bolt, classes, name: "Ice Bolt", text: "Cold." }], weapons: [], gear: [], feats: [] }];
  use(c, "add_spell", { name: "Ice Bolt" }, { ...shelf, books });
  expect(c.spells[0].text).toBe("Cold.\n\nFrom Deep Magic (OGL 1.0a).");
});

test("a feat asks for its choices, and removing it takes them back", () => {
  const c = made(4, { className: "Fighter" }, { str: 16 });
  expect(() => use(c, "take_feat", { name: "Ability Score Improvement" })).toThrow("2 points");
  expect(use(c, "take_feat", { name: "Ability Score Improvement", abilities: ["str", "str"] }).note).toContain("For Level 4 feat. Strength 16 → 18");
  use(c, "remove_entry", { list: "features", name: "Ability Score Improvement" });
  expect(c.abilities.str).toBe(16);
  expect(() => use(c, "take_feat", { name: "Nope" })).toThrow("no feat");
});

test("the story is written, and says what it takes the place of", () => {
  const c = made(1, {});
  expect(use(c, "write_story", { field: "flaw", text: "Trusts no one." })).toEqual({ summary: "Flaw: Trusts no one.", note: undefined });
  expect(use(c, "write_story", { field: "flaw", text: "Trusts everyone." }).note).toBe("Replaces: Trusts no one.");
  use(c, "write_person", { name: "Odo", role: "Brother", characterFeels: "Devoted" });
  use(c, "add_secret", { text: "Stole the ring", knownBy: ["odo"] });
  use(c, "write_person", { name: "Odo", theySeem: "Wary" });
  const [odo] = c.story.people;
  expect([odo.role, odo.mine, odo.theirs, c.story.secrets[0].knownBy]).toEqual(["Brother", 2, -1, [odo.id]]);
  expect(() => use(c, "add_secret", { text: "x", knownBy: ["Nobody"] })).toThrow("There are: Odo");
  use(c, "write_page", { kind: "diary", title: "The mill", text: "We went." });
  expect([c.story.pages[0].when, c.story.pages[0].see]).toEqual(["Session 1", "me"]);
  use(c, "remove_from_story", { kind: "person", name: "Odo" });
  expect([c.story.people, c.story.secrets[0].knownBy]).toEqual([[], []]);
});

test("something that isn't there is answered with what is", () => {
  const c = made(1, {});
  c.items = [{ id: "1", name: "Torch", qty: 1, equipped: false }];
  expect(() => use(c, "remove_entry", { list: "items", name: "Lamp" })).toThrow("There are: Torch.");
  expect(() => use(c, "set_condition", { name: "Sleepy", on: true })).toThrow();
});

test("the sheet reads with its worked-out numbers", () => {
  const c = made(3, { className: "Wizard", species: "Elf" }, { int: 16 });
  const sheet = use(c, "read_sheet");
  expect(sheet.spellcasting.saveDc).toBe(13);
  expect(sheet.spellcasting.known.cantrips).toBe("0 of 3");
  expect(sheet.stillToChoose).toContain("Wizard subclass");
  expect(JSON.stringify(sheet)).not.toContain("secret");
});

test("searching the rules lists many and tells all about a few", () => {
  const c = made(1, {});
  const many = use(c, "search_rules", { kind: "spells", className: "wizard", level: 1 });
  expect(many.found).toBe(library.spells.filter((s) => s.level === 1 && s.classes.includes("Wizard")).length);
  expect(many.entries.length).toBe(Math.min(40, many.found));
  const [one] = use(c, "search_rules", { kind: "feats", text: "alert" }) as unknown as { name: string; text: string }[];
  expect([one.name, one.text.length > 20]).toEqual(["Alert", true]);
  for (const kind of ["weapons", "gear", "classes", "species", "backgrounds"]) expect(JSON.stringify(use(c, "search_rules", { kind })).length).toBeGreaterThan(100);
});

test("a spell from the rules shows all it has, and is only changed by hand", () => {
  const tool = TOOLS.find((t) => t.name === "add_spell")!;
  if (!tool.writes) throw new Error();
  const c = made(5, { className: "Wizard" }), over = tool.details!(c, { name: "fireball" }, shelf).over!;
  expect(over).toMatchObject({ level: 3, dice: "8d6", type: "fire", cost: "action" });
  const model = structuredClone(c), hand = structuredClone(c);
  tool.run(model, { name: "Fireball", dice: "20d6" }, shelf);
  tool.run(hand, { ...over, name: "Fireball", dice: "9d6" }, shelf, true);
  expect([model.spells.at(-1)!.dice, hand.spells.at(-1)!.dice]).toEqual(["8d6", "9d6"]);
  expect({ ...hand.spells.at(-1)!, id: "", dice: "" }).toEqual({ ...model.spells.at(-1)!, id: "", dice: "" });
});

test("every change that has a window only names fields it has", () => {
  const c = made(5, { className: "Wizard" });
  c.story.people.push({ id: "1", name: "Odo", role: "", mine: 0, theirs: 0, note: "" });
  const args: Record<string, object> = { change_item: { name: c.items[0]?.name ?? "" }, remove_entry: { list: "features", name: c.features[0].name }, write_story: { field: "flaw", text: "x" }, remove_from_story: { kind: "person", name: "Odo" }, take_feat: { name: "Alert" }, set_number: { what: "gold", by: 1 } };
  if (!c.items.length) c.items.push({ id: "1", name: "", qty: 1, equipped: false });
  for (const t of TOOLS) {
    if (!t.writes || !t.details) continue;
    const d = t.details(c, args[t.name] ?? { name: "Odo", kind: "diary", title: "x" }, shelf), has = Object.keys((t.parameters as { properties: object }).properties);
    for (const k of [...Object.keys({ ...d.all, ...d.over, ...d.options }), ...(d.fixed ?? []), ...(d.hide ?? [])]) expect([t.name, has]).toEqual([t.name, expect.arrayContaining([k])]);
  }
});
