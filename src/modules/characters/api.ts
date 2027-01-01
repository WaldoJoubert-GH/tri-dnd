// The calls to src-tauri/src/characters.rs, which keeps the sheets in SQLite.

import { invoke } from "@tauri-apps/api/core";
import type { Character, CharacterRecord, CharacterSummary, SheetVersion } from "./types";

export const list = (deleted: boolean) => invoke<CharacterSummary[]>("character_list", { deleted });
export const create = (c: Character) => invoke<number>("character_create", { data: JSON.stringify(c) });
export const read = (id: number) => invoke<CharacterRecord>("character_read", { id });
/** The new revision, or null when it was saved from somewhere else since `revision`. */
export const save = (id: number, revision: number, data: string) => invoke<number | null>("character_save", { id, revision, data });
export const remove = (id: number) => invoke("character_delete", { id });
export const undelete = (id: number) => invoke("character_undelete", { id });
/** Asks where to save it; false when cancelled. */
export const exportFile = (data: string) => invoke<boolean>("character_export", { data });
/** Saves what's set to print (pdf.css) as a PDF, and asks where. False when that's cancelled, or left to the system's print window. */
export const exportPdf = (name: string) => invoke<boolean>("character_pdf", { name });

export const versions = (id: number) => invoke<SheetVersion[]>("version_list", { id });
export const keepVersion = (id: number, label: string) => invoke("version_keep", { id, label });
export const restoreVersion = (id: number, version: number) => invoke<CharacterRecord>("version_restore", { id, version });
export const removeVersion = (id: number, version: number) => invoke("version_delete", { id, version });
