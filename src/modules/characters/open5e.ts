// Entries from https://open5e.com in the sheet's own shape. Used by scripts/open5e.ts, which writes srd.json, and by books.ts.

import type { Library } from "./library";
import { parseDice } from "./rules";
import type { Cost } from "./types";

// The answers are only read here, so they go untyped.
export type Raw = any;

/** Words the source broke in two, and its typos. */
const FIXES: [string, string][] = [["Na ture", "Nature"], ["Ar mor", "Armor"], ["Ar rows", "Arrows"], ["Ar cane", "Arcane"], ["In sight", "Insight"], ["Studdied", "Studied"], ["Unarmoed", "Unarmored"], ["Magic Cunning", "Magical Cunning"]];
export const fix = (s: string) => FIXES.reduce((t, [bad, good]) => t.replaceAll(bad, good), s).trim();

/** A few tables of two columns came without their line breaks. */
const unfold = (s: string) => (/[^|\n] ?\| \|\s*-{3}/.test(s) ? s.replace(/ *\|([^|\n]+)\|([^|\n]+)\| */g, "\n|$1|$2|\n").replace(/\n\n(?=\|)/g, "\n") : s);

/** HTML that some books have among their Markdown. */
const untag = (s: string) => s.replace(/<\/t[dh]>\s*(?=<t[dh])/g, " · ").replace(/<li[^>]*>/g, "\n• ").replace(/<\/?(p|div|h\d|ul|ol|table|thead|tbody|tr|br)\b[^>]*>/g, "\n").replace(/<\/?[a-z][^>]*>/gi, "");

/** Markdown as the plain text a sheet shows. */
export const plain = (s: string) =>
  unfold(untag(fix(s).replace(/\r/g, "")))
    .replace(/^\|[\s|:-]*\|$\n?/gm, "")
    .replace(/^\|(.*?)\|?\s*$/gm, (_, row: string) => row.split("|").map((x) => x.trim()).filter(Boolean).join(" · "))
    .replace(/\*+([^*\n]+)\*+/g, "$1")
    // What's left of marks that didn't pair up, and of tables that began mid-line.
    .replace(/\*{2,}/g, "")
    .replace(/ *\|+ *$/gm, "")
    .replace(/ *\| */g, " · ")
    .replace(/^#+ /gm, "")
    .replace(/^[-*] /gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const feet = (s: string) => s.replace(/ feet$/, " ft");

// ---- spells

/** Dice in these are for a mishap, a later effect or a weapon, not for casting the spell. */
export const NO_DICE = ["Alter Self", "Contact Other Plane", "Control Weather", "Dimension Door", "Divine Favor", "Glyph of Warding", "Hex", "Hunter's Mark", "Meld into Stone", "Shillelagh", "Teleport", "Web", "Wish"];
/** One roll of theirs is several of what the source gives. */
const DICE: Record<string, [dice: string, perLevel: string]> = { "Magic Missile": ["3d4+3", "1d4+1"] };
const COST: Record<string, Cost> = { action: "action", "bonus-action": "bonus", reaction: "reaction" };

/** Dice the sheet can roll: 4d8+4d8 as 8d8, and empty for two kinds at once, which the text has to tell. */
function rollable(text: string) {
  if (parseDice(text)) return text;
  const parts = text.split("+").map(parseDice);
  const same = parts.every((p) => p?.count && p.sides === parts[0]!.sides);
  return same ? `${parts.reduce((n, p) => n + p!.count, 0)}d${parts[0]!.sides}` : "";
}

/** What each higher slot adds, when it's the same every time. */
function perLevel(s: Raw): string {
  const base = parseDice(s.damage_roll);
  const all = s.casting_options.filter((o: Raw) => o.type.startsWith("slot_level_")).map((o: Raw) => ({ up: Number(o.type.slice(11)) - s.level, dice: parseDice(o.damage_roll ?? "") }));
  if (!base || !all.length || all.some((o: Raw) => !o.dice || o.dice.sides !== base.sides)) return "";
  const each = (all[0].dice.count - base.count) / all[0].up;
  return Number.isInteger(each) && each > 0 && all.every((o: Raw) => o.dice.count === base.count + each * o.up) ? `${each}d${base.sides}` : "";
}

export function spell(s: Raw): Library["spells"][number] {
  const heals = /regains?\b[^.]*hit points/i.test(s.desc);
  // The sheet adds the caster's modifier to "healing", so other kinds need another word.
  const type = s.damage_types.length
    ? s.damage_types.length > 3 ? "varied" : s.damage_types.join("/")
    : /temporary hit points/i.test(s.desc) ? "temporary hit points" : heals ? (/spellcasting ability modifier/i.test(s.desc) ? "healing" : "hit points") : "";
  const roll = rollable((s.damage_roll ?? "").replace(/\s/g, ""));
  const rolls = roll && type && !NO_DICE.includes(s.name);
  const [dice, more] = DICE[s.name] ?? (rolls ? [roll, perLevel(s)] : ["", ""]);
  const parts = [s.verbal && "V", s.somatic && "S", s.material && `M${s.material_specified ? ` (${s.material_specified})` : ""}`].filter(Boolean).join(", ");
  const time = COST[s.casting_time] ? "" : `Casting time: ${s.casting_time.replace(/^(\d+)/, "$1 ")}. `;
  return {
    name: s.name, level: s.level, ...(s.school?.name && { school: s.school.name }), cost: COST[s.casting_time] ?? "other", range: feet(s.range_text), concentration: s.concentration,
    attack: /spell attack/i.test(s.desc), dice, type: dice ? type : "", perLevel: more,
    text: plain(`${time}${s.ritual ? "Ritual. " : ""}Duration: ${s.duration}. Components: ${parts}.\n\n${s.desc}${s.higher_level ? `\n\nAt higher levels: ${s.higher_level}` : ""}`),
    classes: s.classes.map((c: Raw) => c.name),
  };
}

// ---- gear

export function weapon(w: Raw): Library["weapons"][number] {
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

// ---- feats and magic items

export const feat = (f: Raw): Library["feats"][number] => ({
  name: f.name, kind: f.type,
  text: plain([f.prerequisite && !/N\/A/.test(f.prerequisite) && `Needs: ${f.prerequisite}.`, f.desc, ...f.benefits.map((b: Raw) => (b.name ? `${b.name}. ${b.desc}` : b.desc))].filter(Boolean).join("\n")),
});

export const gear = (i: Raw): Library["gear"][number] => ({ name: i.name.replace(/ \(\d+ GP\)$/, ""), kind: i.category.name, text: plain(i.desc) });

export function magicItem(i: Raw): Library["gear"][number] {
  const rarity = i.rarity?.name ? `${i.rarity.name}. ` : "";
  const attunement = i.requires_attunement ? `Needs attunement${i.attunement_detail ? ` ${i.attunement_detail}` : ""}. ` : "";
  return { name: fix(i.name), kind: "Magic item", text: plain(`${`${i.category.name}. ${rarity}${attunement}`.trim()}\n\n${i.desc}`) };
}
