// The assistant, beside what's being edited: a sheet (SheetAssistant.tsx) or a homebrew book (BookAssistant.tsx).
// It answers questions, and fills in details once the player agrees to them.

import { For, Match, Show, Switch, createEffect, createResource, createSignal, on, onCleanup, untrack } from "solid-js";
import { createStore, reconcile } from "solid-js/store";
import ArrowUp from "lucide-solid/icons/arrow-up";
import BookOpen from "lucide-solid/icons/book-open";
import Check from "lucide-solid/icons/check";
import ChevronRight from "lucide-solid/icons/chevron-right";
import CircleX from "lucide-solid/icons/circle-x";
import ExternalLink from "lucide-solid/icons/external-link";
import KeyRound from "lucide-solid/icons/key-round";
import LoaderCircle from "lucide-solid/icons/loader-circle";
import LogIn from "lucide-solid/icons/log-in";
import LogOut from "lucide-solid/icons/log-out";
import Plus from "lucide-solid/icons/plus";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import Settings from "lucide-solid/icons/settings";
import Square from "lucide-solid/icons/square";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import X from "lucide-solid/icons/x";
import { openUrl } from "@tauri-apps/plugin-opener";
import { app, setApp } from "../../shared/state/state";
import { Button, FIELD, Field, Select, Text } from "../../shared/ui/controls";
import { attempt, message } from "../../shared/ui/toast";
import { loadBooks } from "../characters/books";
import type { Asking } from "./asking";
import { ChangeWindow, type FormTool } from "./ChangeWindow";
import { clearChat, endChat, loadChat, saveChat } from "./chats";
import { renderAnswer } from "./prose";
import { PROVIDERS, clearKey, firstModel, loadKey, modelFrom, modelsOf, providerInfo, saveKey, streamWith, tryOut, type ProviderId } from "./providers";
import { createSession, friendly, type Form, type Item, type Kept, type Options, type Session } from "./session";

/** What the assistant is beside, and how it's spoken of. */
export interface Topic<T, S> extends Pick<Options<T, S>, "subject" | "read" | "apply" | "shelf"> {
  /** What its chat is saved under. */
  chat: string;
  intro: () => string;
  examples: string[];
  placeholder: string;
  /** What to do about changes that can't be undone any more. */
  stale: string;
  /** For someone who hasn't signed in yet: what it's for, and what goes to the provider besides what they write. */
  about: string;
  sends: string;
}

