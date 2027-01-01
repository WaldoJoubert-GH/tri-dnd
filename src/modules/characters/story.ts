// Who a character is: what they're like, the people they know, their secrets, and the pages of
// their journal. The Roleplay tab and the Journal show it.

import type { Character, Page, Person, Secret, Story } from "./types";

export const blankStory = (): Story => ({
  intro: "",
  trait: "",
  ideal: "",
  bond: "",
  flaw: "",
  voice: "",
  habits: "",
  lines: [],
  people: [],
  secrets: [],
  pages: [],
});

/** From -2 to 2. */
export const FEELINGS: [value: string, label: string][] = [
  ["2", "Devoted"],
  ["1", "Friendly"],
  ["0", "Neutral"],
  ["-1", "Wary"],
  ["-2", "Hostile"],
];
export const feeling = (n: number) => FEELINGS.find(([v]) => v === String(n))?.[1] ?? "Neutral";

export const CORE: [key: "trait" | "ideal" | "bond" | "flaw", label: string, ask: string][] = [
  ["trait", "Trait", "What do people notice about you?"],
  ["ideal", "Ideal", "What do you believe in?"],
  ["bond", "Bond", "Who or what matters most to you?"],
  ["flaw", "Flaw", "What gets you into trouble?"],
];

export const READERS: [value: Page["see"], label: string][] = [
  ["me", "Only me"],
  ["dm", "Me and my DM"],
  ["party", "Everyone"],
];

/** Questions that get a backstory going. */
export const QUESTIONS = [
  "What is the kindest thing a stranger ever did for you?",
  "What did you want to be before all this?",
  "Who would you not want to meet on the road, and why?",
  "What do you own that you would never sell?",
  "What do people always get wrong about you?",
  "Who taught you what you're best at?",
  "When did you last lie to someone you like?",
  "What did home smell of?",
  "What did you leave behind, and who noticed you were gone?",
  "What is the worst thing you've done for a good reason?",
  "What are you afraid will happen if you stop travelling?",
  "Whose voice do you hear when you're about to make a mistake?",
];

/** Questions to answer in character, in the middle of a scene. */
export const MOMENTS = [
  "What in this place would you look at first?",
  "Who here would you trust with a secret?",
  "What does this place smell of, and what does it remind you of?",
  "What are you pretending not to be worried about?",
  "Which of your companions did something lately that you admired?",
  "What would you order if someone else were paying?",
  "What would your family say if they could see you now?",
  "What would make you walk away from this?",
  "Who here reminds you of someone?",
  "What are your hands doing while you listen?",
];

// ---- reading

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const feel = (v: unknown) => (typeof v === "number" ? Math.min(2, Math.max(-2, Math.trunc(v) || 0)) : 0);
/** The entries of a list that have an id of their own. */
function entries(v: unknown) {
  const seen = new Set<unknown>();
  return (Array.isArray(v) ? v : []).filter((e): e is Record<string, unknown> & { id: string } => isObject(e) && typeof e.id === "string" && !seen.has(e.id) && !!seen.add(e.id));
}

/** Whatever of a saved story can be used. Sheets from before there were stories have none. */
export function readStory(raw: unknown): Story {
  const s = isObject(raw) ? raw : {};
  const people: Person[] = entries(s.people).map((p) => ({ id: p.id, name: str(p.name), role: str(p.role), mine: feel(p.mine), theirs: feel(p.theirs), note: str(p.note) }));
  return {
    intro: str(s.intro),
    trait: str(s.trait),
    ideal: str(s.ideal),
    bond: str(s.bond),
    flaw: str(s.flaw),
    voice: str(s.voice),
    habits: str(s.habits),
    lines: entries(s.lines).map((l) => ({ id: l.id, text: str(l.text) })),
    people,
    secrets: entries(s.secrets).map((x) => ({ id: x.id, text: str(x.text), knownBy: people.map((p) => p.id).filter((id) => Array.isArray(x.knownBy) && x.knownBy.includes(id)) })),
    pages: entries(s.pages).map((p) => ({
      id: p.id,
      kind: p.kind === "diary" ? "diary" : "story",
      title: str(p.title),
      when: str(p.when),
      // Private unless it clearly says otherwise.
      see: p.see === "party" || p.see === "dm" ? p.see : "me",
      text: str(p.text),
    })),
  };
}

