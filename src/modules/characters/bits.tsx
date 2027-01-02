// Small pieces the sheet's panels share.

import { For, Show, createResource, createSignal, useContext, type ParentProps } from "solid-js";
import Pencil from "lucide-solid/icons/pencil";
import Upload from "lucide-solid/icons/upload";
import Minus from "lucide-solid/icons/minus";
import Plus from "lucide-solid/icons/plus";
import Star from "lucide-solid/icons/star";
import Target from "lucide-solid/icons/target";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import Ban from "lucide-solid/icons/ban";
import ChevronsDown from "lucide-solid/icons/chevrons-down";
import ChevronsUp from "lucide-solid/icons/chevrons-up";
import Dices from "lucide-solid/icons/dices";
import { onColor } from "../../shared/ui/color";
import { Button, Select } from "../../shared/ui/controls";
import { Glyph, type Icon } from "../../shared/ui/icon";
import { attempt, toast } from "../../shared/ui/toast";
import { rollPlain } from "../dice/pool";
import { damageIcon } from "./icons";
import { tokenUrl } from "./media";
import { formatDice, parseDice, readPool, score, signed, splitDice } from "./rules";
import { type RollMenu, SheetContext, useSheet } from "./sheet";
import type { Attack, RollMode, Spell } from "./types";

/** A character's token, or their initial on their colour. */
export function Mark(props: { name: string; color: string; token: string; class?: string }) {
  const [url] = createResource(() => props.token || undefined, tokenUrl);
  return (
    <Show when={props.token && url()} fallback={<Initial name={props.name} color={props.color} class={props.class} />}>
      {(src) => <img src={src()} alt="" class={`shrink-0 rounded-md border-2 object-cover ${props.class ?? ""}`} style={{ "border-color": props.color }} />}
    </Show>
  );
}

const Initial = (props: { name: string; color: string; class?: string }) => (
  <span class={`grid shrink-0 place-items-center rounded-md font-bold ${props.class ?? ""}`} style={{ background: props.color, color: onColor(props.color) }} aria-hidden="true">
    {props.name.trim().charAt(0).toUpperCase() || "?"}
  </span>
);

/** A button that asks for a file, and is busy until `onPick` is done with it. */
export function Pick(props: { label: string; accept: string; onPick: (f: File) => Promise<unknown> }) {
  const [busy, setBusy] = createSignal(false);
  let input!: HTMLInputElement;
  return (
    <>
      <Button size="sm" variant="outline" disabled={busy()} onClick={() => input.click()}><Upload /> {busy() ? "Adding" : props.label}</Button>
      <input
        ref={input} type="file" accept={props.accept} class="hidden" aria-label={props.label}
        onChange={async () => {
          const file = input.files?.[0];
          input.value = "";
          if (!file) return;
          setBusy(true);
          await attempt(() => props.onPick(file));
          setBusy(false);
        }}
      />
    </>
  );
}

export const about = (c: { level: number; species: string; className: string; background?: string }) =>
  `Level ${c.level} ${[c.species, c.className].filter(Boolean).join(" ")}${c.background ? `, ${c.background}` : ""}`;

/** Hollow for none, filled for proficient, ringed for expertise. */
export function Proficiency(props: { times: number }) {
  const label = () => ["Not proficient", "Proficient", "Expertise"][props.times];
  return (
    <span title={label()} class={`relative size-2 shrink-0 rounded-full border ${props.times ? "border-primary bg-primary" : "border-muted-foreground"} ${props.times === 2 ? "ring-2 ring-primary/40" : ""}`}>
      <span class="sr-only">{label()}</span>
    </span>
  );
}

/** Opens the menu of ways to make a roll, where it was right-clicked or under the button. */
export function useHow() {
  const { setRollMenu } = useSheet();
  return (e: MouseEvent & { currentTarget: HTMLElement }, choices: RollMenu["choices"]) => {
    e.preventDefault();
    const at = e.currentTarget.getBoundingClientRect();
    // The keyboard's menu key has no place of its own.
    const [x, y] = e.clientX || e.clientY ? [e.clientX, e.clientY] : [at.left, at.bottom];
    setRollMenu({ x, y, host: e.currentTarget.closest("dialog") ?? document.body, choices });
  };
}
export const d20Ways = (roll: (how: RollMode) => void): RollMenu["choices"] => [
  { label: "Advantage", icon: ChevronsUp, run: () => roll("advantage") },
  { label: "Normal", icon: Minus, run: () => roll("normal") },
  { label: "Disadvantage", icon: ChevronsDown, run: () => roll("disadvantage") },
];