export function AssistantPanel<T, S>(props: { topic: Topic<T, S>; asking: Asking; onClose: () => void }) {
  const { topic, asking: { asking, question, setQuestion } } = props;
  const [settings, setSettings] = createSignal(false);
  const [items, setItems] = createStore<Item[]>([]);
  const [state, setState] = createSignal({ busy: false, waiting: false, undoable: undefined as number | undefined });
  const [session, setSession] = createSignal<Session>();
  const [draft, setDraft] = createSignal("");
  let input: HTMLTextAreaElement | undefined, log: HTMLDivElement | undefined;

  const provider = () => providerInfo(app.assistant?.provider ?? "");
  // Looked up again when the provider changes, and after signing in.
  const [key, { refetch }] = createResource(() => provider()?.id, loadKey);

  const show = (own: Session) => {
    setItems(reconcile(structuredClone(own.items())));
    setState({ busy: own.busy(), waiting: own.waiting(), undoable: own.undoable() });
  };
  let starts = 0;
  /** Cleared with New chat, so what was still going on in them isn't saved. */
  const dropped = new WeakSet<Session>();
  /** Goes on with the chat there is, or begins another. */
  async function start(fresh = false) {
    const turn = ++starts;
    const id = provider()?.id, secret = key.error ? null : key.latest, model = app.assistant?.model;
    const old = session();
    setSession(undefined);
    if (fresh) {
      if (old) dropped.add(old);
      old?.stop();
      clearChat(topic.chat);
    } else if (old) endChat(topic.chat, old.finish());
    setItems([]);
    setState({ busy: false, waiting: false, undoable: undefined });
    if (!id || !secret || !model) return;
    let kept: Kept<T> | undefined;
    await Promise.all([loadBooks().catch(() => {}), attempt(async () => { kept = await loadChat<T>(topic.chat); })]);
    const [all, stream] = await Promise.all([modelsOf(id), streamWith(id, secret)]);
    // Changed again in the meantime.
    if (gone || turn !== starts || id !== provider()?.id || model !== app.assistant?.model) return;
    const own: Session = createSession({
      model: modelFrom(all, model, firstModel(id, all)),
      stream,
      subject: topic.subject, read: topic.read, apply: topic.apply, shelf: topic.shelf,
      auto: () => Boolean(app.assistant?.auto),
      kept,
      save: (now) => void (dropped.has(own) || saveChat(topic.chat, now)),
      changed: () => void (session() === own && show(own)),
    });
    show(own);
    setSession(own);
  }
  let gone = false;
  onCleanup(() => {
    gone = true;
    const own = session();
    if (own) endChat(topic.chat, own.finish());
  });
  createEffect(on([key, () => app.assistant?.model], () => key.state === "ready" && void attempt(start)));

  const send = (text: string) => {
    const own = session();
    if (!own || state().busy || !text.trim()) return;
    setDraft("");
    void own.send(text);
  };
  // A question from elsewhere on the page is asked at once, or left in the field when it can't be.
  createEffect(() => {
    const text = question();
    if (!text || (provider() && key.loading)) return;
    if (provider() && key.state === "ready" && key() && !session()) return;
    setQuestion("");
    if (session() && !untrack(state).busy) untrack(() => send(text));
    else setDraft(text);
  });

  createEffect(() => {
    if (asking() && session() && !settings()) input?.focus();
  });
  // Follows what's being written, unless the player scrolled up to read.
  let follow = true;
  createEffect(() => {
    JSON.stringify(items);
    if (follow && log) log.scrollTop = log.scrollHeight;
  });

  // While it's closed it forgets where it was scrolled to.
  createEffect(() => {
    if (!asking() || !session() || !log) return;
    follow = true;
    log.scrollTop = log.scrollHeight;
  });

  const signedIn = () => Boolean(provider() && key.state === "ready" && key());
  async function signOut() {
    const id = provider()?.id;
    if (!id || !(await attempt(() => clearKey(id)))) return;
    setSettings(false);
    const own = session();
    if (own) endChat(topic.chat, own.finish());
    setApp("assistant", undefined);
    setSession(undefined);
    setItems([]);
  }

  return (
    <aside
      aria-label="Assistant"
      class="fixed top-0 right-0 bottom-7 z-20 w-[min(25rem,100vw)] flex-col border-l bg-popover text-popover-foreground max-lg:shadow-lg"
      classList={{ flex: asking(), hidden: !asking() }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
        e.stopPropagation();
        props.onClose();
      }}
    >
      <header class="flex h-14 shrink-0 items-center gap-1 border-b px-3">
        <h2 class="mr-auto flex items-center gap-2 pl-1 font-semibold"><WandSparkles class="size-4 text-primary" /> Assistant</h2>
        <Show when={signedIn()}>
          <Button size="sm" variant="ghost" disabled={!items.length} onClick={() => attempt(() => start(true))}><Plus /> New chat</Button>
          <Button size="icon" variant="ghost" aria-label="Assistant settings" title="Settings" aria-pressed={settings()} class="aria-pressed:bg-accent" onClick={() => setSettings((s) => !s)}><Settings /></Button>
        </Show>
        <Button size="icon" variant="ghost" aria-label="Close assistant" title="Close (Ctrl K)" onClick={props.onClose}><X /></Button>
      </header>

      <Switch fallback={<p class="flex items-center gap-2 p-4 text-muted-foreground" role="status"><LoaderCircle class="size-4 animate-spin" /> Getting ready</p>}>
        <Match when={key.error}>
          <div class="grid justify-items-start gap-3 p-4">
            <p class="text-destructive" role="alert">Your saved key couldn't be read: {message(key.error)}</p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}><RotateCcw /> Try again</Button>
            <Button size="sm" variant="ghost" onClick={() => setApp("assistant", undefined)}><KeyRound /> Use another key</Button>
          </div>
        </Match>
        <Match when={!provider() || (key.state === "ready" && !key())}><SignIn about={topic.about} sends={topic.sends} onDone={() => void refetch()} /></Match>
        <Match when={settings() && signedIn()}><ModelSettings onDone={() => setSettings(false)} onSignOut={signOut} /></Match>
        <Match when={session()}>
          <div ref={log} role="log" aria-label="Conversation" class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4" onScroll={(e) => { const el = e.currentTarget; follow = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
            <Show when={!items.length}>
              <p class="text-muted-foreground">{topic.intro()}</p>
              <div class="flex flex-col items-start gap-1.5">
                <For each={topic.examples}>{(x) => <button class="rounded-lg border px-3 py-1.5 text-left hover:bg-muted" onClick={() => send(x)}>{x}</button>}</For>
              </div>
            </Show>
            <For each={items}>
              {(item) => (
                <Switch>
                  <Match when={item.kind === "user" && item}>{(x) => <p class="ml-8 self-end rounded-lg bg-accent px-3 py-2 break-words whitespace-pre-wrap text-accent-foreground">{x().text}</p>}</Match>
                  <Match when={item.kind === "text" && item}>{(x) => <div class="answer break-words" innerHTML={renderAnswer(x().text)} />}</Match>
                  <Match when={item.kind === "read" && item}>{(x) => <p class="-my-1.5 flex items-center gap-1.5 text-xs text-muted-foreground"><BookOpen class="size-3" /> {x().text[0].toUpperCase() + x().text.slice(1)}</p>}</Match>
                  <Match when={item.kind === "error" && item}>{(x) => <p class="flex gap-2 text-destructive" role="alert"><CircleX class="mt-0.5 size-4 shrink-0" /> <span class="min-w-0 break-words">{x().text}</span></p>}</Match>
                  <Match when={item.kind === "card" && item}>{(x) => <Card tools={topic.subject.tools} stale={topic.stale} card={x()} session={session()!} undoable={state().undoable === x().id && !state().busy} />}</Match>
                </Switch>
              )}
            </For>
            <Show when={state().busy && !state().waiting}><p class="flex items-center gap-2 text-xs text-muted-foreground" role="status"><LoaderCircle class="size-3.5 animate-spin" /> Working on it</p></Show>
          </div>
          <form class="grid shrink-0 gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); send(draft()); }}>
            <textarea
              ref={input}
              rows={2}
              aria-label="Message to the assistant"
              placeholder={state().waiting ? "Answer the changes above first" : topic.placeholder}
              class={`${FIELD} h-auto! max-h-40 min-h-14 resize-none py-2! field-sizing-content`}
              value={draft()}
              onInput={(e) => setDraft(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
                e.preventDefault();
                send(draft());
              }}
            />
            <div class="flex items-center justify-between gap-2">
              <label class="flex items-center gap-1.5 text-xs text-muted-foreground"><input type="checkbox" class="accent-primary" checked={Boolean(app.assistant?.auto)} onChange={(e) => setApp("assistant", "auto", e.currentTarget.checked)} /> Apply without asking</label>
              <Show when={state().busy} fallback={<Button type="submit" size="sm" disabled={!draft().trim()}><ArrowUp /> Send</Button>}>
                <Button size="sm" variant="outline" onClick={() => session()?.stop()}><Square /> Stop</Button>
              </Show>
            </div>
          </form>
        </Match>
      </Switch>
    </aside>
  );
}

