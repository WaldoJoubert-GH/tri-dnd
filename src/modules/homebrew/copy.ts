// Starting an entry from one in the free rules or another book.

import type { Book } from "../characters/books";
import { library } from "../characters/library";
import { entriesOf, newEntry, type Entry, type Kind } from "./model";

/** What the free rules' licence asks to be said about them. */
export const SRD_CREDIT = "the System Reference Document 5.2 by Wizards of the Coast LLC (dndbeyond.com/srd), licensed under CC BY 4.0";

export interface Source { name: string; from: string; make: () => Entry }

const RARITY = "Common|Uncommon|Rare|Very Rare|Legendary|Artifact";

/** Takes apart the text a sheet shows, so what a field is for ends up in it. */
const spell = (s: Book["spells"][number], credit: string) => {
  const m = /^(?:Casting time: (.+?)\. )?(Ritual\. )?Duration: (.+?)\. Components: (.*?)\.\n\n/.exec(s.text);
  return newEntry("spell", {
    name: s.name, credit, text: m ? s.text.slice(m[0].length) : s.text,
    values: { level: String(s.level), school: s.school ?? "", cost: s.cost, range: s.range, concentration: s.concentration, attack: s.attack, dice: s.dice, type: s.type, perLevel: s.perLevel, classes: s.classes.join(", "), time: m?.[1] ?? "", ritual: Boolean(m?.[2]), duration: m?.[3] ?? "", components: m?.[4] ?? "" },
  });
};
const weapon = (w: Book["weapons"][number], credit: string) => {
  // Its text lists the properties again, sometimes with more about them, such as Versatile's dice.
  const [first, ...rest] = w.text.split("\n\n");
  const lists = w.properties.every((p) => first.includes(p));
  return newEntry("weapon", {
    name: w.name, credit, text: lists ? rest.join("\n\n") : w.text,
    values: { dice: w.dice, type: w.type, range: w.range, properties: lists ? first : w.properties.join(", "), simple: w.simple ? "simple" : "martial", ranged: w.ranged },
  });
};
const item = (g: Book["gear"][number], credit: string) => {
  const m = new RegExp(`^(?:(.+?)\\. )?(${RARITY})\\. ?(Needs attunement[^.]*\\.)?\\s*\\n\\n`).exec(g.text);
  return newEntry("item", { name: g.name, credit, text: m ? g.text.slice(m[0].length) : g.text, values: { sort: g.kind === "Magic item" ? g.kind : "Adventuring Gear", type: m?.[1] ?? "", rarity: m?.[2] ?? "", attunement: Boolean(m?.[3]) } });
};
const feat = (f: Book["feats"][number], credit: string) => {
  const m = /^Needs: (.+)\.\n/.exec(f.text);
  return newEntry("feat", { name: f.name, credit, text: m ? f.text.slice(m[0].length) : f.text, values: { sort: f.kind, needs: m?.[1] ?? "", ...f.numbers } });
};

/** What there is to start from, the free rules' first. */
export function sources(kind: Kind, free: Book, books: Book[]): Source[] {
  const out: Source[] = [];
  for (const b of [free, ...books]) {
    const srd = b.key === free.key;
    if (b.own) {
      // The player's own are copied as they wrote them.
      for (const e of entriesOf(b.own)) if (e.kind === kind && e.name) out.push({ name: e.name, from: b.name, make: () => newEntry(kind, e) });
      continue;
    }
    const credit = srd ? SRD_CREDIT : `${b.name}${b.licence && ` (${b.licence})`}`;
    const add = <T extends { name: string }>(all: T[], make: (x: T, credit: string) => Entry) => out.push(...all.map((x) => ({ name: x.name, from: b.name, make: () => make(x, credit) })));
    if (kind === "spell") add(b.spells, spell);
    if (kind === "weapon") add(b.weapons, weapon);
    if (kind === "item") add(b.gear, item);
    if (kind === "feat") add(b.feats, feat);
    if (srd && kind === "species") add(library.species, (s) => newEntry("species", { name: s.name, credit, values: { speed: s.speed, size: s.traits.find((t) => t.name === "Size")?.text ?? "" }, rows: s.traits.filter((t) => t.name !== "Size") }));
    if (srd && kind === "subclass") add(library.classes.flatMap((c) => c.subclasses.map((s) => ({ ...s, className: c.name }))), (s) => newEntry("subclass", { name: s.name, credit, values: { className: s.className }, rows: s.features }));
  }
  return out;
}
