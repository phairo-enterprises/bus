// Check an independent runner against a stationary entrant. A line is
// counted only when the actual heat records its finish and numbered seat.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {world} from './rat-atlas-walk.mjs';
import {createHeat} from '../plate/rat-course/challenges/race.js';
import {hasPace,paceField,forkName} from '../plate/rat-course/challenges/pace.js';
import {traffic} from '../plate/rat-course/challenges/traffic.js';
import {PLATE_SCALE as S} from '../plate/plate-movement.js';

export function proof(map,n,{seat=1,trace=false,branch=false}={}){
 const h=createHeat(map,{level:n,id:'check-'+n,host:'cabinet-practice',practiceOnly:true});
 const r=h.enroll({owner:'Wait',number:seat,snack:n===60?1:0});
 if(branch)assert(forkName(n));
 const field=paceField(h,r,branch?2:1),[other]=field.roster,inputs=new Map();
 assert(h.begin());assert.notEqual(r.number,other.number);
 const active=traffic(h);
 const states=[];
 let prev,after=0;
 try{
  while(other.phase==='running'&&h.clock<800000){
   if(field.complete&&after++>=12000)break;
   field.fill(inputs,h.clock);
   // The summit requires removal. Hold off the platform until the opponent
   // is in place, then deliberately run off the far edge with the human.
   if(n===53&&other.goal.current.has('platform')&&r.phase==='running'){
    assert.equal(other.place,null);inputs.set(r.owner,{right:true});
   }
   h.advance(inputs);active?.advance();
   if(trace&&other.support!==prev&&other.body.grounded){
    prev=other.support;states.push([h.clock,prev,other.goal.step,other.bank]);
   }
  }
  const result={n,seat:other.number,ticks:h.clock,place:other.place,phase:other.phase,end:other.support,
    step:other.goal.step,bank:other.bank,wait:r.phase};
  if(!other.place){
   result.next=h.objectives.view(other).label;
   result.events=h.journal.filter(p=>p.racer===other.owner).slice(-3).map(p=>[p.kind,p.tick]);
   result.where=[other.body.x,other.body.y,other.body.z].map(v=>v/S);
  }
  if(trace)result.states=states;
  if(branch)result.branch=forkName(n);
  if(other.place){
   assert.equal(other.eligible,false);
   assert.equal(h.order[other.place-1],other.owner);assert.equal(other.elapsed,h.clock);
  }
  return result;
 }finally{active?.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2),map=world();
 const branch=args.includes('--branches');
 const ns=args.includes('--all')?Array.from({length:100},(_,i)=>i+1).filter(hasPace):args.filter(v=>/^\d+$/.test(v)).map(Number);
 assert(ns.length>0);
 const seat=Number(args.find(v=>v.startsWith('--seat='))?.slice(7)??1);
 for(const n of ns){
  if(branch&&!forkName(n)){assert(args.includes('--all'));continue;}
  const result=proof(map,n,{seat,branch,trace:args.includes('--trace')});
  console.log(JSON.stringify(result));
  if(!result.place)process.exitCode=1;
 }
}
