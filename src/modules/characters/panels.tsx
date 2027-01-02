// The blocks around the tabs, laid out as on a paper sheet, and the bar of rests and rolls above them.

import { For, Show, createSignal, type JSX, type ParentProps } from "solid-js";
import Activity from "lucide-solid/icons/activity";
import BedDouble from "lucide-solid/icons/bed-double";
import Coffee from "lucide-solid/icons/coffee";
import ChevronsDown from "lucide-solid/icons/chevrons-down";
import ChevronsUp from "lucide-solid/icons/chevrons-up";
import Dices from "lucide-solid/icons/dices";
import Focus from "lucide-solid/icons/focus";
import GraduationCap from "lucide-solid/icons/graduation-cap";
import Hammer from "lucide-solid/icons/hammer";
import HeartCrack from "lucide-solid/icons/heart-crack";
import HeartPlus from "lucide-solid/icons/heart-plus";
import Minus from "lucide-solid/icons/minus";
import ScanEye from "lucide-solid/icons/scan-eye";
import Settings from "lucide-solid/icons/settings";
import Shield from "lucide-solid/icons/shield";
import ShieldHalf from "lucide-solid/icons/shield-half";
import Sparkles from "lucide-solid/icons/sparkles";
import X from "lucide-solid/icons/x";
import { Button, Num, Segments, Window } from "../../shared/ui/controls";
import { Glyph, type Icon } from "../../shared/ui/icon";
import { NameButton, Proficiency, RollButton, useCheck } from "./bits";
import { ABILITY_ICON, CONDITION_ICON, SKILL_ICON, TRAINING_ICON, defenseIcon } from "./icons";
import { ABILITIES, ABILITY_LABEL, SKILLS, abilityMod, initiative, isDying, passive, profBonus, saveBonus, signed, skillBonus } from "./rules";
import { useSheet } from "./sheet";
import type { Ability, RollMode } from "./types";

/** Small capitals over or under a number. */
const LABEL = "text-[0.6875rem] leading-tight font-bold tracking-wide uppercase";

/** A framed block with its name at the foot, and a gear that edits it. */
function Block(props: ParentProps<{ title: string; icon: Icon; class?: string; onEdit: () => void }>) {
  return (
    <section class={`frame flex min-h-0 flex-col px-3.5 pt-4 pb-2.5 ${props.class ?? ""}`} aria-label={props.title}>
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">{props.children}</div>
      <footer class="flex shrink-0 items-center justify-center gap-1.5 pt-2">
        <Glyph icon={props.icon} class="size-3.5 text-muted-foreground" />
        <h2 class={LABEL}>{props.title}</h2>
        <button class="rounded text-muted-foreground hover:text-foreground" aria-label={`Edit ${props.title.toLowerCase()}`} title="Edit" onClick={props.onEdit}><Settings class="size-3.5" /></button>
      </footer>
    </section>
  );
}

// ---- the bar

export function SheetBar() {
  const sheet = useSheet();
  const { c, mode, setMode, rolls, setOver } = sheet;
  return (
    <div class="flex flex-wrap items-center gap-x-1 gap-y-1.5 border-b bg-card px-4 py-1.5">
      <Button size="sm" variant="ghost" class="px-2!" disabled={!c.hp || c.hp === c.maxHp || c.hitDiceUsed >= c.level} onClick={sheet.hitDie}><HeartPlus /> Hit die, {c.level - c.hitDiceUsed} of {c.level}</Button>
      <Button size="sm" variant="ghost" class="px-2!" onClick={sheet.shortRest}><Coffee /> Short rest</Button>
      <Button size="sm" variant="ghost" class="px-2!" onClick={sheet.longRest}><BedDouble /> Long rest</Button>
      <button class="ml-auto flex h-8 min-w-0 items-center gap-2 rounded-md px-2 hover:bg-muted" aria-label="All rolls" title="All rolls" onClick={() => setOver({ kind: "rolls" })}>
        <Show when={rolls()[0]} fallback={<><Dices class="size-4 text-muted-foreground" /><span class="text-muted-foreground">Select any bonus to roll it</span></>}>
          {(r) => (
            <span class="flex min-w-0 items-center gap-2" aria-live="polite">
              <Glyph icon={r().icon} /><span class="truncate">{r().what}</span>
              <Show when={r().total !== null}><strong class="text-xl leading-none text-primary tabular-nums">{r().total}</strong></Show>
              <span class="truncate text-xs text-muted-foreground @max-5xl:hidden">{r().detail}</span>
            </span>
          )}
        </Show>
      </button>
      <Segments
        label="Next d20 roll"
        value={mode()}
        onChange={(m) => setMode(m as RollMode)}
        options={[["disadvantage", "Disadv.", "Disadvantage", ChevronsDown], ["normal", "Normal", undefined, Minus], ["advantage", "Adv.", "Advantage", ChevronsUp]]}
      />
    </div>
  );
}

