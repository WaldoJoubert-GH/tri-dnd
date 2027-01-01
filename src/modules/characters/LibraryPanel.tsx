// The free rules, to look things up in. Over a sheet it also adds them, and stays open so several can be added in a row.

import { For, Show, createMemo, createSignal, useContext, type JSX } from "solid-js";
import BookOpen from "lucide-solid/icons/book-open";
import Check from "lucide-solid/icons/check";
import Pencil from "lucide-solid/icons/pencil";
import Plus from "lucide-solid/icons/plus";
import { Button, Segments, Select, Text, Window } from "../../shared/ui/controls";
import { FORMS } from "./entries";
import { classNamed, library, picksFrom, weaponAttack } from "./library";
import { LIST_ICON } from "./icons";
import { SheetContext, useSheet } from "./sheet";
import { newId } from "./starters";
import type { Character, EntryList } from "./types";

/** The lists the free rules have entries for. */
export type Browsable = Exclude<EntryList, "resources">;
export const isBrowsable = (list: EntryList): list is Browsable => list !== "resources";

interface Found {
  name: string;
  note: string;
  text: string;
  /** What the first menu narrows it down by. */
  groups: string[];
  level?: number;
  /** The entry as it goes on the sheet. */
  entry: (c: Character) => { id: string; name: string };
}

const levelName = (l: number) => (l ? `Level ${l}` : "Cantrip");

const ENTRIES: Record<Browsable, () => Found[]> = {
  spells: () => library.spells.map(({ classes, ...s }) => ({
    name: s.name, text: s.text, groups: classes, level: s.level,
    note: [levelName(s.level), s.range, s.dice && `${s.dice} ${s.type}`, s.concentration && "concentration"].filter(Boolean).join(", "),
    entry: () => ({ ...s, id: newId() }),
  })),
  attacks: () => library.weapons.map((w) => ({
    name: w.name, text: w.text, groups: [w.simple ? "Simple" : "Martial", w.ranged ? "Ranged" : "Melee"],
    note: `${w.simple ? "Simple" : "Martial"}, ${w.range}, ${w.dice} ${w.type}`,
    entry: (c) => weaponAttack(c, w),
  })),
  items: () => library.gear.map((g) => ({ name: g.name, note: g.kind, text: g.text, groups: [g.kind], entry: () => ({ id: newId(), name: g.name, qty: 1, equipped: false }) })),
  features: () => [
    ...library.feats.map((f) => ({ name: f.name, text: f.text, from: "Feats", note: `${f.kind} feat` })),
    ...library.species.flatMap((s) => s.traits.filter((t) => t.name !== "Size").map((t) => ({ ...t, from: s.name, note: s.name }))),
    ...library.classes.flatMap((k) => [
      ...k.features.map((f) => ({ ...f, from: k.name, note: `${k.name} level ${f.level}` })),
      ...k.subclasses.flatMap((s) => s.features.map((f) => ({ ...f, from: k.name, note: `${s.name}, ${k.name} level ${f.level}` }))),
    ]),
  ].map((f) => ({ name: f.name, text: f.text, note: f.note, groups: [f.from], entry: () => ({ id: newId(), name: f.name, text: f.text }) })),
};

const TITLE: Record<Browsable, string> = { spells: "Add spells", attacks: "Add weapon attacks", items: "Add items", features: "Add features" };

/** The rules on their own, with no sheet open. */
export function RulesPanel(props: { onClose: () => void }) {
  const [list, setList] = createSignal<Browsable>("spells");
  return (
    <Window side wide icon={BookOpen} title="Rules" about="The 2024 free rules. Open a character to add from them." onClose={props.onClose}>
      <Segments
        label="Show" class="mb-8 w-full!" value={list()} onChange={(v) => setList(v as Browsable)}
        options={[["spells", "Spells", undefined, LIST_ICON.spells], ["attacks", "Weapons", undefined, LIST_ICON.attacks], ["items", "Gear", undefined, LIST_ICON.items], ["features", "Features and feats", undefined, LIST_ICON.features]]}
      />
      <Show when={list()} keyed>{(l) => <Finder list={l} />}</Show>
    </Window>
  );
}

