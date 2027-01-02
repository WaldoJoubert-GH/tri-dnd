// The rules as plain functions: no state and no page. The ones that change a character change the one they're given.
import { type Group, keptIndex } from "../dice/pool";
import type { Ability, Caster, Character, FeatNumbers, RollMode, Spell } from "./types";

export const ABILITIES: Ability[] = ["str", "dex", "con", "int", "wis", "cha"];
export const ABILITY_LABEL: Record<Ability, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

export const SKILLS: Record<string, { ability: Ability; use: string }> = {
  Acrobatics: { ability: "dex", use: "Keep your footing, tumble or balance." },
  "Animal Handling": { ability: "wis", use: "Calm, read or direct an animal." },
  Arcana: { ability: "int", use: "Recall lore about magic and the planes." },
  Athletics: { ability: "str", use: "Climb, jump, swim or wrestle." },
  Deception: { ability: "cha", use: "Make a lie convincing." },
  History: { ability: "int", use: "Recall past events and peoples." },
  Insight: { ability: "wis", use: "Read someone's mood or intent." },
  Intimidation: { ability: "cha", use: "Pressure someone with threats." },
  Investigation: { ability: "int", use: "Work something out from clues." },
  Medicine: { ability: "wis", use: "Diagnose an illness or a cause of death." },
  Nature: { ability: "int", use: "Recall lore about wild places and creatures." },
  Perception: { ability: "wis", use: "Notice something with your senses." },
  Performance: { ability: "cha", use: "Entertain an audience." },
  Persuasion: { ability: "cha", use: "Win someone over honestly." },
  Religion: { ability: "int", use: "Recall lore about gods and rites." },
  "Sleight of Hand": { ability: "dex", use: "Palm, plant or pick something unseen." },
  Stealth: { ability: "dex", use: "Move without being noticed." },
  Survival: { ability: "wis", use: "Track, forage and find your way." },
};

export const CONDITIONS: Record<string, string> = {
  Blinded: "You can't see. Your attacks have disadvantage, and attacks against you have advantage.",
  Charmed: "You can't attack whoever charmed you.",
  Deafened: "You can't hear.",
  Frightened: "Disadvantage on checks and attacks while the source is in sight.",
  Grappled: "Your speed is 0.",
  Incapacitated: "You can't take actions, bonus actions or reactions.",
  Invisible: "You can't be seen without special senses.",
  Paralyzed: "You can't move or act, and you fail Strength and Dexterity saves.",
  Petrified: "You've turned to stone.",
  Poisoned: "Disadvantage on attacks and ability checks.",
  Prone: "You can crawl or stand up. Your attacks have disadvantage.",
  Restrained: "Your speed is 0, and your attacks have disadvantage.",
  Stunned: "You can't act, and you fail Strength and Dexterity saves.",
  Unconscious: "You're out cold, prone and unaware.",
};

export const signed = (n: number) => (n < 0 ? "−" : "+") + Math.abs(n);
export const modifier = (score: number) => Math.floor((score - 10) / 2);
export const proficiency = (level: number) => 2 + Math.floor((level - 1) / 4);

/** The proficiency bonus with the character's own adjustment. */
export const profBonus = (c: Character) => proficiency(c.level) + (c.bonuses.proficiency ?? 0);

export const abilityMod = (c: Character, a: Ability) => modifier(c.abilities[a]);

export function skillBonus(c: Character, skill: string) {
  const times = c.expertise.includes(skill) ? 2 : c.skillProf.includes(skill) ? 1 : 0;
  return abilityMod(c, SKILLS[skill].ability) + times * profBonus(c) + (c.bonuses[skill] ?? 0);
}

export function saveBonus(c: Character, a: Ability) {
  return abilityMod(c, a) + (c.saveProf.includes(a) ? profBonus(c) : 0) + (c.bonuses[`save:${a}`] ?? 0);
}

/** The kind of a feat the player wrote. */
export const HOMEBREW = "Homebrew";
/** What homebrew feats add to a number, all together. */
export const featNumber = (c: Character, key: keyof FeatNumbers) => c.features.reduce((n, f) => n + (f.feat?.changes?.numbers?.[key] ?? 0), 0);

/** Whether one of the rules' feats counts towards the sheet's numbers. */
export const hasFeat = (c: Character, name: string) => c.features.some((f) => f.name === name && f.feat && f.feat.kind !== HOMEBREW && !f.feat.settled);

