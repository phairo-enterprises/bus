import test from 'node:test';
import assert from 'node:assert/strict';
import {captureNativeWindow} from '../plate/native-replay-geometry.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';

const origin={x:0,z:0};
const capture=(map,prior,body=origin)=>captureNativeWindow(map,4096,body,prior);
const retain=({layout})=>({raw:layout,data:JSON.parse(layout)});
const deck=id=>({id,minX:0,maxX:16,minZ:0,maxZ:16,floor:9,thickness:1});
const box=()=>({x:8,z:8,halfWidth:3,halfDepth:4,top:9});
const scene=()=>({space:{floor:9,radius:2,plates:[],housingPlates:[],movingPlates:[],solids:[],roundSolids:[]}});

test('last-row edits inside frozen owners cannot reuse an older collision layout',()=>{
  const map=scene(),s=map.space;
  const rail=Object.freeze({from:[1,2,3],to:[4,5,6],next:['east','west'],entry:true});
  const surface=Object.freeze({...deck('rail'),nookTrack:rail,corners:[[0,0],[16,0],[16,16],[0,16]]});
  const facet=Object.freeze({...box(),shape:'triangle',bottom:12,vertices:[[1,2,3],[4,5,6],[7,8,9]]});
  s.plates.push(deck('first'),surface);
  s.roundSolids.push({...box(),shape:'sphere',bottom:12},facet);
  let prior=retain(capture(map));
  for(const edit of [
    ()=>surface.corners[3][1]--,()=>rail.to[2]++,()=>rail.next.reverse(),
    ()=>facet.vertices[2][2]--,()=>facet.vertices.reverse(),()=>rail.next.splice(0,2)
  ]){
    edit();
    const result=capture(map,prior);
    assert.notEqual(result.layout,prior.raw);
    assert.deepEqual(result,capture(map));
    assert.equal(JSON.stringify(prior.data),prior.raw);
    prior=retain(result);
  }
});

test('owner precedence, duplicate references and live position order survive equal-count swaps',()=>{
  const map=scene(),s=map.space,shared={...deck('shared'),hp:1},home=deck('home');
  const a={...deck('a'),hp:1,floor:20},b={...deck('b'),hp:1,floor:30};
  s.plates.push(shared);
  s.housingPlates.push(home,shared);
  s.movingPlates.push(b,shared,a);
  const before=capture(map),prior=retain(before);
  const ids=rows=>rows.map(p=>p.id);
  assert.deepEqual(ids(prior.data.space.housingPlates),['shared','home','shared','shared']);
  assert.deepEqual(ids(prior.data.space.movingPlates),['b','a']);
  s.movingPlates.reverse();
  s.housingPlates.reverse();
  const swap=capture(map,prior);
  assert.notEqual(swap.layout,before.layout);
  assert.deepEqual(swap,capture(map));
  assert.deepEqual(swap.positions.filter((_,i)=>i%5===4),[9,9,9,9,20,30]);
  const retained=retain(swap);
  a.floor=45;home.maxZ=19;
  const moved=capture(map,retained);
  assert.equal(moved.layout,swap.layout);
  assert.deepEqual(moved,capture(map));
  assert.equal(moved.positions[13],19);
  assert.equal(moved.positions[24],45);
  assert.equal(swap.positions[24],20);
  a.hp=0;
  s.movingPlates.push({...a,hp:1,id:'replacement'});
  const replaced=capture(map,retained);
  assert.deepEqual(replaced,capture(map));
  assert.deepEqual(ids(retain(replaced).data.space.movingPlates),['b','replacement']);
});

test('drifting edges use inclusive bounds and each collision collection keeps its own cap',()=>{
  const map=scene(),s=map.space;
  const a={...box(),x:515,drifting:true},b={...box(),x:-516,drifting:true};
  s.solids.push(a,b);
  const prior=retain(capture(map));
  assert.deepEqual(prior.data.space.solids.map(p=>p.x),[515]);
  a.x++;b.x++;
  const changed=capture(map,prior);
  assert.deepEqual(changed,capture(map));
  assert.deepEqual(retain(changed).data.space.solids.map(p=>p.x),[-515]);
  const move={x:128*PLATE_SCALE,z:-128*PLATE_SCALE};
  const shifted=capture(map,retain(changed),move);
  assert.deepEqual(shifted,capture(map,null,move));
  assert.deepEqual(retain(shifted).data.bounds,[-256,768,-512,512]);
  for(const key of ['plates','housingPlates','movingPlates','solids','roundSolids']){
    const level=scene();
    const entry=i=>key==='solids'?box():key==='roundSolids'?{...box(),shape:'column',bottom:16}:{...deck(String(i)),hp:1};
    level.space[key]=Array.from({length:256},(_,i)=>entry(i));
    const full=retain(capture(level));
    assert.equal(full.data.space[key].length,256);
    level.space[key]=[...level.space[key],entry(256)];
    assert.throws(()=>capture(level,full),/Native collision window exceeds the recording limit/);
  }
});
