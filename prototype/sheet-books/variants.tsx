// PROTOTYPE, throwaway. Three places for the homebrew books at the bottom of the real sheet:
//   A Shelf: book spines along the bottom edge; one slides up over the sheet to read.
//   B Below the sheet: scroll past it to an open book, with nothing over the sheet.
//   C Look it up: one line to search every entry, whichever book it's in.
// Each is a component of its own on purpose; only the entry and its "Add" are shared.
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup } from "solid-js";
import BookOpen from "lucide-solid/icons/book-open";
import ChevronDown from "lucide-solid/icons/chevron-down";
import Search from "lucide-solid/icons/search";
import X from "lucide-solid/icons/x";
import { books, type Book } from "../../src/modules/characters/books";
import { takeFeat } from "../../src/modules/characters/feats";
import { weaponAttack } from "../../src/modules/characters/library";
import { HOMEBREW } from "../../src/modules/characters/rules";
import { useSheet } from "../../src/modules/characters/sheet";
import { newId } from "../../src/modules/characters/starters";
import type { Character } from "../../src/modules/characters/types";
import { CoverText, bookVars, countOf } from "../../src/modules/homebrew/BookPages";
import { EntryView, Prose } from "../../src/modules/homebrew/EntryView";
import { ALL_KINDS, KINDS, entriesOf, featOf, sheetText, spellOf, titleOf, weaponOf, type Entry, type Kind } from "../../src/modules/homebrew/model";
import "../../src/modules/homebrew/homebrew.css";
import { Button } from "../../src/shared/ui/controls";

const own = () => books().filter((b) => b.own);
const real = (b: Book) => entriesOf(b.own!).filter((e) => e.kind !== "text");

// ---- shared: an entry with what puts it on the sheet

const rowsFor = (c: Character, e: Entry) => e.rows.filter((r) => r.name.trim() && (e.kind !== "subclass" || r.level <= c.level));
const names = (c: Character, e: Entry): boolean => {
  const has = (list: { name: string }[], n = e.name.trim()) => list.some((x) => x.name === n);
  if (e.kind === "spell") return has(c.spells);
  if (e.kind === "weapon") return has(c.attacks);
  if (e.kind === "item") return has(c.items);
  if (e.kind === "feat") return has(c.features);
  const rows = rowsFor(c, e);
  return rows.length > 0 && rows.every((r) => has(c.features, r.name));
};
function put(c: Character, e: Entry) {
  if (e.kind === "spell") {
    const { classes: _, subclasses: _s, feats: _f, ...s } = spellOf(e);
    c.spells.push({ ...s, id: newId() });
  } else if (e.kind === "weapon") c.attacks.push(weaponAttack(c, weaponOf(e)));
  else if (e.kind === "item") c.items.push({ id: newId(), name: e.name, qty: 1, equipped: false });
  else if (e.kind === "feat") {
    const f = featOf(e);
    takeFeat(c, { name: f.name, kind: HOMEBREW, text: f.text }, { numbers: f.numbers });
  } else for (const r of rowsFor(c, e)) if (!c.features.some((f) => f.name === r.name)) c.features.push({ id: newId(), name: r.name, text: sheetText(r.text) });
}

function Taken(props: { entry: Entry }) {
  const { c, edit } = useSheet();
  return (
    <Show when={!["text", "rule", "creature"].includes(props.entry.kind)}>
      <button
        type="button" disabled={names(c, props.entry)} onClick={() => edit((c) => put(c, props.entry))}
        class="mt-2 rounded-md border px-2.5 py-1 font-sans text-xs font-medium disabled:px-0"
        style={{ color: "var(--hue)", "border-color": names(c, props.entry) ? "transparent" : "var(--rule)" }}
      >
        {names(c, props.entry) ? `On ${c.name}'s sheet` : `Add to ${c.name}`}
      </button>
    </Show>
  );
}
const Written = (props: { entry: Entry }) => <div class="break-inside-avoid"><EntryView entry={props.entry} /><Taken entry={props.entry} /></div>;
const None = () => <p class="text-muted-foreground">No homebrew books yet. Write one under Homebrew, on the first screen.</p>;

// ---- A: a shelf

