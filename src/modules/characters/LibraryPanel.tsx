// The free rules and added books, to look things up in. Over a sheet it also adds them, and stays open so several can be added in a row.

import { For, Show, createMemo, createSignal, onMount, useContext, type JSX } from "solid-js";
import BookOpen from "lucide-solid/icons/book-open";
import ChevronDown from "lucide-solid/icons/chevron-down";
import Check from "lucide-solid/icons/check";
import Library from "lucide-solid/icons/library";
import Pencil from "lucide-solid/icons/pencil";
import Plus from "lucide-solid/icons/plus";
import { Button, Segments, Select, Text, Window } from "../../shared/ui/controls";
import { attempt } from "../../shared/ui/toast";
import { DiceText } from "./bits";
import { BooksPanel } from "./BooksPanel";
import { FREE, books, credited, freeRules, loadBooks, setSource, source, type Book } from "./books";
import { FORMS } from "./entries";
import { takeFeat } from "./feats";
import { classNamed, library, picksFrom, weaponAttack } from "./library";
import { LIST_ICON } from "./icons";
import { HOMEBREW, spellKind } from "./rules";
import { SheetContext, useSheet } from "./sheet";
import { newId } from "./starters";
import type { Character, EntryList } from "./types";

/** The lists the books have entries for. */
export type Browsable = Exclude<EntryList, "resources">;
export const isBrowsable = (list: EntryList): list is Browsable => list !== "resources";

interface Found {
  name: string;
  note: string;
  text: string;
  /** What the first menu narrows it down by. */
  groups: string[];
  level?: number;
  school?: string;
  /** The book it's from. */
  book: Book;
  /** The entry as it goes on the sheet. */
  entry: (c: Character) => { id: string; name: string };
  /** For a homebrew feat, which also brings its bonuses. */
  take?: (c: Character) => void;
}

const levelName = (l: number) => (l ? `Level ${l}` : "Cantrip");

const ENTRIES: Record<Browsable, (b: Book) => Omit<Found, "book">[]> = {
  spells: (b) => b.spells.map(({ classes, subclasses = [], feats = [], ...s }) => ({
    name: s.name, text: s.text, groups: [...new Set([...classes, ...subclasses, ...feats])], level: s.level, school: s.school,
    note: [spellKind(s.level, s.school), s.range, s.dice && `${s.dice} ${s.type}`, s.concentration && "concentration"].filter(Boolean).join(", "),
    entry: () => ({ ...s, text: credited(s.text, b), id: newId() }),
  })),
  attacks: (b) => b.weapons.map((w) => ({
    name: w.name, text: w.text, groups: [w.simple ? "Simple" : "Martial", w.ranged ? "Ranged" : "Melee"],
    note: `${w.simple ? "Simple" : "Martial"}, ${w.range}, ${w.dice} ${w.type}`,
    entry: (c) => weaponAttack(c, { ...w, text: credited(w.text, b) }),
  })),
  items: (b) => b.gear.map((g) => ({ name: g.name, note: g.kind, text: g.text, groups: [g.kind], entry: () => ({ id: newId(), name: g.name, qty: 1, equipped: false }) })),
  features: (b) => [
    ...b.feats.map((f) => ({
      name: f.name, text: f.text, from: "Feats", note: f.kind ? `${f.kind} feat` : "Feat",
      take: f.numbers && ((c: Character) => takeFeat(c, { name: f.name, kind: HOMEBREW, text: credited(f.text, b) }, { numbers: f.numbers })),
    })),
    ...(b.features ?? []),
    ...(b.key === FREE ? [
      ...library.species.flatMap((s) => s.traits.filter((t) => t.name !== "Size").map((t) => ({ ...t, from: s.name, note: s.name }))),
      ...library.classes.flatMap((k) => [
        ...k.features.map((f) => ({ ...f, from: k.name, note: `${k.name} level ${f.level}` })),
        ...k.subclasses.flatMap((s) => s.features.map((f) => ({ ...f, from: k.name, note: `${s.name}, ${k.name} level ${f.level}` }))),
      ]),
    ] : []),
  ].map((f: { name: string; text: string; from: string; note: string; take?: Found["take"] }) => ({ name: f.name, text: f.text, note: f.note, take: f.take, groups: [f.from], entry: () => ({ id: newId(), name: f.name, text: credited(f.text, b) }) })),
};

const TITLE: Record<Browsable, string> = { spells: "Add spells", attacks: "Add weapon attacks", items: "Add items", features: "Add features" };

