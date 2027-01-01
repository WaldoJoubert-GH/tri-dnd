// The subclasses in the player's homebrew books, to fill a sheet in from.

import type { Book } from "../characters/books";
import type { Subclass } from "../characters/library";
import { entriesOf, sheetText } from "./model";

/** Those for a class. Of two with the same name, the first book's. */
export function subclassesFor(className: string, books: Book[]): (Subclass & { book: string })[] {
  const found = new Map<string, Subclass & { book: string }>();
  for (const b of books) {
    for (const e of b.own ? entriesOf(b.own) : []) {
      const name = e.name.trim();
      if (e.kind !== "subclass" || !name || found.has(name) || String(e.values.className).trim().toLowerCase() !== className.toLowerCase()) continue;
      const features = e.rows.filter((r) => r.name.trim()).sort((x, y) => x.level - y.level)
        .map((r) => ({ name: r.name.trim(), level: r.level, text: [sheetText(r.text), e.credit && `Based on ${e.credit}.`].filter(Boolean).join("\n\n") }));
      found.set(name, { name, features, book: b.name });
    }
  }
  return [...found.values()];
}
