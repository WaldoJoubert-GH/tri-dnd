// A spell's dice from each level its caster reaches: rows of a level and dice, in the sheet's form and in homebrew's.

import { Index } from "solid-js";
import Plus from "lucide-solid/icons/plus";
import Trash from "lucide-solid/icons/trash";
import { Button, Num, Text } from "../../shared/ui/controls";
import { CANTRIP_LEVELS, formatDice, parseDice } from "./rules";
import type { LevelDice } from "./types";

export function ByLevel(props: { value: LevelDice[]; dice: string; cantrip: boolean; onChange: (all: LevelDice[]) => void }) {
  const set = (at: number, change: Partial<LevelDice>) => props.onChange(props.value.map((x, i) => (i === at ? { ...x, ...change } : x)));
  /** The next level a cantrip would go up at, with the spell's own dice once more. */
  const add = () => {
    const last = props.value.at(-1), from = last?.level ?? 1;
    const base = parseDice(props.dice), was = parseDice(last?.dice ?? props.dice);
    const dice = base?.count && was?.sides === base.sides ? formatDice({ ...was, count: was.count + base.count }) : "";
    props.onChange([...props.value, { level: CANTRIP_LEVELS.find((l) => l > from) ?? Math.min(20, from + 1), dice }]);
  };
  return (
    <section class="grid justify-items-start gap-2" aria-label="Damage by character level">
      <h3 class="font-medium">Damage by character level</h3>
      <Index each={props.value}>
        {(x, i) => {
          const wrong = () => !parseDice(x().dice);
          return (
            <div class="flex items-center gap-2">
              <span class="text-muted-foreground">Level</span>
              <Num label="Character level" class="w-16!" min={1} max={20} value={x().level} onChange={(level) => set(i, { level })} />
              <Text class={`w-32! ${wrong() ? "border-destructive!" : ""}`} aria-label={`Dice from level ${x().level}`} aria-invalid={wrong()} placeholder="2d4" value={x().dice} onInput={(e) => set(i, { dice: e.currentTarget.value })} />
              <Button size="icon" variant="ghost" class="text-muted-foreground" title="Remove" aria-label={`Remove level ${x().level}`} onClick={() => props.onChange(props.value.filter((_, at) => at !== i))}><Trash /></Button>
            </div>
          );
        }}
      </Index>
      <Button variant="outline" onClick={add}><Plus /> Add a level</Button>
      <p class="text-xs text-muted-foreground">All the dice it rolls from that level on.{props.cantrip ? " Without any, a cantrip's dice go up at levels 5, 11 and 17." : " Higher slots add to them."}</p>
    </section>
  );
}
