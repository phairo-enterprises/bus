import test from 'node:test';
import assert from 'node:assert/strict';
import {makeWorld,xyz} from './rat-trial-fixture.mjs';
import {hit,sample,start,step} from './rat-trial-fixture.mjs';
import {homeballs,forms} from '../plate/rat-course/challenges/balls.js';
import {plain,profile,specimens,dawnChoice} from '../plate/rat-course/challenges/specimens.js';
import {outfit,supplies,ballView} from '../plate/rat-course/challenges/programs.js';
import {portrait} from '../plate/rat-course/challenges/portrait.js';
import {practiceBook} from '../plate/rat-course/challenges/practice.js';
import {openRatLens} from '../plate/rat-course/cabinet.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
const s=makeWorld();

test('a separate set of rehearsal forms leaves every unassigned homeball blank',()=>{
 assert.equal(specimens.length,104);assert.equal(forms.length,4);
 assert.equal(new Set(specimens.map(p=>p.name)).size,104);
 assert.equal(specimens.filter(p=>p.draft).length,37);
 for(const p of specimens){
  if(p.draft){
   const old=homeballs[p.level-1];
   assert.equal(p.source,null);assert.equal(old.name,null);
  }else assert(p.source>800);
 }
 const book=practiceBook(s.map);
 assert(!book.available(1,1));assert(!book.available(83,83));
 assert(!dawnChoice(83,{dawn:true,levels:{83:3}}));
 assert(!dawnChoice(2,{dawn:true,tick:100,levels:{2:99}}));
 assert.equal(dawnChoice(83,{dawn:true,tick:100,levels:{83:0}}).id,83);
 assert.equal(dawnChoice(83,{dawn:true,tick:100,levels:{83:3}}).id,3);
 assert(!book.tryBall(900,21));assert.equal(book.preview,null);
});
test('vanilla gear uses original positions, and the same release gives the intended airborne order',()=>{
 const by=k=>sample(s,profile(k));
 const p=by(0),fly=by(49),bat=by(100),ultra=by(104),wing=by(103);
 assert.deepEqual([p.landing,fly.landing,bat.landing,ultra.landing],[71,128,116,106]);
 assert.equal(wing.wing,240);assert.equal(wing.events[0].ready-wing.events[0].until,1200);
 assert.equal(p.high,by(31).high);assert.deepEqual(p.end,by(13).end);
 assert(by(24).high>p.high);
});
test('gear never creates an unearned form. Skin, Camera and Tech policies differ',()=>{
 const blue='Chainsaw Ball',state={forms:{}};
 for(const name of ['Camera Ball','Shadow Ball','Tech Ball','Sparkle Ball'])
  assert(!outfit({ball:name,shape:blue,state,level:6}));
 const set=state.forms;set['camera/'+blue]=true;set['tech/'+blue]=true;
 set['shadow/Shadow '+blue]=true;set['sparkle/'+blue]=true;
 const camera=outfit({ball:'Camera Ball',shape:blue,state,level:6});
 const tech=outfit({ball:'Tech Ball',shape:blue,state,level:6});
 const shadow=outfit({ball:'Shadow Ball',shape:blue,state,level:6});
 const sparkle=outfit({ball:'Sparkle Ball',shape:blue,state,level:6});
 for(const k of [camera,tech,shadow,sparkle])assert.equal(k.paint.name,blue);
 assert.equal(camera.stats.id,31);assert.equal(camera.effect.id,6);
 assert.equal(tech.stats.id,6);assert.equal(tech.effect.id,6);
 assert.equal(shadow.effect.id,7);assert.equal(sparkle.effect.id,5);
 assert.equal(step(start(s,31,{gear:camera}),{jump:true}).leap,100);
 assert.equal(step(start(s,29,{gear:tech}),{jump:true}).leap,78);
});
test('paid admitted contacts respect absorption, front hits and two independent suppressions',()=>{
 for(const [a,b,n]of [[0,0,2],[4,0,3],[4,4,2],[4,86,0],[2,0,0],[0,2,0],[4,13,3],[4,99,2],[99,86,2]]){
  const v=hit(s,a,b);assert.equal(v.transfer,n);
  assert.equal(v.shield,b===13);
  assert.equal(v.events.filter(e=>e.kind==='dash-fee').length,1);
 }
});
test('a Shameball change lasts 1200 ticks and accepts only explicit cancellation',()=>{
 const q=start(s,81),before=xyz(q.r.body);
 for(let i=0;i<1199;i++)step(q,{shift:i?null:100,right:true,dash:true});
 assert(q.r.kit.shape);assert.equal(q.r.kit.paint.id,81);
 assert.deepEqual(xyz(q.r.body),before);
 step(q,{right:true});assert.equal(q.r.kit.paint.id,100);assert(!q.r.kit.shape);
 assert.equal(step(q,{right:true}).pace,100);
 step(q,{shift:81});step(q,{cancelShape:true});assert.equal(q.r.kit.paint.id,100);
 assert.equal(q.h.journal.find(e=>e.kind==='shape-complete').tick,1200);
 assert(q.h.journal.some(e=>e.kind==='shape-cancelled'));
 const wedge=start(s,82);assert.equal(step(wedge).pace,profile(81).pace*.99);
});
test('surge is stored by distance and spent only on a different ball. Super jumps respect the cooldown',()=>{
 const bag=supplies(),q=start(s,17,{bag});
 for(let i=0;i<410;i++)step(q,{right:true,surge:true});
 assert(bag.surge>=60);assert(!q.h.journal.some(e=>e.kind==='surge'));
 const count=bag.surge;
 const alt=start(s,8,{bag});
 assert.equal(step(alt,{surge:true}).boost,count-1);
 assert.equal(bag.surge,0);assert.equal(step(alt,{surge:true}).boost,count-2);
 bag.supers=3;
 const jump=start(s,24,{bag});
 for(let i=0;i<=1200;i++)step(jump,{superJump:i%150===0});
 assert.deepEqual(jump.h.journal.filter(e=>e.kind==='super-jump').map(e=>e.tick),[1,1201]);
 assert.equal(bag.supers,1);
});
test('nearby Fear effects have a cap and fall away with distance. The ledger stays in this heat',()=>{
 const q=start(s,30,{other:8});
 const first=step(q);
 assert(first.pace>92);assert(ballView(q.v).pace<108);
 for(let t=0;t<400;t++)step(q,{}, {right:true});
 assert.equal(ballView(q.r).pace,92);assert.equal(ballView(q.v).pace,108);
 assert.equal(q.r.bank,10);assert.equal(q.v.bank,10);
});
test('every portrait is made of finite polygons using existing palette entries',()=>{
 let paths=0;
 const c=new Proxy({},{
  get(o,k){if(k in o)return o[k];return (...args)=>{if(k==='beginPath')paths++;assert(args.every(Number.isFinite));};},
  set(o,k,v){assert(v!==undefined);o[k]=v;return true;}
 });
 for(const d of [plain,...specimens])portrait(c,{number:d.id,frame:210,gliding:true,shield:true},30,42,16);
 assert(paths>600);
});
test('the cabinet trial is selected from the actual entry page and only changes the practice body',async()=>{
 const id='drive-rat-race',game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,onDevice(){}});
 game.start({mode:'play',deviceId:id});game.interact(id);game.interact(id);
 const state=game.getState(),exterior=structuredClone(state.actor);
 const lens=openRatLens(state,id);
 let page;
 const menu=()=>lens.panel({show(p){page=p;},currentVisit(){return ()=>true;}},{resume(){},leave(){assert.fail();}});
 const run=name=>{const it=page.items.find(v=>v.id==='rat-'+name);assert(it,name);return it.run();};
 menu();await run('trials');run('course');run('trials-2');run('trial-21');
 menu();run('control');run('ball');run('wardrobe');run('sample-group-1');run('sample-14');
 assert(page.title.includes('Draft'));page.back();page.back();
 run('sample-group-8');run('sample-81');run('equip');run('enter');
 assert.equal(lens.view().equipment.name,'Shameball');
 menu();run('control');run('powers');run('shift');run('shift-group-9');run('shift-100');run('transform');
 lens.tick();assert.equal(lens.view().equipment.shape,'Batball');
 menu();run('control');run('powers');run('cancelShape');lens.tick();assert(!lens.view().equipment.shape);
 assert.deepEqual(game.getState().actor,exterior);lens.close();game.destroy();
});
