// The player's own books, and the way into writing them.

import { For, Show, createSignal, onMount } from "solid-js";
import ArrowLeft from "lucide-solid/icons/arrow-left";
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
import { Workshop } from "./Workshop";

export function Homebrew(props: { onLeave: () => void }) {
  const [draft, setDraft] = createSignal<Draft | null>(null);
  return <Show when={draft()} keyed fallback={<Shelf onOpen={setDraft} onLeave={props.onLeave} />}>{(d) => <Workshop draft={d} onLeave={() => setDraft(null)} />}</Show>;
}

function Shelf(props: { onOpen: (d: Draft) => void; onLeave: () => void }) {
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
    <div class="grid w-full gap-6 px-6 py-6">
      <div class="flex flex-wrap items-center gap-2">
        <Button size="icon" variant="ghost" title="Characters" aria-label="Back to characters" onClick={props.onLeave}><ArrowLeft /></Button>
        <h1 class="mr-auto flex items-center gap-2 text-2xl font-semibold tracking-tight"><BookOpen class="size-6 text-primary" /> Homebrew</h1>
        <Button variant="outline" disabled={!ready()} onClick={() => file.click()}><Upload /> Import</Button>
        <Button disabled={!ready()} onClick={start}><Plus /> New book</Button>
        <input ref={file} type="file" accept=".json,application/json" class="hidden" aria-label="Import a homebrew book" onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) void importFile(f); }} />
      </div>
      <p class="max-w-prose text-muted-foreground">Books of your own, with house rules, spells, gear and creatures. Apart from creatures and plain writing, what you put in them is under Rules too, and can be added to your characters. Export one to share it with your table.</p>
      <Show when={!error()} fallback={<div role="alert" class="grid justify-items-start gap-3 text-destructive"><p>Your books couldn't be opened: {error()}</p><Button variant="outline" onClick={load}><RefreshCw /> Try again</Button></div>}>
        <Show when={ready()}>
          <ul class="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-6">
            <For each={own()}>
              {(b) => (
                <li class="max-w-64" style={bookVars(b.own!.color)}>
                  <button type="button" class="book-cover" onClick={() => open(b)}><CoverText name={b.name} by={b.own!.by} /></button>
                  <div class="mt-2 flex items-center">
                    <span class="mr-auto text-muted-foreground">{countOf(entriesOf(b.own!).filter((e) => e.kind !== "text").length)}</span>
                    <Button size="icon" variant="ghost" class="text-muted-foreground" title="Duplicate" aria-label={`Duplicate ${b.name}`} onClick={() => duplicate(b)}><Copy /></Button>
                    <Button size="icon" variant="ghost" class="text-muted-foreground" title="Export" aria-label={`Export ${b.name}`} onClick={() => exportOne(b)}><Download /></Button>
                    <Button size="icon" variant="ghost" class="text-muted-foreground" title="Delete" aria-label={`Delete ${b.name}`} onClick={() => remove(b)}><Trash /></Button>
                  </div>
                </li>
              )}
            </For>
            <li class="max-w-64"><button type="button" class="grid aspect-3/4 w-full place-content-center justify-items-center gap-2 rounded-lg border-2 border-dashed text-muted-foreground hover:border-primary hover:text-foreground" onClick={start}><Plus class="size-6" /> Start a new book</button></li>
          </ul>
        </Show>
      </Show>
      <Show when={known()} keyed>
        {(d) => (
          <Window icon={BookOpen} title={`You already have ${d.name || "this book"}`} onClose={() => setKnown(null)} footer={<><Button variant="outline" onClick={() => void keep(copied(d, `${d.name} (copy)`))}><Copy /> Keep both</Button><Button onClick={() => void keep(d)}><RefreshCw /> Replace mine</Button></>}>
            <p>Replacing it loses any changes you made to yours.</p>
          </Window>
        )}
      </Show>
    </div>
  );
}
