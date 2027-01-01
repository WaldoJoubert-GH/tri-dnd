// PROTOTYPE, throwaway: three ways a character could look as a PDF. Each variant returns its pages as
// real A4 boxes; "Save as PDF" prints them. See index.html for how to run it.
import "@fontsource-variable/inter";
import { complete } from "../../src/modules/characters/complete";
import { fill, library } from "../../src/modules/characters/library";
import * as r from "../../src/modules/characters/rules";
import { blank, kezia, newId } from "../../src/modules/characters/starters";
import type { Character, Spell } from "../../src/modules/characters/types";
import { deepen, onColor } from "../../src/shared/ui/color";

type Shared = Character & { media?: Record<string, unknown> };

// ---- who to draw

const spells = (cls: string, max: number, count: number) =>
  library.spells.filter((s) => s.classes.includes(cls) && s.level <= max).filter((_, i, all) => i % Math.max(1, Math.floor(all.length / count)) === 0).slice(0, count).map((s) => ({ ...s, id: newId() }));
function made(c: Partial<Character>, className: string, subclass: string, species: string, background: string): Shared {
  const full = { ...blank(), ...c };
  fill(full, { className, subclass, species, background, classKit: "A", backgroundKit: "A", hitPoints: true });
  return full;
}
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#26303b"/><circle cx="68" cy="30" r="19" fill="#e8b45a"/><path d="M12 100C14 72 30 66 42 62V52C32 46 31 24 48 22S70 44 59 54V62C74 66 86 74 88 100Z" fill="#0f151b"/></svg>')}`;
const SAMPLES: Record<string, () => Shared> = {
  "Kezia, the app's example": kezia,
  "Level 1 fighter, little to show": () => made({ name: "Tam", color: "#9ece6a", abilities: { str: 16, dex: 12, con: 14, int: 8, wis: 10, cha: 13 } }, "Fighter", "", "Dwarf", "Soldier"),
  "Level 12 cleric, a lot to show": () => ({
    ...made({
      name: "Brannoch Emberfell", level: 12, color: "#ff9e64", token: "0.svg", expertise: ["Religion"], skillProf: ["Persuasion"], spells: spells("Cleric", 6, 28),
      abilities: { str: 14, dex: 10, con: 16, int: 10, wis: 20, cha: 13 },
      notes: "Keeps the last ember of the temple at Dun Varra in a lantern that has never gone out.\n\nOwes a favour to the harbourmaster. Does not talk about the winter of the long siege.",
    }, "Cleric", "Life Domain", "Dragonborn", "Acolyte"),
    slotsUsed: [2, 1, 0, 1], hp: 61, media: { "0.svg": PICTURE },
  }),
};

const VARIANTS = { A: "Table sheet", B: "Poster", C: "Stat block" } as const;
type Variant = keyof typeof VARIANTS;
const url = new URL(location.href);
const state = {
  variant: (Object.hasOwn(VARIANTS, url.searchParams.get("variant") ?? "") ? url.searchParams.get("variant") : "A") as Variant,
  who: Number(url.searchParams.get("who") ?? 0),
  text: url.searchParams.get("text") === "full",
  now: url.searchParams.get("now") === "1",
  notes: url.searchParams.get("notes") === "1",
};
let opened: Shared | null = null;
let c: Shared = kezia();

// ---- shared words