const STATUS = { waiting: "Needs your OK", applied: "Applied", skipped: "Skipped", undone: "Undone", stale: "Applied" };

function Card(props: { tools: (FormTool & { name: string })[]; stale: string; card: Extract<Item, { kind: "card" }>; session: Session; undoable: boolean }) {
  const waiting = () => props.card.status === "waiting";
  const count = () => props.card.changes.filter((x) => x.on).length;
  /** The change whose window is open. */
  const [open, setOpen] = createSignal<{ id: string; form: Form; tool: FormTool }>();
  const look = (id: string) => {
    const form = props.session.form(props.card.id, id), tool = props.tools.find((t) => t.name === form?.tool);
    if (form && tool) setOpen({ id, form, tool });
  };
  return (
    <section class="rounded-lg border bg-card" aria-label="Changes">
      <header class="flex items-center justify-between gap-2 border-b px-3 py-1.5 text-xs">
        <strong>Changes</strong>
        <span role="status" class={waiting() ? "font-medium text-primary" : "text-muted-foreground"}>{STATUS[props.card.status]}</span>
      </header>
      <ul class="divide-y">
        <For each={props.card.changes}>
          {(x) => (
            <li>
              <div class="flex" classList={{ "opacity-50": !x.on }}>
                <label class="py-2 pl-3" classList={{ "cursor-pointer": waiting() }}><input type="checkbox" aria-label={`Include: ${x.summary}`} class="mt-0.5 size-4 shrink-0 accent-primary" checked={x.on} disabled={!waiting()} onChange={() => props.session.toggle(props.card.id, x.id)} /></label>
                <button type="button" class="flex min-w-0 flex-1 items-center gap-2 py-2 pr-2 pl-2.5 text-left enabled:hover:bg-muted" title={waiting() ? "See and change the details" : x.seen && "See the details"} disabled={!waiting() && !x.seen} onClick={() => look(x.id)}>
                <span class="min-w-0 flex-1">
                  <span class="block text-xs text-muted-foreground">{x.label}{x.edited ? ", changed by you" : ""}</span>
                  <span class="block break-words" classList={{ "line-through": props.card.status === "undone" }}>{x.summary}</span>
                  <Show when={x.note}><span class="block text-xs break-words text-muted-foreground">{x.note}</span></Show>
                </span>
                <Show when={waiting() || x.seen}><ChevronRight class="size-4 shrink-0 text-muted-foreground" /></Show>
                </button>
              </div>
            </li>
          )}
        </For>
      </ul>
      <Show when={waiting()}>
        <footer class="flex gap-2 border-t px-3 py-2">
          <Button size="sm" disabled={!count()} onClick={() => props.session.answer(true)}><Check /> Apply {count() === 1 ? "1 change" : `${count()} changes`}</Button>
          <Button size="sm" variant="ghost" onClick={() => props.session.answer(false)}>Skip</Button>
        </footer>
      </Show>
      <Show when={props.undoable && props.card.status === "applied"}>
        <footer class="border-t px-3 py-2"><Button size="sm" variant="outline" onClick={() => props.session.undo()}><RotateCcw /> Undo</Button></footer>
      </Show>
      <Show when={props.card.status === "stale"}><p class="border-t px-3 py-2 text-xs text-muted-foreground">You've changed the same things since, so this can't be undone here. {props.stale}</p></Show>
      <Show when={open()} keyed>
        {(at) => (
          <ChangeWindow
            change={props.card.changes.find((x) => x.id === at.id)!} form={at.form} tool={at.tool} waiting={waiting()} alone={props.card.changes.length === 1}
            onSave={(values) => props.session.edit(props.card.id, at.id, at.form, values)} onApply={() => props.session.answer(true)} onClose={() => setOpen(undefined)}
          />
        )}
      </Show>
    </section>
  );
}

