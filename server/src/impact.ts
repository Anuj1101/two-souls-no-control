import { Vector3 as V } from "three";
import { gear, type Weapon } from "../../shared/model.ts";
import { phase, tune } from "./actions.ts";
import { pos, type Fighter, type Arena } from "./physics.ts";
export function blockSide(f: Fighter, origin: V, point: V, shield: number) {
  const rel = origin.clone().sub(pos(f.chest)),
    front = new V(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
  if (rel.dot(front) < -0.08) return -1;
  const lateral = rel.x * Math.cos(f.yaw) - rel.z * Math.sin(f.yaw);
  return f.combat.sides.findIndex((a, i) => {
    if (!a.guard || f.a.tick < f.combat.stun) return false;
    if (i === shield) return true;
    const hand = pos(f.hands[i]);
    return (
      (i ? lateral >= -0.06 : lateral <= 0.06) &&
      hand.distanceTo(point) < (f.loadout[i] === "Shield" ? 0.98 : 0.78) &&
      hand.sub(pos(f.chest)).dot(front) > -0.05
    );
  });
}
export function bodyZone(name: string, y: number) {
  if (name === "head") return "head";
  if (name === "hips" || (name === "torso" && y < -0.1)) return "stomach";
  if (name === "torso") return "chest";
  if (name === "foot") return "feet";
  if (["thigh", "shin"].includes(name)) return "legs";
  return "arms";
}
export function impact(
  a: Arena,
  last: Map<string, number>,
  source: number,
  victim: number,
  speeds: V[],
  force: number,
  weapon?: Weapon,
  armor?: Weapon,
) {
  const s = a.shapes[source],
    v = a.shapes[victim],
    f = a.fighters[v.team],
    actor = a.fighters[s.team],
    t = a.tick;
  if (!f || !f.hp || v.name === "ram" || (armor && armor !== "Shield")) return;
  const flight = a.throws.get(source);
  const thrown = flight && t < flight.until ? flight : undefined;
  if (thrown?.hit.has(v.team)) return;
  const self = (thrown?.owner ?? s.team) === v.team,
    env = s.team === -1,
    leg = ["foot", "shin"].includes(s.name),
    hand = ["hand", "elbow", "ram"].includes(s.name);
  const i = s.side === 1 ? 1 : 0,
    j = v.side === 1 ? 1 : 0;
  const state = actor?.combat.sides[i];
  const intentional =
    !self &&
    !!state &&
    phase(state, t) === "active" &&
    (state.kick ? leg : hand) &&
    !state.seen.has(v.team);
  if (
    state &&
    phase(state, t) === "active" &&
    (state.kick ? leg : hand) &&
    state.seen.has(v.team)
  )
    return;
  if (self && !thrown && !leg && !hand) return;
  if (
    env &&
    !thrown &&
    (!a.rules.environment ||
      (s.name !== "loot" && ["foot", "hand"].includes(v.name)))
  )
    return;
  if (
    !intentional &&
    !self &&
    !env &&
    speeds[source].length() < speeds[victim].length()
  )
    return;
  if (
    !intentional &&
    !self &&
    !env &&
    state &&
    (hand || leg) &&
    phase(state, t) !== "idle"
  )
    return;
  const speed = speeds[source].distanceTo(speeds[victim]);
  const limit = thrown ? 3 : intentional ? 0.65 : self ? 4.6 : env ? 5.8 : 4;
  const key = v.team + "/" + (env ? "world" : source);
  if (
    speed < limit ||
    force < 0.5 ||
    (!intentional &&
      !thrown &&
      t - (last.get(key) ?? -100) < tune.accidentDelay)
  )
    return;
  const target = pos(a.bodies[victim]),
    origin = pos(a.bodies[source]);
  const zone = bodyZone(v.name, origin.y - target.y);
  const defense = f.combat,
    attacker = actor?.combat;
  const block = intentional
    ? blockSide(f, origin, target, armor === "Shield" ? j : -1)
    : -1;
  const power = weapon ? gear[weapon].power : 1;
  const severity = Math.min(
    18,
    (speed - limit) * tune.velocity + Math.sqrt(force) * tune.force,
  );
  let damage =
    (intentional
      ? tune.base + severity * 0.55
      : severity * (self ? 0.67 : 0.58)) * power;
  let effect = "";
  if (intentional) {
    state.seen.add(v.team);
    const heavy = state.heavy || weapon === "Hammer" || state.finish;
    if (block >= 0) {
      const g = defense.sides[block];
      const perfect =
        t - g.guardAt < tune.parryTicks + (defense.picks[block] === 5 ? 2 : 0);
      const paid = defense.spend(block, tune.guardHit * (heavy ? 2 : 1));
      if (perfect && paid) {
        attacker.stagger(t, 15);
        state.end = t + 22;
        defense.addSync(10);
        if (weapon) actor.drop(i, false);
        a.hits.push({
          p: target.toArray(),
          amount: 0,
          self: false,
          effect: "PARRY",
          kind: "attack",
          zone,
        });
        return;
      }
      if (!paid || heavy || weapon === "Shield") {
        g.guard = false;
        g.locked = t + 16;
        effect = "BREAK";
        damage *= 0.78;
      } else {
        damage *= f.loadout[block] === "Shield" ? 0.12 : 0.3;
        effect = "BLOCK";
      }
    }
    const bonus =
      state.repeated && attacker.lastSide === i ? 0.8 : attacker.confirm(i, t);
    damage *=
      bonus *
      attacker.style(i).power *
      (state.heavy ? tune.heavy + state.strength * 0.5 : 1);
    if (state.finish) {
      damage *= 1.65;
      effect = "FINISH";
    } else if (state.coordinated) {
      damage *= 1.16;
      effect = effect || "SYNC";
    } else if (attacker.sides[1 - i].guard) {
      damage *= 1.08;
      effect = effect || "COVER";
    }
    if (state.name === "flying") damage *= state.coordinated ? 1.42 : 1.27;
    if (state.name === "sweep" || state.name === "low kick")
      f.balance = Math.max(0, f.balance - 17);
    if (
      effect !== "BLOCK" &&
      (damage >= 19 || weapon === "Shield" || state.name === "uppercut")
    ) {
      defense.stagger(t, damage * 0.54);
      f.chest.applyImpulse(
        new V(
          -Math.sin(actor.yaw) * 6,
          state.name === "uppercut" ? 9 : 1,
          -Math.cos(actor.yaw) * 6,
        ),
        true,
      );
    }
    if (effect !== "BLOCK" && zone === "arms" && damage >= 23) f.drop(j, false);
  }
  if (zone === "head" && intentional && !effect && damage >= 13)
    defense.stagger(t, 9);
  if (defense.sides.some((s) => s.charging)) damage *= 1.3;
  if (defense.recoverUntil > t && defense.recovery === "defensive")
    damage *= 0.62;
  const amount = Math.round(
    Math.min(
      58,
      damage *
        {
          head: 1.55,
          chest: 1,
          stomach: 1.09,
          arms: 0.75,
          legs: 0.88,
          feet: 0.63,
        }[zone],
    ) * (self ? a.rules.self : 1),
  );
  if (amount <= 0) return;
  if (thrown) thrown.hit.add(v.team);
  else if (!intentional) last.set(key, t);
  if (zone === "stomach")
    defense.shared = Math.max(0, defense.shared - amount * 0.45);
  if (zone === "arms" && amount > 10)
    defense.sides[j].locked = Math.max(defense.sides[j].locked, t + 5);
  if (zone === "feet") defense.nextDodge = Math.max(defense.nextDodge, t + 20);
  if (self) defense.addSync(-5);
  f.hp = Math.max(0, f.hp - amount);
  f.balance = Math.max(
    0,
    f.balance - amount * (zone === "legs" ? 2 : zone === "chest" ? 1.25 : 1),
  );
  a.hits.push({
    p: target.toArray(),
    amount,
    self,
    source: weapon,
    kind: intentional || thrown ? "attack" : env ? "environment" : "accident",
    zone,
    effect,
  });
}