const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]!);
const COST: Record<string, string> = { action: "Action", bonus: "Bonus action", reaction: "Reaction", other: "Longer" };
const dice = (d: string) => { const p = r.parseDice(d); return p ? r.formatDice(p) : d; };
const about = () => `Level ${c.level} ${[c.species, c.className].filter(Boolean).join(" ")}${c.background ? `, ${c.background}` : ""}`;
const levelName = (l: number) => (l ? `Level ${l}` : "Cantrips");
const spellLevels = () => [...new Set([...c.spells.map((s) => s.level), ...r.characterSlots(c).flatMap((n, i) => (n ? [i + 1] : []))])].sort((a, b) => a - b);
const spellNote = (s: Spell) => {
  const d = r.spellDice(s, s.level, c.level);
  if (d && s.type === "healing") d.bonus += r.abilityMod(c, c.castAbility);
  return [COST[s.cost], s.range, s.concentration && "concentration", d && `${r.formatDice(d)} ${s.type}`].filter(Boolean).join(", ");
};
/** Everything, or the opening sentences up to about two lines. */
function words(text: string) {
  const t = text.trim();
  if (state.text) return t;
  const body = t.replace(/^((Duration|Needs|Casting time|Components|Mastery):[^\n]*\n+)+/, "").replace(/\s+/g, " ");
  if (body.length <= 200) return body;
  let short = "";
  for (const one of body.match(/.+?[.!?](?=\s|$)\s*/g) ?? [body]) {
    if (short.length > 70 || (short && short.length + one.length > 260)) break;
    short += one;
  }
  return short.trim();
}
const paras = (text: string, lead = "") => words(text).split(/\n{2,}/).filter(Boolean).map((p, i) => `<p class="t">${i ? "" : lead}${esc(p)}</p>`);
const picture = () => {
  const src = c.media?.[c.token];
  return typeof src === "string" && /^data:image\//.test(src) ? `<img class="pic" alt="" src="${esc(src)}">` : `<div class="pic">${esc(c.name.trim().charAt(0).toUpperCase() || "?")}</div>`;
};
const CREDIT = "Includes material from the System Reference Document 5.2 by Wizards of the Coast LLC, available at dndbeyond.com/srd, licensed under CC BY 4.0 (creativecommons.org/licenses/by/4.0/legalcode).";
const boxes = (max: number, used: number) => (max > 20 ? `<span>${state.now ? max - used : "____"} of ${max}</span>` : `<span>${Array.from({ length: max }, (_, i) => `<i class="box${state.now && i < used ? " used" : ""}"></i>`).join("")}</span>`);
const defenses = () => [...c.defenses, ...(state.now ? c.conditions : [])].filter(Boolean);
const training = () => (["armor", "weapons", "tools", "languages"] as const).filter((k) => c.training[k]).map((k) => [k[0].toUpperCase() + k.slice(1), c.training[k]] as const);

// ---- pages

const doc = document.querySelector<HTMLElement>("#doc")!;
function page(kind: string, html: string) {
  const el = document.createElement("section");
  el.className = `page ${kind}`;
  el.innerHTML = html;
  doc.append(el);
  return el;
}

/** Pours blocks into columns, asking for another when one is full. `.keep` stays with what follows it; a long `.t` paragraph is split. */
function flow(html: string[], next: () => HTMLElement) {
  const holder = document.createElement("div");
  holder.innerHTML = html.join("");
  const queue = [...holder.children] as HTMLElement[];
  let col = next();
  let fresh = true;
  const full = () => col.scrollHeight > col.clientHeight + 1;
  while (queue.length) {
    const el = queue.shift()!;
    col.append(el);
    if (!full()) { fresh = false; continue; }
    if (el.matches(".t")) {
      // Plain text only, after an optional bold lead-in.
      const node = el.lastChild as Text;
      const text = node.data;
      const cuts = [...text.matchAll(/\s+/g)].map((m) => m.index);
      let lo = 0, hi = cuts.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        node.data = text.slice(0, cuts[mid]);
        if (full()) hi = mid; else lo = mid + 1;
      }
      if (lo > 14 && cuts.length - lo > 8) {
        node.data = text.slice(0, cuts[lo - 1]);
        const rest = document.createElement("p");
        rest.className = "t";
        rest.textContent = text.slice(cuts[lo - 1]).trim();
        queue.unshift(rest);
        col = next(); fresh = true;
        continue;
      }
      node.data = text;
    }
    if (fresh) { fresh = false; continue; } // Alone in a column and still too tall: let it be cut off.
    el.remove();
    queue.unshift(el);
    while (col.lastElementChild?.matches(".keep")) queue.unshift(col.lastElementChild as HTMLElement), col.lastElementChild.remove();
    col = next(); fresh = true;
  }
  // Evens out a last page whose second column would be empty.
  const second = col.nextElementSibling as HTMLElement | null;
  if (!second?.matches(".col")) return;
  const height = (x: HTMLElement) => x.lastElementChild ? x.lastElementChild.getBoundingClientRect().bottom - x.getBoundingClientRect().top : 0;
  while (col.children.length > 1) {
    const last = col.lastElementChild!;
    second.prepend(last);
    while (col.lastElementChild?.matches(".keep")) second.prepend(col.lastElementChild);
    if (height(second) >= height(col)) break;
  }
}

