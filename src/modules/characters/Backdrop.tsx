// A character's background, behind their sheet. Plain CSS (or a video), or a canvas when it has an
// effect, which needs pixels.

import { Show, createEffect, createResource, createSignal, on, onCleanup, onMount } from "solid-js";
import { fxOn, paintBackdrop } from "../../shared/backdrop";
import { isDark } from "../../shared/theme";
import { BACKGROUNDS, hasBackground, type Look } from "./look";
import { type Loaded, loadBackground, release, stillUrl } from "./media";

/** The character's own file while it's their background. Undefined while it loads, or when it can't be. */
function useFile(look: () => Look) {
  const [file, setFile] = createSignal<Loaded>();
  createEffect(on(() => (look().bg === "file" ? look().file : ""), (name) => {
    let live = true;
    let mine: Loaded | undefined;
    onCleanup(() => {
      live = false;
      setFile(undefined);
      release(mine);
    });
    if (name) loadBackground(name).then((f) => (live ? setFile((mine = f)) : release(f)), (e) => console.error("background failed to load:", e));
  }));
  return file;
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const playOf = (look: Look) => look.play ?? (reduced.matches ? "still" : "front");

function useFront() {
  const [front, setFront] = createSignal(document.hasFocus());
  const check = () => setFront(document.hasFocus());
  for (const e of ["focus", "blur"]) window.addEventListener(e, check);
  onCleanup(() => { for (const e of ["focus", "blur"]) window.removeEventListener(e, check); });
  return front;
}

export function Backdrop(props: { look: Look; accent: string }) {
  const file = useFile(() => props.look);
  const front = useFront();
  const playing = () => playOf(props.look) === "always" || (playOf(props.look) === "front" && front());
  const css = () => {
    const f = file();
    if (props.look.bg !== "file") return (BACKGROUNDS[props.look.bg] ?? BACKGROUNDS.none).css(props.accent);
    return f ? `center / cover no-repeat url("${playing() && !f.video ? f.url : stillUrl(f)}"), var(--canvas)` : "var(--canvas)";
  };
  const video = () => {
    const f = file();
    return f?.video && playOf(props.look) !== "still" ? f.url : undefined;
  };
  return (
    <Show when={hasBackground(props.look)}>
      <Show
        when={fxOn(props.look.fx)}
        fallback={
          <div class="backdrop" style={{ background: css(), "--dim": String(props.look.dim / 100) }} aria-hidden="true">
            <Show when={video()} keyed>{(url) => <Video url={url} playing={playing()} />}</Show>
          </div>
        }
      >
        <Effect look={props.look} accent={props.accent} file={file()} />
      </Show>
    </Show>
  );
}

function Video(props: { url: string; playing: boolean }) {
  let el!: HTMLVideoElement;
  // Cut short by a pause, or not ready yet: onCanPlay tries again.
  const sync = () => (props.playing ? void el.play().catch(() => {}) : el.pause());
  createEffect(sync);
  onCleanup(() => {
    el.removeAttribute("src");
    el.load();
  });
  return <video ref={(v) => { el = v; v.muted = true; v.disablePictureInPicture = true; }} src={props.url} loop playsinline preload="auto" tabindex="-1" onCanPlay={sync} />;
}

function Effect(props: { look: Look; accent: string; file?: Loaded }) {
  let el!: HTMLCanvasElement;
  const [size, setSize] = createSignal({ width: 0, height: 0 });
  const [image] = createResource(() => props.file && stillUrl(props.file), async (src) => {
    const im = new Image();
    im.src = src;
    return im.decode().then(() => im, () => undefined);
  });
  onMount(() => {
    const seen = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }));
    seen.observe(el);
    onCleanup(() => seen.disconnect());
  });
  // One paint a frame, however many settings change in it while a slider is dragged.
  let frame = 0;
  createEffect(() => {
    const { bg, dim, fx } = props.look;
    const job = { bg: bg === "file" ? "image" : bg, dim, fx: { ...fx }, accent: props.accent, image: bg === "file" ? image() : undefined, light: !isDark(), ...size() };
    cancelAnimationFrame(frame);
    if (!job.width || !job.height) return;
    frame = requestAnimationFrame(() => {
      const style = getComputedStyle(document.documentElement);
      const token = (n: string) => style.getPropertyValue(n).trim();
      paintBackdrop(el, { ...job, scale: devicePixelRatio || 1, tokens: { canvas: token("--canvas"), dusk: [token("--dusk-a"), token("--dusk-b"), token("--dusk-c"), token("--dusk-d")] } });
    });
  });
  onCleanup(() => cancelAnimationFrame(frame));
  return <canvas class="backdrop" ref={el} aria-hidden="true" />;
}