export function RollLog(props: { onClose: () => void }) {
  const { rolls } = useSheet();
  return (
    <Window side icon={Dices} title="Rolls" about="Everything rolled since this sheet was opened, newest first." onClose={props.onClose}>
      <ol class="divide-y" data-rolls>
        <For each={rolls()} fallback={<li class="text-muted-foreground">Select any bonus to roll it.</li>}>
          {(r, i) => (
            <li class="grid grid-cols-[1fr_auto] items-center gap-x-2 py-2">
              <span class="flex items-center gap-1.5"><Glyph icon={r.icon} class="size-3.5 text-muted-foreground" />{r.what}</span>
              <Show when={r.total !== null}><span class={`row-span-2 font-semibold tabular-nums ${i() === 0 ? "text-2xl text-primary" : "text-lg"}`}>{r.total}</span></Show>
              <Show when={r.detail}><span class="col-start-1 text-xs text-muted-foreground">{r.detail}</span></Show>
            </li>
          )}
        </For>
      </ol>
    </Window>
  );
}

/** What needs doing now: death saves and concentration. */
export function Urgent() {
  const sheet = useSheet();
  const { c, edit } = sheet;
  return (
    <>
      <Show when={c.hp === 0}>
        <div class="frame frame-small flex flex-wrap items-center gap-2 px-4 py-2.5 text-destructive" role="status">
          <Activity class="size-4" />
          <span class="mr-auto"><strong>{c.deathBad >= 3 ? "Dead" : c.deathOk >= 3 ? "Stable" : "Dying"}</strong> {c.deathOk} successes, {c.deathBad} failures</span>
          <Show when={isDying(c)}><Button size="sm" onClick={sheet.deathSave}><Dices /> Roll death save</Button></Show>
        </div>
      </Show>
      <Show when={c.concentration}>
        <div class="frame frame-small flex flex-wrap items-center gap-2 px-4 py-2.5">
          <Focus class="size-4 text-primary" />
          <span class="mr-auto">Concentrating on <strong>{c.concentration}</strong></span>
          <Button size="xs" variant="outline" onClick={sheet.concentrationSave}><Dices /> Save, DC {c.concentrationDc}</Button>
          <Button size="xs" variant="ghost" onClick={() => edit((c) => void (c.concentration = null))}><X /> End</Button>
        </div>
      </Show>
    </>
  );
}

// ---- the top row

export function Abilities(props: { class?: string }) {
  const { c } = useSheet();
  const check = useCheck();
  return (
    <section class={`grid grid-cols-6 gap-2 ${props.class ?? ""}`} aria-label="Abilities">
      <For each={ABILITIES}>
        {(a) => (
          <button class="frame frame-small group relative mb-2.5 flex h-22 flex-col items-center pt-2.5" aria-label={`Roll ${ABILITY_LABEL[a]} check ${signed(abilityMod(c, a))}, score ${c.abilities[a]}`} {...check(`${ABILITY_LABEL[a]} check`, () => abilityMod(c, a))}>
            <span class="text-[0.5625rem] leading-tight font-bold text-muted-foreground uppercase">{ABILITY_LABEL[a]}</span>
            <Glyph icon={ABILITY_ICON[a]} class="mt-0.5 size-3 text-muted-foreground" />
            <span class="text-2xl leading-tight font-semibold tabular-nums group-hover:text-primary">{signed(abilityMod(c, a))}</span>
            <span class="absolute -bottom-2.5 z-1 grid h-6 w-11 place-items-center rounded-[50%] border-2 border-primary bg-background text-sm font-semibold tabular-nums">{c.abilities[a]}</span>
          </button>
        )}
      </For>
    </section>
  );
}

