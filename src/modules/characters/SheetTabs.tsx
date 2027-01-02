// The middle of the sheet: actions, spells, inventory, features, roleplay and notes.

import { For, Match, Show, Switch, createSignal, type JSX } from "solid-js";
import Minus from "lucide-solid/icons/minus";
import Pencil from "lucide-solid/icons/pencil";
import Plus from "lucide-solid/icons/plus";
import Backpack from "lucide-solid/icons/backpack";
import BookOpen from "lucide-solid/icons/book-open";
import BatteryMedium from "lucide-solid/icons/battery-medium";
import Coins from "lucide-solid/icons/coins";
import Drama from "lucide-solid/icons/drama";
import Medal from "lucide-solid/icons/medal";
import Layers from "lucide-solid/icons/layers";
import LayoutGrid from "lucide-solid/icons/layout-grid";
import NotebookPen from "lucide-solid/icons/notebook-pen";
import Search from "lucide-solid/icons/search";
import Shirt from "lucide-solid/icons/shirt";
import Star from "lucide-solid/icons/star";
import Swords from "lucide-solid/icons/swords";
import Target from "lucide-solid/icons/target";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import ShieldHalf from "lucide-solid/icons/shield-half";
import { Button, FIELD, Num, Text } from "../../shared/ui/controls";
import { Glyph, type Icon } from "../../shared/ui/icon";
import { AttackControls, CastControls, DiceText, Heading, NameButton, Pips, Row } from "./bits";
import { COSTS, FORMS } from "./entries";
import { openSlots } from "./feats";
import { COST_ICON, LIST_ICON, damageIcon } from "./icons";
import { formatDice, signed, spellAttack, spellDc, spellDice } from "./rules";
import { isBrowsable } from "./LibraryPanel";
import { Roleplay } from "./Roleplay";
import { useSheet } from "./sheet";
import type { EntryList, Spell } from "./types";

const TABS = ["actions", "spells", "inventory", "features", "roleplay", "notes"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], string> = { actions: "Actions", spells: "Spells", inventory: "Inventory", features: "Features & traits", roleplay: "Roleplay", notes: "Notes" };
/** What anyone can do with an action, from the free rules. */
const IN_COMBAT = "Attack, Dash, Disengage, Dodge, Grapple, Help, Hide, Improvise, Influence, Magic, Ready, Search, Shove, Study, Utilize";
const TAB_ICON: Record<(typeof TABS)[number], Icon> = { actions: Swords, spells: WandSparkles, inventory: Backpack, features: Star, roleplay: Drama, notes: NotebookPen };
const FILTERS: [value: string, label: string, icon: Icon][] = [
  ["all", "All", LayoutGrid], ["attacks", "Attacks", Swords],
  ...COSTS.map(([cost, label]): [string, string, Icon] => [cost, cost === "other" ? "Other" : label, COST_ICON[cost]]),
  ["limited", "Limited use", BatteryMedium],
];

/** The columns of the attacks. Notes join them when there is room. */
const ATTACK = "grid grid-cols-[minmax(0,1fr)_4.5rem_4rem_7rem_2rem] items-center gap-2 @3xl:grid-cols-[minmax(0,1fr)_5rem_4.5rem_7.5rem_minmax(0,1.5fr)_2rem]";

const ListHeading = (props: { title: string; icon: Icon; list?: EntryList }) => (
  <Heading icon={props.icon} title={props.title}><Show when={props.list}>{(list) => <Add list={list()} />}</Show></Heading>
);

function Add(props: { list: EntryList }) {
  const { editEntry, browse } = useSheet();
  return (
    <span class="flex items-center gap-1 text-muted-foreground">
      <Show when={isBrowsable(props.list)}><Button size="xs" variant="outline" class="text-foreground" aria-label={`Browse the rules to add ${FORMS[props.list].noun}s`} onClick={() => browse(props.list)}><BookOpen /> Browse rules</Button></Show>
      <Button size="xs" variant="ghost" onClick={() => editEntry(props.list)}><Plus /> Add {FORMS[props.list].noun}</Button>
    </span>
  );
}

const Empty = (props: { text: string }) => <li class="py-2 text-muted-foreground">{props.text}</li>;

