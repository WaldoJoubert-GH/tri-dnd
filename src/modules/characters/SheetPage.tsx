// One character's sheet. A new `record` (a reload, a restored version) needs a new page.

import { Match, Show, Suspense, Switch, createEffect, createSignal, lazy, onCleanup, onMount } from "solid-js";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import ArrowLeft from "lucide-solid/icons/arrow-left";
import Download from "lucide-solid/icons/download";
import Clock from "lucide-solid/icons/clock";
import FileText from "lucide-solid/icons/file-text";
import BookOpen from "lucide-solid/icons/book-open";
import ScrollText from "lucide-solid/icons/scroll-text";
import Palette from "lucide-solid/icons/palette";
import Pencil from "lucide-solid/icons/pencil";
import CircleX from "lucide-solid/icons/circle-x";
import CircleCheck from "lucide-solid/icons/circle-check";
import LoaderCircle from "lucide-solid/icons/loader-circle";
import LogOut from "lucide-solid/icons/log-out";
import RefreshCw from "lucide-solid/icons/refresh-cw";
import { isDark } from "../../shared/theme";
import { deepen, onColor } from "../../shared/ui/color";
import { Button, Confirm, Segments } from "../../shared/ui/controls";
import { Glyph } from "../../shared/ui/icon";
import { attempt, toast } from "../../shared/ui/toast";
import { dockAssistant } from "../agent/asking";
import * as api from "./api";
import { AppearancePanel } from "./AppearancePanel";
import { Backdrop } from "./Backdrop";
import { Mark, about } from "./bits";
import { CharacterEditor } from "./CharacterEditor";
import { DetailPanel } from "./DetailPanel";
import { DiceLayer } from "./DiceLayer";
import { DiceMenu } from "./DiceMenu";
import { DicePanel } from "./DicePanel";
import { EntryEditor } from "./EntryEditor";
import { FeatsPanel } from "./FeatsPanel";
import { frameVars } from "./frames";
import { Journal } from "./Journal";
import { LibraryPanel, isBrowsable } from "./LibraryPanel";
import { RADIUS, hasBackground } from "./look";
import { pack } from "./media";
import { PdfPanel } from "./PdfPanel";
import { Abilities, Combat, Quick, RollLog, Saves, Senses, SheetBar, Skills, Training, Urgent } from "./panels";
import { SheetContext, createSheet, setOpenSheet, type Over } from "./sheet";
import { SheetTabs } from "./SheetTabs";
import { Aloud, PersonEditor, SecretEditor, ShareStory } from "./StoryWindows";
import type { CharacterRecord } from "./types";
import { Versions } from "./Versions";

/** Loaded when it's first opened, as what talks to the models is large. */
const SheetAssistant = lazy(() => import("../agent/SheetAssistant").then((m) => ({ default: m.SheetAssistant })));

/** A button's words, left to its icon in a narrow window so the name keeps its place. */
const Wide = (props: { children: string }) => <span class="@max-[56rem]:sr-only">{props.children}</span>;

