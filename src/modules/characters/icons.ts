// Which icon stands for what on a sheet, so the same thing looks the same everywhere.

import ArrowDownToLine from "lucide-solid/icons/arrow-down-to-line";
import Ban from "lucide-solid/icons/ban";
import BatteryMedium from "lucide-solid/icons/battery-medium";
import BicepsFlexed from "lucide-solid/icons/biceps-flexed";
import BowArrow from "lucide-solid/icons/bow-arrow";
import Brain from "lucide-solid/icons/brain";
import Church from "lucide-solid/icons/church";
import CircleDashed from "lucide-solid/icons/circle-dashed";
import CirclePlay from "lucide-solid/icons/circle-play";
import CirclePlus from "lucide-solid/icons/circle-plus";
import Crown from "lucide-solid/icons/crown";
import Drama from "lucide-solid/icons/drama";
import Droplets from "lucide-solid/icons/droplets";
import Dumbbell from "lucide-solid/icons/dumbbell";
import EarOff from "lucide-solid/icons/ear-off";
import Eye from "lucide-solid/icons/eye";
import EyeOff from "lucide-solid/icons/eye-off";
import Flame from "lucide-solid/icons/flame";
import FlaskConical from "lucide-solid/icons/flask-conical";
import Ghost from "lucide-solid/icons/ghost";
import Hammer from "lucide-solid/icons/hammer";
import Hand from "lucide-solid/icons/hand";
import HandGrab from "lucide-solid/icons/hand-grab";
import Handshake from "lucide-solid/icons/handshake";
import HatGlasses from "lucide-solid/icons/hat-glasses";
import HeartHandshake from "lucide-solid/icons/heart-handshake";
import HeartPlus from "lucide-solid/icons/heart-plus";
import HeartPulse from "lucide-solid/icons/heart-pulse";
import Landmark from "lucide-solid/icons/landmark";
import Languages from "lucide-solid/icons/languages";
import Leaf from "lucide-solid/icons/leaf";
import Lightbulb from "lucide-solid/icons/lightbulb";
import Link from "lucide-solid/icons/link";
import Megaphone from "lucide-solid/icons/megaphone";
import MoonStar from "lucide-solid/icons/moon-star";
import Mountain from "lucide-solid/icons/mountain";
import Orbit from "lucide-solid/icons/orbit";
import Package from "lucide-solid/icons/package";
import PawPrint from "lucide-solid/icons/paw-print";
import Reply from "lucide-solid/icons/reply";
import Scale from "lucide-solid/icons/scale";
import ScanFace from "lucide-solid/icons/scan-face";
import Search from "lucide-solid/icons/search";
import Shield from "lucide-solid/icons/shield";
import ShieldCheck from "lucide-solid/icons/shield-check";
import ShieldHalf from "lucide-solid/icons/shield-half";
import ShieldX from "lucide-solid/icons/shield-x";
import Skull from "lucide-solid/icons/skull";
import Snowflake from "lucide-solid/icons/snowflake";
import Sparkles from "lucide-solid/icons/sparkles";
import Star from "lucide-solid/icons/star";
import Stethoscope from "lucide-solid/icons/stethoscope";
import Sun from "lucide-solid/icons/sun";
import Sword from "lucide-solid/icons/sword";
import Swords from "lucide-solid/icons/swords";
import TentTree from "lucide-solid/icons/tent-tree";
import Timer from "lucide-solid/icons/timer";
import VenetianMask from "lucide-solid/icons/venetian-mask";
import Volume2 from "lucide-solid/icons/volume-2";
import WandSparkles from "lucide-solid/icons/wand-sparkles";
import Wind from "lucide-solid/icons/wind";
import Zap from "lucide-solid/icons/zap";
import ZapOff from "lucide-solid/icons/zap-off";
import type { Icon } from "../../shared/ui/icon";
import type { Ability, Character, EntryList } from "./types";

export const ABILITY_ICON: Record<Ability, Icon> = {
  str: BicepsFlexed,
  dex: Wind,
  con: HeartPulse,
  int: Brain,
  wis: Lightbulb,
  cha: Crown,
};

export const SKILL_ICON: Record<string, Icon> = {
  Acrobatics: Scale,
  "Animal Handling": PawPrint,
  Arcana: WandSparkles,
  Athletics: Dumbbell,
  Deception: VenetianMask,
  History: Landmark,
  Insight: ScanFace,
  Intimidation: Megaphone,
  Investigation: Search,
  Medicine: Stethoscope,
  Nature: Leaf,
  Perception: Eye,
  Performance: Drama,
  Persuasion: Handshake,
  Religion: Church,
  "Sleight of Hand": Hand,
  Stealth: HatGlasses,
  Survival: TentTree,
};

/** A condition someone typed in themselves isn't here. */
export const CONDITION_ICON: Record<string, Icon> = {
  Blinded: EyeOff,
  Charmed: HeartHandshake,
  Deafened: EarOff,
  Frightened: Ghost,
  Grappled: HandGrab,
  Incapacitated: Ban,
  Invisible: CircleDashed,
  Paralyzed: ZapOff,
  Petrified: Mountain,
  Poisoned: FlaskConical,
  Prone: ArrowDownToLine,
  Restrained: Link,
  Stunned: Orbit,
  Unconscious: MoonStar,
};

/** Casting times, by the values in COSTS. */
export const COST_ICON: Record<string, Icon> = {
  action: CirclePlay,
  bonus: CirclePlus,
  reaction: Reply,
  other: Timer,
};

export const LIST_ICON: Record<EntryList, Icon> = {
  attacks: Swords,
  spells: WandSparkles,
  resources: BatteryMedium,
  features: Star,
  items: Package,
};

export const TRAINING_ICON: Record<keyof Character["training"], Icon> = {
  armor: Shield,
  weapons: Sword,
  tools: Hammer,
  languages: Languages,
};

const DAMAGE: Record<string, Icon> = {
  acid: Droplets,
  bludgeoning: Hammer,
  cold: Snowflake,
  fire: Flame,
  force: Sparkles,
  healing: HeartPlus,
  lightning: Zap,
  necrotic: Skull,
  piercing: BowArrow,
  poison: FlaskConical,
  psychic: Brain,
  radiant: Sun,
  slashing: Sword,
  thunder: Volume2,
};

/** Damage types are typed by hand, so this looks for a known one in the text. */
export const damageIcon = (type: string, otherwise: Icon) => DAMAGE[type.toLowerCase().match(/[a-z]+/g)?.find((w) => Object.hasOwn(DAMAGE, w)) ?? ""] ?? otherwise;

/** Defenses are free text too. */
export const defenseIcon = (text: string) => (/immun/i.test(text) ? ShieldCheck : /vulnerab/i.test(text) ? ShieldX : ShieldHalf);
