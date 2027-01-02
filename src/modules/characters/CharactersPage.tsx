// The first screen: every saved character and homebrew book, and the way into them.

import { For, Match, Show, Switch, createResource, createSignal } from "solid-js";
import BookOpen from "lucide-solid/icons/book-open";
import Copy from "lucide-solid/icons/copy";
import Download from "lucide-solid/icons/download";
import Plus from "lucide-solid/icons/plus";
import Trash from "lucide-solid/icons/trash";
import Undo2 from "lucide-solid/icons/undo-2";
import Upload from "lucide-solid/icons/upload";
import CircleX from "lucide-solid/icons/circle-x";
import Clock from "lucide-solid/icons/clock";
import Heart from "lucide-solid/icons/heart";
import Monitor from "lucide-solid/icons/monitor";
import Moon from "lucide-solid/icons/moon";
import RefreshCw from "lucide-solid/icons/refresh-cw";
import Sun from "lucide-solid/icons/sun";
import UserPlus from "lucide-solid/icons/user-plus";
import Users from "lucide-solid/icons/users";
import { when } from "../../shared/text/when";
import { setTheme, theme, type Theme } from "../../shared/theme";
import { Button, Segments } from "../../shared/ui/controls";
import { attempt, clearToast, message, toast } from "../../shared/ui/toast";
import { Homebrew } from "../homebrew/HomebrewPage";
import type { Draft } from "../homebrew/model";
import { Workshop } from "../homebrew/Workshop";
import * as api from "./api";
import { Mark, about } from "./bits";
import { CharacterEditor } from "./CharacterEditor";
import { complete } from "./complete";
import { RulesPanel } from "./LibraryPanel";
import { colorOf } from "./look";
import { pack, packAll, sheetsIn, unpack } from "./media";
import { SheetPage } from "./SheetPage";
import { blank, kezia } from "./starters";
import type { Character, CharacterRecord, CharacterSummary } from "./types";

/** The list, or the sheet or homebrew book picked from it. */
export function Characters() {
  const [record, setRecord] = createSignal<CharacterRecord | null>(null);
  const [draft, setDraft] = createSignal<Draft | null>(null);
  // Keyed: each record and book gets a page of its own.
  return (
    <Switch fallback={<List onOpen={setRecord} onBook={setDraft} />}>
      <Match when={record()} keyed>{(r) => <SheetPage record={r} onRecord={setRecord} onLeave={() => setRecord(null)} />}</Match>
      <Match when={draft()} keyed>{(d) => <Workshop draft={d} onLeave={() => setDraft(null)} />}</Match>
    </Switch>
  );
}