export const initiative = (c: Character) => abilityMod(c, "dex") + (hasFeat(c, "Alert") ? profBonus(c) : 0) + featNumber(c, "initiative") + (c.bonuses.initiative ?? 0);
export const passive = (c: Character, skill: string) => 10 + skillBonus(c, skill) + (c.bonuses[`passive:${skill}`] ?? 0);
const casting = (c: Character) => abilityMod(c, c.castAbility) + profBonus(c);
export const spellAttack = (c: Character) => casting(c) + (c.bonuses.spellAttack ?? 0);
export const spellDc = (c: Character) => 8 + casting(c) + (c.bonuses.spellDc ?? 0);

// Slots per level for a full caster; a half caster reads the row for half its level, rounded up.
const SLOTS = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

export function slotsFor(caster: Caster, level: number): number[] {
  if (caster === "none") return [];
  if (caster === "pact") {
    const slots = 1 + [2, 11, 17].filter((l) => level >= l).length;
    return [...Array<number>(Math.min(5, Math.ceil(level / 2)) - 1).fill(0), slots];
  }
  return SLOTS[(caster === "full" ? level : Math.ceil(level / 2)) - 1];
}

/** Slots with the character's own extra (or fewer) ones, so an item or house rule can add any level. */
export function characterSlots(c: Character): number[] {
  const base = slotsFor(c.caster, c.level);
  const all = Array.from({ length: 9 }, (_, i) => Math.min(20, Math.max(0, (base[i] ?? 0) + (c.bonuses[`slot:${i + 1}`] ?? 0))));
  return all.slice(0, all.findLastIndex((n) => n > 0) + 1);
}

export interface Dice {
  count: number;
  sides: number;
  bonus: number;
}

/** Reads 2d6+3, d8 or a plain number. Null when it's none of those. */
export function parseDice(text: string): Dice | null {
  const t = text.replace(/\s/g, "").replace("−", "-").toLowerCase();
  if (/^[+-]?\d+$/.test(t)) return { count: 0, sides: 0, bonus: Number(t) };
  const m = /^(\d{0,2})d(\d{1,3})([+-]\d+)?$/.exec(t);
  if (!m || Number(m[2]) < 1) return null;
  return { count: m[1] === "" ? 1 : Number(m[1]), sides: Number(m[2]), bonus: Number(m[3] ?? 0) };
}

/** Dice written in a sentence: d20, 2d6+3 or 1d8 + 2d6. */
export const DICE_IN_TEXT = /(?<![\w+])(?:[1-9]\d?)?d[1-9]\d{0,2}(?:\s?\+\s?(?:[1-9]\d?)?d[1-9]\d{0,2})*(?:\s?[+−-]\s?\d+)?(?!\w)/gi;

/** Plain text cut at its dice: every second part is some. Brackets right around them stay with them. */
export const splitDice = (text: string) => text.split(new RegExp(`(\\(${DICE_IN_TEXT.source}\\)|${DICE_IN_TEXT.source})`, "gi"));

/** What to throw for dice of one or more sizes, and what's added. Null when it can't be read. */
export function readPool(text: string): { groups: Group[]; bonus: number } | null {
  const parts = text.replace(/\s/g, "").replace(/−/g, "-").split(/(?=[+-])/).map((t) => parseDice(t.replace(/^\+/, "")));
  if (!parts.every((d) => d !== null)) return null;
  return { groups: parts.filter((d) => d.count).map(({ count, sides }) => ({ count, sides })), bonus: parts.reduce((n, d) => n + d.bonus, 0) };
}

export function formatDice(d: Dice) {
  if (!d.count) return String(d.bonus);
  return `${d.count}d${d.sides}${d.bonus ? signed(d.bonus) : ""}`;
}

/** The levels a cantrip's dice go up at, unless it has levels of its own. */
export const CANTRIP_LEVELS = [5, 11, 17];

type Rolls = Pick<Spell, "level" | "dice" | "perLevel" | "byLevel">;
/** The levels a spell has dice of its own for, lowest first. */
export const ownLevels = (s: Pick<Spell, "byLevel">) => (s.byLevel ?? []).filter((x) => parseDice(x.dice)).toSorted((a, b) => a.level - b.level);

/** A spell's dice at the slot it's cast with and the character's level. */
export function spellDice(s: Rolls, slot: number, characterLevel: number) {
  const own = ownLevels(s);
  const base = parseDice(own.findLast((x) => x.level <= characterLevel)?.dice ?? s.dice);
  if (!base) return null;
  if (s.level === 0) return own.length ? base : { ...base, count: base.count * (1 + CANTRIP_LEVELS.filter((l) => characterLevel >= l).length) };
  const per = parseDice(s.perLevel);
  const up = Math.max(0, slot - s.level);
  return per ? { ...base, count: base.count + per.count * up, bonus: base.bonus + per.bonus * up } : base;
}

