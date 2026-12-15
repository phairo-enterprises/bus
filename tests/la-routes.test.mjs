import test from 'node:test';
import assert from 'node:assert/strict';
import {latestCommaInput} from '../plate/comma-input.js';
import {createLAPath} from '../plate/la-routes.js';
import {mountLAStart} from '../plate/la-placement.js';
import {createLAGhost} from '../plate/la-ghost.js';
import {createSavedTrailRecord} from '../plate/pass-app-trail-record.js';
import {fitReplayPage} from '../plate/character-path-replay.js';
import {cityView} from '../plate/la-map.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {enterLACabinet} from '../plate/la-cabinet.js';

const trip='4142'.repeat(8);
const pose=(tMs,xMm,yMm)=>({xMm,yMm,zMm:0,yawMrad:0,tMs});
const row=(point,index)=>({trip,index,segment:0,point,source:'Imported Comma capture'});
const packet=(start,positions,segment=0)=>({schema:'wf.comma.live.v1',state:'live',next:start+positions.length,
  chunk:{schema:'wf.comma.trail.v1',trip,segment,start,
    samples:positions.map(([x,y],i)=>pose((i+start)*250,x,y))}});
function close(a,b){assert.ok(Math.abs(a-b)<1e-6,JSON.stringify([a,b]));}

test('only the physical LA cabinet paints the display, with manual placement and a detachable face',()=>{
  const frames=new Set(),calls=[],changes=[];
  const win={performance:{now:()=>0},requestAnimationFrame:fn=>{frames.add(fn);return fn;},cancelAnimationFrame:fn=>frames.delete(fn)};
  const ctx=new Proxy({},{get:(obj,key)=>obj[key]??(()=>{if(key==='drawImage')calls.push(key);})});
  const bitmap=()=>({width:864,height:576,getContext:()=>ctx});
  const doc=Object.assign(new EventTarget(),{defaultView:win,createElement(type){assert.equal(type,'canvas');return bitmap();}});
  const host={ownerDocument:doc,append:assert.fail};
  const path=createLAPath();
  const map=mountLAStart(host,path,()=>changes.push(map.caption()));
  assert.equal(map.place(.25,.5),false);
  const texture=Object.assign(new EventTarget(),{image:bitmap()});
  map.connectScreen(texture);assert.equal(texture.needsUpdate,true);
  assert.equal(map.place(.25,.5),true);
  assert.equal(map.place(1.2,.5),false);assert.equal(map.mode,'start');
  assert.match(map.caption(),/Manual start/);
  const origin=path.start;
  path.observe(latestCommaInput(packet(0,[[0,0],[1000,1000]])).input);
  map.refresh();assert.equal(frames.size,0);
  assert.deepEqual(path.position(),{x:origin.x+1,y:origin.y-1});
  assert.equal(map.canFinish,true);
  map.setMode('finish');assert.equal(map.mode,'finish');
  assert.equal(map.place(.75,.5),true);close(path.position().y,origin.y);
  const draws=calls.length;
  texture.dispatchEvent(new Event('dispose'));
  path.observe(latestCommaInput(packet(2,[[2000,2000]])).input);
  map.refresh();assert.equal(calls.length,draws);
  assert.equal(path.points.length,3);
  map.connectScreen(texture);assert.ok(calls.length>draws);
  map.close();assert.equal(frames.size,0);assert.equal(map.place(.5,.5),false);
});

test('offline replay visits the same physical LA approach without enabling a feed, a live car or a seat',t=>{
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,drivingPreferences:{car:false}});
  t.after(()=>game.destroy());game.start({mode:'play'});
  const before=game.getState(),d=game.driving;
  const cabinet=enterLACabinet(game,{recorded:true});
  assert.equal(cabinet.id,'la-cabinet');
  const after=game.getState(),shown=cabinet.display(after,true);
  assert.deepEqual([after.actor.x,after.actor.y,after.actor.z],[260,430,-60]);
  assert.equal(after.map,before.map);assert.equal(shown.map.space,before.map.space);
  assert.equal(shown.mapId,'la-cabinet');
  assert.equal(shown.drivingBodies,undefined);
  assert.equal(d.enabled,false);assert.equal(d.pose,null);
  assert.equal(d.camera,null);assert.equal(d.mounted,false);assert.equal(d.available,false);
  assert.equal(cabinet.display(after,false),after);
});

test('the same LA cabinet can attach a confirmed car after a replay without replacing the avatar or its arrival',t=>{
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());game.start({mode:'play'});
  const d=game.driving,cabinet=enterLACabinet(game,{recorded:true});
  const same=game.getState(),player={...same.actor};
  assert.equal(cabinet.locateCar(),false);
  assert.ok(d.park(same));
  assert.equal(d.camera,null);assert.equal(d.mounted,false);
  assert.ok(cabinet.locateCar());
  assert.deepEqual([d.pose.x,d.pose.y,d.pose.z],[308,430,-60]);
  assert.deepEqual(game.getState().actor,player);
  assert.equal(game.getState().arrival,same.arrival);
  assert.equal(d.camera,null);assert.equal(d.mounted,false);
  d.markStale();
  assert.equal(cabinet.locateCar(),false);assert.equal(d.pose,null);
});

