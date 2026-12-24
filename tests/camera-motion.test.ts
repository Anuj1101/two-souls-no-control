import { test } from "node:test";
import assert from "node:assert/strict";
import { baseAngle, combatFraming, damp, impactOffset, impactStrength } from "../client/src/cameraMotion";
import type { Hit } from "../shared/model";
const pair = (distance:number) => [{x:0,y:1.55,z:distance/2},{x:0,y:1.55,z:-distance/2}];
test("closer fight framing pulls out for separation, portrait, and boss",()=>{
  const close=combatFraming(pair(1.5),0,1.8,true);
  const far=combatFraming(pair(7),0,1.8,true);
  assert.ok(close.distance<4.5);
  assert.ok(far.distance>close.distance);
  assert.ok(combatFraming(pair(1.5),0,.49,true).distance>close.distance);
  const boss=combatFraming([{...pair(1.5)[0],y:1.55},{...pair(1.5)[1],y:1.9375,scale:1.25}],0,.49,true);
  assert.ok(boss.distance>=combatFraming(pair(1.5),0,.49,true).distance);
  assert.ok(boss.center.y>close.center.y);
});
test("tracking arc stays bounded on both sides and reduced motion keeps its fixed base",()=>{
  for(const team of [0,1]) for(let a=0;a<360;a+=15){
    const target=combatFraming([{x:0,y:1.55,z:0},{x:Math.sin(a*Math.PI/180),y:1.55,z:Math.cos(a*Math.PI/180)}],team,1.8,true);
    assert.ok(Math.abs(target.angle-baseAngle(team))<=.480001);
    assert.ok(Number.isFinite(target.distance));
  }
  assert.equal(combatFraming(pair(2),0,1.8,true,false).angle,baseAngle(0));
  assert.ok(damp(0,1,1/60,6)>0&&damp(0,1,1/60,6)<1);
});
test("only confirmed damaging hits shake the camera, with finite decay and reduced-motion opt out",()=>{
  const hit:Hit={kind:"attack",p:[0,0,0],self:false,amount:8};
  assert.ok(impactStrength([hit])>0);
  assert.ok(impactStrength([{...hit,amount:35}])>impactStrength([hit]));
  for(const variant of [{...hit,kind:"accident" as const},{...hit,self:true},{...hit,effect:"BLOCK"},{...hit,effect:"PARRY"},{...hit,amount:0}])
    assert.equal(impactStrength([variant]),0);
  assert.equal(impactStrength([{...hit,amount:999}]),.17);
  assert.ok(Math.abs(impactOffset(.12,0).side)>.08);
  assert.deepEqual(impactOffset(.12,.3),{side:0,up:0});
  assert.deepEqual(impactOffset(.12,.04,true),{side:0,up:0});
});
test("single fighter and twin encounter framing remain finite",()=>{
  const solo=combatFraming([{x:0,y:1.55,z:0}],0,1.7,true);
  const twins=combatFraming([{x:0,y:1.55,z:0},{x:-4,y:1.55,z:-1},{x:4,y:1.55,z:1}],0,.5,true);
  assert.ok(Number.isFinite(solo.distance)&&Number.isFinite(twins.distance));
  assert.ok(twins.distance>solo.distance);
});
