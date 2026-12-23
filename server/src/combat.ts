import { impact } from "./impact.ts";
import type { Weapon } from "../../shared/model.ts";
import { duel } from "./duel.ts";
import { Arena, pos, vel } from "./physics.ts";
import { campaign } from "./campaign.ts";
import { gear, type Frame } from "../../shared/model.ts";
export class Match extends Arena {
  stars = 0;
  rightPunch = false;
  last = new Map<string, number>();
  step() {
    if (this.result) return;
    if (this.mode === "Campaign") {
      const { heavy, swap, finish } = this.fighters[0].inputs[1];
      campaign(this);
      if (this.rules.solo)
        Object.assign(this.fighters[0].inputs[1], { heavy, swap, finish });
    }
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
    // Copy transient Rapier events before changing equipment or joints.
    const contacts: {
      ids: number[];
      weapons: (Weapon | undefined)[];
      force: number;
    }[] = [];
    this.queue.drainContactForceEvents((e) => {
      const force = e.totalForceMagnitude() / 60;
      if (force < 0.5) return;
      const handles = [e.collider1(), e.collider2()];
      const ids = handles.map(
        (h) => this.world.getCollider(h).parent()!.userData as number,
      );
      contacts.push({
        ids,
        force,
        weapons: ids.map((id, k) =>
          this.shapes[id].name === "ram" ||
          this.shapes[id].name === "loot" ||
          this.bodies[id].collider(0).handle !== handles[k]
            ? this.shapes[id].weapon
            : undefined,
        ),
      });
    });
    contacts.sort(
      (a, b) =>
        Number(b.weapons.includes("Shield")) -
          Number(a.weapons.includes("Shield")) || b.force - a.force,
    );
    for (const { ids, force, weapons } of contacts)
      for (const k of [0, 1])
        impact(
          this,
          this.last,
          ids[k],
          ids[1 - k],
          speeds,
          force,
          weapons[k],
          weapons[1 - k],
        );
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
      combat: this.fighters.map((f) => f.combat.snapshot(f)),
      drops: this.loot.map((b) => ({
        index: b.userData as number,
        weapon: this.shapes[b.userData as number].weapon!,
        visible: b.isEnabled(),
      })),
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
