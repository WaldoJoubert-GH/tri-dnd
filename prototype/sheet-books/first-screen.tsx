// PROTOTYPE, throwaway: the real first screen with a made-up backend, and the homebrew books under the characters.
//   Built: what the app has now, which was made from A.
//   A Covers: a row of book covers.
//   B Cards: the same cards the characters have, saying what's in each book.
//   C Shelf: spines along the bottom of the window, there however many characters there are.
// A book opens in the real workshop, where it's written and read.
import { For, Show, createSignal, onCleanup, onMount } from "solid-js";
import { Dynamic, render } from "solid-js/web";
import BookOpen from "lucide-solid/icons/book-open";
import Plus from "lucide-solid/icons/plus";
import "./style.css";
import { books, loadBooks, removeBook, saveBook, type Book } from "../../src/modules/characters/books";
import { Characters } from "../../src/modules/characters/CharactersPage";
import { CoverText, bookVars, countOf, nameOf } from "../../src/modules/homebrew/BookPages";
import "../../src/modules/homebrew/homebrew.css";
import { ALL_KINDS, COLORS, KINDS, entriesOf, newDraft, readDraft, toBook, type Draft } from "../../src/modules/homebrew/model";
import { Workshop } from "../../src/modules/homebrew/Workshop";
import { followTheme, isDark, setTheme } from "../../src/shared/theme";
import { Button } from "../../src/shared/ui/controls";
import { Toasts, attempt, toast } from "../../src/shared/ui/toast";
import { SAMPLES } from "./samples";

const own = () => books().filter((b) => b.own);
const inside = (b: Book) => entriesOf(b.own!).filter((e) => e.kind !== "text");
/** Such as "3 house rules, 1 weapon". */
const contents = (b: Book) => ALL_KINDS.map((k) => [k, inside(b).filter((e) => e.kind === k).length] as const).filter(([, n]) => n).map(([k, n]) => `${n} ${(n === 1 ? KINDS[k].one : KINDS[k].many).toLowerCase()}`).join(", ") || "Nothing in it yet";
interface Props { open: (b: Book) => void; start: () => void }

const Title = (props: { start: () => void }) => (
  <div class="flex items-center gap-2">
    <h2 class="mr-auto flex items-center gap-2 text-2xl font-semibold tracking-tight"><BookOpen class="size-6 text-primary" /> Homebrew</h2>
    <Button variant="outline" onClick={props.start}><Plus /> New book</Button>
  </div>
);
const None = (props: { start: () => void }) => (
  <div class="grid justify-items-center gap-4 rounded-xl border border-dashed p-8 text-center">
    <p class="text-muted-foreground">No books yet. Write house rules, spells, gear and creatures of your own.</p>
    <Button variant="outline" onClick={props.start}><Plus /> Start a book</Button>
  </div>
);