// ---- people and secrets

/** First words that aren't someone's own name. */
const TITLES = new Set("the old young lady lord sir dame king queen prince princess captain brother sister father mother master mistress doctor uncle aunt saint".split(" "));
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The people a text names, in full or by first name. */
export function named(people: Person[], text: string) {
  return people.filter((p) => {
    const name = p.name.trim();
    const first = name.split(/\s+/)[0];
    const names = [name, first.length > 2 && !TITLES.has(first.toLowerCase()) ? first : ""].filter(Boolean);
    return names.length > 0 && new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(escape).join("|")})(?![\\p{L}\\p{N}])`, "u").test(text);
  });
}

export const unknownTo = (secrets: Secret[], person: string) => secrets.filter((s) => !s.knownBy.includes(person));

/** Adds or replaces a person, and what they know: the ids of secrets. */
export function putPerson(s: Story, person: Person, knows: string[]) {
  const i = s.people.findIndex((p) => p.id === person.id);
  if (i < 0) s.people.push(person);
  else s.people[i] = person;
  for (const x of s.secrets) x.knownBy = [...x.knownBy.filter((id) => id !== person.id), ...(knows.includes(x.id) ? [person.id] : [])];
}

export function removePerson(s: Story, id: string) {
  s.people = s.people.filter((p) => p.id !== id);
  for (const x of s.secrets) x.knownBy = x.knownBy.filter((k) => k !== id);
}

// ---- pages

/** "Session 5" after "Session 4". */
export function nextSession(pages: Page[]) {
  const last = Math.max(0, ...pages.filter((p) => p.kind === "diary").map((p) => Number(/^\s*session\s+(\d{1,6})/i.exec(p.when)?.[1] ?? 0)));
  return `Session ${last + 1}`;
}

/** The page before (-1) or after (1) this one, among those of its kind. */
export function neighbour(pages: Page[], id: string, by: 1 | -1): Page | undefined {
  const own = pages.find((p) => p.id === id);
  const kind = pages.filter((p) => p.kind === own?.kind);
  return kind[kind.findIndex((p) => p.id === id) + by];
}

/** Swaps a page with its neighbour. */
export function movePage(s: Story, id: string, by: 1 | -1) {
  const other = neighbour(s.pages, id, by);
  if (!other) return;
  s.pages = s.pages.map((p) => (p.id === id ? other : p.id === other.id ? s.pages.find((x) => x.id === id)! : p));
}

// ---- sharing

export type Audience = "party" | "dm";
const canRead = (p: Page, who: Audience) => p.see === "party" || (who === "dm" && p.see === "dm");
const written = (p: Page) => Boolean(p.title.trim() || p.text.trim());

/** How many written pages sharing with them leaves out. */
export const withheld = (s: Story, who: Audience) => s.pages.filter((p) => written(p) && !canRead(p, who)).length;

/** The story as text for the party, or for the DM with the people and secrets too. */
export function shareText(c: Pick<Character, "name" | "story">, who: Audience) {
  const s = c.story;
  const parts = [c.name, s.intro.trim()];
  if (who === "dm") parts.push(CORE.filter(([k]) => s[k].trim()).map(([k, label]) => `${label}: ${s[k].trim()}`).join("\n"));
  for (const p of s.pages) if (written(p) && canRead(p, who)) parts.push(`${p.title.trim() || "Untitled"}${p.when.trim() ? ` (${p.when.trim()})` : ""}\n${p.text.trim()}`);
  if (who === "dm") {
    const name = (id: string) => s.people.find((p) => p.id === id)?.name;
    if (s.people.length) parts.push(`People\n${s.people.map((p) => `- ${[p.name, p.role].filter(Boolean).join(", ")}. I feel: ${feeling(p.mine)}. They seem: ${feeling(p.theirs)}.${p.note.trim() ? ` ${p.note.trim()}` : ""}`).join("\n")}`);
    if (s.secrets.length) parts.push(`Secrets, and who knows them\n${s.secrets.map((x) => `- ${x.text} (${x.knownBy.map(name).filter(Boolean).join(", ") || "nobody"})`).join("\n")}`);
  }
  return parts.filter(Boolean).join("\n\n");
}
