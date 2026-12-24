import { impact } from "./impact.ts";
import { Vector3 } from "three";
import type { Weapon } from "../../shared/model.ts";
import { duel } from "./duel.ts";
import { Arena, pos, vel } from "./physics.ts";
import { campaign } from "./campaign.ts";
import { gear, type Frame } from "../../shared/model.ts";
import { bodyMinimum, fighterDistance, idle, spacingMove, stanceRange, strikeRange } from "./spacing.ts";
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
      const distance = fighterDistance(this.fighters[0], bot);
      bot.yaw = Math.atan2(-diff.x, -diff.z);
      if (this.rules.solo && distance > 0.15) {
        const hero = this.fighters[0];
        const angle = Math.atan2(diff.x, diff.z) - hero.yaw;
        hero.yaw += Math.max(
          -0.105,
          Math.min(0.105, Math.atan2(Math.sin(angle), Math.cos(angle))),
        );
      }
      const phase = this.tick % 100;
      const lead = Math.floor(this.tick / 100) % 2;
      const reach = strikeRange(bot.loadout[lead]);
      bot.inputs.forEach((i, k) => {
        i.z = spacingMove(distance, phase < 56 ? reach : stanceRange, 0.85);
        i.punch = distance < reach + 0.15 && phase >= 14 && phase < 38 && k === lead;
        i.kick = distance < 1.25 && phase >= 38 && phase < 45 && k === 1;
        i.recover = !!bot.down;
      });
    }
    for (const f of this.fighters) if (f.hp) {
      // Only neutral solo movement receives footwork assistance. WASD/touch/gamepad
      // movement overrides it immediately; duo retains the original limb controls.
      const [l, r] = f.inputs;
      let footwork: { x: number; z: number } | undefined;
      if (this.rules.solo && f.team === 0 && !l.x && !l.z && !r.x && !r.z &&
          !f.down && !f.held.some(Boolean) && !l.grab && !r.grab && !l.jump && !r.jump) {
        const opponent = this.fighters.filter(v => v !== f && v.hp && !v.down)
          .sort((a,b) => fighterDistance(f,a)-fighterDistance(f,b))[0];
        if (opponent) {
          const dist = fighterDistance(f, opponent);
          const action = f.combat.sides.find(s => s.end > this.tick || s.charging);
          const recovery = action && this.tick >= action.activeEnd && !action.charging;
          const attacking = !recovery && (action || l.punch || r.punch || l.kick || r.kick || l.heavy || r.heavy || ((l.finish || r.finish) && f.combat.superMeter >= 100));
          const lead = l.kick || l.punch || l.heavy ? 0 : 1;
          const reach = strikeRange(f.loadout[lead], action?.kick || l.kick || r.kick);
          const recent = f.combat.sides.some(s => s.id > 0 && this.tick - s.end < 24);
          const opponentClosing = opponent.inputs.some(i => i.z < -0.05 || i.punch || i.kick);
          const target = attacking ? reach : recent || !opponentClosing ? stanceRange : 0.92;
          // Don't chase a distant enemy just because the player released movement.
          if (dist < target - 0.09 || (attacking && dist < stanceRange + 0.18)) {
            const toward = pos(opponent.chest).sub(pos(f.chest));
            toward.y = 0;
            toward.normalize().multiplyScalar(-spacingMove(dist,target,0.65));
            footwork = {x: toward.x * Math.cos(f.yaw) - toward.z * Math.sin(f.yaw), z: toward.x * Math.sin(f.yaw) + toward.z * Math.cos(f.yaw)};
          }
        }
      }
      f.drive(footwork);
    }
    this.separateBodies();
    const speeds = this.bodies.map(vel);
    // Real swept hand contacts assist solo punches only. Avoid losing a valid hit
    // when fast hand/body motion crosses between physics callbacks.
    const before = this.rules.solo ? this.bodies.map(pos) : [];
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
    if (this.rules.solo) this.soloFistContacts(before, speeds);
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
  soloFistContacts(before: Vector3[], speeds: Vector3[]) {
    const hero = this.fighters[0];
    if (!this.rules.solo || !hero || !hero.hp || hero.down) return;
    for (const [side, action] of hero.combat.sides.entries()) {
      if (
        (!action.finish && (action.kick || hero.loadout[side] !== "Fist")) ||
        this.tick < action.impact ||
        this.tick >= action.activeEnd ||
        this.tick < hero.combat.stun
      )
        continue;
      const limb = action.kick ? hero.legs[side] : hero.hands[side],
        source = limb.userData as number;
      const forward = new Vector3(-Math.sin(hero.yaw), 0, -Math.cos(hero.yaw));
      for (const rival of this.fighters.slice(1)) {
        if (!rival.hp || action.seen.has(rival.team)) continue;
        const delta = pos(rival.chest).sub(pos(hero.chest));
        delta.y = 0;
        if (
          delta.length() > ((action.kick ? 1.38 : 1.22) * (hero.scale + rival.scale)) / 2 ||
          delta.dot(forward) < 0.1
        )
          continue;
        let best: { id: number; gap: number } | undefined;
        const targets = action.kick
          ? [rival.pelvis, ...rival.parts.filter(p=>["shin","thigh","foot"].includes(this.shapes[p.userData as number].name))]
          : [rival.chest, rival.pelvis, rival.parts[2]];
        for (const part of targets) {
          const id = part.userData as number,
            size = this.shapes[id].size;
          const a = before[source].clone().sub(before[id]),
            b = pos(limb).sub(pos(part));
          const d = b.clone().sub(a),
            denom = d.lengthSq();
          const q = denom ? Math.max(0, Math.min(1, -a.dot(d) / denom)) : 0;
          // Conservative sphere inside the torso collider + actual fist radius.
          const radius =
            Math.min(...size) / 2 +
            Math.min(...this.shapes[source].size) / 2 +
            0.035;
          const gap = a.addScaledVector(d, q).length() - radius;
          if (gap <= 0 && (!best || gap < best.gap)) best = { id, gap };
        }
        if (best) impact(this, this.last, source, best.id, speeds, 0.55);
        else if (action.finish && this.tick >= action.impact+2 && this.tick < action.impact+8 &&
                 delta.length() <= 1.18*(hero.scale+rival.scale)/2 && delta.dot(forward) > delta.length()*.68) {
          // Cinematic supers use a short, visible impact arc in addition to
          // exact limb collision; it cannot hit behind or from standing range.
          const target = action.kick ? rival.pelvis : rival.chest;
          impact(this,this.last,source,target.userData as number,speeds,0.72);
        }
      }
    }
  }
  /** Horizontal torso spacing, independent of limb contacts or self-collision rules. */
  separateBodies() {
    for (let i = 0; i < this.fighters.length; i++)
      for (let j = i + 1; j < this.fighters.length; j++) {
        const a = this.fighters[i],
          b = this.fighters[j];
        if (!a.hp || !b.hp || a.down || b.down) continue;
        const delta = pos(b.pelvis).sub(pos(a.pelvis));
        if (Math.abs(delta.y) > 0.6) continue;
        delta.y = 0;
        const distance = delta.length(),
          minimum = ((this.mode === "Duo vs Duo" && idle(a) && idle(b) ? 1.42 : bodyMinimum) * (a.scale + b.scale)) / 2;
        if (distance >= minimum) continue;
        const direction =
          distance > 0.001
            ? delta.multiplyScalar(1 / distance)
            : new Vector3(0, 0, 1);
        const closing = vel(a.pelvis).sub(vel(b.pelvis)).dot(direction);
        const impulse = Math.min(
          0.95,
          Math.max(0, (minimum - distance) * (minimum > 1.2 ? 2.4 : 7) + Math.max(0, closing) * 0.28),
        );
        a.pelvis.applyImpulse(direction.clone().multiplyScalar(-impulse), true);
        b.pelvis.applyImpulse(direction.clone().multiplyScalar(impulse), true);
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
