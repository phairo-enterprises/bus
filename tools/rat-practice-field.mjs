// One complete field, with the same movement resolver as the local player.
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {prepareField} from '../plate/rat-course/recorded.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {practiceRace} from '../plate/rat-course/race.js';
import {linePractice,controlsAt} from '../plate/rat-course/field.js';
import {routes} from '../tests/jungle-practice-inputs.mjs';
const hub=sharedJungleWorld(createCourtyardMap(null,true));
const map=practiceGround(hub),history=[],h=practiceRace(map,'century',e=>history.push(e));
const r=h.enroll({owner:'Player',number:1});
const table=process.argv.includes('--native')?null:await prepareField(map);
const field=linePractice(h,r,100,table),inputs=new Map();
assert(h.begin());assert(h.full);
function* replay(){for(const cmd of routes.reverse)for(let i=0;i<cmd[0];i++)yield controlsAt(cmd,i);}
const keys=replay(),t0=performance.now(),samples=[];
let running=100,steps=0,t=t0;
while(h.clock<90000&&running){
 inputs.set(r.owner,keys.next().value??{});
 field.fill(inputs);steps+=running;h.advance(inputs);
 running=field.roster.filter(a=>a.phase==='running').length;
 if(h.clock%1200===0){const at=performance.now();samples.push({ticks:h.clock,remaining:running,elapsed:Math.round(at-t)});t=at;}
}
const elapsed=Math.round(performance.now()-t0);
const all=[...h.players.values()],winners=all.filter(q=>q.phase==='finished');
const result={ticks:h.clock,elapsed,steps,number:all.length,finishers:winners.length,retired:all.filter(q=>q.phase==='retired').length,
 forfeits:all.filter(q=>q.phase==='forfeit').length,voids:all.filter(q=>q.phase==='void').length,
 picks:h.taken.size,front:h.order[0],first:history[0]?.ticks,
 human:{phase:r.phase,gate:r.gate,coins:r.bank,foot:r.support},
 samples,places:history.map(e=>[e.place,e.number,e.ticks,e.bank])};
console.log(JSON.stringify(result,null,2));
assert.equal(running,0);assert.equal(result.number,100);
assert.equal(winners.length,history.length);assert.equal(result.voids+result.forfeits,0);
assert.equal(new Set(h.order).size,h.order.length);
assert.equal(all.reduce((s,p)=>s+p.count,0),h.taken.size*5);
assert.equal(result.front,'Seat 26');assert.equal(result.first,16436);
assert.equal(result.finishers,99);assert.equal(r.place,null);
assert.equal(r.support,'rat-001-finish-line');
assert.equal(r.gate,0);assert.equal(r.bank,0);assert.equal(result.picks,88);
