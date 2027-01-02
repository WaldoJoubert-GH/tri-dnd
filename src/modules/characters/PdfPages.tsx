// A character as A4 pages for a PDF: a sheet to play from on paper. Each page is a real A4 box that is
// filled by measuring, so what the preview shows is what's in the file. pdf.css has the looks.

import type { JSX } from "solid-js";
import { deepen, onColor } from "../../shared/ui/color";
import { about } from "./bits";
import { brief } from "./brief";
import { COSTS } from "./entries";
import { CORNER } from "./frames";
import { ABILITIES, ABILITY_LABEL, SKILLS, abilityMod, characterSlots, formatDice, initiative, parseDice, passive, profBonus, saveBonus, signed, skillBonus, spellAttack, spellDc, spellDice } from "./rules";
import type { Character, Spell } from "./types";

export interface PdfOptions {
  /** All of the rules text, rather than its opening sentences. */
  full: boolean;
  /** Hit points, slots, uses and conditions as they are now, rather than blanks to fill in. */
  current: boolean;
  notes: boolean;
}

// The licence of the free rules (srd.json) asks for this wherever their text is shared.
const CREDIT = "Includes material from the System Reference Document 5.2 by Wizards of the Coast LLC, available at dndbeyond.com/srd, licensed under CC BY 4.0 (creativecommons.org/licenses/by/4.0/legalcode).";

const el = (x: JSX.Element) => x as HTMLElement;
const COST = Object.fromEntries(COSTS);

// ---- the sheet's contents, as blocks to pour into columns

/** Blocks in reading order. `keep` stays with the block after it; a `text` paragraph may be split between columns. */
function blocks(c: Character, o: PdfOptions): HTMLElement[] {
  const out: HTMLElement[] = [];
  const add = (x: JSX.Element) => out.push(el(x));
  const head = (title: string, right = "") => add(<h2 class="keep"><span>{title}</span><span>{right}</span></h2>);
  const prose = (text: string) => { for (const p of text.trim().split(/\n{2,}/)) if (p) add(<p class="text">{p}</p>); };
  const rules = (text: string) => prose(o.full ? text : brief(text));
  const named = (name: string, text: string) => add(<p class="text"><strong>{name}: </strong>{text}</p>);
  const boxes = (max: number, used: number) => <Boxes max={max} used={o.current ? used : 0} blank={!o.current} />;
  const spellLine = (s: Spell) => {
    const d = spellDice(s, s.level, c.level);
    if (d && s.type === "healing") d.bonus += abilityMod(c, c.castAbility);
    return [s.school, COST[s.cost], s.range, s.concentration && "concentration", d && `${formatDice(d)} ${s.type}`].filter(Boolean).join(", ");
  };

  if (c.attacks.length) {
    head("Attacks");
    for (const a of c.attacks) {
      const d = parseDice(a.dice);
      add(<div class="attack" classList={{ keep: !!a.text }}><strong>{a.name}</strong><span class="soft">{a.range}</span><b>{signed(a.hit)}</b><span>{d ? formatDice(d) : a.dice} {a.type}</span></div>);
      rules(a.text);
    }
  }
  if (c.resources.length) {
    head("Limited uses");
    for (const r of c.resources) add(<div class="row"><span><strong>{r.name}</strong> <span class="soft">{r.reset} rest</span></span>{boxes(r.max, r.used)}</div>);
  }
  const slots = characterSlots(c);
  if (slots.length || c.spells.length) {
    head("Spellcasting");
    add(<div class="row"><span>{ABILITY_LABEL[c.castAbility]}</span><span>Attack <b>{signed(spellAttack(c))}</b>, save DC <b>{spellDc(c)}</b></span></div>);
    slots.forEach((max, i) => max && add(<div class="row"><span>Level {i + 1} slots</span>{boxes(max, c.slotsUsed[i] ?? 0)}</div>));
  }
  if (c.items.length || c.gold) {
    head("Gear", `${c.gold} gp`);
    for (let i = 0; i < c.items.length; i += 2)
      add(<div class="pair">{c.items.slice(i, i + 2).map((x) => <p>{x.name}{x.qty > 1 ? ` ×${x.qty}` : ""}<span class="soft">{x.equipped ? " equipped" : ""}</span></p>)}</div>);
  }
  const training = ([["Armor", c.training.armor], ["Weapons", c.training.weapons], ["Tools", c.training.tools], ["Languages", c.training.languages], ["Defenses", c.defenses.filter(Boolean).join(", ")], ["Conditions", o.current ? c.conditions.join(", ") : ""]] as const).filter(([, text]) => text);
  if (training.length) {
    head("Training and defenses");
    for (const [name, text] of training) named(name, text);
  }
  if (c.features.length) {
    head("Features");
    for (const f of c.features) {
      add(<h3 classList={{ keep: !!f.text.trim() }}>{f.name}</h3>);
      rules(f.text);
    }
  }
  for (let level = 0; level <= 9; level++) {
    const own = c.spells.filter((s) => s.level === level);
    if (own.length) head(level ? `Level ${level} spells` : "Cantrips");
    for (const s of own) {
      add(<h3 class="keep">{s.name}</h3>);
      add(<p class="soft" classList={{ keep: !!s.text.trim() }}>{spellLine(s)}</p>);
      rules(s.text);
    }
  }
  if (o.notes && c.notes.trim()) {
    head("Notes");
    prose(c.notes);
  }
  return out;
}