function Covers(props: Props) {
  return (
    <section aria-label="Homebrew books" class="grid gap-6 px-6 pt-4 pb-8">
      <Title start={props.start} />
      <Show when={own().length} fallback={<None start={props.start} />}>
        <ul class="flex flex-wrap gap-6">
          <For each={own()}>
            {(b) => (
              <li class="w-44" style={bookVars(b.own!.color)}>
                <button type="button" class="book-cover [--frame:22px] pt-8! pr-7! pb-7! pl-10! text-xs transition-transform hover:-translate-y-1 [&_strong]:text-lg!" onClick={() => props.open(b)}><CoverText name={b.name} by={b.own!.by} /></button>
                <p class="mt-2 text-xs text-muted-foreground">{countOf(inside(b).length)}</p>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
}

function Cards(props: Props) {
  return (
    <section aria-label="Homebrew books" class="grid gap-6 px-6 pt-4 pb-8">
      <Title start={props.start} />
      <Show when={own().length} fallback={<None start={props.start} />}>
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(20rem,100%),1fr))] gap-3">
          <For each={own()}>
            {(b) => (
              <li class="relative flex items-center gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:bg-muted/50" style={bookVars(b.own!.color)}>
                <span class="grid h-16 w-12 shrink-0 place-items-center rounded-r-md rounded-l-xs" style={{ background: "var(--book)", color: "var(--on-book)", "box-shadow": "inset 5px 0 0 rgb(0 0 0 / .18)" }}><BookOpen class="size-5" /></span>
                <div class="min-w-0 flex-1">
                  <button type="button" class="block max-w-full truncate text-left font-semibold after:absolute after:inset-0 after:rounded-xl" onClick={() => props.open(b)}>{nameOf(b.name)}</button>
                  <p class="truncate text-muted-foreground">{b.own!.by}</p>
                  <p class="text-xs text-muted-foreground">{contents(b)}</p>
                </div>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
}

function Shelf(props: Props) {
  return (
    <section aria-label="Homebrew books" class="flex shrink-0 items-end gap-1.5 overflow-x-auto border-t bg-card px-6 pt-3">
      <h2 class="mr-4 flex items-center gap-2 self-center pb-3 font-semibold"><BookOpen class="size-5 text-primary" /> Homebrew</h2>
      <For each={own()} fallback={<p class="self-center pb-3 text-muted-foreground">No books yet.</p>}>
        {(b) => (
          <button
            type="button" title={contents(b)} onClick={() => props.open(b)} class="flex h-12 shrink-0 items-center gap-4 rounded-t-md px-5 transition-[height] hover:h-14"
            style={{ ...bookVars(b.own!.color), background: "var(--book)", color: "var(--on-book)", "font-family": "var(--font-book)", "box-shadow": "inset 6px 0 0 rgb(0 0 0 / .18), inset -6px 0 0 rgb(0 0 0 / .18)" }}
          ><span class="max-w-56 truncate text-base font-semibold">{nameOf(b.name)}</span><span class="text-xs">{countOf(inside(b).length)}</span></button>
        )}
      </For>
      <Button size="sm" variant="ghost" class="mb-2 ml-2" onClick={props.start}><Plus /> New book</Button>
    </section>
  );
}

const VARIANTS = { Built: ["In the app", () => null], A: ["Covers", Covers], B: ["Cards", Cards], C: ["Shelf", Shelf] } as const;
type Key = keyof typeof VARIANTS;
const KEYS = Object.keys(VARIANTS) as Key[];
const url = new URL(location.href);
const asked = url.searchParams.get("variant") as Key;
const count = Number(url.searchParams.get("books") ?? SAMPLES.length);

function Prototype() {
  const [variant, setVariant] = createSignal<Key>(KEYS.includes(asked) ? asked : "Built");
  const [draft, setDraft] = createSignal<Draft | null>(null);
  const go = (n: number) => {
    setVariant(KEYS[(KEYS.indexOf(variant()) + n + KEYS.length) % KEYS.length]);
    url.searchParams.set("variant", variant());
    history.replaceState(null, "", url);
  };
  const key = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable], dialog, [role=radiogroup], [role=tablist]")) return;
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "ArrowRight") go(1);
  };
  addEventListener("keydown", key);
  onCleanup(() => removeEventListener("keydown", key));
  followTheme();
  onMount(() => void attempt(loadBooks));
  const mine = (f: File) => attempt(async () => {
    const b = toBook(readDraft(JSON.parse(await f.text())));
    for (const s of SAMPLES) await removeBook(s.key);
    await saveBook(b);
    toast({ text: `${b.name} added` });
  });
  const Books = () => <div class="books contents"><Dynamic component={VARIANTS[variant()][1]} open={(b: Book) => setDraft(readDraft(structuredClone(b)))} start={() => setDraft(newDraft(COLORS[own().length % COLORS.length]))} /></div>;

  return (
    <>
      <style>{/* Only on the list itself, not over a sheet opened from it. */}{`main:not(:has([aria-label="Import character files"])) .books { display: none; }`}{variant() === "Built" ? "" : `section[aria-label="Homebrew"] { display: none; }`}</style>
      <div class="flex shrink-0 flex-wrap items-center justify-center gap-x-4 bg-black px-4 py-1.5 text-xs text-white">
        <span class="text-white/70">Prototype, nothing is saved</span>
        <span class="flex items-center gap-2"><button class="px-2 text-base" aria-label="Previous variant" onClick={() => go(-1)}>←</button><b class="min-w-36 text-center">{variant()} ({VARIANTS[variant()][0]})</b><button class="px-2 text-base" aria-label="Next variant" onClick={() => go(1)}>→</button></span>
        <span class="flex gap-2">Books: <For each={[3, 1, 0]}>{(n) => <a class="underline" classList={{ "font-bold": n === count }} href={`?variant=${variant()}&books=${n}`}>{n}</a>}</For></span>
        <label class="cursor-pointer underline">Try an exported book<input type="file" accept=".json" class="hidden" onChange={(e) => e.currentTarget.files?.[0] && mine(e.currentTarget.files[0])} /></label>
        <button class="underline" onClick={() => setTheme(isDark() ? "light" : "dark")}>{isDark() ? "Light" : "Dark"}</button>
      </div>
      <main class="flex flex-col overflow-hidden!">
        <Show when={draft()} keyed fallback={
          <>
            <div class="min-h-0 flex-1 overflow-auto"><Characters /><Show when={variant() !== "C"}><Books /></Show></div>
            <Show when={variant() === "C"}><Books /></Show>
          </>
        }>{(d) => <Workshop draft={d} onLeave={() => setDraft(null)} />}</Show>
      </main>
      <footer class="status"><button class="ver">v{__APP_VERSION__}</button></footer>
      <Toasts />
    </>
  );
}
render(() => <Prototype />, document.getElementById("root")!);