/** The app's ornate frame (characters/frames.ts) as plain lines, which stay sharp in a PDF. */
function drawFrames() {
  const shape = {
    sharp: ["M3 48V3H48", "M8 48V8H48M1 14V1H14"],
    soft: ["M3 48V21L7 17Q7 7 17 7L21 3H48", "M8 48V25Q10 10 25 8H48M1 30V13L13 1H30"],
    round: ["M3 48V30Q3 3 30 3H48", "M8 48V31Q8 8 31 8H48"],
  }[c.look.corners];
  for (const el of document.querySelectorAll<HTMLElement>(".frame")) {
    const { offsetWidth: w, offsetHeight: h } = el;
    const k = Math.min(0.62, w / 96, h / 96);
    const at = (n: number) => n * k;
    const lines = (o: number) => `M${at(48)} ${at(o)}H${w - at(48)}M${at(48)} ${h - at(o)}H${w - at(48)}M${at(o)} ${at(48)}V${h - at(48)}M${w - at(o)} ${at(48)}V${h - at(48)}`;
    const corner = (d: string) => [`scale(${k})`, `translate(${w}) scale(${-k} ${k})`, `translate(0 ${h}) scale(${k} ${-k})`, `translate(${w} ${h}) scale(${-k})`].map((t) => `<path d="${d}" transform="${t}" vector-effect="non-scaling-stroke"/>`).join("");
    el.insertAdjacentHTML("afterbegin", `<svg class="lines" viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor"><g stroke-width="1.5">${corner(shape[0])}<path d="${lines(3)}"/></g><g stroke-width=".6" opacity=".6">${corner(shape[1])}<path d="${lines(8)}"/></g></svg>`);
  }
}

// ---- A: everything, laid out like the app, with boxes to fill in at the table

