// Choosing a feat: the list of them, then the choices that come with the one picked.

import { For, Show, createMemo, createSignal } from "solid-js";
import { createStore } from "solid-js/store";
import ArrowLeft from "lucide-solid/icons/arrow-left";
import BatteryMedium from "lucide-solid/icons/battery-medium";
import BedDouble from "lucide-solid/icons/bed-double";
import Check from "lucide-solid/icons/check";
import FileText from "lucide-solid/icons/file-text";
import Focus from "lucide-solid/icons/focus";
import Hammer from "lucide-solid/icons/hammer";
import Medal from "lucide-solid/icons/medal";
import Minus from "lucide-solid/icons/minus";
import Pencil from "lucide-solid/icons/pencil";
import Plus from "lucide-solid/icons/plus";
import Tag from "lucide-solid/icons/tag";
import CircleX from "lucide-solid/icons/circle-x";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import { Button, FIELD, Field, Num, Select, Text, Window } from "../../shared/ui/controls";
import { Glyph } from "../../shared/ui/icon";
import { DiceText } from "./bits";
import { NUMBERS, asks, baseName, isTaken, missing, openSlots, takeFeat, type Feat } from "./feats";
import { ABILITY_ICON } from "./icons";
import { library } from "./library";
import { ABILITIES, ABILITY_LABEL, HOMEBREW, SKILLS } from "./rules";
import { useSheet } from "./sheet";
import type { Ability, FeatNumbers } from "./types";

const homebrew = (): Feat => ({ name: "", kind: HOMEBREW, text: "" });

