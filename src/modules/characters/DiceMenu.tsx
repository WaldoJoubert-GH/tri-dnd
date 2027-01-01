// The dice button at the bottom left, and the menu it opens: pick any dice and throw them together.

import { For, Show, createEffect, createSignal, on, onCleanup } from "solid-js";
import { createStore } from "solid-js/store";
import ChevronsDown from "lucide-solid/icons/chevrons-down";
import ChevronsUp from "lucide-solid/icons/chevrons-up";
import Dices from "lucide-solid/icons/dices";
import Minus from "lucide-solid/icons/minus";
import Palette from "lucide-solid/icons/palette";
import Plus from "lucide-solid/icons/plus";
import X from "lucide-solid/icons/x";
import { loadPortrait } from "../dice/load";
import { type Group, MOST_DICE } from "../dice/pool";
import { KINDS, type Kind, styleOf } from "../dice/style";
import { Button, Segments } from "../../shared/ui/controls";
import { d20Dice, signed } from "./rules";
import { useSheet } from "./sheet";
import type { RollMode } from "./types";

/** One of the character's dice, or an icon until it's drawn. */
function Picture(props: { kind: Kind; class: string }) {
  const { c } = useSheet();
  const [drawn, setDrawn] = createSignal(false);
  let canvas!: HTMLCanvasElement;
  let gone = false;
  onCleanup(() => (gone = true));
  createEffect(on(() => JSON.stringify(styleOf(c.dice, props.kind)), () => {
    loadPortrait().then((p) => {
      if (gone) return;
      p.portrait(canvas, props.kind, styleOf(c.dice, props.kind));
      setDrawn(true);
    }).catch(() => {});
  }));
  return (
    <span class={`relative grid shrink-0 place-items-center ${props.class}`} aria-hidden="true">
      <Show when={!drawn()}><Dices class="size-1/2 text-muted-foreground" /></Show>
      <canvas ref={canvas} width="128" height="128" class="absolute inset-0 size-full" />
    </span>
  );
}

export function DiceMenu() {
  const sheet = useSheet();
  const [open, setOpen] = createSignal(false);
  const [picked, setPicked] = createStore<Partial<Record<Kind, number>>>({});
  const [bonus, setBonus] = createSignal(0);
  const [mode, setMode] = createSignal<RollMode>("normal");
  let button!: HTMLButtonElement;

  const count = (k: Kind) => picked[k] ?? 0;
  const chosen = () => KINDS.filter((k) => count(k) > 0);
  /** On the table, where a d100 is two dice and a d20 with advantage is too. */
  const add = (k: Kind, n: number) => {
    const table = chosen().reduce((sum, x) => sum + count(x) * (x === "d100" ? 2 : 1), 0) + (n > 0 ? (k === "d100" ? 2 : 1) : 0);
    if (n < 0 || table < MOST_DICE) setPicked(k, Math.max(0, count(k) + n));
  };
  const close = () => {
    setOpen(false);
    for (const k of KINDS) setPicked(k, 0);
    setBonus(0);
    setMode("normal");
  };
  const name = () => chosen().map((k) => `${count(k)}${k}`).join(" + ") + (bonus() ? ` ${signed(bonus())}` : "");
  const roll = () => {
    const how = count("d20") === 1 ? mode() : "normal";
    const groups: Group[] = chosen().map((k) => (k === "d20" && count(k) === 1 ? d20Dice(how) : { sides: Number(k.slice(1)), count: count(k) }));
    void sheet.custom(`${name()}${how === "normal" ? "" : `, ${how}`}`, groups, bonus());
    close();
    button.focus();
  };

  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open() || sheet.over()) return;
    close();
    button.focus();
  };
  document.addEventListener("keydown", key);
  onCleanup(() => document.removeEventListener("keydown", key));

  return (
    <div class="fixed bottom-9 left-4 z-20 flex flex-col items-start gap-2">
      <Show when={open()}>
        <div role="group" aria-label="Pick dice" class="flex max-h-[calc(100dvh-8rem)] flex-col overflow-y-auto rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg">
          <For each={KINDS}>
            {(k) => (
              <button
                class="flex min-w-32 shrink-0 items-center gap-2 rounded-md px-1.5 py-0.5 text-left font-semibold hover:bg-muted"
                classList={{ "bg-accent": count(k) > 0 }}
                title="Right-click takes one away"
                aria-label={`Add a ${k}${count(k) ? `, ${count(k)} picked` : ""}`}
                onClick={() => add(k, 1)}
                onContextMenu={(e) => { e.preventDefault(); add(k, -1); }}
                onKeyDown={(e) => ["Delete", "Backspace", "-"].includes(e.key) && add(k, -1)}
              >
                <Picture kind={k} class="size-11 [@media(max-height:45rem)]:size-8" />
                {k}
                <Show when={count(k)}><span class="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground tabular-nums">{count(k)}</span></Show>
              </button>
            )}
          </For>
          <Button size="sm" variant="ghost" class="mt-1 border-t-border! rounded-t-none! text-muted-foreground" onClick={() => { close(); sheet.setOver({ kind: "dice" }); }}><Palette /> Customise dice</Button>
        </div>
      </Show>
      <div class="flex items-center gap-2.5">
        <button
          ref={button}
          class="grid size-14 place-items-center rounded-full border-2 border-primary bg-popover shadow-lg hover:bg-accent"
          aria-expanded={open()} aria-label={open() ? "Close dice" : "Dice"} title={open() ? "Close" : "Roll any dice"}
          onClick={() => (open() ? close() : setOpen(true))}
        >
          <Show when={open()} fallback={<Picture kind="d20" class="size-12" />}><X class="size-6" /></Show>
        </button>
        <Show when={open() && chosen().length}>
          <div class="flex flex-wrap items-center gap-2 rounded-xl border bg-popover p-2 shadow-lg">
            <Button class="px-4! font-semibold" onClick={roll}><Dices /> Roll {name()}</Button>
            <div class="flex items-center rounded-md border shadow-xs" role="group" aria-label="Modifier">
              <Button size="icon" variant="ghost" aria-label="Lower the modifier" onClick={() => setBonus((n) => Math.max(-99, n - 1))}><Minus /></Button>
              <output class="min-w-8 text-center font-semibold tabular-nums">{signed(bonus())}</output>
              <Button size="icon" variant="ghost" aria-label="Raise the modifier" onClick={() => setBonus((n) => Math.min(99, n + 1))}><Plus /></Button>
            </div>
            <Show when={count("d20") === 1}>
              <Segments
                label="How to roll the d20" value={mode()} onChange={(m) => setMode(m as RollMode)}
                options={[["disadvantage", "Disadv.", "Disadvantage", ChevronsDown], ["normal", "Normal", undefined, Minus], ["advantage", "Adv.", "Advantage", ChevronsUp]]}
              />
            </Show>
          </div>
        </Show>
      </div>
    </div>
  );
}
