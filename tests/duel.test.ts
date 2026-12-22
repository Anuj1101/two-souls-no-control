import { test } from "node:test";
import assert from "node:assert/strict";
import { Match } from "../server/src/combat.ts";
import { defaults } from "../shared/model.ts";
test("each fist independently attacks and damages the CPU", () => {
  for (const side of [0, 1]) {
    const m = new Match("Vs CPU", { ...defaults, solo: true, difficulty: 0 });
    const [hero, bot] = m.fighters;
    hero.inputs[0].punch = side === 0;
    hero.inputs[0].aim = -0.28;
    hero.inputs[0].lift = 0.08;
    m.rightPunch = side === 1;
    m.step();
    assert.ok(hero.cooldown[side] > 0);
    assert.equal(hero.cooldown[1 - side], 0);
    for (let i = 0; i < 550 && !m.result; i++) m.step();
    assert.ok(bot.hp < bot.maxHp);
    m.close();
  }
});
test("CPU closes distance and attacks without player input", () => {
  for (const difficulty of [0, 1, 2]) {
    const m = new Match("Vs CPU", { ...defaults, solo: true, difficulty });
    let punched = false;
    for (let i = 0; i < 600 && !m.result; i++) {
      m.step();
      punched ||= m.fighters[1].inputs.some((i) => i.punch);
    }
    assert.ok(punched);
    assert.ok(m.fighters[0].hp < 100);
    m.close();
  }
});

test("CPU feet alternate with a planted support foot in duels, boss and campaign", () => {
  for (const mode of ["Vs CPU", "Boss", "Campaign"]) {
    for (const difficulty of mode === "Vs CPU" ? [0, 1, 2] : [1]) {
      const m = new Match(mode, { ...defaults, difficulty });
      const bot = m.fighters[1],
        start = bot.chest.translation().z;
      const order: number[] = [];
      let drift = 0,
        samples = 0;
      for (let i = 0; i < 160; i++) {
        const prev = bot.legs.map((b) => b.translation());
        m.step();
        const feet = bot.legs.map((b) => b.translation());
        const swing = feet.findIndex(
          (f, j) => f.y > 0.15 && feet[1 - j].y < 0.115,
        );
        if (swing < 0) continue;
        if (order.at(-1) !== swing) order.push(swing);
        const j = 1 - swing;
        drift += Math.hypot(feet[j].x - prev[j].x, feet[j].z - prev[j].z);
        samples++;
      }
      assert.deepEqual(order.slice(0, 4), [0, 1, 0, 1]);
      assert.ok(
        samples > 20 && drift / samples < 0.012,
        mode + " stance foot drift " + drift / samples,
      );
      assert.ok(bot.chest.translation().z > start + 1);
      m.close();
    }
  }
});
