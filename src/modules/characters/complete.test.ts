import { expect, test } from "bun:test";
import { complete } from "./complete";
import { kezia } from "./starters";

test("a sheet reads back as it was saved", () => {
  const c = kezia();
  expect(complete(JSON.stringify(c))).toEqual({ ...c, slotsUsed: [0, 0, 0, 0] });
});

test("missing and impossible values are filled in", () => {
  const c = complete('{"name":"Old","level":40,"color":"red","abilities":{"str":15}}');
  expect([c.level, c.color, c.abilities.str, c.abilities.dex, c.spells]).toEqual([20, "#7aa2f7", 15, 10, []]);
});

test("other files are refused", () => {
  for (const bad of ["", "nope", "null", "[]", "{}", '{"name":"A","spells":"all"}']) expect(() => complete(bad)).toThrow("isn't a character sheet");
});

test("the first default colour becomes today's, and a picked one stays", () => {
  const color = (c: string) => complete(JSON.stringify({ name: "A", color: c })).color;
  expect([color("#8b5cf6"), color("#f7768e")]).toEqual(["#7aa2f7", "#f7768e"]);
});
