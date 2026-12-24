import { test } from "node:test";
import assert from "node:assert/strict";
import { Arena, pos } from "../server/src/physics.ts";
import { ARENA_SIZE, ARENA_HALF, defaults } from "../shared/model.ts";
test("Expanded arena floor and rail colliders agree with the visual boundary",()=>{
  const a=new Arena("Vs CPU", {...defaults});
  const floor=a.shapes.findIndex(s=>s.name==="floor");
  assert.deepEqual(a.shapes[floor].size,[ARENA_SIZE,.4,ARENA_SIZE]);
  const rails=a.shapes.map((s,i)=>({s,i})).filter(({s})=>s.name==="rail");
  assert.equal(rails.length,4);
  for(const {i,s} of rails){
    const p=pos(a.bodies[i]);
    assert.equal(Math.max(Math.abs(p.x),Math.abs(p.z)),ARENA_HALF);
    assert.equal(Math.max(s.size[0],s.size[2]),ARENA_SIZE);
  }
  a.world.free();
});
