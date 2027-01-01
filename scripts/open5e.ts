// Writes src/modules/characters/srd.json: the 2024 free rules (SRD 5.2) from https://open5e.com, in the sheet's own shape.
//
//   bun scripts/open5e.ts [folder]
//
// Their server can take minutes, so the answers are kept in `folder` when one is given, and read from there the next time.

import { existsSync, mkdirSync } from "node:fs";
import type { Library, Kit, Level } from "../src/modules/characters/library";
import { ABILITIES, ABILITY_LABEL, SKILLS, parseDice } from "../src/modules/characters/rules";
import type { Ability, Caster, Cost } from "../src/modules/characters/types";

const folder = process.argv[2];
const OUT = new URL("../src/modules/characters/srd.json", import.meta.url);

// The answers are only read here, so they go untyped.
type Raw = any;

async function get(what: string): Promise<Raw[]> {
  const kept = folder && `${folder}/${what}.json`;
  let body: Raw;
  if (kept && existsSync(kept)) body = await Bun.file(kept).json();
  else {
    const url = `https://api.open5e.com/v2/${what}/?format=json&limit=500&document__key=srd-2024`;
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

/** Words the source broke in two, and its typos. */
const FIXES: [string, string][] = [["Na ture", "Nature"], ["Ar mor", "Armor"], ["Ar rows", "Arrows"], ["Ar cane", "Arcane"], ["In sight", "Insight"], ["Studdied", "Studied"], ["Unarmoed", "Unarmored"], ["Magic Cunning", "Magical Cunning"]];
const fix = (s: string) => FIXES.reduce((t, [bad, good]) => t.replaceAll(bad, good), s).trim();

/** A few tables of two columns came without their line breaks. */
const unfold = (s: string) => (/[^|\n] ?\| \|\s*-{3}/.test(s) ? s.replace(/ *\|([^|\n]+)\|([^|\n]+)\| */g, "\n|$1|$2|\n").replace(/\n\n(?=\|)/g, "\n") : s);

/** Markdown as the plain text a sheet shows. */
const plain = (s: string) =>
  unfold(fix(s).replace(/\r/g, ""))
    .replace(/^\|[\s|:-]*\|$\n?/gm, "")
    .replace(/^\|(.*?)\|?\s*$/gm, (_, row: string) => row.split("|").map((x) => x.trim()).filter(Boolean).join(" · "))
    .replace(/\*+([^*\n]+)\*+/g, "$1")
    .replace(/^#+ /gm, "")
    .replace(/^[-*] /gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const feet = (s: string) => s.replace(/ feet$/, " ft");

// ---- spells

/** Dice in these are for a mishap, a later effect or a weapon, not for casting the spell. */
const NO_DICE = ["Alter Self", "Contact Other Plane", "Control Weather", "Dimension Door", "Divine Favor", "Glyph of Warding", "Hex", "Hunter's Mark", "Meld into Stone", "Shillelagh", "Teleport", "Web", "Wish"];
/** One roll of theirs is several of what the source gives. */
const DICE: Record<string, [dice: string, perLevel: string]> = { "Magic Missile": ["3d4+3", "1d4+1"] };
const COST: Record<string, Cost> = { action: "action", "bonus-action": "bonus", reaction: "reaction" };

/** What each higher slot adds, when it's the same every time. */
function perLevel(s: Raw): string {
  const base = parseDice(s.damage_roll);
  const all = s.casting_options.filter((o: Raw) => o.type.startsWith("slot_level_")).map((o: Raw) => ({ up: Number(o.type.slice(11)) - s.level, dice: parseDice(o.damage_roll ?? "") }));
  if (!base || !all.length || all.some((o: Raw) => !o.dice || o.dice.sides !== base.sides)) return "";
  const each = (all[0].dice.count - base.count) / all[0].up;
  return Number.isInteger(each) && each > 0 && all.every((o: Raw) => o.dice.count === base.count + each * o.up) ? `${each}d${base.sides}` : "";
}

function spell(s: Raw): Library["spells"][number] {
  const heals = /regains?\b[^.]*hit points/i.test(s.desc);
  // The sheet adds the caster's modifier to "healing", so other kinds need another word.
  const type = s.damage_types.length
    ? s.damage_types.length > 3 ? "varied" : s.damage_types.join("/")
    : /temporary hit points/i.test(s.desc) ? "temporary hit points" : heals ? (/spellcasting ability modifier/i.test(s.desc) ? "healing" : "hit points") : "";
  const rolls = s.damage_roll && type && !NO_DICE.includes(s.name);
  const [dice, more] = DICE[s.name] ?? (rolls ? [s.damage_roll.replace(/\s/g, ""), perLevel(s)] : ["", ""]);
  const parts = [s.verbal && "V", s.somatic && "S", s.material && `M${s.material_specified ? ` (${s.material_specified})` : ""}`].filter(Boolean).join(", ");
  const time = COST[s.casting_time] ? "" : `Casting time: ${s.casting_time.replace(/^(\d+)/, "$1 ")}. `;
  return {
    name: s.name, level: s.level, cost: COST[s.casting_time] ?? "other", range: feet(s.range_text), concentration: s.concentration,
    attack: /spell attack/i.test(s.desc), dice, type: dice ? type : "", perLevel: more,
    text: plain(`${time}${s.ritual ? "Ritual. " : ""}Duration: ${s.duration}. Components: ${parts}.\n\n${s.desc}${s.higher_level ? `\n\nAt higher levels: ${s.higher_level}` : ""}`),
    classes: s.classes.map((c: Raw) => c.name),
  };
}

// ---- gear

function weapon(w: Raw): Library["weapons"][number] {
  const names: string[] = w.properties.map((p: Raw) => p.property.name);
  const reach = names.includes("Reach") ? "10 ft" : "5 ft";
  const far = `${w.range}/${w.long_range} ft`;
  return {
    name: w.name, dice: w.damage_dice, type: w.damage_type.key, simple: w.is_simple,
    range: names.includes("Ammunition") ? far : w.range ? `${reach} or ${far}` : reach,
    ranged: names.includes("Ammunition"),
    properties: names,
    text: w.properties.map((p: Raw) => (p.property.type === "Mastery" ? `Mastery: ${p.property.name}` : p.detail && p.property.name === "Versatile" ? `Versatile (${p.detail})` : p.property.name)).join(", "),
  };
}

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

const feat = (f: Raw): Library["feats"][number] => ({
  name: f.name, kind: f.type,
  text: plain([f.prerequisite && `Needs: ${f.prerequisite}.`, f.desc, ...f.benefits.map((b: Raw) => (b.name ? `${b.name}. ${b.desc}` : b.desc))].filter(Boolean).join("\n")),
});

const [spells, weapons, armor, items, feats, folk, backgrounds, classes] = await Promise.all(["spells", "weapons", "armor", "items", "feats", "species", "backgrounds", "classes"].map(get));
const library: Library = {
  spells: spells.map(spell),
  weapons: weapons.map(weapon),
  armor: armor.map((a) => ({ name: a.name, kind: a.name === "Shield" ? "shield" : a.category, ac: a.ac_base, dex: a.ac_add_dexmod ? (a.ac_cap_dexmod ?? 99) : 0 })),
  gear: items.map((i) => ({ name: i.name.replace(/ \(\d+ GP\)$/, ""), kind: i.category.name, text: plain(i.desc) })),
  feats: feats.map(feat),
  species: folk.map(species),
  backgrounds: backgrounds.map(background),
  classes: classes.filter((c) => !c.subclass_of).map((c) => playerClass(c, classes)),
};
await Bun.write(OUT, `${JSON.stringify(library, null, 1)}\n`);
console.log(Object.entries(library).map(([k, v]) => `${v.length} ${k}`).join(", "));
