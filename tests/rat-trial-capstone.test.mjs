// Real menu actions, eye turns and analog inputs. The route data contain
// no positions or awards. The race alone supplies arrivals and receipts.
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {openRatLens} from '../plate/rat-course/cabinet.js';
import assert from 'node:assert/strict';
import {eyeHeading} from '../plate/avatar-eye.js';
import {trialInputs} from '../tools/rat-level-one-drive.mjs';
import {stick} from '../tools/rat-atlas-circuit.mjs';
import {command,controls} from '../tools/rat-atlas-walk.mjs';

async function run(t,higher){
 const id='drive-rat-race';
 const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,onDevice:()=>{}});
 game.start({mode:'play',deviceId:id});game.interact(id);game.interact(id);
 const state=game.getState(),outside=structuredClone(state.actor);
 const lens=openRatLens(state,id);
 t.after(()=>{lens.close();game.destroy();});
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
 function go(rows){
  for(const row of rows){
   const cmd=command(row);
   for(let i=0;i<cmd.ticks;i++)drive(cmd.input(i));
  }
 }
 function drag(){
  open();key('never');lens.hold('forward',true);pulse('dash');
  for(let i=0;i<5600&&current().phase==='running';i++)lens.tick();
  lens.clear();
  assert.equal(current().place,1);
  assert.ok(current().mission.rival&&current().mission.neverbrake);
  return lens.heat.clock;
 }
 key('control');key('opening');key('stake-0');open();
 select(21);lens.focus();lens.focus();
 const origin=drag();assert.equal(origin,1248);
 open();key('missions');key('offer-0');key('attempt');
 assert.equal(book.trying.key,'jungle');assert.equal(book.trying.method,'draft');
 lens.focus();align();lens.focus();
 for(const input of trialInputs(lens.world,current()))drive(input);
 lens.clear();
 const finisher=lens.heat.clock,passed=lens.heat.journal.filter(x=>x.kind==='gate'&&x.accepted);
 assert.equal(current().bank,lens.heat.journal.filter(x=>x.kind==='coin'&&x.racer===current().owner)
  .reduce((total,x)=>total+x.value,0));
 const cut=lens.heat.journal.find(x=>x.kind==='cut');
 assert.deepEqual([cut.from,cut.to],['rat-001-cut-lip','rat-001-cut-land']);
 assert(passed[0].tick<cut.launched&&cut.launched<cut.tick&&cut.tick<passed[1].tick);
 assert(passed[1].tick<passed[2].tick&&passed[2].tick<finisher);
 assert.equal(current().mission.reverse,true);
 assert.equal(current().place,1);assert.equal(current().elapsed,finisher);assert.equal(book.state.active.sealedBy,lens.heat.id);
 assert.deepEqual(passed.map(q=>q.direction),[1,-1,1]);
 assert.equal(book.state.awards.length,0);
 open();key('missions');
 if(higher){
  const same=current().body;
  key('higher');key('higher-2');key('target-23');
  const plan=lens.view().plan;
  assert.deepEqual(plan.map(p=>p.id),['rat-001/finish-line','rat-001/low-finish','rat-023/root']);
  assert.equal(plan[1].support,plan[2].support);
  assert.equal(lens.view().target,plan[1]);
  for(let i=0;i<90;i++)drive({});
  go([[1250,1231,-925,-440,1024,[],null,0,[881,-925,-440,1024]],
   [368,320,-66,-1022,1024,[],0,0]]);
  const road=book.road;
  assert.equal(road.number,1,JSON.stringify({number:road.number,at:road.last,distance:road.distance}));assert.equal(road.blocked,false);
  assert.equal(lens.view().target,road.target.seats[0]);
  assert.ok(road.distance>7400&&road.distance<7500,String(road.distance));
  open();key('control');key('arrive');
  assert.equal(current().body,same);assert.equal(current().level,23);
  assert.equal(book.state.awards.length,0);
  align();go([[71,12,-4,-1024,1024,[0],0,0],
   [95,40,-974,-315,1024,[0],0,0],
   [139,43,-432,-929,1024,[0,2],0,0],
   [98,42,440,-925,1024,[0],0,0],
   [140,38,972,-322,1024,[0,2],0,0],
   [138,39,971,324,1024,[0,2],0,0],
   [138,39,442,924,1024,[0,2],0,0],
   [138,39,-430,929,1024,[0,2],0,0],
   [92,37,-974,316,1024,[0],0,0],
   [89,34,-935,-417,1024,[0],0,0],
   [139,33,-367,-956,1024,[0,2],0,0],
   [140,35,365,-957,1024,[0,2],0,0],
   [139,33,934,-420,1024,[0,2],0,0],
   [139,35,949,384,1024,[0,2],0,0],
   [139,36,397,944,1024,[0,2],0,0],
   [89,35,-407,940,1024,[0],0,0],
   [89,35,-947,391,1024,[0],0,0],
   [98,44,-1014,143,1024,[0],0,0],
   [83,32,-850,-571,1024,[0],0,0],
   [64,31,-538,-871,1024,[0],0,0]]);
  assert.equal(current().place,1);
  assert.equal(current().support,'rat-023-summit');
  assert.equal(book.state.awards[0].higherBonus,true);
  assert.equal(lens.heat.clock,2257);
  assert.equal(road.blocked,false);
  assert(road.distance>7400);
 }else{
  key('offer-1');key('attempt');lens.focus();
  assert.equal(current().level,5);
  open();key('control');key('end');key('retire');
  assert.equal(book.state.active,null);assert.equal(book.shared.prizes.length,1);
  const dropped=book.shared.prizes[0];
  select(21);lens.focus();drag();open();key('missions');
  const offered=book.state.active;
  assert.equal(offered.offers[1].id,offered.finisher);
  assert.equal(offered.offers[0].key,'sparkle');assert.equal(offered.offers[1].key,'shadow');
  key('offer-0');key('attempt');lens.focus();align();
  let paired=0;
  for(const row of controls['rat-005/descent'][1]){
   const m=command(row);
   for(let i=0;i<m.ticks;i++){
    if(!paired&&current().mission.seen.includes('launch')){
     paired=lens.heat.clock+1;open();key('control');key('pair');
    }
    drive(m.input(i));
   }
  }
  assert.equal(dropped.taken,true);
  assert.equal(book.state.awards.length,0);
  assert.equal(book.state.active.held.length,2);
  const pairTime=lens.heat.clock;
  open();key('missions');key('offer-1');key('attempt');lens.focus();align();
  go([[488,468,-568,852,1024,[],null,0],
   [142,81,243,995,1024,[],0,0],
   [464,446,-872,537,1024,[],null,0],
   [467,448,-1024,19,1024,[],null,0],
   [467,448,-880,-523,1024,[],null,0],
   [466,448,-476,-907,1024,[],null,0],
   [398,448,71,-1022,1024,[],null,0]]);
  const beachTime=lens.heat.clock;
  assert.ok(current().mission.seen.includes('beach'));
  assert.equal(book.state.active.held.length,3);
  assert.equal(book.state.awards.length,0);
  open();key('missions');key('pay');lens.focus();drag();
  assert.equal(book.state.awards[0].items.length,3);
  assert.equal(book.state.awards[0].higherBonus,false);
  assert.equal(paired,387);assert.equal(pairTime,4626);assert.equal(beachTime,2892);
 }
 assert.equal(book.state.active,null);
 assert.equal(book.state.awards.length,1);
 assert.equal(book.state.awards[0].origin,21);
 assert.ok(book.shared.records.every(a=>!a.eligible&&a.practice));
 lens.close();assert.deepEqual(game.getState().actor,outside);
}
test('finisher stays locked through the physical road, registration and new summit race',t=>run(t,true));
test('a dropped prize needs a new mission, a fresh finisher and a later origin win',t=>run(t,false));
