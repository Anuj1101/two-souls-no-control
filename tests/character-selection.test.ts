import { test } from "node:test";
import assert from "node:assert/strict";
import { pair } from "../shared/roster.ts";
import { defaults, type Room } from "../shared/model.ts";

const room = (mode: string, solo: boolean): Room => ({code:"TEST",mode,host:0,local:true,picks:[3,1,2,5],seats:["a","b","c","d"],ready:[false,false,false,false],rules:{...defaults,solo}});
test("solo character uses one skin for both limbs, even for mixed old picks",()=>{
  for(const mode of ["Vs CPU","Campaign","Training","Boss"]) assert.deepEqual(pair(room(mode,true),0),[3,3]);
});
test("two-player mode retains independent picks and CPU keeps its own skin",()=>{
  assert.deepEqual(pair(room("Duo vs Duo",false),0),[3,1]);
  assert.deepEqual(pair(room("Duo vs Duo",false),1),[2,5]);
  assert.deepEqual(pair(room("Vs CPU",true),1),[3,3]);
  const campaign=room("Campaign",true);campaign.rules.level=9;
  assert.deepEqual(pair(campaign,1),[3,3]);
});