function variantA() {
  const dot = (times: number) => `<i class="dot ${["", "p", "e"][times]}"></i>`;
  const plate = (top: string, value: unknown, bottom: string) => `<div class="frame plate"><span class="lab soft">${top}</span><b>${value}</b><span class="lab">${bottom}</span></div>`;
  const first = page("a", `
    <header>${picture()}<div><h1 data-fit>${esc(c.name)}</h1><p>${esc(about())}</p></div></header>
    <div class="abil">${r.ABILITIES.map((a) => `<div class="frame"><span class="lab soft">${r.ABILITY_LABEL[a]}</span><b>${r.signed(r.abilityMod(c, a))}</b><i>${c.abilities[a]}</i></div>`).join("")}</div>
    <div class="quick">
      ${plate("Armor", c.ac, "Class")}${plate("Roll", r.signed(r.initiative(c)), "Initiative")}${plate("Feet", c.speed, "Speed")}${plate("Proficiency", r.signed(r.profBonus(c)), "Bonus")}
      <div class="frame hp"><div><span class="lab soft">Max hit points</span><b>${c.maxHp}</b></div><div><span class="lab soft">Current</span><b class="write">${state.now ? c.hp : ""}</b></div><div><span class="lab soft">Temp</span><b class="write">${state.now && c.temp ? c.temp : ""}</b></div></div>
      <div class="frame death"><p><span>Hit dice</span><b>${state.now ? `${c.level - c.hitDiceUsed} of ` : ""}${c.level}d${c.hitDie}</b></p><p><span>Saved</span>${boxes(3, c.deathOk)}</p><p><span>Failed</span>${boxes(3, c.deathBad)}</p></div>
    </div>
    <div class="body">
      <div class="side">
        <div class="frame">${r.ABILITIES.map((a) => `<div class="line">${dot(c.saveProf.includes(a) ? 1 : 0)}<span>${r.ABILITY_LABEL[a]}</span><span></span><b>${r.signed(r.saveBonus(c, a))}</b></div>`).join("")}<p class="lab t">Saving throws</p></div>
        <div class="frame">${Object.entries(r.SKILLS).map(([s, { ability }]) => `<div class="line">${dot(c.expertise.includes(s) ? 2 : c.skillProf.includes(s) ? 1 : 0)}<span>${s}</span><span class="soft">${ability}</span><b>${r.signed(r.skillBonus(c, s))}</b></div>`).join("")}<p class="lab t">Skills</p></div>
        <div class="frame">${["Perception", "Investigation", "Insight"].map((s) => `<div class="line"><span></span><span>${s}</span><span></span><b>${r.passive(c, s)}</b></div>`).join("")}<p class="lab t">Passive senses</p></div>
      </div>
      <div class="frame main"><div class="col"></div></div>
    </div>`);

  const out: string[] = [];
  const head = (title: string, right = "") => out.push(`<h2 class="keep"><span>${title}</span>${right}</h2>`);
  if (c.attacks.length) {
    head("Attacks");
    for (const a of c.attacks) {
      out.push(`<div class="atk"><strong>${esc(a.name)}</strong><span class="soft">${esc(a.range)}</span><b>${r.signed(a.hit)}</b><span>${esc(dice(a.dice))} ${esc(a.type)}</span></div>`);
      if (a.text) out.push(...paras(a.text));
    }
  }
  if (c.resources.length) {
    head("Limited uses");
    for (const x of c.resources) out.push(`<div class="use"><span><strong>${esc(x.name)}</strong> <span class="soft">${x.reset} rest</span></span>${boxes(x.max, x.used)}</div>`);
  }
  if (c.caster !== "none" || c.spells.length) {
    head("Spellcasting");
    out.push(`<div class="use"><span>${r.ABILITY_LABEL[c.castAbility]}</span><span>Attack <b>${r.signed(r.spellAttack(c))}</b>, save DC <b>${r.spellDc(c)}</b></span></div>`);
    r.characterSlots(c).forEach((n, i) => n && out.push(`<div class="use"><span>Level ${i + 1} slots</span>${boxes(n, c.slotsUsed[i] ?? 0)}</div>`));
  }
  if (c.items.length || c.gold) {
    head("Gear", `<span>${c.gold} gp</span>`);
    for (let i = 0; i < c.items.length; i += 2) out.push(`<div class="cells">${c.items.slice(i, i + 2).map((x) => `<p>${esc(x.name)}${x.qty > 1 ? ` ×${x.qty}` : ""}${x.equipped ? ' <span class="soft">equipped</span>' : ""}</p>`).join("")}</div>`);
  }
  if (training().length || defenses().length) {
    head("Training and defenses");
    for (const [k, v] of training()) out.push(`<p class="t"><strong>${k}:</strong> ${esc(v)}</p>`);
    if (defenses().length) out.push(`<p class="t"><strong>Defenses:</strong> ${esc(defenses().join(", "))}</p>`);
  }
  if (c.features.length) {
    head("Features");
    for (const f of c.features) out.push(`<h3 class="keep">${esc(f.name)}</h3>`, ...paras(f.text));
  }
  for (const l of c.spells.length ? spellLevels() : []) {
    const own = c.spells.filter((s) => s.level === l);
    if (!own.length) continue;
    head(l ? `Level ${l} spells` : "Cantrips");
    for (const s of own) out.push(`<h3 class="keep">${esc(s.name)}</h3><p class="soft keep">${esc(spellNote(s))}</p>`, ...paras(s.text));
  }
  if (state.notes && c.notes.trim()) {
    head("Notes");
    out.push(...c.notes.trim().split(/\n{2,}/).map((p) => `<p class="t">${esc(p)}</p>`));
  }

  let free = [first.querySelector<HTMLElement>(".col")!];
  flow(out, () => {
    if (!free.length) free = [...page("a", `<div class="run"><span>${esc(c.name)}</span><span class="soft">${esc(about())}</span></div><div class="frame cont"><div class="col"></div><div class="col"></div></div>`).querySelectorAll<HTMLElement>(".col")];
    return free.shift()!;
  });
}

