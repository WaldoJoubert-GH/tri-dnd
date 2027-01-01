// An entry as it looks in the book, and tried out: on one of the player's characters, whose sheet isn't changed.

import { For, Match, Show, Switch, createMemo, createResource, createSignal } from "solid-js";
import { unwrap } from "solid-js/store";
import Dices from "lucide-solid/icons/dices";
import Swords from "lucide-solid/icons/swords";
import { Button, Segments, Select } from "../../shared/ui/controls";
import { Glyph } from "../../shared/ui/icon";
import * as api from "../characters/api";
import { complete } from "../characters/complete";
import { takeFeat } from "../characters/feats";
import { damageIcon } from "../characters/icons";
import { weaponAttack } from "../characters/library";
import { HOMEBREW, abilityMod, characterSlots, d20Dice, formatDice, initiative, modifier, parseDice, score, signed, spellAttack, spellDice } from "../characters/rules";
import { kezia } from "../characters/starters";
import type { Character } from "../characters/types";
import { rollPlain } from "../dice/pool";
import { EntryView } from "./EntryView";
import { featOf, levelName, spellOf, weaponOf, type Entry, type Paper } from "./model";

/** Who it's tried on, kept while the app is open. Empty for the first. */
const [who, setWho] = createSignal("");
/** Kinds whose numbers depend on who uses them. */
const ON_SOMEONE = ["spell", "weapon", "feat"];

