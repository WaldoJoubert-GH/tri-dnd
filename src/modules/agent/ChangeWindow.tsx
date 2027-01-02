// The window for one of the assistant's changes: all its fields, to read and to change before it's made. The fields come
// from the parameters of its tool (sheetTools.ts, bookTools.ts).

import { For, Index, Match, Show, Switch, createSignal, type JSX } from "solid-js";
import { Portal } from "solid-js/web";
import Check from "lucide-solid/icons/check";
import Pencil from "lucide-solid/icons/pencil";
import Plus from "lucide-solid/icons/plus";
import Save from "lucide-solid/icons/save";
import Trash from "lucide-solid/icons/trash";
import { Button, FIELD, Field, Num, Select, Text, Window } from "../../shared/ui/controls";
import { ABILITIES, ABILITY_LABEL } from "../characters/rules";
import { Prose } from "../homebrew/EntryView";
import { Writing } from "../homebrew/Writing";
import type { Change, Form } from "./session";
import { short, written } from "./tool";

interface Shape { type?: string; enum?: string[]; properties?: Record<string, Shape>; required?: string[]; items?: Shape; minimum?: number; maximum?: number; minLength?: number; maxLength?: number; minItems?: number; maxItems?: number }
type Values = Record<string, unknown>;
/** As much of a tool as its window needs. */
export interface FormTool { label: string; parameters: object; labels?: Record<string, string>; rich?: boolean; applies?: (key: string, values: Values) => boolean }

const LONG = 1000;
/** "hitPointsGained" as "Hit points gained". What's written with spaces or capitals already stays. */
const words = (key: string) => {
  if ((ABILITIES as readonly string[]).includes(key)) return ABILITY_LABEL[key as (typeof ABILITIES)[number]];
  const text = /^[a-z]+([A-Z][a-z]*)*$/.test(key) ? key.replace(/[A-Z]/g, (x) => ` ${x.toLowerCase()}`) : key;
  return text[0].toUpperCase() + text.slice(1);
};
const blank = (v: unknown) => v === undefined || v === "" || v === false || (Array.isArray(v) && !v.length);
const alike = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** A value in words. */
const said = (v: unknown, choice = false): string => (blank(v) ? "nothing" : v === true ? "yes" : Array.isArray(v) ? v.map((x) => (typeof x === "object" ? Object.values(x as object).map((y) => said(y)).join(" ") : said(x, choice))).join(", ") : typeof v === "object" ? Object.values(v!).map((y) => said(y)).join(", ") : choice ? words(String(v)) : String(v));
/** What a new row starts with. */
const empty = (s: Shape): unknown =>
  s.enum ? s.enum[0] : s.type === "object" ? Object.fromEntries(Object.entries(s.properties!).map(([k, x]) => [k, empty(x)])) : s.type === "array" ? [] : s.type === "boolean" ? false : s.type === "string" ? "" : (s.minimum ?? 0);
const wide = (s: Shape) => (s.maxLength ?? 0) >= LONG || s.type === "array" || s.type === "object";

