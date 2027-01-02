// One conversation about what's open: a sheet, or a homebrew book. All the changes in a message wait for a single answer,
// and are made together.

import { Agent, type AgentMessage, type AgentTool, type StreamFn } from "@earendil-works/pi-agent-core";
import { clampThinkingLevel, validateToolArguments, type Api, type AssistantMessage, type Model, type ToolCall } from "@earendil-works/pi-ai";
import type { Details, Done, Shelf, Subject, Tool, Writer } from "./tool";

export interface Change {
  id: string; label: string; summary: string; note?: string; on: boolean;
  /** The player changed it in its window. */
  edited?: boolean;
  /** What its window showed when it was answered. */
  seen?: Form;
}
/** What a change's window shows. */
export interface Form extends Omit<Details, "all" | "over"> {
  tool: string;
  /** Fields that making the change would otherwise work out again. */
  keep?: string[];
  values: Record<string, unknown>;
  /** What's there now, when it changes something. */
  was?: Record<string, unknown>;
}
export type Item = { id: number } & (
  | { kind: "user" | "text" | "error"; text: string }
  | { kind: "read"; text: string }
  /** `stale`: the same things were changed after it, so it can't be undone here. */
  | { kind: "card"; changes: Change[]; status: "waiting" | "applied" | "skipped" | "undone" | "stale" }
);

/** A conversation as it's saved, to go on with later. */
export interface Kept<T> {
  id: string;
  items: Item[];
  messages: AgentMessage[];
  last?: { card: number; before: T; after: T };
  news: string;
  /** Saved in the middle of an answer. */
  busy: boolean;
}

export interface Options<T, S = Shelf> {
  subject: Subject<T, S>;
  model: Model<Api>;
  stream: StreamFn;
  /** What's open as it is now, as a plain copy. */
  read: () => T;
  apply: (next: T) => void;
  shelf: () => S;
  auto: () => boolean;
  /** Something in `items` or `busy` changed. */
  changed: () => void;
  /** The conversation to go on with. */
  kept?: Kept<T>;
  /** Something worth saving happened. */
  save?: (kept: Kept<T>) => void;
}


/** What went wrong, in words that say what to do. */
export function friendly(text: string) {
  if (/CORS requests are not allowed/i.test(text)) return "Your organization with the provider doesn't let apps like this one call it. Use a key from another organization, or another provider.";
  if (/\b401\b|invalid.{0,12}api.?key|incorrect api key|authentication|api key not valid/i.test(text)) return "The provider didn't accept the API key. Sign out and add it again.";
  if (/\b402\b|credit balance|insufficient.{0,10}(credit|quota|balance|funds)|exceeded your current quota/i.test(text)) return "Your account with the provider has no credit left.";
  if (/\b403\b|permission/i.test(text)) return `The provider doesn't allow this key to do that. ${text}`;
  if (/\b404\b|model.{0,40}(not found|does not exist)|not_found/i.test(text)) return "The provider doesn't know this model. Pick another one.";
  if (/prompt is too long|context.{0,10}(length|window|limit)|too many tokens|token count.{0,40}exceeds/i.test(text)) return "This chat has become too long for the model. Press New chat to start over.";
  if (/\b429\b|rate.?limit/i.test(text)) return "The provider says that's too many requests. Wait a moment and try again.";
  if (/\b(500|502|503|529)\b|overloaded/i.test(text)) return "The provider is having trouble. Try again in a moment.";
  if (/failed to fetch|network|connection error|load failed/i.test(text)) return "The provider couldn't be reached. Check your internet connection.";
  return text;
}

const alike = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Puts back what a change did, and nothing else. Null when any of it was changed again since. */
export function undone<T, S>({ split, join }: Pick<Subject<T, S>, "split" | "join">, now: T, before: T, after: T): T | null {
  const [n, b, a] = [split(now), split(before), split(after)];
  const touched = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !alike(b[k], a[k]));
  if (touched.some((k) => !alike(n[k], a[k]))) return null;
  for (const k of touched) {
    if (k in b) n[k] = b[k];
    else delete n[k];
  }
  return structuredClone(join(n));
}