export function SheetPage(props: { record: CharacterRecord; onRecord: (r: CharacterRecord) => void; onLeave: () => void }) {
  const sheet = createSheet(props.record);
  const { c, over, setOver, status, asking } = sheet;
  const [stuck, setStuck] = createSignal(false);
  const [view, setView] = createSignal("sheet");
  const close = () => setOver(null);

  onMount(() => setOpenSheet(sheet));
  onCleanup(() => setOpenSheet(null));

  const assistant = dockAssistant(sheet);

  // The accent is the character's own colour while their sheet is open.
  const root = document.documentElement;
  createEffect(() => {
    root.dataset.character = "";
    const color = isDark() ? c.color : deepen(c.color);
    root.style.setProperty("--character", color);
    root.style.setProperty("--character-foreground", onColor(color));
    root.style.setProperty("--radius", RADIUS[c.look.corners]);
  });
  onCleanup(() => {
    delete root.dataset.character;
    root.style.removeProperty("--radius");
  });
  const seeThrough = () => hasBackground(c.look) && c.look.clear > 0;

  const leave = async () => ((await sheet.finish()) ? props.onLeave() : setStuck(true));
  const exportFile = () => attempt(async () => (await api.exportFile(await pack(sheet.text()))) && toast({ text: `${c.name} exported` }));
  const is = <K extends Over["kind"]>(kind: K) => {
    const o = over();
    return o?.kind === kind ? (o as Extract<Over, { kind: K }>) : undefined;
  };

  return (
    <SheetContext.Provider value={sheet}>
      <Backdrop look={c.look} accent={c.color} />
      {/* The sheet is laid out by its own width, as the assistant takes some of the window's. */}
      <div class="@container h-full overflow-y-auto" classList={{ "lg:mr-[25rem]": asking() }}>
      <div
        class="flex min-h-full flex-col @5xl:h-full @5xl:min-h-[48rem]"
        classList={{ "see-through": seeThrough(), frosted: seeThrough() && c.look.blur, lifted: c.look.panels === "lifted" }}
        style={{ "--see": `${100 - c.look.clear}%`, ...frameVars(c.look.corners) }}
      >
        <div class="sticky top-0 z-10 shrink-0">
        <header class="flex h-14 items-center gap-2 border-b bg-card px-4">
          <Button size="icon" variant="ghost" aria-label="All characters" onClick={leave}><ArrowLeft /></Button>
          <button class="shrink-0" aria-label="Edit token" title="Edit token" onClick={() => setOver({ kind: "character" })}><Mark name={c.name} color={c.color} token={c.token} class="size-10 text-lg" /></button>
          <div class="min-w-0">
            <h1 class="truncate leading-tight font-semibold">{c.name}</h1>
            <p class="truncate text-xs text-muted-foreground">{about(c)}</p>
          </div>
          <Segments class="mr-auto ml-2 shrink-0" label="Show" value={view()} onChange={setView} options={[["sheet", "Sheet", undefined, ScrollText], ["journal", "Journal", undefined, BookOpen]]} />
          <span role="status" class={`flex items-center gap-1 px-2 text-xs ${status() === "failed" || status() === "conflict" ? "text-destructive" : "text-muted-foreground"}`}>
            <Glyph icon={status() === "failed" || status() === "conflict" ? CircleX : sheet.dirty() ? LoaderCircle : CircleCheck} class="size-3.5" />
            {status() === "failed" || status() === "conflict" ? "Not saved" : sheet.dirty() ? "Saving" : "Saved"}
          </span>
          <Button ref={assistant.setButton} size="sm" variant="ghost" aria-pressed={asking()} class="aria-pressed:bg-accent aria-pressed:text-accent-foreground" title="Ask the assistant (Ctrl K)" onClick={assistant.toggle}><WandSparkles /> <Wide>Ask</Wide></Button>
          <Button size="sm" variant="ghost" onClick={() => setOver({ kind: "appearance" })}><Palette /> <Wide>Appearance</Wide></Button>
          <Button size="sm" variant="ghost" onClick={() => setOver({ kind: "versions" })}><Clock /> <Wide>Versions</Wide></Button>
          <Button size="sm" variant="ghost" onClick={() => setOver({ kind: "pdf" })}><FileText /> <Wide>PDF</Wide></Button>
          <Button size="sm" variant="ghost" onClick={exportFile}><Download /> <Wide>Export</Wide></Button>
          <Button size="sm" variant="outline" onClick={() => setOver({ kind: "character" })}><Pencil /> Edit</Button>
        </header>
        <Show when={view() === "sheet"}><SheetBar /></Show>
        </div>

        <Show when={status() === "failed" || status() === "conflict"}>
          <div class="flex flex-wrap items-center justify-center gap-3 bg-destructive/10 px-4 py-2 text-destructive" role="alert">
            <CircleX class="size-4 shrink-0" /> {sheet.error()}
            <Button size="xs" variant="outline" onClick={exportFile}><Download /> Export my copy</Button>
            <Show when={status() === "conflict"}><Button size="xs" variant="outline" onClick={() => attempt(async () => props.onRecord(await api.read(sheet.id)))}><RefreshCw /> Reload</Button></Show>
          </div>
        </Show>

        <Show when={view() === "journal"}><Journal /></Show>
        {/* Hidden, not removed, so it's as it was on coming back. */}
        <div class="min-h-0 w-full flex-1 flex-col gap-3 px-4 py-3" classList={{ flex: view() === "sheet", hidden: view() !== "sheet" }}>
          <Urgent />
          <div class="grid min-h-0 flex-1 grid-cols-2 gap-3 @5xl:grid-cols-[clamp(15.5rem,20cqw,20rem)_clamp(15.5rem,20cqw,20rem)_minmax(0,1fr)] @5xl:grid-rows-[auto_minmax(0,1fr)]">
            <Abilities class="@max-5xl:col-span-full @5xl:col-span-2" />
            <Quick class="@max-5xl:col-span-full" />
            <div class="flex min-h-0 min-w-0 flex-col gap-3 @max-5xl:col-span-full @5xl:col-start-3 @5xl:row-start-2"><Combat /><SheetTabs class="flex-1" /></div>
            {/* The dice button is below these. */}
            <div class="flex min-h-0 flex-col gap-3 @5xl:col-start-1 @5xl:row-start-2 @5xl:pb-14"><Saves /><Senses /><Training /></div>
            <Skills class="@5xl:col-start-2 @5xl:row-start-2" />
          </div>
        </div>
      </div>
      </div>

      <Show when={assistant.asked()}><Suspense><SheetAssistant onClose={assistant.close} /></Suspense></Show>

      <Show when={view() === "sheet"}><DiceMenu /></Show>
      <DiceLayer />
      <Switch>
        <Match when={is("detail")}>{(o) => <DetailPanel detail={o().detail} onClose={close} />}</Match>
        <Match when={is("entry")}>{(o) => <EntryEditor list={o().list} id={o().id} onClose={close} />}</Match>
        <Match when={is("library")}>{(o) => { const { list } = o(); return isBrowsable(list) && <LibraryPanel list={list} onClose={close} />; }}</Match>
        <Match when={is("feats")}>{(o) => <FeatsPanel slot={o().slot} own={o().own} onClose={close} />}</Match>
        <Match when={is("character")}><CharacterEditor character={c} title={`Edit ${c.name}`} onSave={sheet.replace} onClose={close} /></Match>
        <Match when={is("appearance")}><AppearancePanel onClose={close} /></Match>
        <Match when={is("dice")}><DicePanel onClose={close} /></Match>
        <Match when={is("pdf")}><PdfPanel onClose={close} /></Match>
        <Match when={is("person")}>{(o) => <PersonEditor id={o().id} onClose={close} />}</Match>
        <Match when={is("secret")}>{(o) => <SecretEditor id={o().id} onClose={close} />}</Match>
        <Match when={is("aloud")}>{(o) => <Aloud title={o().title} text={o().text} onClose={close} />}</Match>
        <Match when={is("share")}><ShareStory onClose={close} /></Match>
        <Match when={is("rolls")}><RollLog onClose={close} /></Match>
        <Match when={is("versions")}><Versions onClose={close} onRestored={props.onRecord} /></Match>
      </Switch>
      <Show when={stuck()}>
        <Confirm title="Leave without saving?" text={`${sheet.error()} Your last changes to ${c.name} haven't been saved.`} action="Leave" icon={LogOut} onConfirm={props.onLeave} onClose={() => setStuck(false)} />
      </Show>
    </SheetContext.Provider>
  );
}
