// Light, dark or the system's choice: sets `.dark` on <html>, which styles.css and Tailwind follow.

import { createEffect, createSignal, onCleanup } from "solid-js";
import { app, setApp } from "./state/state";

export type Theme = "light" | "dark" | "system";
export const theme = (): Theme => app.theme ?? "system";
export const setTheme = (t: Theme) => setApp("theme", t === "system" ? undefined : t);

const [isDark, setIsDark] = createSignal(false);
/** Whether the page is dark now. */
export { isDark };

/** Call inside a component. */
export function followTheme() {
  const system = matchMedia("(prefers-color-scheme: dark)");
  const [dark, setDark] = createSignal(system.matches);
  const change = () => setDark(system.matches);
  system.addEventListener("change", change);
  onCleanup(() => system.removeEventListener("change", change));
  createEffect(() => setIsDark(document.documentElement.classList.toggle("dark", theme() === "system" ? dark() : theme() === "dark")));
}
