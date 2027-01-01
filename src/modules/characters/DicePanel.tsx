// How this character's dice look, saved with the sheet, and how dice are thrown on this computer.

import { For, Show, createSignal, onCleanup, onMount } from "solid-js";
import Ban from "lucide-solid/icons/ban";
import Brush from "lucide-solid/icons/brush";
import Dices from "lucide-solid/icons/dices";
import Hash from "lucide-solid/icons/hash";
import Layers from "lucide-solid/icons/layers";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import Settings from "lucide-solid/icons/settings";
import Shuffle from "lucide-solid/icons/shuffle";
import Zap from "lucide-solid/icons/zap";
import { loadPortrait } from "../dice/load";
import { diceSettings, setDiceSettings } from "../dice/settings";
import { type DieStyle, FINISHES, FONTS, KINDS, type Kind, LIMITS, PATTERNS, SETS, SYMBOLS, restyled, styleOf, surprise } from "../dice/style";
import { Button, Segments, Select, Window } from "../../shared/ui/controls";
import { Part, Slider } from "./AppearancePanel";
import { useSheet } from "./sheet";

/** The die, turning slowly until it's dragged. */
function Preview(props: { kind: Kind; style: DieStyle }) {
  let canvas!: HTMLCanvasElement;
  const [failed, setFailed] = createSignal(false);
  onMount(async () => {
    let frame = 0;
    let gone = false;
    onCleanup(() => {
      gone = true;
      cancelAnimationFrame(frame);
    });
    const p = await loadPortrait().catch(() => null);
    if (gone) return;
    if (!p) return void setFailed(true);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let kind = props.kind;
    let q = p.pose(kind);
    let held: [number, number] | null = null;
    let last = performance.now();
    canvas.onpointerdown = (e) => {
      held = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (!held) return;
      p.turn(q, (e.clientY - held[1]) * 0.011, (e.clientX - held[0]) * 0.011);
      held = [e.clientX, e.clientY];
    };
    canvas.onpointerup = canvas.onpointercancel = () => (held = null);
    const draw = (now: number) => {
      if (kind !== props.kind) q = p.pose((kind = props.kind));
      if (!held && !still) p.turn(q, 0, Math.min(0.05, (now - last) / 1000) * 0.35);
      last = now;
      const scale = Math.min(devicePixelRatio, 2);
      const [w, h] = [Math.round(canvas.clientWidth * scale), Math.round(canvas.clientHeight * scale)];
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      if (w && h) {
        try {
          p.portrait(canvas, kind, props.style, q);
        } catch {
          return void setFailed(true);
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
  });
  return (
    <>
      <canvas ref={canvas} class="h-48 w-full cursor-grab touch-none rounded-md bg-muted active:cursor-grabbing" classList={{ hidden: failed() }} role="img" aria-label={`A ${props.kind}. Drag to turn it.`} />
      <Show when={failed()}><p class="text-muted-foreground">This computer can't draw 3D dice, so rolls only show their result.</p></Show>
    </>
  );
}

const options = (of: Record<string, string>): [string, string][] => Object.entries(of);
const Line = (props: { label: string; value: string; of: Record<string, string>; onChange: (v: string) => void }) => (
  <label class="grid grid-cols-[6rem_1fr] items-center gap-2">{props.label}<Select label={props.label} value={props.value} options={options(props.of)} onChange={props.onChange} /></label>
);

export function DicePanel(props: { onClose: () => void }) {
  const { c, edit } = useSheet();
  const [scope, setScope] = createSignal<Kind | "all">("all");
  const kind = (): Kind => (scope() === "all" ? "d20" : (scope() as Kind));
  const s = () => (scope() === "all" ? c.dice.all : styleOf(c.dice, kind()));
  const set = (patch: Partial<DieStyle>) => edit((c) => void (c.dice = restyled(JSON.parse(JSON.stringify(c.dice)), scope(), patch)));
  const amount = (label: string, key: keyof typeof LIMITS) => <Slider label={label} value={s()[key]} min={LIMITS[key][0]} max={LIMITS[key][1]} onChange={(n) => set({ [key]: n })} />;
  const check = (label: string, value: boolean, onChange: (on: boolean) => void) => (
    <label class="flex items-center gap-2"><input type="checkbox" class="size-4 accent-primary" checked={value} onChange={(e) => onChange(e.currentTarget.checked)} /> {label}</label>
  );

  return (
    <Window side clear icon={Dices} title="Dice" about={`${c.name}'s own, and saved with the sheet.`} onClose={props.onClose}>
      <div class="grid gap-7" data-keeps-dice>
        <div class="grid gap-2.5">
          <Preview kind={kind()} style={s()} />
          <Select label="Which dice to change" value={scope()} onChange={(v) => setScope(v as Kind | "all")} options={[["all", "All dice"], ...KINDS.map((k): [string, string] => [k, `Only the ${k}${k === "d100" ? " (tens)" : ""}${c.dice.own[k] ? ", its own look" : ""}`])]} />
          <Show when={scope() !== "all" && c.dice.own[kind()]}>
            <Button size="sm" variant="outline" class="justify-self-start" onClick={() => edit((c) => void delete c.dice.own[kind()])}><RotateCcw /> Same as the others</Button>
          </Show>
        </div>

        <Part title="Sets" icon={Layers}>
          <div class="grid grid-cols-4 gap-1">
            <For each={Object.entries(SETS)}>
              {([name, set_]) => (
                <button class="grid justify-items-center gap-1 rounded-md py-1.5 text-xs hover:bg-muted" onClick={() => set({ ...set_ })}>
                  <span class="grid size-9 rotate-6 place-items-center rounded-lg font-prose text-base font-bold shadow-sm" style={{ color: set_.ink, background: set_.pattern === "plain" ? set_.body : `linear-gradient(135deg, ${set_.body} 35%, ${set_.second})` }} aria-hidden="true">7</span>
                  {name}
                </button>
              )}
            </For>
          </div>
          <Button size="sm" variant="outline" class="justify-self-start" onClick={() => set(surprise())}><Shuffle /> Surprise me</Button>
        </Part>

        <Part title="Material" icon={Brush}>
          <div class="grid grid-cols-3 gap-2">
            <For each={[["body", "Main colour"], ["second", "Second"], ["ink", "Numbers"]] as const}>
              {([key, label]) => <label class="grid gap-1 text-xs">{label}<input type="color" class="h-9 w-full cursor-pointer rounded-md border border-input bg-transparent p-1" value={s()[key]} onInput={(e) => set({ [key]: e.currentTarget.value })} /></label>}
            </For>
          </div>
          <Line label="Pattern" value={s().pattern} of={PATTERNS} onChange={(v) => set({ pattern: v as DieStyle["pattern"] })} />
          <Line label="Finish" value={s().finish} of={FINISHES} onChange={(v) => set({ finish: v as DieStyle["finish"] })} />
          <Show when={s().pattern !== "plain"}>
            {amount("Pattern size", "zoom")}
            <Show when={s().finish !== "metal" && s().finish !== "matte"}>{amount("See-through", "depth")}</Show>
          </Show>
          {amount("Glitter", "glitter")}
          {amount("Round edges", "round")}
        </Part>

        <Part title="Numbers" icon={Hash}>
          <Line label="Lettering" value={s().font} of={FONTS} onChange={(v) => set({ font: v as DieStyle["font"] })} />
          {amount("Size", "size")}
          <Show when={scope() !== "d4" && scope() !== "d100"}><Line label="Highest face" value={s().symbol} of={SYMBOLS} onChange={(v) => set({ symbol: v as DieStyle["symbol"] })} /></Show>
          {check("Metallic", s().metalInk, (metalInk) => set({ metalInk }))}
          <Show when={scope() === "all" || scope() === "d6"}>{check("Pips instead of numbers on the d6", s().pips, (pips) => set({ pips }))}</Show>
        </Part>

        <Part title="Rolling, for every character" icon={Settings}>
          <Segments class="w-full!" label="When you roll" value={diceSettings().roll} onChange={(v) => setDiceSettings({ roll: v as "tumble" | "land" | "off" })} options={[["tumble", "Tumble", undefined, Dices], ["land", "Just land", undefined, Zap], ["off", "No dice", undefined, Ban]]} />
          <Show when={diceSettings().roll !== "off"}>
            <Slider label="Dice size" value={diceSettings().size} min={60} max={160} onChange={(size) => setDiceSettings({ size })} />
            {check("Sound", diceSettings().sound, (sound) => setDiceSettings({ sound }))}
          </Show>
        </Part>
      </div>
    </Window>
  );
}
