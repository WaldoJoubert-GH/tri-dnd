// The books the rules are looked up in: add the player's own files, download open ones, and take them away again.

import { For, Show, createSignal, type JSX } from "solid-js";
import { openUrl } from "@tauri-apps/plugin-opener";
import BookOpen from "lucide-solid/icons/book-open";
import Check from "lucide-solid/icons/check";
import Download from "lucide-solid/icons/download";
import ExternalLink from "lucide-solid/icons/external-link";
import Folder from "lucide-solid/icons/folder";
import Trash from "lucide-solid/icons/trash";
import Upload from "lucide-solid/icons/upload";
import { Button, Confirm, Select, Window } from "../../shared/ui/controls";
import { attempt, toast } from "../../shared/ui/toast";
import { OFFERS, books, count, download, importFiles, removeBook, saveBook, setSource, type Book, type Edition, type Offer } from "./books";

const entries = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "entry" : "entries"}`;

// Outside the panel, so closing it while one downloads doesn't forget that.
const [busy, setBusy] = createSignal<string[]>([]);

const get = async (o: Offer) => {
  setBusy((b) => [...b, o.id]);
  if (await attempt(() => download(o))) toast({ text: `${o.name} added` });
  setBusy((b) => b.filter((id) => id !== o.id));
};

export function BooksPanel(props: { onClose: () => void }) {
  const [reading, setReading] = createSignal(false);
  const [failed, setFailed] = createSignal<{ file: string; why: string }[]>([]);
  const [removing, setRemoving] = createSignal<Book | null>(null);
  let files!: HTMLInputElement, folder!: HTMLInputElement;

  const add = async (picked: File[]) => {
    const xml = picked.filter((f) => /\.(xml|index)$/i.test(f.name));
    setReading(true);
    setFailed([]);
    await attempt(async () => {
      // A folder has indexes beside its content; picked on its own, one is worth a word about why it won't do.
      const content = xml.filter((f) => /\.xml$/i.test(f.name));
      const { added, failed } = await importFiles(content.length ? content : xml);
      setFailed(failed);
      if (!added.length) {
        if (!failed.length) throw new Error("There are no spells, feats or items in that.");
        return;
      }
      setSource(added.length === 1 ? added[0].key : "");
      toast({ text: added.length === 1 ? `${added[0].name} added` : `${added.length} books added` });
    });
    setReading(false);
  };
  const input = (ref: (el: HTMLInputElement) => void, label: string, rest: JSX.InputHTMLAttributes<HTMLInputElement>) => (
    <input
      ref={ref} type="file" multiple class="hidden" aria-label={label} {...rest}
      onChange={(e) => {
        const picked = [...(e.currentTarget.files ?? [])];
        e.currentTarget.value = "";
        if (picked.length) void add(picked);
      }}
    />
  );

  return (
    <Window side wide icon={BookOpen} title="Books" about="Spells, weapons, gear and feats to look up beside the 2024 free rules. They're kept on this computer and work offline." onClose={props.onClose} footer={<Button onClick={props.onClose}><Check /> Done</Button>}>
      <div class="grid gap-8">
        <section class="grid gap-3">
          <h3 class="font-semibold">Your books</h3>
          <ul class="divide-y">
            <For each={books()} fallback={<li class="text-muted-foreground">None yet.</li>}>
              {(b) => (
                <li class="flex items-center gap-3 py-2">
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium">{b.name}</p>
                    <p class="text-xs text-muted-foreground">{[entries(count(b)), b.own && "homebrew", b.licence].filter(Boolean).join(", ")}</p>
                  </div>
                  <Show when={!b.licence} fallback={<span class="text-muted-foreground">{b.edition} rules</span>}>
                    <Select class="w-32!" label={`Edition of ${b.name}`} value={b.edition} options={[["2014", "2014 rules"], ["2024", "2024 rules"]]} onChange={(v) => void attempt(() => saveBook({ ...b, edition: v as Edition }))} />
                  </Show>
                  <Button size="icon" variant="ghost" class="text-muted-foreground" title="Remove" aria-label={`Remove ${b.name}`} onClick={() => setRemoving(b)}><Trash /></Button>
                </li>
              )}
            </For>
          </ul>
        </section>

        <section class="grid gap-3">
          <h3 class="font-semibold">Add your own</h3>
          <p class="text-muted-foreground">Content files of the Aurora character builder (.xml), such as your homebrew. Adding a file again brings its entries up to date.</p>
          <div class="flex flex-wrap gap-2">
            <Button variant="outline" disabled={reading()} onClick={() => files.click()}><Upload /> Choose files</Button>
            <Button variant="outline" disabled={reading()} onClick={() => folder.click()}><Folder /> Choose a folder</Button>
          </div>
          {input((el) => (files = el), "Choose Aurora files", { accept: ".xml,.index" })}
          {input((el) => { folder = el; el.webkitdirectory = true; }, "Choose a folder of Aurora files", {})}
          <p role="status" class="empty:hidden text-muted-foreground">{reading() ? "Reading…" : ""}</p>
          <Show when={failed().length}>
            <div role="alert" class="text-destructive">
              <p class="font-medium">{failed().length === 1 ? "This file couldn't be read:" : `These ${failed().length} files couldn't be read:`}</p>
              <ul class="max-h-40 overflow-y-auto"><For each={failed()}>{(f) => <li>{f.file}: {f.why}</li>}</For></ul>
            </div>
          </Show>
        </section>

        <section class="grid gap-3">
          <h3 class="font-semibold">Download from Open5e</h3>
          <p class="text-muted-foreground">Openly licensed books for the 2014 rules. Most still work with a 2024 character, but ask your DM.</p>
          <ul class="divide-y">
            <For each={OFFERS}>
              {(o) => (
                <li class="flex items-center gap-3 py-2">
                  <div class="min-w-0 flex-1">
                    <p class="font-medium">{o.name} <span class="font-normal text-muted-foreground">by {o.by}</span></p>
                    <p class="text-xs text-muted-foreground">{o.about}, {o.licence}</p>
                  </div>
                  <Button size="icon" variant="ghost" class="text-muted-foreground" title="Open its website" aria-label={`Open the website of ${o.name}`} onClick={() => void attempt(() => openUrl(o.url))}><ExternalLink /></Button>
                  <Show when={!books().some((b) => b.key === `open5e:${o.id}`)} fallback={<span class="flex h-8 items-center gap-1 px-2.5 text-muted-foreground"><Check class="size-4" /> Added</span>}>
                    <Button size="sm" variant="outline" disabled={busy().includes(o.id)} aria-label={`Download ${o.name}`} onClick={() => void get(o)}><Download /> {busy().includes(o.id) ? "Downloading…" : "Download"}</Button>
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </section>
      </div>
      <Show when={removing()} keyed>
        {(b) => <Confirm title={`Remove ${b.name}?`} text={b.own ? "Everything you wrote in it is deleted. Characters keep what they already have from it." : "Characters keep what they already have from it."} action="Remove" icon={Trash} onConfirm={() => void attempt(() => removeBook(b.key))} onClose={() => setRemoving(null)} />}
      </Show>
    </Window>
  );
}