/** A framed number between two labels. */
const Plate = (props: { top: string; bottom: string; children: JSX.Element }) => (
  <div class="frame frame-small flex h-22 flex-col items-center justify-between py-2.5 text-center">
    <span class={`${LABEL} text-[0.5625rem]! text-muted-foreground`}>{props.top}</span>
    <span class="text-2xl leading-none font-semibold tabular-nums">{props.children}</span>
    <span class={LABEL}>{props.bottom}</span>
  </div>
);

export function Quick(props: { class?: string }) {
  const { c, edit } = useSheet();
  return (
    <div class={`grid grid-cols-[4.75rem_4.25rem_4rem_minmax(0,1fr)] gap-2 @7xl:gap-2.5 @7xl:grid-cols-[7rem_7rem_5.5rem_minmax(0,1fr)] ${props.class ?? ""}`}>
      <Plate top="Proficiency" bottom="Bonus">{signed(profBonus(c))}</Plate>
      <Plate top="Walking" bottom="Speed">{c.speed}<span class="text-sm font-normal text-muted-foreground"> ft</span></Plate>
      <button class="flex h-22 flex-col items-center gap-1" aria-pressed={c.inspiration} title={c.inspiration ? "Use inspiration" : "Gain inspiration"} onClick={() => edit((c) => void (c.inspiration = !c.inspiration))}>
        <span class="frame frame-small grid h-13 w-full place-items-center"><Sparkles class={`size-6 ${c.inspiration ? "fill-primary text-primary" : "text-muted-foreground/40"}`} /></span>
        <span class={`${LABEL} rounded bg-card px-0.5 text-[0.5625rem]! tracking-normal!`}>Heroic inspiration</span>
      </button>
      <HitPoints />
    </div>
  );
}

function HitPoints() {
  const sheet = useSheet();
  const { c, edit } = sheet;
  const [amount, setAmount] = createSignal(5);
  const small = "h-5.5! w-full px-1! text-[0.625rem]! uppercase [&_svg]:size-3!";
  return (
    <section class="frame frame-small grid h-22 grid-cols-[5rem_minmax(0,1fr)] gap-2 px-3 py-2" aria-label="Hit points">
      <div class="grid content-between">
        <Button size="xs" variant="outline" class={`${small} border-emerald-600/50! text-emerald-700 dark:text-emerald-400`} onClick={() => sheet.heal(amount())}><HeartPlus /> Heal</Button>
        <Num value={amount()} min={0} onChange={setAmount} class="h-5.5! px-1! py-0! text-center" label="Amount" />
        <Button size="xs" variant="outline" class={`${small} border-destructive/50! text-destructive`} onClick={() => sheet.hurt(amount())}><HeartCrack /> Damage</Button>
      </div>
      <div class="grid grid-cols-[1fr_auto_1fr_1fr] content-between justify-items-center gap-x-1 text-center">
        <span class={`${LABEL} text-muted-foreground`}>Current</span><span />
        <span class={`${LABEL} text-muted-foreground`}>Max</span>
        <label for="temp-hp" class={`${LABEL} text-muted-foreground`} title="Goes before your own hit points">Temp</label>
        <span class={`text-2xl leading-none font-semibold tabular-nums ${c.hp <= c.maxHp / 2 ? "text-destructive" : ""}`} data-hp>{c.hp}</span>
        <span class="text-2xl leading-none text-muted-foreground">/</span>
        <span class="text-2xl leading-none font-semibold tabular-nums">{c.maxHp}</span>
        <Num id="temp-hp" value={c.temp} min={0} max={9999} onChange={(n) => edit((c) => void (c.temp = n))} class={`h-7! w-10! px-1! @7xl:w-14! py-0! text-center text-lg font-semibold ${c.temp ? "" : "text-muted-foreground"}`} />
        <h2 class={`${LABEL} col-span-3`}>Hit points</h2>
      </div>
    </section>
  );
}

// ---- over the tabs

