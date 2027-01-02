// The player's own books, under the characters on the first screen, and the way into writing them.

import { For, Show, createSignal, onMount } from "solid-js";
import BookOpen from "lucide-solid/icons/book-open";
import Copy from "lucide-solid/icons/copy";
import Download from "lucide-solid/icons/download";
import Plus from "lucide-solid/icons/plus";
import RefreshCw from "lucide-solid/icons/refresh-cw";
import Trash from "lucide-solid/icons/trash";
import Undo2 from "lucide-solid/icons/undo-2";
import Upload from "lucide-solid/icons/upload";
import { Button, Window } from "../../shared/ui/controls";
import { attempt, message, toast } from "../../shared/ui/toast";
import { exportFile } from "../characters/api";
import { books, loadBooks, removeBook, saveBook, type Book } from "../characters/books";
import { newId } from "../characters/starters";
import { CoverText, bookVars, countOf } from "./BookPages";
import "./homebrew.css";
import { COLORS, entriesOf, newDraft, readDraft, toBook, type Draft } from "./model";

export function Homebrew(props: { onOpen: (d: Draft) => void }) {
  const [error, setError] = createSignal("");
  const [ready, setReady] = createSignal(false);
  /** One from a file that's here already. */
  const [known, setKnown] = createSignal<Draft | null>(null);
  let file!: HTMLInputElement;
  const own = () => books().filter((b) => b.own);

  const load = async () => {
    setError("");
    try {
      await loadBooks();
      setReady(true);
    } catch (e) {
      setError(message(e));
    }
  };
  onMount(load);

  const start = () => props.onOpen(newDraft(COLORS[own().length % COLORS.length]));
  const open = (b: Book) => attempt(async () => props.onOpen(readDraft(structuredClone(b))));
  const copied = (d: Draft, name: string): Draft => ({ ...d, key: `own:${newId()}`, name });
  const duplicate = (b: Book) => attempt(() => saveBook(toBook(copied(readDraft(structuredClone(b)), `${b.name} (copy)`))));
  const exportOne = (b: Book) => attempt(async () => (await exportFile(JSON.stringify({ key: b.key, name: b.name, edition: b.edition, own: b.own }))) && toast({ text: `${b.name} exported` }));
  const remove = async (b: Book) => {
    if (await attempt(() => removeBook(b.key))) toast({ text: `${b.name} deleted`, icon: Trash, action: { label: "Undo", icon: Undo2, run: () => void attempt(() => saveBook(b)) } });
  };
  const keep = (d: Draft) => attempt(async () => {
    setKnown(null);
    const b = toBook(d);
    await saveBook(b);
    toast({ text: `${b.name} added` });
  });
  const importFile = (f: File) => attempt(async () => {
    let raw: unknown;
    try {
      raw = JSON.parse(await f.text());
    } catch {
      // readDraft says what's wrong with it
    }
    let d: Draft;
    try {
      d = readDraft(raw);
    } catch (e) {
      throw new Error(`${f.name}: ${message(e)}`);
    }
    if (books().some((b) => b.key === d.key)) setKnown(d);
    else await keep(d);
  });

  return (
    <section aria-label="Homebrew" class="grid gap-6 pt-4">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="mr-auto flex items-center gap-2 text-2xl font-semibold tracking-tight"><BookOpen class="size-6 text-primary" /> Homebrew</h2>
        <Button variant="outline" disabled={!ready()} onClick={() => file.click()}><Upload /> Import book</Button>
        <Button variant="outline" disabled={!ready()} onClick={start}><Plus /> New book</Button>
        <input ref={file} type="file" accept=".json,application/json" class="hidden" aria-label="Import a homebrew book" onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) void importFile(f); }} />
      </div>
      <Show when={!error()} fallback={<div role="alert" class="grid justify-items-start gap-3 text-destructive"><p>Your books couldn't be opened: {error()}</p><Button variant="outline" onClick={load}><RefreshCw /> Try again</Button></div>}>
        <Show when={ready()}>
          <Show
            when={own().length}
            fallback={
              <div class="grid justify-items-center gap-4 rounded-xl border border-dashed p-10 text-center">
                <BookOpen class="size-8 text-muted-foreground" />
                <p class="max-w-prose text-muted-foreground">No books yet. Write house rules, spells, gear and creatures of your own. Apart from creatures and plain writing, they're under Rules too, and can be added to your characters.</p>
                <Button variant="outline" onClick={start}><Plus /> Start a book</Button>
              </div>
            }
          >
            <ul class="flex flex-wrap gap-6">
              <For each={own()}>
                {(b) => (
                  <li class="w-44" style={bookVars(b.own!.color)}>
                    <button type="button" class="book-cover small" onClick={() => open(b)}><CoverText name={b.name} by={b.own!.by} /></button>
                    <div class="mt-1 flex items-center">
                      <span class="mr-auto text-xs text-muted-foreground">{countOf(entriesOf(b.own!).filter((e) => e.kind !== "text").length)}</span>
                      <Button size="icon" variant="ghost" class="text-muted-foreground" title="Duplicate" aria-label={`Duplicate ${b.name}`} onClick={() => duplicate(b)}><Copy /></Button>
                      <Button size="icon" variant="ghost" class="text-muted-foreground" title="Export" aria-label={`Export ${b.name}`} onClick={() => exportOne(b)}><Download /></Button>
                      <Button size="icon" variant="ghost" class="text-muted-foreground" title="Delete" aria-label={`Delete ${b.name}`} onClick={() => remove(b)}><Trash /></Button>
                    </div>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </Show>
      </Show>
      <Show when={known()} keyed>
        {(d) => (
          <Window icon={BookOpen} title={`You already have ${d.name || "this book"}`} onClose={() => setKnown(null)} footer={<><Button variant="outline" onClick={() => void keep(copied(d, `${d.name} (copy)`))}><Copy /> Keep both</Button><Button onClick={() => void keep(d)}><RefreshCw /> Replace mine</Button></>}>
            <p>Replacing it loses any changes you made to yours.</p>
          </Window>
        )}
      </Show>
    </section>
  );
}
