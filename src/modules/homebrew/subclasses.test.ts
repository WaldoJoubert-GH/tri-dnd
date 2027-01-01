import { expect, test } from "bun:test";
import { fill, picksFrom } from "../characters/library";
import { blank } from "../characters/starters";
import { newChapter, newDraft, newEntry, toBook } from "./model";
import { subclassesFor } from "./subclasses";

const book = (name: string, className: string, rows: { name: string; level: number; text: string }[]) => {
  const d = newDraft();
  return toBook({ ...d, name: "Tides", own: { ...d.own, chapters: [newChapter("", [newEntry("subclass", { name, values: { className }, rows })])] } });
};
const wreck = book("Hunter of Wrecks", " ranger ", [{ name: "Pull Under", level: 7, text: "**Cold**" }, { name: "Marked Hull", level: 3, text: "Know a ship." }, { name: "", level: 3, text: "unnamed" }]);

test("a homebrew subclass is offered for its class only", () => {
  expect(subclassesFor("Ranger", [wreck])).toEqual([{ name: "Hunter of Wrecks", book: "Tides", features: [{ name: "Marked Hull", level: 3, text: "Know a ship." }, { name: "Pull Under", level: 7, text: "Cold" }] }]);
  expect(subclassesFor("Wizard", [wreck])).toEqual([]);
});

test("its features are filled in by level, once", () => {
  const own = subclassesFor("Ranger", [wreck]);
  const c = { ...blank(), level: 3 };
  fill(c, { ...picksFrom(c, false), className: "Ranger", subclass: "Hunter of Wrecks" }, own);
  const has = () => c.features.map((f) => f.name).filter((n) => n === "Marked Hull" || n === "Pull Under" || n === "Hunter's Lore");
  expect([c.className, has()]).toEqual(["Ranger (Hunter of Wrecks)", ["Marked Hull"]]);
  c.level = 7;
  fill(c, picksFrom(c, false), own);
  expect([c.className, has()]).toEqual(["Ranger (Hunter of Wrecks)", ["Marked Hull", "Pull Under"]]);
});

test("a homebrew version of a subclass takes the place of the free rules' own", () => {
  const c = { ...blank(), level: 3 };
  fill(c, { ...picksFrom(c, false), className: "Fighter", subclass: "Champion" }, subclassesFor("Fighter", [book("Champion", "Fighter", [{ name: "House Critical", level: 3, text: "x" }])]));
  const names = c.features.map((f) => f.name);
  expect([names.includes("House Critical"), names.includes("Improved Critical")]).toEqual([true, false]);
});
