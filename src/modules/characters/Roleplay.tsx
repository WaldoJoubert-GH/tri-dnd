// The Roleplay tab: who's in the scene and what not to let slip, and what helps to play the character.

import { For, Show, createSignal } from "solid-js";
import Drama from "lucide-solid/icons/drama";
import Ear from "lucide-solid/icons/ear";
import Footprints from "lucide-solid/icons/footprints";
import KeyRound from "lucide-solid/icons/key-round";
import Megaphone from "lucide-solid/icons/megaphone";
import MessageCircle from "lucide-solid/icons/message-circle";
import Pencil from "lucide-solid/icons/pencil";
import Plus from "lucide-solid/icons/plus";
import Quote from "lucide-solid/icons/quote";
import RefreshCw from "lucide-solid/icons/refresh-cw";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import Sparkles from "lucide-solid/icons/sparkles";
import Users from "lucide-solid/icons/users";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import X from "lucide-solid/icons/x";
import { Button } from "../../shared/ui/controls";
import { Glyph } from "../../shared/ui/icon";
import { toast } from "../../shared/ui/toast";
import { Heading, Inline, NameButton, useCheck } from "./bits";
import { SKILL_ICON } from "./icons";
import { signed, skillBonus } from "./rules";
import { useSheet } from "./sheet";
import { newId } from "./starters";
import { CORE, MOMENTS, feeling, unknownTo } from "./story";
import type { Person, Secret } from "./types";

const TALK = ["Persuasion", "Deception", "Insight", "Intimidation", "Performance"];
/** A short label, the text, and room for a button. */
const CUE = "grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-start gap-2 py-1";

