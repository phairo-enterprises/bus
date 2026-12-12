import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_SCALE as S,spawnPlateBody,stepPlateBody} from '../plate/plate-movement.js';
import {plateContains,plateFloorAtFixed} from '../plate/tectonic-plates.js';
import {nookTrackPlates} from '../plate/nook-tracks.js';

const byId=new Map(nookTrackPlates.map(p=>[p.id,p]));
const length=([a,b])=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function step(from,to,x,z,stick){
  const map={space:{plates:[from,to],minX:-1e6,minZ:-1e6,maxZ:1e6,radius:16,floor:430,
    gravityFluid:{bottom:430,traction:1024},solids:[]},platforms:[]};
  const plan={id:'walk',stride:16,gravity:3,leap:108};
  const body=Object.assign(spawnPlateBody(0,0,map),{x,z,y:plateFloorAtFixed(from,x,z,S),grounded:true});
  stepPlateBody(body,{stick:{...stick,strength:1024}},plan,map,1e6*S);
  return body;
}

test('a step across each shared board lip keeps both motion components and follows the floor in either direction',()=>{
  for(const p of nookTrackPlates)for(const id of p.nookTrack.next){
    const q=byId.get(id),end=p.corners.slice(1,3),start=[q.corners[0],q.corners[3]];
    const [a,b]=length(end)<length(start)?end:start;
    const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
    const side=Math.sign(dx*(q.nookTrack.to[2]-a[1])-dz*(q.nookTrack.to[0]-a[0]));
    for(const sign of [-1,1]){
      const [from,to]=sign>0?[p,q]:[q,p],label=from.id+' to '+to.id;
      const nx=-dz*sign*side/span,nz=dx*sign*side/span;
      // Cross a fifth of the way along the shorter edge, including split lips.
      const x=Math.round((a[0]+dx/5-nx/4)*S),z=Math.round((a[1]+dz/5-nz/4)*S);
      const stick={x:Math.round(nx*1024),z:Math.round(nz*1024)};
      const tx=x+stick.x*S/1024,tz=z+stick.z*S/1024;
      assert.ok(plateContains(from,x,z,S)&&plateContains(to,tx,tz,S),label);
      const body=step(from,to,x,z,stick);
      assert.deepEqual([body.x,body.y,body.z,body.grounded,body.vy],
        [tx,plateFloorAtFixed(to,tx,tz,S),tz,true,0],label);
    }
  }
});

test('a link cannot connect a gap, height step or path past the shared endpoint',()=>{
  function board(id,left,right,near,far,y){
    return {id,corners:[[left,near],[left,far],[right,far],[right,near]],minX:left,maxX:right,
      minZ:near,maxZ:far,floor:y,gradeZ:10,thickness:8,
      nookTrack:{from:[0,y,near],to:[0,y+10,far],next:id==='a'?['b']:[]}};
  }
  const from=board('a',-10,10,-20,0,100);
  for(const [name,to] of [
    ['gap',board('b',-10,10,.25,20,110)],
    ['drop',board('b',-10,10,0,20,111)],
    ['unshared half',board('b',-10,0,0,20,110)]
  ]){
    const body=step(from,to,S/4,-S/4,{x:-600,z:830});
    assert.ok(plateContains(to,body.x,body.z,S),name);
    assert.equal(body.grounded,false,name);
  }
});

for(const [name,x,z,keys,air] of [
  ['one fixed step before the rounding boundary',884,2043.5+9/S,['forward','crawl'],false],
  ['one fixed step later',884,2043.5+10/S,['forward','crawl'],false],
  ['diagonal approach',888,2051,['forward','left'],false],
  ['exposed side',906,2045,['forward'],true]
])test('walking up Peer, '+name,t=>{
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:1024,rightZ:0}),requestFrame:()=>0,cancelFrame:()=>{}});
  t.after(()=>game.destroy());game.start({mode:'play'});
  const from=byId.get('nook-peer-1-6'),to=byId.get('nook-peer-1-5');
  const floor=(p,x,z)=>plateFloorAtFixed(p,x*S,z*S,S)/S;
  assert.ok(game.placeActor({x,y:floor(from,x,z),z},{arrival:true}));
  for(const key of keys)game.press(key,true);
  for(let tick=0;tick<80;tick++){
    game.step();
    const a=game.getState().actor;
    if(plateContains(from,a.x*S,a.z*S,S)){assert.ok(a.grounded);continue;}
    assert.equal(plateContains(to,a.x*S,a.z*S,S),!air);
    if(air)assert.ok(!a.grounded&&a.vy<0);
    else assert.deepEqual([a.grounded,a.vy,a.y],[true,0,floor(to,a.x,a.z)]);
    return;
  }
  assert.fail('missing departure from the starting board');
});
