import { test } from "node:test";
import assert from "node:assert/strict";
import { cueSamples, isCritical, matchKnockout, planFeedback } from "../client/src/combatFeedback";
import type { Frame, Hit } from "../shared/model";
const frame = (hits: Hit[] = [], hp = [100, 100], result = ""): Frame => ({
  poses: [], stats: hp.map(n => [n,100,100,0,100]), hits, time: 30, result,
});
const hit = (amount: number, more: Partial<Hit> = {}): Hit => ({
  p:[0,0,0], self:false, amount, kind:"attack", zone:"chest", ...more,
});
test("normal, powerful, weapon, block and parry contacts choose distinguishable existing audio", () => {
  const cases = [
    [hit(5), "light"], [hit(13), "heavy"], [hit(9,{source:"Sword"}),"metal"],
    [hit(4,{effect:"BLOCK"}),"block"], [hit(0,{effect:"PARRY"}),"parry"],
    [hit(12,{effect:"BREAK"}),"break"], [hit(24),"critical"],
  ] as const;
  const samples = [];
  for (const [h,cue] of cases) {
    const f = planFeedback(frame([h]),frame(),true)!;
    assert.equal(f.cue,cue);
    samples.push(JSON.stringify(cueSamples(f).map(s => [s.clip,s.rate,s.delay])));
    assert.ok(cueSamples(f).every(s=>s.level>0&&s.level<=1));
  }
  assert.equal(new Set(samples).size,cases.length);
});
test("critical is real high-damage attack, not accidental or blocked damage", () => {
  assert.equal(isCritical(hit(25)),true);
  assert.equal(isCritical(hit(13,{zone:"head"})),true);
  assert.equal(isCritical(hit(25,{self:true})),false);
  assert.equal(isCritical(hit(25,{effect:"BLOCK"})),false);
  assert.equal(planFeedback(frame([hit(25,{kind:"environment"})]),frame(),true),undefined);
  assert.equal(planFeedback(frame([hit(25),hit(0,{effect:"PARRY"})]),frame())?.cue,"parry");
});
test("KO only on health transition and final timeout is not a KO", () => {
  const before = frame();
  const after = frame([hit(35)],[100,0],"You win");
  assert.equal(planFeedback(after,before,true)?.cue,"knockout");
  assert.equal(planFeedback(after,after,true),undefined);
  assert.equal(matchKnockout(after),true);
  const timeout = frame([],[90,45],"You win");
  assert.equal(planFeedback(timeout,before,true)?.cue,"result");
  assert.equal(matchKnockout(timeout),false);
  assert.equal(matchKnockout(frame([],[90,0,20],"Time up")),false);
  const ongoing = frame([],[100,0,80]);
  assert.equal(planFeedback(ongoing,frame([],[100,20,80]),true)?.cue,"knockout");
  assert.equal(planFeedback(ongoing,ongoing,true),undefined);
});
