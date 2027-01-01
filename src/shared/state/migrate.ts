/** Everything saved in state.json. Add fields here, with their defaults in `defaults` and any
 *  change to what older versions saved in `migrate`. */
export type Persisted = {
  /** The version that last ran. */
  lastVersion?: string;
  /** Light or dark; follows the system when unset. */
  theme?: "light" | "dark";
};

export const defaults = (): Persisted => ({});

/** Bring a state.json from any older version up to `Persisted`. Fields it doesn't know are dropped. */
export function migrate(raw: any): Persisted {
  return {
    ...defaults(),
    ...(typeof raw.lastVersion === "string" ? { lastVersion: raw.lastVersion } : {}),
    ...(raw.theme === "light" || raw.theme === "dark" ? { theme: raw.theme } : {}),
  };
}
