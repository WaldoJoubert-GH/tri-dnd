// The 3D dice are big, so they load when a sheet opens and not with the app.

import type { Tray } from "./tray";

let tray: Promise<Tray | null> | undefined;
/** Null when this computer can't draw them; rolls then go without. */
export const loadTray = () =>
  (tray ??= import("./tray").then((m) => m.createTray()).catch((e) => {
    console.error("The 3D dice couldn't start:", e);
    return null;
  }));

let portrait: Promise<typeof import("./portrait")> | undefined;
/** Rejects when this computer can't draw them. */
export const loadPortrait = () =>
  (portrait ??= import("./portrait").then(async (m) => {
    await m.openStudio();
    return m;
  }));
