// The Journal: a character's backstory in chapters and a diary of their sessions, with questions to
// answer when there's nothing to write yet.

import { For, Show, createMemo, createSignal, onMount } from "solid-js";
import ArrowDown from "lucide-solid/icons/arrow-down";
import ArrowUp from "lucide-solid/icons/arrow-up";
import BookOpen from "lucide-solid/icons/book-open";
import Drama from "lucide-solid/icons/drama";
import Lightbulb from "lucide-solid/icons/lightbulb";
import NotebookPen from "lucide-solid/icons/notebook-pen";
import Pencil from "lucide-solid/icons/pencil";
import Plus from "lucide-solid/icons/plus";
import RefreshCw from "lucide-solid/icons/refresh-cw";
import Share from "lucide-solid/icons/share";
import Trash from "lucide-solid/icons/trash";
import Users from "lucide-solid/icons/users";
import { Button, Confirm, Select } from "../../shared/ui/controls";
import { Heading, Inline } from "./bits";
import { useSheet } from "./sheet";
import { newId } from "./starters";
import { CORE, QUESTIONS, READERS, feeling, movePage, named, neighbour, nextSession } from "./story";
import type { Page } from "./types";

const KINDS = [
  { kind: "story", title: "Backstory", icon: BookOpen, add: "Add a chapter", none: "Where does their story start?" },
  { kind: "diary", title: "Diary", icon: NotebookPen, add: "Add a session", none: "What happened, as they'd tell it." },
] as const;

export function Journal() {
  const { c, edit, page: picked, setPage, setOver } = useSheet();
  const [question, setQuestion] = createSignal(Math.floor(Math.random() * QUESTIONS.length));
  /** The page just added, whose title gets the focus. */
  const [fresh, setFresh] = createSignal("");
  const page = createMemo(() => c.story.pages.find((p) => p.id === picked()) ?? c.story.pages[0]);
  const people = createMemo(() => named(c.story.people, page() ? `${page().title}\n${page().text}` : ""));
  let body: HTMLTextAreaElement | undefined;

  function add(kind: Page["kind"], text = "") {
    const id = newId();
    setFresh(text ? "" : id);
    edit((c) => void c.story.pages.push({ id, kind, title: "", when: kind === "diary" ? nextSession(c.story.pages) : "", see: "me", text }));
    setPage(id);
  }

  function answer() {
    const ask = `${QUESTIONS[question()]}\n`;
    const own = page();
    if (own) edit((c) => { const p = c.story.pages.find((p) => p.id === own.id)!; p.text = `${p.text.trimEnd()}${p.text.trim() ? "\n\n" : ""}${ask}`; });
    else add("story", ask);
    body?.focus();
    body?.setSelectionRange(body.value.length, body.value.length);
    body?.scrollIntoView({ block: "end" });
  }

  return (
    <div class="grid min-h-0 flex-1 gap-3 px-4 py-3 @5xl:grid-cols-[clamp(13rem,18cqw,17rem)_minmax(0,1fr)_clamp(14rem,20cqw,19rem)]">
      <nav class="frame flex min-h-0 flex-col p-2" aria-label="Pages">
        <div class="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          <For each={KINDS}>
            {(k) => (
              <>
                <Heading icon={k.icon} title={k.title} />
                <ul class="py-1">
                  <For each={c.story.pages.filter((p) => p.kind === k.kind)} fallback={<li class="py-1 text-muted-foreground">{k.none}</li>}>
                    {(p) => (
                      <li>
                        <button class="block w-full rounded-md px-2 py-1.5 text-left hover:bg-muted aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground" aria-current={p.id === page()?.id ? "page" : undefined} onClick={() => setPage(p.id)}>
                          <span class="block font-medium break-words">{p.title.trim() || "Untitled"}</span>
                          <span class="block text-xs text-muted-foreground">{p.when}</span>
                        </button>
                      </li>
                    )}
                  </For>
                </ul>
                <Button size="sm" variant="ghost" onClick={() => add(k.kind)}><Plus /> {k.add}</Button>
              </>
            )}
          </For>
        </div>
        <div class="px-3 pb-2"><Button size="sm" variant="outline" class="w-full" onClick={() => setOver({ kind: "share" })}><Share /> Share story</Button></div>
      </nav>

      <article class="frame flex min-h-80 min-w-0 flex-col p-2">
        <div class="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <Show when={page()} keyed fallback={<Start onAdd={() => add("story")} />}>
            {(p) => <PageEditor page={p} fresh={fresh() === p.id} bodyRef={(el) => (body = el)} />}
          </Show>
        </div>
      </article>

      <aside class="frame flex min-h-0 flex-col p-2">
        <div class="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          <section class="mt-3 rounded-lg bg-accent p-3 text-accent-foreground">
            <h2 class="flex items-center gap-1.5 font-semibold"><Lightbulb class="size-4" /> Stuck? Answer this</h2>
            <p class="my-2 font-prose text-base">{QUESTIONS[question()]}</p>
            <div class="flex flex-wrap gap-1.5">
              <Button size="sm" onClick={answer}><Pencil /> Answer here</Button>
              <Button size="sm" variant="ghost" onClick={() => setQuestion((q) => (q + 1) % QUESTIONS.length)}><RefreshCw /> Another</Button>
            </div>
          </section>
          <Heading icon={Users} title="Mentioned"><Button size="xs" variant="ghost" onClick={() => setOver({ kind: "person" })}><Plus /> Add person</Button></Heading>
          <ul class="divide-y">
            <For each={people()} fallback={<li class="py-2 text-muted-foreground">{c.story.people.length ? "Name someone they know, and that person appears here." : "Add the people they know. Each one appears here when a page names them."}</li>}>
              {(p) => (
                <li>
                  <button class="block w-full rounded-md py-2 text-left hover:bg-muted" aria-label={`Edit ${p.name}`} onClick={() => setOver({ kind: "person", id: p.id })}>
                    <span class="block font-medium">{p.name}</span>
                    <span class="block text-xs text-muted-foreground">{[p.role, feeling(p.mine)].filter(Boolean).join(", ")}</span>
                  </button>
                </li>
              )}
            </For>
          </ul>
          <Heading icon={Drama} title="In short" />
          <For each={CORE}>
            {([key, label, ask]) => <div class="pt-2"><p class="text-xs text-muted-foreground">{label}</p><Inline label={label} placeholder={ask} value={c.story[key]} onInput={(v) => edit((c) => void (c.story[key] = v))} /></div>}
          </For>
        </div>
      </aside>
    </div>
  );
}

