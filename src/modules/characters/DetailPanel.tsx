// What's behind a name on the sheet: how a bonus adds up, what a spell does, or a list to edit.

import { For, Index, Match, Show, Switch, createSignal } from "solid-js";
import Pencil from "lucide-solid/icons/pencil";
import X from "lucide-solid/icons/x";
import Activity from "lucide-solid/icons/activity";
import Award from "lucide-solid/icons/award";
import Circle from "lucide-solid/icons/circle";
import Dices from "lucide-solid/icons/dices";
import Focus from "lucide-solid/icons/focus";
import Medal from "lucide-solid/icons/medal";
import Plus from "lucide-solid/icons/plus";
import Shield from "lucide-solid/icons/shield";
import { Button, Field, Num, Segments, Text, Window } from "../../shared/ui/controls";
import { Glyph } from "../../shared/ui/icon";
import { AttackControls, CastControls, DiceText, useCheck } from "./bits";
import { ABILITY_ICON, CONDITION_ICON, LIST_ICON, SKILL_ICON, damageIcon } from "./icons";
import { ABILITY_LABEL, CONDITIONS, SKILLS, abilityMod, profBonus, saveBonus, signed, skillBonus, spellKind } from "./rules";
import { useSheet, type Detail } from "./sheet";
import type { Ability } from "./types";

/** Skills and saves: the ability, proficiency, an extra bonus, and the roll. */
function Bonus(props: { what: string; key: string; ability: Ability; times: number; total: number; most: 1 | 2; onTimes: (n: number) => void }) {
  const { c, edit } = useSheet();
  const check = useCheck();
  const extra = () => c.bonuses[props.key] ?? 0;
  return (
    <div class="grid gap-4">
      <dl class="grid grid-cols-[1fr_auto] gap-y-1 tabular-nums">
        <dt class="flex items-center gap-1.5"><Glyph icon={ABILITY_ICON[props.ability]} />{ABILITY_LABEL[props.ability]}</dt><dd>{signed(abilityMod(c, props.ability))}</dd>
        <dt class="flex items-center gap-1.5"><Glyph icon={Award} />Proficiency</dt><dd>{signed(props.times * profBonus(c))}</dd>
        <dt class="flex items-center gap-1.5"><Glyph icon={Plus} />Extra bonus</dt><dd>{signed(extra())}</dd>
      </dl>
      <Segments
        label="Proficiency"
        value={String(props.times)}
        onChange={(v) => props.onTimes(Number(v))}
        options={(["None", "Proficient", "Expertise"] as const).slice(0, props.most + 1).map((l, i) => [String(i), l, undefined, [Circle, Award, Medal][i]])}
      />
      <Field label="Extra bonus" icon={Plus}>{(id) => <Num id={id} class="w-24!" min={-99} max={99} value={extra()} onChange={(n) => edit((c) => void (c.bonuses[props.key] = n))} />}</Field>
      <Button {...check(props.what, () => props.total)}><Dices /> Roll {signed(props.total)}</Button>
    </div>
  );
}

function AddLine(props: { label: string; placeholder: string; onAdd: (text: string) => void }) {
  const [text, setText] = createSignal("");
  return (
    <form
      class="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text().trim()) props.onAdd(text().trim());
        setText("");
      }}
    >
      <Text aria-label={props.label} placeholder={props.placeholder} value={text()} onInput={(e) => setText(e.currentTarget.value)} />
      <Button type="submit" variant="outline"><Plus /> Add</Button>
    </form>
  );
}

