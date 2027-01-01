// The form an entry is written in.

import { For, Match, Show, Switch, createSignal, type JSX } from "solid-js";
import Bold from "lucide-solid/icons/letter-b";
import BookOpen from "lucide-solid/icons/book-open";
import Dices from "lucide-solid/icons/dices";
import Heading from "lucide-solid/icons/heading-3";
import Italic from "lucide-solid/icons/italic";
import List from "lucide-solid/icons/list";
import Plus from "lucide-solid/icons/plus";
import Quote from "lucide-solid/icons/quote";
import Trash from "lucide-solid/icons/trash";
import { Button, FIELD, Field, Num, Select, Text, Window } from "../../shared/ui/controls";
import { Glyph, type Icon } from "../../shared/ui/icon";
import { parseDice } from "../characters/rules";
import { books, freeRules } from "../characters/books";
import { sources, type Source } from "./copy";
import type { Editor } from "./editor";
import { KINDS, newRow, type Entry, type FieldDef, type Row } from "./model";

// ---- writing, with buttons for its Markdown

const lines = (s: string, mark: string) => s.split("\n").map((l) => mark + l).join("\n");
const FORMAT: [label: string, icon: Icon, block: boolean, make: (picked: string) => string][] = [
  ["Bold", Bold, false, (s) => `**${s || "bold"}**`],
  ["Italic", Italic, false, (s) => `*${s || "italic"}*`],
  ["Heading", Heading, true, (s) => `### ${s || "Heading"}\n\n`],
  ["List", List, true, (s) => lines(s || "First\nSecond", "- ")],
  ["Read aloud", Quote, true, (s) => lines(s || "Read this to the players.", "> ")],
  ["Random table", Dices, true, () => "| d4 | What happens |\n| --- | --- |\n| 1 | First |\n| 2 | Second |\n| 3 | Third |\n| 4 | Fourth |\n"],
];

export function Writing(props: { value: string; onInput: (text: string) => void; id?: string; label?: string; tall?: boolean }) {
  let area!: HTMLTextAreaElement;
  const put = (block: boolean, make: (picked: string) => string) => {
    const { selectionStart: from, selectionEnd: to, value } = area;
    const before = block && from && !value.slice(0, from).endsWith("\n\n") ? (value[from - 1] === "\n" ? "\n" : "\n\n") : "";
    area.focus();
    // Deprecated, but nothing else keeps the field's own undo.
    document.execCommand("insertText", false, before + make(value.slice(from, to)));
  };
  return (
    <div class="grid">
      <div role="group" aria-label="Formatting" class="flex flex-wrap rounded-t-md border border-b-0 border-input p-0.5">
        <For each={FORMAT}>{([label, icon, block, make]) => <Button size="icon" variant="ghost" class="text-muted-foreground" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => put(block, make)}><Glyph icon={icon} class="" /></Button>}</For>
      </div>
      <textarea ref={area} id={props.id} aria-label={props.label} class={`${FIELD} h-auto! resize-y rounded-t-none! py-2! leading-relaxed field-sizing-content ${props.tall ? "min-h-80" : "min-h-32"}`} value={props.value} onInput={(e) => props.onInput(e.currentTarget.value)} />
    </div>
  );
}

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

export function EntryForm(props: { editor: Editor; entry: Entry; actions: JSX.Element }) {
  const { editor } = props;
  const def = () => KINDS[props.entry.kind];
  const edit = (change: (e: Entry) => void) => editor.editEntry(props.entry.id, change);
  const editRow = (id: string, change: (r: Row) => void) => edit((e) => change(e.rows.find((r) => r.id === id)!));
  const empty = () => !props.entry.name && !props.entry.text && !props.entry.rows.length;
  const [copying, setCopying] = createSignal(false);
  const copyable = () => !["text", "rule", "creature"].includes(props.entry.kind);

  const copy = (s: Source) => {
    const { name, text, values, rows, credit } = s.make();
    edit((e) => void Object.assign(e, { name, text, values, rows, credit }));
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
      </Switch>
    );
  };

  return (
    <div class="grid content-start gap-4">
      <div class="flex flex-wrap items-center gap-2"><h2 class="mr-auto text-lg font-semibold">{def().one}</h2>{props.actions}</div>
      <Show when={props.entry.kind !== "text"}><Field label="Name">{(id) => <Text id={id} data-name value={props.entry.name} onInput={(e) => edit((x) => void (x.name = e.currentTarget.value))} />}</Field></Show>
      <Show when={empty() && copyable()}><div><Button variant="outline" onClick={() => setCopying(true)}><BookOpen /> Start from one in the rules</Button></div></Show>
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