/** `slot`: the id of the open slot it's for. Without one it's an extra feat, such as a gift from the DM. */
export function FeatsPanel(props: { slot?: string; /** Starts with writing one. */ own?: boolean; onClose: () => void }) {
  const { c } = useSheet();
  // Looked up once: taking the feat closes the slot.
  const slot = openSlots(c).find((s) => s.id === props.slot);
  const given = slot?.only ? library.feats.find((f) => f.name === baseName(slot.only!)) : undefined;
  const [picked, setPicked] = createSignal<Feat | undefined>(props.own ? homebrew() : given);
  const [find, setFind] = createSignal("");
  const [kind, setKind] = createSignal(slot?.kind ?? "");
  const kinds = [...new Set(library.feats.map((f) => f.kind))];
  const shown = createMemo(() => library.feats.filter((f) => (!kind() || f.kind === kind()) && f.name.toLowerCase().includes(find().trim().toLowerCase())));

  return (
    <Show
      when={picked()} keyed
      fallback={
        <Window
          side wide icon={Medal}
          title={slot ? `Choose your ${slot.label}` : "Add a feat"}
          about="From the 2024 free rules. What a feat changes is added to the sheet for you."
          onClose={props.onClose}
          footer={<Button variant="outline" class="mr-auto" onClick={() => setPicked(homebrew())}><Pencil /> Write a homebrew feat</Button>}
        >
          <div class="sticky -top-4 z-1 -mx-4 -mt-4 flex gap-2 border-b bg-popover p-4">
            <Text class="min-w-0 flex-1" type="search" placeholder="Find by name" aria-label="Find by name" value={find()} onInput={(e) => setFind(e.currentTarget.value)} />
            <Select class="w-44!" label="Show only" value={kind()} onChange={setKind} options={[["", "Any kind"], ...kinds.map((k): [string, string] => [k, k])]} />
          </div>
          <ul class="divide-y">
            <For each={shown()} fallback={<li class="py-4 text-muted-foreground">Nothing matches.</li>}>
              {(f) => (
                <li class="flex items-start gap-3 py-2">
                  <details class="min-w-0 flex-1">
                    <summary class="cursor-pointer">
                      <span class="font-medium">{f.name}</span> <span class="text-xs text-muted-foreground">{f.kind}</span>
                      <Show when={missing(c, f).length}><span class="ml-2 text-xs text-destructive">Needs {missing(c, f).join(" and ")}</span></Show>
                    </summary>
                    <p class="py-2 text-[0.8125rem] whitespace-pre-line text-muted-foreground"><DiceText text={f.text} what={f.name} /></p>
                  </details>
                  <Show when={!isTaken(c, f)} fallback={<span class="flex h-8 items-center gap-1 px-2.5 text-muted-foreground"><Check class="size-4" /> Taken</span>}>
                    <Button size="sm" variant="outline" aria-label={`Choose ${f.name}`} onClick={() => setPicked(f)}>Choose</Button>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </Window>
      }
    >
      {(f) => <Choices feat={f} slot={slot?.id} only={f === given ? slot?.only : undefined} onBack={() => setPicked(undefined)} onClose={props.onClose} />}
    </Show>
  );
}

function Choices(props: { feat: Feat; slot?: string; only?: string; onBack: () => void; onClose: () => void }) {
  const { c, edit } = useSheet();
  const { feat } = props;
  const own = feat.kind === HOMEBREW;
  const needs = missing(c, feat);
  const wants = asks(feat);
  // A homebrew feat may do any of these, or none.
  const raise = own ? { from: ABILITIES, points: 10, max: 30 } : wants.abilities;
  const lists = (wants.spells ?? []).filter((l) => !c.features.some((f) => f.feat && f.name === `${feat.name} (${l})`));
  const fixed = wants.spells?.find((l) => props.only?.includes(`(${l})`));

  const [d, setD] = createStore({
    name: feat.name, text: feat.text, settled: false,
    points: {} as Partial<Record<Ability, number>>,
    skills: [] as string[], tools: "",
    list: fixed ?? lists[0] ?? "", ability: (["int", "wis", "cha"].includes(c.castAbility) ? c.castAbility : "wis") as Ability,
    spells: ["", "", ""],
    numbers: { ac: 0, initiative: 0, speed: 0, maxHp: 0 } as FeatNumbers,
    uses: 0, reset: "long" as "short" | "long",
  });
  const [error, setError] = createSignal("");

  const spent = () => ABILITIES.reduce((n, a) => n + (d.points[a] ?? 0), 0);
  const abilities = () => ABILITIES.flatMap((a) => Array<Ability>(d.points[a] ?? 0).fill(a));
  /** Fewer when the scores are already at their most. */
  const points = () => (raise ? Math.min(raise.points, raise.from.reduce((n, a) => n + Math.max(0, raise.max - c.abilities[a]), 0)) : 0);
  const tools = () => d.tools.split(",").map((t) => t.trim()).filter(Boolean);
  const open = Object.keys(SKILLS).filter((s) => !c.skillProf.includes(s) && !c.expertise.includes(s));
  const spellsAt = (level: number) => library.spells.filter((s) => s.level === level && s.classes.includes(d.list)).map((s): [string, string] => [s.name, s.name]);
  const flip = (s: string) => setD("skills", (all) => (all.includes(s) ? all.filter((x) => x !== s) : [...all, s]));

  function problem() {
    if (!d.name.trim()) return "Give it a name.";
    if (d.settled) return "";
    if (!own && raise && spent() !== points()) return `Put ${points()} ${points() === 1 ? "point" : "points"} in abilities.`;
    if (wants.skills && d.skills.length + tools().length !== wants.skills) return `Choose ${wants.skills} skills or tools.`;
    if (wants.spells && d.spells.some((s) => !s)) return "Choose two cantrips and a level 1 spell.";
    if (wants.spells && d.spells[0] === d.spells[1]) return "Choose two different cantrips.";
    return "";
  }

  function add(e: SubmitEvent) {
    e.preventDefault();
    const wrong = problem();
    if (wrong) return setError(wrong);
    edit((c) => takeFeat(c, { name: d.name.trim(), kind: feat.kind, text: d.text }, {
      slot: props.slot, settled: d.settled, abilities: abilities(), skills: [...d.skills], tools: tools(),
      ...(own && { max: raise?.max, numbers: { ...d.numbers }, ...(d.uses && { uses: { max: d.uses, reset: d.reset } }) }),
      ...(wants.spells && { spells: { list: d.list, names: [...d.spells], ability: c.caster === "none" ? d.ability : c.castAbility } }),
    }));
    props.onClose();
  }

  return (
    <Window
      side wide icon={Medal}
      title={own ? "Write a homebrew feat" : (props.only ?? feat.name)}
      about={own ? "Fill in what it changes, and leave the rest." : `${feat.kind} feat`}
      onClose={props.onClose}
      footer={
        <>
          <Button variant="outline" class="mr-auto" onClick={props.onBack}><ArrowLeft /> All feats</Button>
          <Show when={error()}><p class="text-destructive" role="alert">{error()}</p></Show>
          <Button type="submit" form="feat-choices"><Plus /> Add feat</Button>
        </>
      }
    >
      <form id="feat-choices" class="grid gap-6" onSubmit={add} onInput={() => setError("")} onClick={() => setError("")} noValidate>
        <Show when={needs.length}>
          <p class="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-destructive"><CircleX class="size-4 shrink-0" /> By the rules this needs {needs.join(" and ")}. You can still add it if your DM agrees.</p>
        </Show>
        <Show
          when={own}
          fallback={<p class="text-[0.8125rem] whitespace-pre-line text-muted-foreground"><DiceText text={feat.text} what={feat.name} /></p>}
        >
          <Field label="Name" icon={Tag}>{(id) => <Text id={id} maxLength={80} value={d.name} onInput={(e) => setD("name", e.currentTarget.value)} />}</Field>
          <Field label="What it does" icon={FileText}>{(id) => <textarea id={id} class={`${FIELD} h-auto! min-h-32 resize-y`} value={d.text} onInput={(e) => setD("text", e.currentTarget.value)} />}</Field>
        </Show>

        <Show when={!d.settled}>
          <Show when={raise}>
            {(r) => (
              <div class="grid gap-2" role="group" aria-label="Ability scores">
                <p><span class="font-medium">Raise abilities</span> <span class="text-muted-foreground">{own ? `to at most ${r().max}` : `${points() - spent()} of ${points()} left, to at most ${r().max}`}</span></p>
                <ul class="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
                  <For each={r().from}>
                    {(a) => {
                      const n = () => d.points[a] ?? 0;
                      return (
                        <li class="flex items-center gap-2">
                          <span class="mr-auto flex items-center gap-1.5"><Glyph icon={ABILITY_ICON[a]} />{ABILITY_LABEL[a]}</span>
                          <Button size="icon" variant="outline" aria-label={`Lower ${ABILITY_LABEL[a]}`} disabled={!n()} onClick={() => setD("points", a, n() - 1)}><Minus /></Button>
                          <span class="w-8 text-center tabular-nums" classList={{ "font-semibold text-primary": n() > 0 }}>{c.abilities[a] + n()}</span>
                          <Button size="icon" variant="outline" aria-label={`Raise ${ABILITY_LABEL[a]}`} disabled={spent() >= points() || c.abilities[a] + n() >= r().max} onClick={() => setD("points", a, n() + 1)}><Plus /></Button>
                        </li>
                      );
                    }}
                  </For>
                </ul>
              </div>
            )}
          </Show>
          <Show when={wants.skills ?? (own && Infinity)}>
            {(count) => (
              <>
                <div class="grid gap-2" role="group" aria-label="Skills">
                  <p><span class="font-medium">Skills and tools</span> <span class="text-muted-foreground">{d.skills.length + tools().length}{own ? "" : ` of ${count()}`} chosen</span></p>
                  <div class="flex flex-wrap gap-1.5">
                    <For each={open}>{(s) => <Button size="xs" variant={d.skills.includes(s) ? "default" : "outline"} aria-pressed={d.skills.includes(s)} disabled={!d.skills.includes(s) && d.skills.length + tools().length >= count()} onClick={() => flip(s)}>{s}</Button>}</For>
                  </div>
                </div>
                <Field label="Tools" icon={Hammer} hint="With commas between them">{(id) => <Text id={id} placeholder="Thieves' Tools" value={d.tools} onInput={(e) => setD("tools", e.currentTarget.value)} />}</Field>
              </>
            )}
          </Show>
          <Show when={own}>
            <div class="grid gap-3">
              <p><span class="font-medium">Bonuses</span> <span class="text-muted-foreground">added to what the sheet has now</span></p>
              <div class="grid grid-cols-2 items-end gap-4 sm:grid-cols-4">
                <For each={NUMBERS}>{([key, label]) => <Field label={label}>{(id) => <Num id={id} min={-99} max={99} value={d.numbers[key]} onChange={(n) => setD("numbers", key, n)} />}</Field>}</For>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <Field label="Limited uses" icon={BatteryMedium} hint="0 when it can always be used">{(id) => <Num id={id} min={0} max={99} value={d.uses} onChange={(n) => setD("uses", n)} />}</Field>
              <Show when={d.uses}><Field label="Comes back on a" icon={BedDouble}>{(id) => <Select id={id} value={d.reset} options={[["short", "Short rest"], ["long", "Long rest"]]} onChange={(v) => setD("reset", v as "short" | "long")} />}</Field></Show>
            </div>
          </Show>
          <Show when={wants.spells}>
            <div class="grid grid-cols-2 gap-4">
              <Field label="Spell list" icon={WandSparkles}>{(id) => <Select id={id} value={d.list} options={(fixed ? [fixed] : lists).map((l) => [l, l])} onChange={(list) => setD({ list, spells: ["", "", ""] })} />}</Field>
              <Show when={c.caster === "none"} fallback={<p class="self-end text-xs text-muted-foreground">All spells on a sheet use one ability, {ABILITY_LABEL[c.castAbility]}.</p>}>
                <Field label="Spellcasting ability" icon={Focus}>{(id) => <Select id={id} value={d.ability} options={(["int", "wis", "cha"] as const).map((a) => [a, ABILITY_LABEL[a]])} onChange={(v) => setD("ability", v as Ability)} />}</Field>
              </Show>
              <For each={["First cantrip", "Second cantrip", "Level 1 spell"]}>
                {(label, i) => <Field label={label}>{(id) => <Select id={id} value={d.spells[i()]} options={[["", "Choose a spell"], ...spellsAt(i() === 2 ? 1 : 0)]} onChange={(v) => setD("spells", i(), v)} />}</Field>}
              </For>
            </div>
          </Show>
        </Show>

        <label class="flex items-start gap-2">
          <input type="checkbox" class="mt-0.5 size-4 accent-primary" checked={d.settled} onChange={(e) => setD("settled", e.currentTarget.checked)} />
          <span><span class="font-medium">Already counted on my sheet</span><span class="block text-xs text-muted-foreground">Adds the feat's name and text, and changes no numbers.</span></span>
        </label>
      </form>
    </Window>
  );
}