export function DetailPanel(props: { detail: Detail; onClose: () => void }) {
  const { c, edit, editEntry } = useSheet();
  const of = <K extends Detail["kind"]>(kind: K) => (props.detail.kind === kind ? (props.detail as Extract<Detail, { kind: K }>) : undefined);
  const skill = () => of("skill")?.name;
  const ability = () => (props.detail.kind === "save" ? props.detail.ability : undefined);
  const attack = () => (props.detail.kind === "attack" ? c.attacks.find((a) => a.id === (props.detail as { id: string }).id) : undefined);
  const spell = () => (props.detail.kind === "spell" ? c.spells.find((s) => s.id === (props.detail as { id: string }).id) : undefined);

  const title = () => skill() ?? (ability() ? `${ABILITY_LABEL[ability()!]} save` : undefined) ?? attack()?.name ?? spell()?.name ?? (props.detail.kind === "conditions" ? "Conditions" : "Defenses");
  const icon = () => {
    if (skill()) return SKILL_ICON[skill()!];
    if (ability()) return ABILITY_ICON[ability()!];
    if (attack()) return damageIcon(attack()!.type, LIST_ICON.attacks);
    if (spell()) return damageIcon(spell()!.type, LIST_ICON.spells);
    return props.detail.kind === "conditions" ? Activity : Shield;
  };
  const about = () => {
    if (skill()) return SKILLS[skill()!].use;
    if (ability()) return "How this bonus adds up.";
    if (attack()) return `${attack()!.range}, ${attack()!.type}`;
    if (spell()) return `${spellKind(spell()!.level, spell()!.school)}, ${spell()!.range}`;
    return props.detail.kind === "conditions" ? "Turn on what applies now." : "Resistances, immunities and vulnerabilities.";
  };
  const toggle = (name: string) => edit((c) => void (c.conditions = c.conditions.includes(name) ? c.conditions.filter((x) => x !== name) : [...c.conditions, name]));

  return (
    <Window side icon={icon()} title={title()} about={about()} onClose={props.onClose}>
      <Switch>
        <Match when={skill()}>
          {(name) => (
            <Bonus
              what={name()} key={name()} ability={SKILLS[name()].ability} total={skillBonus(c, name())} most={2}
              times={c.expertise.includes(name()) ? 2 : c.skillProf.includes(name()) ? 1 : 0}
              onTimes={(n) => edit((c) => {
                c.skillProf = [...c.skillProf.filter((x) => x !== name()), ...(n === 1 ? [name()] : [])];
                c.expertise = [...c.expertise.filter((x) => x !== name()), ...(n === 2 ? [name()] : [])];
              })}
            />
          )}
        </Match>
        <Match when={ability()}>
          {(a) => (
            <Bonus
              what={title()} key={`save:${a()}`} ability={a()} total={saveBonus(c, a())} most={1}
              times={c.saveProf.includes(a()) ? 1 : 0}
              onTimes={(n) => edit((c) => void (c.saveProf = [...c.saveProf.filter((x) => x !== a()), ...(n ? [a()] : [])]))}
            />
          )}
        </Match>
        <Match when={attack()}>
          {(a) => (
            <div class="grid gap-4">
              <p class="whitespace-pre-line"><DiceText text={a().text} what={a().name} /></p>
              <div class="flex gap-2"><AttackControls attack={a()} /></div>
              <Button variant="outline" onClick={() => editEntry("attacks", a().id)}><Pencil /> Edit attack</Button>
            </div>
          )}
        </Match>
        <Match when={spell()}>
          {(s) => (
            <div class="grid gap-4">
              <p class="whitespace-pre-line"><DiceText text={s().text} what={s().name} /></p>
              <Show when={s().concentration}><p class="flex items-center gap-1.5 text-muted-foreground"><Focus class="size-4" /> Needs concentration.</p></Show>
              <div class="flex gap-2"><CastControls spell={s()} /></div>
              <Button variant="outline" onClick={() => editEntry("spells", s().id)}><Pencil /> Edit spell</Button>
            </div>
          )}
        </Match>
        <Match when={props.detail.kind === "conditions"}>
          <div class="grid gap-3">
            <AddLine label="Your own condition" placeholder="Something else" onAdd={(t) => !c.conditions.includes(t) && toggle(t)} />
            <For each={c.conditions.filter((x) => !(x in CONDITIONS))}>{(name) => <Button size="sm" variant="destructive" class="justify-self-start" onClick={() => toggle(name)}>{name} <X /></Button>}</For>
            <For each={Object.entries(CONDITIONS)}>
              {([name, text]) => (
                <div class="grid gap-1">
                  <Button size="sm" variant={c.conditions.includes(name) ? "destructive" : "outline"} class="justify-self-start" aria-pressed={c.conditions.includes(name)} onClick={() => toggle(name)}><Glyph icon={CONDITION_ICON[name]} class="" /> {name}</Button>
                  <p class="text-xs text-muted-foreground">{text}</p>
                </div>
              )}
            </For>
          </div>
        </Match>
        <Match when={props.detail.kind === "defenses"}>
          <div class="grid gap-3">
            <Index each={c.defenses}>
              {(text, i) => (
                <div class="flex items-center gap-2">
                  <Text aria-label={`Defense ${i + 1}`} value={text()} onChange={(e) => { const t = e.currentTarget.value; edit((c) => void (c.defenses[i] = t)); }} />
                  <Button size="icon" variant="ghost" aria-label={`Remove ${text()}`} onClick={() => edit((c) => void c.defenses.splice(i, 1))}><X /></Button>
                </div>
              )}
            </Index>
            <AddLine label="New defense" placeholder="Resistant to acid" onAdd={(t) => edit((c) => void c.defenses.push(t))} />
          </div>
        </Match>
      </Switch>
    </Window>
  );
}
