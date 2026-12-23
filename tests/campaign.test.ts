import { test } from "node:test";
import assert from "node:assert/strict";
import { Match } from "../server/src/combat.ts";
import { defaults, weapons, levels } from "../shared/model.ts";

test("equipped hands are stable at rest and the ram needs both inputs", () => {
  for (const left of weapons) {
    const m = new Match("Training", {
      ...defaults,
      left,
      right: left === "Ram" ? "Ram" : "Shield",
    });
    const f = m.fighters[0];
    for (let i = 0; i < 240; i++) m.step();
    assert.equal(f.hp, 100);
    if (left === "Ram") {
      f.inputs[0].punch = true;
      m.step();
      assert.equal(f.energy, 100);
      f.inputs[1].punch = true;
      m.step();
      assert.equal(f.energy, 74);
      assert.deepEqual(f.cooldown, [50, 50]);
    }
    m.close();
  }
});
test("all campaign opponents, solo helper and weapon impacts", () => {
  const contacts = new Set();
  for (let level = 1; level <= levels.length; level++) {
    const m = new Match("Campaign", {
      ...defaults,
      level,
      solo: true,
      left: "Sword",
      right: "Hammer",
    });
    assert.equal(m.fighters.length, level === 8 ? 3 : 2);
    for (let i = 0; i < 800 && !m.result; i++) {
      const l = m.fighters[0].inputs[0];
      l.punch = i > 42;
      l.z = i < 40 ? -1 : 0;
      m.step();
      assert.equal(m.fighters[0].inputs[1].z, 0);
    }
    for (const h of m.hits) if (h.source) contacts.add(h.source);
    if (level === 1) assert.equal(m.stars, 3);
    assert.ok(m.frame().poses.flat().every(Number.isFinite));
    m.close();
  }
  assert.ok(contacts.has("Sword") && contacts.has("Hammer"));
});
test("both twins must fall before a level clears", () => {
  const m = new Match("Campaign", { ...defaults, level: 8 });
  m.fighters[1].hp = 0;
  m.step();
  assert.equal(m.result, "");
  m.fighters[2].hp = 0;
  m.step();
  assert.equal(m.stars, 3);
  m.close();
});
test("solo walks left-right-left with one supporting foot, then stops", () => {
  const m = new Match("Campaign", { ...defaults, solo: true });
  const hero = m.fighters[0];
  for (const b of m.fighters[1].parts) b.setEnabled(false);
  hero.inputs[0].z = -1;
  const order: number[] = [];
  for (let t = 0; t < 100; t++) {
    hero.drive();
    m.world.step(m.queue);
    m.tick++;
    const [left, right] = hero.legs.map((b) => b.translation().y);
    const raised =
      left > 0.16 && right < 0.105 ? 0 : right > 0.16 && left < 0.105 ? 1 : -1;
    if (raised >= 0 && order.at(-1) !== raised) order.push(raised);
  }
  assert.deepEqual(order.slice(0, 4), [0, 1, 0, 1]);
  assert.ok(hero.pelvis.translation().z < 0);
  assert.equal(hero.yaw, 0);
  hero.inputs[0].z = 0;
  for (let t = 0; t < 90; t++) {
    hero.drive();
    m.world.step(m.queue);
    m.tick++;
  }
  assert.equal(hero.strideTick, 0);
  assert.ok(hero.legs.every((b) => b.translation().y < 0.12));
  m.close();
});

test("All 17 loadouts settle without damage, with planted feet and appropriate weapon angles", () => {
  for (const left of weapons)
    for (const right of weapons) {
      if ((left === "Ram") !== (right === "Ram")) continue;
      const m = new Match("Training", { ...defaults, left, right });
      const f = m.fighters[0];
      for (let tick = 0; tick < 240; tick++) m.step();
      const label = left + " / " + right;
      assert.equal(f.hp, f.maxHp, label);
      const chest = f.chest.translation();
      const [a, b] = f.legs.map((foot) => foot.translation());
      assert.ok(
        Math.abs(chest.z - 1.8) < 0.3 &&
          b.x - a.x > 0.36 &&
          Math.abs(a.z - b.z) > 0.1,
        label,
      );
      for (const [i, hand] of f.hands.entries()) {
        const p = hand.translation(),
          w = f.loadout[i];
        const q = hand.rotation();
        const up = 2 * (q.x * q.x + q.z * q.z) - 1;
        const reach = chest.z - p.z;
        assert.ok(p.y > chest.y - 0.18 && reach > 0.2, label);
        if (w === "Fist") assert.ok(p.y > chest.y + 0.14, label);
        if (w === "Sword") assert.ok(up > 0.4 && reach > 0.5, label);
        if (w === "Hammer")
          assert.ok(up > 0.8 && Math.abs(p.x - chest.x) > 0.4, label);
        if (w === "Shield" || w === "Ram")
          assert.ok(Math.abs(up) < 0.35 && reach > 0.5, label);
      }
      m.close();
    }
});
