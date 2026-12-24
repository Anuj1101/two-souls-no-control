import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 as V } from "three";
import {
  Actions,
  phase,
  tune,
  moveName,
  styles,
} from "../server/src/actions.ts";
import { impact, blockSide, bodyZone } from "../server/src/impact.ts";
import { Match } from "../server/src/combat.ts";
import { pos } from "../server/src/physics.ts";
import { defaults, blank, type Weapon } from "../shared/model.ts";

function game(left: Weapon = "Fist", right: Weapon = "Fist") {
  const m = new Match("Duo vs Duo", { ...defaults, left, right, health: 300 });
  const [a, b] = m.fighters;
  const times = (n: number) => {
    while (n-- > 0) m.step();
  };
  const hit = (i = 0, weapon?: Weapon, target = b.chest, armor?: Weapon) => {
    const speeds = m.bodies.map(() => new V());
    const source = a.hands[i].userData as number;
    speeds[source].z = -7;
    impact(
      m,
      m.last,
      source,
      target.userData as number,
      speeds,
      4,
      weapon,
      armor,
    );
  };
  return { m, a, b, times, hit };
}
test("ATK-03/05 two arms score once each per active instance", () => {
  const { m, a, b, hit, times } = game();
  a.inputs.forEach((i) => (i.punch = true));
  times(1);
  const s = a.combat.sides[0];
  assert.equal(phase(s, 0), "wind-up");
  hit();
  assert.equal(b.hp, 300);
  times(8);
  assert.equal(phase(s, m.tick), "active");
  hit();
  const hp = b.hp;
  hit();
  assert.equal(b.hp, hp);
  hit(1);
  assert.ok(b.hp < hp);
  times(12);
  assert.equal(phase(s, m.tick), "recovery");
  const prev = b.hp;
  hit();
  assert.equal(b.hp, prev);
  times(20);
  hit();
  assert.ok(b.hp < prev);
  assert.equal(s.id, 2);
  m.close();
});
test("ATK-01/06 and WPN-01 directional moves and equipment", () => {
  const i = blank();
  assert.deepEqual(
    [
      moveName(i, "Fist"),
      moveName({ ...i, aim: 0.6 }, "Fist"),
      moveName({ ...i, lift: 0.8 }, "Fist"),
      moveName({ ...i, heavy: true }, "Fist"),
    ],
    ["jab", "hook", "uppercut", "heavy"],
  );
  assert.deepEqual(
    [{}, { jump: true }, { z: 1 }, { lift: -1 }, { x: 1 }].map((p) =>
      moveName({ ...i, ...p, kick: true }, "Fist"),
    ),
    ["front kick", "flying", "sweep", "low kick", "side kick"],
  );
  for (const [w, n] of Object.entries({
    Sword: "slash",
    Hammer: "smash",
    Shield: "bash",
    Ram: "ram",
  }))
    assert.equal(moveName(i, w as Weapon), n);
});
test("ATK-02 combo timing, alternating souls, sync and cap", () => {
  const c = new Actions();
  assert.equal(c.confirm(0, 0), 1);
  assert.equal(c.confirm(1, 36), 1.1);
  assert.equal(c.sync, 8);
  assert.equal(c.confirm(1, 73), 1);
  for (let i = 74; i < 104; i++) c.confirm(i % 2, i);
  assert.equal(c.confirm(0, 104), 1.4);
  assert.equal(c.sync, 100);
  c.addSync(-150);
  assert.equal(c.sync, 0);
});
test("ATK-04 charged release, extra cost and vulnerability", () => {
  const { m, a, b, hit, times } = game();
  a.inputs[0].heavy = true;
  b.inputs[0].heavy = true;
  times(25);
  assert.equal(phase(a.combat.sides[0], m.tick), "charge");
  a.inputs[0].heavy = false;
  times(15);
  assert.ok(a.energy < 85);
  assert.ok(a.combat.sides[0].strength > 0.5);
  // Test charged damage at an actual melee distance instead of the three-unit spawn gap.
  const shift = pos(a.chest).add(new V(0, 0, -1)).sub(pos(b.chest));
  for (const part of b.parts) part.setTranslation(pos(part).add(shift), true);
  hit();
  assert.ok(b.hp < 284);
  m.close();
});
test("DEF-01/02/03 timed guard, shield contact, front and rear coverage", () => {
  const { m, a, b, times, hit } = game("Sword", "Shield");
  b.inputs[1].guard = true;
  a.inputs[0].punch = true;
  times(8);
  const p = pos(b.chest);
  assert.equal(
    blockSide(b, p.clone().add(new V(-0.4, 0, 1)), pos(b.hands[1]), -1),
    1,
  );
  assert.equal(
    blockSide(b, p.clone().add(new V(0.4, 0, 1)), pos(b.hands[1]), -1),
    -1,
  );
  assert.equal(blockSide(b, p.clone().add(new V(0, 0, -1)), p, 1), -1);
  assert.ok(b.energy < 100);
  hit(0, "Sword", b.hands[1], "Shield");
  assert.equal(b.hp, 300);
  assert.ok(b.energy < 94);
  assert.ok(a.combat.stun > 0);
  assert.equal(a.loadout[0], "Fist");
  assert.equal(m.hits.at(-1)?.effect, "PARRY");
  m.close();
});
test("DEF-05 hammer breaks late guard and DMG-03 limits stun", () => {
  const { m, a, b, hit, times } = game("Hammer", "Shield");
  b.inputs[1].guard = true;
  times(14);
  a.inputs[0].punch = true;
  times(15);
  hit(0, "Hammer", b.hands[1], "Shield");
  assert.equal(m.hits.at(-1)?.effect, "BREAK");
  assert.equal(b.combat.sides[1].guard, false);
  const c = new Actions();
  c.stagger(0, 200);
  c.stagger(12, 200);
  assert.equal(c.stun, 18);
  c.stagger(70, 10);
  assert.equal(c.stun, 80);
  m.close();
});
test("STM-01/02/03 reserve isolation, action drain and exhaustion hysteresis", () => {
  const { m, a, times } = game();
  const c = a.combat;
  assert.ok(c.spend(0, 80));
  assert.equal(c.spend(0, 1), false);
  assert.equal(c.reserve[1], 20);
  c.spend(1, 12);
  times(1);
  assert.ok(c.exhausted);
  times(39);
  assert.ok(c.exhausted);
  times(40);
  assert.ok(!c.exhausted);
  a.inputs[0].guard = true;
  const old = a.energy;
  times(12);
  assert.ok(a.energy < old);
  a.inputs[0].guard = false;
  a.inputs[1].punch = true;
  times(2);
  const energy = a.energy;
  times(8);
  assert.equal(a.energy, energy);
  m.close();
});
test("STM-04 and DMG-06 one recovery per press plus cooldown, roll, team and defensive recovery", () => {
  for (const [x, guard, both, label] of [
    [1, false, false, "roll"],
    [0, true, false, "defensive"],
    [0, false, true, "team recovery"],
    [0, false, false, "quick rise"],
  ] as const) {
    const { m, a, times } = game();
    a.down = 70;
    Object.assign(a.inputs[0], { recover: true, x, guard });
    a.inputs[1].recover = both;
    times(1);
    assert.equal(a.combat.recovery, label);
    assert.equal(a.energy, 90);
    times(95);
    assert.equal(a.combat.nextRecovery, 90);
    assert.equal(a.down, 0);
    m.close();
  }
});
test("DEF-04 double tap costs stamina and cannot chain instantly", () => {
  const { m, a, times } = game();
  for (const x of [1, 0, 1, 0, 1]) {
    a.inputs[0].x = x;
    times(1);
  }
  assert.equal(a.combat.nextDodge, 2 + tune.dodgeDelay);
  assert.ok(a.energy < 90);
  m.close();
});
test("SYN-01/02/03/04 shared finisher, intentions and styles", () => {
  const { m, a, times } = game();
  a.combat.sync = 95;
  a.inputs.forEach((c) => (c.finish = true));
  times(1);
  assert.ok(a.combat.sides.every((v) => v.finish));
  assert.equal(a.combat.sync, 15);
  assert.match(m.frame().combat![0].intent[1], /finisher wind-up/);
  assert.equal(styles.length, 6);
  assert.ok(
    styles[3].power > styles[1].power && styles[3].speed < styles[1].speed,
  );
  m.close();
});
test("WPN-02/03 physical drop, theft, throwing and repeated re-equip", () => {
  const { m, a, b, times } = game("Sword");
  assert.ok(a.drop(0, false));
  assert.equal(a.hands[0].numColliders(), 1);
  const item = m.loot.find((v) => v.isEnabled())!;
  item.setTranslation(pos(b.hands[1]), true);
  b.inputs[1].swap = true;
  times(1);
  assert.equal(b.loadout[1], "Sword");
  assert.equal(b.hands[1].numColliders(), 2);
  assert.ok(!item.isEnabled());
  assert.equal(m.frame().combat![1].weapons[1], "Sword");
  b.inputs[1].swap = false;
  times(1);
  b.inputs[1].swap = true;
  b.inputs[1].punch = true;
  times(1);
  assert.equal(b.loadout[1], "Fist");
  assert.ok(item.isEnabled());
  assert.ok(item.linvel().z > 5);
  m.close();
});
test("DMG-01/02/04/05 zones, intentional and ambient damage", () => {
  const { m, a, b, times, hit } = game();
  assert.deepEqual(
    ["head", "torso", "hips", "arm", "shin", "foot"].map((s) => bodyZone(s, 0)),
    ["head", "chest", "stomach", "arms", "legs", "feet"],
  );
  hit();
  assert.equal(m.hits.at(-1)?.kind, "accident");
  const damage = m.hits.at(-1)!.amount;
  a.inputs[0].punch = true;
  times(8);
  hit();
  assert.equal(m.hits.at(-1)?.kind, "attack");
  assert.ok(m.hits.at(-1)!.amount > damage);
  const speeds = m.bodies.map(() => new V());
  speeds[b.chest.userData as number].y = -9;
  impact(m, m.last, 0, b.chest.userData as number, speeds, 4);
  assert.equal(m.hits.at(-1)?.kind, "environment");
  m.close();
});