// ---- B: one page that says who this is, for the group chat

function variantB() {
  const some = (all: string[], max: number) => `${all.slice(0, max).map(esc).join(", ")}${all.length > max ? ` and ${all.length - max} more` : ""}`;
  const skills = Object.keys(r.SKILLS).sort((a, b) => r.skillBonus(c, b) - r.skillBonus(c, a)).slice(0, 4);
  const top = [...c.spells].sort((a, b) => b.level - a.level).map((s) => s.name);
  const block = (title: string, body: string) => (body ? `<div><h2>${title}</h2>${body}</div>` : "");
  const row = (a: string, b: string) => `<p class="row"><span>${esc(a)}</span><strong>${esc(b)}</strong></p>`;
  page("b", `
    <div class="top">${picture()}<div class="facts">${[["Armor class", c.ac], ["Hit points", state.now ? `${c.hp}/${c.maxHp}` : c.maxHp], ["Initiative", r.signed(r.initiative(c))], ["Speed", c.speed]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("")}</div></div>
    <h1 data-fit>${esc(c.name)}</h1><p class="who">${esc(about())}</p>
    <div class="six">${r.ABILITIES.map((a) => `<div><b>${r.signed(r.abilityMod(c, a))}</b><span>${r.ABILITY_LABEL[a]}</span></div>`).join("")}</div>
    <div class="lists">
      ${block("In a fight", c.attacks.slice(0, 4).map((a) => row(a.name, `${r.signed(a.hit)}, ${dice(a.dice)} ${a.type}`)).join(""))}
      ${block("Best at", skills.map((s) => row(s, r.signed(r.skillBonus(c, s)))).join(""))}
      ${block("Magic", top.length ? `<p>${some(top, 9)}</p>` : "")}
      ${block("Known for", c.features.length ? `<p>${some(c.features.map((f) => f.name), 9)}</p>` : "")}
      ${state.notes ? block("Story", c.notes.trim() ? `<p>${esc(c.notes.trim().split(/\n/)[0].slice(0, 260))}</p>` : "") : ""}
    </div>`);
}

// ---- C: how the rules print a creature, for a DM who needs it at a glance

