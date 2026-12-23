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
