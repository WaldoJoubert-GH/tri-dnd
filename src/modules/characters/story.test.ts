import { expect, test } from "bun:test";
import { complete } from "./complete";
import { blankStory, movePage, named, neighbour, nextSession, putPerson, readStory, removePerson, shareText, unknownTo, withheld } from "./story";
import type { Page, Person } from "./types";

const person = (id: string, name: string): Person => ({ id, name, role: "", mine: 0, theirs: 0, note: "" });
const page = (id: string, more: Partial<Page> = {}): Page => ({ id, kind: "story", title: id, when: "", see: "me", text: "", ...more });
const story = () => ({
  ...blankStory(),
  flaw: "I panic",
  people: [person("o", "Oswin Vell"), person("s", "Sabeth Crane")],
  secrets: [{ id: "x", text: "I'm a mimic", knownBy: ["o"] }],
  pages: [page("Mine", { text: "private words" }), page("Ours", { see: "dm", text: "for the DM" }), page("All", { see: "party", when: "Long ago", text: "for everyone" })],
});

test("a sheet from before stories gets an empty one, and a saved one reads back", () => {
  expect(complete('{"name":"Old"}').story).toEqual(blankStory());
  expect(complete(JSON.stringify({ name: "A", story: story() })).story).toEqual(story());
});

test("a damaged story keeps what can be used", () => {
  const s = readStory({ intro: 5, people: [{ id: "a", mine: 9 }, { name: "No id" }, { id: "a" }, null], secrets: [{ id: "x", knownBy: ["a", "gone"] }], pages: [{ id: "p", see: "world" }], lines: "no" });
  expect([s.intro, s.lines]).toEqual(["", []]);
  expect(s.people).toEqual([{ ...person("a", ""), mine: 2 }]);
  expect(s.secrets[0].knownBy).toEqual(["a"]);
  expect([s.pages[0].see, s.pages[0].kind]).toEqual(["me", "story"]);
  for (const bad of [null, [], "x", 3]) expect(readStory(bad)).toEqual(blankStory());
});

test("people are found by full or first name, as whole words", () => {
  const people = [person("o", "Oswin Vell"), person("b", "Brother Tam"), person("q", "Mr. (Q)"), person("e", "")];
  const ids = (text: string) => named(people, text).map((p) => p.id);
  expect(ids("Oswin's lamp")).toEqual(["o"]);
  expect(ids("Oswinter came")).toEqual([]);
  expect(ids("My Brother left")).toEqual([]);
  expect(ids("Brother Tam left Mr. (Q)")).toEqual(["b", "q"]);
});

test("people learn secrets, and are forgotten with what they knew", () => {
  const s = story();
  expect(unknownTo(s.secrets, "s").length).toBe(1);
  putPerson(s, person("s", "Sabeth"), ["x"]);
  putPerson(s, person("n", "Nettle"), []);
  expect([s.people.map((p) => p.name), s.secrets[0].knownBy]).toEqual([["Oswin Vell", "Sabeth", "Nettle"], ["o", "s"]]);
  removePerson(s, "o");
  expect([s.people.length, s.secrets[0].knownBy]).toEqual([2, ["s"]]);
});

test("pages move among their own kind", () => {
  const s = { ...blankStory(), pages: [page("a"), page("d", { kind: "diary", when: "Session 4, the inn" }), page("b")] };
  movePage(s, "a", 1);
  expect(s.pages.map((p) => p.id)).toEqual(["b", "d", "a"]);
  movePage(s, "a", 1);
  expect(s.pages.map((p) => p.id)).toEqual(["b", "d", "a"]);
  expect(neighbour(s.pages, "d", -1)).toBeUndefined();
  expect([nextSession(s.pages), nextSession([])]).toEqual(["Session 5", "Session 1"]);
});

test("sharing leaves out what they can't read", () => {
  const c = { name: "Kezia", story: story() };
  const party = shareText(c, "party");
  expect(party).toBe("Kezia\n\nAll (Long ago)\nfor everyone");
  const dm = shareText(c, "dm");
  expect(dm).toContain("I'm a mimic (Oswin Vell)");
  expect(dm).toContain("for the DM");
  expect(dm).not.toContain("private words");
  expect([withheld(c.story, "party"), withheld(c.story, "dm")]).toEqual([2, 1]);
});
