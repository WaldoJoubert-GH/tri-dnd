// Feats: when a character gets one, what it needs, and what taking or removing it changes on the sheet.

import { armorClass, backgroundNamed, library, picksFrom, weaponAttack, type Library } from "./library";
import { ABILITIES, ABILITY_LABEL, HOMEBREW, abilityMod, featNumber, signed } from "./rules";
import { newId } from "./starters";
import type { Ability, Character, FeatChanges, FeatNumbers, Feature, Resource } from "./types";

export type Feat = Library["feats"][number];

// ---- when a character gets one

/** A feat the character's level, class, species or background gives them. */
export interface Slot {
  id: string;
  label: string;
  /** The kind it's for. Any other the character qualifies for can go in it too. */
  kind: string;
  /** The feat it has to be, such as "Magic Initiate (Cleric)". */
  only?: string;
}

const GENERAL = [4, 8, 12, 16];
const MORE: Record<string, number[]> = { Fighter: [6, 14], Rogue: [10] };
const STYLE: Record<string, number> = { Fighter: 1, Paladin: 2, Ranger: 2 };

export function slots(c: Character): Slot[] {
  const { className, subclass, species, background } = picksFrom(c, false);
  const past = backgroundNamed(background);
  const all: (Slot & { level: number })[] = [];
  if (past) all.push({ id: "background", label: `${past.name} feat`, kind: "Origin", only: past.feat, level: 1 });
  if (species === "Human") all.push({ id: "species", label: "Human feat", kind: "Origin", level: 1 });
  const style = STYLE[className];
  if (style) all.push({ id: "style", label: "Fighting Style", kind: "Fighting Style", level: style });
  if (subclass === "Champion") all.push({ id: "style:champion", label: "Additional Fighting Style", kind: "Fighting Style", level: 7 });
  if (c.className) {
    for (const level of [...GENERAL, ...(MORE[className] ?? [])].sort((a, b) => a - b)) all.push({ id: `level:${level}`, label: `Level ${level} feat`, kind: "General", level });
    all.push({ id: "level:19", label: "Level 19 feat", kind: "Epic Boon", level: 19 });
  }
  return all.filter((s) => s.level <= c.level);
}

/** The ones with no feat chosen yet. */
export const openSlots = (c: Character) => slots(c).filter((s) => !c.features.some((f) => f.feat?.slot === s.id));

// ---- what a feat asks for and gives, read from its text

const named = (text: string) => ABILITIES.filter((a) => text.includes(ABILITY_LABEL[a]));
const repeatable = (f: Feat) => /more than once/.test(f.text);
export const baseName = (name: string) => name.replace(/ \(.+\)$/, "");

/** Why the character can't take it by the rules. Empty when they can. */
export function missing(c: Character, f: Feat): string[] {
  const needs = /^Needs: (.+)\.$/m.exec(f.text)?.[1] ?? "";
  const out: string[] = [];
  const level = Number(/Level (\d+)\+/.exec(needs)?.[1] ?? 0);
  if (c.level < level) out.push(`level ${level}`);
  const score = /([A-Z][\w, ]+?) (\d+)\+/.exec(needs.replace(/Level \d+\+(, )?/, ""));
  if (score) {
    const from = named(score[1]);
    if (from.length && !from.some((a) => c.abilities[a] >= Number(score[2]))) out.push(`${from.map((a) => ABILITY_LABEL[a]).join(" or ")} ${score[2]}`);
  }
  if (/Fighting Style Feature/.test(needs) && !slots(c).some((s) => s.kind === "Fighting Style") && !c.features.some((x) => x.name === "Fighting Style")) out.push("the Fighting Style feature");
  if (/Spellcasting Feature/.test(needs) && c.caster === "none") out.push("spellcasting");
  return out;
}

/** Whether it's on the sheet and can't be taken again. */
export const isTaken = (c: Character, f: Feat) => !repeatable(f) && c.features.some((x) => x.feat?.kind === f.kind && x.name === f.name);