test('an open replay keeps its manual endpoints and playback clock through a parked loss and a second explicit visit',()=>{
  const win={performance:{now:()=>0},requestAnimationFrame:()=>1,cancelAnimationFrame(){}};
  const ctx=new Proxy({},{get:(o,k)=>o[k]??(()=>{})});
  const bitmap=()=>({width:864,height:576,getContext:()=>ctx});
  const doc=Object.assign(new EventTarget(),{defaultView:win,createElement:bitmap});
  const path=createLAPath(),live=createLAPath();
  path.observe(latestCommaInput(packet(0,[[0,0],[1000,1000]])).input);
  let frames=0;
  const ghost={id:'retained',path,frame(){frames++;return {playing:true};},toggle:assert.fail,suspend(){}};
  const map=mountLAStart({ownerDocument:doc},null,()=>{},{ghost});
  map.connectScreen(Object.assign(new EventTarget(),{image:bitmap()}));
  assert.ok(map.place(.4,.3));map.setMode('finish');assert.ok(map.place(.6,.5));
  const start=path.start,finish=path.position(),prior=frames;
  assert.deepEqual(map.choices().map(c=>c.label),['Replay 1']);
  map.addCar(live);
  assert.ok(frames>prior);assert.deepEqual(map.choices().map(c=>c.label),['Replay 1','Car']);
  assert.ok(map.choices()[1].selected);
  map.removeCar();
  assert.ok(map.selectedReplay);assert.equal(map.choices().length,1);
  map.addCar(live);map.addCar(live);
  assert.equal(map.choices().length,2);
  live.observe(latestCommaInput(packet(0,[[0,0],[2000,0]])).input);map.refresh();
  assert.deepEqual(path.start,start);assert.deepEqual(path.position(),finish);
  assert.equal(live.points.length,2);
  map.choices()[0].pick();map.setMode('finish');
  assert.equal(map.mode,'finish');
  map.removeCar();assert.ok(map.selectedReplay);assert.equal(map.mode,'finish');
  assert.deepEqual(path.start,start);assert.deepEqual(path.position(),finish);
  map.close();
});

test('multiple observations with overlap share a draw clock but expose only horizontal geometry to LA',()=>{
  const burst=packet(0,[[1,2],[2,3],[3,4]]);
  burst.chunk.samples[0].telemetry={speedMmps:20,gear:'drive',standstill:false,pitchMrad:0};
  const route=createLAPath();
  route.observe(latestCommaInput(burst).input);
  assert.equal(route.points.length,3);
  assert.ok(route.points.every(p=>!('telemetry' in p)&&!('trip' in p)&&!('zMm' in p)));
  const replacement=createLAPath();
  route.place(500,10);route.finish(1500,-500);
  replacement.copyPlacement(route);
  for(const p of route.points){
    const a=route.position(p),b=replacement.position(p);
    close(a.x,b.x);close(a.y,b.y);
  }
});

test('a window draws every offset but keeps a single newest car pose',()=>{
  const input=packet(0,[[0,0],[1,1000],[2,2000]]),raw=structuredClone(input);
  const track=createLAPath(),first=latestCommaInput(input);
  assert.deepEqual(first.input.sample,input.chunk.samples.at(-1));
  assert.ok(track.observe(first.input));
  assert.equal(track.observe(first.input),false);
  const tail=latestCommaInput(packet(2,[[2,2000],[3,3000],[4,4000]]),first.cursor);
  assert.ok(track.observe(tail.input));
  assert.ok(track.observe(latestCommaInput(packet(9,[[8,8000]])).input));
  assert.deepEqual(track.points.map(p=>p.index),[0,1,2,3,4,9]);
  assert.deepEqual(track.points.map(p=>p.move),[true,false,false,false,false,true]);
  assert.deepEqual(track.points.map(p=>p.x),[0,1,2,3,4,8]);
  assert.equal(track.observe(tail.input),false);
  assert.deepEqual(input,raw);
});

test('manual translation, uniform scaling and rotation apply identically before and after new data',()=>{
  const track=createLAPath();
  assert.deepEqual(track.position(),cityView);
  assert.equal(track.finish(1,2),false);
  track.place(500,600);
  track.observe(latestCommaInput(packet(0,[[0,0],[1000,0]])).input);
  const original=structuredClone(track.points);
  assert.equal(track.finish(500,600),false);
  assert.equal(track.finish(502,600),true);
  close(track.scale,2);close(track.heading,Math.PI/2);
  assert.deepEqual(track.position(),{x:502,y:600});
  assert.deepEqual(track.points,original);
  track.observe(latestCommaInput(packet(2,[[1000,1000]])).input);
  assert.deepEqual(track.position(),{x:502,y:602});
  track.place(-30,10);
  assert.deepEqual(track.position(),{x:-28,y:12});
  assert.deepEqual(track.position(track.points[0]),{x:-30,y:10});
  const frozen=structuredClone(track.points);
  assert.equal(track.finish(Infinity,9),false);
  assert.deepEqual(track.points,frozen);
  track.observe(latestCommaInput(packet(0,[[100000,19000]],1)).input);
  assert.equal(track.points.at(-1).move,true);
  assert.deepEqual(track.position(),{x:-28,y:12});
});