test("WPN-04 grip pressure, arm lock, escape, pushing and disarm", () => {
  for (const escape of [true, false]) {
    const { m, a, b } = game("Fist", "Sword");
    const arm = b.hands[1];
    arm.setTranslation(pos(a.hands[0]).add(new V(0, 0, -0.34)), true);
    a.inputs[0].grab = true;
    a.inputs[0].z = -1;
    a.drive();
    assert.equal(a.held[0]?.body2().handle, arm.handle);
    assert.ok(
      b.combat.sides[1].locked > 0 && a.energy < 100 && arm.linvel().z < 0,
    );
    if (escape) {
      b.inputs[1].recover = true;
      b.inputs[1].grab = true;
    } else {
      a.combat.sides[0].grip = 12;
      a.inputs[0].swap = true;
    }
    a.drive();
    assert.ok(!a.held[0]);
    assert.equal(b.loadout[1], escape ? "Sword" : "Fist");
    assert.ok(a.combat.sides[0].locked > 0);
    m.close();
  }
});
test("STM-05 off-center weight and conflict affect balance and sync", () => {
  const { m, a, times } = game("Hammer");
  times(20);
  a.balance = 65;
  a.chest.setTranslation(pos(a.chest).add(new V(0.8, 0, 0)), true);
  a.combat.sync = 50;
  a.inputs[0].x = 1;
  a.inputs[1].x = -1;
  a.drive();
  assert.ok(a.balance < 62 && a.combat.sync < 50);
  m.close();
});
test("DMG-04 self-hit scales by target, power and impact velocity", () => {
  const measure = (part: number, w: Weapon, speed: number) => {
    const { m, a } = game(w);
    const speeds = m.bodies.map(() => new V());
    const src = a.hands[0].userData as number;
    speeds[src].x = speed;
    impact(m, m.last, src, a.parts[part].userData as number, speeds, 4, w);
    const dmg = 300 - a.hp;
    m.close();
    return dmg;
  };
  assert.ok(measure(2, "Hammer", 9) > measure(1, "Hammer", 9));
  assert.ok(measure(1, "Hammer", 9) > measure(1, "Fist", 9));
  assert.ok(measure(1, "Sword", 9) > measure(1, "Sword", 5));
});
test("SYN-02 coordinated flying kicks and protected strikes", () => {
  const { m, a, times } = game();
  for (const i of a.inputs) {
    i.jump = true;
    i.kick = true;
  }
  times(1);
  assert.ok(a.combat.sides.every((s) => s.name === "flying" && s.coordinated));
  m.close();
  const g = game();
  g.a.inputs[0].guard = true;
  g.a.inputs[1].punch = true;
  g.times(8);
  g.hit(1);
  assert.equal(g.m.hits.at(-1)?.effect, "COVER");
  g.m.close();
});
test("SYN-04 style tradeoffs affect stamina, timing and damage", () => {
  const measure = (id: number) => {
    const { m, a, times, hit, b } = game();
    a.combat.picks = [id, id];
    a.inputs[0].punch = true;
    a.inputs[1].guard = true;
    times(8);
    hit();
    const result = {
      hp: b.hp,
      cost: 100 - a.energy,
      end: a.combat.sides[0].end,
    };
    m.close();
    return result;
  };
  assert.ok(measure(3).hp < measure(1).hp);
  assert.ok(measure(0).end < measure(3).end);
  assert.ok(measure(2).cost < measure(0).cost);
});
test("Thrown sword hits once even with arena hazards off", () => {
  const { m, a, b } = game("Sword");
  m.rules.environment = false;
  assert.ok(a.drop(0, true));
  const id = m.loot.find((v) => v.isEnabled())!.userData as number;
  const speeds = m.bodies.map(() => new V());
  speeds[id].z = 12;
  for (let i = 0; i < 2; i++)
    impact(m, m.last, id, b.chest.userData as number, speeds, 10, "Sword");
  assert.equal(m.hits.length, 1);
  assert.equal(m.hits[0].kind, "attack");
  assert.ok(b.hp < 300);
  m.close();
});
test("No empty sync, automatic finish or held-input stamina deadlock", () => {
  const { a, m, times } = game();
  a.inputs.forEach((i) => (i.punch = true));
  times(480);
  assert.equal(a.combat.sync, 0);
  assert.ok(a.combat.summary.attempts > 10);
  assert.equal(a.combat.summary.hits, 0);
  m.close();
  const g = game();
  g.a.combat.shared = 0;
  g.a.combat.reserve = [0, 20];
  g.a.inputs[0].punch = true;
  g.times(60);
  assert.ok(g.a.combat.summary.attempts > 0);
  g.m.close();
});
test("Both fresh finisher votes within 183ms authorize one strike and a miss refunds half", () => {
  const { m, a, times } = game();
  a.combat.sync = 80;
  a.inputs[0].finish = true;
  times(11);
  assert.equal(a.combat.sync, 80);
  a.inputs[1].finish = true;
  times(1);
  assert.ok(a.combat.sides.every((s) => s.finish));
  assert.equal(a.combat.sync, 0);
  times(25);
  assert.equal(a.combat.sync, 40);
  times(80);
  assert.equal(a.combat.summary.attempts, 2);
  m.close();
});
test("Exhaustion at equality and split reserves, lower walking regen", () => {
  for (const n of [5, 7]) {
    const { m, a, times } = game();
    a.combat.shared = 0;
    a.combat.reserve = [n, n];
    times(1);
    assert.ok(a.combat.exhausted);
    m.close();
  }
  const measure = (z: number) => {
    const { m, a, times } = game();
    a.combat.shared = 10;
    a.inputs[0].z = z;
    times(10);
    const v = a.energy;
    m.close();
    return v;
  };
  assert.ok(measure(0) > measure(-1));
});
test("Guard cancels early at a cost, completed whiff breaks the chain", () => {
  const { m, a, times } = game();
  a.inputs[0].punch = true;
  times(1);
  const old = a.energy;
  a.inputs[0].guard = true;
  times(1);
  assert.ok(a.energy <= old - tune.cancelCost && a.combat.sides[0].guard);
  a.combat.confirm(0, m.tick);
  a.inputs[1].punch = true;
  times(22);
  assert.equal(a.combat.combo, 0);
  m.close();
});
test("Shield intercepts a thrown weapon and records one block", () => {
  const { m, a, b } = game("Sword", "Shield");
  a.drop(0, true);
  b.inputs[1].guard = true;
  m.step();
  const id = m.loot.find((v) => v.isEnabled())!.userData as number;
  m.bodies[id].setTranslation(pos(b.chest).add(new V(0, 0, 0.4)), true);
  const speeds = m.bodies.map(() => new V());
  speeds[id].z = -12;
  impact(
    m,
    m.last,
    id,
    b.hands[1].userData as number,
    speeds,
    10,
    "Sword",
    "Shield",
  );
  assert.equal(b.combat.summary.blocks, 1);
  assert.ok(b.hp >= 298);
  m.close();
});
test("Hard CPU leaves room to respond in the opening four seconds", () => {
  const m = new Match("Vs CPU", { ...defaults, solo: true, difficulty: 2 });
  m.fighters[1].combat.picks = [5, 5];
  for (let t = 0; t < 240; t++) m.step();
  assert.ok(m.fighters[0].hp > 30);
  m.close();
});
