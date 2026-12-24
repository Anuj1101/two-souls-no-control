import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Match } from "../server/src/combat.ts";
import { impact } from "../server/src/impact.ts";
import { pos } from "../server/src/physics.ts";
import { fighterDistance, rangeDamage, spacingMove, stanceRange, strikeRange } from "../server/src/spacing.ts";
import { defaults } from "../shared/model.ts";

test("sweet spot rewards precise melee distance and longer weapons have longer reach", () => {
  const ideal = strikeRange();
  assert.equal(rangeDamage(ideal), 1);
  assert.ok(rangeDamage(0.6) < 0.75);
  assert.ok(rangeDamage(1.55) < 0.75);
  assert.equal(rangeDamage(strikeRange("Sword"), "Sword"), 1);
  assert.ok(spacingMove(1.05, stanceRange) > 0);
  assert.ok(spacingMove(stanceRange, ideal) < 0);
  assert.equal(spacingMove(stanceRange, stanceRange), 0);
});

test("actual melee damage has a sweet spot in both solo and versus", () => {
  for (const solo of [true,false]) {
    const damage = (distance: number) => {
      const m = new Match(solo ? "Vs CPU" : "Duo vs Duo", { ...defaults, solo, health: 300 });
      try {
        const [a,b] = m.fighters;
        const shift = pos(a.chest).add(new Vector3(0,0,-distance)).sub(pos(b.chest));
        for (const part of b.parts) part.setTranslation(pos(part).add(shift), true);
        m.tick = 10;
        Object.assign(a.combat.sides[0], { name:"jab", impact: 8, activeEnd: 14, end: 20 });
        const src = a.hands[0].userData as number;
        const speeds = m.bodies.map(()=>new Vector3());
        speeds[src].z = -8;
        impact(m,m.last,src,b.chest.userData as number,speeds,4);
        assert.ok(Math.abs(fighterDistance(a,b)-distance)<1e-4);
        return 300-b.hp;
      } finally { m.close(); }
    };
    assert.ok(damage(1)>damage(.6));
    assert.ok(damage(1)>damage(1.55));
  }
});

test("CPU advances, lands a real hit and withdraws to a fighting stance", () => {
  const random = Math.random;
  let seed = 1235;
  Math.random = () => {seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const m = new Match("Vs CPU",{...defaults,solo:true,difficulty:1,health:300});
  try {
    const [hero,bot] = m.fighters;
    let hit = false, withdrew = false, crowded = 0;
    for (let t=0;t<650;t++) {
      m.step();
      hit ||= bot.combat.summary.hits > 0;
      const dist = fighterDistance(hero,bot);
      if(hit && dist >= 1.38 && dist < 1.9) withdrew = true;
      if(dist < .8) crowded++;
    }
    assert.ok(hit && hero.hp < 300,"CPU must land a contact, not simply wait out of range");
    assert.ok(withdrew,"CPU must retreat after attacking");
    assert.ok(crowded < 20,"fighters must not remain glued together");
  } finally { Math.random = random; m.close(); }
});
