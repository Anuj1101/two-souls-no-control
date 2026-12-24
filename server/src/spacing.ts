import type { Weapon } from "../../shared/model.ts";
import { pos, type Fighter } from "./physics.ts";

// Distances are horizontal torso-to-torso world units, normalized by fighter size.
// Reach is an advantage, not a hit guarantee: Rapier/swept fist contact is still required.
export const stanceRange = 1.58;
export const bodyMinimum = 0.72;
export const strikeRange = (weapon: Weapon = "Fist", kick = false) =>
  kick ? 1.16 : weapon === "Sword" || weapon === "Hammer" ? 1.28 : weapon === "Ram" ? 1.15 : 1.0;

export function rangeDamage(distance: number, weapon: Weapon = "Fist", kick = false) {
  const ideal = strikeRange(weapon, kick);
  const tooClose = Math.max(0, ideal - 0.14 - distance);
  const tooFar = Math.max(0, distance - ideal - 0.13);
  return Math.max(0.38, 1 - tooClose * 1.65 - tooFar * 1.5);
}
export function fighterDistance(a: Fighter, b: Fighter) {
  const delta = pos(b.chest).sub(pos(a.chest));
  return Math.hypot(delta.x, delta.z) / ((a.scale + b.scale) / 2);
}
export function spacingMove(distance: number, desired: number, speed = 0.7) {
  const error = desired - distance;
  if (Math.abs(error) < 0.09) return 0;
  return Math.sign(error) * Math.min(speed, Math.max(0.32, Math.abs(error) * 2));
}
export function idle(f: Fighter) {
  return !f.held.some(Boolean) && f.inputs.every(i =>
    !i.x && !i.z && !i.punch && !i.kick && !i.grab && !i.heavy && !i.jump
  ) && f.combat.sides.every(s => !s.charging && s.end <= f.a.tick);
}
