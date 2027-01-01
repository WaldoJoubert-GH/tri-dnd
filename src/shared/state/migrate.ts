export type DiceSettings = {
  /** Tumble over the sheet, only land on it, or no dice at all. */
  roll?: "tumble" | "land" | "off";
  sound?: boolean;
  /** In percent. */
  size?: number;
};

/** Everything saved in state.json. Add fields here, with their defaults in `defaults` and any
 *  change to what older versions saved in `migrate`. */
export type Persisted = {
  /** The version that last ran. */
  lastVersion?: string;
  /** Light or dark; follows the system when unset. */
  theme?: "light" | "dark";
  dice?: DiceSettings;
};

export const defaults = (): Persisted => ({});

function readDice(raw: any): DiceSettings {
  return {
    ...(["tumble", "land", "off"].includes(raw?.roll) ? { roll: raw.roll } : {}),
    ...(typeof raw?.sound === "boolean" ? { sound: raw.sound } : {}),
    ...(raw?.size >= 50 && raw?.size <= 200 ? { size: Math.round(raw.size) } : {}),
  };
}

/** Bring a state.json from any older version up to `Persisted`. Fields it doesn't know are dropped. */
export function migrate(raw: any): Persisted {
  return {
    ...defaults(),
    ...(typeof raw.lastVersion === "string" ? { lastVersion: raw.lastVersion } : {}),
    ...(raw.theme === "light" || raw.theme === "dark" ? { theme: raw.theme } : {}),
    ...(raw.dice ? { dice: readDice(raw.dice) } : {}),
  };
}