function variantC() {
  const out: string[] = [];
  const fact = (k: string, v: string) => v && out.push(`<p class="t"><strong>${k}</strong> ${esc(v)}</p>`);
  const head = (t: string) => out.push(`<h2 class="keep">${t}</h2>`);
  const entry = (name: string, text: string) => out.push(...paras(text || " ", `<strong><em>${esc(name)}.</em></strong> `));
  out.push(`<div class="head"><div><h1>${esc(c.name)}</h1><p>${esc(about())}</p></div>${c.media?.[c.token] ? picture() : ""}</div>`);
  fact("Armor Class", `${c.ac}`);
  fact("Hit Points", `${state.now ? `${c.hp} of ` : ""}${c.maxHp} (hit dice ${c.level}d${c.hitDie})`);
  fact("Speed", `${c.speed} ft`);
  fact("Initiative", r.signed(r.initiative(c)));
  out.push(`<table><tr><th></th>${r.ABILITIES.map((a) => `<th>${a.toUpperCase()}</th>`).join("")}</tr><tr><td>Score</td>${r.ABILITIES.map((a) => `<td>${c.abilities[a]}</td>`).join("")}</tr><tr><td>Mod</td>${r.ABILITIES.map((a) => `<td>${r.signed(r.abilityMod(c, a))}</td>`).join("")}</tr><tr><td>Save</td>${r.ABILITIES.map((a) => `<td>${r.signed(r.saveBonus(c, a))}</td>`).join("")}</tr></table>`);
  const unusual = Object.keys(r.SKILLS).filter((s) => r.skillBonus(c, s) !== r.abilityMod(c, r.SKILLS[s].ability));
  fact("Skills", unusual.map((s) => `${s} ${r.signed(r.skillBonus(c, s))}`).join(", "));
  fact("Defenses", defenses().join(", "));
  fact("Senses", ["Perception", "Investigation", "Insight"].map((s) => `passive ${s} ${r.passive(c, s)}`).join(", "));
  fact("Languages", c.training.languages);
  fact("Proficiency Bonus", r.signed(r.profBonus(c)));
  fact("Gear", [...c.items.map((i) => i.name + (i.qty > 1 ? ` ×${i.qty}` : "")), ...(c.gold ? [`${c.gold} gp`] : [])].join(", "));
  if (c.attacks.length) {
    head("Attacks");
    for (const a of c.attacks) entry(a.name, `${r.signed(a.hit)} to hit, ${a.range}, ${dice(a.dice)} ${a.type}.${a.text ? ` ${words(a.text)}` : ""}`.replace(/\n+/g, " "));
  }
  if (c.spells.length || r.characterSlots(c).length) {
    head("Spellcasting");
    out.push(`<p class="t">Casts with ${r.ABILITY_LABEL[c.castAbility]}: ${r.signed(r.spellAttack(c))} to hit with spell attacks, save DC ${r.spellDc(c)}.</p>`);
    for (const l of spellLevels()) {
      const n = r.characterSlots(c)[l - 1] ?? 0;
      const left = n - (c.slotsUsed[l - 1] ?? 0);
      fact(`${levelName(l)}${l ? ` (${state.now ? `${left} of ${n}` : n} slot${n === 1 ? "" : "s"})` : ""}:`, c.spells.filter((s) => s.level === l).map((s) => s.name).join(", ") || "none known");
    }
  }
  if (c.resources.length) {
    head("Limited uses");
    for (const x of c.resources) fact(`${esc(x.name)}:`, `${state.now ? `${x.max - x.used} of ` : ""}${x.max}, back on a ${x.reset} rest`);
  }
  if (c.features.length) {
    head("Traits");
    for (const f of c.features) entry(f.name, f.text);
  }
  if (state.text && c.spells.length) {
    head("Spell descriptions");
    for (const s of [...c.spells].sort((a, b) => a.level - b.level)) entry(s.name, `${s.level ? `Level ${s.level}` : "Cantrip"}. ${spellNote(s)}.\n${s.text}`);
  }
  if (state.notes && c.notes.trim()) {
    head("Notes");
    out.push(...c.notes.trim().split(/\n{2,}/).map((p) => `<p class="t">${esc(p)}</p>`));
  }
  let free: HTMLElement[] = [];
  flow(out, () => {
    if (!free.length) free = [...page("c", '<div class="cols"><div class="col"></div><div class="col"></div></div>').querySelectorAll<HTMLElement>(".col")];
    return free.shift()!;
  });
}

// ---- drawing and controls