export function VariantA() {
  const [open, setOpen] = createSignal("");
  const book = () => own().find((b) => b.key === open());
  let pages: HTMLDivElement | undefined;
  const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen("");
  addEventListener("keydown", esc);
  onCleanup(() => removeEventListener("keydown", esc));
  createEffect(on(open, () => pages?.scrollTo(0, 0)));
  return (
    <section aria-label="Homebrew books" class="relative z-10 shrink-0 border-t bg-card">
      <Show when={book()} keyed>
        {(b) => (
          <div class="absolute inset-x-0 bottom-full grid h-[min(65vh,44rem)] grid-cols-[14rem_minmax(0,1fr)] border-t bg-card shadow-[0_-20px_50px_-20px_var(--shadow)]" style={bookVars(b.own!.color)}>
            <nav class="grid content-start gap-1 overflow-y-auto border-r p-4" aria-label="In this book">
              <p class="font-semibold">{b.name}</p>
              <p class="mb-2 text-xs text-muted-foreground">{b.own!.by}</p>
              <For each={b.own!.chapters}>
                {(ch) => (
                  <>
                    <p class="mt-2 text-xs text-muted-foreground">{ch.title}</p>
                    <For each={ch.entries.filter((e) => e.kind !== "text")}>{(e) => <button type="button" class="truncate rounded-md px-2 py-1 text-left hover:bg-muted" onClick={() => document.getElementById(`a-${e.id}`)?.scrollIntoView({ block: "start" })}>{titleOf(e)}</button>}</For>
                  </>
                )}
              </For>
            </nav>
            <div ref={pages} class={`book-page ${b.own!.paper} overflow-y-auto px-8!`}>
              <Prose text={b.own!.about} />
              <For each={b.own!.chapters}>{(ch) => <section class="mt-6"><h1>{ch.title}</h1><div class="columns"><For each={ch.entries}>{(e) => <div id={`a-${e.id}`}><Written entry={e} /></div>}</For></div></section>}</For>
            </div>
            <Button size="icon" variant="outline" class="absolute top-3 right-5" aria-label="Close the book" onClick={() => setOpen("")}><X /></Button>
          </div>
        )}
      </Show>
      {/* The dice button is at the left. */}
      <div class="flex min-h-14 items-end gap-1.5 overflow-x-auto pt-2 pr-4 pl-24">
        <For each={own()} fallback={<div class="self-center pb-2"><None /></div>}>
          {(b) => (
            <button
              type="button" aria-expanded={open() === b.key} onClick={() => setOpen((k) => (k === b.key ? "" : b.key))}
              class="flex shrink-0 items-center gap-4 rounded-t-md px-4 text-left transition-[height]"
              classList={{ "h-12": open() === b.key, "h-10 hover:h-11": open() !== b.key }}
              style={{ ...bookVars(b.own!.color), background: "var(--book)", color: "var(--on-book)", "font-family": "var(--font-book)", "box-shadow": "inset 6px 0 0 rgb(0 0 0 / .18), inset -6px 0 0 rgb(0 0 0 / .18)" }}
            >
              <span class="max-w-56 truncate text-base font-semibold">{b.name}</span>
              <span class="text-xs">{countOf(real(b).length)}</span>
            </button>
          )}
        </For>
      </div>
    </section>
  );
}

// ---- B: below the sheet

export function VariantB() {
  const [picked, setPicked] = createSignal("");
  const book = () => own().find((b) => b.key === picked()) ?? own()[0];
  return (
    <section aria-label="Homebrew books" class="relative border-t bg-background px-4 pt-8 pb-24 sm:px-8">
      {/* The sheet fills the window, so something has to say there's more under it. */}
      <Button size="xs" variant="outline" class="absolute! bottom-full left-1/2 mb-1 -translate-x-1/2 bg-popover! shadow-lg" onClick={(e) => e.currentTarget.parentElement!.scrollIntoView({ behavior: "smooth" })}><ChevronDown /> Homebrew books</Button>
      <div class="mx-auto grid max-w-[80rem] gap-8 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <Show when={book()} fallback={<None />}>
          <ul class="flex content-start gap-4 overflow-x-auto lg:sticky lg:top-6 lg:grid lg:self-start" aria-label="Books">
            <For each={own()}>
              {(b) => (
                <li class="w-36 shrink-0" style={bookVars(b.own!.color)}>
                  <button
                    type="button" aria-pressed={book() === b} onClick={() => setPicked(b.key)}
                    class="book-cover [--frame:18px] pt-6! pr-5! pb-6! pl-8! text-xs [&_strong]:text-sm!" classList={{ "opacity-55 hover:opacity-100": book() !== b }}
                  ><CoverText name={b.name} by={b.own!.by} /></button>
                </li>
              )}
            </For>
          </ul>
          <div style={bookVars(book()!.own!.color)}>
            <div class={`book-page ${book()!.own!.paper} rounded-lg p-8! shadow-lg`}>
              <h1>{book()!.name}</h1>
              <div class="mt-2"><Prose text={book()!.own!.about} /></div>
              <For each={book()!.own!.chapters}>
                {(ch) => <section class="mt-8"><h2 class="border-b pb-1 text-xl font-semibold" style={{ color: "var(--hue)", "border-color": "var(--rule)" }}>{ch.title}</h2><div class="columns"><For each={ch.entries}>{(e) => <Written entry={e} />}</For></div></section>}
              </For>
            </div>
          </div>
        </Show>
      </div>
    </section>
  );
}

