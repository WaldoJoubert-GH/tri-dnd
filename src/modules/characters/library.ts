// The 2024 free rules that come with the app, and filling a sheet in from them. srd.json is written by scripts/open5e.ts.

import { ABILITIES, abilityMod, featNumber, hasFeat, profBonus } from "./rules";
import srd from "./srd.json";
import { newId } from "./starters";
import type { Ability, Attack, Caster, Character, FeatNumbers, Feature, Resource, Spell } from "./types";

export interface Level { name: string; level: number; text: string }
export interface Subclass { name: string; features: Level[] }
/** One of the sets of starting equipment to choose from. */
export interface Kit { label: string; items: { name: string; qty: number }[]; gold: number }
export interface Weapon { name: string; dice: string; type: string; simple: boolean; range: string; ranged: boolean; properties: string[]; text: string }

export interface Library {
  /** `subclasses` and `feats` that also give it, for a homebrew one. */
  spells: (Omit<Spell, "id"> & { classes: string[]; subclasses?: string[]; feats?: string[] })[];
  weapons: Weapon[];
  /** `dex` is the most Dexterity adds. A shield's `ac` is added to the rest. */
  armor: { name: string; kind: string; ac: number; dex: number }[];
  gear: { name: string; kind: string; text: string }[];
  /** `numbers`: the bonuses of a homebrew one. */
  feats: { name: string; kind: string; text: string; numbers?: FeatNumbers }[];
  species: { name: string; speed: number; traits: { name: string; text: string }[] }[];
  backgrounds: { name: string; abilities: Ability[]; skills: string[]; tools: string; feat: string; kits: Kit[] }[];
  classes: {
    name: string; hitDie: number; caster: Caster; castAbility: Ability | null; saves: Ability[];
    skills: { count: number; from: string[] };
    weapons: string; tools: string; armor: string; kits: Kit[];
    /** How many of each by level, from level 1. Empty for a class without them. */
    cantrips: number[]; prepared: number[];
    features: Level[];
    subclasses: Subclass[];
  }[];
}

export const library = srd as unknown as Library;
/** The level every class picks its subclass at. */
export const SUBCLASS_LEVEL = 3;

const named = <T extends { name: string }>(list: T[], name: string) => list.find((x) => x.name === name);
export const classNamed = (name: string) => named(library.classes, name);
export const backgroundNamed = (name: string) => named(library.backgrounds, name);

// ---- weapons and armor

const proficient = (c: Character, w: Weapon) => {
  const t = c.training.weapons.toLowerCase();
  // Not filled in, so there is nothing to go by.
  if (!t) return true;
  if (w.simple && t.includes("simple")) return true;
  const only = /martial weapons that have the (.+) property/.exec(t);
  return t.includes(w.name.toLowerCase()) || (!w.simple && (only ? w.properties.some((p) => only[1].includes(p.toLowerCase())) : t.includes("martial")));
};

/** A weapon in this character's hands, with their modifier and proficiency as they are now. */
export function weaponAttack(c: Character, w: Weapon): Attack {
  const str = abilityMod(c, "str"), dex = abilityMod(c, "dex");
  // Martial Arts lets a monk use Dexterity with the weapons they know.
  const agile = w.properties.includes("Finesse") || (c.className.startsWith("Monk") && proficient(c, w));
  const mod = w.ranged ? dex : agile ? Math.max(str, dex) : str;
  const fixed = /^\d+$/.test(w.dice);
  const dice = fixed ? String(Math.max(0, Number(w.dice) + mod)) : `${w.dice}${mod ? (mod > 0 ? `+${mod}` : mod) : ""}`;
  return { id: newId(), name: w.name, range: w.range, hit: mod + (proficient(c, w) ? profBonus(c) : 0) + (w.ranged && hasFeat(c, "Archery") ? 2 : 0), dice, type: w.type, text: w.text };
}

/** Armor class from what's equipped, or from the class's own way of going without armor. */
export function armorClass(c: Character, className: string, subclass: string) {
  const worn = library.armor.filter((a) => c.items.some((i) => i.equipped && i.name === a.name));
  const shield = worn.find((a) => a.kind === "shield")?.ac ?? 0;
  const homebrew = featNumber(c, "ac");
  const dex = abilityMod(c, "dex");
  const suits = worn.filter((a) => a.kind !== "shield").map((a) => a.ac + (a.dex ? Math.min(a.dex, dex) : 0));
  if (suits.length) return Math.max(...suits) + shield + (hasFeat(c, "Defense") ? 1 : 0) + homebrew;
  const extra = className === "Barbarian" ? abilityMod(c, "con")
    : className === "Monk" && !shield ? abilityMod(c, "wis")
    : subclass === "Draconic Sorcery" && c.level >= SUBCLASS_LEVEL ? abilityMod(c, "cha") : 0;
  return 10 + dex + Math.max(0, extra) + shield + homebrew;
}

// ---- limited uses

