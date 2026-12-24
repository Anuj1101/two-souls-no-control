import { test } from "node:test";
import assert from "node:assert/strict";
import { Match } from "../server/src/combat.ts";
import { pos } from "../server/src/physics.ts";
import { defaults, bossScale } from "../shared/model.ts";
import { Vector3 } from "three";
test("boss uses the same 15 articulated parts with matching 125% physical dimensions",()=>{
  for(const [mode,level] of [["Boss",1],["Campaign",10]] as const){
    const m=new Match(mode,{...defaults,level});
    const [a,b]=m.fighters;
    assert.equal(a.parts.length,15);
    assert.equal(b.parts.length,15);
    assert.equal(a.scale,1);
    assert.equal(b.scale,bossScale(mode,level,1));
    assert.equal(b.scale,1.25);
    const ha=a.chest.collider(0).halfExtents(), hb=b.chest.collider(0).halfExtents();
    assert.ok(Math.abs(hb.x/ha.x-1.25)<1e-5);
    assert.ok(Math.abs(hb.y/ha.y-1.25)<1e-5);
    assert.ok(Math.abs(pos(b.chest).y/pos(a.chest).y-1.25)<1e-5);
    m.close();
  }
});
test("body separation pushes overlapping opponents apart without affecting a distant pair",()=>{
  const m=new Match("Duo vs Duo",{...defaults}),[a,b]=m.fighters;
  m.separateBodies();
  assert.equal(a.pelvis.linvel().z,0);
  assert.equal(b.pelvis.linvel().z,0);
  const shift=pos(a.pelvis).clone().add(new Vector3(0,0,.3)).sub(pos(b.pelvis));
  for(const part of b.parts)part.setTranslation(pos(part).add(shift),true);
  m.separateBodies();
  assert.ok(a.pelvis.linvel().z<0);
  assert.ok(b.pelvis.linvel().z>0);
  assert.equal(a.inputs.length,2);
  assert.equal(b.inputs.length,2);
  m.close();
});
