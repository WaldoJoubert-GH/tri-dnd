// An entry as it looks in the book.

import { For, Match, Show, Switch } from "solid-js";
import { DiceText, rollAside } from "../characters/bits";
import { ABILITIES, modifier, parseDice, signed, spellKind } from "../characters/rules";
import { rollPlain } from "../dice/pool";
import { toast } from "../../shared/ui/toast";
import { KINDS, growth, titleOf, type Entry } from "./model";
import { renderProse, rowFor, splitNames } from "./prose";

export function Prose(props: { text: string }) {
  const roll = (e: MouseEvent) => {
    const dice = (e.target as HTMLElement).closest(".dice");
    if (dice) return rollAside(dice.textContent!);
    const button = (e.target as HTMLElement).closest<HTMLElement>("th button");
    const table = button?.closest("table");
    if (!button || !table) return;
    const die = button.textContent!, sides = Number(die.slice(1));
    if (!sides) return;
    const [[n]] = rollPlain([{ sides, count: 1 }]);
    const rows = [...table.querySelectorAll("tbody tr")];
    const at = rowFor(n, rows.map((r) => r.firstElementChild?.textContent ?? ""));
    rows.forEach((r, i) => r.classList.toggle("rolled", i === at));
    toast({ text: `${die}: ${n}`, detail: [...(rows[at]?.children ?? [])].slice(1).map((c) => c.textContent).join(", ") || undefined });
  };
  return <div class="prose" onClick={roll} innerHTML={renderProse(props.text)} />;
}

/** A title or other plain text, with names in brackets in the book's colour, and dice to roll. */
export const Named = (props: { text: string }) => <For each={splitNames(props.text)}>{(part, i) => (i() % 2 ? <mark><DiceText text={part} /></mark> : <DiceText text={part} />)}</For>;

function Facts(props: { rows: [label: string, value: string | number | false][] }) {
  const shown = () => props.rows.filter(([, v]) => v !== "" && v !== false);
  return <Show when={shown().length}><dl class="facts"><For each={shown()}>{([k, v]) => <><dt>{k}</dt><dd><Named text={String(v)} /></dd></>}</For></dl></Show>;
}

const COST: Record<string, string> = { action: "Action", bonus: "Bonus action", reaction: "Reaction", other: "Longer" };

/** The line in italics under its name. */
function under(e: Entry): string {
  const v = e.values;
  switch (e.kind) {
    case "rule": return [v.replaces && `Takes the place of: ${v.replaces}`, v.status === "trial" && "We're trying this one out"].filter(Boolean).join(". ");
    case "spell": return `${spellKind(Number(v.level), String(v.school))}${v.level === "0" ? "" : " spell"}${v.classes ? ` for ${v.classes}` : ""}${v.ritual ? ", ritual" : ""}`;
    case "weapon": return `${v.simple === "simple" ? "Simple" : "Martial"} ${v.ranged ? "ranged" : "melee"} weapon`;
    case "item": return [v.type || (v.sort === "Magic item" ? "Magic item" : "Adventuring gear"), String(v.rarity).toLowerCase(), v.attunement && "needs attunement"].filter(Boolean).join(", ");
    case "feat": return `${v.sort} feat${v.needs ? `, needs ${v.needs}` : ""}`;
    case "subclass": return `${v.className} subclass`.trim().replace(/^s/, "S");
    case "creature": return String(v.sort);
    default: return "";
  }
}

/** How long a spell lasts. Some of the free rules' begin with a small letter. */
function lasts(v: Entry["values"]) {
  const all = [v.concentration && "concentration", v.duration].filter(Boolean).join(", ");
  return all.charAt(0).toUpperCase() + all.slice(1);
}

/** Hit dice with their average, as stat blocks have them. */
function hitPoints(text: string) {
  const d = parseDice(text);
  return d?.count ? `${Math.max(1, Math.floor((d.count * (d.sides + 1)) / 2) + d.bonus)} (${text})` : text;
}

export function EntryView(props: { entry: Entry }) {
  const v = () => props.entry.values;
  const bonus = (n: unknown) => (n ? signed(Number(n)) : "");
  return (
    <Show when={props.entry.kind !== "text"} fallback={<Show when={props.entry.text.trim()} fallback={<p class="blank">Nothing written yet.</p>}><Prose text={props.entry.text} /></Show>}>
      <article class={`entry entry-${props.entry.kind}`} classList={{ frame: props.entry.kind === "rule" }}>
        <h3 classList={{ blank: !props.entry.name.trim() }}><Named text={titleOf(props.entry)} /></h3>
        <Show when={under(props.entry)}><p class="under"><Named text={under(props.entry)} /></p></Show>
        <Switch>
          <Match when={props.entry.kind === "spell"}>
            <Facts rows={[["Casting time", v().cost === "other" && v().time ? String(v().time) : COST[String(v().cost)]], ["Range", String(v().range)], ["Components", String(v().components)], ["Duration", lasts(v())], ["Subclasses", String(v().subclasses)], ["Feats", String(v().feats)], ["Rolls", `${v().dice} ${v().type}`.trim()], ["Higher slots", v().level !== "0" && v().perLevel ? `${v().perLevel} more per level` : ""]]} />
          </Match>
          <Match when={props.entry.kind === "weapon"}><Facts rows={[["Damage", `${v().dice} ${v().type}`.trim()], ["Range", String(v().range)], ["Properties", String(v().properties)]]} /></Match>
          <Match when={props.entry.kind === "feat"}><Facts rows={[["Armor class", bonus(v().ac)], ["Initiative", bonus(v().initiative)], ["Speed", bonus(v().speed)], ["Hit points", bonus(v().maxHp)]]} /></Match>
          <Match when={props.entry.kind === "species"}><Facts rows={[["Size", String(v().size)], ["Speed", `${v().speed} ft`]]} /></Match>
          <Match when={props.entry.kind === "creature"}>
            <Facts rows={[["Armor class", Number(v().ac)], ["Hit points", hitPoints(String(v().hp))], ["Speed", String(v().speed)], ["Challenge", String(v().challenge)]]} />
            <div class="abilities"><For each={ABILITIES}>{(a) => <div><b>{a[0].toUpperCase() + a.slice(1)}</b><span>{Number(v()[a])}</span> <span>({signed(modifier(Number(v()[a])))})</span></div>}</For></div>
          </Match>
        </Switch>
        <Show when={props.entry.text.trim()}><Prose text={props.entry.text} /></Show>
        <Show when={growth(props.entry)}>{(text) => <Prose text={text()} />}</Show>
        <For each={props.entry.kind === "subclass" ? props.entry.rows.toSorted((a, b) => a.level - b.level) : props.entry.rows}>
          {(r) => (
            <div class="row">
              <h4><Show when={props.entry.kind === "subclass"}><span class="level">Level {r.level}</span> </Show><Named text={r.name || `Unnamed ${KINDS[props.entry.kind].row!.one}`} /></h4>
              <Prose text={r.text} />
            </div>
          )}
        </For>
      </article>
    </Show>
  );
}
