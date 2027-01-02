// A homebrew book being written: its entries, a form for the one that's picked, and a place to try it out.

import { For, Match, Show, Suspense, Switch, createMemo, createSignal, lazy, onCleanup, onMount } from "solid-js";
import ArrowDown from "lucide-solid/icons/arrow-down";
import ArrowLeft from "lucide-solid/icons/arrow-left";
import ArrowUp from "lucide-solid/icons/arrow-up";
import BookOpen from "lucide-solid/icons/book-open";
import CircleAlert from "lucide-solid/icons/circle-exclamation-point";
import CircleCheck from "lucide-solid/icons/circle-check";
import CircleX from "lucide-solid/icons/circle-x";
import Copy from "lucide-solid/icons/copy";
import FileText from "lucide-solid/icons/file-text";
import LoaderCircle from "lucide-solid/icons/loader-circle";
import LogOut from "lucide-solid/icons/log-out";
import Medal from "lucide-solid/icons/medal";
import Package from "lucide-solid/icons/package";
import PawPrint from "lucide-solid/icons/paw-print";
import Pencil from "lucide-solid/icons/pencil";
import Plus from "lucide-solid/icons/plus";
import Scale from "lucide-solid/icons/scale";
import Star from "lucide-solid/icons/star";
import Swords from "lucide-solid/icons/swords";
import Trash from "lucide-solid/icons/trash";
import Undo2 from "lucide-solid/icons/undo-2";
import Users from "lucide-solid/icons/users";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import { Button, Confirm, Field, Select, Text, Window } from "../../shared/ui/controls";
import { Glyph, type Icon } from "../../shared/ui/icon";
import { toast } from "../../shared/ui/toast";
import { createAsking, dockAssistant } from "../agent/asking";
import type { Edition } from "../characters/books";
import { BookPages, CoverText, bookVars, nameOf } from "./BookPages";
import { createEditor, setOpenEditor, type Editor } from "./editor";
import { EntryForm } from "./EntryForm";
import "./homebrew.css";
import { ALL_KINDS, COLORS, KINDS, entriesOf, newChapter, newEntry, problems, titleOf, type Draft, type Entry, type Kind, type Paper } from "./model";
import { TryPanel } from "./TryPanel";
import { Writing } from "./Writing";

/** Only loaded once it's asked for. */
const BookAssistant = lazy(() => import("../agent/BookAssistant").then((m) => ({ default: m.BookAssistant })));

const ICON: Record<Kind, Icon> = { text: FileText, rule: Scale, spell: WandSparkles, weapon: Swords, item: Package, feat: Medal, species: Users, subclass: Star, creature: PawPrint };
const ROW = "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted aria-[current=true]:bg-accent aria-[current=true]:text-accent-foreground aria-pressed:bg-accent aria-pressed:font-medium aria-pressed:text-accent-foreground";

