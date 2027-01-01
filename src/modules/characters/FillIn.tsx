// The parts of the character editor that pick a species, class and background, and fill the sheet in from them.

import { For, Show, createSignal } from "solid-js";
import Backpack from "lucide-solid/icons/backpack";
import BookOpen from "lucide-solid/icons/book-open";
import CircleCheck from "lucide-solid/icons/circle-check";
import Star from "lucide-solid/icons/star";
import { Button, Field, Select, Text } from "../../shared/ui/controls";
import type { Icon } from "../../shared/ui/icon";
import { SUBCLASS_LEVEL, backgroundNamed, classNamed, fill, type Kit, type Picks } from "./library";
import { ABILITY_LABEL } from "./rules";
import type { Character } from "./types";

const names = (list: { name: string }[]) => list.map((x): [string, string] => [x.name, x.name]);
const OTHER = "other";

/** One of the free rules' own, or something else written in. */
export function Origin(props: { label: string; icon: Icon; list: { name: string }[]; picked: string; text: string; onPick: (name: string) => void; onText: (text: string) => void }) {
  const [own, setOwn] = createSignal(Boolean(props.text && !props.picked));
  return (
    <Field label={props.label} icon={props.icon} class="col-span-2">
      {(id) => (
        <>
          <Select
            id={id}
            value={props.picked || (own() ? OTHER : "")}
            options={[["", `Choose a ${props.label.toLowerCase()}`], ...names(props.list), [OTHER, "Something else"]]}
            onChange={(v) => {
              setOwn(v === OTHER);
              props.onPick(v === OTHER ? "" : v);
            }}
          />
          <Show when={own() && !props.picked}><Text maxLength={80} aria-label={`Your own ${props.label.toLowerCase()}`} placeholder="Write your own" value={props.text} onInput={(e) => props.onText(e.currentTarget.value)} /></Show>
        </>
      )}
    </Field>
  );
}

const kitLabel = (k: Kit) => `${k.label}: ${[...k.items.map((i) => (i.qty > 1 ? `${i.qty} × ${i.name}` : i.name)), k.gold && `${k.gold} gold`].filter(Boolean).join(", ")}`;
const either = (words: string[]) => new Intl.ListFormat("en", { type: "disjunction" }).format(words);

export function FillIn(props: { d: Character; edit: (change: (d: Character) => void) => void; picks: Picks; setPicks: (p: Partial<Picks>) => void; onFilled: () => void; onSkill: (skill: string, on: boolean) => void }) {
  const [done, setDone] = createSignal(false);
  const cls = () => classNamed(props.picks.className);
  const past = () => backgroundNamed(props.picks.background);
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
    props.edit((d) => fill(d, props.picks));
    // Gear is added once; filling in again is for a new level.
    props.setPicks({ classKit: "", backgroundKit: "" });
    props.onFilled();
    setDone(true);
  }

  return (
    <div class="grid gap-4 sm:grid-cols-2">
      <Show when={props.d.level >= SUBCLASS_LEVEL && cls()}>
        {(k) => <Field label="Subclass" icon={Star} class="col-span-full">{(id) => <Select id={id} value={props.picks.subclass} options={[["", "Choose a subclass"], ...names(k().subclasses)]} onChange={(v) => set({ subclass: v })} />}</Field>}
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
