import { expect, test } from "bun:test";
import { guessDice, readAurora } from "./aurora";
import { OFFERS, fromOpen5e, merge, type Entries } from "./books";

const wrap = (body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<elements><info><name>Test</name></info>${body}</elements>`;
const read = (body: string) => readAurora([{ name: "test.xml", text: wrap(body) }]);

const SPELL = `<element name="Ember Lash" type="Spell" source="Ash &amp; Cinder" id="ID_SPELL_EMBER">
  <supports>Wizard, Blood Hunter, ID_INTERNAL_X</supports>
  <description><p>Make a ranged spell attack. On a hit it takes 2d6 <b>fire</b> damage.</p><ul><li>It glows.</li><li>It hums.</li></ul>
  <p><b><i>At Higher Levels.</i></b> The damage increases by 1d6 for each slot level above 1st.</p></description>
  <setters><set name="level">1</set><set name="school">evocation</set><set name="time">1 bonus action</set><set name="duration">1 minute</set><set name="range">60 feet</set>
  <set name="hasVerbalComponent">true</set><set name="hasMaterialComponent">true</set><set name="materialComponent">a coal</set><set name="isConcentration">true</set><set name="isRitual">false</set></setters></element>`;

test("an Aurora spell becomes a sheet's", () => {
  const { books, failed } = read(SPELL);
  expect(failed).toEqual([]);
  expect(books.get("Ash & Cinder")!.spells).toEqual([{
    name: "Ember Lash", level: 1, school: "Evocation", cost: "bonus", range: "60 ft", concentration: true, attack: true, dice: "2d6", type: "fire", perLevel: "1d6", classes: ["Wizard", "Blood Hunter"],
    text: "Duration: 1 minute. Components: V, M (a coal).\n\nMake a ranged spell attack. On a hit it takes 2d6 fire damage.\n• It glows.\n• It hums.\n\nAt Higher Levels. The damage increases by 1d6 for each slot level above 1st.",
  }]);
});

test("Aurora weapons, gear and feats each go in their own list", () => {
  const b = read(`
    <element name="Hookblade" type="Weapon" source="Mine"><supports>ID_INTERNAL_WEAPON_CATEGORY_MARTIAL_MELEE, ID_INTERNAL_WEAPON_PROPERTY_FINESSE, ID_INTERNAL_WEAPON_PROPERTY_THROWN</supports><description/><setters><set name="range">20/60</set><set name="damage" type="slashing">1d6</set></setters></element>
    <element name="Snare" type="Weapon" source="Mine"><description><div element="RULE"/></description><setters><set name="category">Weapons</set></setters></element>
    <element name="Ring of Ash" type="Magic Item" source="Mine"><description><p>Warm.</p></description><setters><set name="type">Ring</set><set name="rarity">Rare</set><set name="attunement">true</set></setters></element>
    <element name="Sooty" type="Feat" source="Mine"><prerequisite>Level 4</prerequisite><description><p>You're sooty.</p></description></element>
    <element name="Rule" type="Weapon Property" id="RULE"><description><p>It holds them.</p></description></element>`).books.get("Mine")!;
  expect(b.weapons).toEqual([{ name: "Hookblade", dice: "1d6", type: "slashing", simple: false, range: "5 ft or 20/60 ft", ranged: false, properties: ["Finesse", "Thrown"], text: "Finesse, Thrown" }]);
  expect(b.gear).toEqual([{ name: "Snare", kind: "Weapons", text: "It holds them." }, { name: "Ring of Ash", kind: "Magic item", text: "Ring. Rare. Needs attunement.\n\nWarm." }]);
  expect(b.feats).toEqual([{ name: "Sooty", kind: "", text: "Needs: Level 4.\nYou're sooty." }]);
});

test("a file that can't be read doesn't stop the others", () => {
  const { books, failed } = readAurora([
    { name: "a.xml", text: "<elements><element></elements>" }, { name: "b.index", text: "<index><files/></index>" },
    { name: "c.xml", text: "hello" }, { name: "d.xml", text: wrap(SPELL) },
  ]);
  expect(failed.map((f) => f.file)).toEqual(["a.xml", "b.index", "c.xml"]);
  expect(failed[1].why).toContain("index");
  expect(books.size).toBe(1);
});

test("elements that stand for each other don't go round forever", () => {
  const loop = (id: string, to: string) => `<element name="${id}" type="Feat" source="S" id="${id}"><description><p>${id}</p><div element="${to}"/></description></element>`;
  expect(read(loop("A", "B") + loop("B", "A")).books.get("S")!.feats.length).toBe(2);
});

test("only dice a spell rolls when cast are guessed", () => {
  const of = (text: string) => Object.values(guessDice(text)).join("|");
  expect(of("A creature takes 8d6 fire damage.")).toBe("8d6|fire|");
  expect(of("It regains a number of hit points equal to 1d8 + your spellcasting ability modifier. At Higher Levels. The healing increases by 1d8 for each slot level above 1st.")).toBe("1d8|healing|1d8");
  expect(of("You deal an extra 1d6 necrotic damage to the target.")).toBe("||");
  expect(of("You can speak with birds.")).toBe("||");
});

test("adding a book again brings it up to date", () => {
  const feats = (...texts: [string, string][]): Entries => ({ spells: [], weapons: [], gear: [], feats: texts.map(([name, text]) => ({ name, kind: "", text })) });
  expect(merge(feats(["B", "old"], ["C", "c"]), feats(["B", "new"], ["A", "a"])).feats.map((f) => f.name + f.text)).toEqual(["Aa", "Bnew", "Cc"]);
});

test("an Open5e answer becomes a book", () => {
  const b = fromOpen5e(OFFERS.find((o) => o.id === "vom")!, { magicitems: [{ name: "Ash Cloak", desc: "It *smokes*.", category: { name: "Wondrous Item" }, rarity: { name: "Rare" }, requires_attunement: true, attunement_detail: null }] });
  expect([b.key, b.edition, b.licence, b.gear]).toEqual(["open5e:vom", "2014", "OGL 1.0a", [{ name: "Ash Cloak", kind: "Magic item", text: "Wondrous Item. Rare. Needs attunement.\n\nIt smokes." }]]);
});

test("Open5e's leftovers of HTML, Markdown and mixed dice are tidied", () => {
  const spell = (damage_roll: string, desc: string) => fromOpen5e(OFFERS[1], { spells: [{ name: "Ash", level: 1, casting_time: "action", range_text: "60 feet", duration: "1 minute", desc, damage_roll, damage_types: ["fire"], casting_options: [], classes: [], school: { name: "Evocation" } }] }).spells[0];
  expect(["4d8 + 4d8", "2d8+1d4", "d", "2d6+3"].map((d) => spell(d, "").dice)).toEqual(["8d8", "", "", "2d6+3"]);
  expect(spell("", "<h3>Actions</h3><p>**Bite.*** It bites.</p> See below. | d6 | Result |").text.split("\n\n").slice(1).join("\n")).toBe("Actions\nBite. It bites.\n See below. · d6 · Result");
});
