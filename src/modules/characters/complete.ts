import { readDice } from "../dice/style";
import { colorOf, readLook } from "./look";
import { clamp } from "./rules";
import { blank } from "./starters";
import { readStory } from "./story";
import type { Character } from "./types";

const LISTS = ["saveProf", "skillProf", "expertise", "slotsUsed", "attacks", "spells", "resources", "features", "items", "conditions", "defenses"] as const;

/** Reads a sheet from a file or the database, filling in anything an older version didn't save. */
export function complete(json: string): Character {
  let raw: Partial<Character> | null;
  try {
    raw = JSON.parse(json);
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== "object" || typeof raw.name !== "string" || LISTS.some((k) => k in raw && !Array.isArray(raw[k])))
    throw new Error("This isn't a character sheet.");
  const base = blank();
  const c: Character = {
    ...base,
    ...raw,
    abilities: { ...base.abilities, ...raw.abilities },
    training: { ...base.training, ...raw.training },
    bonuses: { ...raw.bonuses },
    token: typeof raw.token === "string" ? raw.token : "",
    look: readLook(raw.look),
    dice: readDice(raw.dice),
    story: readStory(raw.story),
  };
  c.color = colorOf(c.color);
  return clamp(c);
}
