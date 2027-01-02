// The form an entry is written in.

import { For, Match, Show, Switch, createMemo, createSignal, type JSX } from "solid-js";
import BookOpen from "lucide-solid/icons/book-open";
import Plus from "lucide-solid/icons/plus";
import Trash from "lucide-solid/icons/trash";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import { Button, Field, Num, Select, Text, Window } from "../../shared/ui/controls";
import { parseDice } from "../characters/rules";
import { ByLevel } from "../characters/ByLevel";
import { books, freeRules } from "../characters/books";
import { sources, type Source } from "./copy";
import type { Editor } from "./editor";
import { KINDS, entriesOf, newRow, type Entry, type FieldDef, type Row } from "./model";
import { parts, suggestions } from "./suggest";
import { Writing } from "./Writing";

// ---- starting from something that's already there

function CopyPanel(props: { entry: Entry; onPick: (s: Source) => void; onClose: () => void }) {
  const [find, setFind] = createSignal("");
  const all = sources(props.entry.kind, freeRules, books());
  const shown = () => all.filter((s) => s.name.toLowerCase().includes(find().trim().toLowerCase()));
  return (
    <Window side icon={BookOpen} title={`Start from a ${KINDS[props.entry.kind].one.toLowerCase()}`} about="A copy to change as you like. The original stays as it is." onClose={props.onClose}>
      <div class="sticky -top-4 z-1 -mx-4 -mt-4 border-b bg-popover p-4"><Text type="search" placeholder="Find by name" aria-label="Find by name" value={find()} onInput={(e) => setFind(e.currentTarget.value)} /></div>
      <ul class="divide-y">
        <For each={shown().slice(0, 200)} fallback={<li class="py-4 text-muted-foreground">Nothing matches.</li>}>
          {(s) => <li><button type="button" class="w-full py-2 text-left hover:text-primary" onClick={() => props.onPick(s)}><span class="font-medium">{s.name}</span> <span class="text-xs text-muted-foreground">{s.from}</span></button></li>}
        </For>
      </ul>
      <Show when={shown().length > 200}><p class="pt-3 text-muted-foreground">Search to see the other {shown().length - 200}.</p></Show>
    </Window>
  );
}

// ---- the form

