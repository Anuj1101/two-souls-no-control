import type { Weapon } from "./model.ts";

// Absolute pitches in fighter space. A pitch of pi/2 points straight ahead.
// Spread is mirrored on the right, keeping dual weapons clear of the head.
const guards = {
  Fist: {
    width: 0.28,
    height: 0.26,
    reach: 0.42,
    name: "Boxing guard",
    arm: 0.72,
    elbow: 2.72,
    wrist: 2.53,
    spread: 0.05,
    tuck: 0.34,
    lean: 0.09,
    bend: 0.14,
  },
  Sword: {
    width: 0.38,
    height: 0.04,
    reach: 0.64,
    name: "High point",
    arm: 0.66,
    elbow: 1.98,
    wrist: 2.35,
    spread: 0.16,
    tuck: 0.17,
    lean: 0.06,
    bend: 0.12,
  },
  Hammer: {
    width: 0.57,
    height: 0.19,
    reach: 0.34,
    name: "Shoulder guard",
    arm: 0.27,
    elbow: 2.49,
    wrist: 3.04,
    spread: 0.42,
    tuck: 0.08,
    lean: 0.12,
    bend: 0.21,
  },
  Shield: {
    width: 0.26,
    height: 0.12,
    reach: 0.69,
    name: "Forward cover",
    arm: 1.05,
    elbow: 2.31,
    wrist: 1.57,
    spread: 0.02,
    tuck: 0.38,
    lean: 0.13,
    bend: 0.18,
  },
  Ram: {
    width: 0.44,
    height: -0.04,
    reach: 0.62,
    name: "Braced charge",
    arm: 0.68,
    elbow: 1.97,
    wrist: 1.57,
    spread: 0,
    tuck: 0,
    lean: 0.17,
    bend: 0.24,
  },
};
export function stance(weapon: Weapon, other: Weapon, side: number) {
  const g = guards[weapon];
  const lead =
    (weapon === "Shield" && other !== "Shield") ||
    (other !== "Shield" && weapon !== "Hammer" && side < 0);
  const offset = weapon === "Fist" ? (lead ? 0.19 : -0.14) : 0;
  return {
    ...g,
    reach: g.reach + offset * 0.65,
    arm: g.arm + offset,
    elbow: g.elbow - offset * 0.55,
    spread: g.spread * side,
    tuck: -g.tuck * side,
  };
}