/** The rules on their own, with no sheet open. */
export function RulesPanel(props: { onClose: () => void }) {
  const [list, setList] = createSignal<Browsable>("spells");
  return (
    <Window side wide icon={BookOpen} title="Rules" about="Open a character to add from them." onClose={props.onClose}>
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
    else if (f.take) f.take(c);
    else (c[list] as unknown[]).push(f.entry(c));
  });

  const about = () => {
    if (list === "attacks") return "To hit and damage are worked out from the character's abilities and training now.";
    const known = cls?.cantrips[c.level - 1], prepared = cls?.prepared[c.level - 1];
    if (list !== "spells" || !prepared) return "From the 2024 free rules and your books.";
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

/** How many are shown before "Show more". */
const PAGE = 200;

/** The search and what it finds, each with the controls it's given. */
function Finder(props: { list: Browsable; children?: (f: Found) => JSX.Element }) {
  const { list } = props;
  const sheet = useContext(SheetContext);
  // Over a sheet, the free rules' feats are added from their own panel, which also makes their changes. It doesn't have the books' feats.
  const ownPanel = (b: Book, groups: string[]) => Boolean(sheet) && b.key === FREE && groups.includes("Feats");
  onMount(() => void attempt(loadBooks));
  const byBook = createMemo(() => [freeRules, ...books()].map((book) => ({ book, found: ENTRIES[list](book).filter((f) => !ownPanel(book, f.groups)).map((f): Found => ({ ...f, book })) })));
  const all = createMemo(() => {
    const picked = byBook().filter((b) => !source() || b.book.key === source());
    const found = picked.flatMap((b) => b.found);
    // One book keeps its own order: class features go by level.
    return picked.length > 1 && list !== "features" ? found.sort((a, b) => a.name.localeCompare(b.name)) : found;
  });
  const groups = createMemo(() => {
    const names = [...new Set(all().flatMap((f) => f.groups))];
    return list === "features" ? names : names.sort();
  });
  const picks = sheet && list === "spells" ? picksFrom(sheet.c, false) : undefined;
  const own = picks?.className ?? "";

  const [find, setFind] = createSignal("");
  const [group, setGroup] = createSignal(groups().includes(own) ? own : "");
  const [level, setLevel] = createSignal("");
  const [school, setSchool] = createSignal("");
  const [limit, setLimit] = createSignal(PAGE);
  const schools = createMemo(() => [...new Set(all().flatMap((f) => f.school || []))].sort());
  // As with the group.
  const inSchool = () => (schools().includes(school()) ? school() : "");
  const matches = (f: Found) => (!level() || f.level === Number(level())) && (!inSchool() || f.school === inSchool()) && f.name.toLowerCase().includes(find().trim().toLowerCase());
  // The picked group may not be in a book chosen since.
  const inGroup = () => (groups().includes(group()) ? group() : "");
  /** The character's class also lists what only their subclass gives. */
  const fits = (f: Found) => !inGroup() || f.groups.includes(inGroup()) || (inGroup() === own && Boolean(picks?.subclass) && f.groups.includes(picks!.subclass));
  const shown = createMemo(() => {
    setLimit(PAGE);
    return all().filter((f) => fits(f) && matches(f));
  });
  /** How many a search by name finds in the other books. */
  const elsewhere = createMemo(() => (source() && find().trim() ? byBook().filter((b) => b.book.key !== source()).reduce((n, b) => n + b.found.filter(matches).length, 0) : 0));
  const [managing, setManaging] = createSignal(false);

  return (
    <>
      <div class="sticky -top-4 z-1 -mx-4 -mt-4 flex flex-wrap gap-2 border-b bg-popover p-4">
        <div class="flex w-full gap-2">
          <Select class="min-w-0 flex-1" label="Book" value={source()} onChange={setSource} options={[["", "All books"], [FREE, freeRules.name], ...books().map((b): [string, string] => [b.key, `${b.name} (${b.edition})`])]} />
          <Button variant="outline" onClick={() => setManaging(true)}><Library /> Books</Button>
        </div>
        <Text class="min-w-0 flex-1" type="search" placeholder="Find by name" aria-label="Find by name" value={find()} onInput={(e) => setFind(e.currentTarget.value)} />
        <Select class="w-44!" label="Show only" value={inGroup()} onChange={setGroup} options={[["", list === "spells" ? "Anyone" : "Everything"], ...groups().map((g): [string, string] => [g, g])]} />
        <Show when={list === "spells"}>
          <Select class="w-32!" label="Spell level" value={level()} onChange={setLevel} options={[["", "Any level"], ...Array.from({ length: 10 }, (_, l): [string, string] => [String(l), levelName(l)])]} />
          <Select class="w-40!" label="School of magic" value={inSchool()} onChange={setSchool} options={[["", "Any school"], ...schools().map((s): [string, string] => [s, s])]} />
        </Show>
      </div>
      <ul class="divide-y">
        <For each={shown().slice(0, limit())} fallback={<li class="py-4 text-muted-foreground">Nothing matches.</li>}>
          {(f) => (
            <li class="flex items-start gap-3 py-2">
              <details class="min-w-0 flex-1">
                <summary class="cursor-pointer"><span class="font-medium">{f.name}</span> <span class="text-xs text-muted-foreground">{f.note}</span><Show when={f.book.key !== FREE}> <span class="text-xs text-primary">{f.book.name}, {f.book.edition}</span></Show></summary>
                <p class="py-2 text-[0.8125rem] whitespace-pre-line text-muted-foreground"><DiceText text={f.text || "The rules say nothing more about it."} what={f.name} /></p>
              </details>
              {props.children?.(f)}
            </li>
          )}
        </For>
      </ul>
      <div class="flex flex-wrap gap-2 pt-3 empty:hidden">
        <Show when={shown().length > limit()}><Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}><ChevronDown /> Show more ({(shown().length - limit()).toLocaleString("en")} left)</Button></Show>
        <Show when={elsewhere()}><Button variant="outline" onClick={() => setSource("")}><Library /> {elsewhere()} more in other books</Button></Show>
      </div>
      <Show when={managing()}><BooksPanel onClose={() => setManaging(false)} /></Show>
    </>
  );
}
