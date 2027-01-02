// The form for each kind of entry on a sheet, used by EntryEditor.
import BatteryMedium from "lucide-solid/icons/battery-medium";
import BedDouble from "lucide-solid/icons/bed-double";
import Dices from "lucide-solid/icons/dices";
import FileText from "lucide-solid/icons/file-text";
import Flame from "lucide-solid/icons/flame";
import Focus from "lucide-solid/icons/focus";
import Hash from "lucide-solid/icons/hash";
import Layers from "lucide-solid/icons/layers";
import Orbit from "lucide-solid/icons/orbit";
import Ruler from "lucide-solid/icons/ruler";
import Shirt from "lucide-solid/icons/shirt";
import Tag from "lucide-solid/icons/tag";
import Target from "lucide-solid/icons/target";
import Timer from "lucide-solid/icons/timer";
import TrendingUp from "lucide-solid/icons/trending-up";
import type { Icon } from "../../shared/ui/icon";
import { SCHOOLS, parseDice } from "./rules";
import type { EntryList, LevelDice } from "./types";

export interface Field {
  key: string;
  label: string;
  icon: Icon;
  kind: "text" | "number" | "area" | "check" | "select" | "dice";
  options?: [value: string, label: string][];
  /** For a select: something that isn't listed can be written in. */
  free?: boolean;
  hint?: string;
  /** Takes the full width of the form. */
  wide?: boolean;
  min?: number;
}

export const COSTS: [string, string][] = [
  ["action", "Action"],
  ["bonus", "Bonus action"],
  ["reaction", "Reaction"],
  ["other", "Longer or other"],
];

const name: Field = { key: "name", label: "Name", icon: Tag, kind: "text", wide: true };
const text: Field = { key: "text", label: "Description", icon: FileText, kind: "area", wide: true };

export const FORMS: Record<EntryList, { noun: string; fields: Field[]; empty: Record<string, unknown> }> = {
  attacks: {
    noun: "attack",
    fields: [
      name,
      { key: "range", label: "Range", icon: Ruler, kind: "text" },
      { key: "hit", label: "Bonus to hit", icon: Target, kind: "number", min: -99 },
      { key: "dice", label: "Damage", icon: Dices, kind: "dice", hint: "Such as 1d8+2, or a plain number" },
      { key: "type", label: "Damage type", icon: Flame, kind: "text" },
      text,
    ],
    empty: { name: "", range: "5 ft", hit: 0, dice: "1d6", type: "", text: "" },
  },
  spells: {
    noun: "spell",
    fields: [
      name,
      { key: "level", label: "Level", icon: Layers, kind: "select", options: Array.from({ length: 10 }, (_, i) => [String(i), i ? `Level ${i}` : "Cantrip"]) },
      { key: "school", label: "School", icon: Orbit, kind: "select", free: true, options: SCHOOLS.map((s) => [s, s]) },
      { key: "cost", label: "Casting time", icon: Timer, kind: "select", options: COSTS },
      { key: "range", label: "Range", icon: Ruler, kind: "text" },
      { key: "type", label: "Damage type", icon: Flame, kind: "text", hint: "Use “healing” to add your modifier" },
      { key: "dice", label: "Dice", icon: Dices, kind: "dice", hint: "Leave empty if it rolls nothing" },
      { key: "perLevel", label: "Added per higher slot", icon: TrendingUp, kind: "dice", hint: "Such as 1d6" },
      { key: "concentration", label: "Needs concentration", icon: Focus, kind: "check" },
      { key: "attack", label: "Rolls a spell attack", icon: Target, kind: "check" },
      text,
    ],
    empty: { name: "", level: 1, school: "", cost: "action", range: "", concentration: false, attack: false, dice: "", type: "", perLevel: "", byLevel: [], text: "" },
  },
  resources: {
    noun: "limited use",
    fields: [
      name,
      { key: "max", label: "Uses", icon: BatteryMedium, kind: "number", min: 1 },
      {
        key: "reset",
        label: "Comes back on a",
        icon: BedDouble,
        kind: "select",
        options: [
          ["short", "Short rest"],
          ["long", "Long rest"],
        ],
      },
      text,
    ],
    empty: { name: "", max: 1, used: 0, reset: "long", text: "" },
  },
  features: { noun: "feature", fields: [name, text], empty: { name: "", text: "" } },
  items: {
    noun: "item",
    fields: [name, { key: "qty", label: "Quantity", icon: Hash, kind: "number", min: 0 }, { key: "equipped", label: "Equipped", icon: Shirt, kind: "check" }],
    empty: { name: "", qty: 1, equipped: false },
  },
};

/** What's wrong with a filled-in form, or null. */
export function problem(list: EntryList, value: Record<string, unknown>) {
  if (!String(value.name).trim()) return "Give it a name.";
  for (const f of FORMS[list].fields) {
    const v = value[f.key];
    if (f.kind === "dice" && (list === "attacks" || v) && !parseDice(String(v))) return `${f.label} should look like 2d6+3.`;
    if (f.kind === "number" && !(Number.isInteger(v) && (v as number) >= (f.min ?? 0) && (v as number) <= 9999))
      return `${f.label} should be a whole number${f.min === -99 ? "" : ` from ${f.min ?? 0}`}.`;
  }
  if (list === "spells" && (value.byLevel as LevelDice[]).some((x) => !parseDice(x.dice))) return "Damage by character level should look like 2d6+3.";
  return null;
}