export function EntryForm(props: { editor: Editor; entry: Entry; actions: JSX.Element; onAsk: () => void }) {
  const { editor } = props;
  const def = () => KINDS[props.entry.kind];
  const edit = (change: (e: Entry) => void) => editor.editEntry(props.entry.id, change);
  const editRow = (id: string, change: (r: Row) => void) => edit((e) => change(e.rows.find((r) => r.id === id)!));
  const empty = () => !props.entry.name && !props.entry.text && !props.entry.rows.length;
  const [copying, setCopying] = createSignal(false);
  const copyable = () => !["text", "rule", "creature"].includes(props.entry.kind);

  // This book changes with everything that's written, and the others don't.
  const others = createMemo(() => books().filter((b) => b.key !== editor.book.key), undefined, { equals: (a, b) => a.length === b.length && a.every((x, i) => x === b[i]) });
  const found = createMemo(() => suggestions(props.entry.kind, freeRules, others()));
  /** This book's own names for a field that lists them, which go first. */
  const own = (key: string) => {
    const kind = def().fields.find((f) => f.key === key)?.names;
    return kind ? entriesOf(editor.book.own).filter((e) => e.kind === kind).map((e) => e.name.trim()).filter(Boolean) : [];
  };
  const options = createMemo(() => Object.fromEntries(Object.entries(found()).map(([key, all]) => [key, [...new Set([...own(key), ...all])].map((v): [string, string] => [v, v])])));

  const copy = (s: Source) => {
    const { name, text, values, rows, byLevel, credit } = s.make();
    edit((e) => void Object.assign(e, { name, text, values, rows, byLevel, credit }));
    setCopying(false);
  };
  const input = (f: FieldDef, id: string) => {
    const value = () => props.entry.values[f.key];
    const set = (v: string | number) => edit((e) => void (e.values[f.key] = v));
    const wrong = () => f.type === "dice" && String(value()).trim() !== "" && !parseDice(String(value()));
    return (
      <Switch fallback={<Text id={id} value={String(value())} placeholder={f.placeholder} aria-invalid={wrong()} class={wrong() ? "border-destructive!" : ""} onInput={(e) => set(e.currentTarget.value)} />}>
        <Match when={f.type === "number"}><Num id={id} min={-999} max={999} value={Number(value())} onChange={set} /></Match>
        <Match when={f.type === "select"}><Select id={id} value={String(value())} options={f.options!} onChange={set} /></Match>
        <Match when={options()[f.key]?.length}><Select free live id={id} max={500} parts={f.many ? parts : undefined} value={String(value())} options={options()[f.key]} placeholder={f.placeholder} invalid={wrong()} onChange={set} /></Match>
      </Switch>
    );
  };

  return (
    <div class="grid content-start gap-4">
      <div class="flex flex-wrap items-center gap-2"><h2 class="mr-auto text-lg font-semibold">{def().one}</h2>{props.actions}</div>
      <Show when={props.entry.kind !== "text"}><Field label="Name">{(id) => <Text id={id} data-name value={props.entry.name} onInput={(e) => edit((x) => void (x.name = e.currentTarget.value))} />}</Field></Show>
      <Show when={empty()}>
        <div class="flex flex-wrap gap-2">
          <Show when={copyable()}><Button variant="outline" onClick={() => setCopying(true)}><BookOpen /> Start from one in the rules</Button></Show>
          <Button variant="outline" onClick={props.onAsk}><WandSparkles /> Describe it to the assistant</Button>
        </div>
      </Show>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] items-start gap-4 empty:hidden">
        <For each={def().fields}>
          {(f) => (
            <Show when={!f.when || f.when(props.entry)}>
              <Show when={f.type !== "check"} fallback={<label class="flex h-9 items-center gap-2 self-end font-medium"><input type="checkbox" class="size-4 accent-primary" checked={props.entry.values[f.key] === true} onChange={(e) => edit((x) => void (x.values[f.key] = e.currentTarget.checked))} /> {f.label}</label>}>
                <Field label={f.label} hint={f.hint} class={f.wide ? "col-span-2" : ""}>{(id) => input(f, id)}</Field>
              </Show>
            </Show>
          )}
        </For>
      </div>
      <Show when={props.entry.kind === "spell"}><ByLevel value={props.entry.byLevel} dice={String(props.entry.values.dice)} cantrip={props.entry.values.level === "0"} onChange={(all) => edit((e) => void (e.byLevel = all))} /></Show>
      <Field label={props.entry.kind === "text" ? "Text" : "Description"}>{(id) => <Writing id={id} tall={props.entry.kind === "text"} value={props.entry.text} onInput={(t) => edit((e) => void (e.text = t))} />}</Field>
      <Show when={def().row}>
        {(row) => (
          <section class="grid gap-4">
            <h3 class="font-semibold">{row().many}</h3>
            <For each={props.entry.rows}>
              {(r) => (
                <div class="grid gap-2 border-l-2 pl-3">
                  <div class="flex items-center gap-2">
                    <Show when={props.entry.kind === "subclass"}><span class="text-muted-foreground">Level</span><Num label="Level" class="w-16!" min={1} max={20} value={r.level} onChange={(n) => editRow(r.id, (x) => void (x.level = n))} /></Show>
                    <Text class="min-w-0 flex-1" data-row={r.id} aria-label={`Name of the ${row().one}`} placeholder="Name" value={r.name} onInput={(e) => editRow(r.id, (x) => void (x.name = e.currentTarget.value))} />
                    <Button size="icon" variant="ghost" class="text-muted-foreground" title="Remove" aria-label={`Remove ${r.name || `this ${row().one}`}`} onClick={() => edit((e) => void e.rows.splice(e.rows.findIndex((x) => x.id === r.id), 1))}><Trash /></Button>
                  </div>
                  <Writing label="What it does" value={r.text} onInput={(t) => editRow(r.id, (x) => void (x.text = t))} />
                </div>
              )}
            </For>
            <div>
              <Button
                variant="outline"
                onClick={() => {
                  const r = newRow({ level: props.entry.rows.at(-1)?.level });
                  edit((e) => void e.rows.push(r));
                  document.querySelector<HTMLElement>(`[data-row="${r.id}"]`)?.focus();
                }}
              ><Plus /> Add {row().one === "action" ? "an" : "a"} {row().one}</Button>
            </div>
          </section>
        )}
      </Show>
      <Show when={props.entry.credit}><p class="text-xs text-muted-foreground">Based on {props.entry.credit}. The book credits it for you.</p></Show>
      <Show when={copying()}><CopyPanel entry={props.entry} onPick={copy} onClose={() => setCopying(false)} /></Show>
    </div>
  );
}