function Rows<T>(props: { of: T[]; empty: string; children: (item: T) => JSX.Element }) {
  return <ul class="divide-y"><For each={props.of} fallback={<Empty text={props.empty} />}>{props.children}</For></ul>;
}

function SpellRow(props: { spell: Spell }) {
  const { c, detail, editEntry } = useSheet();
  const note = () => {
    const dice = spellDice(props.spell, props.spell.level, c.level);
    return [COSTS.find(([v]) => v === props.spell.cost)?.[1], props.spell.range, dice && `${formatDice(dice)} ${props.spell.type}`, props.spell.concentration && "concentration"].filter(Boolean).join(", ");
  };
  return (
    <Row icon={damageIcon(props.spell.type, LIST_ICON.spells)} name={props.spell.name} note={note()} onOpen={() => detail({ kind: "spell", id: props.spell.id })} onEdit={() => editEntry("spells", props.spell.id)}>
      <CastControls spell={props.spell} />
    </Row>
  );
}

function Actions() {
  const { c, edit, detail, editEntry } = useSheet();
  const [filter, setFilter] = createSignal("all");
  const shows = (f: string) => filter() === "all" || filter() === f;
  return (
    <>
      <div class="flex flex-wrap gap-1.5 pt-3" role="group" aria-label="Show">
        <For each={FILTERS}>
          {([value, label, icon]) => <button aria-pressed={filter() === value} class="inline-flex items-center gap-1 rounded bg-secondary px-2 py-1 text-[0.6875rem] font-bold text-muted-foreground uppercase hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={() => setFilter(value)}><Glyph icon={icon} class="size-3" />{label}</button>}
        </For>
      </div>
      <Show when={shows("attacks")}>
        <ListHeading icon={LIST_ICON.attacks} title="Attacks" list="attacks" />
        <Show when={c.attacks.length}>
          <div class={`${ATTACK} pt-2 text-[0.625rem] font-bold uppercase`} aria-hidden="true"><span class="pl-6">Attack</span><span>Range</span><span>Hit</span><span>Damage</span><span class="hidden @3xl:block">Notes</span></div>
        </Show>
        <Rows of={c.attacks} empty="No attacks yet.">
          {(a) => (
            <li class={`${ATTACK} py-1.5`}>
              <div class="flex min-w-0 items-center gap-2">
                <Glyph icon={damageIcon(a.type, LIST_ICON.attacks)} />
                <div class="grid min-w-0"><NameButton name={a.name} class="font-medium" onClick={() => detail({ kind: "attack", id: a.id })} /><span class="truncate text-xs text-muted-foreground capitalize">{a.type}</span></div>
              </div>
              <span class="font-medium">{a.range}</span>
              <AttackControls attack={a} />
              <p class="hidden truncate text-xs text-muted-foreground @3xl:block">{a.text}</p>
              <Button size="icon" variant="ghost" class="text-muted-foreground" aria-label={`Edit ${a.name}`} onClick={() => editEntry("attacks", a.id)}><Pencil /></Button>
            </li>
          )}
        </Rows>
        <div class="grid gap-3 pt-2 text-[0.8125rem]">
          <div><h3 class="font-bold">Actions in combat</h3><p class="mt-1 border-l-2 pl-3 text-muted-foreground">{IN_COMBAT}</p></div>
          <For each={c.attacks.filter((a) => a.text)}>{(a) => <div><h3 class="font-bold">{a.name}</h3><p class="whitespace-pre-line"><DiceText text={a.text} what={a.name} /></p></div>}</For>
        </div>
      </Show>
      <For each={COSTS}>
        {([cost, label]) => {
          const spells = () => c.spells.filter((s) => s.cost === cost);
          return (
            <Show when={shows(cost) && (spells().length || filter() === cost)}>
              <ListHeading icon={COST_ICON[cost]} title={cost === "other" ? "Other spells" : `${label} spells`} list="spells" />
              <Rows of={spells()} empty="None yet.">{(s) => <SpellRow spell={s} />}</Rows>
            </Show>
          );
        }}
      </For>
      <Show when={shows("limited")}>
        <ListHeading icon={LIST_ICON.resources} title="Limited use" list="resources" />
        <Rows of={c.resources} empty="Nothing with limited uses yet.">
          {(r) => (
            <Row icon={LIST_ICON.resources} name={r.name} rules note={`${r.text}${r.text ? "\n" : ""}Back on a ${r.reset} rest`} onEdit={() => editEntry("resources", r.id)}>
              <Pips
                max={r.max}
                left={r.max - r.used}
                label={r.name}
                onPick={(i) => edit((c) => {
                  const own = c.resources.find((x) => x.id === r.id)!;
                  own.used = own.max - (i < own.max - own.used ? i : i + 1);
                })}
              />
            </Row>
          )}
        </Rows>
      </Show>
    </>
  );
}

function Spells() {
  const { c, slots, slotsLeft, pickSlot } = useSheet();
  const [find, setFind] = createSignal("");
  const at = (level: number) => c.spells.filter((s) => s.level === level && s.name.toLowerCase().includes(find().trim().toLowerCase()));
  const levels = () => Array.from({ length: 10 }, (_, l) => l).filter((l) => at(l).length);
  return (
    <>
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3">
        <Show when={slots().length} fallback={<span class="text-muted-foreground">No spell slots. Choose a type of caster under Edit.</span>}>
          <For each={slots().map((_, i) => i + 1).filter((l) => slots()[l - 1] > 0)}>
            {(l) => <span class="flex items-center gap-2"><Layers class="size-4 text-muted-foreground" /> Level {l} <Pips max={slots()[l - 1]} left={slotsLeft(l)} label={`Level ${l} slot`} onPick={(i) => pickSlot(l, i)} /></span>}
          </For>
        </Show>
      </div>
      <div class="flex flex-wrap items-center gap-3 pt-3">
        <span class="relative">
          <Search class="pointer-events-none absolute top-2 left-2 size-4 text-muted-foreground" />
          <Text class="h-8! w-44! pl-8!" placeholder="Find a spell" aria-label="Find a spell" value={find()} onInput={(e) => setFind(e.currentTarget.value)} />
        </span>
        <span class="flex items-center gap-1 text-muted-foreground"><ShieldHalf class="size-4" /> Save DC {spellDc(c)}</span>
        <span class="flex items-center gap-1 text-muted-foreground"><Target class="size-4" /> Spell attack {signed(spellAttack(c))}</span>
        <span class="ml-auto"><Add list="spells" /></span>
      </div>
      <For each={levels()} fallback={<p class="py-4 text-muted-foreground">{c.spells.length ? "No spell matches." : "No spells yet."}</p>}>
        {(l) => (
          <>
            <ListHeading icon={l ? Layers : LIST_ICON.spells} title={l ? `Level ${l}` : "Cantrips"} />
            <Rows of={at(l)} empty="">{(s) => <SpellRow spell={s} />}</Rows>
          </>
        )}
      </For>
    </>
  );
}

function Inventory() {
  const { c, edit, editEntry } = useSheet();
  const change = (id: string, run: (item: (typeof c.items)[number]) => void) => edit((c) => run(c.items.find((x) => x.id === id)!));
  return (
    <>
      <div class="flex items-center gap-2 pt-3">
        <label class="flex items-center gap-2"><Coins class="size-4 text-muted-foreground" /> Gold <Num class="h-8! w-28!" min={0} value={c.gold} onChange={(n) => edit((c) => void (c.gold = n))} /></label>
        <span class="ml-auto"><Add list="items" /></span>
      </div>
      <Rows of={c.items} empty="Nothing carried yet.">
        {(item) => (
          <Row icon={LIST_ICON.items} name={item.name} onEdit={() => editEntry("items", item.id)}>
            <Button size="sm" variant={item.equipped ? "secondary" : "ghost"} aria-pressed={item.equipped} onClick={() => change(item.id, (x) => (x.equipped = !x.equipped))}><Shirt /> {item.equipped ? "Equipped" : "Equip"}</Button>
            <Button size="icon" variant="outline" aria-label={`One fewer ${item.name}`} disabled={item.qty < 1} onClick={() => change(item.id, (x) => x.qty--)}><Minus /></Button>
            <span class="w-8 text-center tabular-nums">{item.qty}</span>
            <Button size="icon" variant="outline" aria-label={`One more ${item.name}`} onClick={() => change(item.id, (x) => x.qty++)}><Plus /></Button>
          </Row>
        )}
      </Rows>
    </>
  );
}

function Features() {
  const { c, editEntry, chooseFeat, writeFeat } = useSheet();
  /** The ones shown in full. Selecting a name opens or closes it. */
  const [open, setOpen] = createSignal<string[]>([]);
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  return (
    <>
      <Heading icon={Medal} title="Feats">
        <span class="flex items-center gap-1">
          <Button size="xs" variant="outline" onClick={() => chooseFeat()}><Plus /> Add feat</Button>
          <Button size="xs" variant="ghost" class="text-muted-foreground" onClick={writeFeat}><Pencil /> Homebrew feat</Button>
        </span>
      </Heading>
      <ul class="divide-y">
        <For each={openSlots(c)}>
          {(s) => (
            <li class="flex items-center gap-3 py-2">
              <Glyph icon={Medal} />
              <div class="min-w-0 flex-1"><p class="font-medium">{s.label}</p><p class="text-xs text-muted-foreground">{s.only ?? `${s.kind} feat`}, not chosen yet</p></div>
              <Button size="sm" aria-label={`Choose ${s.label}`} onClick={() => chooseFeat(s.id)}><Plus /> Choose</Button>
            </li>
          )}
        </For>
        <For each={c.features.filter((f) => f.feat)} fallback={<Show when={!openSlots(c).length}><Empty text="No feats yet." /></Show>}>
          {(f) => <Row icon={Medal} name={f.name} rules note={f.text} short={!open().includes(f.id)} onOpen={() => toggle(f.id)} onEdit={() => editEntry("features", f.id)} />}
        </For>
      </ul>
      <ListHeading icon={LIST_ICON.features} title="Features and traits" list="features" />
      <Rows of={c.features.filter((f) => !f.feat)} empty="No features yet.">{(f) => <Row icon={LIST_ICON.features} name={f.name} rules note={f.text} short={!open().includes(f.id)} onOpen={() => toggle(f.id)} onEdit={() => editEntry("features", f.id)} />}</Rows>
    </>
  );
}

export function SheetTabs(props: { class?: string }) {
  const { c, edit } = useSheet();
  const [tab, setTab] = createSignal<(typeof TABS)[number]>("actions");
  let list!: HTMLDivElement;
  /** Arrow keys move between tabs. */
  const move = (e: KeyboardEvent) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    const i = (TABS.indexOf(tab()) + by + TABS.length) % TABS.length;
    setTab(TABS[i]);
    (list.children[i] as HTMLElement).focus();
  };
  return (
    <section class={`frame flex min-h-0 flex-col p-2 ${props.class ?? ""}`}>
      <div class="px-3 pt-1.5">
        <div ref={list} role="tablist" class="flex flex-wrap gap-x-4" onKeyDown={move}>
          <For each={TABS}>
            {(t) => (
              <button
                role="tab"
                aria-selected={tab() === t}
                tabIndex={tab() === t ? 0 : -1}
                class="inline-flex items-center gap-1 border-b-2 border-transparent py-1.5 text-xs font-bold text-muted-foreground uppercase hover:text-foreground aria-selected:border-primary aria-selected:text-foreground"
                onClick={() => setTab(t)}
              >
                <Glyph icon={TAB_ICON[t]} class="size-3.5" />{TAB_LABEL[t]}
                <Show when={t === "features" && openSlots(c).length}>{(n) => <span class="rounded-full bg-primary px-1.5 text-[0.625rem] text-primary-foreground" title="Feats to choose">{n()}<span class="sr-only"> feats to choose</span></span>}</Show>
              </button>
            )}
          </For>
        </div>
      </div>
      <div role="tabpanel" aria-label={TAB_LABEL[tab()]} class="@container min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <Switch>
          <Match when={tab() === "actions"}><Actions /></Match>
          <Match when={tab() === "spells"}><Spells /></Match>
          <Match when={tab() === "inventory"}><Inventory /></Match>
          <Match when={tab() === "features"}><Features /></Match>
          <Match when={tab() === "roleplay"}><Roleplay /></Match>
          <Match when={tab() === "notes"}>
            <textarea class={`${FIELD} mt-3 h-auto! min-h-80 resize-y`} placeholder="Allies, clues, things to remember" aria-label="Notes" value={c.notes} onInput={(e) => { const notes = e.currentTarget.value; edit((c) => void (c.notes = notes)); }} />
          </Match>
        </Switch>
      </div>
    </section>
  );
}
