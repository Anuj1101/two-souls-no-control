import { blank } from "../../shared/model.ts";
import { pos, type Arena } from "./physics.ts";
export function campaign(a: Arena) {
  const [hero, ...bots] = a.fighters,
    L = a.rules.level,
    t = a.tick;
  if (a.rules.solo) {
    const mate = (hero.inputs[1] = blank()),
      left = hero.inputs[0];
    mate.z = left.z;
    mate.x = left.x;
    mate.recover = !!hero.down;
    const range = Math.min(
      ...bots
        .filter((b) => b.hp)
        .map((b) => pos(b.chest).distanceTo(pos(hero.chest))),
    );
    mate.punch = range < 1.7 && t % 60 < 15;
    mate.guard = range < 1.5 && t % 60 > 40;
  }
  for (const b of bots) {
    if (!b.hp) continue;
    const diff = pos(hero.chest).sub(pos(b.chest)),
      dist = diff.length();
    b.yaw = Math.atan2(-diff.x, -diff.z);
    const rage = L === 10 && b.hp < b.maxHp * 0.5;
    const cycle = rage ? 32 : [0, 126, 69, 77, 96, 83, 62, 43, 85, 58, 55][L];
    const phase = (t + (b.team - 1) * 36) % cycle;
    for (const k of [0, 1]) {
      const i = (b.inputs[k] = blank()),
        turn = Math.floor((t + (b.team - 1) * 36) / cycle) % 2 === k;
      i.z = dist > 1.08 ? -(L === 1 ? 0.44 : L === 5 ? 0.6 : 0.85) : 0;
      i.recover = !!b.down;
      if (L === 6) i.x = Math.sin(t * 0.065) * 0.66;
      if (dist > 1.65) continue;
      const hit = phase < 13 && turn;
      i.punch = hit || (L === 2 && !turn && phase >= 20 && phase < 31);
      i.kick = (L === 3 && hit) || (rage && !turn && phase < 9);
      i.grab = L === 4 && turn && phase < 47;
      if (L === 4) i.punch = turn && phase >= 44 && phase < 55;
      i.guard = (L === 5 || L === 10) && phase > cycle * 0.6;
      if (L === 9) {
        const mirror = hero.inputs[1 - k];
        i.punch = mirror.punch || hit;
        i.guard = mirror.guard;
        i.kick = mirror.kick;
        i.grab = mirror.grab;
        i.aim = -mirror.aim;
        i.lift = mirror.lift;
      }
    }
  }
}
