import { blank } from "../../shared/model.ts";
import { pos, type Arena } from "./physics.ts";
import { fighterDistance, spacingMove, stanceRange, strikeRange } from "./spacing.ts";

// Rotate toward the opponent at a bounded rate, leaving the feet under WASD control.
export function duel(a: Arena) {
  const [player, bot] = a.fighters,
    d = a.rules.difficulty;
  const delta = pos(player.chest).sub(pos(bot.chest));
  const distance = fighterDistance(player, bot);
  if (Math.hypot(delta.x, delta.z) > 0.15) {
    const facing = Math.atan2(delta.x, delta.z);
    const angle = facing - player.yaw;
    player.yaw += Math.max(
      -0.105,
      Math.min(0.105, Math.atan2(Math.sin(angle), Math.cos(angle))),
    );
    bot.yaw = Math.atan2(-delta.x, -delta.z);
  }
  let ai = brains.get(a);
  if (!ai) {
    ai = {
      start: -500,
      next: 0,
      move: "wait",
      lead: 0,
      aim: 0,
      last: "",
      repeat: 0,
      ids: [0, 0],
      threat: -500,
    };
    brains.set(a, ai);
  }
  const t = a.tick,
    profile = a.rules.profile;
  const aggressive = profile === "Aggressive",
    defensive = profile === "Defensive",
    tactical = profile === "Tactical";
  const incoming = player.combat.sides.some(
    (s) => s.charging || s.activeEnd > t,
  );
  player.combat.sides.forEach((s, k) => {
    if (s.id !== ai.ids[k]) {
      ai.ids[k] = s.id;
      ai.repeat = ai.last === s.name ? Math.min(4, ai.repeat + 1) : 0;
      ai.last = s.name;
      ai.threat = t;
    }
  });
  const p = pos(bot.chest),
    edge = Math.max(Math.abs(p.x), Math.abs(p.z)) > 6.5;
  const danger = incoming && t - ai.threat >= [19, 10, 5][d];
  const vulnerable =
    player.down ||
    player.combat.exhausted ||
    player.combat.stun > t ||
    player.combat.sides.some((s) => s.end > t && s.activeEnd < t);
  const ram = bot.loadout[0] === "Ram";
  if (t >= ai.next && distance < 1.9 && !bot.down && (ai.start < 0 || distance >= 1.38 || t >= ai.next + 24)) {
    const counter =
      danger || ai.repeat > 1 ? (defensive ? 6 : 2) * (1 + d + ai.repeat) : 0;
    const choices: [string, number][] = [
      ["jab", aggressive ? 9 : 5],
      ["kick", distance > 1.1 ? 5 : 2],
      ["low", 2],
      ["sweep", distance < 1.2 ? 2 : 0],
      ["grab", distance < 1.14 ? (tactical ? 7 : 3) : 0],
      ["charge", vulnerable ? 4 + d * 3 : 0],
      ["guard", counter],
      ["dodge", edge ? 0 : counter * 0.65],
      ["rest", bot.energy < 28 ? 20 : defensive ? 2 : 0],
    ];
    let n = Math.random() * choices.reduce((sum, [, w]) => sum + w, 0);
    const move = choices.find(([, w]) => (n -= w) < 0)?.[0] ?? "jab";
    ai.move = bot.held.some(Boolean)
      ? "grab"
      : ram || ai.start < 0
        ? "jab"
        : move;
    ai.lead = 1 - ai.lead;
    ai.aim = (Math.random() - 0.5) * [0.72, 0.42, 0.18][d];
    ai.start = t + [16, 8, 3][d];
    ai.next =
      ai.start +
      (ai.move === "charge" || ai.move === "grab" ? 74 : [76, 57, 43][d]) +
      Math.floor(Math.random() * 20) +
      (defensive ? 9 : aggressive ? -6 : 0);
  }
  const offensive = ["jab", "kick", "low", "sweep", "grab", "charge"].includes(ai.move);
  const reach = strikeRange(bot.loadout[ai.lead], ["kick", "low", "sweep"].includes(ai.move));
  // Wait to launch until the approach reaches contact range; never launch a punch
  // from the waiting stance. Rebase the decision clock rather than losing the press.
  if (offensive && t === ai.start && distance > reach + 0.14) {
    ai.start++;
    ai.next++;
  }
  const age = t - ai.start;
  const committed = offensive && age >= 0 && age < (ai.move === "charge" ? 47 : ai.move === "grab" ? 43 : 22);
  const approaching = offensive && age < 0;
  const desired = approaching || committed ? reach : stanceRange;
  const movement = spacingMove(distance, desired, [0.62, 0.8, 0.95][d]);
  for (const k of [0, 1]) {
    const i = (bot.inputs[k] = blank());
    i.recover = !!bot.down;
    if (bot.down) continue;
    i.z = movement;
    if (edge) {
      i.x =
        Math.sign(-p.x * Math.cos(bot.yaw) + p.z * Math.sin(bot.yaw)) * 0.65;
      i.z =
        Math.sign(-p.x * Math.sin(bot.yaw) - p.z * Math.cos(bot.yaw)) * 0.65;
    }
    if (bot.loadout[k] === "Fist" && t % 16 === 0) {
      i.swap = a.loot.some(
        (b) => b.isEnabled() && pos(b).distanceTo(pos(bot.pelvis)) < 1.6,
      );
      if (
        !i.swap &&
        a.shapes.some(
          (s, j) =>
            s.name === "crate" &&
            pos(a.bodies[j]).distanceTo(pos(bot.hands[k])) < 0.55,
        )
      )
        i.grab = true;
    }
    if (bot.held[k]) {
      i.grab = true;
      i.punch = true;
      continue;
    }
    if (age < 0) continue;
    if (ai.move === "guard" && age < 24) i.guard = true;
    if (ai.move === "dodge" && age < 9) {
      i.x = age === 0 || age >= 4 ? (ai.lead ? 1 : -1) : 0;
      i.z = 0;
    }
    if (k !== ai.lead && !ram) continue;
    i.aim = (k ? 0.28 : -0.28) + ai.aim;
    i.lift = 0.08;
    if (ai.move === "grab" && age < 41) i.grab = true;
    if (ai.move === "charge" && age < 29) i.heavy = true;
    if (age >= 6) continue;
    if (ai.move === "jab") i.punch = true;
    if (["low", "sweep", "kick"].includes(ai.move)) {
      i.kick = true;
      i.x = 0;
      i.z = ai.move === "sweep" ? 0.6 : 0;
      if (ai.move === "low") i.lift = -0.6;
    }
  }
}
const brains = new WeakMap<
  Arena,
  {
    start: number;
    next: number;
    move: string;
    lead: number;
    aim: number;
    last: string;
    repeat: number;
    ids: number[];
    threat: number;
  }
>();
