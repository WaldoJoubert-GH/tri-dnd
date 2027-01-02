// PROTOTYPE, throwaway: takes the place of @tauri-apps/api/core (see index.html). Kept in memory only.
import type { Character } from "../../src/modules/characters/types";
const count = Number(new URL(location.href).searchParams.get("books") ?? 3);
interface Kept { id: number; revision: number; data: string; deleted: boolean; updatedAt: number }
let sheets: Promise<Kept[]> | undefined;
const kept = (id: number, c: Character, ago = 0): Kept => ({ id, revision: 1, data: JSON.stringify(c), deleted: false, updatedAt: Date.now() - ago });
const all = () => (sheets ??= import("../../src/modules/characters/starters").then(({ kezia, blank }) => [
  kept(1, kezia(), 4 * 60_000),
  kept(2, { ...blank(), name: "Brannoch Emberfell", species: "Dragonborn", className: "Cleric", level: 5, color: "#ff9e64", hp: 31, maxHp: 43 }, 3 * 3_600_000),
  kept(3, { ...blank(), name: "Tam", species: "Dwarf", className: "Fighter", level: 1, color: "#9ece6a", hp: 12, maxHp: 12 }, 26 * 3_600_000),
]));
export async function invoke(cmd: string, a: any = {}): Promise<unknown> {
  if (cmd === "book_list") return (await import("./samples")).SAMPLES.slice(0, count).map((b) => JSON.stringify(b));
  if (cmd === "version_list") return [];
  if (!cmd.startsWith("character_")) return null;
  const list = await all(), one = list.find((x) => x.id === a.id);
  if (cmd === "character_list") return list.filter((x) => x.deleted === a.deleted).map((x) => {
    const c = JSON.parse(x.data) as Character;
    return { id: x.id, name: c.name, species: c.species, className: c.className, level: c.level, color: c.color, token: c.token, hp: c.hp, maxHp: c.maxHp, updatedAt: x.updatedAt };
  });
  if (cmd === "character_create") return list.push({ ...kept(list.length + 1, blankless), data: a.data });
  if (!one) return null;
  if (cmd === "character_read") return { id: one.id, revision: one.revision, data: one.data };
  if (cmd === "character_save") return Object.assign(one, { data: a.data, updatedAt: Date.now() }), ++one.revision;
  if (cmd === "character_delete") one.deleted = true;
  if (cmd === "character_undelete") one.deleted = false;
  return null;
}
const blankless = {} as Character;
