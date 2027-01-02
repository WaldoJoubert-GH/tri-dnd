import assert from "node:assert/strict";
import { test } from "bun:test";
import {
  characterSlots,
  clamp,
  d20Dice,
  formatDice,
  heal,
  longRest,
  parseDice,
  readPool,
  passive,
  proficiency,
  saveBonus,
  score,
  shortRest,
  skillBonus,
  slotsFor,
  spellAttack,
  spellDc,
  spellDice,
  takeDamage,
} from "./rules";
import { blank, kezia } from "./starters";

test("Kezia's numbers match her sheet", () => {
  const c = kezia();
  assert.equal(skillBonus(c, "Arcana"), 7);
  assert.equal(skillBonus(c, "Athletics"), -1);
  assert.equal(skillBonus(c, "Stealth"), 8);
  assert.equal(saveBonus(c, "int"), 7);
  assert.equal(saveBonus(c, "wis"), 5);
  assert.deepEqual(
    ["Perception", "Investigation", "Insight"].map((s) => passive(c, s)),
    [12, 14, 12],
  );
  assert.equal(spellAttack(c), 7);
  assert.equal(spellDc(c), 15);
});
test("proficiency grows every four levels", () => {
  assert.deepEqual([1, 4, 5, 8, 9, 17, 20].map(proficiency), [2, 2, 3, 3, 4, 6, 6]);
});
test("spell slots", () => {
  assert.deepEqual(slotsFor("full", 8), [4, 3, 3, 2]);
  assert.deepEqual(slotsFor("half", 5), [4, 2]);
  assert.deepEqual(slotsFor("none", 5), []);
  for (let l = 1; l <= 20; l++) assert.ok(slotsFor("full", l) && slotsFor("half", l));
});
test("dice notation", () => {
  assert.deepEqual(parseDice(" 2d6 + 3"), { count: 2, sides: 6, bonus: 3 });
  assert.deepEqual(parseDice("d8"), { count: 1, sides: 8, bonus: 0 });
  assert.deepEqual(parseDice("0"), { count: 0, sides: 0, bonus: 0 });
  for (const bad of ["", "two", "1d0", "1d8+"]) assert.equal(parseDice(bad), null);
  assert.deepEqual(readPool("1d8 + 2d6 − 1"), { groups: [{ count: 1, sides: 8 }, { count: 2, sides: 6 }], bonus: -1 });
  assert.deepEqual(readPool("4"), { groups: [], bonus: 4 });
  for (const bad of ["", "2d6+", "1d8-1d4"]) assert.equal(readPool(bad), null);
  assert.equal(formatDice({ count: 1, sides: 8, bonus: -1 }), "1d8−1");
});
test("higher slots and cantrip scaling", () => {
  assert.equal(spellDice({ level: 1, dice: "3d4+3", perLevel: "1d4+1" }, 3, 8)!.bonus, 5);
  assert.equal(spellDice({ level: 3, dice: "8d6", perLevel: "1d6" }, 4, 8)!.count, 9);
  assert.equal(spellDice({ level: 0, dice: "1d10", perLevel: "" }, 0, 8)!.count, 2);
  const at = (s: object) => [4, 5, 9, 17].map((l) => spellDice({ level: 0, dice: "1d4", perLevel: "", ...s }, 1, l)).map((d) => d && formatDice(d));
  assert.deepEqual(at({ byLevel: [] }), ["1d4", "2d4", "2d4", "4d4"]);
  assert.deepEqual(at({ byLevel: [{ level: 9, dice: "1d10+1" }, { level: 5, dice: "3d4" }, { level: 6, dice: "?" }] }), ["1d4", "3d4", "1d10+1", "1d10+1"]);
  assert.deepEqual(at({ dice: "", byLevel: [{ level: 5, dice: "2d4" }] }), [null, "2d4", "2d4", "2d4"]);
  assert.equal(formatDice(spellDice({ level: 1, dice: "1d6", perLevel: "1d6", byLevel: [{ level: 5, dice: "3d6" }] }, 3, 8)!), "5d6");
});
test("rolls", () => {
  const d = (sides: number, count: number) => ({ sides, count });
  assert.deepEqual(score([d20Dice("advantage")], 3, [[3, 20]]), { natural: 20, total: 23, detail: "3 and 20, kept 20 +3, natural 20" });
  assert.deepEqual(score([d20Dice("disadvantage")], 3, [[3, 20]]), { natural: 3, total: 6, detail: "3 and 20, kept 3 +3" });
  assert.deepEqual(score([d20Dice("normal")], -3, [[1]]), { natural: 1, total: -2, detail: "d20: 1 −3" });
  assert.equal(score([d(8, 2)], 2, [[1, 8]]).total, 11);
  assert.equal(score([d(4, 1)], -3, [[1]]).total, 0);
  assert.deepEqual(score([d(20, 2), d(6, 2)], 1, [[20, 4], [1, 3]]), { natural: 0, total: 29, detail: "2d20: 20, 4 + 2d6: 1, 3 +1" });
  assert.deepEqual(score([], 4, []), { natural: 0, total: 4, detail: "Fixed" });
});
test("damage takes temporary hit points first and sets the concentration DC", () => {
  const c = { ...blank(), maxHp: 50, hp: 50, temp: 5, concentration: "Fly" };
  assert.equal(takeDamage(c, 30), 5);
  assert.deepEqual([c.hp, c.temp, c.concentrationDc], [25, 0, 15]);
  takeDamage(c, 40);
  assert.deepEqual([c.hp, c.concentration, c.deathBad], [0, null, 0]);
  takeDamage(c, 3);
  assert.equal(c.deathBad, 1);
  heal(c, 4);
  assert.deepEqual([c.hp, c.deathBad], [4, 0]);
  takeDamage(c, 60);
  assert.equal(c.deathBad, 3);
});
test("rests", () => {
  const c = kezia();
  c.hp = 1;
  c.slotsUsed = [4, 3];
  c.resources[0].used = 1;
  shortRest(c);
  assert.equal(c.resources[0].used, 1);
  longRest(c);
  assert.deepEqual([c.hp, c.slotsUsed.length, c.resources[0].used], [50, 0, 0]);
});
test("clamp after lowering level", () => {
  const c = kezia();
  Object.assign(c, { level: 1, maxHp: 8, slotsUsed: [4, 3, 3, 2], hitDiceUsed: 7 });
  clamp(c);
  assert.deepEqual([c.hp, c.slotsUsed, c.hitDiceUsed], [8, [2], 1]);
});
test("extra bonuses reach every derived number", () => {
  const c = kezia();
  Object.assign(c.bonuses, { proficiency: 1, spellDc: 2, "passive:Insight": 5, "slot:1": -1, "slot:5": 1 });
  assert.deepEqual([skillBonus(c, "Arcana"), spellAttack(c), spellDc(c), passive(c, "Insight")], [8, 8, 18, 17]);
  assert.deepEqual(characterSlots(c), [3, 3, 3, 2, 1]);
});
