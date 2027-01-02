// PROTOTYPE, throwaway: the real sheet with a made-up backend, and the variants under it. See index.html.
import { For, Show, createSignal, onCleanup, onMount } from "solid-js";
import { Dynamic, render } from "solid-js/web";
import "./style.css";
import { loadBooks, removeBook, saveBook } from "../../src/modules/characters/books";
import { openSheet, SheetContext } from "../../src/modules/characters/sheet";
import { SheetPage } from "../../src/modules/characters/SheetPage";
import { kezia } from "../../src/modules/characters/starters";
import { readDraft, toBook } from "../../src/modules/homebrew/model";
import { followTheme, isDark, setTheme } from "../../src/shared/theme";
import { Toasts, attempt, toast } from "../../src/shared/ui/toast";
import { SAMPLES } from "./samples";
import { VariantA, VariantB, VariantC } from "./variants";

const VARIANTS = { A: ["Shelf", VariantA], B: ["Below the sheet", VariantB], C: ["Look it up", VariantC] } as const;
type Key = keyof typeof VARIANTS;
const KEYS = Object.keys(VARIANTS) as Key[];
const url = new URL(location.href);
const asked = url.searchParams.get("variant") as Key;
const count = Number(url.searchParams.get("books") ?? SAMPLES.length);

function Prototype() {
  const [variant, setVariant] = createSignal<Key>(KEYS.includes(asked) ? asked : "A");
  const record = { id: 1, revision: 1, data: JSON.stringify(kezia()) };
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
    toast({ text: `${b.name} is on the sheet` });
  });
  const Under = () => <Show when={openSheet()} keyed>{(s) => <SheetContext.Provider value={s}><Dynamic component={VARIANTS[variant()][1]} /></SheetContext.Provider>}</Show>;

  return (
    <>
      {/* At the top, as the bottom is what's being judged. */}
      <div class="flex shrink-0 flex-wrap items-center justify-center gap-x-4 bg-black px-4 py-1.5 text-xs text-white">
        <span class="text-white/70">Prototype, nothing is saved</span>
        <span class="flex items-center gap-2"><button class="px-2 text-base" aria-label="Previous variant" onClick={() => go(-1)}>←</button><b class="min-w-36 text-center">{variant()} ({VARIANTS[variant()][0]})</b><button class="px-2 text-base" aria-label="Next variant" onClick={() => go(1)}>→</button></span>
        <span class="flex gap-2">Books: <For each={[3, 1, 0]}>{(n) => <a class="underline" classList={{ "font-bold": n === count }} href={`?variant=${variant()}&books=${n}`}>{n}</a>}</For></span>
        <label class="cursor-pointer underline">Try an exported book<input type="file" accept=".json" class="hidden" onChange={(e) => e.currentTarget.files?.[0] && mine(e.currentTarget.files[0])} /></label>
        <button class="underline" onClick={() => setTheme(isDark() ? "light" : "dark")}>{isDark() ? "Light" : "Dark"}</button>
      </div>
      <main class="flex flex-col overflow-hidden!">
        <div class="min-h-0 flex-1 overflow-auto">
          <SheetPage record={record} onRecord={() => {}} onLeave={() => toast({ text: "Only the sheet is in this prototype" })} />
          <Show when={variant() === "B"}><Under /></Show>
        </div>
        <Show when={variant() !== "B"}><Under /></Show>
      </main>
      <footer class="status"><button class="ver">v{__APP_VERSION__}</button></footer>
      <Toasts />
    </>
  );
}
render(() => <Prototype />, document.getElementById("root")!);
