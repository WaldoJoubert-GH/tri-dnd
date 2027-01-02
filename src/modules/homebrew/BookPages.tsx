// The finished book: its cover, contents, chapters and credits. Read on screen, and printed from there.

import { For, Show, createSignal, type JSX } from "solid-js";
import Download from "lucide-solid/icons/download";
import { Button } from "../../shared/ui/controls";
import { onColor } from "../../shared/ui/color";
import { attempt, toast } from "../../shared/ui/toast";
import { frameVars } from "../characters/frames";
import { printPages } from "../characters/print";
import { EntryView, Named, Prose } from "./EntryView";
import "./homebrew.css";
import { entriesOf, type Draft } from "./model";

/** What the book's look goes by; set around its cover and pages. */
export const bookVars = (color: string): JSX.CSSProperties => ({ "--book": color, "--on-book": onColor(color), ...frameVars("soft") });
export const nameOf = (name: string) => name.trim() || "Untitled book";
export const countOf = (n: number) => `${n} ${n === 1 ? "entry" : "entries"}`;

/** What's on the cover. */
export const CoverText = (props: { name: string; by: string }) => <><strong>{nameOf(props.name)}</strong><span>{props.by}</span></>;

export function BookPages(props: { book: Draft }) {
  const [busy, setBusy] = createSignal(false);
  const own = () => props.book.own;
  const credits = () => [...new Set(entriesOf(own()).map((e) => e.credit).filter(Boolean))];
  const written = () => own().chapters.map((c) => ({ ...c, entries: c.entries.filter((e) => e.kind !== "text" || e.text.trim()) })).filter((c) => c.title || c.entries.length);
  let pages!: HTMLDivElement;

  const save = async () => {
    setBusy(true);
    await attempt(async () => (await printPages(pages, nameOf(props.book.name))) && toast({ text: `${nameOf(props.book.name)} saved as a PDF` }));
    setBusy(false);
  };
  return (
    <div class="h-full overflow-y-auto bg-muted px-4 py-6">
      <div class="mx-auto mb-4 flex max-w-[56rem] justify-end"><Button variant="outline" disabled={busy()} onClick={save}><Download /> {busy() ? "Saving" : "Save as PDF"}</Button></div>
      <div ref={pages} class="book-pages" style={bookVars(own().color)}>
        <div class="book-cover"><CoverText name={props.book.name} by={own().by} /></div>
        <section class={`book-page ${own().paper}`}>
          <h1><Named text={nameOf(props.book.name)} /></h1>
          <Prose text={own().about} />
          <ol class="toc"><For each={written()}>{(c) => <li><span><Named text={c.title || "Untitled chapter"} /></span><span>{countOf(c.entries.filter((e) => e.kind !== "text").length)}</span></li>}</For></ol>
          <Show when={credits().length}><p class="credits">Includes material from {credits().join("; ")}. Parts of it may have been changed.</p></Show>
        </section>
        <For each={written()}>
          {(c) => (
            <section class={`book-page ${own().paper}`}>
              <h1><Named text={c.title || "Untitled chapter"} /></h1>
              <div class="columns"><For each={c.entries} fallback={<p class="blank">Nothing in this chapter yet.</p>}>{(e) => <div><EntryView entry={e} /></div>}</For></div>
            </section>
          )}
        </For>
      </div>
    </div>
  );
}
