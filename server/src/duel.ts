import { blank } from "../../shared/model.ts";
import { pos, type Arena } from "./physics.ts";

// Rotate toward the opponent at a bounded rate, leaving the feet under WASD control.
export function duel(a: Arena) {
  const [player, bot] = a.fighters,
    d = a.rules.difficulty;
  const delta = pos(player.chest).sub(pos(bot.chest));
  const distance = delta.length();
  if (Math.hypot(delta.x, delta.z) > 0.15) {
    const facing = Math.atan2(delta.x, delta.z);
    const angle = facing - player.yaw;
    player.yaw += Math.max(
      -0.105,
      Math.min(0.105, Math.atan2(Math.sin(angle), Math.cos(angle))),
    );
    bot.yaw = Math.atan2(-delta.x, -delta.z);
  }
  const period = [94, 65, 46][d],
    phase = a.tick % period;
  const lead = Math.floor(a.tick / period) % 2;
  const ram = bot.loadout[0] === "Ram";
  const incoming = player.inputs.some((i) => i.punch || i.kick);
  for (const k of [0, 1]) {
    const i = (bot.inputs[k] = blank());
    i.recover = !!bot.down;
    if (bot.down) continue;
    if (distance > 1.12) i.z = -[0.4, 0.62, 0.8][d];
    if (distance < 0.76 && phase > 25) i.z = 0.45;
    if (distance > 1.55) continue;
    if (d === 2 && phase > 30) i.x = lead === 0 ? 0.38 : -0.38;
    i.guard = d > 0 && incoming && phase > period * 0.72;
    i.punch =
      (phase < 12 && (k === lead || ram)) ||
      (!ram && d === 2 && k !== lead && phase >= 17 && phase < 27);
    i.aim = k === 0 ? -0.28 : 0.28;
    i.lift = 0.08;
  }
}
