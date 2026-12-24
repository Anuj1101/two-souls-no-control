// Shared physical and visual arena dimensions, in world units.
export const ARENA_SIZE = 22;
export const ARENA_HALF = ARENA_SIZE / 2;
// Campaign encounter geometry remains tuned to the original size.
export const bossScale = (mode: string, level: number, team: number) =>
  team > 0 && (mode === "Boss" || (mode === "Campaign" && level === 10))
    ? 1.25
    : 1;
export const arenaSize = (mode: string) =>
  mode === "Campaign" ? 16 : ARENA_SIZE;
export const defaults = {
  profile: "Balanced",
  level: 1,
  difficulty: 1,
  solo: false,
  left: "Fist" as Weapon,
  right: "Fist" as Weapon,
  health: 100,
  gravity: 10,
  assist: 1,
  self: 1,
  collision: true,
  environment: true,
  regen: 15,
  seconds: 180,
};
export type Rules = typeof defaults;
export const limits = {
  health: [20, 300],
  gravity: [3, 18],
  assist: [0, 1.5],
  self: [0, 4],
  regen: [0, 40],
  seconds: [10, 600],
};
export const modes = ["Training", "Duo vs Duo", "Boss", "Campaign", "Vs CPU"];
export const blank = () => ({
  finish: false,
  heavy: false,
  swap: false,
  x: 0,
  z: 0,
  aim: 0,
  lift: 0,
  punch: false,
  kick: false,
  grab: false,
  jump: false,
  guard: false,
  recover: false,
});
export type Input = ReturnType<typeof blank>;
export type Shape = {
  weapon?: Weapon;
  name: string;
  size: number[];
  team: number;
  side: number;
};
export type Hit = {
  kind?: "attack" | "accident" | "environment";
  zone?: string;
  effect?: string;
  super?: number;
  p: number[];
  amount: number;
  source?: Weapon;
  self: boolean;
};
export type Frame = {
  combat?: {
    summary: {
      attempts: number;
      hits: number;
      dealt: number;
      self: number;
      blocks: number;
      parries: number;
      best: number;
    };
    charge: number[];
    dodge: number;
    recover: number;
    balanceHint: string;
    votes: boolean[];
    shared: number;
    reserve: number[];
    sync: number;
    superMeter?: number;
    superActive?: number;
    superName?: string;
    combo: number;
    comboName?: string;
    exhausted: boolean;
    intent: string[];
    weapons: Weapon[];
    stun: number;
  }[];
  drops?: { index: number; weapon: Weapon; visible: boolean }[];
  stars: number;
  poses: number[][];
  stats: number[][];
  hits: Hit[];
  time: number;
  result: string;
};
export type Room = {
  swaps?: number[];
  paused?: boolean;
  fillAI?: boolean;
  queue?: boolean;
  expires?: number[];
  picks: number[];
  code: string;
  mode: string;
  host: number;
  seats: string[];
  ready: boolean[];
  rules: Rules;
  local: boolean;
};
export const levels = [
  "Rookie",
  "Boxer",
  "Kicker",
  "Wrestler",
  "Tank",
  "Ninja",
  "Berserker",
  "Twins",
  "Mirror",
  "Soul Crusher",
];
export const weapons = ["Fist", "Sword", "Hammer", "Shield", "Ram"] as const;
export type Weapon = (typeof weapons)[number];
export const gear = {
  Ram: { cost: 13, delay: 44, power: 2.4 },
  Fist: { cost: 9, delay: 26, power: 1 },
  Sword: { cost: 12, delay: 29, power: 1.4 },
  Hammer: { cost: 19, delay: 46, power: 2 },
  Shield: { cost: 8, delay: 32, power: 0.65 },
};

export const profiles = ["Balanced", "Aggressive", "Defensive", "Tactical"];
export const styles = [
  { power: 1, speed: 3, guard: 1.18 }, // Volt
  { power: 0.92, speed: 2, guard: 1 }, // Lynx
  { power: 0.94, speed: 0, guard: 0.68 }, // Atlas
  { power: 1.13, speed: -3, guard: 1 }, // Brim
  { power: 0.96, speed: 0, guard: 1 }, // Orbit
  { power: 0.97, speed: 0, guard: 1.04 }, // Frost
];
