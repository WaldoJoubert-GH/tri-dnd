// PROTOTYPE, throwaway: made-up homebrew books.
import { newChapter, newEntry, toBook, type Draft } from "../../src/modules/homebrew/model";

const salt: Draft = {
  key: "own:salt", name: "The Salt Road", edition: "2024",
  own: {
    by: "Our table", about: "House rules and finds from the road between [Dun Varra] and the sea.", color: "#1f5f6b", paper: "parchment",
    chapters: [
      newChapter("House rules", [
        newEntry("rule", { name: "Potions in a hurry", values: { replaces: "Drinking a potion as an action", status: "play" }, text: "Drink a healing potion as a **bonus action** and roll it, or as an action and take the most it could heal." }),
        newEntry("rule", { name: "Flanking", values: { replaces: "", status: "trial" }, text: "Two allies on opposite sides of a creature each add 1d4 to their melee attack rolls against it." }),
        newEntry("rule", { name: "Lingering wounds", values: { replaces: "", status: "play" }, text: "Dropping to 0 hit points leaves a mark. Roll on the table.\n\n| d6 | Wound |\n|---|---|\n| 1 | A limp: 5 ft less speed until a long rest |\n| 2-3 | A scar worth a story |\n| 4-5 | Ringing ears: disadvantage on hearing |\n| 6 | Nothing at all |" }),
      ]),
      newChapter("Found on the road", [
        newEntry("text", { text: "> The road is white for a mile before the gate, and nobody in town will say why." }),
        newEntry("item", { name: "Saltglass Lantern", values: { sort: "Magic item", type: "Wondrous item", rarity: "Uncommon", attunement: false }, text: "Its light shows footprints made in the last hour. Once a day, throw it for 3d6 radiant damage to everything within 10 feet." }),
        newEntry("weapon", { name: "Gullbeak Knife", values: { dice: "1d6", type: "piercing", range: "20/60 ft", properties: "Finesse, Light, Thrown", simple: "martial" }, text: "It always lands point first." }),
        newEntry("feat", { name: "Road-worn", values: { sort: "Origin", speed: 5, maxHp: 4 }, text: "You've walked further than most. You can't be lost on a road you've taken before." }),
      ]),
    ],
  },
};

const grimoire: Draft = {
  key: "own:grimoire", name: "Spells of the Drowned Library", edition: "2024",
  own: {
    by: "Waterlogged pages", about: "What could be dried out and read.", color: "#3d4f8f", paper: "night",
    chapters: [
      newChapter("Spells", [
        newEntry("spell", { name: "Brine Lash", values: { level: "0", school: "Evocation", cost: "action", range: "30 ft", duration: "Instantaneous", components: "V, S", classes: "Wizard, Druid", dice: "1d8", type: "cold", attack: true }, text: "A whip of seawater. On a hit the target can't take reactions until your next turn." }),
        newEntry("spell", { name: "Read the Tide", values: { level: "1", school: "Divination", cost: "other", time: "10 minutes", range: "Self", duration: "1 hour", components: "V, M (a bowl of water)", classes: "Wizard, Cleric", ritual: true }, text: "Ask the water one question about the past day. It answers in a single image." }),
        newEntry("spell", { name: "Undertow", values: { level: "3", school: "Conjuration", cost: "action", range: "90 ft", duration: "1 minute", components: "V, S", classes: "Wizard, Sorcerer", dice: "4d8", type: "bludgeoning", perLevel: "1d8", concentration: true }, text: "A 20-foot circle of ground pulls like the sea. Creatures in it make a Strength save or take the damage and are dragged to its middle." }),
        newEntry("spell", { name: "Mend the Hull", values: { level: "2", school: "Transmutation", cost: "action", range: "Touch", duration: "Instantaneous", components: "V, S", classes: "Cleric, Druid", dice: "2d8", type: "healing", perLevel: "1d8" }, text: "Works on planks and people alike." }),
      ]),
      newChapter("Those who read them", [
        newEntry("subclass", { name: "Tidebound", values: { className: "Wizard" }, text: "Wizards whose spellbooks never quite dry.", rows: [
          { level: 3, name: "Wet Ink", text: "Copying a spell takes half the time and gold." }, { level: 6, name: "Breath of the Deep", text: "Breathe water. Once a rest, share it with 1d6 others for an hour." }, { level: 10, name: "Riptide", text: "When you hit with a spell, push the target 10 feet." }] }),
      ]),
    ],
  },
};

const mire: Draft = {
  key: "own:mire", name: "Beasts of the Mire", edition: "2014",
  own: {
    by: "The DM", about: "Best met from a boat.", color: "#4d6b3c", paper: "plain",
    chapters: [
      newChapter("Beasts", [
        newEntry("creature", { name: "Lantern Toad", values: { sort: "Medium beast", challenge: "1/2", ac: 11, hp: "4d8+4", speed: "20 ft, swim 40 ft", str: 14, dex: 12, con: 13, int: 3, wis: 10, cha: 6 }, text: "Its throat glows when it's about to spit.", rows: [{ name: "Spit", text: "+4 to hit, 30 ft, 1d10 acid damage." }] }),
      ]),
      newChapter("Peoples", [
        newEntry("species", { name: "Reedfolk", values: { size: "Small", speed: 30 }, text: "Quiet, thin and hard to count.", rows: [{ name: "Still as Reeds", text: "Hide in any tall grass or shallow water." }] }),
      ]),
    ],
  },
};
export const SAMPLES = [salt, grimoire, mire].map(toBook);