export function Workshop(props: { draft: Draft; onLeave: () => void }) {
  const editor = createEditor(props.draft);
  const { book, status } = editor;
  const [reading, setReading] = createSignal(false);
  const [adding, setAdding] = createSignal(false);
  const [checking, setChecking] = createSignal(false);
  const [stuck, setStuck] = createSignal(false);
  const [kind, setKind] = createSignal<Kind | "">("");
  const [find, setFind] = createSignal("");
  const asking = createAsking(), assistant = dockAssistant(asking);
  const wrong = createMemo(() => problems(book.own));

  onMount(() => setOpenEditor(editor));
  onCleanup(() => setOpenEditor(null));
  const leave = async () => ((await editor.finish()) ? props.onLeave() : setStuck(true));

  const add = (k: Kind) => {
    setAdding(false);
    // So the new one is in the list.
    setKind("");
    setFind("");
    editor.add(newEntry(k));
    // Once the window that was open has given focus back.
    setTimeout(() => document.querySelector<HTMLElement>(k === "text" ? ".work textarea" : ".work [data-name]")?.focus());
  };
  const show = (id: string) => {
    setChecking(false);
    setReading(false);
    setKind("");
    setFind("");
    editor.pick({ entry: id });
  };
  /** Shows what the assistant added, unless that would take the writer away from what they're reading or typing in. */
  const added = (id: string) => void (!reading() && !document.activeElement?.closest(".work") && show(id));

  return (
    <>
    {/* Laid out by its own width, as the assistant takes some of the window's. */}
    <div class="@container flex h-full min-h-0 flex-col" classList={{ "lg:mr-[25rem]": asking.asking() }} style={bookVars(book.own.color)}>
      <header class="flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b bg-card px-4 py-2">
        <Button size="icon" variant="ghost" title="Your books" aria-label="Back to your books" onClick={leave}><ArrowLeft /></Button>
        <h1 class="min-w-0 truncate text-base font-semibold">{nameOf(book.name)}</h1>
        <span class="mr-auto flex items-center gap-1 text-xs text-muted-foreground" role="status">
          <Switch>
            <Match when={status() === "failed"}><span class="text-destructive" title={editor.error()}><CircleX class="mr-1 inline size-3.5" />Not saved, trying again</span></Match>
            <Match when={editor.dirty()}><LoaderCircle class="size-3.5" /> Saving</Match>
            <Match when={true}><CircleCheck class="size-3.5" /> Saved</Match>
          </Switch>
        </span>
        <Show when={wrong().length}><Button variant="ghost" onClick={() => setChecking(true)}><CircleAlert /> {wrong().length} to check</Button></Show>
        <Button ref={assistant.setButton} variant="ghost" aria-pressed={asking.asking()} class="aria-pressed:bg-accent aria-pressed:text-accent-foreground" title="Ask the assistant (Ctrl K)" onClick={assistant.toggle}><WandSparkles /> Ask</Button>
        <Button variant={reading() ? "default" : "outline"} onClick={() => setReading((r) => !r)}><Show when={reading()} fallback={<><BookOpen /> Read</>}><Pencil /> Edit</Show></Button>
      </header>

      <Show when={!reading()} fallback={<div class="min-h-0 flex-1"><BookPages book={book} /></div>}>
        <div class="workshop">
          <nav class="kinds grid content-start gap-0.5" aria-label="Kinds of entries">
            <Button class="mb-3" onClick={() => setAdding(true)}><Plus /> New entry</Button>
            <For each={["", ...ALL_KINDS] as const}>
              {(k) => <button type="button" class={ROW} aria-pressed={kind() === k} onClick={() => setKind(k)}><Glyph icon={k ? ICON[k] : BookOpen} /><span class="flex-1">{k ? KINDS[k].many : "Everything"}</span><span class="text-xs text-muted-foreground tabular-nums">{entriesOf(book.own).filter((e) => !k || e.kind === k).length}</span></button>}
            </For>
          </nav>
          <Entries editor={editor} kind={kind()} setKind={setKind} find={find()} setFind={setFind} bad={new Set(wrong().map((p) => p.id))} onAdd={() => setAdding(true)} />
          <Switch fallback={<div class="work"><div><AboutBook editor={editor} /></div><div><div class="book-cover max-w-64"><CoverText name={book.name} by={book.own.by} /></div></div></div>}>
            <Match when={editor.entry()} keyed>
              {(e) => (
                <div class="work">
                  <div><EntryForm editor={editor} entry={e} onAsk={() => asking.setAsking(true)} actions={<Actions editor={editor} entry={e} />} /></div>
                  <div><TryPanel entry={e} paper={book.own.paper} /></div>
                </div>
              )}
            </Match>
            <Match when={editor.chapter()}>{(c) => <div class="work"><div><ChapterForm editor={editor} id={c().id} title={c().title} onAdd={() => setAdding(true)} /></div><div><div class="book-cover max-w-64"><CoverText name={book.name} by={book.own.by} /></div></div></div>}</Match>
          </Switch>
        </div>
      </Show>

      <Show when={adding()}>
        <Window icon={Plus} title="New entry" onClose={() => setAdding(false)}>
          <ul class="grid gap-1 sm:grid-cols-2">
            <For each={ALL_KINDS}>{(k) => <li><button type="button" class="flex h-full w-full items-start gap-3 rounded-md p-2.5 text-left hover:bg-muted" onClick={() => add(k)}><Glyph icon={ICON[k]} class="mt-0.5 size-5 text-primary" /><span><span class="block font-medium">{KINDS[k].one}</span><span class="text-xs text-muted-foreground">{KINDS[k].about}</span></span></button></li>}</For>
          </ul>
        </Window>
      </Show>
      <Show when={checking()}>
        <Window icon={CircleAlert} title="Worth a look before you play" onClose={() => setChecking(false)}>
          <ul class="divide-y"><For each={wrong()}>{(p) => <li><button type="button" class="w-full py-2 text-left hover:text-primary" onClick={() => show(p.id)}><span class="block font-medium">{p.title}</span><span class="text-muted-foreground">{p.text}</span></button></li>}</For></ul>
        </Window>
      </Show>
      <Show when={stuck()}><Confirm title="Leave without saving?" text={editor.error()} action="Leave" icon={LogOut} onConfirm={props.onLeave} onClose={() => setStuck(false)} /></Show>
    </div>
    <Show when={assistant.asked()}><Suspense><BookAssistant editor={editor} asking={asking} onAdded={added} onClose={assistant.close} /></Suspense></Show>
    </>
  );
}

