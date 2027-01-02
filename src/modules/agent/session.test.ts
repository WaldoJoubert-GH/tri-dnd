import { expect, test } from "bun:test";
import { createModels, fauxAssistantMessage, fauxProvider, fauxText, fauxToolCall, type Context } from "@earendil-works/pi-ai";
import { blank } from "../characters/starters";
import type { Character } from "../characters/types";
import { entriesOf, newChapter, newDraft, newEntry } from "../homebrew/model";
import { BOOK } from "./bookTools";
import { SHEET } from "./sheetTools";
import { createSession, friendly, undone, type Item, type Kept } from "./session";

type Card = Extract<Item, { kind: "card" }>;
const until = async (ok: () => unknown) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 5)); if (!ok()) throw new Error("Waited too long."); };

function setup(responses: Parameters<ReturnType<typeof fauxProvider>["setResponses"]>[0], auto = false, save?: (now: Kept<Character>) => void) {
  const faux = fauxProvider(), models = createModels();
  models.setProvider(faux.provider);
  const heard: string[][] = [];
  faux.setResponses(responses.map((r) => (context, ...rest) => {
    heard.push((context as Context).messages.filter((m) => m.role === "toolResult" || m.role === "user").map((m) => (typeof m.content === "string" ? m.content : m.content.map((b) => (b.type === "text" ? b.text : "")).join(""))));
    return typeof r === "function" ? r(context, ...rest) : r;
  }));
  const at = { c: { ...blank(), name: "Maren", gold: 10 } as Character, saves: 0 };
  const session = createSession({ subject: SHEET,
    model: faux.getModel(), stream: (m, c, o) => models.streamSimple(m, c, { ...o, apiKey: "x" }),
    read: () => structuredClone(at.c), apply: (next) => { at.c = next; at.saves++; }, shelf: () => ({ books: [], subclasses: () => [] }), auto: () => auto, changed: () => {}, save,
  });
  const cards = () => session.items().filter((x): x is Card => x.kind === "card");
  return { session, at, heard, cards };
}
const pay = fauxToolCall("set_number", { what: "gold", by: -4 }, { id: "pay" });
const rope = fauxToolCall("add_item", { name: "Rope" }, { id: "rope" });
const broken = fauxToolCall("use_spell_slot", { level: 3 }, { id: "broken" });
const say = (text: string) => fauxAssistantMessage(fauxText(text));

test("a message's changes wait on one card, then go on the sheet together", async () => {
  const { session, at, heard, cards } = setup([fauxAssistantMessage([fauxText("Bought."), pay, rope], { stopReason: "toolUse" }), say("Done.")]);
  const run = session.send("I bought rope for 4 gold");
  await until(session.waiting);
  expect([at.c.gold, at.c.items.length, session.busy()]).toEqual([10, 0, true]);
  expect(cards()[0].changes.map((x) => x.summary)).toEqual(["Gold 10 → 6", "Rope"]);
  session.answer(true);
  await run;
  expect([at.c.gold, at.c.items[0].name, at.saves, cards()[0].status]).toEqual([6, "Rope", 1, "applied"]);
  expect(heard[1].slice(-2)).toEqual(["Done. Gold 10 → 6", "Done. Rope"]);
  expect(session.items().map((x) => x.kind)).toEqual(["user", "text", "card", "text"]);
  expect(session.busy()).toBe(false);
});

test("a change can be left out", async () => {
  const { session, at, heard, cards } = setup([fauxAssistantMessage([pay, rope], { stopReason: "toolUse" }), say("Ok.")]);
  const run = session.send("x");
  await until(session.waiting);
  session.toggle(cards()[0].id, "pay");
  session.answer(true);
  await run;
  expect([at.c.gold, at.c.items.length]).toEqual([10, 1]);
  expect(heard[1].slice(-2)).toEqual(["This change was left out.", "Done. Rope"]);
});

test("skipping changes nothing and ends the turn", async () => {
  const { session, at, heard, cards } = setup([fauxAssistantMessage([pay, rope], { stopReason: "toolUse" }), say("Never said.")]);
  const run = session.send("x");
  await until(session.waiting);
  session.answer(false);
  await run;
  expect([at.saves, cards()[0].status, heard.length]).toEqual([0, "skipped", 1]);
});

test("what can't be done isn't asked about, and the model hears why", async () => {
  const { session, heard, cards } = setup([fauxAssistantMessage([broken], { stopReason: "toolUse" }), say("You have no slots.")]);
  await session.send("x");
  expect(cards()).toEqual([]);
  expect(heard[1].at(-1)).toContain("no level 3 spell slots");
});

test("later changes build on earlier ones in the same message", async () => {
  const { session, cards } = setup([fauxAssistantMessage([pay, fauxToolCall("set_number", { what: "gold", by: -6 }, { id: "b" }), fauxToolCall("set_number", { what: "gold", by: -1 }, { id: "c" })], { stopReason: "toolUse" }), say("Broke.")]);
  const run = session.send("x");
  await until(session.waiting);
  expect(cards()[0].changes.map((x) => x.summary)).toEqual(["Gold 10 → 6", "Gold 6 → 0"]);
  session.answer(true);
  await run;
});

