// The open sheet: its character, saved to SQLite shortly after each change, and everything that can
// be rolled or done on it. Every roll goes through here, and is logged.

import { createContext, createEffect, createMemo, createSignal, on, onCleanup, useContext } from "solid-js";
import { createStore, produce, reconcile } from "solid-js/store";
import BedDouble from "lucide-solid/icons/bed-double";
import Coffee from "lucide-solid/icons/coffee";
import Dices from "lucide-solid/icons/dices";
import Sparkles from "lucide-solid/icons/sparkles";
import Focus from "lucide-solid/icons/focus";
import HeartCrack from "lucide-solid/icons/heart-crack";
import HeartPlus from "lucide-solid/icons/heart-plus";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import Activity from "lucide-solid/icons/activity";
import type { Icon } from "../../shared/ui/icon";
import { message, toast } from "../../shared/ui/toast";
import * as api from "./api";
import { complete } from "./complete";
import { damageIcon } from "./icons";
import * as rules from "./rules";
import type { Ability, Attack, Character, CharacterRecord, EntryList, Roll, RollMode, Spell } from "./types";

const SAVE_AFTER_MS = 500;
const RETRY_MS = 4000;

export type Detail =
  | { kind: "skill"; name: string }
  | { kind: "save"; ability: Ability }
  | { kind: "attack" | "spell"; id: string }
  | { kind: "conditions" | "defenses" };
/** The window open over the sheet, if any. An entry with no id is a new one. */
export type Over = { kind: "detail"; detail: Detail } | { kind: "entry"; list: EntryList; id?: string } | { kind: "library"; list: EntryList } | { kind: "character" } | { kind: "versions" } | { kind: "appearance" } | { kind: "pdf" } | { kind: "rolls" }
  | { kind: "person"; id?: string } | { kind: "secret"; id?: string } | { kind: "aloud"; title: string; text: string } | { kind: "share" } | { kind: "feats"; slot?: string; own?: boolean };

/** The sheet on screen, so closing the app can save it first. */
export const [openSheet, setOpenSheet] = createSignal<Sheet | null>(null);