export function Combat() {
  const { c } = useSheet();
  const check = useCheck();
  return (
    <div class="grid shrink-0 grid-cols-[6rem_5rem_minmax(0,1fr)] items-center gap-3">
      <button class="group grid justify-items-center gap-1" aria-label={`Roll initiative ${signed(initiative(c))}`} {...check("Initiative", () => initiative(c))}>
        <span class={`${LABEL} rounded bg-card px-1`}>Initiative</span>
        <span class="relative grid h-15 w-full place-items-center">
          <svg class="absolute inset-0 size-full fill-card stroke-primary" viewBox="0 0 96 60" preserveAspectRatio="none" aria-hidden="true">
            <path d="M20 2H76L94 30L76 58H20L2 30Z" stroke-width="3" /><path d="M23 7H73L88 30L73 53H23L8 30Z" fill="none" stroke-opacity=".5" />
          </svg>
          <span class="relative text-2xl font-semibold tabular-nums group-hover:text-primary">{signed(initiative(c))}</span>
        </span>
      </button>
      <div class="relative flex h-22 flex-col items-center pt-4" role="group" aria-label={`Armor class ${c.ac}`}>
        <svg class="absolute inset-0 size-full fill-card stroke-primary" viewBox="0 0 80 88" preserveAspectRatio="none" aria-hidden="true">
          <path d="M40 2L52 9L76 12V46C76 66 58 79 40 86C22 79 4 66 4 46V12L28 9Z" stroke-width="3" /><path d="M40 8L53 14L71 16V46C71 62 56 74 40 80C24 74 9 62 9 46V16L27 14Z" fill="none" stroke-opacity=".5" />
        </svg>
        <span class="relative text-[0.5625rem] font-bold text-muted-foreground uppercase">Armor</span>
        <span class="relative text-2xl leading-tight font-semibold tabular-nums">{c.ac}</span>
        <span class="relative text-[0.5625rem] font-bold text-muted-foreground uppercase">Class</span>
      </div>
      <div class="frame frame-small grid h-22 grid-cols-2 divide-x py-2.5">
        <Listing title="Defenses" icon={Shield} kind="defenses" names={c.defenses} empty="Resistances, immunities or vulnerabilities" iconOf={defenseIcon} />
        <Listing title="Conditions" icon={Activity} kind="conditions" names={c.conditions} empty="Add active conditions" iconOf={(n) => CONDITION_ICON[n] ?? Activity} bad />
      </div>
    </div>
  );
}

