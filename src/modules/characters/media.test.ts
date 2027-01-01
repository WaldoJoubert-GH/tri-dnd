import { expect, test } from "bun:test";
import { sheetsIn } from "./media";

const names = (json: string) => sheetsIn(json).map((s) => JSON.parse(s).name);

test("a file holds one sheet or several", () => {
  expect(names('{"name":"A"}')).toEqual(["A"]);
  expect(names('{"characters":[{"name":"A"},{"name":"B"}]}')).toEqual(["A", "B"]);
});

test("a file with anything else in it is refused whole", () => {
  for (const bad of ["nope", "null", "{}", '{"characters":[{"name":"A"},{}]}', '{"characters":[null]}']) expect(() => sheetsIn(bad)).toThrow("isn't a character sheet");
  expect(() => sheetsIn('{"characters":[]}')).toThrow("no characters");
});
