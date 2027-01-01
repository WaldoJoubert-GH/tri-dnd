// Saves the open sheet as a PDF, with a preview of its pages.

import { For, createEffect, createResource, createSignal, onCleanup, onMount } from "solid-js";
import { createStore } from "solid-js/store";
import Download from "lucide-solid/icons/download";
import FileText from "lucide-solid/icons/file-text";
import { Button, Window } from "../../shared/ui/controls";
import { attempt, toast } from "../../shared/ui/toast";
import { tokenUrl } from "./media";
import { drawPages, type PdfOptions } from "./PdfPages";
import { printPages } from "./print";
import { useSheet } from "./sheet";
import type { Character } from "./types";

const OPTIONS: [keyof PdfOptions, string][] = [["full", "Full rules text"], ["current", "Current hit points and slots"], ["notes", "Include notes"]];

export function PdfPanel(props: { onClose: () => void }) {
  const sheet = useSheet();
  const [options, setOptions] = createStore<PdfOptions>({ full: false, current: false, notes: false });
  // Pages are filled by measuring, so the font and the picture have to be there first.
  const [ready] = createResource(async () => {
    const [token] = await Promise.all([sheet.c.token ? tokenUrl(sheet.c.token) : undefined, ...[400, 700].map((w) => document.fonts.load(`${w} 12px "Inter Variable"`))]);
    return { token };
  });
  const [count, setCount] = createSignal(0);
  const [busy, setBusy] = createSignal(false);
  const [size, setSize] = createSignal({ scale: 1, height: 0 });
  let box!: HTMLDivElement;
  let pages!: HTMLDivElement;

  createEffect(() => {
    const r = ready();
    if (r) setCount(drawPages(pages, JSON.parse(sheet.text()) as Character, { ...options }, r.token));
  });
  onMount(() => {
    // Scaled with a transform, which leaves the pages' own measurements alone.
    const fit = new ResizeObserver(() => setSize({ scale: box.clientWidth / pages.offsetWidth, height: pages.offsetHeight }));
    fit.observe(box);
    fit.observe(pages);
    onCleanup(() => fit.disconnect());
  });

  async function save() {
    setBusy(true);
    await attempt(async () => (await printPages(pages, sheet.c.name)) && toast({ text: `${sheet.c.name} saved as a PDF` }));
    setBusy(false);
  }

  return (
    <Window
      side wide icon={FileText} title="Save as PDF" about="A sheet to print or share." onClose={props.onClose}
      footer={<><span class="mr-auto text-muted-foreground tabular-nums">{count()} {count() === 1 ? "page" : "pages"}, A4</span><Button disabled={busy() || !count()} onClick={save}><Download /> {busy() ? "Saving" : "Save as PDF"}</Button></>}
    >
      <div class="mb-4 flex flex-wrap gap-x-5 gap-y-2">
        <For each={OPTIONS}>
          {([key, label]) => <label class="flex items-center gap-2"><input type="checkbox" class="size-4 accent-primary" checked={options[key]} onChange={(e) => setOptions(key, e.currentTarget.checked)} />{label}</label>}
        </For>
      </div>
      <div ref={box} class="overflow-hidden" style={{ height: `${size().height * size().scale}px` }}>
        <div ref={pages} class="pdf-preview" style={{ transform: `scale(${size().scale})` }} />
      </div>
    </Window>
  );
}