const isWriter = <T, S>(t?: Tool<T, S>): t is Writer<T, S> => t?.writes === true;

/** A change that's waiting, with what it's made with. */
interface Plan<T, S> { change: Change; tool: Writer<T, S>; args: Record<string, unknown> }

/** The changes of one message, and what became of each. */
interface Batch { results: Map<string, { text: string; failed?: boolean }>; decided: Promise<void>; skipped: boolean }

export function createSession<T, S = Shelf>(o: Options<T, S>) {
  const named = (name: string) => o.subject.tools.find((t) => t.name === name);
  const { kept } = o, id = kept?.id ?? crypto.randomUUID();
  // A card that was still waiting when its page was left can't be answered any more.
  const items: Item[] = (kept?.items ?? []).map((x) => (x.kind === "card" && x.status === "waiting" ? { ...x, status: "skipped" } : x));
  let n = Math.max(0, ...items.map((x) => x.id));
  let busy = false;
  /** Where things were when the question was asked, so "the one that's open" stays the same one until it's answered. */
  let shelf = o.shelf();
  const batches = new WeakMap<AssistantMessage, Batch>();
  /** Answers the card that's waiting. */
  let answer: ((ok: boolean) => void) | undefined;
  let last = kept?.last;
  /** What the player did that the model hasn't heard of. */
  let news = kept?.news ?? "";
  // The app was closed in the middle of an answer.
  if (kept?.busy) news ||= "Your last answer was cut off. Read again what's there before you go on.";

  const push = (item: Item extends infer T ? T extends Item ? Omit<T, "id"> : never : never) => {
    items.push({ ...item, id: ++n } as Item);
    o.changed();
    return n;
  };
  const update = (id: number, part: object) => {
    const i = items.findIndex((x) => x.id === id);
    if (i >= 0) items[i] = { ...items[i], ...part } as Item;
    o.changed();
  };
  const cardOf = (id: number) => items.find((x) => x.id === id) as Extract<Item, { kind: "card" }> | undefined;

  /** The waiting card's. */
  let planned: Plan<T, S>[] = [];
  const formFor = ({ tool, args }: Plan<T, S>, doc: T): Form => {
    const { all = {}, over, ...more } = tool.details?.(structuredClone(doc), args, shelf) ?? {};
    return structuredClone({ ...more, tool: tool.name, keep: Object.keys(over ?? {}), values: { ...all, ...args, ...over }, ...(more.existing && { was: all }) });
  };
  /** Makes them one after the other, and says what each one did. */
  function tryAll(plans: Plan<T, S>[], doc: T, each: (plan: Plan<T, S>, result: Done | Error, before: T) => void) {
    for (const plan of plans) {
      const next = structuredClone(doc);
      try {
        const done = plan.tool.run(next, plan.args, shelf, plan.change.edited);
        each(plan, done, doc);
        doc = o.subject.tidy(next);
      } catch (e) {
        each(plan, e instanceof Error ? e : new Error(String(e)), doc);
      }
    }
    return doc;
  }

  /** Tries a message's changes one after the other on a copy, and asks about the ones that work. */
  function open(message: AssistantMessage, signal?: AbortSignal): Batch {
    const results: Batch["results"] = new Map();
    const plans: Plan<T, S>[] = [];
    for (const call of message.content) {
      const tool = call.type === "toolCall" ? named(call.name) : undefined;
      if (call.type !== "toolCall" || !isWriter(tool)) continue;
      try {
        plans.push({ change: { id: call.id, label: tool.label, summary: "", on: true }, tool, args: validateToolArguments(tool, call) });
      } catch (e) {
        results.set(call.id, { text: e instanceof Error ? e.message : String(e), failed: true });
      }
    }
    planned = [];
    tryAll(plans, o.read(), (plan, done) => {
      if (done instanceof Error) results.set(plan.change.id, { text: done.message, failed: true });
      else planned.push({ ...plan, change: { ...plan.change, summary: done.summary, note: done.note } });
    });
    const batch: Batch = { results, decided: Promise.resolve(), skipped: false };
    if (!planned.length) return batch;

    const card = push({ kind: "card", changes: planned.map((p) => p.change), status: "waiting" });
    const settle = (ok: boolean) => {
      const on = new Set(ok ? cardOf(card)?.changes.filter((x) => x.on).map((x) => x.id) : []);
      // On what's there now, which may have changed while the card was waiting.
      const before = o.read(), shown = new Map<string, Partial<Change>>();
      let any = false;
      for (const plan of planned.filter((p) => !on.has(p.change.id))) results.set(plan.change.id, { text: "This change was left out.", failed: true });
      const after = tryAll(planned.filter((p) => on.has(p.change.id)), structuredClone(before), (plan, done, doc) => {
        const { id, edited } = plan.change;
        if (done instanceof Error) {
          shown.set(id, { on: false, note: done.message });
          results.set(id, { text: done.message, failed: true });
          return;
        }
        any = true;
        shown.set(id, { summary: done.summary, note: done.note, seen: formFor(plan, doc) });
        results.set(id, { text: `Done. ${[done.summary, done.note].filter(Boolean).join(". ")}${edited ? `. It was changed by hand first, to: ${JSON.stringify(plan.args)}` : ""}` });
      });
      if (any) {
        // A copy: what's typed in it afterwards would otherwise change this record of it too.
        o.apply(structuredClone(after));
        last = { card, before, after };
      }
      batch.skipped = on.size === 0;
      update(card, { status: any ? "applied" : "skipped", changes: cardOf(card)!.changes.map((x) => ({ ...x, ...shown.get(x.id) })) });
    };
    if (o.auto()) {
      settle(true);
      return batch;
    }
    batch.decided = new Promise((done) => {
      const finish = (ok: boolean) => {
        answer = undefined;
        signal?.removeEventListener("abort", stop);
        settle(ok);
        done();
      };
      const stop = () => finish(false);
      answer = finish;
      signal?.addEventListener("abort", stop);
      o.changed();
    });
    return batch;
  }

  const tools: AgentTool[] = o.subject.tools.map((t) => ({
    name: t.name, label: t.label, description: t.description, parameters: t.parameters,
    async execute(id, args) {
      if (isWriter(t)) return { content: [{ type: "text", text: results.get(id) ?? "Done." }], details: undefined };
      push({ kind: "read", text: t.label });
      return { content: [{ type: "text", text: JSON.stringify(t.run(o.read(), args, shelf)) }], details: undefined };
    },
  }));
  /** What the changes that went through say back. */
  const results = new Map<string, string>();

  const agent = new Agent({
    initialState: { systemPrompt: o.subject.prompt, model: o.model, thinkingLevel: clampThinkingLevel(o.model, "medium"), tools,
      // Without what it was told about its work and tools, which may be different in this version.
      messages: kept?.messages.filter((m) => m.role !== "system") ?? [] },
    streamFn: o.stream,
    toolExecution: "sequential",
    sessionId: id,
    async beforeToolCall({ assistantMessage, toolCall }, signal) {
      if (!isWriter(named(toolCall.name))) return undefined;
      let batch = batches.get(assistantMessage);
      if (!batch) batches.set(assistantMessage, (batch = open(assistantMessage, signal)));
      await batch.decided;
      const result = batch.results.get(toolCall.id);
      if (!result || result.failed) return { block: true, reason: result?.text ?? "This change couldn't be made.", terminate: batch.skipped };
      results.set(toolCall.id, result.text);
      return undefined;
    },
  });

  const save = () => o.save?.({ id, items, messages: agent.state.messages, last, news, busy });
  let run = Promise.resolve();

  /** The text being written, once there is some. */
  let writing = 0;
  agent.subscribe((e) => {
    if (e.type === "message_start" && e.message.role === "assistant") writing = 0;
    if ((e.type === "message_update" || e.type === "message_end") && e.message.role === "assistant") {
      const text = e.message.content.flatMap((b) => (b.type === "text" ? b.text : [])).join("\n\n").trim();
      if (text && !writing) writing = push({ kind: "text", text });
      else if (text) update(writing, { text });
    }
    if (e.type === "message_end" && e.message.role === "assistant") {
      const { stopReason, errorMessage } = e.message;
      if (stopReason === "error") push({ kind: "error", text: friendly(errorMessage || "Something went wrong.") });
      if (stopReason === "length") push({ kind: "error", text: "The answer was cut off because it got too long." });
    }
    if (e.type === "message_end") save();
  });

  async function converse(text: string) {
    push({ kind: "user", text: text.trim() });
    busy = true;
    shelf = o.shelf();
    o.changed();
    const heard = news;
    news = "";
    try {
      await agent.prompt(heard ? `(${heard})\n\n${text.trim()}` : text.trim());
    } catch (e) {
      push({ kind: "error", text: friendly(e instanceof Error ? e.message : String(e)) });
    } finally {
      busy = false;
      o.changed();
      save();
    }
  }

  return {
    items: () => items,
    busy: () => busy,
    waiting: () => answer !== undefined,
    /** The card that Undo is for. */
    undoable: () => last?.card,

    async send(text: string) {
      if (busy || !text.trim()) return;
      await (run = converse(text));
    },
    /** What a change's window shows: as it is now while it's waiting, and as it was once it's answered. */
    form(card: number, id: string): Form | undefined {
      const own = cardOf(card), change = own?.changes.find((x) => x.id === id);
      if (own?.status !== "waiting") return change?.seen;
      let form: Form | undefined;
      tryAll(planned, o.read(), (plan, _, doc) => { if (plan.change.id === id) form = formFor(plan, doc); });
      return form;
    },
    /** Takes over what was changed in its window. Says what's wrong with it, if something is. */
    edit(card: number, id: string, form: Form, values: Form["values"]): string | undefined {
      const plan = planned.find((p) => p.change.id === id);
      if (cardOf(card)?.status !== "waiting" || !plan) return "These changes have been answered already.";
      // What was neither asked for nor changed here stays as it is, whatever it is by then.
      const args = Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== undefined && (k in plan.args || !alike(v, form.values[k]))));
      if (alike(values, form.values)) return undefined;
      for (const k of form.keep ?? []) args[k] = values[k];
      let wrong: string | undefined;
      const next = planned.map((p) => (p === plan ? { ...p, change: { ...p.change, edited: true } } : p)), now = new Map<string, Partial<Change>>();
      try {
        const own = next[planned.indexOf(plan)];
        own.args = validateToolArguments({ ...own.tool, parameters: (form.parameters ?? own.tool.parameters) as typeof own.tool.parameters }, { type: "toolCall", id, name: own.tool.name, arguments: args as ToolCall["arguments"] });
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
      tryAll(next, o.read(), (p, done) => {
        if (done instanceof Error) {
          if (p.change.id === id) wrong = done.message;
          now.set(p.change.id, { on: false, note: done.message });
        } else now.set(p.change.id, { summary: done.summary, note: done.note });
      });
      if (wrong) return wrong;
      planned = next;
      update(card, { changes: cardOf(card)!.changes.map((x) => ({ ...x, ...now.get(x.id), ...(x.id === id && { edited: true, on: true }) })) });
      return undefined;
    },
    /** Leaves a change on the waiting card out, or puts it back. */
    toggle(card: number, id: string) {
      const own = cardOf(card);
      if (own?.status === "waiting") update(card, { changes: own.changes.map((x) => (x.id === id ? { ...x, on: !x.on } : x)) });
    },
    answer: (ok: boolean) => answer?.(ok),
    undo() {
      if (!last) return;
      const { card, before, after } = last, back = undone(o.subject, o.read(), before, after);
      last = undefined;
      if (back) {
        o.apply(back);
        news = "Your last changes were undone. They're no longer there.";
      }
      update(card, { status: back ? "undone" : "stale" });
      save();
    },
    stop: () => agent.abort(),
    /** Stops, and waits until what was going on is over and saved. */
    async finish() {
      agent.abort();
      await run;
    },
  };
}

export type Session = ReturnType<typeof createSession<unknown>>;
