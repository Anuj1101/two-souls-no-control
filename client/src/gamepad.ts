import { blank, type Input } from "../../shared/model";
export type PadState = {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
  mapping: string;
  connected: boolean;
  index: number;
};
export const down = (p: PadState | undefined, n: number) =>
  !!p?.buttons[n] && (p.buttons[n].pressed || p.buttons[n].value > 0.55);
export function axis(n: number | undefined) {
  return Number.isFinite(n) && Math.abs(n!) > 0.18
    ? Math.sign(n!) * Math.min(1, (Math.abs(n!) - 0.18) / 0.82)
    : 0;
}
export function standardPads(list: readonly (PadState | null)[]) {
  return list
    .filter(
      (p): p is PadState => !!p && p.connected && p.mapping === "standard",
    )
    .sort((a, b) => a.index - b.index);
}
function one(p: PadState | undefined): Input {
  const out = blank();
  if (!p) return out;
  return {
    ...out,
    x: axis(p.axes[0]),
    z: axis(p.axes[1]),
    aim: axis(p.axes[2]),
    lift: -axis(p.axes[3]),
    punch: down(p, 0),
    kick: down(p, 1),
    grab: down(p, 2),
    jump: down(p, 3),
    guard: down(p, 4),
    recover: down(p, 5),
    heavy: down(p, 6),
    finish: down(p, 7),
    swap: down(p, 13),
  };
}
export function controllerCommands(
  pads: PadState[],
  local: boolean,
  solo: boolean,
): [Input, Input | undefined] {
  const p = pads[0];
  const first = one(p);
  if (!local) return [first, undefined];
  if (!solo) return [first, one(pads[1])];
  const other = blank();
  if (!p) return [first, other];
  first.grab = down(p, 10);
  first.finish = down(p, 12);
  first.punch = down(p, 0);
  first.swap = down(p, 13);
  other.punch = down(p, 2);
  other.heavy = down(p, 7);
  other.swap = down(p, 15);
  other.finish = first.finish;
  other.grab = down(p, 11);
  other.aim = first.aim;
  other.lift = first.lift;
  return [first, other];
}
export function mergeController(target: Input, controller: Input | undefined) {
  if (!controller) return;
  for (const k of Object.keys(target) as (keyof Input)[]) {
    if (typeof target[k] === "boolean")
      Object.assign(target, { [k]: Boolean(target[k] || controller[k]) });
    else if (controller[k] !== 0) Object.assign(target, { [k]: controller[k] });
  }
}
