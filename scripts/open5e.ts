// Writes src/modules/characters/srd.json: the 2024 free rules (SRD 5.2) from https://open5e.com, in the sheet's own shape.
//
//   bun scripts/open5e.ts [folder]
//
// Their server can take minutes, so the answers are kept in `folder` when one is given, and read from there the next time.

import { existsSync, mkdirSync } from "node:fs";
import type { Library, Kit, Level } from "../src/modules/characters/library";
import { ABILITIES, ABILITY_LABEL, SKILLS } from "../src/modules/characters/rules";
import { feat, fix, gear, magicItem, plain, spell, weapon, type Raw } from "../src/modules/characters/open5e";
import type { Ability, Caster } from "../src/modules/characters/types";

const folder = process.argv[2];
const OUT = new URL("../src/modules/characters/srd.json", import.meta.url);

async function get(what: string): Promise<Raw[]> {
  const kept = folder && `${folder}/${what}.json`;
  let body: Raw;
  if (kept && existsSync(kept)) body = await Bun.file(kept).json();
  else {
    const url = `https://api.open5e.com/v2/${what}/?format=json&limit=1500&document__key=srd-2024`;
    for (let left = 3; !body; left--) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(180_000) });
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        body = await r.json();
      } catch (e) {
        if (left <= 1) throw new Error(`${what}: ${e}`);
      }
    }
    if (kept) {
      mkdirSync(folder, { recursive: true });
      await Bun.write(kept, JSON.stringify(body));
    }
  }
  if (body.next || body.count !== body.results.length) throw new Error(`${what}: only ${body.results.length} of ${body.count} came back`);
  return body.results.sort((a: Raw, b: Raw) => a.name.localeCompare(b.name));
}

// ---- gear

/** "Choose A or B: (A) 2 Daggers, Robe, and 16 GP; or (B) 50 GP" as its choices. */
function kits(text: string): Kit[] {
  const parts = fix(text).split(/\(([A-C])\)\s/).slice(1);
  return parts.flatMap((label, i) => {
    if (i % 2) return [];
    const kit: Kit = { label, items: [], gold: 0 };
    for (const part of parts[i + 1].replace(/;\s*(or\s*)?$/, "").split(/,\s*/)) {
      const one = part.replace(/^and /, "").replace(/ \(same as above\)| chosen for the tool proficiency above| of your choice/, "").trim();
      const gold = /^(\d+) GP$/.exec(one);
      const many = /^(\d+) (.+)$/.exec(one);
      if (gold) kit.gold = Number(gold[1]);
      else if (many) kit.items.push({ name: many[2].replace(/(?<=ch)es$|s$/, ""), qty: Number(many[1]) });
      else if (one) kit.items.push({ name: one, qty: 1 });
    }
    return [kit];
  });
}

// ---- people

const abilities = (text: string) => ABILITIES.filter((a) => text.includes(ABILITY_LABEL[a]));
const skills = (text: string) => Object.keys(SKILLS).filter((s) => text.includes(s));

/** Levels the source leaves out. */
const LEVEL: Record<string, number> = { "Deflect Attacks": 3 };
/** Lists and prompts rather than something to put on a sheet. */
const SKIP = /Spell List$|Subclass(es)?$|^Ability Score Improvement$|^Cantrips Known$/;

const features = (c: Raw): Level[] =>
  c.features
    .filter((f: Raw) => f.feature_type === "CLASS_LEVEL_FEATURE" && !SKIP.test(f.name) && f.desc !== "[Column data]")
    .map((f: Raw) => ({ name: fix(f.name), level: f.gained_at.length ? Math.min(...f.gained_at.map((g: Raw) => g.level)) : LEVEL[f.name], text: plain(f.desc) }))
    .filter((f: Level) => f.level)
    .sort((a: Level, b: Level) => a.level - b.level);

/** A column of the class's table, by level. */
const column = (c: Raw, name: string): number[] => {
  const rows = c.features.find((f: Raw) => f.name === name && f.data_for_class_table.length)?.data_for_class_table ?? [];
  return Array.from({ length: rows.length ? 20 : 0 }, (_, i) => Number(rows.find((r: Raw) => r.level === i + 1).column_value));
};

const CAST: Record<string, Ability> = { Bard: "cha", Cleric: "wis", Druid: "wis", Paladin: "cha", Ranger: "wis", Sorcerer: "cha", Warlock: "cha", Wizard: "int" };

function playerClass(c: Raw, all: Raw[]): Library["classes"][number] {
  const table = all.find((x) => x.key === c.key).features.find((f: Raw) => f.feature_type === "CORE_TRAITS_TABLE" && f.desc.includes("Hit Point Die"));
  const row = (name: string) => fix(new RegExp(`\\|${name}\\|(.*)\\|`).exec(table.desc)?.[1] ?? "");
  const none = (s: string) => (s === "None" ? "" : s);
  const pick = row("Skill Proficiencies");
  const from = skills(pick);
  return {
    name: c.name, hitDie: Number(c.hit_dice.slice(1)), caster: c.caster_type.toLowerCase() as Caster, castAbility: CAST[c.name] ?? null,
    saves: abilities(row("Saving Throw Proficiencies")),
    skills: { count: Number(/\d/.exec(pick)![0]), from: from.length ? from : Object.keys(SKILLS) },
    weapons: row("Weapon Proficiencies").replace(/ weapons$/, ""), tools: row("Tool Proficiencies"), armor: none(row("Armor Training")),
    kits: kits(row("Starting Equipment")),
    cantrips: column(c, "Cantrips"), prepared: column(c, "Prepared Spells"),
    features: features(c),
    subclasses: all.filter((s) => s.subclass_of?.key === c.key).map((s) => ({ name: s.name, features: features(s) })),
  };
}

function background(b: Raw): Library["backgrounds"][number] {
  const of = (type: string) => b.benefits.find((x: Raw) => x.type === type)?.desc ?? "";
  return { name: b.name, abilities: abilities(of("ability_score")), skills: skills(of("skill_proficiency")), tools: of("tool_proficiency"), feat: of("feat"), kits: kits(of("equipment")) };
}

function species(s: Raw): Library["species"][number] {
  const speed = s.traits.find((t: Raw) => t.type === "SPEED").desc;
  return { name: s.name, speed: Number.parseInt(speed), traits: s.traits.filter((t: Raw) => t.type !== "SPEED").map((t: Raw) => ({ name: t.name, text: plain(t.desc) })) };
}

const [spells, weapons, armor, items, magic, feats, folk, backgrounds, classes] = await Promise.all(["spells", "weapons", "armor", "items", "magicitems", "feats", "species", "backgrounds", "classes"].map(get));
const library: Library = {
  spells: spells.map(spell),
  weapons: weapons.map(weapon),
  armor: armor.map((a) => ({ name: a.name, kind: a.name === "Shield" ? "shield" : a.category, ac: a.ac_base, dex: a.ac_add_dexmod ? (a.ac_cap_dexmod ?? 99) : 0 })),
  gear: [...items.map(gear), ...magic.map(magicItem)],
  feats: feats.map(feat),
  species: folk.map(species),
  backgrounds: backgrounds.map(background),
  classes: classes.filter((c) => !c.subclass_of).map((c) => playerClass(c, classes)),
};
await Bun.write(OUT, `${JSON.stringify(library, null, 1)}\n`);
console.log(Object.entries(library).map(([k, v]) => `${v.length} ${k}`).join(", "));
