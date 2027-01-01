// The parts of the character editor that pick a species, class and background, and fill the sheet in from them.

import { For, Show, createMemo, createSignal, onMount } from "solid-js";
import Backpack from "lucide-solid/icons/backpack";
import BookOpen from "lucide-solid/icons/book-open";
import CircleCheck from "lucide-solid/icons/circle-check";
import Star from "lucide-solid/icons/star";
import { Button, Field, Select } from "../../shared/ui/controls";
import type { Icon } from "../../shared/ui/icon";
import { attempt } from "../../shared/ui/toast";
import { subclassesFor } from "../homebrew/subclasses";
import { books, loadBooks } from "./books";
import { SUBCLASS_LEVEL, backgroundNamed, classNamed, fill, type Kit, type Picks } from "./library";
import { ABILITY_LABEL } from "./rules";
import type { Character } from "./types";

const names = (list: { name: string }[]) => list.map((x): [string, string] => [x.name, x.name]);

/** One of the free rules' own, or something else written in. */
export const Origin = (props: { label: string; icon: Icon; list: { name: string }[]; picked: string; text: string; onPick: (name: string) => void; onText: (text: string) => void }) => (
  <Field label={props.label} icon={props.icon} class="col-span-2">
    {(id) => (
      <Select
        free id={id} placeholder="Choose, or write your own" value={props.picked || props.text} options={names(props.list)}
        onChange={(v) => {
          const listed = props.list.some((x) => x.name === v);
          props.onPick(listed ? v : "");
          if (!listed) props.onText(v);
        }}
      />
    )}
  </Field>
);

const kitLabel = (k: Kit) => `${k.label}: ${[...k.items.map((i) => (i.qty > 1 ? `${i.qty} × ${i.name}` : i.name)), k.gold && `${k.gold} gold`].filter(Boolean).join(", ")}`;
const either = (words: string[]) => new Intl.ListFormat("en", { type: "disjunction" }).format(words);

export function FillIn(props: { d: Character; edit: (change: (d: Character) => void) => void; picks: Picks; setPicks: (p: Partial<Picks>) => void; onFilled: () => void; onSkill: (skill: string, on: boolean) => void }) {
  const [done, setDone] = createSignal(false);
  const cls = () => classNamed(props.picks.className);
  const past = () => backgroundNamed(props.picks.background);
  onMount(() => void attempt(loadBooks));
  const homebrew = createMemo(() => subclassesFor(props.picks.className, books()));
  /** The free rules' and the homebrew ones, which go before one of the same name. */
  const subclasses = () => [...(cls()?.subclasses ?? []).filter((s) => !homebrew().some((h) => h.name === s.name)), ...homebrew()];
  const about = () => {
    const name = props.picks.subclass, from = homebrew().find((s) => s.name === name);
    if (from) return `From your book ${from.book}.`;
    return name && !subclasses().some((s) => s.name === name) ? "Your own. Add its features on the sheet, under Features & traits." : undefined;
  };
  const set = (p: Partial<Picks>) => {
    setDone(false);
    props.setPicks(p);
  };
  const kit = (label: string, key: "classKit" | "backgroundKit", kits: Kit[]) => (
    <Field label={label} icon={Backpack} class="col-span-full">{(id) => <Select id={id} value={props.picks[key]} options={[["", "Don't add any"], ...kits.map((k): [string, string] => [k.label, kitLabel(k)])]} onChange={(v) => set({ [key]: v })} />}</Field>
  );
  const has = (s: string) => props.d.skillProf.includes(s) || props.d.expertise.includes(s);
  /** Skills that can still count towards the class's own: the background gives the others. */
  const choices = () => cls()?.skills.from.filter((s) => !past()?.skills.includes(s)) ?? [];

  function run() {
    props.edit((d) => fill(d, props.picks, homebrew()));
    // Gear is added once; filling in again is for a new level.
    props.setPicks({ classKit: "", backgroundKit: "" });
    props.onFilled();
    setDone(true);
  }

  return (
    <div class="grid gap-4 sm:grid-cols-2">
      <Show when={props.d.level >= SUBCLASS_LEVEL && cls()}>
        <Field label="Subclass" icon={Star} hint={about()} class="col-span-full">{(id) => <Select free id={id} placeholder="Choose, or write your own" value={props.picks.subclass} options={names(subclasses())} onChange={(v) => set({ subclass: v })} />}</Field>
      </Show>
      <Show when={cls()}>{(k) => kit("Equipment from the class", "classKit", k().kits)}</Show>
      <Show when={past()}>{(b) => kit("Equipment from the background", "backgroundKit", b().kits)}</Show>
      <Show when={cls()}>
        {(k) => (
          <>
            <label class="col-span-full flex items-center gap-2 font-medium"><input type="checkbox" class="size-4 accent-primary" checked={props.picks.hitPoints} onChange={(e) => set({ hitPoints: e.currentTarget.checked })} /> Set maximum hit points to the average for the level</label>
            <div class="col-span-full grid gap-2" role="group" aria-label="Class skills">
              <p><span class="font-medium">Class skills:</span> choose {k().skills.count}. <span class="text-muted-foreground">{choices().filter(has).length} chosen</span></p>
              <div class="flex flex-wrap gap-1.5">
                <For each={choices()}>{(s) => <Button size="xs" variant={has(s) ? "default" : "outline"} aria-pressed={has(s)} onClick={() => props.onSkill(s, !has(s))}>{s}</Button>}</For>
              </div>
            </div>
          </>
        )}
      </Show>
      <Show when={past()}>
        {(b) => <p class="col-span-full text-muted-foreground">{b().name} raises {either(b().abilities.map((a) => ABILITY_LABEL[a]))}: one by 2 and another by 1, or all three by 1. Add that to the abilities above before filling in.</p>}
      </Show>
      <div class="col-span-full flex flex-wrap items-center gap-3">
        <Button onClick={run}><BookOpen /> Fill in</Button>
        <p role="status" class="text-muted-foreground"><Show when={done()}><CircleCheck class="mr-1.5 inline size-4 text-primary" />Filled in. Nothing is kept until you save.</Show></p>
      </div>
    </div>
  );
}
