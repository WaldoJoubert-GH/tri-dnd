// The assistant beside a homebrew book that's being written.

import { untrack } from "solid-js";
import { books } from "../characters/books";
import type { Editor } from "../homebrew/editor";
import { entriesOf, type Draft } from "../homebrew/model";
import { subclassesFor } from "../homebrew/subclasses";
import type { Asking } from "./asking";
import { AssistantPanel } from "./AssistantPanel";
import { BOOK } from "./bookTools";

export function BookAssistant(props: { editor: Editor; asking: Asking; onAdded: (id: string) => void; onClose: () => void }) {
  const { editor } = props;
  const read = () => JSON.parse(untrack(editor.text)) as Draft;
  return (
    <AssistantPanel
      asking={props.asking}
      onClose={props.onClose}
      topic={{
        subject: BOOK,
        chat: editor.book.key,
        read,
        apply(next) {
          const had = new Set(entriesOf(read().own).map((e) => e.id));
          editor.replace(next);
          const added = entriesOf(next.own).find((e) => !had.has(e.id));
          if (added) props.onAdded(added.id);
        },
        shelf: () => untrack(() => {
          // This one is read from the editor, which has what isn't saved yet.
          const others = books().filter((b) => b.key !== editor.book.key);
          return { books: others, subclasses: (name: string) => subclassesFor(name, others), open: (editor.entry() ?? editor.chapter())?.id };
        }),
        intro: () => `Describe what you want in ${editor.book.name.trim() || "this book"}. I'll compare it with the official rules and write it once you agree.`,
        examples: ["Make a level 2 spell about salt water", "Is what's open balanced?", "Write a d8 table of tavern rumours", "What's still missing in this book?"],
        placeholder: "Ask, or describe what you want",
        stale: "Change it in the book instead.",
        about: "Ask questions about your book, or describe what you want in it and have it written.",
        sends: "what the assistant reads in this book and your other books to answer",
      }}
    />
  );
}