// ---- C: look it up

export function VariantC() {
  const { c } = useSheet();
  const [open, setOpen] = createSignal(false);
  const [find, setFind] = createSignal("");
  const [kind, setKind] = createSignal<Kind | "">("");
  const [fits, setFits] = createSignal(true);
  const [at, setAt] = createSignal("");
  let input!: HTMLInputElement;

  const all = createMemo(() => own().flatMap((book) => real(book).map((entry) => ({ book, entry }))));
  /** A spell or subclass for another class isn't any use to them. */
  const suits = (e: Entry) => {
    const cls = e.kind === "spell" ? String(e.values.classes) : e.kind === "subclass" ? String(e.values.className) : "";
    return !fits() || !cls.trim() || cls.toLowerCase().includes(c.className.toLowerCase());
  };
  const pool = () => all().filter((x) => suits(x.entry));
  const kinds = () => ALL_KINDS.filter((k) => pool().some((x) => x.entry.kind === k));
  const shown = createMemo(() => pool().filter((x) => (!kind() || x.entry.kind === kind()) && `${x.entry.name} ${x.entry.text}`.toLowerCase().includes(find().trim().toLowerCase())));
  const current = () => shown().find((x) => x.entry.id === at()) ?? shown()[0];
  const step = (n: number) => {
    const list = shown(), i = list.findIndex((x) => x === current());
    if (list.length) setAt(list[(i + n + list.length) % list.length].entry.id);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") { setOpen(false); input.blur(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); step(e.key === "ArrowDown" ? 1 : -1); }
  };
  return (
    <section aria-label="Look up homebrew" class="relative z-10 shrink-0 border-t bg-card" onKeyDown={key}>
      <Show when={open()}>
        <div class="absolute right-4 bottom-full left-24 mb-2 grid h-[min(50vh,30rem)] grid-cols-[19rem_minmax(0,1fr)] overflow-hidden rounded-xl border bg-popover shadow-2xl">
          <ul class="overflow-y-auto border-r p-2">
            <For each={shown()} fallback={<li class="p-2 text-muted-foreground">Nothing matches.</li>}>
              {(x) => (
                <li>
                  <button type="button" class="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-muted" classList={{ "bg-accent": current() === x }} onClick={() => setAt(x.entry.id)}>
                    <span class="h-7 w-1.5 shrink-0 rounded-full" style={{ background: x.book.own!.color }} />
                    <span class="min-w-0"><span class="block truncate font-medium">{titleOf(x.entry)}</span><span class="block truncate text-xs text-muted-foreground">{KINDS[x.entry.kind].one}, {x.book.name}</span></span>
                  </button>
                </li>
              )}
            </For>
          </ul>
          <Show when={current()} keyed fallback={<div />}>
            {(x) => <div style={bookVars(x.book.own!.color)} class="min-h-0 overflow-hidden"><div class={`book-page ${x.book.own!.paper} h-full overflow-y-auto p-6!`}><Written entry={x.entry} /></div></div>}
          </Show>
        </div>
      </Show>
      <div class="flex min-h-14 flex-wrap items-center gap-2 py-2 pr-4 pl-24">
        <Show when={all().length} fallback={<None />}>
          <span class="relative w-64">
            <Search class="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
            <input ref={input} type="search" class="h-8 w-full rounded-md border border-input bg-background pr-2 pl-8" placeholder="Look up homebrew" aria-label="Look up homebrew" value={find()} onFocus={() => setOpen(true)} onInput={(e) => { setFind(e.currentTarget.value); setOpen(true); }} />
          </span>
          <For each={kinds()}>
            {(k) => <Button size="sm" variant={kind() === k && open() ? "secondary" : "ghost"} aria-pressed={kind() === k && open()} onClick={() => { const same = kind() === k && open(); setKind(same ? "" : k); setOpen(!same); }}>{KINDS[k].many} <span class="text-muted-foreground tabular-nums">{pool().filter((x) => x.entry.kind === k).length}</span></Button>}
          </For>
          <label class="ml-auto flex items-center gap-1.5 text-muted-foreground"><input type="checkbox" checked={fits()} onChange={(e) => setFits(e.currentTarget.checked)} /> Only what suits {c.name}</label>
          <Button size="icon" variant="ghost" aria-label={open() ? "Close" : "Open"} onClick={() => setOpen(!open())}><Show when={open()} fallback={<BookOpen />}><X /></Show></Button>
        </Show>
      </div>
    </section>
  );
}