/** What makes a button roll a d20: a click, or a right-click to choose how. */
export function useCheck() {
  const sheet = useSheet();
  const how = useHow();
  return (what: string, bonus: () => number) => ({
    onClick: () => void sheet.d20(what, bonus()),
    onContextMenu: (e: MouseEvent & { currentTarget: HTMLElement }) => how(e, d20Ways((mode) => void sheet.d20(what, bonus(), mode))),
  });
}

export function RollButton(props: { what: string; bonus: number }) {
  const check = useCheck();
  return (
    <button
      class="min-w-9 rounded-md px-1.5 py-0.5 text-right font-semibold tabular-nums hover:bg-primary hover:text-primary-foreground"
      aria-label={`Roll ${props.what} ${signed(props.bonus)}`}
      {...check(props.what, () => props.bonus)}
    >
      {signed(props.bonus)}
    </button>
  );
}

/** A title over part of a tab, with its buttons at the end of the line. */
export const Heading = (props: ParentProps<{ title: string; icon: Icon }>) => (
  <header class="mt-3 flex min-h-7 items-center justify-between gap-2 border-b">
    <h2 class="flex items-center gap-1.5 text-xs font-bold tracking-wide text-primary uppercase"><Glyph icon={props.icon} class="size-3.5" />{props.title}</h2>
    {props.children}
  </header>
);

/** Text that's edited where it stands, and grows with it. `line` keeps it to one paragraph. */
export function Inline(props: { value: string; onInput: (v: string) => void; label: string; placeholder?: string; line?: boolean; class?: string; ref?: (el: HTMLTextAreaElement) => void }) {
  return (
    <textarea
      ref={props.ref}
      rows={1}
      aria-label={props.label}
      placeholder={props.placeholder}
      class={`-mx-1.5 block field-sizing-content w-[calc(100%+0.75rem)] min-w-0 resize-none rounded bg-transparent px-1.5 py-0.5 placeholder:text-muted-foreground hover:bg-muted/60 focus:bg-muted/60 not-supports-[field-sizing:content]:resize-y ${props.line ? "" : "not-supports-[field-sizing:content]:min-h-16"} ${props.class ?? ""}`}
      value={props.value}
      onKeyDown={(e) => props.line && e.key === "Enter" && !e.isComposing && e.preventDefault()}
      onInput={(e) => props.onInput(props.line ? e.currentTarget.value.replace(/\s*\n\s*/g, " ") : e.currentTarget.value)}
    />
  );
}

export const NameButton = (props: { name: string; label?: string; class?: string; onClick: () => void }) => (
  <button class={`min-w-0 truncate text-left decoration-primary underline-offset-4 hover:underline ${props.class ?? ""}`} aria-label={props.label} onClick={props.onClick}>{props.name}</button>
);

/** Uses as marks to click: filled is available, hollow is spent. Many of them become a count. */
export function Pips(props: { max: number; left: number; label: string; onPick: (index: number) => void }) {
  return (
    <Show
      when={props.max <= 10}
      fallback={
        <span class="flex items-center gap-1.5 tabular-nums">
          <Button size="xs" variant="outline" aria-label={`Spend ${props.label}`} disabled={props.left < 1} onClick={() => props.onPick(props.left - 1)}><Minus /></Button>
          {props.left} of {props.max}
          <Button size="xs" variant="outline" aria-label={`Restore ${props.label}`} disabled={props.left >= props.max} onClick={() => props.onPick(props.left)}><Plus /></Button>
        </span>
      }
    >
      <span class="flex flex-wrap gap-1">
        <For each={Array.from({ length: props.max }, (_, i) => i)}>
          {(i) => (
            <button
              class={`size-5 rounded-md border-2 border-primary ${i < props.left ? "bg-primary" : ""}`}
              aria-label={`${props.label} ${i + 1}, ${i < props.left ? "available" : "spent"}`}
              onClick={() => props.onPick(i)}
            />
          )}
        </For>
      </span>
    </Show>
  );
}

/** Rolls dice with no sheet open, and only says what they came to. */
export function rollAside(dice: string) {
  const pool = readPool(dice);
  if (!pool) return;
  const r = score(pool.groups, pool.bonus, rollPlain(pool.groups));
  toast({ text: `${dice}: ${r.total}`, detail: r.detail });
}

