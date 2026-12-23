import { Vector3 } from "three";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Match } from "../server/src/combat.ts";
import { pos } from "../server/src/physics.ts";
import { defaults } from "../shared/model.ts";
test("standing, left punch, leg conflict, recovery, stamina", () => {
  const a = new Match(),
    f = a.fighters[0];
  const run = (n: number) => {
    while (n--) a.step();
  };
  run(300);
  assert.equal(f.hp, 100);
  assert.ok(pos(f.chest).y > 1.4);
  const before = f.hands.map(pos);
  f.inputs[0].punch = true;
  run(6);
  assert.ok(
    pos(f.hands[0]).distanceTo(before[0]) >
      pos(f.hands[1]).distanceTo(before[1]),
  );
  assert.ok(f.energy < 100);
  f.inputs[0].punch = false;
  f.inputs[0].x = -1;
  f.inputs[1].x = 1;
  run(45);
  assert.ok(f.down);
  for (const i of f.inputs) {
    i.x = 0;
    i.recover = true;
  }
  run(140);
  assert.ok(pos(f.chest).y > 1.3);
  assert.equal(f.down, 0);
  a.close();
});
test("self hits and multiplier", () => {
  for (const self of [1, 0]) {
    const a = new Match("Training", { ...defaults, self, environment: false }),
      f = a.fighters[0];
    for (let t = 0; t < 540; t++) {
      for (const i of f.inputs) {
        i.z = t >= 180 && t < 235 ? -1 : 0;
        i.punch = t > 235;
        i.lift = 0.9;
        i.aim = i === f.inputs[0] ? -0.85 : 0.85;
      }
      a.step();
    }
    assert.equal(
      a.hits.some((h) => h.self),
      !!self,
    );
    a.close();
  }
});
test("opponent damage and match end", () => {
  for (const mode of ["Duo vs Duo", "Boss"]) {
    const a = new Match(mode),
      f = a.fighters[0];
    for (let t = 0; t < 900 && !a.result; t++) {
      for (const i of f.inputs) {
        i.z = t < 55 ? -1 : 0;
        i.punch = t > 55;
      }
      a.step();
    }
    assert.ok(a.hits.some((h) => !h.self));
    assert.ok(a.fighters.some((f) => f.hp < 100));
    a.close();
  }
});
test("jump, guard, kick, grab a loose crate and throw", () => {
  const a = new Match(),
    f = a.fighters[0],
    l = f.inputs[0];
  const run = (n: number) => {
    while (n--) a.step();
  };
  run(30);
  l.jump = true;
  run(15);
  l.jump = false;
  assert.ok(pos(f.chest).y > 1.8);
  assert.equal(f.hp, 100);
  run(80);
  l.guard = true;
  run(40);
  assert.ok(pos(f.hands[0]).y > 1.1);
  l.guard = false;
  l.kick = true;
  run(15);
  assert.ok(pos(f.legs[0]).y > 0.2);
  l.kick = false;
  run(80);
  const box = a.bodies[a.shapes.findIndex((s) => s.name === "crate")];
  const p = pos(f.hands[0]);
  p.z -= 0.52;
  box.setTranslation(p, true);
  l.grab = true;
  run(1);
  assert.equal(f.held[0]?.body2().handle, box.handle);
  l.punch = true;
  run(3);
  assert.ok(f.held[0]);
  run(1);
  assert.equal(f.held[0], null);
  assert.ok(box.linvel().z < 0);
  a.close();
});
test("stress both bodies with simultaneous commands, checking all anchors", () => {
  const a = new Match("Duo vs Duo", {
    ...defaults,
    health: 300,
    self: 0,
    environment: false,
    assist: 0.6,
  });
  let peak = 0;
  for (let t = 0; t < 1200; t++) {
    for (const f of a.fighters)
      for (const [i, k] of f.inputs.entries()) {
        k.z = t % 160 < 70 ? -1 : 1;
        k.x = Math.sin(t / 15 + i * 3);
        k.punch = t % 90 < 25;
        k.grab = t % 90 > 55;
        k.jump = t % 150 < 2;
        k.kick = t % 110 < 30;
        k.recover = t % 90 > 60;
      }
    a.step();
    a.world.forEachRigidBody((b) => {
      assert.ok(Number.isFinite(pos(b).y));
    });
    a.world.impulseJoints.forEach((j) => {
      const a1 = j.body1(),
        a2 = j.body2();
      const p1 = pos(a1).add(
        new Vector3().copy(j.anchor1()).applyQuaternion(a1.rotation()),
      );
      const p2 = pos(a2).add(
        new Vector3().copy(j.anchor2()).applyQuaternion(a2.rotation()),
      );
      peak = Math.max(peak, p1.distanceTo(p2));
    });
  }
  assert.ok(peak < 0.25, "anchor separation " + peak);
  a.close();
});
