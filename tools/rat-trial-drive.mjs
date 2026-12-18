// Mounted Trial driver. For a named course, replay only its own native
// controls. --shadow keeps exactly one cabinet for the whole campaign.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {PLATE_SCALE as S} from '../plate/plate-movement.js';
import {pilot as trafficPilot} from '../plate/rat-course/challenges/traffic.js';
import {trafficLines} from '../plate/rat-course/challenges/neighbors.js';
import {wings,starts,branches} from '../plate/rat-course/challenges/wings.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {openRatLens} from '../plate/rat-course/cabinet.js';
import assert from 'node:assert/strict';
import {eyeHeading} from '../plate/avatar-eye.js';
import {controlsAt} from '../plate/rat-course/field.js';
import {trialInputs} from './rat-level-one-drive.mjs';
import {stick} from './rat-atlas-circuit.mjs';
import {command,controls} from './rat-atlas-walk.mjs';
const {routes,extra}=JSON.parse(readFileSync(new URL('./rat-trial-lines.json',import.meta.url)));
const n3=n=>'rat-'+String(n).padStart(3,'0');
// A historical input witness belongs to this offscreen course verifier only.
function wingPilot(number){
 const [side,...first]=starts[number-1];
 const route=[...first,...branches[side]];
 let ix=0,t=0;
 return {side,get complete(){return ix>=route.length;},next(){
  const step=wings[route[ix]];
  if(!step)return {};
  const key=controlsAt(step,t++);
  if(t===step[0]){ix++;t=0;}
  return key;
 }};
}

export async function visit(){
 const id='drive-rat-race';
 const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,onDevice:()=>{}});
 game.start({mode:'play',deviceId:id});game.interact(id);game.interact(id);
 const state=game.getState(),outside=structuredClone(state.actor);
 const lens=openRatLens(state,id);
 let page;
 const ctx={show(next){page=next;},currentVisit:()=>{const was=page;return ()=>page===was;}};
 const open=()=>lens.panel(ctx,{resume(){page=null;},leave(){lens.close();page=null;}});
 const key=k=>{const item=page?.items.find(v=>v.id==='rat-'+k);assert.ok(item,'Missing '+k+' on '+page?.id+' '+page?.items.map(q=>q.id));return item.run()};
 open();await key('trials');assert.equal(page?.id,'rat-trials');
 const {book}=lens.trial,owner=book.owner;
 const select=n=>{key('course');key('trials-'+Math.floor((n-1)/10));key('trial-'+n);assert.equal(lens.view().selected,n);};
 const current=()=>lens.heat.players.get(owner);
 const pulse=cmd=>{lens.hold(cmd,true);lens.hold(cmd,false);};
 const align=()=>lens.turn(eyeHeading(current().body)/.008,0);
 function drive(a){
  if(a.stick)lens.analog(...stick(a.stick));else lens.analog(0,0);
  for(const [k,j] of [['left','right'],['right','left'],['forward','backward'],['backward','forward'],['clutch','clutch']])
   lens.hold(k,!!a[j]);
  for(const k of ['jump','dash','dive'])if(a[k])pulse(k);
  lens.tick();
 }
 function action(id){
  open();key('control');key(id);
 }
 function row(v,n){
  if(v==='portal'){
   action('portal');drive({});align();return;
  }
  const cmd=command(v);
  for(let i=0;i<cmd.ticks&&current().phase==='running';i++)drive(cmd.input(i));
 }
 function release(){
  if(!lens.heat)return;
  open();key('release');
 }
 function take(n,{seat=1}={}){
  release();open();
  if(book.closing||book.trying&&book.trying.key!=='crazy')assert.equal(lens.view().selected,n);
  else select(n);
  if(seat!==1){action('seat');key('seats-'+Math.floor((seat-1)/10));key('seat-'+seat);}
  open();key('focus');assert.equal(lens.layer,'avatar');align();
 }
 // The original handoff approach was measured from the anchor's seat.
 function run(n,{trace=false,solo=false,seat=n===100?2:n===92?10:n===96?4:1,alt=null}={}){
  take(n,{seat});
  const h=lens.heat,r=current();
  if(n===1||n===100&&!solo){
   const moves=n===1?trialInputs(lens.world,r):wingPilot(r.number);
   let support='',grounded=false;
   while(!moves.complete&&r.phase==='running'){
    const move=moves.next();
    if(n===1&&move.done)break;
    drive(n===1?move.value:move);
    if(trace&&r.gate===1&&(grounded!==r.body.grounded||support!==r.support)){
     console.log(h.clock,r.support,!!r.body.grounded,r.body.z/S);
    }
    support=r.support;grounded=r.body.grounded;
   }
  }else if(n===19){
   const next=trafficPilot(trafficLines[19],r);
   let input;
   while(r.phase==='running'&&(input=next()))drive(input);
   assert.equal(lens.view().visitors.filter(row=>!row.nonRacer).length,0);
  }else if(n===21){
   open();key('never');pulse('dash');lens.hold('left',true);
   for(let i=0;i<5400&&r.phase==='running';i++)lens.tick();
   lens.clear();
  }else if([32,91,94,95,99].includes(n)){
   contest(r,h,alt);
  }else{
   if(n===87||n===89)action('cruise');
   const label=n3(n)+'/'+(routes[n-1]||'everywhere-out');
   const rows=alt??extra[n]??controls[label]?.[1];
   if(!rows)throw Error('No line for '+label);
   for(const [i,v] of rows.entries()){
    if(r.phase!=='running')break;
    if(n===15&&i===11){
     const d=r.goal.dial;
     action('dial');key('hour-'+((d.start+d.direction*d.turns+11)%12+1));drive({});
    }
    row(v,n);
    if(trace)console.log('leg',i,h.clock,r.support,r.goal.step,r.phase);
   }
   if(n===4)for(let i=0;i<70&&r.phase==='running';i++)drive({right:true,dash:i===0,jump:i===28});
   if(n===35||n===76)for(let i=0;i<12000&&r.phase==='running';i++)drive({});
  }
  lens.clear();
  const answer={n,mode:h.objectives.plan.mode,exhibition:h.objectives.plan.exhibition,
   seat:r.number,entries:h.players.size,place:r.place,phase:r.phase,ticks:h.clock,support:r.support,
   team:h.journal.filter(e=>e.kind==='handoff'&&!e.rehearsal).length,
   bank:r.bank,streak:book.state.streak.length,ball:r.mission.ball};
  return answer;
 }
 function contest(r,h,opt={}){
  const {level:n}=h,b=r.body;
  const distance=q=>Math.hypot(q.body.x-b.x,q.body.z-b.z)/S;
  const steer=(x,z,power=1024)=>{
   const d=Math.hypot(x,z);
   return d>.001?{stick:{x:Math.round(x*1024/d),z:Math.round(z*1024/d),strength:power}}:{};
  };
  for(let t=0;t<12000&&r.phase==='running';t++){
   const rivals=[...h.players.values()].filter(q=>q.phase==='running'&&q.goal.team!==r.goal.team);
   const rival=rivals.sort((a,b)=>distance(a)-distance(b))[0];
   if(!rival){drive({});continue;}
   if(n===91){
    for(const v of controls['rat-091/traverse'][1]){if(r.phase!=='running')break;row(v,n);}
    continue;
   }
   const d=distance(rival),x=(rival.body.x-b.x)/S,z=(rival.body.z-b.z)/S;
   const close=n===32||n===94;
   const p=steer(x,z,close?512:d<40?740:1024);
   drive({...p,dash:t>0&&!b.dashTicks&&d<(close?30:65)&&r.bank>3});
  }
 }
 function close(){
  lens.close();assert.deepEqual(game.getState().actor,outside);game.destroy();
 }
 return {lens,book,current,run,open,key,action,take,drive,align,release,close,row,
  select,readPage:()=>page,frame:()=>lens.display(game.getState())};
}

