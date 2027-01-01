// How this character's sheet looks: colour, background, effect, panels. Changes show at once
// behind the panel, and are saved with the sheet.

import { For, Show, createEffect, createResource, on, onCleanup, type JSX, type ParentProps } from "solid-js";
import Blend from "lucide-solid/icons/blend";
import Ban from "lucide-solid/icons/ban";
import Film from "lucide-solid/icons/film";
import Grip from "lucide-solid/icons/grip";
import Image from "lucide-solid/icons/image";
import Layers from "lucide-solid/icons/layers";
import Palette from "lucide-solid/icons/palette";
import Pause from "lucide-solid/icons/pause";
import Play from "lucide-solid/icons/play";
import Plus from "lucide-solid/icons/plus";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import Sparkles from "lucide-solid/icons/sparkles";
import Square from "lucide-solid/icons/square";
import Trash from "lucide-solid/icons/trash";
import { type Fx, type FxKind, fxOn } from "../../shared/backdrop";
import { Button, Segments, Window } from "../../shared/ui/controls";
import { Glyph, type Icon } from "../../shared/ui/icon";
import { playOf } from "./Backdrop";
import { Pick } from "./bits";
import { ACCENTS, BACKGROUNDS, CLEAR_MAX, type Corners, DIM_MAX, type Look, type Play as When, hasBackground, plain } from "./look";
import { BACKGROUND_TYPES, addBackground, loadBackground, stillUrl } from "./media";
import { useSheet } from "./sheet";

export const Part = (props: ParentProps<{ title: string; icon: Icon }>) => (
  <section class="grid gap-2.5">
    <h3 class="flex items-center gap-1.5 font-semibold"><Glyph icon={props.icon} />{props.title}</h3>
    {props.children}
  </section>
);

export const Slider = (props: { label: string; value: number; max: number; min?: number; onChange: (n: number) => void }) => (
  <label class="grid grid-cols-[6rem_1fr_2.5rem] items-center gap-2">
    {props.label}
    <input type="range" class="w-full accent-primary" min={props.min ?? 0} max={props.max} step="5" value={props.value} onInput={(e) => props.onChange(Number(e.currentTarget.value))} />
    <span class="text-right text-muted-foreground tabular-nums">{props.value}%</span>
  </label>
);

const TILE = "relative grid h-16 items-end overflow-hidden rounded-md border text-left text-xs font-medium aria-pressed:ring-2 aria-pressed:ring-primary";
const Tile = (props: { name: string; css: string; picked: boolean; moving?: boolean; onClick: () => void }) => (
  <button class={TILE} style={{ background: props.css }} aria-pressed={props.picked} onClick={props.onClick}>
    <span class="flex min-w-0 items-center gap-1 bg-background/75 px-2 py-0.5"><Show when={props.moving}><Film class="size-3 shrink-0" /></Show><span class="truncate">{props.name}</span></span>
  </button>
);

