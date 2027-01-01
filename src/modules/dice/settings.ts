// How dice are thrown on this computer, for every character.

import { app, setApp } from "../../shared/state/state";
import type { DiceSettings } from "../../shared/state/migrate";

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Unset, they tumble, or only land when the system asks for less motion. */
export const diceSettings = (): Required<DiceSettings> => ({ roll: calm.matches ? "land" : "tumble", sound: true, size: 100, ...app.dice });
export const setDiceSettings = (patch: DiceSettings) => setApp("dice", { ...app.dice, ...patch });