/** Boxes to tick, or a count to write down when there are many. */
const Boxes = (props: { max: number; used: number; blank: boolean; round?: boolean }) =>
  props.max > 20
    ? <span>{props.blank ? "____" : props.max - props.used} of {props.max}</span>
    : <span class="boxes">{Array.from({ length: props.max }, (_, i) => <i classList={{ used: i < props.used, round: props.round }} />)}</span>;

// ---- pages

const Frame = (props: { class: string; children: JSX.Element }) => <div class={`outline ${props.class}`}>{props.children}</div>;
const Plate = (props: { top: string; bottom: string; children: JSX.Element }) => <Frame class="plate"><span class="label soft">{props.top}</span><b>{props.children}</b><span class="label">{props.bottom}</span></Frame>;
const Line = (props: { name: string; times?: number; ability?: string; value: string | number }) => (
  <div class="line"><i classList={{ none: props.times === undefined, proficient: !!props.times, expert: props.times === 2 }} /><span>{props.name}</span><span class="soft">{props.ability}</span><b>{props.value}</b></div>
);

// Plain functions, as a component isn't always an element itself: hot reload wraps it.
function firstPage(c: Character, o: PdfOptions, token?: string) {
  return el(
    <section class="pdf-page">
      <header>
        {token ? <img class="token" alt="" src={token} /> : <div class="token">{c.name.trim().charAt(0).toUpperCase() || "?"}</div>}
        <div class="who"><h1>{c.name}</h1><p>{about(c)}</p></div>
      </header>
      <div class="abilities">{ABILITIES.map((a) => <Frame class="ability"><span class="label soft">{ABILITY_LABEL[a]}</span><b>{signed(abilityMod(c, a))}</b><i>{c.abilities[a]}</i></Frame>)}</div>
      <div class="quick">
        <Plate top="Armor" bottom="Class">{c.ac}</Plate>
        <Plate top="Roll" bottom="Initiative">{signed(initiative(c))}</Plate>
        <Plate top="Feet" bottom="Speed">{c.speed}</Plate>
        <Plate top="Proficiency" bottom="Bonus">{signed(profBonus(c))}</Plate>
        <Frame class="hp">
          <span class="label soft">Max</span><span class="label soft">Current</span><span class="label soft">Temp</span>
          <b>{c.maxHp}</b><b class="write">{o.current ? c.hp : ""}</b><b class="write">{o.current && c.temp ? c.temp : ""}</b>
          <span class="label whole">Hit points</span>
        </Frame>
        <Frame class="death">
          <p><span>Hit dice</span><b>{o.current ? `${c.level - c.hitDiceUsed}/` : ""}{c.level}d{c.hitDie}</b></p>
          <p><span>Saved</span><Boxes round max={3} used={o.current ? c.deathOk : 0} blank={!o.current} /></p>
          <p><span>Failed</span><Boxes round max={3} used={o.current ? c.deathBad : 0} blank={!o.current} /></p>
        </Frame>
      </div>
      <div class="body">
        <div class="side">
          <Frame class="list">{ABILITIES.map((a) => <Line name={ABILITY_LABEL[a]} times={c.saveProf.includes(a) ? 1 : 0} value={signed(saveBonus(c, a))} />)}<p class="label">Saving throws</p></Frame>
          <Frame class="list">{Object.entries(SKILLS).map(([s, { ability }]) => <Line name={s} ability={ability} times={c.expertise.includes(s) ? 2 : c.skillProf.includes(s) ? 1 : 0} value={signed(skillBonus(c, s))} />)}<p class="label">Skills</p></Frame>
          <Frame class="list">{["Perception", "Investigation", "Insight"].map((s) => <Line name={s} value={passive(c, s)} />)}<p class="label">Passive senses</p></Frame>
        </div>
        <Frame class="main"><div class="column" /></Frame>
      </div>
    </section>,
  );
}

const nextPage = (c: Character) => el(
  <section class="pdf-page">
    <div class="running"><span>{c.name}</span><span class="soft">{about(c)}</span></div>
    <Frame class="more"><div class="column" /><div class="column" /></Frame>
  </section>,
);

// ---- filling them

const takeKept = (from: HTMLElement, to: (x: HTMLElement) => void) => {
  while (from.lastElementChild?.matches(".keep")) {
    const x = from.lastElementChild as HTMLElement;
    x.remove();
    to(x);
  }
};

