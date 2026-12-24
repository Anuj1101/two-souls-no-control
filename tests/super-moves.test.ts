import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 as V } from "three";
import { defaults } from "../shared/model";
import { supers, superFor, SUPER_FULL } from "../shared/supers";
import { Match } from "../server/src/combat";
import { pos } from "../server/src/physics";
import { impact } from "../server/src/impact";
function near(m:Match) {
  const [a,b]=m.fighters;
  const shift=pos(a.chest).add(new V(0,0,-1)).sub(pos(b.chest));
  for(const part of b.parts)part.setTranslation(pos(part).add(shift),true);
}
function contact(m:Match, side=0) {
  const [a,b]=m.fighters;
  const s=a.combat.sides[side];
  const body=s.kick?a.legs[side]:a.hands[side];
  const speeds=m.bodies.map(()=>new V());
  speeds[body.userData as number].z=-8;
  impact(m,m.last,body.userData as number,b.chest.userData as number,speeds,4);
}
test("solo meter charges only on real unique attacks, never a whiff or repeated contact",()=>{
  const m=new Match("Vs CPU",{...defaults,solo:true,health:300});
  try {
    near(m);
    const [a]=m.fighters;
    m.tick=100;
    assert.equal(a.combat.superMeter,0);
    for(let i=0;i<5;i++){
      const s=a.combat.sides[0];
      Object.assign(s,{name:"jab",kick:false,hit:false,finish:false,impact:m.tick,activeEnd:m.tick+10,end:m.tick+20});
      s.seen.clear();
      contact(m);
      const charged=a.combat.superMeter;
      assert.equal(charged,(i+1)*20);
      contact(m);
      assert.equal(a.combat.superMeter,charged);
      m.tick+=30;
    }
    assert.equal(a.combat.superMeter,SUPER_FULL);
  } finally {m.close();}
});
test("six super moves have distinct names, inputs and physical knockdown outcomes",()=>{
  assert.equal(new Set(supers.map(s=>s.name)).size,6);
  assert.equal(new Set(supers.map(s=>[s.attack,s.wind,s.forward,s.rise,s.spin,s.knockdown].join())).size,6);
  for(let id=0;id<6;id++){
    const m=new Match("Vs CPU",{...defaults,solo:true,health:300});
    try {
      const [hero,bot]=m.fighters;
      hero.combat.picks=[id,id]; m.tick=100;
      hero.combat.superMeter=100; hero.inputs[0].finish=true;
      near(m); hero.drive();
      const action=hero.combat.sides[0];
      assert.equal(hero.combat.superMeter,0);
      assert.equal(hero.combat.snapshot(hero).superName,superFor(id).name);
      assert.ok(hero.combat.snapshot(hero).superActive!>0);
      assert.equal(action.finish,true);
      assert.equal(action.name,superFor(id).attack);
      assert.equal(hero.combat.sides[1].finish,false);
      m.tick=action.impact;
      contact(m);
      assert.ok(bot.hp<300,superFor(id).name);
      assert.ok(bot.down>=superFor(id).knockdown,superFor(id).name);
      assert.equal(m.hits.at(-1)?.effect,"SUPER");
      assert.equal(m.hits.at(-1)?.super,id);
      assert.equal(hero.combat.superMeter,0);
      assert.equal(hero.combat.pendingRefund,0);
      const hp=bot.hp; contact(m); assert.equal(bot.hp,hp);
    } finally {m.close();}
  }
});
test("unready solo super does not trigger and missed super refunds half",()=>{
  const m=new Match("Training",{...defaults,solo:true});
  try {
    const [hero]=m.fighters;
    hero.inputs[0].finish=true; m.step();
    assert.equal(hero.combat.sides[0].finish,false);
    hero.inputs[0].finish=false; m.step();
    hero.combat.superMeter=100;
    hero.inputs[0].finish=true; m.step();
    assert.equal(hero.combat.sides[0].finish,true);
    for(let t=0;t<80;t++)m.step();
    assert.equal(hero.combat.superMeter,50);
    assert.equal(hero.combat.summary.attempts,1);
  } finally {m.close();}
});

test("each super lands from practical melee range with a single physical gameplay contact",()=>{
  const random=Math.random;
  let seed=8001;
  Math.random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  try {
    for(let id=0;id<6;id++){
      const m = new Match("Vs CPU",{...defaults,solo:true,difficulty:0,health:300});
      try {
        const [a,b]=m.fighters; a.combat.picks=[id,id];
        const shift=pos(a.chest).add(new V(0,0,-1.14)).sub(pos(b.chest));
        for(const p of b.parts)p.setTranslation(pos(p).add(shift),true);
        a.combat.superMeter=100; a.inputs[0].finish=true;
        for(let i=0;i<45;i++){if(i===3)a.inputs[0].finish=false;m.step();}
        const hits=m.hits.filter(h=>h.effect==="SUPER");
        assert.equal(hits.length,1,superFor(id).name);
        assert.ok(hits[0].amount>=24,superFor(id).name);
        assert.ok(b.hp<300);
      } finally {m.close();}
    }
  } finally { Math.random=random; }
});
