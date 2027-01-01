import { expect, test } from "bun:test";
import { brief } from "./brief";
import { library } from "./library";

test("short text stays whole, without the lines above it", () => {
  expect(brief("Lash out with a limb.")).toBe("Lash out with a limb.");
  expect(brief("Duration: instantaneous. Components: V, S.\n\nA bolt.\n\nIt burns.")).toBe("A bolt.\nIt burns.");
  expect(brief("")).toBe("");
});

test("long text is cut after a sentence, and never to one that says nothing", () => {
  const rest = "This sentence is here to make the whole text long enough to be worth shortening for a sheet. ".repeat(5);
  expect(brief(`You gain the following benefits. ${rest}`)).toBe(`You gain the following benefits. ${rest.slice(0, rest.indexOf(".") + 1)}`);
});

test("every spell and feature in the free rules keeps something to read", () => {
  const all = [...library.spells, ...library.feats, ...library.classes.flatMap((c) => c.features), ...library.species.flatMap((s) => s.traits)];
  expect(all.filter((x) => x.text && !brief(x.text)).map((x) => x.name)).toEqual([]);
});
