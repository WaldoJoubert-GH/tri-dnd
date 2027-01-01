import { expect, test } from "bun:test";
import { startPhysics, startThrow } from "./physics";
import { keptIndex, readTable, rollPlain, tableDice } from "./pool";
import { geometryOf, shapeOf } from "./shapes";
import { KINDS, type Kind, SETS, plainDice, readDice, restyled, styleOf, surprise } from "./style";

test("every die has its faces, numbered once, with opposite faces adding up", () => {
  const expected: Record<Kind, number[]> = {
    d4: [1, 2, 3, 4], d6: [1, 2, 3, 4, 5, 6], d8: [1, 2, 3, 4, 5, 6, 7, 8], d10: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    d12: Array.from({ length: 12 }, (_, i) => i + 1), d20: Array.from({ length: 20 }, (_, i) => i + 1), d100: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90],
  };
  for (const k of KINDS) {
    const { faces } = shapeOf(k);
    const values = faces.map((f) => f.value).sort((a, b) => a - b);
    expect(values).toEqual(expected[k]);
    if (k === "d4") continue;
    for (const f of faces) expect(f.value + faces.find((g) => g.normal.dot(f.normal) < -0.999)!.value).toBe(values[0] + values.at(-1)!);
  }
});

test("a rounded die is closed, and stays within its sharp one", () => {
  for (const k of KINDS) {
    const p = geometryOf(k, 50).getAttribute("position");
    const edges = new Map<string, number>();
    const at = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((n) => Math.round(n * 1e4) + 0).join();
    for (let i = 0; i < p.count; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const [u, v] = [at(i + a), at(i + b)];
      edges.set(`${u} ${v}`, (edges.get(`${u} ${v}`) ?? 0) + 1);
    }
    for (const e of edges.keys()) expect(edges.has(e.split(" ").reverse().join(" "))).toBe(true);
    for (const f of shapeOf(k).faces) {
      let out = 0;
      for (let i = 0; i < p.count; i++) out = Math.max(out, p.getX(i) * f.normal.x + p.getY(i) * f.normal.y + p.getZ(i) * f.normal.z);
      expect(out).toBeLessThan(f.distance + 1e-3);
    }
  }
});

test("dice land flat, inside the window, and evenly", async () => {
  await startPhysics();
  const bounds = { x: 14, near: 9, far: -9 };
  const count = new Map<number, number>();
  const land = (kinds: Kind[]) => {
    const t = startThrow(kinds.map((kind) => ({ kind, round: 25 })), bounds);
    while (!t.done) t.step();
    expect(t.leaning()).toBe(false);
    for (const b of t.bodies) {
      const p = b.translation();
      expect(Math.abs(p.x) < bounds.x && p.z < bounds.near && p.z > bounds.far).toBe(true);
    }
    const values = t.values();
    t.free();
    return values;
  };
  for (let i = 0; i < 15; i++) land([...KINDS, ...KINDS]);
  for (let i = 0; i < 120; i++) for (const v of land(Array(10).fill("d6"))) count.set(v, (count.get(v) ?? 0) + 1);
  // Chi-squared with 5 degrees of freedom: a fair die goes over this once in 100,000 runs.
  const off = [1, 2, 3, 4, 5, 6].reduce((n, v) => n + ((count.get(v) ?? 0) - 200) ** 2 / 200, 0);
  expect(off).toBeLessThan(30.9);
}, 30_000);

test("a d100 is two dice, and double zero is 100", () => {
  const groups = [{ sides: 100, count: 2 }, { sides: 10, count: 1 }];
  const dice = tableDice(groups)!;
  expect(dice.map((d) => d.kind)).toEqual(["d100", "d10", "d100", "d10", "d10"]);
  expect(readTable(groups, dice, [0, 0, 70, 3, 0])).toEqual([[100, 73], [10]]);
});

test("dice nobody makes, or too many, aren't thrown", () => {
  expect(tableDice([{ sides: 3, count: 1 }])).toBeNull();
  expect(tableDice([{ sides: 6, count: 41 }])).toBeNull();
  expect(tableDice([])).toBeNull();
  expect(rollPlain([{ sides: 3, count: 2 }], () => 0.99)).toEqual([[3, 3]]);
});

test("only one of two equal dice counts", () => {
  expect(keptIndex("high", [7, 7])).toBe(0);
  expect(keptIndex("low", [12, 3])).toBe(1);
});

test("dice from before looks, or with nonsense in them, get the defaults", () => {
  expect(readDice(undefined)).toEqual(plainDice());
  const d = readDice({ all: { body: "red", pattern: "toString", zoom: 9999, pips: "yes" }, own: { d20: SETS.Brass, d7: SETS.Brass } });
  expect(d.all).toEqual({ ...plainDice().all, zoom: 250 });
  expect(d.own).toEqual({ d20: SETS.Brass });
  expect(readDice(JSON.parse(JSON.stringify(d)))).toEqual(d);
});

test("changing all dice keeps what a kind has of its own, until they get a whole set", () => {
  const own = restyled(plainDice(), "d20", SETS.Brass);
  expect(styleOf(own, "d6")).toEqual(SETS.Ember);
  const some = restyled(own, "all", { ink: "#ffffff" });
  expect(styleOf(some, "d20")).toEqual({ ...SETS.Brass, ink: "#ffffff" });
  expect(restyled(some, "all", SETS.Nebula)).toEqual({ all: SETS.Nebula, own: {} });
});

test("a surprise is a style that can be saved", () => {
  for (let i = 0; i < 200; i++) {
    const all = surprise();
    expect(readDice({ all }).all).toEqual(all);
  }
});
