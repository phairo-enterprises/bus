import test from 'node:test';
import assert from 'node:assert/strict';
import {createSandboxPopulation} from '../plate/sandbox-population.js';

test('a paid FGPT proposal replays the same device receipt after a reload and rejects a stale price',async()=>{
  const data=new Map([['max.sandbox.v1.seed','318']]);
  const browser={localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}};
  const sim=createSandboxPopulation(browser),bot=23;
  const group=Number(sim.briefing(bot).clue.split(' ')[2]);
  const wrongHuman=group===1?10:0;
  const request={id:'one-arena-proposal',fee:1};
  const first=await sim.transact(bot,wrongHuman,false,request);
  assert.equal(first.confirmed,false);
  assert.deepEqual([first.credits,first.locked,first.n],[-1,0,1]);
  const reopened=createSandboxPopulation(browser);
  assert.deepEqual(await reopened.transact(bot,wrongHuman,false,request),first);
  assert.match(await reopened.transact(bot,wrongHuman+1,false,request),/different proposal/);
  assert.match(await reopened.transact(bot,wrongHuman,false,{id:'other-proposal',fee:1}),/fee changed/);
  assert.equal(reopened.economy().credits,9);
  assert.equal(reopened.economy().receipts.length,1);
  assert.equal(typeof await reopened.transact(bot,wrongHuman,false),'string');
  assert.equal(reopened.economy().credits,7);
});
