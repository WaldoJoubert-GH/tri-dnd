// Reads the content files of the Aurora character builder (XML): spells, weapons, gear, magic items and feats, by the
// book they're from. The files are the player's own; none come with the app. The format is described at
// https://aurorabuilder.com/documentation/anatomy-of-the-element/

import type { Entries } from "./books";
import { NO_DICE } from "./open5e";
import { parseDice } from "./rules";
import type { Cost } from "./types";

// ---- XML

interface Node { tag: string; attrs: Record<string, string>; kids: (Node | string)[] }

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec?: string, hex?: string, name?: string) => {
    if (name) return ENTITY[name] ?? all;
    const code = dec ? Number(dec) : Number.parseInt(hex!, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

/** Just enough XML for these files. Throws when the tags don't match up. */
function parseXml(text: string): Node {
  const root: Node = { tag: "", attrs: {}, kids: [] };
  const open = [root];
  const parts = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const [, cdata, close, tag, attrs, empty, words] of text.matchAll(parts)) {
    const at = open[open.length - 1];
    if (words) at.kids.push(decode(words));
    else if (cdata) at.kids.push(cdata);
    else if (close) {
      if (at.tag !== tag) throw new Error(`</${tag}> doesn't close anything.`);
      open.pop();
    } else if (tag) {
      const node: Node = { tag, attrs: {}, kids: [] };
      for (const [, k, a, b] of attrs.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[k] = decode(a ?? b);
      at.kids.push(node);
      if (!empty) open.push(node);
    }
  }
  if (open.length > 1) throw new Error(`<${open[open.length - 1].tag}> is never closed.`);
  return root;
}

const nodes = (n: Node) => n.kids.filter((k) => typeof k !== "string");
const child = (n: Node | undefined, tag: string) => n && nodes(n).find((k) => k.tag === tag);
const rawText = (n: Node | undefined): string => n?.kids.map((k) => (typeof k === "string" ? k : rawText(k))).join("") ?? "";

const BLOCK = /^(p|div|h\d|ul|ol|table|tr|li|br|blockquote)$/;

/** A description's HTML as the plain text a sheet shows. `<div element="…">` stands for another element's description. */
function prose(n: Node | undefined, byId: Map<string, Node>) {
  const walk = (n: Node, depth: number): string => {
    const other = n.attrs.element && depth < 3 ? child(byId.get(n.attrs.element), "description") : undefined;
    const inner = (other ? walk(other, depth + 1) : "") + n.kids.map((k) => (typeof k === "string" ? k.replace(/\s+/g, " ") : walk(k, depth))).join("");
    if (n.tag === "td" || n.tag === "th") return `${inner.trim()} · `;
    if (n.tag === "tr") return `\n${inner.trim().replace(/ ·$/, "")}\n`;
    if (n.tag === "li") return `\n• ${inner.trim()}\n`;
    if (n.tag === "p") return `\n\n${inner.trim()}\n\n`;
    return BLOCK.test(n.tag) ? `\n${inner}\n` : inner;
  };
  if (!n) return "";
  return walk(n, 0).split("\n").map((l) => l.trim()).join("\n")
    .replace(/\n{2,}(?=•)/g, "\n").replace(/(•.*)\n+(?=•)/g, "$1\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ---- entries

interface Element { name: string; type: string; id: string; node: Node; set: (name: string) => string; setter: (name: string) => Node | undefined; supports: string[]; text: string }

const DAMAGE = "acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder";
const ft = (s: string) => s.replace(/\b(\d+)[ -](?:feet|foot)\b/g, "$1 ft");

/**
 * The files don't say what a spell rolls, so it's read from its text: the first damage it deals or hit points it gives
 * back. Extra damage is left out, as it's for a weapon or a later effect.
 */
export function guessDice(text: string): { dice: string; type: string; perLevel: string } {
  const [main, higher = ""] = text.split(/at higher levels/i);
  const hurt = new RegExp(`\\b(\\d+d\\d+(?:\\s*\\+\\s*\\d+)?) (${DAMAGE}) damage`, "i").exec(main);
  const heal = /regains?[^.]*?\bhit points[^.]*?(\d+d\d+)([^.]*)/i.exec(main) ?? /regains? (\d+d\d+)([^.]*?) hit points/i.exec(main);
  const found = hurt && !/\b(extra|additional)\s*$/i.test(main.slice(0, hurt.index)) ? { dice: hurt[1].replace(/\s/g, ""), type: hurt[2].toLowerCase() }
    : !hurt && heal ? { dice: heal[1], type: /spellcasting ability modifier/i.test(heal[2]) ? "healing" : "hit points" } : null;
  if (!found || !parseDice(found.dice)) return { dice: "", type: "", perLevel: "" };
  const more = /increases by (\d+d\d+) for each (?:slot|spell slot) level above/i.exec(higher)?.[1] ?? "";
  return { ...found, perLevel: more };
}

function spell(e: Element): Entries["spells"][number] {
  const yes = (name: string) => e.set(name) === "true";
  const time = e.set("time");
  const cost: Cost = /bonus action/i.test(time) ? "bonus" : /reaction/i.test(time) ? "reaction" : /^(1 |an )?action/i.test(time) ? "action" : "other";
  const material = e.set("materialComponent"), school = e.set("school");
  const parts = [yes("hasVerbalComponent") && "V", yes("hasSomaticComponent") && "S", yes("hasMaterialComponent") && `M${material ? ` (${material})` : ""}`].filter(Boolean).join(", ");
  // "1 reaction, which you take when…" says more than that it's a reaction.
  const when = cost === "other" || time.includes(",") ? `Casting time: ${time}. ` : "";
  return {
    name: e.name, level: Math.min(9, Math.max(0, Math.trunc(Number(e.set("level"))) || 0)), ...(school && { school: school[0].toUpperCase() + school.slice(1) }), cost, range: ft(e.set("range")),
    concentration: yes("isConcentration"), attack: /spell attack/i.test(e.text), ...(NO_DICE.includes(e.name.replace("’", "'")) ? { dice: "", type: "", perLevel: "" } : guessDice(e.text)),
    text: `${when}${yes("isRitual") ? "Ritual. " : ""}Duration: ${e.set("duration")}. Components: ${parts || "none"}.\n\n${e.text}`,
    classes: e.supports.filter((s) => /^[A-Z][A-Za-z' ]+$/.test(s)),
  };
}

const PROPERTY: Record<string, string> = { TWOHANDED: "Two-Handed" };

function weapon(e: Element): Entries["weapons"][number] | null {
  const damage = e.setter("damage");
  const dice = rawText(damage).replace(/\s/g, "");
  // A net, say: there's nothing to roll, so it's gear.
  if (!parseDice(dice)) return null;
  const properties = e.supports.flatMap((s) => {
    const key = /_WEAPON_PROPERTY_([A-Z]+)$/.exec(s)?.[1];
    return key ? [PROPERTY[key] ?? key[0] + key.slice(1).toLowerCase()] : [];
  });
  const reach = properties.includes("Reach") ? "10 ft" : "5 ft";
  const far = e.set("range") && `${e.set("range").replace(/\s*(ft\.?|feet)$/, "")} ft`;
  const ranged = properties.includes("Ammunition");
  return {
    name: e.name, dice, type: damage?.attrs.type ?? "", simple: e.supports.some((s) => s.includes("CATEGORY_SIMPLE")),
    range: !far ? reach : ranged ? far : `${reach} or ${far}`, ranged, properties,
    text: [properties.map((p) => (p === "Versatile" && e.set("versatile") ? `Versatile (${e.set("versatile")})` : p)).join(", "), e.text].filter(Boolean).join("\n\n"),
  };
}

function gear(e: Element): Entries["gear"][number] {
  const magic = e.type === "Magic Item" || Boolean(e.set("rarity"));
  const ac = e.set("armorClass");
  const says = [
    magic && e.set("type"), e.set("rarity"), e.set("attunement") === "true" && "Needs attunement",
    ac && `Armor class: ${ac}`, e.set("cost") && `Cost: ${e.set("cost")} ${e.setter("cost")?.attrs.currency ?? "gp"}`, e.set("weight") && `Weight: ${e.set("weight").replace(/\.$/, "")}`,
  ].filter(Boolean).map((s) => `${s}. `).join("").trim();
  return { name: e.name, kind: magic ? "Magic item" : e.set("category") || e.type, text: [says, e.text].filter(Boolean).join("\n\n") };
}

const GEAR = ["Item", "Armor", "Magic Item", "Weapon"];

export interface Read {
  /** What was found, by the name of the book it's from. */
  books: Map<string, Entries>;
  /** The files that couldn't be read, and why. */
  failed: { file: string; why: string }[];
}

/** Reads several files at once, as an element can use the text of one in another file. */
export function readAurora(files: { name: string; text: string }[]): Read {
  const out: Read = { books: new Map(), failed: [] };
  const byId = new Map<string, Node>();
  const found: Node[] = [];
  for (const f of files) {
    try {
      const root = child(parseXml(f.text), "elements");
      if (!root) throw new Error(/<index[\s>]/.test(f.text) ? "It's an index, which only lists links. Choose the XML files themselves." : "It isn't an Aurora content file.");
      for (const n of nodes(root)) if (n.tag === "element") {
        found.push(n);
        if (n.attrs.id) byId.set(n.attrs.id, n);
      }
    } catch (e) {
      out.failed.push({ file: f.name, why: e instanceof Error ? e.message : String(e) });
    }
  }
  for (const node of found) {
    const { name = "", type = "", source = "", id = "" } = node.attrs;
    if (!name.trim() || !(type === "Spell" || type === "Feat" || GEAR.includes(type))) continue;
    const setters = child(node, "setters");
    const setter = (key: string) => setters && nodes(setters).find((s) => s.attrs.name === key);
    const e: Element = {
      name: name.trim(), type, id, node, setter, set: (key) => rawText(setter(key)).trim(),
      supports: rawText(child(node, "supports")).split(",").map((s) => s.trim()).filter(Boolean),
      text: prose(child(node, "description"), byId),
    };
    const book = source.trim() || "My content";
    const into = out.books.get(book) ?? { spells: [], weapons: [], gear: [], feats: [] };
    out.books.set(book, into);
    if (type === "Spell") into.spells.push(spell(e));
    else if (type === "Feat") {
      const needs = rawText(child(node, "prerequisite")).trim();
      into.feats.push({ name: e.name, kind: "", text: [needs && `Needs: ${needs}.`, e.text].filter(Boolean).join("\n") });
    } else {
      const w = type === "Weapon" ? weapon(e) : null;
      if (w) into.weapons.push(w);
      else into.gear.push(gear(e));
    }
  }
  return out;
}
