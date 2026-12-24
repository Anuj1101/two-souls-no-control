import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Match } from "../server/src/combat.ts";
import { Actions } from "../server/src/actions.ts";
import { pos } from "../server/src/physics.ts";
import { defaults } from "../shared/model.ts";

test("solo hit assist requires physically close contact and scores once", () => {
  const m = new Match("Vs CPU", {
    ...defaults,
    solo: true,
    left: "Fist",
    right: "Fist",
    health: 300,
  });
  try {
    const [hero, rival] = m.fighters;
    m.tick = 10;
    const action = hero.combat.sides[0];
    Object.assign(action, { impact: 8, activeEnd: 14, end: 20, name: "jab" });
    const source = hero.hands[0].userData as number;
    const speeds = m.bodies.map(() => new Vector3());
    speeds[source].z = -5;
    m.soloFistContacts(m.bodies.map(pos), speeds);
    assert.equal(rival.hp, 300, "no hit from initial distance");
    const h = pos(hero.chest);
    rival.chest.setTranslation({ x: h.x, y: h.y, z: h.z - 0.85 }, true);
    hero.hands[0].setTranslation({ x: h.x, y: h.y, z: h.z - 0.85 }, true);
    const before = m.bodies.map(pos);
    m.soloFistContacts(before, speeds);
    assert.ok(rival.hp < 300, "actual contact scores");
    const hp = rival.hp;
    m.soloFistContacts(before, speeds);
    assert.equal(rival.hp, hp, "the same strike cannot score twice");
  } finally {
    m.close();
  }
});

test("named solo combos reward confirmed alternating hits and reset on delay", () => {
  const c = new Actions();
  c.confirm(0, 0, "punch");
  c.confirm(1, 10, "punch");
  assert.equal(c.comboName, "ONE-TWO");
  c.confirm(0, 20, "kick");
  assert.equal(c.comboName, "ONE-TWO-KICK");
  c.confirm(1, 80, "punch");
  assert.equal(c.combo, 1);
  assert.equal(c.comboName, "");
});
