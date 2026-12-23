export const defaults = {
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
  p: number[];
  amount: number;
  source?: Weapon;
  self: boolean;
};
export type Frame = {
  combat?: {
    shared: number;
    reserve: number[];
    sync: number;
    combo: number;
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
