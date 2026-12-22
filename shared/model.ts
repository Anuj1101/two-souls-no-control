export const defaults = {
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
export const modes = ["Training", "Duo vs Duo", "Boss"];
export const blank = () => ({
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
  name: string;
  size: number[];
  team: number;
  side: number;
};
export type Hit = { p: number[]; amount: number; self: boolean };
export type Frame = {
  poses: number[][];
  stats: number[][];
  hits: Hit[];
  time: number;
  result: string;
};
export type Room = {
  code: string;
  mode: string;
  host: number;
  seats: string[];
  ready: boolean[];
  rules: Rules;
  local: boolean;
};
