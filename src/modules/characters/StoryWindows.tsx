// The windows of a character's story: a person, a secret, text to read aloud, and sharing.

import { For, Show, createSignal, createUniqueId } from "solid-js";
import { createStore, unwrap } from "solid-js/store";
import CircleX from "lucide-solid/icons/circle-x";
import Copy from "lucide-solid/icons/copy";
import FileText from "lucide-solid/icons/file-text";
import Heart from "lucide-solid/icons/heart";
import KeyRound from "lucide-solid/icons/key-round";
import Megaphone from "lucide-solid/icons/megaphone";
import Save from "lucide-solid/icons/save";
import Share from "lucide-solid/icons/share";
import Tag from "lucide-solid/icons/tag";
import Trash from "lucide-solid/icons/trash";
import Users from "lucide-solid/icons/users";
import X from "lucide-solid/icons/x";
import { Button, FIELD, Field, Segments, Select, Text, Window } from "../../shared/ui/controls";
import { attempt, toast } from "../../shared/ui/toast";
import { useSheet } from "./sheet";
import { newId } from "./starters";
import { FEELINGS, putPerson, removePerson, shareText, withheld, type Audience } from "./story";
import type { Person } from "./types";

const AREA = `${FIELD} h-auto! min-h-24 resize-y`;

const Footer = (props: { form: string; onRemove?: () => void; onClose: () => void }) => (
  <>
    <Show when={props.onRemove}>{(remove) => <Button variant="destructive" class="mr-auto" onClick={() => { remove()(); props.onClose(); }}><Trash /> Remove</Button>}</Show>
    <Button variant="outline" onClick={props.onClose}><X /> Cancel</Button>
    <Button type="submit" form={props.form}><Save /> Save</Button>
  </>
);

/** Ids to tick, and a signal of the ticked ones. */
function Ticks(props: { title: string; of: { id: string; label: string }[]; value: string[]; onChange: (ids: string[]) => void }) {
  return (
    <fieldset class="col-span-2">
      <legend class="flex items-center gap-1.5 pb-1 font-medium"><KeyRound class="size-4 text-muted-foreground" />{props.title}</legend>
      <For each={props.of}>
        {(o) => <label class="flex items-start gap-2 py-1"><input type="checkbox" class="mt-0.5 size-4 shrink-0 accent-primary" checked={props.value.includes(o.id)} onChange={(e) => props.onChange(e.currentTarget.checked ? [...props.value, o.id] : props.value.filter((x) => x !== o.id))} /><span class="min-w-0 break-words">{o.label}</span></label>}
      </For>
    </fieldset>
  );
}

const Problem = (props: { text: string }) => <Show when={props.text}><p class="col-span-2 text-destructive" role="alert"><CircleX class="mr-1.5 inline size-4" />{props.text}</p></Show>;

export function PersonEditor(props: { id?: string; onClose: () => void }) {
  const { c, edit, setScene } = useSheet();
  const form = createUniqueId();
  const own = c.story.people.find((p) => p.id === props.id);
  const [value, setValue] = createStore<Person>(own ? { ...unwrap(own) } : { id: newId(), name: "", role: "", mine: 0, theirs: 0, note: "" });
  const [knows, setKnows] = createSignal(c.story.secrets.filter((s) => s.knownBy.includes(value.id)).map((s) => s.id));
  const [error, setError] = createSignal("");

  function save(e: SubmitEvent) {
    e.preventDefault();
    if (!value.name.trim()) return setError("Give them a name.");
    const person = { ...unwrap(value), name: value.name.trim(), role: value.role.trim() };
    edit((c) => putPerson(c.story, person, knows()));
    props.onClose();
  }
  const remove = () => {
    edit((c) => removePerson(c.story, value.id));
    setScene((s) => s.filter((x) => x !== value.id));
  };

  return (
    <Window icon={Users} title={own ? "Edit person" : "Add person"} onClose={props.onClose} footer={<Footer form={form} onRemove={own && remove} onClose={props.onClose} />}>
      <form id={form} class="grid grid-cols-2 items-start gap-4" onSubmit={save} noValidate>
        <Field label="Name" icon={Tag}>{(id) => <Text id={id} value={value.name} onInput={(e) => setValue("name", e.currentTarget.value)} />}</Field>
        <Field label="Who they are to you" icon={Users}>{(id) => <Text id={id} placeholder="Sister, rival, the cook" value={value.role} onInput={(e) => setValue("role", e.currentTarget.value)} />}</Field>
        <Field label="How you feel" icon={Heart}>{(id) => <Select id={id} value={String(value.mine)} options={FEELINGS} onChange={(v) => setValue("mine", Number(v))} />}</Field>
        <Field label="How you think they feel" icon={Heart}>{(id) => <Select id={id} value={String(value.theirs)} options={FEELINGS} onChange={(v) => setValue("theirs", Number(v))} />}</Field>
        <Field label="Notes" icon={FileText} class="col-span-2">{(id) => <textarea id={id} class={AREA} placeholder="What happened between you?" value={value.note} onInput={(e) => setValue("note", e.currentTarget.value)} />}</Field>
        <Show when={c.story.secrets.length}><Ticks title="What they know" of={c.story.secrets.map((s) => ({ id: s.id, label: s.text }))} value={knows()} onChange={setKnows} /></Show>
        <Problem text={error()} />
      </form>
    </Window>
  );
}

