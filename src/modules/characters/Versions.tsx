// Earlier copies of the open sheet: keep one, or go back to one.

import { For, createResource, createSignal } from "solid-js";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import Trash from "lucide-solid/icons/trash";
import BookmarkPlus from "lucide-solid/icons/bookmark-plus";
import Clock from "lucide-solid/icons/clock";
import Bookmark from "lucide-solid/icons/bookmark";
import { when } from "../../shared/text/when";
import { Button, Text, Window } from "../../shared/ui/controls";
import { Glyph } from "../../shared/ui/icon";
import { attempt, message, toast } from "../../shared/ui/toast";
import * as api from "./api";
import { useSheet } from "./sheet";
import type { CharacterRecord } from "./types";

export function Versions(props: { onClose: () => void; onRestored: (record: CharacterRecord) => void }) {
  const sheet = useSheet();
  const [list, { refetch }] = createResource(() => api.versions(sheet.id).catch((e) => (toast({ text: message(e), bad: true }), [])));
  const [label, setLabel] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  async function run(what: () => Promise<unknown>) {
    setBusy(true);
    await attempt(async () => {
      // What's kept is what's in the database, so it needs the latest changes first.
      if (!(await sheet.finish())) throw new Error(sheet.error());
      await what();
    });
    setBusy(false);
  }

  return (
    <Window side icon={Clock} title="Versions" about="Earlier copies of this sheet. One is kept automatically every half hour or so while you make changes." onClose={props.onClose}>
      <form
        class="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => { await api.keepVersion(sheet.id, label()); setLabel(""); await refetch(); });
        }}
      >
        <Text maxLength={80} placeholder="Before the dungeon" aria-label="Version name" value={label()} onInput={(e) => setLabel(e.currentTarget.value)} />
        <Button type="submit" disabled={busy()}><BookmarkPlus /> Save version</Button>
      </form>
      <ul class="mt-3 divide-y">
        <For each={list()} fallback={<li class="py-2 text-muted-foreground">{list.loading ? "Loading versions" : "No versions yet. Save one before something risky."}</li>}>
          {(v) => (
            <li class="flex items-center gap-2 py-2.5">
              <div class="min-w-0 flex-1">
                <p class="flex items-center gap-1.5 font-medium"><Glyph icon={v.label ? Bookmark : Clock} /><span class="truncate">{v.label || "Automatic"}</span></p>
                <p class="text-xs text-muted-foreground tabular-nums">{when(v.createdAt)}, level {v.level}, {v.hp} of {v.maxHp} hit points</p>
              </div>
              <Button
                size="sm" variant="outline" disabled={busy()} aria-label={`Restore ${v.label || "automatic"} version`}
                onClick={() => run(async () => {
                  props.onRestored(await api.restoreVersion(sheet.id, v.id));
                  toast({ text: "Version restored", detail: "The sheet as it was before is now the newest version." });
                })}
              >
                <RotateCcw /> Restore
              </Button>
              <Button size="icon" variant="ghost" disabled={busy()} aria-label={`Delete ${v.label || "automatic"} version`} onClick={() => run(async () => { await api.removeVersion(sheet.id, v.id); await refetch(); })}><Trash /></Button>
            </li>
          )}
        </For>
      </ul>
    </Window>
  );
}
