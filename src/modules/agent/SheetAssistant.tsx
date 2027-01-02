// The assistant beside a character sheet.

import { untrack } from "solid-js";
import { books } from "../characters/books";
import { useSheet } from "../characters/sheet";
import type { Character } from "../characters/types";
import { subclassesFor } from "../homebrew/subclasses";
import { AssistantPanel } from "./AssistantPanel";
import { SHEET } from "./sheetTools";

export function SheetAssistant(props: { onClose: () => void }) {
  const sheet = useSheet();
  return (
    <AssistantPanel
      asking={sheet}
      onClose={props.onClose}
      topic={{
        subject: SHEET,
        chat: `character:${sheet.id}`,
        read: () => JSON.parse(untrack(sheet.text)) as Character,
        apply: sheet.replace,
        shelf: () => ({ books: untrack(books), subclasses: (name) => subclassesFor(name, untrack(books)) }),
        intro: () => `Tell me what happened, or what you want on ${sheet.c.name || "this character"}'s sheet. I'll look up the rules and fill it in once you agree.`,
        examples: ["I took 9 damage and cast a level 1 spell", "We reached the next level", "What should I still fill in?", "Give me ideas for a flaw that fits my background"],
        placeholder: "Ask, or say what happened",
        stale: "Versions has earlier copies of the sheet.",
        about: "Ask questions about your sheet, or say what happened and have it filled in.",
        sends: "what the assistant reads on this sheet to answer, including its story and secrets when they matter,",
      }}
    />
  );
}