// ---- signing in

const modelOptions = (id: () => ProviderId) => createResource(id, async (id) => {
  const all = await modelsOf(id);
  return { id, all, first: firstModel(id, all) };
});

function ModelField(props: { models: ReturnType<typeof modelOptions>[0]; value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Model" hint="Pick one, or type the id of a newer one.">
      {(id) => <Select id={id} free value={props.value} onChange={props.onChange} options={(props.models.latest?.all ?? []).map((m) => [m.id, m.name])} placeholder={props.models.loading ? "Loading" : "Model"} />}
    </Field>
  );
}

function SignIn(props: { about: string; sends: string; onDone: () => void }) {
  const [id, setId] = createSignal<ProviderId>((providerInfo(app.assistant?.provider ?? "") ?? PROVIDERS[0]).id);
  const info = () => providerInfo(id())!;
  const [models] = modelOptions(id);
  const [picked, setPicked] = createSignal("");
  const model = () => picked() || (models.latest?.id === id() ? models.latest.first : "");
  const [key, setKey] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");

  async function submit(e: Event) {
    e.preventDefault();
    const secret = key().trim(), provider = id(), all = models.latest;
    if (!secret || !all || all.id !== provider || busy()) return;
    setBusy(true);
    setError("");
    try {
      await tryOut(modelFrom(all.all, model(), all.first), secret);
    } catch (e) {
      setError(signInError(message(e)));
      setBusy(false);
      return;
    }
    try {
      await saveKey(provider, secret);
      setApp("assistant", { provider, model: model(), auto: Boolean(app.assistant?.auto) });
      props.onDone();
    } catch (e) {
      setError(`The key works, but it couldn't be saved: ${message(e)}`);
    }
    setBusy(false);
  }

  return (
    <form class="grid min-h-0 content-start gap-4 overflow-y-auto p-4" onSubmit={submit}>
      <p class="text-muted-foreground">{props.about} You see every change before it's made. To use it, add an API key from a model provider; they charge you for what you use.</p>
      <Field label="Provider">{(f) => <Select id={f} value={id()} onChange={(v) => { setId(v as ProviderId); setPicked(""); setError(""); }} options={PROVIDERS.map((p) => [p.id, p.label])} />}</Field>
      <Field label="API key">{(f) => <Text id={f} type="password" autocomplete="off" spellcheck={false} placeholder={info().hint} value={key()} onInput={(e) => setKey(e.currentTarget.value)} />}</Field>
      <Button size="sm" variant="ghost" class="-mt-2 justify-self-start" onClick={() => attempt(() => openUrl(info().keys))}><ExternalLink /> Get a key from {info().label.replace(/ \(.+/, "")}</Button>
      <ModelField models={models} value={model()} onChange={setPicked} />
      <Show when={error()}><p class="break-words text-destructive" role="alert">{error()}</p></Show>
      <Button type="submit" disabled={busy() || !key().trim() || !model()}><Show when={busy()} fallback={<LogIn />}><LoaderCircle class="animate-spin" /></Show> {busy() ? "Checking the key" : "Sign in"}</Button>
      <p class="text-xs text-muted-foreground">The key is kept in your computer's credential store, not in tri-dnd's files. What you write here, and {props.sends} goes to the provider.</p>
    </form>
  );
}
/** While signing in there's nothing to sign out of yet. */
const signInError = (text: string) => friendly(text).replace("Sign out and add it again.", "Check that it's the whole key, for this provider.");

function ModelSettings(props: { onDone: () => void; onSignOut: () => void }) {
  const info = () => providerInfo(app.assistant?.provider ?? "") ?? PROVIDERS[0];
  const [models] = modelOptions(() => info().id);
  return (
    <div class="grid min-h-0 content-start gap-4 overflow-y-auto p-4">
      <p>Signed in with {info().label}.</p>
      <ModelField models={models} value={app.assistant?.model ?? ""} onChange={(v) => v && setApp("assistant", "model", v)} />
      <p class="text-xs text-muted-foreground">The chat goes on with the model you pick.</p>
      <div class="flex gap-2">
        <Button size="sm" onClick={props.onDone}><Check /> Done</Button>
        <Button size="sm" variant="ghost" onClick={props.onSignOut}><LogOut /> Sign out and forget the key</Button>
      </div>
    </div>
  );
}