export function AppearancePanel(props: { onClose: () => void }) {
  const { c, edit } = useSheet();
  const look = () => c.look;
  const set = (patch: Partial<Look>) => edit((c) => void Object.assign(c.look, patch));
  const setFx = (patch: Partial<Fx>) => set({ fx: { ...look().fx, ...patch } });
  const [own] = createResource(() => look().file || undefined, async (name) => {
    try {
      const f = await loadBackground(name);
      // A tile needs only the still, drawn small; the sheet behind loads the file itself.
      const moving = !!f.still;
      const url = stillUrl(f);
      if (moving) URL.revokeObjectURL(f.url);
      return { name, url, moving };
    } catch {
      return undefined;
    }
  });
  createEffect(on(own, (f) => f && onCleanup(() => URL.revokeObjectURL(f.url))));
  const mine = () => (own()?.name === look().file ? own() : undefined);
  const seg = (label: string, value: string, options: [string, string, undefined, Icon?][], onChange: (v: string) => void): JSX.Element => <Segments class="w-full!" label={label} value={value} options={options} onChange={onChange} />;

  return (
    <Window side clear icon={Palette} title="Appearance" about={`Just for ${c.name}, and saved with the sheet.`} onClose={props.onClose}>
      <div class="grid gap-7">
        <Part title="Colour" icon={Palette}>
          <div class="flex flex-wrap gap-2">
            <For each={ACCENTS}>
              {(a) => <button class="size-7 rounded-full border-2 border-background aria-pressed:ring-2 aria-pressed:ring-foreground" style={{ background: a }} aria-label={`Colour ${a}`} aria-pressed={c.color === a} onClick={() => edit((c) => void (c.color = a))} />}
            </For>
            <label class="relative grid size-7 cursor-pointer place-items-center rounded-full border border-dashed border-muted-foreground focus-within:ring-2 focus-within:ring-ring" title="Your own colour">
              <Plus class="size-4" />
              <input type="color" aria-label="Your own colour" class="absolute inset-0 cursor-pointer opacity-0" value={c.color} onInput={(e) => { const color = e.currentTarget.value; edit((c) => void (c.color = color)); }} />
            </label>
          </div>
        </Part>

        <Part title="Background" icon={Image}>
          <div class="grid grid-cols-3 gap-2">
            <For each={Object.entries(BACKGROUNDS)}>{([key, b]) => <Tile name={b.name} css={b.css(c.color)} picked={look().bg === key} onClick={() => set({ bg: key })} />}</For>
            <Show when={mine()}>{(f) => <Tile name={look().fileName || "Yours"} css={`center / cover no-repeat url("${f().url}")`} moving={f().moving} picked={look().bg === "file"} onClick={() => set({ bg: "file" })} />}</Show>
          </div>
          <div class="flex flex-wrap gap-2">
            <Pick
              label="Upload image, GIF or video" accept={BACKGROUND_TYPES}
              onPick={async (f) => { const file = await addBackground(f); set({ bg: "file", file, fileName: f.name, dim: look().dim || 30 }); }}
            />
            <Show when={look().file}><Button size="sm" variant="ghost" onClick={() => set({ file: "", fileName: "", ...(look().bg === "file" ? { bg: "none" } : {}) })}><Trash /> Remove</Button></Show>
          </div>
          <Show when={hasBackground(look())}><Slider label="Dim" value={look().dim} max={DIM_MAX} onChange={(dim) => set({ dim })} /></Show>
          <Show when={look().bg === "file" && mine()?.moving}>
            <Show when={!fxOn(look().fx)} fallback={<p class="text-xs text-muted-foreground">Still while an effect is on.</p>}>
              {seg("Playback", playOf(look()), [["front", "In front", undefined, Square], ["always", "Always", undefined, Play], ["still", "Paused", undefined, Pause]], (v) => set({ play: v as When }))}
            </Show>
          </Show>
        </Part>

        <Show when={hasBackground(look())}>
          <Part title="Effect" icon={Sparkles}>
            {seg("Effect", fxOn(look().fx) ? look().fx.kind : "off", [["off", "Off", undefined, Ban], ["dither", "Dither", undefined, Blend], ["halftone", "Halftone", undefined, Grip]], (v) => setFx(v === "off" ? { strength: 0 } : { kind: v as FxKind, strength: look().fx.strength || 75 }))}
            <Show when={fxOn(look().fx)}>
              <Slider label="Strength" value={look().fx.strength} min={5} max={100} onChange={(strength) => setFx({ strength })} />
              {seg("Effect colours", look().fx.tone ?? "picture", [["picture", "Picture colours", undefined, Image], ["accent", "Their colour only", undefined, Palette]], (v) => setFx({ tone: v === "accent" ? "accent" : undefined }))}
            </Show>
          </Part>
        </Show>

        <Part title="Panels" icon={Layers}>
          <Show when={hasBackground(look())}>
            <Slider label="See-through" value={look().clear} max={CLEAR_MAX} onChange={(clear) => set({ clear })} />
            <label class="flex items-center gap-2"><input type="checkbox" class="size-4 accent-primary" checked={look().blur} disabled={!look().clear} onChange={(e) => set({ blur: e.currentTarget.checked })} /> Blur what shows through</label>
          </Show>
          {seg("Corners", look().corners, [["sharp", "Sharp", undefined], ["soft", "Soft", undefined], ["round", "Round", undefined]], (v) => set({ corners: v as Corners }))}
          {seg("Panel style", look().panels, [["flat", "Flat", undefined], ["lifted", "Lifted", undefined]], (v) => set({ panels: v as Look["panels"] }))}
        </Part>

        {/* Their own background stays to choose again. */}
        <Button variant="outline" onClick={() => set({ ...plain(), play: undefined, file: look().file, fileName: look().fileName })}><RotateCcw /> Back to the plain look</Button>
      </div>
    </Window>
  );
}