export function Roleplay() {
  const { c, edit, setOver, scene, setScene, played } = useSheet();
  const check = useCheck();
  const [moment, setMoment] = createSignal(Math.floor(Math.random() * MOMENTS.length));
  const here = () => c.story.people.filter((p) => scene().includes(p.id));
  const toggle = (id: string) => setScene((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  let lines!: HTMLUListElement;

  function addLine() {
    edit((c) => void c.story.lines.push({ id: newId(), text: "" }));
    lines.querySelector<HTMLElement>("li:last-child textarea")?.focus();
  }

  return (
    <>
      <Heading icon={Users} title="Who's here?"><Button size="xs" variant="ghost" onClick={() => setOver({ kind: "person" })}><Plus /> Add person</Button></Heading>
      <Show when={c.story.people.length} fallback={<p class="py-2 text-muted-foreground">Add the people your character knows: companions, family, rivals. Then pick who's in the scene to see how you feel about them, and what not to let slip.</p>}>
        <div class="flex flex-wrap gap-1.5 pt-2" role="group" aria-label="Who's here?">
          <For each={c.story.people}>
            {(p) => <Button size="sm" variant="outline" class="aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground" aria-pressed={scene().includes(p.id)} onClick={() => toggle(p.id)}>{p.name}</Button>}
          </For>
        </div>
      </Show>
      <ul class="divide-y"><For each={here()}>{(p) => <Present person={p} />}</For></ul>

      <div class="grid gap-x-8 @3xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <Heading icon={Drama} title="Who you are" />
          <For each={CORE}>
            {([key, label, ask]) => (
              <div class={CUE}>
                <span class="py-0.5 text-muted-foreground">{label}</span>
                <Inline label={label} placeholder={ask} value={c.story[key]} onInput={(v) => edit((c) => void (c.story[key] = v))} />
                <Show when={c.story[key].trim()} fallback={<Ideas about={`my ${label.toLowerCase()}`} />}><Button size="xs" variant="ghost" title="Take inspiration for it, if your DM agrees" aria-label={`Played ${label.toLowerCase()}`} onClick={() => played(label)}><Sparkles /> Played it</Button></Show>
              </div>
            )}
          </For>
          <Heading icon={Ear} title="How you sound and move" />
          <div class={CUE}><span class="py-0.5 text-muted-foreground">Voice</span><Inline label="Voice" placeholder="Fast, slow, an accent, a word you overuse" value={c.story.voice} onInput={(v) => edit((c) => void (c.story.voice = v))} /><Show when={!c.story.voice.trim()}><Ideas about="my voice" /></Show></div>
          <div class={CUE}><span class="py-0.5 text-muted-foreground">Habits</span><Inline label="Habits" placeholder="What your hands do, how you stand" value={c.story.habits} onInput={(v) => edit((c) => void (c.story.habits = v))} /><Show when={!c.story.habits.trim()}><Ideas about="my habits" /></Show></div>
          <Heading icon={MessageCircle} title="Talk your way through" />
          <div class="flex flex-wrap gap-1.5 pt-2">
            <For each={TALK}>{(s) => <Button size="sm" variant="outline" aria-label={`Roll ${s} ${signed(skillBonus(c, s))}`} {...check(s, () => skillBonus(c, s))}><Glyph icon={SKILL_ICON[s]} /> {s} <b class="tabular-nums">{signed(skillBonus(c, s))}</b></Button>}</For>
          </div>
          <Heading icon={KeyRound} title="Secrets"><Button size="xs" variant="ghost" onClick={() => setOver({ kind: "secret" })}><Plus /> Add secret</Button></Heading>
          <ul class="divide-y">
            <For each={c.story.secrets} fallback={<li class="py-2 text-muted-foreground">Nothing to hide yet.</li>}>{(s) => <SecretRow secret={s} />}</For>
          </ul>
        </div>

        <div>
          <Heading icon={Footprints} title="Make an entrance"><Show when={c.story.intro.trim()} fallback={<Ideas about="how I look to a stranger" />}><Button size="xs" variant="ghost" onClick={() => setOver({ kind: "aloud", title: c.name, text: c.story.intro })}><Megaphone /> Read aloud</Button></Show></Heading>
          <div class="pt-2"><Inline label="How you look to a stranger" placeholder="What does a stranger see when you walk in?" value={c.story.intro} onInput={(v) => edit((c) => void (c.story.intro = v))} /></div>
          <Heading icon={Quote} title="Things you'd say"><Button size="xs" variant="ghost" onClick={addLine}><Plus /> Add line</Button></Heading>
          <Show when={!c.story.lines.length}><p class="py-2 text-muted-foreground">A greeting, a threat, a toast. Ready for when you need one.</p></Show>
          <ul ref={lines}>
            <For each={c.story.lines}>
              {(l) => (
                <li class="mt-2 flex items-start gap-1 border-l-2 pl-3">
                  <Inline label="Something you'd say" placeholder="Write it the way they'd say it" class="font-prose text-base italic" value={l.text} onInput={(v) => edit((c) => void (c.story.lines.find((x) => x.id === l.id)!.text = v))} />
                  <Show when={l.text.trim()}><Button size="xs" variant="ghost" title="Show large" aria-label={`Show large: ${l.text}`} onClick={() => setOver({ kind: "aloud", title: c.name, text: `“${l.text.trim()}”` })}><Megaphone /></Button></Show>
                  <Button size="xs" variant="ghost" title="Remove" aria-label={`Remove line: ${l.text}`} onClick={() => edit((c) => void c.story.lines.splice(c.story.lines.findIndex((x) => x.id === l.id), 1))}><X /></Button>
                </li>
              )}
            </For>
          </ul>
          <div class="mt-4 rounded-lg bg-accent p-3 text-accent-foreground">
            <h2 class="font-semibold">In this moment</h2>
            <p class="my-1.5 font-prose text-base">{MOMENTS[moment()]}</p>
            <Button size="xs" variant="ghost" class="-ml-2" onClick={() => setMoment((m) => (m + 1) % MOMENTS.length)}><RefreshCw /> Another question</Button>
          </div>
        </div>
      </div>
    </>
  );
}

/** Asks the assistant for something to write in an empty field. */
function Ideas(props: { about: string }) {
  const { ask } = useSheet();
  return <Button size="xs" variant="ghost" class="text-muted-foreground" aria-label={`Ask for ideas for ${props.about}`} onClick={() => ask(`Give me a few ideas for ${props.about}.`)}><WandSparkles /> Ideas</Button>;
}

function Present(props: { person: Person }) {
  const { c, edit, setOver } = useSheet();
  const hidden = () => unknownTo(c.story.secrets, props.person.id);

  function told(secret: string) {
    const { id, name } = props.person;
    edit((c) => void c.story.secrets.find((s) => s.id === secret)?.knownBy.push(id));
    const undo = () => edit((c) => {
      const s = c.story.secrets.find((s) => s.id === secret);
      if (s) s.knownBy = s.knownBy.filter((x) => x !== id);
    });
    toast({ text: `${name} knows now`, icon: KeyRound, action: { label: "Undo", icon: RotateCcw, run: undo } });
  }

  return (
    <li class="grid gap-x-6 gap-y-2 py-2.5 @2xl:grid-cols-2">
      <div class="min-w-0">
        <p class="flex items-baseline gap-2"><NameButton name={props.person.name} label={`Edit ${props.person.name}`} class="font-semibold" onClick={() => setOver({ kind: "person", id: props.person.id })} /><span class="truncate text-muted-foreground">{props.person.role}</span></p>
        <p class="text-muted-foreground">You: {feeling(props.person.mine)}. Them: {feeling(props.person.theirs)}.</p>
        <p class="whitespace-pre-line">{props.person.note}</p>
      </div>
      <Show when={c.story.secrets.length}>
        <div class="border-l-2 pl-3" classList={{ "border-destructive": hidden().length > 0 }}>
          <Show when={hidden().length} fallback={<p class="text-muted-foreground">Knows all your secrets</p>}>
            <p class="font-semibold text-destructive">Doesn't know</p>
            <ul>
              <For each={hidden()}>
                {(s) => <li class="flex items-start justify-between gap-2 py-0.5"><span class="min-w-0 break-words">{s.text}</span><Button size="xs" variant="ghost" aria-label={`${props.person.name} knows now: ${s.text}`} onClick={() => told(s.id)}>They know now</Button></li>}
              </For>
            </ul>
          </Show>
        </div>
      </Show>
    </li>
  );
}

function SecretRow(props: { secret: Secret }) {
  const { c, setOver } = useSheet();
  const who = () => c.story.people.filter((p) => props.secret.knownBy.includes(p.id)).map((p) => p.name).join(", ");
  return (
    <li class="flex items-start gap-2 py-2">
      <div class="min-w-0 flex-1"><p class="break-words">{props.secret.text}</p><p class="text-xs text-muted-foreground">{who() ? `Known by ${who()}` : "Nobody knows"}</p></div>
      <Button size="icon" variant="ghost" class="text-muted-foreground" aria-label={`Edit secret: ${props.secret.text}`} onClick={() => setOver({ kind: "secret", id: props.secret.id })}><Pencil /></Button>
    </li>
  );
}
