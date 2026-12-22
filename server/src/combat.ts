import { duel } from "./duel.ts";
import { Arena, pos, vel } from "./physics.ts";
import { campaign } from "./campaign.ts";
import { gear, type Frame } from "../../shared/model.ts";
export class Match extends Arena {
  stars = 0;
  rightPunch = false;
  last = new Map<number, number>();
  step() {
    if (this.result) return;
    if (this.mode === "Campaign") campaign(this);
    if (this.rules.solo && this.rightPunch) {
      const hand = this.fighters[0].inputs[1];
      hand.punch = true;
      hand.guard = false;
      hand.aim = 0.28;
      hand.lift = 0.08;
    }
    if (this.mode === "Vs CPU") duel(this);
    if (this.mode === "Boss") {
      const bot = this.fighters[1],
        diff = pos(this.fighters[0].chest).sub(pos(bot.chest));
      const distance = diff.length();
      bot.yaw = Math.atan2(-diff.x, -diff.z);
      bot.inputs.forEach((i, k) => {
        i.z = distance > 1 ? -1 : 0;
        i.punch =
          distance < 1.6 &&
          this.tick % 80 < 35 &&
          k === Math.floor(this.tick / 80) % 2;
        i.kick = distance < 1.2 && this.tick % 150 < 12 && k === 1;
        i.recover = !!bot.down;
      });
    }
    for (const f of this.fighters) if (f.hp) f.drive();
    const speeds = this.bodies.map(vel);
    this.world.step(this.queue);
    this.queue.drainContactForceEvents((e) => {
      const impulse = e.totalForceMagnitude() / 60;
      if (impulse < 0.65) return;
      const ids = [e.collider1(), e.collider2()].map(
        (h) => this.world.getCollider(h).parent()!.userData as number,
      );
      const speed = speeds[ids[0]].distanceTo(speeds[ids[1]]);
      for (const [victim, source] of [ids, [ids[1], ids[0]]]) {
        const v = this.shapes[victim],
          s = this.shapes[source],
          f = this.fighters[v.team];
        if (
          !f ||
          !f.hp ||
          v.name === "ram" ||
          this.tick - (this.last.get(v.team) ?? -30) < 17
        )
          continue;
        const self = s.team === v.team,
          env = s.team === -1;
        if (!self && !env && speeds[source].length() < speeds[victim].length())
          continue;
        if (
          env &&
          (!this.rules.environment || v.name === "foot" || v.name === "hand")
        )
          continue;
        if (self && !["hand", "foot", "elbow", "shin", "ram"].includes(s.name))
          continue;
        const limit = env ? 5.8 : self ? 4.6 : 2.2;
        if (speed < limit) continue;
        const guard = f.inputs.some((i) => i.guard);
        const shield = f.inputs.some(
          (i, k) => i.guard && f.loadout[k] === "Shield",
        );
        const sourceWeapon =
          s.name === "ram" ||
          (s.weapon &&
            this.bodies[source].collider(0).handle !==
              [e.collider1(), e.collider2()][ids.indexOf(source)])
            ? s.weapon
            : undefined;
        const power = sourceWeapon ? gear[sourceWeapon].power : 1;
        if (
          v.weapon &&
          v.weapon !== "Fist" &&
          this.bodies[victim].collider(0).handle !==
            [e.collider1(), e.collider2()][ids.indexOf(victim)]
        )
          continue;
        const amount = Math.round(
          Math.min(28, (speed - limit + 1) * Math.sqrt(impulse) * 1.6) *
            (self ? this.rules.self : 1) *
            power *
            (shield ? 0.12 : guard ? 0.3 : 1) *
            (v.name === "head" ? 1.6 : 1),
        );
        if (!amount) continue;
        this.last.set(v.team, this.tick);
        f.hp = Math.max(0, f.hp - amount);
        f.balance = Math.max(0, f.balance - amount * 1.6);
        this.hits.push({
          p: pos(this.bodies[victim]).toArray(),
          amount,
          self,
          source: sourceWeapon,
        });
      }
    });
    this.tick++;
    for (const f of this.fighters) if (pos(f.chest).y < -2) f.hp = 0;
    if (this.mode === "Campaign") {
      const [hero, ...bots] = this.fighters;
      for (const bot of bots)
        if (!bot.hp && bot.chest.isEnabled())
          for (const part of bot.parts) part.setEnabled(false);
      if (!hero.hp) this.result = "Knocked out";
      else if (bots.every((b) => !b.hp)) {
        this.stars =
          1 +
          Number(hero.hp >= hero.maxHp * 0.5) +
          Number(hero.hp >= hero.maxHp * 0.8);
        this.result =
          this.rules.level === 10 ? "Campaign complete" : "Level cleared";
      } else if (this.tick >= this.rules.seconds * 60) this.result = "Time up";
      return;
    }
    if (
      this.fighters.some((f) => !f.hp) ||
      this.tick >= this.rules.seconds * 60
    ) {
      const [a, b] = this.fighters;
      this.result = !b
        ? a.hp
          ? "Training complete"
          : "Knocked out"
        : a.hp === b.hp
          ? "Draw"
          : a.hp > b.hp
            ? this.mode === "Vs CPU"
              ? "You win"
              : "Team A wins"
            : this.mode === "Vs CPU"
              ? "CPU wins"
              : "Team B wins";
    }
  }
  frame(): Frame {
    return {
      stars: this.stars,
      poses: this.bodies.map((b) => {
        const p = b.translation(),
          q = b.rotation();
        return [p.x, p.y, p.z, q.x, q.y, q.z, q.w];
      }),
      stats: this.fighters.map((f) => [
        f.hp,
        f.energy,
        f.balance,
        f.down,
        f.maxHp,
      ]),
      hits: this.hits.splice(0),
      time: this.rules.seconds - this.tick / 60,
      result: this.result,
    };
  }
}
