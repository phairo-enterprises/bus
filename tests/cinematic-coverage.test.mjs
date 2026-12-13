import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {cameraBasis} from '../plate/plate-camera.js';
import {cabinetHologram} from '../plate/cabinet-hologram.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const viewport={width:640,height:360};
function wall(z,x=0,w=2){
  const model=new T.Mesh(new T.PlaneGeometry(w,w),new T.MeshBasicMaterial({side:T.DoubleSide}));
  model.position.set(x,0,z);
  return {x,y:0,z,w,h:w,d:0,model};
}
function rig(){
  const camera=new T.PerspectiveCamera(48,viewport.width/viewport.height,.01,1000);
  const primary={x:0,y:0,z:-2};
  const lens={primary,cameraBasis:cameraBasis(camera),cabinetHologram:(o,u,n)=>cabinetHologram(o,u,n,T)};
  const events=[],context={};
  for(const op of ['clearRect','beginPath','moveTo','lineTo','closePath','fill','stroke','ellipse'])
    context[op]=(...values)=>events.push([op,...values]);
  const pane={getContext:()=>context};
  let time=0;
  function draw(solids,view=viewport,options={}){
    events.length=0;
    const stats=ObservationMap.draw(pane,{...lens,solids,...options},{viewport:view,time:time+=300,
      unitsPerMetre:1,projection:true,cinematic:true,hidePortrait:true});
    const buffers=[];
    ObservationMap.allocations([pane],{image(){},survey(){},buffer(_name,b){buffers.push(b);}});
    const [counts,source,last,fine]=buffers;
    const active=[];
    for(let i=0;i<counts.length;i++)if(counts[i])active.push(i,counts[i],source[i],last[i],counts[i]>=2?fine[i]:0);
    return {counts,output:{active,commands:events.slice(),drawn:stats.drawn,skipped:stats.skippedModels}};
  }
  return {primary,draw};
}

test('held coverage rechecks changes of source, blocker, depth and layout against a fresh projection',()=>{
  const shot=rig(),walls=Array.from({length:9},(_,i)=>wall(-3-.16*i));
  const target=wall(-8,.85,.12);
  function compare(solids,view){
    const next=shot.draw(solids,view);
    const fresh=rig().draw(solids,view);
    assert.deepEqual(next.output,fresh.output);
    return next;
  }
  const scene=[...walls,target];
  compare(scene);
  const held=compare(scene);
  assert.ok(held.output.skipped>0);
  let resets=0;
  const counts=held.counts;
  counts.fill=function(...args){resets++;return Uint8Array.prototype.fill.apply(this,args);};
  shot.primary.x=3;
  compare(scene);
  assert.equal(resets,0);
  compare([{x:1,y:0,z:-7,w:.1,h:.1,d:.1,round:true,color:0xff00ff},...scene]);
  const open=walls.slice(0,4);
  compare(open);
  compare(open);
  compare(open.slice(0,-1)); // A missing tail has no following query.
  assert.ok(resets>0);
  assert.equal(compare([walls[0],target]).output.skipped,0);
  walls[0].x=walls[0].model.position.x=4;
  compare(scene);
  walls[0].x=walls[0].model.position.x=0;
  walls[3].z=walls[3].model.position.z=-5;
  compare(scene);
  compare(scene,{width:360,height:640});
  compare(scene);
});

test('an interrupted pass or oversized sequence cannot publish a partial coverage history',()=>{
  const shot=rig(),scene=Array.from({length:5},(_,i)=>wall(-3-.16*i));
  shot.draw(scene);shot.draw(scene);shot.draw(scene);
  const changed=[scene[0],scene[1],wall(-3.32,.4),scene[3],scene[4]];
  let calls=0;
  assert.throws(()=>shot.draw(changed,viewport,{cabinetHologram(o,u,n){
    if(++calls===4)throw Error('interrupted');
    return cabinetHologram(o,u,n,T);
  }}),/interrupted/);
  assert.deepEqual(shot.draw(changed).output,rig().draw(changed).output);
  const heavy=Array(1100).fill(wall(-4,-1,.04));
  shot.draw(heavy);shot.draw(heavy);
  assert.deepEqual(shot.draw(scene).output,rig().draw(scene).output);
});