/** Text with its dice to roll: across the sheet when there is one. `what` is what they're for. */
export function DiceText(props: { text: string; what?: string }) {
  const sheet = useContext(SheetContext);
  const roll = (dice: string) => {
    const pool = readPool(dice);
    if (sheet && pool) void sheet.custom(props.what ? `${props.what}, ${dice}` : dice, pool.groups, pool.bonus);
    else rollAside(dice);
  };
  const Die = (p: { dice: string }) => <button type="button" class="dice" title="Roll" onClick={() => roll(p.dice)}>{p.dice}</button>;
  return <For each={splitDice(props.text)}>{(part, i) => (i() % 2 ? part.startsWith("(") ? <mark>(<Die dice={part.slice(1, -1)} />)</mark> : <Die dice={part} /> : part)}</For>;
}

/** One entry in a tab: its icon and name, a line about it, its controls and an edit button. */
export function Row(props: ParentProps<{ name: string; icon: Icon; note?: string; /** Cuts a long note short. */ short?: boolean; /** The note is rules text, with dice to roll. */ rules?: boolean; onOpen?: () => void; onEdit: () => void }>) {
  return (
    <li class="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
      <Glyph icon={props.icon} />
      <div class="min-w-36 flex-1">
        <Show when={props.onOpen} fallback={<p class="font-medium">{props.name}</p>}>
          {(open) => <NameButton name={props.name} class="font-medium" onClick={() => open()()} />}
        </Show>
        <Show when={props.note}><p class="text-xs whitespace-pre-line text-muted-foreground" classList={{ "line-clamp-3": props.short }}><Show when={props.rules} fallback={props.note}><DiceText text={props.note!} what={props.name} /></Show></p></Show>
      </div>
      <div class="ml-auto flex items-center gap-1.5">
        {props.children}
        <Button size="icon" variant="ghost" class="text-muted-foreground" aria-label={`Edit ${props.name}`} onClick={props.onEdit}><Pencil /></Button>
      </div>
    </li>
  );
}

export function AttackControls(props: { attack: Attack }) {
  const sheet = useSheet();
  const how = useHow();
  const critical = () => sheet.critical() === props.attack.id;
  const dice = () => {
    const d = parseDice(props.attack.dice);
    return d ? formatDice(d) : props.attack.dice;
  };
  return (
    <>
      <Button size="sm" class="min-w-16 tabular-nums" aria-label={`Roll to hit with ${props.attack.name} ${signed(props.attack.hit)}`} onClick={() => sheet.attack(props.attack)} onContextMenu={(e) => how(e, d20Ways((mode) => sheet.attack(props.attack, mode)))}><Target /> {signed(props.attack.hit)}</Button>
      <Button size="sm" variant={critical() ? "default" : "outline"} class="min-w-20 tabular-nums" aria-label={`Roll ${props.attack.name} damage`} onClick={() => sheet.damage(props.attack)} onContextMenu={(e) => how(e, [{ label: "Damage", icon: Dices, run: () => sheet.damage(props.attack, "normal") }, { label: "Critical damage", icon: Star, run: () => sheet.damage(props.attack, "critical") }])}>
        <Glyph icon={damageIcon(props.attack.type, Dices)} class="" /> {critical() ? "Crit " : ""}{dice()}
      </Button>
    </>
  );
}

export function CastControls(props: { spell: Spell }) {
  const sheet = useSheet();
  const how = useHow();
  const [picked, setPicked] = createSignal(0);
  const levels = () => sheet.slots().map((max, i) => ({ level: i + 1, max })).filter((l) => l.max > 0 && l.level >= props.spell.level);
  const cantrip = () => props.spell.level === 0;
  /** What was picked while it still has slots, otherwise the lowest level that does. */
  const slot = () => (levels().find((l) => l.level === picked() && sheet.slotsLeft(l.level) > 0) ?? levels().find((l) => sheet.slotsLeft(l.level) > 0))?.level;
  return (
    <>
      <Show when={!cantrip() && slot()}>
        <Select
          class="h-8! w-36!"
          label={`Slot level for ${props.spell.name}`}
          value={String(slot())}
          onChange={(v) => setPicked(Number(v))}
          options={levels().map((l) => [String(l.level), `Level ${l.level}, ${sheet.slotsLeft(l.level)} left`, sheet.slotsLeft(l.level) < 1])}
        />
      </Show>
      <Button size="sm" disabled={!cantrip() && !slot()} aria-label={`Cast ${props.spell.name}`} onClick={() => sheet.cast(props.spell, slot() ?? 0)} onContextMenu={(e) => props.spell.attack && how(e, d20Ways((mode) => sheet.cast(props.spell, slot() ?? 0, mode)))}>
        <Glyph icon={cantrip() || slot() ? WandSparkles : Ban} class="" /> {cantrip() || slot() ? "Cast" : "No slots"}
      </Button>
    </>
  );
}
