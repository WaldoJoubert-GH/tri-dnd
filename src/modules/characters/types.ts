import type { Icon } from "../../shared/ui/icon";
import type { DiceLook } from "../dice/style";
import type { Look } from "./look";

export type Ability = "str" | "dex" | "con" | "int" | "wis" | "cha";
export type Cost = "action" | "bonus" | "reaction" | "other";
/** `pact`: a few slots, all of the same level, back on a short rest. */
export type Caster = "none" | "half" | "full" | "pact";

export interface Attack {
  id: string;
  name: string;
  range: string;
  hit: number;
  /** Dice notation, such as 1d8+2, or a fixed number. */
  dice: string;
  type: string;
  text: string;
}

export interface LevelDice { level: number; dice: string }

export interface Spell {
  id: string;
  name: string;
  /** 0 is a cantrip. */
  level: number;
  /** Of magic. Sheets and books from before it was kept don't have one. */
  school?: string;
  cost: Cost;
  range: string;
  concentration: boolean;
  /** Rolls a spell attack when cast. */
  attack: boolean;
  /** Empty when the spell rolls nothing. A cantrip's dice are its level 1 dice. */
  dice: string;
  type: string;
  /** Added for every slot level above the spell's own. */
  perLevel: string;
  /** Dice that take the place of `dice` from a character level on, in any order. */
  byLevel?: LevelDice[];
  text: string;
}

/** Something with a limited number of uses. */
export interface Resource {
  id: string;
  name: string;
  max: number;
  used: number;
  reset: "short" | "long";
  text: string;
}

/** Plain bonuses a homebrew feat can give. */
export type FeatNumbers = Record<"ac" | "initiative" | "speed" | "maxHp", number>;

/** What taking a feat changed, to put back when it's removed. */
export interface FeatChanges {
  abilities?: Partial<Record<Ability, number>>;
  skills?: string[];
  tools?: string[];
  /** Ids of spells and limited uses. */
  added?: string[];
  numbers?: Partial<FeatNumbers>;
  /** The spellcasting ability before it. */
  castAbility?: Ability;
}

export interface Feature {
  id: string;
  name: string;
  text: string;
  /** Set for a feat. `slot` is what gave it (feats.ts), or empty for an extra one; `settled` leaves the sheet's numbers alone. */
  feat?: { kind: string; slot: string; settled: boolean; changes: FeatChanges };
}

export interface Item {
  id: string;
  name: string;
  qty: number;
  equipped: boolean;
}

/** Someone the character knows. Feelings go from -2, hostile, to 2, devoted. */
export interface Person {
  id: string;
  name: string;
  /** Who they are to the character. */
  role: string;
  mine: number;
  /** How the character thinks they feel. */
  theirs: number;
  note: string;
}

export interface Secret {
  id: string;
  text: string;
  /** Ids of people. */
  knownBy: string[];
}

/** A chapter of the backstory, or a diary entry about a session. */
export interface Page {
  id: string;
  kind: "story" | "diary";
  title: string;
  when: string;
  /** Who it's shared with, by "Share story". */
  see: "me" | "dm" | "party";
  text: string;
}

export interface Story {
  /** How they look to a stranger, to read aloud. */
  intro: string;
  trait: string;
  ideal: string;
  bond: string;
  flaw: string;
  voice: string;
  habits: string;
  /** Things they'd say. */
  lines: { id: string; text: string }[];
  people: Person[];
  secrets: Secret[];
  pages: Page[];
}

export interface Character {
  name: string;
  species: string;
  className: string;
  background: string;
  level: number;
  color: string;
  /** Their picture's file (media.ts), or empty for their initial. */
  token: string;
  look: Look;
  dice: DiceLook;
  abilities: Record<Ability, number>;
  saveProf: Ability[];
  skillProf: string[];
  expertise: string[];
  /** Extra bonuses: a skill's name, `save:dex`, `passive:Insight`, `slot:3`, or `initiative`, `proficiency`, `spellAttack`, `spellDc`. */
  bonuses: Record<string, number>;
  ac: number;
  speed: number;
  maxHp: number;
  hp: number;
  temp: number;
  hitDie: number;
  hitDiceUsed: number;
  deathOk: number;
  deathBad: number;
  inspiration: boolean;
  caster: Caster;
  castAbility: Ability;
  /** Slots spent, by slot level from 1. */
  slotsUsed: number[];
  concentration: string | null;
  /** DC of the save owed for the last damage taken. */
  concentrationDc: number;
  attacks: Attack[];
  spells: Spell[];
  resources: Resource[];
  features: Feature[];
  items: Item[];
  gold: number;
  training: { armor: string; weapons: string; tools: string; languages: string };
  conditions: string[];
  defenses: string[];
  notes: string;
  story: Story;
}

export type RollMode = "disadvantage" | "normal" | "advantage";

export interface Roll {
  id: number;
  what: string;
  total: number | null;
  detail: string;
  icon: Icon;
}

/** The lists on a sheet whose entries are edited in EntryEditor. */
export type EntryList = "attacks" | "spells" | "resources" | "features" | "items";

/** A saved sheet as Rust hands it over (src-tauri/src/characters.rs); `data` is a Character as JSON. */
export interface CharacterRecord {
  id: number;
  revision: number;
  data: string;
}

export interface CharacterSummary {
  id: number;
  name: string;
  species: string;
  className: string;
  level: number;
  color: string;
  token: string;
  hp: number;
  maxHp: number;
  updatedAt: number;
}

/** A sheet as it was. `label` is empty for the ones kept automatically. */
export interface SheetVersion {
  id: number;
  label: string;
  level: number;
  hp: number;
  maxHp: number;
  createdAt: number;
}