/** The choices that come with a feat. */
export interface Asks {
  /** Points to put in ability scores. */
  abilities?: { from: Ability[]; points: number; max: number };
  /** How many skills or tools. */
  skills?: number;
  /** Two cantrips and a level 1 spell from one of these classes. */
  spells?: string[];
}

export function asks(f: Feat): Asks {
  const raise = /Increase (?:one ability score of your choice|your ([\w, ]+?)(?: scores?)?) by (\d)(?:, to a maximum of (\d+))?/.exec(f.text);
  return {
    ...(raise && { abilities: { from: raise[1] ? named(raise[1]) : ABILITIES, points: Number(raise[2]), max: Number(raise[3] ?? 20) } }),
    ...(/three skills or tools of your choice/.test(f.text) && { skills: 3 }),
    ...(/two cantrips of your choice from the Cleric, Druid, or Wizard/.test(f.text) && { spells: ["Cleric", "Druid", "Wizard"] }),
  };
}

// ---- taking and removing

export interface Choice {
  slot?: string;
  /** One for each point, so the same one twice raises it by 2. */
  abilities?: Ability[];
  skills?: string[];
  tools?: string[];
  spells?: { list: string; names: string[]; ability: Ability };
  /** The rest is for homebrew: the most an ability can reach, plain bonuses, and uses that come back on a rest. */
  max?: number;
  numbers?: FeatNumbers;
  uses?: Pick<Resource, "max" | "reset">;
  /** What it does is already in the sheet's numbers, so only the feat itself is added. */
  settled?: boolean;
}

/** Makes a change, then brings the numbers that were worked out from the rules along. Ones set by hand stay. */
export function following(c: Character, change: () => void) {
  const { className, subclass } = picksFrom(c, false);
  const armor = () => armorClass(c, className, subclass);
  const kept = c.ac !== armor();
  const con = abilityMod(c, "con");
  const [ac, speed, hp] = [featNumber(c, "ac"), featNumber(c, "speed"), featNumber(c, "maxHp")];
  const weapons = c.attacks.map((a) => {
    const w = library.weapons.find((w) => w.name === a.name);
    const usual = w && weaponAttack(c, w);
    return usual?.hit === a.hit && usual.dice === a.dice ? w : undefined;
  });
  change();
  c.attacks.forEach((a, i) => {
    const w = weapons[i];
    if (!w) return;
    const { hit, dice } = weaponAttack(c, w);
    Object.assign(a, { hit, dice });
  });
  // A homebrew bonus is asked for outright, so it also goes on top of a number set by hand.
  c.ac = kept ? Math.max(0, c.ac + featNumber(c, "ac") - ac) : armor();
  c.speed = Math.max(0, c.speed + featNumber(c, "speed") - speed);
  const more = (abilityMod(c, "con") - con) * c.level + featNumber(c, "maxHp") - hp;
  if (!more) return;
  c.maxHp = Math.max(1, c.maxHp + more);
  // Someone who is down stays down.
  if (c.hp > 0) c.hp = Math.min(c.maxHp, Math.max(1, c.hp + more));
}

export const NUMBERS: [key: keyof FeatNumbers, label: string][] = [["ac", "Armor class"], ["initiative", "Initiative"], ["speed", "Speed in feet"], ["maxHp", "Maximum hit points"]];

const splitTools = (text: string) => text.split(",").map((t) => t.trim()).filter(Boolean);