interface Use { name: string; reset: Resource["reset"]; text?: string; max: (c: Character) => number }
const ONE_BACK = "One use also comes back on a short rest.";
/** One more use at each of these levels. */
const at = (...levels: number[]) => (c: Character) => levels.filter((l) => c.level >= l).length;
const fromLevel = (l: number) => (c: Character) => (c.level >= l ? c.level : 0);

const USES: Record<string, Use[]> = {
  Barbarian: [{ name: "Rage", reset: "long", text: ONE_BACK, max: at(1, 1, 3, 6, 12, 17) }],
  Cleric: [{ name: "Channel Divinity", reset: "long", text: ONE_BACK, max: at(2, 2, 6, 18) }, { name: "Divine Intervention", reset: "long", max: at(10) }],
  Druid: [{ name: "Wild Shape", reset: "long", text: ONE_BACK, max: at(2, 2, 6, 17) }],
  Fighter: [{ name: "Second Wind", reset: "long", text: ONE_BACK, max: at(1, 1, 4, 10) }, { name: "Action Surge", reset: "short", max: at(2, 17) }, { name: "Indomitable", reset: "long", max: at(9, 13, 17) }],
  Monk: [{ name: "Focus Points", reset: "short", max: fromLevel(2) }, { name: "Uncanny Metabolism", reset: "long", max: at(2) }],
  Paladin: [{ name: "Lay On Hands", reset: "long", text: "Hit points in the pool.", max: (c) => 5 * c.level }, { name: "Channel Divinity", reset: "long", text: ONE_BACK, max: at(3, 3, 11) }],
  Ranger: [{ name: "Favored Enemy", reset: "long", text: "Hunter's Mark without a spell slot.", max: at(1, 1, 5, 9, 13, 17) }],
  Sorcerer: [{ name: "Innate Sorcery", reset: "long", max: at(1, 1) }, { name: "Sorcery Points", reset: "long", max: fromLevel(2) }],
  Warlock: [{ name: "Magical Cunning", reset: "long", max: at(2) }],
  Wizard: [{ name: "Arcane Recovery", reset: "long", max: at(1) }],
  Dragonborn: [{ name: "Breath Weapon", reset: "long", max: profBonus }, { name: "Draconic Flight", reset: "long", max: at(5) }],
  Dwarf: [{ name: "Stonecunning", reset: "long", max: profBonus }],
  Goliath: [{ name: "Giant Ancestry", reset: "long", max: profBonus }, { name: "Large Form", reset: "long", max: at(5) }],
  Orc: [{ name: "Adrenaline Rush", reset: "short", max: profBonus }, { name: "Relentless Endurance", reset: "long", max: at(1) }],
};
/** Bardic Inspiration comes back on a short rest from level 5. */
const usesOf = (c: Character, name: string): Use[] =>
  name === "Bard" ? [{ name: "Bardic Inspiration", reset: c.level >= 5 ? "short" : "long", max: (c) => Math.max(1, abilityMod(c, "cha")) }] : (USES[name] ?? []);

// ---- filling in

/** What's picked to fill a sheet in from. Each is a name, or empty for none; a kit is its letter. A subclass can be the player's own. */
export interface Picks { species: string; className: string; subclass: string; background: string; classKit: string; backgroundKit: string; hitPoints: boolean }

/** What a sheet already says, as picks. A new sheet also gets its first kit and hit points. */
export function picksFrom(c: Character, isNew: boolean): Picks {
  const cls = library.classes.find((x) => c.className.toLowerCase().startsWith(x.name.toLowerCase()));
  return {
    species: named(library.species, c.species)?.name ?? "",
    className: cls?.name ?? "",
    // What's in the brackets fill() puts it in, as it can be the player's own.
    subclass: (cls && /^\s*\((.+)\)\s*$/.exec(c.className.slice(cls.name.length))?.[1].trim()) ?? cls?.subclasses.find((s) => c.className.includes(s.name))?.name ?? "",
    background: backgroundNamed(c.background)?.name ?? "",
    classKit: isNew ? "A" : "", backgroundKit: isNew ? "A" : "", hitPoints: isNew,
  };
}

const MONK_SPEED = [2, 6, 10, 14, 18];

function speedBonus(c: Character, className: string) {
  if (className === "Monk") return at(...MONK_SPEED)(c) && 5 + 5 * at(...MONK_SPEED)(c);
  return (className === "Barbarian" && c.level >= 5) || (className === "Ranger" && c.level >= 6) ? 10 : 0;
}

/** The average: a full die at level 1, then half a die and one more for each level. */
function averageHp(c: Character, p: Picks) {
  const con = abilityMod(c, "con");
  const perLevel = (p.species === "Dwarf" ? 1 : 0) + (p.subclass === "Draconic Sorcery" && c.level >= SUBCLASS_LEVEL ? 1 : 0);
  return Math.max(1, c.hitDie + con) + (c.level - 1) * Math.max(1, c.hitDie / 2 + 1 + con) + perLevel * c.level;
}

