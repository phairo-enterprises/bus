import test from 'node:test';
import assert from 'node:assert/strict';
import {platesInBounds,solidsInBounds} from '../plate/tectonic-plates.js';

const slab=(id,x,z,size=8)=>({id,minX:x,minZ:z,maxX:x+size,maxZ:z+size});
const rigid=(id,x,z)=>({id,x,z,halfWidth:4,halfDepth:3,top:8});
const ids=iter=>Array.from(iter,p=>p.id);
const remote=()=>Array.from({length:36},(_,i)=>slab('remote'+i,40000,i*16));

test('repeated cells still check exact bounds, dynamic plates and changes in array identity',()=>{
  const drift={...slab('moving city',2000,0),drifting:true},home=slab('housing',1,0);
  const rider={...slab('mobile',1,0),hp:1};
  const first=slab('first',0,0),last=slab('last',80,0);
  const map={space:{plates:[first,last,drift,...remote()],housingPlates:[home],movingPlates:[rider]}};
  const at=(x,z=1)=>ids(platesInBounds(map,x,x,z,z));
  assert.deepEqual(at(4),['first','housing','mobile']);
  assert.deepEqual(at(83),['last']);
  assert.deepEqual(at(2004),['moving city']);
  Object.assign(drift,slab(drift.id,0,0));
  rider.hp=0;home.maxZ=0;
  assert.deepEqual(at(4),['moving city','first']);
  assert.deepEqual(at(2004),[]);
  map.space.plates=[slab('replacement',0,0),...remote()];
  assert.deepEqual(at(4),['replacement']);
});

test('alternating recording, motion and third-party bounds preserve order across a suspended query',()=>{
  const large=slab('large',-8192,-8192,16384);
  const fixed=slab('fixed',0,0,800),seam=slab('seam',-520,-40,42);
  const map={space:{plates:[fixed,seam,large,fixed,...remote()]}};
  const sweep=()=>platesInBounds(map,-512,512,-512,512);
  const wanted=['large','seam','fixed'];
  for(let n=0;n<4;n++){
    assert.deepEqual(ids(sweep()),wanted);
    assert.deepEqual(ids(platesInBounds(map,0,0,0,0)),['large','fixed']);
  }
  const held=sweep();
  assert.equal(held.next().value,large);
  for(const x of [-9000,0,600,1000,1700,2400])Array.from(platesInBounds(map,x,x,0,0));
  assert.deepEqual(ids(held),['seam','fixed']);
  assert.deepEqual(ids(sweep()),wanted);
  assert.deepEqual(ids(platesInBounds(map,1,-1,0,0)),[]);
  assert.deepEqual(ids(platesInBounds(map,-1e7,1e7,-1e7,1e7)),map.space.plates.map(p=>p.id));
});

test('cached samples follow moving solids in and out, with independent box and round collections',()=>{
  const far=remote().map(p=>rigid(p.id,p.minX,p.minZ));
  const box={...rigid('counter',-4096,0),drifting:true},ball={...rigid('orb',0,0),drifting:true};
  const map={space:{solids:[rigid('fixed',0,0),box,...far],roundSolids:[ball,...far]}};
  const sample=()=>[ids(solidsInBounds(map,-1,1,0,0)),ids(solidsInBounds(map,-1,1,0,0,map.space.roundSolids))];
  assert.deepEqual(sample(),[['fixed'],['orb']]);
  box.x=5;ball.z=4;
  assert.deepEqual(sample(),[['counter','fixed'],[]]);
  box.halfWidth=3;ball.halfDepth=4;
  assert.deepEqual(sample(),[['fixed'],['orb']]);
});
