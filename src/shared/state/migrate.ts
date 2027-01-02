export type DiceSettings = {
  /** Tumble over the sheet, only land on it, or no dice at all. */
  roll?: "tumble" | "land" | "off";
  sound?: boolean;
  /** In percent. */
  size?: number;
};

/** Who answers in the assistant. The API key isn't here: the system keeps it (src-tauri/src/assistant.rs). */
export type AssistantSettings = {
  provider: string;
  model: string;
  /** Changes go on the sheet without asking first. */
  auto?: boolean;
};

/** Everything saved in state.json. Add fields here, with their defaults in `defaults` and any
 *  change to what older versions saved in `migrate`. */
export type Persisted = {
  /** The version that last ran. */
  lastVersion?: string;
  /** Light or dark; follows the system when unset. */
  theme?: "light" | "dark";
  dice?: DiceSettings;
  /** Set while signed in. */
  assistant?: AssistantSettings;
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
    ...(raw.assistant?.provider && typeof raw.assistant.provider === "string" && typeof raw.assistant.model === "string"
      ? { assistant: { provider: raw.assistant.provider, model: raw.assistant.model, ...(raw.assistant.auto === true ? { auto: true } : {}) } } : {}),
  };
}
