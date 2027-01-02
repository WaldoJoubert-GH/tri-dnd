// The book that's open in the workshop: its changes, saved as they're made, and what's picked in it.

import { createEffect, createMemo, createSignal, on, onCleanup } from "solid-js";
import { createStore, produce, reconcile, unwrap } from "solid-js/store";
import { saveBook } from "../characters/books";
import { message } from "../../shared/ui/toast";
import { entriesOf, toBook, type Chapter, type Draft, type Entry } from "./model";

const SAVE_AFTER_MS = 500, RETRY_MS = 5000;

/** An entry, a chapter, or nothing for the book itself. */
export type Picked = { entry: string } | { chapter: string } | null;

/** The open one, which quitting has to wait for. */
export const [openEditor, setOpenEditor] = createSignal<Editor | null>(null);

export function createEditor(draft: Draft) {
  const [book, setBook] = createStore<Draft>(draft);
  const edit = (change: (b: Draft) => void) => setBook(produce(change));
  const [picked, pick] = createSignal<Picked>(null);

  // ---- saving. A new book is kept from its first change on.
  const text = createMemo(() => JSON.stringify(book));
  const [saved, setSaved] = createSignal(text());
  const [status, setStatus] = createSignal<"saved" | "saving" | "failed">("saved");
  const [error, setError] = createSignal("");
  const dirty = () => text() !== saved();
  let timer: number | undefined;
  let closed = false;
  let running: Promise<void> | null = null;

  async function saveOnce() {
    const data = text();
    setStatus("saving");
    try {
      await saveBook(toBook(JSON.parse(data) as Draft));
      setSaved(data);
      setStatus("saved");
    } catch (e) {
      setError(`This book couldn't be saved: ${message(e)}`);
      setStatus("failed");
      if (!closed) timer = window.setTimeout(finish, RETRY_MS);
    }
  }
  /** Saves now. True once everything is. */
  async function finish(): Promise<boolean> {
    clearTimeout(timer);
    while (dirty()) {
      running ??= saveOnce().finally(() => (running = null));
      await running;
      if (status() === "failed") return false;
    }
    return true;
  }
  createEffect(on(text, () => {
    if (!dirty()) return;
    clearTimeout(timer);
    timer = window.setTimeout(finish, SAVE_AFTER_MS);
  }, { defer: true }));
  onCleanup(() => {
    closed = true;
    clearTimeout(timer);
  });

  // ---- finding and moving things
  const chapterOf = (b: Draft, id: string) => b.own.chapters.find((c) => c.entries.some((e) => e.id === id));
  const entry = () => {
    const p = picked();
    return p && "entry" in p ? entriesOf(book.own).find((e) => e.id === p.entry) : undefined;
  };
  const chapter = () => {
    const p = picked();
    return p && "chapter" in p ? book.own.chapters.find((c) => c.id === p.chapter) : undefined;
  };
  /** Where something new goes: the chapter that's picked, or that the picked entry is in. */
  const here = (b: Draft) => {
    const p = picked();
    return (p && ("entry" in p ? chapterOf(b, p.entry) : b.own.chapters.find((c) => c.id === p.chapter))) || b.own.chapters.at(-1)!;
  };

  return {
    book, edit, picked, pick, text, dirty, status, error, finish, entry, chapter,
    chapterOf: (id: string) => chapterOf(book, id),

    /** Swaps in an edited copy of the whole book. */
    replace(next: Draft) {
      setBook(reconcile(next));
      // What was picked may be gone.
      if (!entry() && !chapter()) pick(null);
    },
    /** Adds an entry after the picked one, or at the end of the chapter, and picks it. */
    add(e: Entry) {
      const p = picked();
      edit((b) => {
        const { entries } = here(b);
        const at = p && "entry" in p ? entries.findIndex((x) => x.id === p.entry) : -1;
        entries.splice(at < 0 ? entries.length : at + 1, 0, e);
      });
      pick({ entry: e.id });
    },
    editEntry: (id: string, change: (e: Entry) => void) => edit((b) => {
      const e = entriesOf(b.own).find((e) => e.id === id);
      if (e) change(e);
    }),
    /** By one place, on into the next or previous chapter. */
    move: (id: string, by: 1 | -1) => edit((b) => {
      const from = chapterOf(b, id)!, at = from.entries.findIndex((e) => e.id === id), to = at + by;
      if (to >= 0 && to < from.entries.length) return void ([from.entries[at], from.entries[to]] = [from.entries[to], from.entries[at]]);
      const next = b.own.chapters[b.own.chapters.indexOf(from) + by];
      if (!next) return;
      const [e] = from.entries.splice(at, 1);
      if (by > 0) next.entries.unshift(e);
      else next.entries.push(e);
    }),
    canMove(id: string, by: 1 | -1) {
      const all = book.own.chapters, c = chapterOf(book, id);
      if (!c) return false;
      const at = c.entries.findIndex((e) => e.id === id) + by;
      return (at >= 0 && at < c.entries.length) || Boolean(all[all.indexOf(c) + by]);
    },
    moveTo: (id: string, chapter: string) => edit((b) => {
      const from = chapterOf(b, id)!, to = b.own.chapters.find((c) => c.id === chapter);
      if (!to || to === from) return;
      to.entries.push(...from.entries.splice(from.entries.findIndex((e) => e.id === id), 1));
    }),
    /** Takes an entry out. Gives back what puts it where it was. */
    remove(id: string) {
      const c = chapterOf(book, id)!, at = c.entries.findIndex((e) => e.id === id), chapter = c.id;
      const e = structuredClone(unwrap(c.entries[at]));
      edit((b) => void b.own.chapters.find((c) => c.id === chapter)!.entries.splice(at, 1));
      pick(null);
      return () => {
        edit((b) => void (b.own.chapters.find((c) => c.id === chapter) ?? b.own.chapters[0]).entries.splice(at, 0, e));
        pick({ entry: id });
      };
    },

    addChapter(c: Chapter) {
      edit((b) => void b.own.chapters.push(c));
      pick({ chapter: c.id });
    },
    moveChapter: (id: string, by: 1 | -1) => edit(({ own: { chapters } }) => {
      const at = chapters.findIndex((c) => c.id === id);
      if (chapters[at + by]) [chapters[at], chapters[at + by]] = [chapters[at + by], chapters[at]];
    }),
    removeChapter(id: string) {
      const at = book.own.chapters.findIndex((c) => c.id === id);
      const c = structuredClone(unwrap(book.own.chapters[at]));
      edit((b) => void b.own.chapters.splice(at, 1));
      pick(null);
      return () => {
        edit((b) => void b.own.chapters.splice(at, 0, c));
        pick({ chapter: id });
      };
    },
  };
}
export type Editor = ReturnType<typeof createEditor>;
