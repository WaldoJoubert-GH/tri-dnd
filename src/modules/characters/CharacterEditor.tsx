// Everything about a character that isn't a list on their sheet. Edits a copy; Save applies it.

import { For, Show, createSignal, createUniqueId, type ParentProps } from "solid-js";
import { createStore, produce, unwrap } from "solid-js/store";
import Award from "lucide-solid/icons/award";
import BedDouble from "lucide-solid/icons/bed-double";
import BookOpen from "lucide-solid/icons/book-open";
import CircleX from "lucide-solid/icons/circle-x";
import Dices from "lucide-solid/icons/dices";
import Dna from "lucide-solid/icons/dna";
import Focus from "lucide-solid/icons/focus";
import Footprints from "lucide-solid/icons/footprints";
import GraduationCap from "lucide-solid/icons/graduation-cap";
import Hammer from "lucide-solid/icons/hammer";
import Heart from "lucide-solid/icons/heart";
import HeartPulse from "lucide-solid/icons/heart-pulse";
import Layers from "lucide-solid/icons/layers";
import Palette from "lucide-solid/icons/palette";
import Plus from "lucide-solid/icons/plus";
import Save from "lucide-solid/icons/save";
import Shield from "lucide-solid/icons/shield";
import ShieldHalf from "lucide-solid/icons/shield-half";
import ShieldPlus from "lucide-solid/icons/shield-plus";
import Swords from "lucide-solid/icons/swords";
import Tag from "lucide-solid/icons/tag";
import Trash from "lucide-solid/icons/trash";
import Target from "lucide-solid/icons/target";
import Timer from "lucide-solid/icons/timer";
import TrendingUp from "lucide-solid/icons/trending-up";
import UserPen from "lucide-solid/icons/user-pen";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import X from "lucide-solid/icons/x";
import { Button, FIELD, Field, Num, Segments, Select, Text, Window } from "../../shared/ui/controls";
import { Glyph, type Icon } from "../../shared/ui/icon";
import { Mark, Pick } from "./bits";
import { FillIn, Origin } from "./FillIn";
import { ABILITY_ICON, SKILL_ICON, TRAINING_ICON } from "./icons";
import { library, picksFrom, type Picks } from "./library";
import { IMAGE_TYPES, addToken } from "./media";
import { ABILITIES, ABILITY_LABEL, SKILLS, clamp, modifier, proficiency, signed, slotsFor } from "./rules";
import type { Ability, Caster, Character } from "./types";

const BONUSES: [key: string, label: string, icon: Icon][] = [
  ["initiative", "Initiative", Timer], ["proficiency", "Proficiency", Award], ["spellAttack", "Spell attack", Target], ["spellDc", "Spell save DC", ShieldHalf],
  ["passive:Perception", "Passive Perception", SKILL_ICON.Perception], ["passive:Investigation", "Passive Investigation", SKILL_ICON.Investigation], ["passive:Insight", "Passive Insight", SKILL_ICON.Insight],
];

const Part = (props: ParentProps<{ title: string; icon: Icon; note?: string }>) => (
  <section class="grid gap-3">
    <div><h3 class="flex items-center gap-2 text-base font-semibold"><Glyph icon={props.icon} class="size-4 text-primary" />{props.title}</h3><Show when={props.note}><p class="text-muted-foreground">{props.note}</p></Show></div>
    {props.children}
  </section>
);