/** The dice of a d20 roll. */
export const d20Dice = (mode: RollMode): Group => (mode === "normal" ? { sides: 20, count: 1 } : { sides: 20, count: 2, keep: mode === "advantage" ? "high" : "low" });

/** Adds up what was thrown: `values` has each group's dice. `natural` is what the d20 shows, or 0 without just the one that counts. */
export function score(groups: Group[], bonus: number, values: number[][]) {
  let total = bonus;
  const naturals: number[] = [];
  const parts = groups.map((g, i) => {
    const counted = g.keep ? [values[i][keptIndex(g.keep, values[i])]] : values[i];
    total += counted.reduce((a, b) => a + b, 0);
    if (g.sides === 20) naturals.push(...counted);
    return g.keep ? `${values[i].join(" and ")}, kept ${counted[0]}` : `${g.sides === 20 && g.count === 1 ? "" : g.count}d${g.sides}: ${values[i].join(", ")}`;
  });
  const natural = naturals.length === 1 ? naturals[0] : 0;
  return {
    natural,
    // A penalty can't turn damage into healing.
    total: naturals.length ? total : Math.max(0, total),
    detail: parts.length ? `${parts.join(" + ")}${bonus ? ` ${signed(bonus)}` : ""}${natural === 20 ? ", natural 20" : ""}` : "Fixed",
  };
}

export const isDying = (c: Character) => c.hp === 0 && c.deathOk < 3 && c.deathBad < 3;

/** Temporary hit points go first. Returns how much they absorbed. */
export function takeDamage(c: Character, amount: number) {
  if (c.hp === 0) {
    // Damage while down is a failed death save, or death when it's at least the maximum.
    c.deathOk = Math.min(c.deathOk, 2);
    c.deathBad = amount >= c.maxHp ? 3 : Math.min(3, c.deathBad + 1);
    return 0;
  }
  const absorbed = Math.min(c.temp, amount);
  c.temp -= absorbed;
  const left = amount - absorbed;
  if (left - c.hp >= c.maxHp) c.deathBad = 3;
  c.hp = Math.max(0, c.hp - left);
  if (c.concentration) {
    if (c.hp === 0) c.concentration = null;
    else c.concentrationDc = Math.min(30, Math.max(10, Math.floor(amount / 2)));
  }
  return absorbed;
}

export function heal(c: Character, amount: number) {
  if (amount <= 0) return;
  if (c.hp === 0) c.deathOk = c.deathBad = 0;
  c.hp = Math.min(c.maxHp, c.hp + amount);
}

export function longRest(c: Character) {
  Object.assign(c, { hp: c.maxHp, temp: 0, hitDiceUsed: 0, deathOk: 0, deathBad: 0, concentration: null, slotsUsed: [] });
  for (const r of c.resources) r.used = 0;
}

export function shortRest(c: Character) {
  for (const r of c.resources) if (r.reset === "short") r.used = 0;
  if (c.caster === "pact") c.slotsUsed = [];
}

/** Keeps spent and current values possible after an edit, such as a lower level or maximum. */
export function clamp(c: Character) {
  const within = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(Number(n) || 0)));
  c.level = within(c.level, 1, 20);
  c.maxHp = within(c.maxHp, 1, 999);
  c.hp = within(c.hp, 0, c.maxHp);
  c.hitDiceUsed = within(c.hitDiceUsed, 0, c.level);
  for (const a of ABILITIES) c.abilities[a] = within(c.abilities[a], 1, 30);
  for (const k of Object.keys(c.bonuses)) if (!(c.bonuses[k] = within(c.bonuses[k], -99, 99))) delete c.bonuses[k];
  for (const k of ["ac", "speed", "temp", "gold"] as const) c[k] = within(c[k], 0, 9_999_999);
  const slots = characterSlots(c);
  c.slotsUsed = slots.map((max, i) => within(c.slotsUsed[i] ?? 0, 0, max));
  return c;
}

// ---- schools of magic

export const SCHOOLS = ["Abjuration", "Conjuration", "Divination", "Enchantment", "Evocation", "Illusion", "Necromancy", "Transmutation"];

/** "Level 1 evocation" or "Evocation cantrip", as the rules have it. */
export function spellKind(level: number, school = "") {
  const of = school.trim();
  if (level) return `Level ${level}${of && ` ${of.toLowerCase()}`}`;
  return of ? `${of[0].toUpperCase()}${of.slice(1)} cantrip` : "Cantrip";
}