/** Leaves as much of a paragraph as fits, and returns the rest. Null when too little of it would be on either side. */
function split(p: HTMLElement, full: () => boolean): HTMLElement | null {
  const words = p.lastChild as Text;
  const text = words.data;
  const gaps = [...text.matchAll(/\s+/g)].map((m) => m.index);
  let lo = 0, hi = gaps.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    words.data = text.slice(0, gaps[mid]);
    if (full()) hi = mid;
    else lo = mid + 1;
  }
  // At least a line or so goes over, even when all but a word fits.
  const cut = Math.min(lo, gaps.length - 9);
  if (cut <= 14) {
    words.data = text;
    return null;
  }
  words.data = text.slice(0, gaps[cut - 1]);
  return el(<p class="text">{text.slice(gaps[cut - 1]).trim()}</p>);
}

/** Pours the blocks into columns, asking for another one when one is full. */
function pour(queue: HTMLElement[], next: () => HTMLElement) {
  let column = next();
  let empty = true;
  const full = () => column.scrollHeight > column.clientHeight + 1;
  const turn = () => { column = next(); empty = true; };
  while (queue.length) {
    const block = queue.shift()!;
    column.append(block);
    if (!full()) { empty = false; continue; }
    const rest = block.matches(".text") ? split(block, full) : null;
    if (rest) { queue.unshift(rest); turn(); continue; }
    // Alone in a column and still too tall: there's nowhere better for it.
    if (empty) { empty = false; continue; }
    block.remove();
    queue.unshift(block);
    takeKept(column, (x) => queue.unshift(x));
    turn();
  }

  // Evens out a last page that only reached its first column.
  const second = column.nextElementSibling as HTMLElement | null;
  if (!second) return;
  const height = (x: HTMLElement) => { const last = x.lastElementChild as HTMLElement | null; return last ? last.offsetTop + last.offsetHeight : 0; };
  while (column.children.length > 1 && height(second) < height(column)) {
    second.prepend(column.lastElementChild!);
    takeKept(column, (x) => second.prepend(x));
  }
}

/** The app's ornate frame as plain lines. Its CSS masks (styles.css, .frame) would be blurry pictures in a PDF. */
function outline(frame: HTMLElement, c: Character) {
  const { offsetWidth: w, offsetHeight: h } = frame;
  const k = Math.min(0.62, w / 96, h / 96);
  const { edge, trim } = CORNER[c.look.corners];
  const corners = [`scale(${k})`, `translate(${w}) scale(${-k} ${k})`, `translate(0 ${h}) scale(${k} ${-k})`, `translate(${w} ${h}) scale(${-k})`];
  const sides = (inset: number) => {
    const [a, z] = [inset * k, 48 * k];
    return `M${z} ${a}H${w - z}M${z} ${h - a}H${w - z}M${a} ${z}V${h - z}M${w - a} ${z}V${h - z}`;
  };
  const lines = (corner: string, inset: number) => <>{corners.map((t) => <path d={corner} transform={t} vector-effect="non-scaling-stroke" />)}<path d={sides(inset)} /></>;
  frame.prepend(el(
    <svg viewBox={`0 0 ${w} ${h}`} fill="none" stroke="currentColor" aria-hidden="true">
      <g stroke-width="1.5">{lines(edge, 3)}</g>
      <g stroke-width="0.6" opacity="0.6">{lines(trim, 8)}</g>
    </svg>,
  ));
}

/** Draws the character's pages in `into`, which has to be on the page for them to be measured. `token` is its picture's URL. */
export function drawPages(into: HTMLElement, c: Character, o: PdfOptions, token?: string) {
  into.style.setProperty("--pdf", deepen(c.color));
  into.style.setProperty("--pdf-raw", c.color);
  into.style.setProperty("--pdf-on", onColor(c.color));
  const first = firstPage(c, o, token);
  into.replaceChildren(first);

  // A long name shrinks to fit.
  const name = first.querySelector("h1")!;
  const room = name.parentElement!.clientWidth;
  if (name.scrollWidth > room) name.style.fontSize = `${Math.max(8, (parseFloat(getComputedStyle(name).fontSize) * room) / name.scrollWidth)}px`;

  let columns = [first.querySelector<HTMLElement>(".column")!];
  pour(blocks(c, o), () => {
    if (!columns.length) {
      const page = nextPage(c);
      into.append(page);
      columns = [...page.querySelectorAll<HTMLElement>(".column")];
    }
    return columns.shift()!;
  });

  for (const frame of into.querySelectorAll<HTMLElement>(".outline")) outline(frame, c);
  const pages = [...into.children];
  pages.forEach((page, i) => page.append(el(<footer><span>{i === pages.length - 1 ? CREDIT : ""}</span><span>{pages.length > 1 ? `${i + 1} of ${pages.length}` : ""}</span></footer>)));
  return pages.length;
}
