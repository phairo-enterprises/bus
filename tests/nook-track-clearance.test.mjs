import test from 'node:test';
import assert from 'node:assert/strict';
import {worldSpace} from '../plate/world-landmarks.js';
import {plateContains,plateFloorAt,platesAtFixed,solidsInBounds} from '../plate/tectonic-plates.js';
import {unitsPerMetre} from '../plate/community-geometry.js';

const map={space:worldSpace};
const tracks=worldSpace.plates.filter(p=>p.nookTrack);
const incoming=p=>[p.corners[0],p.corners[3]];
const outgoing=p=>[p.corners[1],p.corners[2]];
const byId=new Map(tracks.map(p=>[p.id,p]));
const pointKey=point=>point.join(',');

test('switch cues match the physical alternate half-lip and merge; every basin receiver flares',()=>{
  for(const p of tracks){
    const {next,branchSide,width,detail}=p.nookTrack;
    if(next.length===2){
      const alternate=byId.get(next[1]);
      const edge=branchSide===-1?0:1;
      assert.ok(branchSide===-1 || branchSide===1,p.id);
      assert.deepEqual(incoming(alternate)[edge],outgoing(p)[edge],p.id);
      const second=byId.get(alternate.nookTrack.next[0]);
      const merged=byId.get(second.nookTrack.next[0]);
      assert.equal(merged.nookTrack.rejoin,true,p.id);
    }
    if(detail==='runout'){
      const [[x,z],[x2,z2]]=outgoing(p);
      assert.ok(Math.hypot(x2-x,z2-z)>width*1.15,p.id);
    }
  }
});

// Apart from a switch, one full-width entering lip meets one departing lip.
// At a switch, two nonoverlapping half-lips exactly cover the full-width one.
test('all nook decks are convex and every route joint covers the same cross-section at the same height',()=>{
  const joints=new Map();
  function joint(position){
    const key=pointKey(position);
    if(!joints.has(key))joints.set(key,{arrive:[],leave:[],height:position[1]});
    return joints.get(key);
  }
  for(const p of tracks){
    const {from,to,next}=p.nookTrack;
    const turns=p.corners.map(([x,z],i)=>{
      const b=p.corners[(i+1)%4],c=p.corners[(i+2)%4];
      return (b[0]-x)*(c[1]-b[1])-(b[1]-z)*(c[0]-b[0]);
    });
    assert(turns.every(n=>n>0)||turns.every(n=>n<0),p.id);
    joint(from).leave.push({edge:incoming(p),plate:p});
    joint(to).arrive.push({edge:outgoing(p),plate:p});
    for(const nextId of next)assert.deepEqual(byId.get(nextId)?.nookTrack.from,to,p.id);
    if(!next.length)assert([...platesAtFixed(map,to[0],to[2],1)].some(q=>
      q.region==='basin-skin' && plateFloorAt(q,to[0],to[2])===to[1]),p.id);
  }
  for(const {arrive,leave,height} of joints.values()){
    if(!arrive.length||!leave.length)continue;
    const [single,rest]=arrive.length===1?[arrive,leave]:[leave,arrive];
    assert.equal(single.length,1);
    assert(rest.length===1||rest.length===2);
    const full=single[0].edge,id=single[0].plate.id;
    const [a,b]=full,delta=[b[0]-a[0],b[1]-a[1]];
    const key=p=>(p[0]-a[0])*delta[0]+(p[1]-a[1])*delta[1];
    const pieces=rest.map(r=>r.edge).sort((l,r)=>key(l[0])-key(r[0]));
    assert.deepEqual(pieces[0][0],a,id);
    assert.deepEqual(pieces.at(-1)[1],b,id);
    if(pieces.length===2){
      assert.deepEqual(pieces[0][1],pieces[1][0],id);
      assert.deepEqual(pieces[0][1],[(a[0]+b[0])/2,(a[1]+b[1])/2],id);
    }
    for(const {edge:[start,end],plate} of [...arrive,...leave])for(let j=0;j<=4;j++){
      const x=start[0]+(end[0]-start[0])*j/4,z=start[1]+(end[1]-start[1])*j/4;
      assert(Math.abs(plateFloorAt(plate,x,z)-height)<.001,plate.id);
    }
  }
});

test('descending spheres have body clearance through the existing terrain and past separate runs',()=>{
  const radius=worldSpace.radius,tolerance=.6;
  // The two arms of the same switch meet and fork, so their joined edges
  // can touch the outside of the rider. Their beds must clear the center.
  const runId=id=>id.replace(/-(fork-[12]|approach|\d+)$/,'');
  const runs=new Map(tracks.map(p=>[p,runId(p.id)]));
  for(const p of tracks){
    const {from,to,next}=p.nookTrack,dx=to[0]-from[0],dz=to[2]-from[2],length=Math.hypot(dx,dz);
    const count=Math.max(1,Math.ceil(length/(unitsPerMetre*.25)));
    for(let j=0;j<=count;j++){
      const x=from[0]+dx*j/count,z=from[2]+dz*j/count,feet=plateFloorAt(p,x,z);
      assert(plateContains(p,x,z),p.id);
      for(const offset of [0,-radius/2,radius/2,-radius,radius]){
        const px=x-dz/length*offset,pz=z+dx/length*offset;
        for(const q of platesAtFixed(map,px,pz,1)){
          if(q===p||next.includes(q.id)||q.nookTrack?.next.includes(p.id))continue;
          if(offset!==0 && runs.get(q)===runs.get(p))continue;
          const top=plateFloorAt(q,px,pz);
          const occupied=Math.min(feet-top,top+q.thickness-(feet-32));
          assert(occupied<tolerance,p.id+' intersects '+q.id);
        }
      }
      for(const solid of solidsInBounds(map,x-radius,x+radius,z-radius,z+radius)){
        const ox=Math.max(0,Math.abs(x-solid.x)-solid.halfWidth),oz=Math.max(0,Math.abs(z-solid.z)-solid.halfDepth);
        if(Math.hypot(ox,oz)>=radius-.5)continue;
        assert(Math.min(feet-solid.top,worldSpace.floor-feet+32)<tolerance,p.id+' intersects a solid');
      }
    }
  }
});