function List(props: { onOpen: (r: CharacterRecord) => void; onBook: (d: Draft) => void }) {
  const [error, setError] = createSignal("");
  const [all, { refetch }] = createResource(async () => {
    try {
      const [kept, deleted] = await Promise.all([api.list(false), api.list(true)]);
      setError("");
      return { kept, deleted };
    } catch (e) {
      setError(message(e));
    }
  });
  const [creating, setCreating] = createSignal(false);
  const [reading, setReading] = createSignal(false);
  let file!: HTMLInputElement;

  const open = (id: number) => attempt(async () => props.onOpen(await api.read(id)));
  const add = (c: Character) => attempt(async () => props.onOpen(await api.read(await api.create(c))));
  const change = (run: () => Promise<unknown>) => attempt(async () => { await run(); await refetch(); });
  const duplicate = (c: CharacterSummary) => change(async () => {
    const full = complete((await api.read(c.id)).data);
    await api.create({ ...full, name: `${full.name} (copy)` });
  });
  /** The saved sheet, with anything an older version didn't save. */
  const saved = async (id: number) => JSON.stringify(complete((await api.read(id)).data));
  const exportOne = (c: CharacterSummary) => attempt(async () => (await api.exportFile(await pack(await saved(c.id)))) && toast({ text: `${c.name} exported` }));
  const exportAll = (list: CharacterSummary[]) => attempt(async () => {
    const sheets: string[] = [];
    for (const c of list) sheets.push(await saved(c.id));
    if (await api.exportFile(await packAll(sheets))) toast({ text: list.length === 1 ? `${list[0].name} exported` : `${list.length} characters exported` });
  });
  /** Adds what's in the files as new characters; one on its own is opened. */
  const importFiles = (files: File[]) => attempt(async () => {
    const sheets: string[] = [];
    for (const f of files) {
      try {
        sheets.push(...sheetsIn(await f.text()));
      } catch (e) {
        throw new Error(`${f.name}: ${message(e)}`);
      }
    }
    const ids: number[] = [];
    try {
      for (const s of sheets) ids.push(await api.create(await unpack(s)));
    } finally {
      if (ids.length) await refetch();
    }
    if (ids.length === 1) props.onOpen(await api.read(ids[0]));
    else toast({ text: `${ids.length} characters imported` });
  });
  const undelete = (c: CharacterSummary) => {
    clearToast();
    return change(() => api.undelete(c.id));
  };
  const remove = async (c: CharacterSummary) => {
    if (await change(() => api.remove(c.id))) toast({ text: `${c.name} deleted`, icon: Trash, action: { label: "Undo", icon: Undo2, run: () => void undelete(c) } });
  };

  return (
    <div class="grid w-full gap-6 px-6 py-6">
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="mr-auto flex items-center gap-2 text-2xl font-semibold tracking-tight"><Users class="size-6 text-primary" /> Characters</h1>
        <Segments label="Theme" value={theme()} onChange={(t) => setTheme(t as Theme)} options={[["light", "Light", undefined, Sun], ["dark", "Dark", undefined, Moon], ["system", "System", undefined, Monitor]]} />
        <Button variant="outline" onClick={() => setReading(true)}><BookOpen /> Rules</Button>
        <Button variant="outline" onClick={() => file.click()}><Upload /> Import</Button>
        <Button variant="outline" disabled={!all()?.kept.length} onClick={() => exportAll(all()!.kept)}><Download /> Export all</Button>
        <Button onClick={() => setCreating(true)}><Plus /> New character</Button>
        <input
          ref={file} type="file" multiple accept=".json,application/json" class="hidden" aria-label="Import character files"
          onChange={async (e) => {
            const input = e.currentTarget;
            const picked = [...(input.files ?? [])];
            input.value = "";
            if (picked.length) await importFiles(picked);
          }}
        />
      </div>

      <Show when={!error()} fallback={<div class="grid justify-items-start gap-3 text-destructive" role="alert"><p><CircleX class="mr-1.5 inline size-4" />Your characters couldn't be opened: {error()}</p><Button variant="outline" onClick={() => refetch()}><RefreshCw /> Try again</Button></div>}>
        <Show when={all()}>
          {(all) => (
            <>
              <Show
                when={all().kept.length}
                fallback={
                  <div class="grid justify-items-center gap-4 rounded-xl border border-dashed p-10 text-center">
                    <Users class="size-8 text-muted-foreground" />
                    <p class="text-muted-foreground">No characters yet. Make one, or open the example to look around.</p>
                    <Button variant="outline" onClick={() => add(kezia())}><UserPlus /> Add Kezia, the example</Button>
                  </div>
                }
              >
                <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(20rem,100%),1fr))] gap-3">
                  <For each={all().kept}>
                    {(c) => (
                      <li class="relative flex items-center gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:bg-muted/50">
                        <Mark name={c.name} color={colorOf(c.color)} token={c.token} class="size-14 rounded-lg text-lg" />
                        <div class="min-w-0 flex-1">
                          <button class="block max-w-full truncate text-left font-semibold after:absolute after:inset-0 after:rounded-xl" onClick={() => open(c.id)}>{c.name}</button>
                          <p class="truncate text-muted-foreground">{about(c)}</p>
                          <p class="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                            <span class="flex items-center gap-1"><Heart class="size-3" /> {c.hp} of {c.maxHp} hit points</span>
                            <span class="flex items-center gap-1"><Clock class="size-3" /> Saved {when(c.updatedAt)}</span>
                          </p>
                        </div>
                        <div class="relative z-1 grid">
                          <Button size="icon" variant="ghost" class="text-muted-foreground" title="Duplicate" aria-label={`Duplicate ${c.name}`} onClick={() => duplicate(c)}><Copy /></Button>
                          <Button size="icon" variant="ghost" class="text-muted-foreground" title="Export" aria-label={`Export ${c.name}`} onClick={() => exportOne(c)}><Download /></Button>
                          <Button size="icon" variant="ghost" class="text-muted-foreground" title="Delete" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}><Trash /></Button>
                        </div>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
              <Show when={all().deleted.length}>
                <section class="grid gap-2">
                  <h2 class="flex items-center gap-1.5 font-medium text-muted-foreground"><Trash class="size-4" /> Deleted</h2>
                  <ul class="divide-y rounded-xl border">
                    <For each={all().deleted}>
                      {(c) => (
                        <li class="flex items-center gap-3 px-4 py-2">
                          <span class="min-w-0 flex-1 truncate">{c.name} <span class="text-muted-foreground">level {c.level}</span></span>
                          <Button size="sm" variant="ghost" aria-label={`Restore ${c.name}`} onClick={() => undelete(c)}><Undo2 /> Restore</Button>
                        </li>
                      )}
                    </For>
                  </ul>
                </section>
              </Show>
            </>
          )}
        </Show>
      </Show>
      <Homebrew onOpen={props.onBook} />
      <Show when={reading()}><RulesPanel onClose={() => setReading(false)} /></Show>
      <Show when={creating()}><CharacterEditor character={blank()} title="New character" onSave={add} onClose={() => setCreating(false)} /></Show>
    </div>
  );
}