const Start = (props: { onAdd: () => void }) => (
  <div class="mx-auto max-w-[62ch] py-8 font-prose text-lg">
    <p class="text-2xl font-semibold">Nothing written yet</p>
    <p class="mt-2 mb-4 text-muted-foreground">Start anywhere. One sentence is enough, and the questions beside this page can help.</p>
    <Button class="font-sans text-sm" onClick={props.onAdd}><Plus /> Write the first chapter</Button>
  </div>
);

function PageEditor(props: { page: Page; fresh: boolean; bodyRef: (el: HTMLTextAreaElement) => void }) {
  const { c, edit } = useSheet();
  const { id } = props.page;
  const [removing, setRemoving] = createSignal(false);
  const change = (run: (p: Page) => void) => edit((c) => run(c.story.pages.find((p) => p.id === id)!));
  let title!: HTMLTextAreaElement;
  onMount(() => props.fresh && title.focus());

  return (
    <div class="mx-auto max-w-[62ch]">
      <Inline ref={(el) => (title = el)} line label="Title" placeholder="Untitled" class="font-prose text-3xl leading-tight font-semibold" value={props.page.title} onInput={(v) => change((p) => (p.title = v))} />
      <div class="mt-1 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
        <div class="min-w-32 flex-1"><Inline line label="When" placeholder="When was this?" value={props.page.when} onInput={(v) => change((p) => (p.when = v))} /></div>
        <label class="flex items-center gap-2">Who can read it <Select label="Who can read it" class="h-8! w-36! text-foreground" value={props.page.see} options={READERS} onChange={(v) => change((p) => (p.see = v as Page["see"]))} /></label>
        <span class="flex">
          <Button size="icon" variant="ghost" aria-label="Move page up" title="Move up" disabled={!neighbour(c.story.pages, id, -1)} onClick={() => edit((c) => movePage(c.story, id, -1))}><ArrowUp /></Button>
          <Button size="icon" variant="ghost" aria-label="Move page down" title="Move down" disabled={!neighbour(c.story.pages, id, 1)} onClick={() => edit((c) => movePage(c.story, id, 1))}><ArrowDown /></Button>
          <Button size="icon" variant="ghost" aria-label="Delete page" title="Delete" onClick={() => setRemoving(true)}><Trash /></Button>
        </span>
      </div>
      <Inline ref={props.bodyRef} label="Page text" placeholder={props.page.kind === "diary" ? "What happened, the way they'd tell it?" : "Start anywhere. One sentence is enough."} class="min-h-60 font-prose text-lg leading-relaxed" value={props.page.text} onInput={(v) => change((p) => (p.text = v))} />
      <Show when={removing()}>
        <Confirm title="Delete this page?" text={`“${props.page.title.trim() || "Untitled"}” will be gone from the journal.`} action="Delete" icon={Trash} onClose={() => setRemoving(false)} onConfirm={() => edit((c) => void (c.story.pages = c.story.pages.filter((p) => p.id !== id)))} />
      </Show>
    </div>
  );
}