export function LibraryPanel(props: { list: Browsable; onClose: () => void }) {
  const { c, edit, editEntry } = useSheet();
  const { list } = props;
  const cls = classNamed(picksFrom(c, false).className);
  const has = (name: string) => (c[list] as { name: string }[]).some((e) => e.name === name);

  const add = (f: Found) => edit((c) => {
    const own = list === "items" ? c.items.find((i) => i.name === f.name) : undefined;
    if (own) own.qty++;
    else (c[list] as unknown[]).push(f.entry(c));
  });

  const about = () => {
    if (list === "attacks") return "To hit and damage are worked out from the character's abilities and training now.";
    const known = cls?.cantrips[c.level - 1], prepared = cls?.prepared[c.level - 1];
    if (list !== "spells" || !prepared) return "From the 2024 free rules.";
    return `A level ${c.level} ${cls!.name} ${known ? `knows ${known} cantrips and ` : ""}prepares ${prepared} spells.`;
  };

  return (
    <Window
      side wide
      icon={BookOpen}
      title={TITLE[list]}
      about={about()}
      onClose={props.onClose}
      footer={
        <>
          <Button variant="outline" class="mr-auto" onClick={() => editEntry(list)}><Pencil /> Write your own {FORMS[list].noun}</Button>
          <Button onClick={props.onClose}><Check /> Done</Button>
        </>
      }
    >
      <Finder list={list}>
        {(f) => (
          <Show
            when={list === "items" || !has(f.name)}
            fallback={<span class="flex h-8 items-center gap-1 px-2.5 text-muted-foreground"><Check class="size-4" /> Added</span>}
          >
            <Button size="sm" variant="outline" aria-label={`Add ${f.name}`} onClick={() => add(f)}><Plus /> {list === "items" && has(f.name) ? `Add (${c.items.find((i) => i.name === f.name)!.qty})` : "Add"}</Button>
          </Show>
        )}
      </Finder>
    </Window>
  );
}

/** The search and what it finds, each with the controls it's given. */
function Finder(props: { list: Browsable; children?: (f: Found) => JSX.Element }) {
  const { list } = props;
  const sheet = useContext(SheetContext);
  // Feats are added from their own panel, which also makes their changes to the sheet.
  const all = ENTRIES[list]().filter((f) => !(sheet && f.groups.includes("Feats")));
  const groups = [...new Set(all.flatMap((f) => f.groups))];
  if (list !== "features") groups.sort();
  const own = sheet && list === "spells" ? picksFrom(sheet.c, false).className : "";

  const [find, setFind] = createSignal("");
  const [group, setGroup] = createSignal(groups.includes(own) ? own : "");
  const [level, setLevel] = createSignal("");
  const shown = createMemo(() => {
    const words = find().trim().toLowerCase();
    return all.filter((f) => (!group() || f.groups.includes(group())) && (!level() || f.level === Number(level())) && f.name.toLowerCase().includes(words));
  });

  return (
    <>
      <div class="sticky -top-4 z-1 -mx-4 -mt-4 flex gap-2 border-b bg-popover p-4">
        <Text class="min-w-0 flex-1" type="search" placeholder="Find by name" aria-label="Find by name" value={find()} onInput={(e) => setFind(e.currentTarget.value)} />
        <Select class="w-44!" label="Show only" value={group()} onChange={setGroup} options={[["", list === "spells" ? "Any class" : "Everything"], ...groups.map((g): [string, string] => [g, g])]} />
        <Show when={list === "spells"}>
          <Select class="w-32!" label="Spell level" value={level()} onChange={setLevel} options={[["", "Any level"], ...Array.from({ length: 10 }, (_, l): [string, string] => [String(l), levelName(l)])]} />
        </Show>
      </div>
      <ul class="divide-y">
        <For each={shown()} fallback={<li class="py-4 text-muted-foreground">Nothing matches.</li>}>
          {(f) => (
            <li class="flex items-start gap-3 py-2">
              <details class="min-w-0 flex-1">
                <summary class="cursor-pointer"><span class="font-medium">{f.name}</span> <span class="text-xs text-muted-foreground">{f.note}</span></summary>
                <p class="py-2 text-[0.8125rem] whitespace-pre-line text-muted-foreground">{f.text || "The rules say nothing more about it."}</p>
              </details>
              {props.children?.(f)}
            </li>
          )}
        </For>
      </ul>
    </>
  );
}
