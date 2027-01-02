// Books beside the free rules: ones downloaded from Open5e, the player's own Aurora files, and the homebrew they write
// (../homebrew). They're kept in the database (src-tauri/src/books.rs) and only looked things up in; filling a sheet in
// goes by the free rules, and the subclasses in homebrew.

import { createSignal } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import { readAurora, type Read } from "./aurora";
import { library, type Library } from "./library";
import * as open5e from "./open5e";
import type { Own } from "../homebrew/model";

export type Entries = Pick<Library, "spells" | "weapons" | "gear" | "feats">;
export type Edition = "2024" | "2014";
export interface Book extends Entries {
  key: string;
  name: string;
  edition: Edition;
  /** Its licence, for one from Open5e. */
  licence: string;
  /** House rules, traits and subclass features of a homebrew book. `from` is what they're listed under. */
  features?: { name: string; text: string; from: string; note: string }[];
  /** What a homebrew book was made from. */
  own?: Own;
}

const KINDS = ["spells", "weapons", "gear", "feats"] as const;
export const count = (b: Entries & Pick<Book, "features">) => KINDS.reduce((n, k) => n + b[k].length, b.features?.length ?? 0);

export const FREE = "srd";
export const freeRules: Book = { key: FREE, name: "2024 free rules", edition: "2024", licence: "CC BY 4.0", spells: library.spells, weapons: library.weapons, gear: library.gear, feats: library.feats };

/** An entry's text for the sheet, which says where it's from: an open licence asks for that. */
export const credited = (text: string, b: Book) => (b.key === FREE ? text : `${text}\n\nFrom ${b.name}${b.licence && ` (${b.licence})`}.`.trim());

// ---- kept books

const [kept, setKept] = createSignal<Book[]>([]);
export const books = kept;
/** The book that's looked in: its key, or empty for all. Kept while the app is open. */
export const [source, setSource] = createSignal(FREE);

const sorted = (list: Book[]) => list.sort((a, b) => a.name.localeCompare(b.name));

let loading: Promise<void> | undefined;
/** Reads the kept books once. */
export const loadBooks = () =>
  (loading ??= invoke<string[]>("book_list").then(
    (all) => void setKept(sorted(all.map((b) => JSON.parse(b) as Book))),
    (e) => {
      loading = undefined;
      throw e;
    },
  ));

export async function saveBook(b: Book) {
  // First, or the books read later would take the place of this one.
  await loadBooks();
  await invoke("book_save", { key: b.key, data: JSON.stringify(b) });
  setKept((all) => sorted([...all.filter((x) => x.key !== b.key), b]));
}

export async function removeBook(key: string) {
  await invoke("book_delete", { key });
  setKept((all) => all.filter((x) => x.key !== key));
  if (source() === key) setSource(FREE);
}

// ---- the player's own files

/** What's in `more` takes the place of entries with the same name. */
export function merge(old: Entries, more: Entries): Entries {
  const both = <T extends { name: string }>(a: T[], b: T[]) => [...new Map([...a, ...b].map((x) => [x.name, x])).values()].sort((x, y) => x.name.localeCompare(y.name));
  return { spells: both(old.spells, more.spells), weapons: both(old.weapons, more.weapons), gear: both(old.gear, more.gear), feats: both(old.feats, more.feats) };
}

const NOTHING: Entries = { spells: [], weapons: [], gear: [], feats: [] };

/** Adds what's in the files to the books they name. */
export async function importFiles(files: File[]): Promise<{ added: Book[]; failed: Read["failed"] }> {
  await loadBooks();
  const { books: found, failed } = readAurora(await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() }))));
  const added: Book[] = [];
  for (const [name, entries] of found) {
    const key = `file:${name}`;
    const old = kept().find((b) => b.key === key);
    // Aurora is for the 2014 rules, unless the book says otherwise.
    const book: Book = { key, name, licence: "", edition: old?.edition ?? (/\b2024\b/.test(name) ? "2024" : "2014"), ...merge(old ?? NOTHING, entries) };
    await saveBook(book);
    added.push(book);
  }
  return { added, failed };
}

// ---- Open5e

type Endpoint = "spells" | "weapons" | "items" | "magicitems" | "feats";
export interface Offer { id: string; name: string; by: string; licence: string; url: string; about: string; get: Endpoint[] }

const KOBOLD = "https://koboldpress.com/kpstore/product";
/** Books Open5e shares with their publishers' licence. They aren't shipped with the app, as the OGL's terms would then cover it. */
export const OFFERS: Offer[] = [
  { id: "srd-2014", name: "2014 free rules", by: "Wizards of the Coast", licence: "CC BY 4.0", url: "https://www.dndbeyond.com/srd", about: "319 spells, 736 items", get: ["spells", "weapons", "items", "magicitems", "feats"] },
  { id: "spells-that-dont-suck", name: "Spells That Don't Suck", by: "Somanyrobots", licence: "CC BY 4.0", url: "https://www.somanyrobots.com/s/Spells-That-Dont-Suck-compressed.pdf", about: "180 spells", get: ["spells"] },
  { id: "toh", name: "Tome of Heroes", by: "Kobold Press", licence: "OGL 1.0a", url: `${KOBOLD}/tome-of-heroes-for-5th-edition/`, about: "91 spells, 13 feats", get: ["spells", "feats"] },
  { id: "deepm", name: "Deep Magic", by: "Kobold Press", licence: "OGL 1.0a", url: `${KOBOLD}/deep-magic-for-5th-edition-hardcover/`, about: "515 spells", get: ["spells"] },
  { id: "deepmx", name: "Deep Magic Extended", by: "Kobold Press", licence: "OGL 1.0a", url: "https://koboldpress.com/deepmagic", about: "64 spells", get: ["spells"] },
  { id: "vom", name: "Vault of Magic", by: "Kobold Press", licence: "OGL 1.0a", url: `${KOBOLD}/vault-of-magic-for-5th-edition/`, about: "1,063 magic items", get: ["magicitems"] },
];

async function ask(what: Endpoint, id: string): Promise<open5e.Raw[]> {
  // Their server can take a while.
  const r = await fetch(`https://api.open5e.com/v2/${what}/?format=json&limit=2000&document__key=${id}`, { signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`Open5e answered ${r.status}.`);
  const body = await r.json();
  if (!Array.isArray(body.results) || body.next || body.count !== body.results.length) throw new Error("Open5e didn't send all of it.");
  return body.results;
}

/** An Open5e book from its answers, by endpoint. */
export function fromOpen5e(o: Offer, got: Partial<Record<Endpoint, open5e.Raw[]>>): Book {
  const entries: Entries = {
    spells: (got.spells ?? []).map(open5e.spell), weapons: (got.weapons ?? []).map(open5e.weapon),
    gear: [...(got.items ?? []).map(open5e.gear), ...(got.magicitems ?? []).map(open5e.magicItem)], feats: (got.feats ?? []).map(open5e.feat),
  };
  return { key: `open5e:${o.id}`, name: o.name, edition: "2014", licence: o.licence, ...merge(NOTHING, entries) };
}

export async function download(o: Offer) {
  try {
    const got = Object.fromEntries(await Promise.all(o.get.map(async (what) => [what, await ask(what, o.id)])));
    await saveBook(fromOpen5e(o, got));
  } catch (e) {
    throw new Error(`${o.name} couldn't be downloaded. ${e instanceof Error ? e.message : e}`);
  }
}