export function ChangeWindow(props: { change: Change; form: Form; tool: FormTool; waiting: boolean; alone: boolean; onSave: (values: Values) => string | undefined; onApply: () => void; onClose: () => void }) {
  const { form, tool } = props;
  const schema = (form.parameters ?? tool.parameters) as Shape;
  const [values, setValues] = createSignal<Values>(structuredClone(form.values));
  const [error, setError] = createSignal("");
  const label = (key: string) => form.labels?.[key] ?? tool.labels?.[key] ?? words(key);
  const set = (key: string, v: unknown) => {
    setError("");
    setValues((all) => ({ ...all, [key]: v }));
  };
  const changed = () => !alike(values(), form.values);
  const keys = Object.keys(schema.properties ?? {}).filter((k) => !form.hide?.includes(k))
    // What takes up more room goes last.
    .toSorted((a, b) => Number(wide(schema.properties![a])) - Number(wide(schema.properties![b])));
  const shown = (key: string) => (tool.applies?.(key, values()) ?? true) && (props.waiting || !blank(values()[key]));
  const changeable = () => props.waiting && keys.some((k) => !form.fixed?.includes(k));
  const before = (key: string) => (form.was && !blank(form.was[key]) && !alike(form.was[key], values()[key]) ? `Was: ${short(written(said(form.was[key], Boolean(schema.properties![key].enum))), 300)}` : undefined);

  const save = () => {
    const missing = Object.entries(schema.properties ?? {}).find(([k, s]) => (s.minLength || (schema.required?.includes(k) && s.type !== "string")) && (values()[k] === undefined || (typeof values()[k] === "string" && !(values()[k] as string).trim())) && (schema.required?.includes(k) || values()[k] !== undefined));
    const wrong = missing ? `${label(missing[0])} can't be empty.` : props.onSave(values());
    setError(wrong ?? "");
    return !wrong;
  };
  const close = () => {
    if (props.waiting && changed() && !error()) setError("What you changed here isn't saved yet. Close again to drop it.");
    else props.onClose();
  };

  /** What a field is changed with. */
  const Input = (p: { shape: Shape; name: string; id?: string; label: string; value: unknown; options?: string[]; onChange: (v: unknown) => void }): JSX.Element => {
    const text = () => String(p.value ?? "");
    const row = () => p.shape.items!;
    const all = () => (p.value as unknown[] | undefined) ?? [];
    const setRow = (i: number, v: unknown) => p.onChange(all().map((x, at) => (at === i ? v : x)));
    return (
      <Switch fallback={<Text id={p.id} aria-label={p.id ? undefined : p.label} maxLength={p.shape.maxLength} value={text()} onInput={(e) => p.onChange(e.currentTarget.value)} />}>
        <Match when={p.shape.enum}>{(options) => <Select id={p.id} label={p.id ? undefined : p.label} value={text()} options={options().map((x) => [x, words(x)])} placeholder="Not set" onChange={p.onChange} />}</Match>
        <Match when={p.shape.type === "boolean"}><label class="flex h-9 items-center gap-2"><input id={p.id} type="checkbox" class="size-4 accent-primary" checked={p.value === true} onChange={(e) => p.onChange(e.currentTarget.checked)} /> Yes</label></Match>
        <Match when={p.shape.type === "integer" || p.shape.type === "number"}>
          <Show when={p.value !== undefined} fallback={<Text id={p.id} aria-label={p.id ? undefined : p.label} type="number" placeholder="Not set" onChange={(e) => e.currentTarget.value && p.onChange(Math.min(p.shape.maximum ?? Infinity, Math.max(p.shape.minimum ?? -Infinity, Math.trunc(Number(e.currentTarget.value)))))} />}>
            <Num id={p.id} label={p.id ? undefined : p.label} min={p.shape.minimum} max={p.shape.maximum} value={Number(p.value)} onChange={p.onChange} />
          </Show>
        </Match>
        <Match when={p.shape.type === "array"}>
          <div class="grid justify-items-start gap-3">
            <Index each={all()}>
              {(x, i) => (
                <div class="flex w-full items-start gap-2 border-l-2 pl-3">
                  <div class="min-w-0 flex-1"><Input shape={row()} name={p.name} label={`${p.label} ${i + 1}`} value={x()} options={p.options} onChange={(v) => setRow(i, v)} /></div>
                  <Show when={all().length > (p.shape.minItems ?? 0)}><Button size="icon" variant="ghost" class="text-muted-foreground" title="Remove" aria-label={`Remove ${p.label} ${i + 1}`} onClick={() => p.onChange(all().filter((_, at) => at !== i))}><Trash /></Button></Show>
                </div>
              )}
            </Index>
            <Show when={all().length < (p.shape.maxItems ?? Infinity)}><Button size="sm" variant="outline" onClick={() => p.onChange([...all(), empty(row())])}><Plus /> Add</Button></Show>
          </div>
        </Match>
        <Match when={p.shape.type === "object"}>
          <div class="grid grid-cols-2 gap-3">
            <For each={Object.entries(p.shape.properties ?? {})}>
              {([k, s]) => <Field label={label(k)} class={wide(s) || s.type === "string" ? "col-span-2" : ""}>{(id) => <Input id={id} shape={s} name={k} label={label(k)} value={(p.value as Values | undefined)?.[k]} onChange={(v) => p.onChange({ ...(p.value as Values | undefined), [k]: v })} />}</Field>}
            </For>
          </div>
        </Match>
        <Match when={p.options}>{(options) => <Select free live id={p.id} label={p.id ? undefined : p.label} value={text()} options={options().map((x) => [x, x])} onChange={p.onChange} />}</Match>
        <Match when={(p.shape.maxLength ?? 0) >= LONG && tool.rich}><Writing id={p.id} label={p.id ? undefined : p.label} value={text()} onInput={p.onChange} /></Match>
        <Match when={(p.shape.maxLength ?? 0) >= LONG}><textarea id={p.id} aria-label={p.id ? undefined : p.label} maxLength={p.shape.maxLength} class={`${FIELD} h-auto! min-h-28 resize-y py-2! leading-relaxed field-sizing-content`} value={text()} onInput={(e) => p.onChange(e.currentTarget.value)} /></Match>
      </Switch>
    );
  };
  const Long = (p: { text: string }) => <Show when={tool.rich} fallback={<p class="break-words whitespace-pre-wrap">{p.text}</p>}><Prose text={p.text} /></Show>;
  /** A field that can only be read. */
  const Read = (p: { shape: Shape; value: unknown }): JSX.Element => (
    <Switch fallback={<Show when={(p.shape.maxLength ?? 0) >= LONG} fallback={<p class="break-words">{said(p.value, Boolean(p.shape.enum ?? p.shape.items?.enum))}</p>}><Long text={String(p.value)} /></Show>}>
      <Match when={Array.isArray(p.value) && p.shape.items?.type === "object"}>
        <ul class="grid gap-3"><For each={p.value as Values[]}>{(x) => <li class="grid gap-1 border-l-2 pl-3"><For each={Object.entries(p.shape.items!.properties!)}>{([k, s]) => <Show when={!blank(x[k])}><div><span class="text-xs text-muted-foreground">{label(k)}</span><Read shape={s} value={x[k]} /></div></Show>}</For></li>}</For></ul>
      </Match>
    </Switch>
  );

  return (
    <Portal>
      <Window
        icon={Pencil} title={props.change.label} about={props.change.summary} onClose={close}
        footer={
          <>
          <Show when={error()}><p class="mr-auto min-w-0 break-words text-destructive" role="alert">{error()}</p></Show>
          <Show when={changeable()} fallback={<Button variant="outline" onClick={props.onClose}>Close</Button>}>
            <Button variant="ghost" onClick={props.onClose}>Cancel</Button>
            <Button variant={props.alone ? "outline" : "default"} disabled={!changed()} onClick={() => save() && props.onClose()}><Save /> Save</Button>
            <Show when={props.alone}><Button onClick={() => { if (!save()) return; props.onClose(); props.onApply(); }}><Check /> Apply</Button></Show>
          </Show>
          </>
        }
      >
        <div class="grid grid-cols-2 items-start gap-4">
          <For each={keys}>
            {(k) => {
              const s = schema.properties![k], fixed = () => !props.waiting || Boolean(form.fixed?.includes(k));
              return (
                <Show when={shown(k)}>
                  <Show
                    when={!fixed()}
                    fallback={<div class={`grid gap-1 ${wide(s) || k === "name" ? "col-span-2" : ""}`}><span class="font-medium">{label(k)}</span><Read shape={s} value={values()[k]} /><Show when={before(k)}>{(x) => <p class="text-xs text-muted-foreground">{x()}</p>}</Show></div>}
                  >
                    <Field label={label(k)} hint={before(k)} class={wide(s) || k === "name" || k === "title" ? "col-span-2" : ""}>{(id) => <Input id={id} shape={s} name={k} label={label(k)} value={values()[k]} options={form.options?.[k]} onChange={(v) => set(k, v)} />}</Field>
                  </Show>
                </Show>
              );
            }}
          </For>
          <Show when={form.about}>{(text) => <div class="col-span-2 border-t pt-4"><Long text={text()} /></div>}</Show>
        </div>
      </Window>
    </Portal>
  );
}