test('two independent replays can share both endpoints but never a clock or a recording write',()=>{
  const a=[pose(20,100,0),pose(270,200,800),pose(520,1100,0)].map(row);
  const b=[pose(500,0,0),pose(750,0,5000),pose(1000,0,10000)].map(row);
  const before=JSON.stringify([a,b]);
  const left=createLAGhost(createSavedTrailRecord(a,[]),{id:'a',label:'A'});
  const right=createLAGhost(createSavedTrailRecord(b,[]),{id:'b',label:'B'});
  for(const ghost of [left,right]){
    assert.ok(ghost.path.place(15,52)); assert.ok(ghost.path.finish(90,107));
    assert.deepEqual(ghost.frame(400).marker,{x:15,y:52});
  }
  right.toggle();
  assert.equal(right.frame(650).time,500);
  assert.equal(left.frame(650).time,270);
  assert.deepEqual(left.frame(900).marker,{x:90,y:107});
  right.toggle();right.frame(1100);
  assert.equal(right.frame(1350).time,750);
  right.suspend();
  assert.equal(right.frame(9900).time,750);
  assert.deepEqual(right.frame(10150).marker,{x:90,y:107});
  assert.equal(JSON.stringify([a,b]),before);
});

test('avatar return resumes two independent layers, while explicit reopen restarts only the chosen recording',()=>{
  const events=new EventTarget();
  const win={performance:{now:()=>0},cancelAnimationFrame:assert.fail};
  const host={ownerDocument:Object.assign(events,{defaultView:win,createElement:()=>({getContext:()=>({})})})};
  const raw=[pose(20,0,0),pose(270,200,800),pose(520,1100,0)].map(row);
  const make=id=>createLAGhost(createSavedTrailRecord(raw,[]),{id});
  const a=make('a'),b=make('b');
  a.path.place(25,50);a.path.finish(50,150);b.path.place(11,18);b.path.finish(12,40);
  const first=mountLAStart(host,createLAPath(),()=>{});
  first.add(a);first.add(b);
  a.frame(0);b.frame(0);b.toggle();
  assert.equal(a.frame(250).time,270);assert.equal(b.frame(250).time,20);
  const resume=first.recordings();
  first.close();
  assert.deepEqual(first.choices(),[]);
  assert.deepEqual(first.recordings(),[]);
  const second=mountLAStart(host,createLAPath(),()=>{},{resume});
  assert.deepEqual(second.choices().map(c=>c.label),['Car','Replay 1','Replay 2']);
  const [r,s]=second.recordings();
  assert.equal(r.frame(12000).time,270);
  assert.equal(s.frame(12000).playing,false);
  assert.equal(r.frame(12050).time,320);
  const again=second.recordings();second.close();
  const replacement=make('a');
  const offline=mountLAStart(host,null,()=>{},{resume:again,ghost:replacement});
  assert.deepEqual(offline.recordings(),[replacement,b]);
  assert.equal(replacement.frame(24000).time,20);
  close(replacement.path.scale,a.path.scale);close(replacement.path.heading,a.path.heading);
  assert.deepEqual(replacement.path.start,a.path.start);
  assert.equal(b.frame(24000).playing,false);
  offline.close();
  const empty=mountLAStart(host,createLAPath(),()=>{});
  assert.deepEqual(empty.recordings(),[]);empty.close();
});

test('missing originals and forecast tails never become an observed ghost',()=>{
  const raw=[row(pose(0,0,0),0),row(pose(500,1000,400),2)];
  const original=createSavedTrailRecord(raw,[]);
  const ghost=createLAGhost({...original,endTime:100000},{id:'A',label:'A'});
  assert.deepEqual(ghost.path.points.map(p=>p.move),[true,true]);
  assert.equal(ghost.path.fitted,false);
  assert.ok(ghost.frame(0).marker);
  assert.equal(ghost.frame(250).marker,null);
  assert.equal(ghost.frame(500).ended,true);
  assert.equal(ghost.frame(1000).time,500);
  assert.throws(()=>createLAGhost(createSavedTrailRecord([row({tMs:10},0)],[]),{}),/No saved positions/);
});

test('a fit-only drive is identified separately and excludes forecasts',()=>{
  const artifact=fitReplayPage([pose(0,0,0),pose(250,1000,0),pose(500,2000,0)]);
  const record=createSavedTrailRecord([],[{start:0,artifact}]);
  const ghost=createLAGhost(record,{id:'B',label:'B'});
  assert.ok(ghost.path.fitted);
  assert.ok(ghost.frame(2000).marker);
  assert.equal(ghost.frame(2700).time,500);
  assert.equal(ghost.frame(2700).playing,false);
});