// ---- the list

function Entries(props: { editor: Editor; kind: Kind | ""; setKind: (k: Kind | "") => void; find: string; setFind: (t: string) => void; bad: Set<string>; onAdd: () => void }) {
  const { editor } = props;
  const narrowed = () => Boolean(props.kind || props.find.trim());
  const shown = (e: Entry) => (!props.kind || e.kind === props.kind) && `${e.name} ${e.text}`.toLowerCase().includes(props.find.trim().toLowerCase());
  const is = (what: "entry" | "chapter", id: string) => (what === "entry" ? editor.entry()?.id : editor.chapter()?.id) === id;
  const none = () => narrowed() && !entriesOf(editor.book.own).some(shown);
  return (
    <section class="list" aria-label="Entries">
      <div class="mb-3 grid gap-2">
        <div class="narrow"><Button class="w-full" onClick={props.onAdd}><Plus /> New entry</Button></div>
        <div class="narrow"><Select label="Show only" value={props.kind} onChange={(k) => props.setKind(k as Kind | "")} options={[["", "Everything"], ...ALL_KINDS.map((k): [string, string] => [k, KINDS[k].many])]} /></div>
        <Text type="search" placeholder="Find in this book" aria-label="Find in this book" value={props.find} onInput={(e) => props.setFind(e.currentTarget.value)} />
      </div>
      <button type="button" class={`${ROW} mb-2 font-medium`} aria-current={!editor.picked()} onClick={() => editor.pick(null)}><Glyph icon={BookOpen} /> About this book</button>
      <For each={editor.book.own.chapters}>
        {(c) => (
          <Show when={!narrowed() || c.entries.some(shown)}>
            <div class="mb-3">
              <button type="button" class={`${ROW} font-semibold`} aria-current={is("chapter", c.id)} onClick={() => editor.pick({ chapter: c.id })}><span class="min-w-0 flex-1 truncate">{c.title || "Untitled chapter"}</span></button>
              <ul>
                <For each={c.entries.filter(shown)}>
                  {(e) => (
                    <li>
                      <button type="button" class={ROW} aria-current={is("entry", e.id)} onClick={() => editor.pick({ entry: e.id })}>
                        <Glyph icon={ICON[e.kind]} /><span class="min-w-0 flex-1 truncate" classList={{ "text-muted-foreground": e.kind === "text" }}>{titleOf(e)}</span>
                        <Show when={props.bad.has(e.id)}><span title="Worth a look"><CircleAlert class="size-3.5 text-destructive" aria-label="Worth a look" /></span></Show>
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </Show>
        )}
      </For>
      <Show when={none()}><p class="px-2 py-3 text-muted-foreground">Nothing matches.</p></Show>
      <Show when={!narrowed()}><Button size="sm" variant="ghost" class="text-muted-foreground" onClick={() => { editor.addChapter(newChapter()); document.querySelector<HTMLElement>(".work input")?.focus(); }}><Plus /> Add a chapter</Button></Show>
    </section>
  );
}

// ---- what's done with the picked one

const undo = (text: string, back: () => void) => toast({ text, icon: Trash, action: { label: "Undo", icon: Undo2, run: back } });

function Actions(props: { editor: Editor; entry: Entry }) {
  const { editor } = props;
  const id = () => props.entry.id;
  const Move = (p: { by: 1 | -1; label: string; icon: Icon }) => <Button size="icon" variant="ghost" title={p.label} aria-label={p.label} disabled={!editor.canMove(id(), p.by)} onClick={() => editor.move(id(), p.by)}><Glyph icon={p.icon} class="" /></Button>;
  return (
    <>
      <Select class="w-44!" label="Chapter" value={editor.chapterOf(id())?.id ?? ""} onChange={(c) => editor.moveTo(id(), c)} options={editor.book.own.chapters.map((c) => [c.id, c.title || "Untitled chapter"])} />
      <div class="flex">
        <Move by={-1} label="Move up" icon={ArrowUp} /><Move by={1} label="Move down" icon={ArrowDown} />
        <Button size="icon" variant="ghost" title="Duplicate" aria-label="Duplicate" onClick={() => editor.add(newEntry(props.entry.kind, { ...props.entry, name: props.entry.name && `${props.entry.name} (copy)` }))}><Copy /></Button>
        <Button size="icon" variant="ghost" title="Delete" aria-label="Delete" onClick={() => { const name = titleOf(props.entry); undo(`${name} deleted`, editor.remove(id())); }}><Trash /></Button>
      </div>
    </>
  );
}

function ChapterForm(props: { editor: Editor; id: string; title: string; onAdd: () => void }) {
  const { editor } = props;
  const at = () => editor.book.own.chapters.findIndex((c) => c.id === props.id);
  const last = () => editor.book.own.chapters.length - 1;
  const remove = () => {
    const name = props.title || "Untitled chapter", n = editor.book.own.chapters[at()].entries.length;
    undo(`${name} deleted${n ? `, with ${n === 1 ? "its entry" : `its ${n} entries`}` : ""}`, editor.removeChapter(props.id));
  };
  return (
    <div class="grid content-start gap-4">
      <div class="flex items-center">
        <h2 class="mr-auto text-lg font-semibold">Chapter {at() + 1}</h2>
        <Button size="icon" variant="ghost" title="Move up" aria-label="Move up" disabled={at() === 0} onClick={() => editor.moveChapter(props.id, -1)}><ArrowUp /></Button>
        <Button size="icon" variant="ghost" title="Move down" aria-label="Move down" disabled={at() === last()} onClick={() => editor.moveChapter(props.id, 1)}><ArrowDown /></Button>
        <Button size="icon" variant="ghost" title={last() ? "Delete" : "A book keeps at least one chapter"} aria-label="Delete" disabled={!last()} onClick={remove}><Trash /></Button>
      </div>
      <Field label="Title">{(id) => <Text id={id} value={props.title} onInput={(e) => editor.edit((b) => void (b.own.chapters.find((c) => c.id === props.id)!.title = e.currentTarget.value))} />}</Field>
      <div><Button variant="outline" onClick={props.onAdd}><Plus /> Add an entry to it</Button></div>
    </div>
  );
}

function AboutBook(props: { editor: Editor }) {
  const { book, edit } = props.editor;
  return (
    <div class="grid content-start gap-4">
      <h2 class="text-lg font-semibold">About this book</h2>
      <Field label="Title">{(id) => <Text id={id} data-title value={book.name} onInput={(e) => edit((b) => void (b.name = e.currentTarget.value))} />}</Field>
      <Field label="By">{(id) => <Text id={id} value={book.own.by} onInput={(e) => edit((b) => void (b.own.by = e.currentTarget.value))} />}</Field>
      <Field label="What it's for">{(id) => <Writing id={id} value={book.own.about} onInput={(t) => edit((b) => void (b.own.about = t))} />}</Field>
      <div class="grid grid-cols-2 gap-4">
        <Field label="Rules it goes with">{(id) => <Select id={id} value={book.edition} options={[["2024", "2024"], ["2014", "2014"]]} onChange={(v) => edit((b) => void (b.edition = v as Edition))} />}</Field>
        <Field label="Paper">{(id) => <Select id={id} value={book.own.paper} options={[["plain", "Plain"], ["parchment", "Parchment"], ["night", "Night"]]} onChange={(v) => edit((b) => void (b.own.paper = v as Paper))} />}</Field>
      </div>
      <fieldset>
        <legend class="mb-1.5 font-medium">Colour</legend>
        <div class="flex flex-wrap items-center gap-2">
          <For each={COLORS}>{(c) => <button type="button" aria-label={`Colour ${c}`} aria-pressed={book.own.color === c} class="size-8 rounded-full border-2 border-background outline outline-border aria-pressed:outline-2 aria-pressed:outline-foreground" style={{ background: c }} onClick={() => edit((b) => void (b.own.color = c))} />}</For>
          <input type="color" aria-label="Another colour" title="Another colour" class="h-8 w-10" value={book.own.color} onInput={(e) => edit((b) => void (b.own.color = e.currentTarget.value))} />
        </div>
      </fieldset>
    </div>
  );
}