export function createSheet(record: CharacterRecord) {
  const [c, setC] = createStore<Character>(complete(record.data));
  /** Changes the character in place. */
  const edit = (change: (c: Character) => void) => setC(produce(change));

  // ---- saving
  const text = createMemo(() => JSON.stringify(c));
  const [saved, setSaved] = createSignal(text());
  /** `conflict`: it was changed somewhere else; saving stops until it's reloaded. */
  const [status, setStatus] = createSignal<"saved" | "saving" | "failed" | "conflict">("saved");
  const [error, setError] = createSignal("");
  const dirty = () => text() !== saved();
  let revision = record.revision;
  let timer: number | undefined;
  let closed = false;
  let running: Promise<void> | null = null;

  async function saveOnce() {
    const data = text();
    setStatus("saving");
    try {
      const next = await api.save(record.id, revision, data);
      if (next === null) {
        setError("This sheet was changed somewhere else. Reload it to continue.");
        setStatus("conflict");
        return;
      }
      revision = next;
      setSaved(data);
      setStatus("saved");
    } catch (e) {
      setError(`This sheet couldn't be saved: ${message(e)}`);
      setStatus("failed");
      if (!closed) timer = window.setTimeout(flush, RETRY_MS);
    }
  }

  /** Saves now, with anything changed during a save already under way. True once it's all saved. */
  async function flush(): Promise<boolean> {
    clearTimeout(timer);
    while (dirty() && status() !== "conflict") {
      running ??= saveOnce().finally(() => (running = null));
      await running;
      if (status() === "failed") return false;
    }
    return !dirty();
  }

  createEffect(on(text, () => {
    if (!dirty()) return;
    clearTimeout(timer);
    timer = window.setTimeout(flush, SAVE_AFTER_MS);
  }, { defer: true }));
  onCleanup(() => {
    closed = true;
    clearTimeout(timer);
  });

  // ---- rolling
  const [mode, setMode] = createSignal<RollMode>("normal");
  const [rolls, setRolls] = createSignal<Roll[]>([]);
  const [over, setOver] = createSignal<Over | null>(null);
  /** The attack whose last roll was a natural 20: its next damage is doubled. */
  const [critical, setCritical] = createSignal<string | null>(null);
  /** The people in the scene being played, and the journal page that's open. Neither is saved. */
  const [scene, setScene] = createSignal<string[]>([]);
  const [page, setPage] = createSignal("");
  let n = 0;

  function log(what: string, total: number | null, detail = "", icon: Icon = Dices) {
    setRolls((r) => [{ id: ++n, what, total, detail, icon }, ...r].slice(0, 50));
    // The bar that shows the last roll is behind an open window.
    if (total !== null && over()) toast({ text: `${what}: ${total}`, detail, icon });
  }

  function d20(what: string, bonus: number) {
    const r = rules.rollD20(bonus, mode());
    setMode("normal");
    log(what, r.total, r.detail);
    return r;
  }

  const slots = createMemo(() => rules.characterSlots(c));
  const slotsLeft = (level: number) => (slots()[level - 1] ?? 0) - (c.slotsUsed[level - 1] ?? 0);

  return {
    id: record.id,
    c,
    edit,
    /** Swaps in an edited copy of the whole character. */
    replace: (next: Character) => setC(reconcile(next)),
    text, dirty, status, error, flush,
    mode, setMode, rolls, over, setOver, critical, d20, slots, slotsLeft, scene, setScene, page, setPage,
    detail: (detail: Detail) => setOver({ kind: "detail", detail }),
    editEntry: (list: EntryList, id?: string) => setOver({ kind: "entry", list, id }),
    browse: (list: EntryList) => setOver({ kind: "library", list }),
    writeFeat: () => setOver({ kind: "feats", own: true }),
    chooseFeat: (slot?: string) => setOver({ kind: "feats", slot }),

    attack: (a: Attack) => setCritical(d20(`${a.name} attack`, a.hit).natural === 20 ? a.id : null),

    damage(a: Attack) {
      const dice = rules.parseDice(a.dice);
      if (!dice) return;
      const crit = critical() === a.id;
      const r = rules.rollDice(dice, crit);
      setCritical(null);
      log(`${a.name} ${a.type}${crit ? ", critical" : ""}`, r.total, r.detail, damageIcon(a.type, Dices));
    },

    cast(s: Spell, slot: number) {
      if (s.level > 0 && slotsLeft(slot) < 1) return;
      edit((c) => {
        if (s.level > 0) c.slotsUsed[slot - 1] = (c.slotsUsed[slot - 1] ?? 0) + 1;
        if (s.concentration) Object.assign(c, { concentration: s.name, concentrationDc: 10 });
      });
      log(`Cast ${s.name}`, null, s.level ? `Level ${slot} slot spent` : "Cantrip", WandSparkles);
      const crit = s.attack && d20(`${s.name} attack`, rules.spellAttack(c)).natural === 20;
      const dice = rules.spellDice(s, slot, c.level);
      if (!dice) return;
      if (s.type === "healing") dice.bonus += rules.abilityMod(c, c.castAbility);
      const r = rules.rollDice(dice, crit);
      log(`${s.name} ${s.type}${crit ? ", critical" : ""}`, r.total, r.detail, damageIcon(s.type, Dices));
    },

    /** Picking the nth mark spends it and those after it, or restores up to it. */
    pickSlot(level: number, index: number) {
      const spent = slots()[level - 1] - (index < slotsLeft(level) ? index : index + 1);
      edit((c) => void (c.slotsUsed[level - 1] = spent));
    },

    hurt(amount: number) {
      if (amount < 1) return;
      const down = c.hp === 0;
      const held = c.concentration;
      let absorbed = 0;
      edit((c) => void (absorbed = rules.takeDamage(c, amount)));
      log("Damage taken", amount, down ? "Counts as a failed death save" : absorbed ? `${absorbed} absorbed by temporary hit points` : "", HeartCrack);
      if (held && !c.concentration) log("Concentration ended", null, held, Focus);
    },

    heal(amount: number) {
      if (amount < 1) return;
      edit((c) => rules.heal(c, amount));
      log("Healed", amount, "", HeartPlus);
    },

    deathSave() {
      const roll = rules.rollD20(0).natural;
      edit((c) => {
        if (roll === 20) rules.heal(c, 1);
        else if (roll >= 10) c.deathOk = Math.min(3, c.deathOk + 1);
        else c.deathBad = Math.min(3, c.deathBad + (roll === 1 ? 2 : 1));
      });
      log("Death save", roll, roll === 20 ? "Back up with 1 hit point" : roll === 1 ? "Two failures" : roll >= 10 ? "Success" : "Failure", Activity);
    },

    concentrationSave() {
      const held = c.concentration ?? "";
      const dc = c.concentrationDc;
      const kept = d20(`Concentration save, DC ${dc}`, rules.saveBonus(c, "con")).total >= dc;
      edit((c) => {
        c.concentrationDc = 10;
        if (!kept) c.concentration = null;
      });
      if (!kept) log("Concentration ended", null, held, Focus);
    },

    /** Inspiration for playing to something, such as their flaw. */
    played(what: string) {
      if (c.inspiration) return toast({ text: "You already have inspiration", icon: Sparkles });
      edit((c) => void (c.inspiration = true));
      toast({ text: "Inspiration, if your DM agrees", detail: `For playing your ${what.toLowerCase()}`, icon: Sparkles });
    },

    hitDie() {
      const r = rules.rollDice({ count: 1, sides: c.hitDie, bonus: rules.abilityMod(c, "con") });
      const healed = Math.max(1, r.total);
      edit((c) => {
        c.hitDiceUsed++;
        rules.heal(c, healed);
      });
      log("Hit die", healed, r.detail, HeartPlus);
    },

    shortRest() {
      edit(rules.shortRest);
      log("Short rest", null, "Short rest uses restored. Spend hit dice to heal.", Coffee);
    },

    longRest() {
      edit(rules.longRest);
      log("Long rest", null, "Hit points, hit dice, slots and uses restored", BedDouble);
    },
  };
}

export type Sheet = ReturnType<typeof createSheet>;
export const SheetContext = createContext<Sheet>();
export const useSheet = () => useContext(SheetContext)!;