export function takeFeat(c: Character, f: Feat, choice: Choice) {
  const own = f.kind === HOMEBREW;
  const max = choice.max ?? asks(f).abilities?.max ?? 20;
  const name = choice.spells ? `${f.name} (${choice.spells.list})` : f.name;
  const changes: FeatChanges = {};
  const notes: string[] = [];
  const feature: Feature = { id: newId(), name, text: f.text, feat: { kind: f.kind, slot: choice.slot ?? "", settled: Boolean(choice.settled), changes } };

  following(c, () => {
    // Filling in from a background writes its feat down before its choices are made.
    const at = own ? -1 : c.features.findIndex((x) => !x.feat && x.name === name);
    if (at < 0) c.features.push(feature);
    else c.features.splice(at, 1, feature);
    if (choice.settled) return;

    for (const a of choice.abilities ?? []) {
      if (c.abilities[a] >= max) continue;
      c.abilities[a]++;
      changes.abilities = { ...changes.abilities, [a]: (changes.abilities?.[a] ?? 0) + 1 };
    }
    for (const a of ABILITIES) if (changes.abilities?.[a]) notes.push(`${ABILITY_LABEL[a]} +${changes.abilities[a]}`);

    const skills = (choice.skills ?? []).filter((s) => !c.skillProf.includes(s) && !c.expertise.includes(s));
    const tools = (choice.tools ?? []).filter((t) => !splitTools(c.training.tools).includes(t));
    if (skills.length) {
      c.skillProf.push(...skills);
      changes.skills = skills;
    }
    if (tools.length) {
      c.training.tools = [c.training.tools, ...tools].filter(Boolean).join(", ");
      changes.tools = tools;
    }
    if (skills.length || tools.length) notes.push(`Proficient in ${[...skills, ...tools].join(", ")}`);

    if (choice.spells) {
      const { names, ability } = choice.spells;
      const picked = library.spells.filter((s) => names.includes(s.name));
      changes.added = [];
      for (const { classes: _, ...s } of picked) {
        if (s.level) {
          const id = newId();
          c.resources.push({ id, name: `${s.name} without a slot`, max: 1, used: 0, reset: "long", text: `From ${name}.` });
          changes.added.push(id);
        }
        if (c.spells.some((x) => x.name === s.name)) continue;
        const id = newId();
        c.spells.push({ ...s, id });
        changes.added.push(id);
      }
      if (c.caster === "none" && c.castAbility !== ability) {
        changes.castAbility = c.castAbility;
        c.castAbility = ability;
      }
      notes.push(`Spells: ${picked.map((s) => s.name).join(", ")}, with ${ABILITY_LABEL[ability]}`);
    }
    for (const [key, label] of NUMBERS) {
      const n = choice.numbers?.[key];
      if (!n) continue;
      changes.numbers = { ...changes.numbers, [key]: n };
      notes.push(`${label} ${signed(n)}`);
    }
    if (choice.uses) {
      const id = newId();
      c.resources.push({ id, name, ...choice.uses, used: 0, text: "" });
      changes.added = [id];
    }
    if (f.name === "Boon of Fate" && !own) {
      const id = newId();
      c.resources.push({ id, name: f.name, max: 1, used: 0, reset: "short", text: "Also back when you roll Initiative." });
      changes.added = [id];
    }
  });
  if (notes.length) {
    const added = c.features.find((x) => x.id === feature.id)!;
    added.text = [`${notes.join(". ")}.`, f.text].filter(Boolean).join("\n");
  }
}

/** Takes a feat off the sheet, with what it added. */
export function dropFeat(c: Character, id: string) {
  const at = c.features.findIndex((f) => f.id === id);
  if (at < 0) return;
  const { abilities = {}, skills = [], tools = [], added = [], castAbility } = c.features[at].feat?.changes ?? {};
  following(c, () => {
    for (const a of ABILITIES) c.abilities[a] = Math.max(1, c.abilities[a] - (abilities[a] ?? 0));
    c.skillProf = c.skillProf.filter((s) => !skills.includes(s));
    if (tools.length) c.training.tools = splitTools(c.training.tools).filter((t) => !tools.includes(t)).join(", ");
    c.spells = c.spells.filter((s) => !added.includes(s.id));
    c.resources = c.resources.filter((r) => !added.includes(r.id));
    if (castAbility && c.caster === "none") c.castAbility = castAbility;
    c.features.splice(at, 1);
  });
}