/** Adds to a list written as text, unless one already says the other. */
function join(text: string, more: string) {
  const [a, b] = [text.toLowerCase(), more.toLowerCase()];
  return a.includes(b) ? text : b.includes(a) ? more : `${text}, ${more}`;
}

/**
 * Fills the sheet in from what's picked, at its level and with its ability scores. Entries are added or brought up to
 * date by name and none are removed, so it can be done again after gaining a level. `own` are homebrew subclasses of the
 * class, which go before the free rules' of the same name.
 */
export function fill(c: Character, p: Picks, own: Subclass[] = []) {
  const cls = classNamed(p.className);
  const sub = c.level >= SUBCLASS_LEVEL ? cls && named([...own, ...cls.subclasses], p.subclass) : undefined;
  const folk = named(library.species, p.species);
  const past = backgroundNamed(p.background);

  const feature = (name: string, text: string, feat?: Feature["feat"]) => {
    if (!c.features.some((f) => f.name === name)) c.features.push({ id: newId(), name, text, ...(feat && { feat }) });
  };
  const uses = (from: string) => {
    for (const u of usesOf(c, from)) {
      const max = u.max(c);
      if (max < 1) continue;
      const own = c.resources.find((r) => r.name === u.name);
      if (own) Object.assign(own, { max, reset: u.reset, used: Math.min(own.used, max) });
      else c.resources.push({ id: newId(), name: u.name, max, used: 0, reset: u.reset, text: u.text ?? "" });
    }
  };
  const train = (skills: string[]) => {
    for (const s of skills) if (!c.skillProf.includes(s) && !c.expertise.includes(s)) c.skillProf.push(s);
  };

  if (cls) {
    c.className = p.subclass && c.level >= SUBCLASS_LEVEL ? `${cls.name} (${p.subclass})` : cls.name;
    c.hitDie = cls.hitDie;
    c.saveProf = ABILITIES.filter((a) => cls.saves.includes(a));
    c.caster = cls.caster;
    if (cls.castAbility) c.castAbility = cls.castAbility;
    c.training.weapons = join(c.training.weapons, cls.weapons);
    c.training.armor = join(c.training.armor, cls.armor);
    c.training.tools = join(c.training.tools, cls.tools);
    for (const f of [...cls.features, ...(sub?.features ?? [])]) if (f.level <= c.level) feature(f.name, f.text);
    uses(cls.name);
  }
  if (folk) {
    c.species = folk.name;
    for (const t of folk.traits) if (t.name !== "Size") feature(t.name, t.text);
    for (const t of folk.traits) {
      // Not a dragonborn's "the damage type determined by…", which is the player's choice.
      const type = /^You have Resistance to (?!the )(\w+) damage/.exec(t.text)?.[1];
      if (type && !c.defenses.includes(`Resistant to ${type.toLowerCase()}`)) c.defenses.push(`Resistant to ${type.toLowerCase()}`);
    }
    uses(folk.name);
  }
  // A speed that was set by hand stays, unless the species gives one.
  const faster = featNumber(c, "speed");
  if (folk || (cls && c.speed === 30 + faster)) c.speed = Math.max(0, (folk?.speed ?? 30) + speedBonus(c, p.className) + faster);
  if (past) {
    c.background = past.name;
    train(past.skills);
    c.training.tools = join(c.training.tools, past.tools);
    const feat = library.feats.find((f) => past.feat.startsWith(f.name));
    // One with a choice in its name, Magic Initiate, still has its spells to choose on the sheet.
    if (feat) feature(past.feat, feat.text, past.feat === feat.name ? { kind: feat.kind, slot: "background", settled: false, changes: {} } : undefined);
  }
  if (!c.training.languages) c.training.languages = "Common";

  const kits = [cls?.kits.find((k) => k.label === p.classKit), past?.kits.find((k) => k.label === p.backgroundKit)].filter((k) => k !== undefined);
  for (const kit of kits) {
    c.gold += kit.gold;
    for (const { name, qty } of kit.items) {
      // A focus can be a weapon too: "Arcane Focus (Quarterstaff)".
      const weapon = library.weapons.find((w) => w.name === name || name.endsWith(`(${w.name})`));
      const own = c.items.find((i) => i.name === name);
      if (own) own.qty += qty;
      else c.items.push({ id: newId(), name, qty, equipped: Boolean(weapon || named(library.armor, name)) });
      if (weapon && !c.attacks.some((a) => a.name === weapon.name)) c.attacks.push(weaponAttack(c, weapon));
    }
  }
  if (kits.length) c.ac = armorClass(c, p.className, p.subclass);
  if (cls && p.hitPoints) {
    const full = c.hp === c.maxHp;
    c.maxHp = Math.max(1, averageHp(c, p) + featNumber(c, "maxHp"));
    if (full) c.hp = c.maxHp;
  }
}