interface Rolled { what: string; total: number; detail: string }
/** Dice written in the text, with what they're for when that's the name of a trait or action. */
const diceIn = (e: Entry) => [{ name: "", text: e.text }, ...e.rows].flatMap((r) => [...r.text.matchAll(/(?<![\w+])\d{0,2}d\d{1,3}(?:\s?[+−-]\s?\d+)?\b/gi)].map((m) => ({ name: r.name.replace(/ \(.*/, ""), dice: m[0].replace(/\s/g, "") })));

export function TryPanel(props: { entry: Entry; paper: Paper }) {
  const [people] = createResource(() => api.list(false).catch(() => []));
  const chosen = () => people()?.find((p) => String(p.id) === who()) ?? people()?.[0];
  const [person] = createResource(() => people() && { id: chosen()?.id }, async ({ id }) => {
    if (id !== undefined) try { return complete((await api.read(id)).data); } catch { /* the example stands in */ }
    return kezia();
  });
  const [rolled, setRolled] = createSignal<Rolled>();

  const roll = (what: string, dice: string, d20 = false) => {
    const d = d20 ? { count: 1, sides: 20, bonus: Number(dice) } : parseDice(dice);
    if (!d) return;
    const groups = d20 ? [d20Dice("normal")] : d.count ? [{ count: d.count, sides: d.sides }] : [];
    const r = score(groups, d.bonus, rollPlain(groups));
    setRolled({ what, total: r.total, detail: r.detail });
  };
  const Roll = (p: { what: string; dice: string; type?: string; main?: boolean }) => <Button size="sm" variant={p.main ? "default" : "outline"} onClick={() => roll(p.what, p.dice)}><Glyph icon={damageIcon(p.type ?? "", Dices)} class="" /> {p.type ? `${p.dice} ${p.what}` : `${p.what} ${p.dice}`}</Button>;
  const ToHit = (p: { bonus: number }) => <Button size="sm" variant="outline" onClick={() => roll("To hit", String(p.bonus), true)}><Swords /> To hit {signed(p.bonus)}</Button>;

  return (
    <div class="grid content-start gap-4">
      <Show when={props.entry.kind !== "text"}>
        <section class="grid gap-3" aria-label="Try it">
          <div class="flex items-center gap-2">
            <h2 class="flex-none font-semibold">Try it{ON_SOMEONE.includes(props.entry.kind) ? " on" : ""}</h2>
            <Show when={ON_SOMEONE.includes(props.entry.kind)}>
              <Show when={people()?.length} fallback={<span>Kezia, the example</span>}>
                <Select label="Character" value={String(chosen()?.id ?? "")} onChange={(v) => { setWho(v); setRolled(); }} options={people()!.map((p) => [String(p.id), `${p.name}, level ${p.level}`])} />
              </Show>
            </Show>
          </div>
          <Switch fallback={<Loose entry={props.entry} Roll={Roll} />}>
            <Match when={props.entry.kind === "spell" && person()}>{(c) => <SpellTry entry={props.entry} c={c()} Roll={Roll} ToHit={ToHit} />}</Match>
            <Match when={props.entry.kind === "weapon" && person()}>
              {(c) => {
                const attack = createMemo(() => weaponAttack(c(), weaponOf(props.entry)));
                return <div class="flex flex-wrap gap-2"><ToHit bonus={attack().hit} /><Show when={props.entry.values.dice && parseDice(attack().dice)}><Roll main what={attack().type || "Damage"} type={attack().type} dice={attack().dice} /></Show></div>;
              }}
            </Match>
            <Match when={props.entry.kind === "feat" && person()}>{(c) => <FeatTry entry={props.entry} c={c()} Roll={Roll} />}</Match>
            <Match when={props.entry.kind === "creature"}>
              <div class="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => roll("Initiative", String(modifier(Number(props.entry.values.dex))), true)}><Dices /> Initiative {signed(modifier(Number(props.entry.values.dex)))}</Button>
                <Show when={parseDice(String(props.entry.values.hp))}><Roll what="Hit points" dice={String(props.entry.values.hp)} /></Show>
              </div>
              <Loose entry={props.entry} Roll={Roll} />
            </Match>
          </Switch>
          <div role="status" class="empty:hidden">
            <Show when={rolled()}>{(r) => <><p class="text-4xl font-bold tabular-nums">{r().total}</p><p class="text-muted-foreground">{r().what}. {r().detail}</p></>}</Show>
          </div>
        </section>
      </Show>
      <div class={`book-page ${props.paper} rounded-md border`}><EntryView entry={props.entry} /></div>
    </div>
  );
}

type RollButton = (p: { what: string; dice: string; type?: string; main?: boolean }) => any;

/** The dice in an entry's own words. */
function Loose(props: { entry: Entry; Roll: RollButton }) {
  const found = createMemo(() => diceIn(props.entry));
  return (
    <Show when={found().length} fallback={<Show when={props.entry.kind !== "creature"}><p class="text-muted-foreground">Dice you write in the text, such as 2d6, can be rolled here.</p></Show>}>
      <div class="flex flex-wrap gap-2"><For each={found()}>{(d) => <props.Roll what={d.name || "Roll"} dice={d.dice} />}</For></div>
    </Show>
  );
}

function SpellTry(props: { entry: Entry; c: Character; Roll: RollButton; ToHit: (p: { bonus: number }) => any }) {
  const s = createMemo(() => spellOf(props.entry));
  /** The slots this character could cast it with. */
  const slots = createMemo(() => characterSlots(props.c).flatMap((n, i) => (n && i + 1 >= s().level ? [i + 1] : [])));
  const [picked, setPicked] = createSignal(0);
  const slot = () => (slots().includes(picked()) ? picked() : (slots()[0] ?? s().level));
  const dice = createMemo(() => {
    const d = spellDice(s(), slot(), props.c.level);
    return d && formatDice({ ...d, bonus: d.bonus + (s().type === "healing" ? abilityMod(props.c, props.c.castAbility) : 0) });
  });
  return (
    <>
      <Show when={s().level > 0}>
        <Show when={slots().length} fallback={<p class="text-muted-foreground">{props.c.name} has no slots of level {s().level} or higher, so this is how it would go with one.</p>}>
          <div class="flex items-center gap-2"><span class="text-muted-foreground">Slot</span><Segments label="Slot level" value={String(slot())} onChange={(v) => setPicked(Number(v))} options={slots().map((l) => [String(l), String(l), levelName(l)])} /></div>
        </Show>
      </Show>
      <div class="flex flex-wrap gap-2 empty:hidden">
        <Show when={s().attack}><props.ToHit bonus={spellAttack(props.c)} /></Show>
        <Show when={dice()}><props.Roll main what={s().type || "Roll"} type={s().type} dice={dice()!} /></Show>
      </div>
      <Show when={!s().attack && !dice()}><p class="text-muted-foreground">There's nothing to roll. Casting it {s().level ? "spends the slot" : "is free"}{s().concentration ? " and starts concentration" : ""}.</p></Show>
    </>
  );
}

function FeatTry(props: { entry: Entry; c: Character; Roll: RollButton }) {
  const rows = createMemo(() => {
    const after = structuredClone(unwrap(props.c));
    const f = featOf(props.entry);
    takeFeat(after, { name: f.name, text: f.text, kind: HOMEBREW }, { numbers: f.numbers });
    const of = (c: Character): [string, number][] => [["Armor class", c.ac], ["Initiative", initiative(c)], ["Speed", c.speed], ["Maximum hit points", c.maxHp]];
    return of(props.c).map(([label, was], i) => ({ label, was, now: of(after)[i][1] })).filter((r) => r.was !== r.now);
  });
  return (
    <>
      <dl class="divide-y empty:hidden">
        <For each={rows()}>{(r) => <div class="flex justify-between py-1.5 tabular-nums"><dt>{r.label}</dt><dd class="font-semibold">{r.was} to {r.now}</dd></div>}</For>
      </dl>
      <Show when={!rows().length}><p class="text-muted-foreground">It doesn't change any numbers on the sheet.</p></Show>
      <Show when={diceIn(props.entry).length}><Loose entry={props.entry} Roll={props.Roll} /></Show>
    </>
  );
}
