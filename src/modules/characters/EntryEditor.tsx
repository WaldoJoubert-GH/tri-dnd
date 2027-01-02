// Adds or edits one attack, spell, limited use, feature or item. Its fields come from entries.ts.

import { For, Match, Show, Switch, createSignal, createUniqueId } from "solid-js";
import { createStore, unwrap } from "solid-js/store";
import Trash from "lucide-solid/icons/trash";
import CircleX from "lucide-solid/icons/circle-x";
import Save from "lucide-solid/icons/save";
import X from "lucide-solid/icons/x";
import { Button, FIELD, Field, Num, Select, Text, Window } from "../../shared/ui/controls";
import { Glyph } from "../../shared/ui/icon";
import { ByLevel } from "./ByLevel";
import { FORMS, problem } from "./entries";
import { dropFeat } from "./feats";
import { LIST_ICON } from "./icons";
import { useSheet } from "./sheet";
import { newId } from "./starters";
import type { EntryList, LevelDice } from "./types";

type Entry = { id: string } & Record<string, unknown>;

export function EntryEditor(props: { list: EntryList; id?: string; onClose: () => void }) {
  const { c, edit } = useSheet();
  const { list, id } = props;
  const form = FORMS[list];
  const formId = createUniqueId();
  const own = (c[list] as unknown as Entry[]).find((e) => e.id === id);
  const [value, setValue] = createStore<Record<string, unknown>>({ ...form.empty, ...(own && structuredClone(unwrap(own))) });
  const [error, setError] = createSignal("");

  function save(e: SubmitEvent) {
    e.preventDefault();
    const wrong = problem(list, value);
    if (wrong) return setError(wrong);
    const next = { ...unwrap(value), name: String(value.name).trim(), id: id ?? newId() } as Entry;
    if (list === "resources") next.used = Math.min(Number(next.used), Number(next.max));
    edit((c) => {
      const entries = c[list] as unknown as Entry[];
      const i = entries.findIndex((x) => x.id === next.id);
      if (i < 0) entries.push(next);
      else entries[i] = next;
    });
    props.onClose();
  }

  const remove = () => {
    // A feat takes what it added with it.
    if (own?.feat) edit((c) => dropFeat(c, own.id));
    else edit((c) => void (c[list] as unknown as Entry[]).splice(c[list].findIndex((e) => e.id === id), 1));
    props.onClose();
  };

  return (
    <Window
      icon={LIST_ICON[list]}
      title={`${id ? "Edit" : "Add"} ${own?.feat ? "feat" : form.noun}`}
      about={own?.feat ? "Removing it also takes back what it changed on the sheet." : undefined}
      onClose={props.onClose}
      footer={
        <>
          <Show when={id}><Button variant="destructive" class="mr-auto" onClick={remove}><Trash /> Remove</Button></Show>
          <Button variant="outline" onClick={props.onClose}><X /> Cancel</Button>
          <Button type="submit" form={formId}><Save /> Save</Button>
        </>
      }
    >
      <form id={formId} class="grid grid-cols-2 items-start gap-4" onSubmit={save} noValidate>
        <For each={form.fields}>
          {(f) => (
            <Show
              when={f.kind !== "check"}
              fallback={<label class="flex h-9 items-center gap-2 self-end font-medium"><input type="checkbox" class="size-4 accent-primary" checked={Boolean(value[f.key])} onChange={(e) => setValue(f.key, e.currentTarget.checked)} /> <Glyph icon={f.icon} />{f.label}</label>}
            >
              <Field label={f.label} icon={f.icon} hint={f.hint} class={f.wide ? "col-span-2" : ""}>
                {(field) => (
                  <Switch fallback={<Text id={field} data-field={f.key} value={String(value[f.key])} onInput={(e) => setValue(f.key, e.currentTarget.value)} />}>
                    <Match when={f.kind === "area"}><textarea id={field} data-field={f.key} class={`${FIELD} h-auto! min-h-24 resize-y`} value={String(value[f.key])} onInput={(e) => setValue(f.key, e.currentTarget.value)} /></Match>
                    <Match when={f.kind === "number"}><Num id={field} min={f.min ?? 0} max={9999} value={Number(value[f.key])} onChange={(n) => setValue(f.key, n)} /></Match>
                    <Match when={f.kind === "select"}><Select id={field} free={f.free} live={f.free} value={String(value[f.key])} options={f.options ?? []} onChange={(v) => setValue(f.key, f.key === "level" ? Number(v) : v)} /></Match>
                  </Switch>
                )}
              </Field>
            </Show>
          )}
        </For>
        <Show when={list === "spells"}><div class="col-span-2"><ByLevel value={value.byLevel as LevelDice[]} dice={String(value.dice)} cantrip={Number(value.level) === 0} onChange={(all) => setValue("byLevel", all)} /></div></Show>
        <Show when={error()}><p class="col-span-2 text-destructive" role="alert"><CircleX class="mr-1.5 inline size-4" />{error()}</p></Show>
      </form>
    </Window>
  );
}