function draw() {
  c = complete(JSON.stringify(opened ?? Object.values(SAMPLES)[state.who]?.() ?? kezia())) as Shared;
  const root = document.documentElement.style;
  root.setProperty("--raw", c.color);
  root.setProperty("--on", onColor(c.color));
  root.setProperty("--c", deepen(c.color));
  doc.replaceChildren();
  ({ A: variantA, B: variantB, C: variantC })[state.variant]();
  // Long names shrink to fit.
  for (const el of doc.querySelectorAll<HTMLElement>("[data-fit]")) {
    const room = el.closest(".page")!.getBoundingClientRect().right - (state.variant === "B" ? 49 : 42) - el.getBoundingClientRect().left;
    el.style.width = "max-content";
    if (el.offsetWidth > room) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * room) / el.offsetWidth}px`;
  }
  drawFrames();
  const pages = [...doc.children];
  pages.forEach((p, i) => p.insertAdjacentHTML("beforeend", `<div class="foot"><span>${i === pages.length - 1 ? CREDIT : ""}</span><span>${pages.length > 1 ? `${i + 1} of ${pages.length}` : ""}</span></div>`));
  document.title = `${c.name || "Character"} - ${VARIANTS[state.variant]}`; // The PDF's suggested file name.

  for (const [k, v] of Object.entries({ variant: state.variant, who: state.who, text: state.text ? "full" : "short", now: state.now ? 1 : 0, notes: state.notes ? 1 : 0 })) url.searchParams.set(k, String(v));
  history.replaceState(null, "", url);
  document.querySelector("#bar output")!.textContent = `${pages.length} page${pages.length === 1 ? "" : "s"}`;
  document.querySelector("#switch span")!.textContent = `${state.variant}: ${VARIANTS[state.variant]}`;
}

const bar = document.querySelector<HTMLFormElement>("#bar")!;
bar.innerHTML = `
  <select name="who" aria-label="Character">${Object.keys(SAMPLES).map((n, i) => `<option value="${i}">${n}</option>`).join("")}</select>
  <label class="pick">Open an exported character<input type="file" name="file" accept=".json"></label>
  <label><input type="checkbox" name="text"> Full rules text</label>
  <label><input type="checkbox" name="now"> Current hit points and slots</label>
  <label><input type="checkbox" name="notes"> Include notes</label>
  <output></output><button type="button">Save as PDF</button>`;
const field = (n: string) => bar.elements.namedItem(n) as HTMLInputElement;
field("who").value = String(state.who);
for (const k of ["text", "now", "notes"] as const) field(k).checked = state[k];
bar.addEventListener("submit", (e) => e.preventDefault());
bar.querySelector("button")!.onclick = () => window.print();
bar.addEventListener("change", async (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === "file") {
    const file = t.files?.[0];
    t.value = "";
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const one = Array.isArray(raw.characters) ? raw.characters[0] : raw;
      complete(JSON.stringify(one));
      opened = one;
    } catch { return alert("That file isn't an exported character."); }
  } else if (t.name === "who") { state.who = Number(t.value); opened = null; }
  else state[t.name as "text" | "now" | "notes"] = t.checked;
  draw();
});

const turn = (by: number) => {
  const all = Object.keys(VARIANTS) as Variant[];
  state.variant = all[(all.indexOf(state.variant) + by + all.length) % all.length];
  draw();
  scrollTo(0, 0);
};
const nav = document.querySelector("#switch")!;
nav.innerHTML = '<button aria-label="Previous variant">←</button><span></span><button aria-label="Next variant">→</button>';
nav.querySelectorAll("button").forEach((b, i) => (b.onclick = () => turn(i ? 1 : -1)));
addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).closest("input, select, textarea")) return;
  if (e.key === "ArrowLeft") turn(-1);
  if (e.key === "ArrowRight") turn(1);
});

// Pages are filled by measuring, so the font has to be there first.
await Promise.all([400, 700].map((w) => document.fonts.load(`${w} 12px "Inter Variable"`)));
draw();
