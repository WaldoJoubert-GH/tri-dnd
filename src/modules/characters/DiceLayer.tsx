// The dice and results over the sheet, and the menu of a right-clicked roll. Both are popovers, so
// they show above an open <dialog> too.

import { For, Show, createEffect, on, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import { loadTray } from "../dice/load";
import { diceSettings } from "../dice/settings";
import { Glyph } from "../../shared/ui/icon";
import { type RollMenu, useSheet } from "./sheet";

const SHOWN_MS = 9000;

export function DiceLayer() {
  const sheet = useSheet();
  const { c, results, rolling, rollMenu } = sheet;
  let layer!: HTMLDivElement;
  let timer: number | undefined;
  let gone = false;

  // Loaded now, so the first roll needn't wait.
  onMount(() => void loadTray().then((tray) => {
    if (!tray || gone) return;
    layer.prepend(tray.canvas);
    void tray.prepare(c.dice);
  }));
  onCleanup(() => {
    gone = true;
    clearTimeout(timer);
    void loadTray().then((tray) => tray?.clear());
  });

  createEffect(on([rolling, results], ([rolling, results]) => {
    clearTimeout(timer);
    if (!rolling && !results.length) return;
    // Shown again for each roll, to come above a dialog opened since.
    if (layer.matches(":popover-open")) layer.hidePopover();
    layer.showPopover();
    if (!rolling) timer = window.setTimeout(sheet.dismiss, SHOWN_MS);
  }));

  // Any press clears them, and still does what it was for.
  const press = (e: PointerEvent) => {
    if (!rolling() && results().length && !(e.target as Element).closest("[data-keeps-dice]")) sheet.dismiss();
  };
  const key = (e: KeyboardEvent) => e.key === "Escape" && !sheet.over() && !rolling() && sheet.dismiss();
  document.addEventListener("pointerdown", press, true);
  document.addEventListener("keydown", key);
  onCleanup(() => {
    document.removeEventListener("pointerdown", press, true);
    document.removeEventListener("keydown", key);
  });

  createEffect(on(() => [JSON.stringify(c.dice), diceSettings().size] as const, ([, size]) => void loadTray().then((tray) => tray?.restyle(c.dice, size)), { defer: true }));

  return (
    <>
      <div ref={layer} popover="manual" class="pointer-events-none fixed inset-0 m-0 size-auto max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 text-foreground">
        {/* Beside the panel that changes the dice. */}
        <div role="status" data-keeps-dice class="absolute bottom-10 flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-2" classList={{ "right-4": sheet.over()?.kind !== "dice", "right-4 lg:right-[26rem]": sheet.over()?.kind === "dice" }}>
          <For each={results()}>
            {(r, i) => {
              const color = () => (r.natural === 20 ? "text-emerald-700 dark:text-emerald-400" : r.natural === 1 ? "text-destructive" : "");
              const latest = () => i() === results().length - 1;
              return (
                <div class="pointer-events-auto grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-xl border border-l-4 border-l-primary bg-popover px-4 py-2.5 text-popover-foreground shadow-lg">
                  <p class="font-semibold">{r.what}</p>
                  <strong class={`col-start-2 row-span-3 row-start-1 leading-none tabular-nums ${latest() ? "text-4xl" : "text-2xl"} ${color()}`}>{r.total}</strong>
                  <p class="max-h-20 overflow-y-auto text-xs text-muted-foreground">{r.detail}</p>
                  <Show when={r.natural === 1}><p class={`text-xs font-semibold ${color()}`}>Natural 1</p></Show>
                  <Show when={latest() && r.again}>{(again) => <button class="flex items-center gap-1 justify-self-start pt-0.5 text-xs font-medium text-primary hover:underline" onClick={() => again()()}><RotateCcw class="size-3" /> Roll again</button>}</Show>
                </div>
              );
            }}
          </For>
        </div>
      </div>
      <Show when={rollMenu()} keyed>{(m) => <Portal mount={m.host}><Ways menu={m} onClose={() => rollMenu() === m && sheet.setRollMenu(null)} /></Portal>}</Show>
    </>
  );
}

function Ways(props: { menu: RollMenu; onClose: () => void }) {
  let el!: HTMLDivElement;
  onMount(() => {
    el.showPopover();
    const { width, height } = el.getBoundingClientRect();
    el.style.left = `${Math.min(props.menu.x, innerWidth - width - 8)}px`;
    el.style.top = `${Math.min(props.menu.y, innerHeight - height - 8)}px`;
    el.querySelector("button")?.focus();
  });
  const move = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...el.querySelectorAll("button")];
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length].focus();
  };
  return (
    <div ref={el} popover="auto" role="menu" aria-label="How to roll" class="fixed m-0 min-w-40 rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-lg" onToggle={(e) => e.newState === "closed" && props.onClose()} onKeyDown={move}>
      <For each={props.menu.choices}>
        {(w) => <button role="menuitem" class="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-muted focus-visible:bg-muted" onClick={() => { el.hidePopover(); w.run(); }}><Glyph icon={w.icon} />{w.label}</button>}
      </For>
    </div>
  );
}
