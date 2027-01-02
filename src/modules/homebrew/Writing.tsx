// A box to write in, with buttons for its Markdown. It shows what's written as it looks, and the Markdown while it's written in.

import { For, Show, createSignal, onCleanup } from "solid-js";
import Bold from "lucide-solid/icons/letter-b";
import Dices from "lucide-solid/icons/dices";
import Heading from "lucide-solid/icons/heading-3";
import Italic from "lucide-solid/icons/italic";
import List from "lucide-solid/icons/list";
import Quote from "lucide-solid/icons/quote";
import { Button, FIELD } from "../../shared/ui/controls";
import { Glyph, type Icon } from "../../shared/ui/icon";
import { Prose } from "./EntryView";
import { placeIn } from "./prose";

const lines = (s: string, mark: string) => s.split("\n").map((l) => mark + l).join("\n");
const FORMAT: [label: string, icon: Icon, block: boolean, make: (picked: string) => string][] = [
  ["Bold", Bold, false, (s) => `**${s || "bold"}**`],
  ["Italic", Italic, false, (s) => `*${s || "italic"}*`],
  ["Heading", Heading, true, (s) => `### ${s || "Heading"}\n\n`],
  ["List", List, true, (s) => lines(s || "First\nSecond", "- ")],
  ["Read aloud", Quote, true, (s) => lines(s || "Read this to the players.", "> ")],
  ["Random table", Dices, true, () => "| d4 | What happens |\n| --- | --- |\n| 1 | First |\n| 2 | Second |\n| 3 | Third |\n| 4 | Fourth |\n"],
];

export function Writing(props: { value: string; onInput: (text: string) => void; id?: string; label?: string; tall?: boolean }) {
  let area!: HTMLTextAreaElement;
  const [writing, setWriting] = createSignal(false);
  const shown = () => !writing() && Boolean(props.value.trim());
  const height = () => (props.tall ? "min-h-80" : "min-h-32");

  // The box changes height when it's left. While the mouse is down that waits, or what's being clicked would move away from under it.
  let down = false;
  const settle = () => setWriting(document.activeElement === area);
  const press = () => void (down = true);
  const release = () => {
    down = false;
    if (writing()) setTimeout(settle);
  };
  document.addEventListener("pointerdown", press, true);
  for (const e of ["pointerup", "pointercancel"]) document.addEventListener(e, release, true);
  onCleanup(() => {
    document.removeEventListener("pointerdown", press, true);
    for (const e of ["pointerup", "pointercancel"]) document.removeEventListener(e, release, true);
  });

  const put = (block: boolean, make: (picked: string) => string) => {
    const { selectionStart: from, selectionEnd: to, value } = area;
    const before = block && from && !value.slice(0, from).endsWith("\n\n") ? (value[from - 1] === "\n" ? "\n" : "\n\n") : "";
    area.focus();
    // Deprecated, but nothing else keeps the field's own undo.
    document.execCommand("insertText", false, before + make(value.slice(from, to)));
  };
  /** Starts writing where it was clicked. Dice still roll, and text can be selected. */
  const open = (e: MouseEvent & { currentTarget: HTMLElement }) => {
    if ((e.target as HTMLElement).closest("button") || !getSelection()?.isCollapsed) return;
    // Deprecated too, but what replaces it is missing from older WebKit.
    const at = document.caretRangeFromPoint(e.clientX, e.clientY);
    let place = props.value.length;
    if (at && e.target !== e.currentTarget && e.currentTarget.contains(at.startContainer)) {
      const before = document.createRange();
      before.setStart(e.currentTarget, 0);
      before.setEnd(at.startContainer, at.startOffset);
      const node = at.startContainer;
      place = placeIn(props.value, before.toString(), node.nodeType === Node.TEXT_NODE ? node.textContent![at.startOffset] : undefined);
    }
    setWriting(true);
    area.setSelectionRange(place, place);
    area.focus();
  };

  return (
    <div class="relative grid">
      <div role="group" aria-label="Formatting" class="flex flex-wrap rounded-t-md border border-b-0 border-input p-0.5">
        <For each={FORMAT}>{([label, icon, block, make]) => <Button size="icon" variant="ghost" class="text-muted-foreground" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => put(block, make)}><Glyph icon={icon} class="" /></Button>}</For>
      </div>
      {/* Always there, so that its label, the Tab key and the buttons reach it. */}
      <textarea
        ref={area} id={props.id} aria-label={props.label} value={props.value}
        class={shown() ? "sr-only" : `${FIELD} h-auto! resize-y rounded-t-none! py-2! leading-relaxed field-sizing-content ${height()}`}
        onInput={(e) => props.onInput(e.currentTarget.value)} onFocus={() => setWriting(true)} onBlur={() => !down && settle()}
      />
      <Show when={shown()}>
        <div class={`writing ${FIELD} h-auto! cursor-text rounded-t-none! py-2! leading-relaxed wrap-anywhere select-text ${height()}`} title="Click to edit" onClick={open}><Prose text={props.value} /></div>
      </Show>
    </div>
  );
}
