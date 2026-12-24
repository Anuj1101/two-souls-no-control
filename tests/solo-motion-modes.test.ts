import {test} from "node:test";
import assert from "node:assert/strict";
import {Match} from "../server/src/combat.ts";
import {defaults} from "../shared/model.ts";

test("solo Training and Boss alternate planted legs rather than rotating a single limb", () => {
  for(const mode of ["Training","Boss"]) {
    const m=new Match(mode,{...defaults,solo:true});
    try {
      const hero=m.fighters[0], order:number[]=[];
      hero.inputs[0].z=-1;
      for(let i=0;i<100;i++){
        hero.drive();m.world.step(m.queue);m.tick++;
        const [l,r]=hero.legs.map(b=>b.translation().y);
        const side=l>.16 && r<.105?0:r>.16&&l<.105?1:-1;
        if(side>=0 && order.at(-1)!==side)order.push(side);
      }
      assert.deepEqual(order.slice(0,4),[0,1,0,1],mode);
      assert.equal(hero.yaw,0,mode);
    } finally {m.close();}
  }
});