export function CharacterEditor(props: { character: Character; title: string; onSave: (c: Character) => void; onClose: () => void }) {
  const before = structuredClone(unwrap(props.character));
  const [d, setD] = createStore<Character>(structuredClone(before));
  const edit = (change: (d: Character) => void) => setD(produce(change));
  const [error, setError] = createSignal("");
  const formId = createUniqueId();
  const [picks, setPicks] = createStore(picksFrom(before, !before.name));
  /** Picked something to fill in from, and not filled it in yet. */
  const [waiting, setWaiting] = createSignal(false);
  let fillPart!: HTMLDivElement;
  const anyPicked = () => Boolean(picks.species || picks.className || picks.background);
  const change = (p: Partial<Picks>) => {
    setPicks(p);
    setError("");
    setWaiting(anyPicked() && (waiting() || Object.values(p).some(Boolean)));
  };

  function save(e: SubmitEvent) {
    e.preventDefault();
    if (!d.name.trim()) return setError("Give the character a name.");
    if (waiting()) {
      fillPart.scrollIntoView({ block: "center" });
      return setError("Press Fill in first, to add what you picked.");
    }
    const next = structuredClone(unwrap(d));
    next.name = next.name.trim();
    // Someone at full health stays there when their maximum changes, unless it was set by hand.
    if (before.hp === before.maxHp && next.hp === before.hp) next.hp = next.maxHp;
    props.onSave(clamp(next));
    props.onClose();
  }

  type NumberKey = "level" | "maxHp" | "hp" | "temp" | "ac" | "speed" | "hitDiceUsed";
  const number = (icon: Icon, label: string, key: NumberKey, min = 0, max = 9999) => <Field label={label} icon={icon}>{(id) => <Num id={id} min={min} max={max} value={d[key]} onChange={(n) => setD(key, n)} />}</Field>;
  const origin = (icon: Icon, label: string, key: "species" | "className" | "background", list: { name: string }[]) => (
    <Origin
      label={label} icon={icon} list={list} picked={picks[key]} text={d[key]}
      onPick={(name) => { setD(key, name); change({ [key]: name, ...(key === "className" && { subclass: "" }) }); }}
      onText={(text) => setD(key, text)}
    />
  );
  const bonus = (label: string, key: string, hint?: string, icon?: Icon) => <Field label={label} icon={icon} hint={hint}>{(id) => <Num id={id} min={-99} max={99} value={d.bonuses[key] ?? 0} onChange={(n) => setD("bonuses", key, n)} />}</Field>;
  const flip = (a: Ability) => edit((d) => void (d.saveProf = d.saveProf.includes(a) ? d.saveProf.filter((x) => x !== a) : [...d.saveProf, a]));
  const setSkill = (s: string, v: string) => edit((d) => {
    d.skillProf = [...d.skillProf.filter((x) => x !== s), ...(v === "1" ? [s] : [])];
    d.expertise = [...d.expertise.filter((x) => x !== s), ...(v === "2" ? [s] : [])];
  });

  return (
    <Window
      side wide
      icon={UserPen}
      title={props.title}
      about="Attacks, spells, items and features are edited on the sheet itself."
      onClose={props.onClose}
      footer={
        <>
          <Show when={error()}><p class="mr-auto text-destructive" role="alert"><CircleX class="mr-1.5 inline size-4" />{error()}</p></Show>
          <Button variant="outline" onClick={props.onClose}><X /> Cancel</Button>
          <Button type="submit" form={formId}><Save /> Save character</Button>
        </>
      }
    >
      <form id={formId} class="grid gap-8" onSubmit={save} noValidate>
        <section class="flex items-center gap-4" aria-label="Token">
          <Mark name={d.name} color={d.color} token={d.token} class="size-24 rounded-xl text-4xl" />
          <div class="grid justify-items-start gap-2">
            <div class="flex flex-wrap gap-2">
              <Pick label={d.token ? "Change token" : "Upload token"} accept={IMAGE_TYPES} onPick={async (f) => setD("token", await addToken(f))} />
              <Show when={d.token}><Button size="sm" variant="ghost" onClick={() => setD("token", "")}><Trash /> Remove</Button></Show>
            </div>
            <p class="text-xs text-muted-foreground">A picture of the character, cropped to a square. A tall one keeps its upper part.</p>
          </div>
        </section>
        <section class="grid grid-cols-4 gap-4">
          <Field label="Name" icon={Tag} class="col-span-2">{(id) => <Text id={id} maxLength={80} value={d.name} onInput={(e) => setD("name", e.currentTarget.value)} />}</Field>
          {origin(Dna, "Species", "species", library.species)}{origin(Swords, "Class", "className", library.classes)}{origin(BookOpen, "Background", "background", library.backgrounds)}
          {number(TrendingUp, "Level", "level", 1, 20)}
          <Field label="Colour" icon={Palette}>{(id) => <input id={id} type="color" class={`${FIELD} p-1!`} value={d.color} onInput={(e) => setD("color", e.currentTarget.value)} />}</Field>
        </section>

        <Part title="Abilities and saves" icon={ABILITY_ICON.str}>
          <div class="grid grid-cols-3 gap-3 sm:grid-cols-6 [&_label]:gap-1">
            <For each={ABILITIES}>
              {(a) => (
                <div class="grid gap-2">
                  <Field label={ABILITY_LABEL[a]} icon={ABILITY_ICON[a]} hint={signed(modifier(d.abilities[a]))}>{(id) => <Num id={id} min={1} max={30} value={d.abilities[a]} onChange={(n) => setD("abilities", a, n)} />}</Field>
                  <Button size="sm" variant={d.saveProf.includes(a) ? "default" : "outline"} aria-pressed={d.saveProf.includes(a)} aria-label={`${ABILITY_LABEL[a]} save proficiency`} onClick={() => flip(a)}><ShieldHalf /> Save</Button>
                </div>
              )}
            </For>
          </div>
        </Part>

        <div ref={fillPart}>
          <Part title="Fill in from the rules" icon={BookOpen} note={anyPicked() ? "Adds proficiencies, features, limited uses, spell slots and gear for the level and abilities above, and removes nothing. Use it again after gaining a level." : "Choose a species, class or background above to fill in the sheet from it."}>
            <Show when={anyPicked()}>
              <FillIn d={d} edit={edit} picks={picks} setPicks={change} onFilled={() => { setWaiting(false); setError(""); }} onSkill={(s, on) => setSkill(s, on ? "1" : "")} />
            </Show>
          </Part>
        </div>

        <Part title="Hit points and combat" icon={Heart}>
          <div class="grid grid-cols-4 items-end gap-4">
            {number(HeartPulse, "Maximum", "maxHp", 1, 999)}{number(Heart, "Current", "hp", 0, 999)}{number(ShieldPlus, "Temporary", "temp")}{number(BedDouble, "Hit dice spent", "hitDiceUsed", 0, 20)}
            <Field label="Hit die" icon={Dices}>{(id) => <Select id={id} value={String(d.hitDie)} options={[6, 8, 10, 12].map((n) => [String(n), `d${n}`])} onChange={(v) => setD("hitDie", Number(v))} />}</Field>
            {number(Shield, "Armor class", "ac")}{number(Footprints, "Speed in feet", "speed")}
          </div>
        </Part>

        <Part title="Skills" icon={GraduationCap}>
          <ul class="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
            <For each={Object.keys(SKILLS)}>
              {(s) => (
                <li class="flex items-center justify-between gap-2">
                  <span class="flex items-center gap-1.5"><Glyph icon={SKILL_ICON[s]} />{s}</span>
                  <Segments clear label={s} value={d.expertise.includes(s) ? "2" : d.skillProf.includes(s) ? "1" : ""} options={[["1", "Prof", `${s} proficient`], ["2", "Expert", `${s} expertise`]]} onChange={(v) => setSkill(s, v)} />
                </li>
              )}
            </For>
          </ul>
        </Part>

        <Part title="Spellcasting" icon={WandSparkles}>
          <div class="grid grid-cols-2 gap-4">
            <Field label="Spell slots" icon={Layers}>{(id) => <Select id={id} value={d.caster} options={[["none", "Doesn't cast"], ["half", "Half caster"], ["full", "Full caster"], ["pact", "Pact magic"]]} onChange={(v) => setD("caster", v as Caster)} />}</Field>
            <Field label="Spellcasting ability" icon={Focus}>{(id) => <Select id={id} value={d.castAbility} options={ABILITIES.map((a) => [a, ABILITY_LABEL[a]])} onChange={(v) => setD("castAbility", v as Ability)} />}</Field>
          </div>
          <p class="text-muted-foreground">Extra slots, on top of the usual ones for the level.</p>
          <div class="grid grid-cols-5 gap-3 sm:grid-cols-9">
            <For each={[1, 2, 3, 4, 5, 6, 7, 8, 9]}>{(l) => bonus(`Level ${l}`, `slot:${l}`, `${slotsFor(d.caster, d.level)[l - 1] ?? 0} usual`)}</For>
          </div>
        </Part>

        <Part title="Extra bonuses" icon={Plus} note={`From items, feats or house rules. The level gives ${signed(proficiency(d.level))} proficiency. Skills and saves have their own in their details.`}>
          <div class="grid grid-cols-2 items-end gap-x-3 gap-y-4 sm:grid-cols-4 [&_label]:gap-1"><For each={BONUSES}>{([key, label, icon]) => bonus(label, key, undefined, icon)}</For></div>
        </Part>

        <Part title="Training" icon={Hammer}>
          <div class="grid gap-4 sm:grid-cols-2">
            <For each={["armor", "weapons", "tools", "languages"] as const}>
              {(t) => <Field label={t[0].toUpperCase() + t.slice(1)} icon={TRAINING_ICON[t]}>{(id) => <Text id={id} value={d.training[t]} onInput={(e) => setD("training", t, e.currentTarget.value)} />}</Field>}
            </For>
          </div>
        </Part>
      </form>
    </Window>
  );
}