async function shadow(){
 const a=await visit();
 const {run,key,open,book,lens,current,release,take,drive}=a;
 const s=book.state;
 const mission=k=>{
  open();key('missions');
  const i=s.active.offers.findIndex(v=>v.key===k);
  assert(i>=0);key('offer-'+i);key('attempt');assert.equal(book.trying.key,k);
 };
 const pass=(n,options)=>{
  const note=run(n,options);console.log(JSON.stringify(note));
  assert.equal(note.place,1,'Practice did not finish first on '+n+' at '+note.support);
  assert.equal(current().eligible,false);
  return note;
 };
 try{
  pass(100);mission('crazy');
  let total=0;
  for(let n=1;n<=100;n++){
   const note=pass(n,n===100?{seat:49}:{});
   assert.equal(note.ball,'Shadow Ball');assert.equal(note.streak,n);
   if(n===92||n===96){
    assert.equal(note.team,0);
    assert.equal(lens.heat.journal.filter(e=>e.kind==='handoff'&&e.rehearsal).length,n===92?10:4);
   }
   if(n===25)assert.equal(current().goal.zones.size,10);
   assert.equal(s.active.held.length,n===100?1:0);
   assert.equal(s.awards.length,0);total+=note.ticks;
   if(n===1){
    assert.equal(s.retries[1],1);release();
    take(1,{seat:100});a.action('retry');
    for(let t=0;t<120;t++)drive({backward:true});
    a.action('end');key('retire');assert.equal(s.streak.length,1);
    assert.equal(s.retries[1],0);assert.equal(book.trying.key,'crazy');
   }
  }
  assert.equal(s.active.held[0].key,'crazy');
  assert.equal(s.active.sealedBy,null);assert.equal(s.forms['crazy/22'],undefined);
  mission('jungle');pass(1);
  assert.equal(s.active.held.length,2);assert.equal(s.active.sealedBy,lens.heat.id);
  assert.equal(s.awards.length,0);
  open();key('missions');key('pay');pass(100);
  assert.equal(s.active,null);assert.equal(s.awards.length,1);
  assert.equal(s.forms['crazy/22'],true);
  console.log(JSON.stringify({ticks:total,heats:book.runs.length,prizes:s.awards[0].items.map(v=>v.key),
   higher:s.awards[0].higherBonus}));
 }finally{a.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv[2]==='--shadow')await shadow();
 else{
  const a=await visit();
  try{
   const levels=process.argv.slice(2).filter(k=>k!=='--trace').map(Number);
   for(const n of levels.length?levels:[21]){
    const receipt=a.run(n,{trace:process.argv.includes('--trace')});
    console.log(JSON.stringify(receipt));assert.equal(receipt.place,1);
   }
  }finally{a.close();}
 }
}