test("changes made by hand while the card waits are kept", async () => {
  const { session, at, cards } = setup([fauxAssistantMessage([pay], { stopReason: "toolUse" }), say("Ok.")]);
  const run = session.send("x");
  await until(session.waiting);
  at.c = { ...at.c, gold: 100, name: "Mare" };
  session.answer(true);
  await run;
  expect([at.c.gold, at.c.name, cards()[0].changes[0].summary]).toEqual([96, "Mare", "Gold 100 → 96"]);
});

test("without asking, changes go straight on the sheet and can still be undone", async () => {
  const { session, at, heard, cards } = setup([fauxAssistantMessage([pay, rope], { stopReason: "toolUse" }), say("Ok."), say("Right.")], true);
  await session.send("x");
  expect([at.c.gold, cards()[0].status, session.undoable()]).toEqual([6, "applied", cards()[0].id]);
  at.c = { ...at.c, name: "Mare" };
  session.undo();
  expect([at.c.gold, at.c.items.length, at.c.name, cards()[0].status, session.undoable()]).toEqual([10, 0, "Mare", "undone", undefined]);
  await session.send("and now?");
  expect(heard.at(-1)!.at(-1)).toContain("were undone");
  expect(session.items().at(-2)).toMatchObject({ kind: "user", text: "and now?" });
});

test("undo doesn't touch what was changed again since", async () => {
  const { session, at, cards } = setup([fauxAssistantMessage([pay], { stopReason: "toolUse" }), say("Ok.")], true);
  await session.send("x");
  at.c = { ...at.c, gold: 50 };
  session.undo();
  expect([at.c.gold, cards()[0].status]).toEqual([50, "stale"]);
});

test("undoing one part of the story leaves the rest", () => {
  const before = blank(), after = structuredClone(before);
  after.story.flaw = "Greedy";
  const now = structuredClone(after);
  now.story.bond = "My sister";
  const back = undone(SHEET, now, before, after)!;
  expect([back.story.flaw, back.story.bond]).toEqual(["", "My sister"]);
});

test("stopping while a card waits skips it", async () => {
  const { session, at, cards } = setup([fauxAssistantMessage([pay], { stopReason: "toolUse" }), say("Never said.")]);
  const run = session.send("x");
  await until(session.waiting);
  session.stop();
  await run;
  expect([at.saves, cards()[0].status, session.busy(), session.waiting()]).toEqual([0, "skipped", false, false]);
  expect(session.items().filter((x) => x.kind === "error")).toEqual([]);
});

test("reading is shown but not asked about", async () => {
  const { session, heard } = setup([fauxAssistantMessage([fauxToolCall("read_sheet", {})], { stopReason: "toolUse" }), say("You have 10 gold.")]);
  await session.send("How much gold?");
  expect(session.items().map((x) => x.kind)).toEqual(["user", "read", "text"]);
  expect(JSON.parse(heard[1].at(-1)!).gold).toBe(10);
});

test("a failure is shown in plain words, and the conversation goes on", async () => {
  const { session } = setup([fauxAssistantMessage([], { stopReason: "error", errorMessage: '401 {"type":"authentication_error"}' }), say("Hello again.")]);
  await session.send("x");
  expect(session.items().at(-1)).toMatchObject({ kind: "error", text: friendly("401") });
  await session.send("y");
  expect(session.items().at(-1)).toMatchObject({ kind: "text", text: "Hello again." });
});

test("the panel hears that a card is waiting", async () => {
  const faux = fauxProvider(), models = createModels(), seen: boolean[] = [];
  models.setProvider(faux.provider);
  faux.setResponses([fauxAssistantMessage([pay], { stopReason: "toolUse" })]);
  const session: ReturnType<typeof createSession> = createSession({ subject: SHEET, model: faux.getModel(), stream: (m, c, o) => models.streamSimple(m, c, { ...o, apiKey: "x" }), read: () => ({ ...blank(), gold: 10 }), apply: () => {}, shelf: () => ({ books: [], subclasses: () => [] }), auto: () => false, changed: () => void seen.push(session.waiting()) });
  const run = session.send("x");
  await until(session.waiting);
  expect(seen.at(-1)).toBe(true);
  session.answer(false);
  await run;
  expect(seen.at(-1)).toBe(false);
});

test("the one that's open stays the one that was open when the question was asked", async () => {
  const faux = fauxProvider(), models = createModels();
  models.setProvider(faux.provider);
  faux.setResponses([fauxAssistantMessage([fauxToolCall("write_house_rule", { change: "open", text: "New." }, { id: "1" })], { stopReason: "toolUse" }), say("Done.")]);
  const book = newDraft();
  book.own.chapters = [newChapter("", [newEntry("rule", { name: "A", text: "a" }), newEntry("rule", { name: "B", text: "b" })])];
  let now = book, open = entriesOf(book.own)[0].id;
  const session = createSession({
    subject: BOOK, model: faux.getModel(), stream: (m, c, o) => models.streamSimple(m, c, { ...o, apiKey: "x" }),
    read: () => structuredClone(now), apply: (next) => { now = next; }, shelf: () => ({ books: [], subclasses: () => [], open }), auto: () => false, changed: () => {},
  });
  const run = session.send("Rewrite this");
  await until(session.waiting);
  open = entriesOf(book.own)[1].id;
  session.answer(true);
  await run;
  expect(entriesOf(now.own).map((e) => e.text)).toEqual(["New.", "b"]);
});