export function SecretEditor(props: { id?: string; onClose: () => void }) {
  const { c, edit } = useSheet();
  const form = createUniqueId();
  const own = c.story.secrets.find((s) => s.id === props.id);
  const [text, setText] = createSignal(own?.text ?? "");
  const [knownBy, setKnownBy] = createSignal([...(own?.knownBy ?? [])]);
  const [error, setError] = createSignal("");

  function save(e: SubmitEvent) {
    e.preventDefault();
    if (!text().trim()) return setError("Write the secret down.");
    const next = { id: props.id ?? newId(), text: text().trim(), knownBy: knownBy() };
    edit((c) => {
      const i = c.story.secrets.findIndex((s) => s.id === next.id);
      if (i < 0) c.story.secrets.push(next);
      else c.story.secrets[i] = next;
    });
    props.onClose();
  }
  const remove = () => edit((c) => void (c.story.secrets = c.story.secrets.filter((s) => s.id !== props.id)));

  return (
    <Window icon={KeyRound} title={own ? "Edit secret" : "Add secret"} onClose={props.onClose} footer={<Footer form={form} onRemove={own && remove} onClose={props.onClose} />}>
      <form id={form} class="grid grid-cols-2 items-start gap-4" onSubmit={save} noValidate>
        <Field label="Secret" icon={KeyRound} class="col-span-2">{(id) => <textarea id={id} class={AREA} placeholder="What must nobody find out?" value={text()} onInput={(e) => setText(e.currentTarget.value)} />}</Field>
        <Show when={c.story.people.length}><Ticks title="Who knows" of={c.story.people.map((p) => ({ id: p.id, label: p.name }))} value={knownBy()} onChange={setKnownBy} /></Show>
        <Problem text={error()} />
      </form>
    </Window>
  );
}

/** Text large enough to read out, or to show across the table. */
export const Aloud = (props: { title: string; text: string; onClose: () => void }) => (
  <Window icon={Megaphone} title={props.title} onClose={props.onClose}><p class="font-prose text-2xl leading-normal break-words whitespace-pre-line">{props.text}</p></Window>
);

export function ShareStory(props: { onClose: () => void }) {
  const { c } = useSheet();
  const [who, setWho] = createSignal<Audience>("party");
  const text = () => shareText(c, who());
  const about = () => {
    const n = withheld(c.story, who());
    const pages = n ? `${n} ${n === 1 ? "page" : "pages"} they can't read` : "";
    if (who() === "dm") return `Includes your people and all your secrets.${pages ? ` Leaves out ${pages}.` : ""}`;
    return `Leaves out ${pages ? `${pages}, ` : ""}your people and all your secrets.`;
  };
  const copy = () => attempt(async () => {
    await navigator.clipboard.writeText(text());
    toast({ text: "Story copied", detail: "Paste it in a message or document.", icon: Copy });
    props.onClose();
  });
  return (
    <Window icon={Share} title="Share story" onClose={props.onClose} footer={<><Button variant="outline" onClick={props.onClose}><X /> Cancel</Button><Button onClick={copy}><Copy /> Copy text</Button></>}>
      <Segments label="Who it's for" value={who()} onChange={(v) => setWho(v as Audience)} options={[["party", "For the party"], ["dm", "For my DM"]]} />
      <p class="my-3 text-muted-foreground">{about()}</p>
      <p class="rounded-md border p-3 font-prose text-base break-words whitespace-pre-line select-text">{text()}</p>
    </Window>
  );
}