/** Half of the defenses and conditions block. All of it opens the list. */
function Listing(props: { title: string; icon: Icon; kind: "defenses" | "conditions"; names: string[]; empty: string; iconOf: (name: string) => Icon; bad?: boolean }) {
  const { detail } = useSheet();
  return (
    <button class="flex min-h-0 flex-col items-start gap-1 overflow-y-auto px-3.5 text-left" aria-label={`Edit ${props.kind}`} onClick={() => detail({ kind: props.kind })}>
      <span class={`${LABEL} flex items-center gap-1`}><Glyph icon={props.icon} class="size-3.5 text-muted-foreground" />{props.title}</span>
      <span class="flex flex-wrap gap-1">
        <For each={props.names} fallback={<span class="text-xs text-muted-foreground">{props.empty}</span>}>
          {(name) => (
            <span class={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${props.bad ? "bg-destructive/10 text-destructive dark:bg-destructive/20" : "bg-secondary text-secondary-foreground"}`}>
              <Glyph icon={props.iconOf(name)} class="size-3" />{name}
            </span>
          )}
        </For>
      </span>
    </button>
  );
}

// ---- the left side

const PILL = "flex items-center rounded-full border border-primary/50";
const CAP = "rounded-full border border-primary/50 bg-background text-center font-semibold tabular-nums";

export function Saves() {
  const { c, detail, setOver } = useSheet();
  const check = useCheck();
  // Down, then across: strength, dexterity and constitution on the left.
  const order: Ability[] = ["str", "int", "dex", "wis", "con", "cha"];
  return (
    <Block title="Saving throws" icon={ShieldHalf} class="shrink-0" onEdit={() => setOver({ kind: "character" })}>
      <ul class="grid grid-cols-2 gap-x-2 gap-y-2">
        <For each={order}>
          {(a) => (
            <li class={`${PILL} h-7.5 gap-1 pl-1.5`}>
              <Proficiency times={c.saveProf.includes(a) ? 1 : 0} />
              <Glyph icon={ABILITY_ICON[a]} class="size-3 text-muted-foreground" />
              <NameButton name={a} class="text-xs font-bold uppercase" label={`${ABILITY_LABEL[a]} save details`} onClick={() => detail({ kind: "save", ability: a })} />
              <button class={`${CAP} -my-px -mr-px ml-auto h-7.5 w-8.5 shrink-0 hover:bg-primary hover:text-primary-foreground`} aria-label={`Roll ${ABILITY_LABEL[a]} save ${signed(saveBonus(c, a))}`} {...check(`${ABILITY_LABEL[a]} save`, () => saveBonus(c, a))}>{signed(saveBonus(c, a))}</button>
            </li>
          )}
        </For>
      </ul>
    </Block>
  );
}

export function Senses() {
  const { c, setOver } = useSheet();
  return (
    <Block title="Senses" icon={ScanEye} class="shrink-0" onEdit={() => setOver({ kind: "character" })}>
      <dl class="grid gap-2">
        <For each={["Perception", "Investigation", "Insight"]}>
          {(s) => (
            <div class={`${PILL} h-7.5 flex-row-reverse justify-end gap-2 pr-3`}>
              <dt class={`${LABEL} flex min-w-0 items-center gap-1.5 text-[0.625rem]!`}><Glyph icon={SKILL_ICON[s]} class="size-3 text-muted-foreground" />Passive {s}</dt>
              <dd class={`${CAP} -my-px -ml-px grid h-7.5 w-10 shrink-0 place-items-center`}>{passive(c, s)}</dd>
            </div>
          )}
        </For>
      </dl>
    </Block>
  );
}

export function Training() {
  const { c, setOver } = useSheet();
  return (
    <Block title="Proficiencies & training" icon={Hammer} class="flex-1 @5xl:min-h-36" onEdit={() => setOver({ kind: "character" })}>
      <dl class="divide-y">
        <For each={["armor", "weapons", "tools", "languages"] as const}>
          {(t) => (
            <div class="py-1.5 first:pt-0">
              <dt class={`${LABEL} flex items-center gap-1.5 text-muted-foreground`}><Glyph icon={TRAINING_ICON[t]} class="size-3" />{t}</dt>
              <dd class="text-[0.8125rem]">{c.training[t] || "None"}</dd>
            </div>
          )}
        </For>
      </dl>
    </Block>
  );
}

export function Skills(props: { class?: string }) {
  const { c, detail, setOver } = useSheet();
  const COLUMNS = "grid grid-cols-[1.5rem_1.75rem_minmax(0,1fr)_2.25rem] items-center gap-x-1";
  return (
    <Block title="Skills" icon={GraduationCap} class={props.class} onEdit={() => setOver({ kind: "character" })}>
      <div class={`${COLUMNS} shrink-0 pb-1 text-[0.5625rem] font-bold text-muted-foreground uppercase`} aria-hidden="true"><span>Prof</span><span>Mod</span><span>Skill</span><span class="text-right">Bonus</span></div>
      <ul class="flex flex-1 flex-col">
        <For each={Object.entries(SKILLS)}>
          {([name, s]) => (
            <li class={`${COLUMNS} min-h-6 flex-1 text-[0.8125rem]`}>
              <span class="flex pl-1.5"><Proficiency times={c.expertise.includes(name) ? 2 : c.skillProf.includes(name) ? 1 : 0} /></span>
              <span class="text-[0.6875rem] font-semibold text-muted-foreground uppercase">{s.ability}</span>
              <span class="flex min-w-0 items-center gap-1 self-stretch border-b"><Glyph icon={SKILL_ICON[name]} class="size-3.5 text-muted-foreground" /><NameButton name={name} onClick={() => detail({ kind: "skill", name })} /></span>
              <span class="-ml-1 flex items-center justify-end self-stretch border-b"><RollButton what={name} bonus={skillBonus(c, name)} /></span>
            </li>
          )}
        </For>
      </ul>
    </Block>
  );
}