test("undo leaves what was typed in something the assistant added", async () => {
  const { session, at, cards } = setup([fauxAssistantMessage([rope], { stopReason: "toolUse" }), say("Ok.")], true);
  await session.send("x");
  // The page changes the very object it was given.
  at.c.items[0].name = "Silk rope";
  session.undo();
  expect([at.c.items.map((x) => x.name), cards()[0].status]).toEqual([["Silk rope"], "stale"]);
});

test("a saved chat goes on where it was, with Undo", async () => {
  const faux = fauxProvider(), models = createModels();
  models.setProvider(faux.provider);
  let seen = "", c: Character = { ...blank(), gold: 10 }, kept: Kept<Character> | undefined;
  faux.setResponses([fauxAssistantMessage([pay], { stopReason: "toolUse" }), say("Paid."), (context) => { seen = JSON.stringify((context as Context).messages); return say("Yes."); }]);
  const begin = () => createSession({
    subject: SHEET, model: faux.getModel(), stream: (m, x, o) => models.streamSimple(m, x, { ...o, apiKey: "x" }),
    read: () => structuredClone(c), apply: (next) => { c = next; }, shelf: () => ({ books: [], subclasses: () => [] }), auto: () => true, changed: () => {},
    kept, save: (now) => { kept = JSON.parse(JSON.stringify(now)); },
  });
  const first = begin();
  await first.send("Pay 4");
  const second = begin();
  expect(second.items()).toEqual(first.items());
  await second.send("Did I pay?");
  for (const text of ["Pay 4", "Paid.", "Did I pay?"]) expect(seen).toContain(text);
  expect(new Set(second.items().map((x) => x.id)).size).toBe(second.items().length);
  begin().undo();
  expect(c.gold).toBe(10);
  expect(begin().undoable()).toBeUndefined();
});

test("a card that was waiting when its page was left is skipped, and that's saved", async () => {
  let kept: Kept<Character> | undefined;
  const { session, at, cards } = setup([fauxAssistantMessage([pay], { stopReason: "toolUse" })], false, (now) => { kept = structuredClone(now); });
  void session.send("x");
  await until(session.waiting);
  await session.finish();
  expect([at.c.gold, cards()[0].status, session.busy(), kept!.busy]).toEqual([10, "skipped", false, false]);
  expect(kept!.items.find((x) => x.kind === "card")).toMatchObject({ status: "skipped" });
});

test("a change can be looked at and changed before it's made", async () => {
  const { session, at, cards, heard } = setup([fauxAssistantMessage([pay, rope], { stopReason: "toolUse" }), say("Ok.")]);
  const run = session.send("x");
  await until(session.waiting);
  const card = cards()[0].id, form = session.form(card, "rope")!;
  expect(form.values).toEqual({ name: "Rope", quantity: 1, equipped: false });
  expect(session.edit(card, "rope", form, { ...form.values, quantity: 0 })).toBeString();
  expect(cards()[0].changes[1].edited).toBeUndefined();
  expect(session.edit(card, "rope", form, { ...form.values, name: "Silk rope", quantity: 2 })).toBeUndefined();
  expect(cards()[0].changes[1]).toMatchObject({ summary: "Silk rope ×2", edited: true });
  session.answer(true);
  await run;
  expect(at.c.items).toMatchObject([{ name: "Silk rope", qty: 2 }]);
  // The model hears what became of it, and it can still be looked at.
  expect(heard[1].at(-1)).toContain('{"quantity":2,"name":"Silk rope"}');
  expect(session.form(card, "rope")!.values).toMatchObject({ name: "Silk rope", quantity: 2 });
});

test("changing one field leaves alone what was typed elsewhere meanwhile", async () => {
  const call = fauxToolCall("write_person", { name: "Odo", note: "Owes me" }, { id: "odo" });
  const { session, at, cards } = setup([fauxAssistantMessage([call], { stopReason: "toolUse" }), say("Ok.")]);
  at.c.story.people.push({ id: "1", name: "Odo", role: "Baker", mine: 0, theirs: 0, note: "" });
  const run = session.send("x");
  await until(session.waiting);
  const card = cards()[0].id, form = session.form(card, "odo")!;
  expect([form.values.role, form.was!.note, form.fixed]).toEqual(["Baker", "", ["name"]]);
  session.edit(card, "odo", form, { ...form.values, note: "Owes me 5 gold" });
  at.c.story.people[0].role = "Smuggler";
  session.answer(true);
  await run;
  expect(at.c.story.people[0]).toMatchObject({ role: "Smuggler", note: "Owes me 5 gold" });
});
