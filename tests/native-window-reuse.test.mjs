import test from 'node:test';
import assert from 'node:assert/strict';
import {captureNativeWindow} from '../plate/native-replay-geometry.js';
import {PLATE_SCALE,compileMovement,MOVEMENT_COMPONENTS} from '../plate/plate-movement.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {replayDigest} from '../plate/replay-digest.js';

function court(){
  const slab={id:'main',minX:-25,maxX:25,minZ:-50,maxZ:50,floor:35,thickness:5,gradeX:2,gradeZ:3,
    contact:{traction:12,turnTicks:19},corners:[[-25,-50],[25,-50],[25,50],[-25,50]],
    nookTrack:{from:[0,1,2],to:[3,4,5],next:['branch'],entry:true}};
  const cube={x:5,z:2,halfWidth:8,halfDepth:6,top:42,drifting:true};
  return {id:'backup-strats',space:{floor:24,radius:7,contact:{traction:12,turnTicks:25},
    gravityFluid:{traction:14,turnTicks:21,bottom:15,acceleration:14},
    plates:[slab,{...slab,id:'duplicate',corners:null,nookTrack:undefined}],
    movingPlates:[{...slab,id:'moving',hp:1}],housingPlates:[{...slab,id:'housing',drifting:true}],
    solids:[cube],roundSolids:[{...cube,shape:'triangle',bottom:50,vertices:[[4,5,5],[7,6,5],[1,1,3]]}]}};
}
const actor={x:0,y:0,z:0,vx:0,vy:0,vz:0,lookX:0,lookZ:-1024};
const abilities={groundJump:true,airJump:true,groundDash:true,airDash:true};
const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const capture=(map,history,maxX=4096,body=actor,component=plan)=>history.prepare(body,component,map,maxX,abilities,null,1,1);
function check(map,h,maxX,body){
  const actual=capture(map,h,maxX,body),{layout,positions}=captureNativeWindow(map,maxX,body);
  assert.equal(actual.boundary,undefined);
  const digest=replayDigest(layout);
  assert.equal(actual.geometry.layout?.digest??actual.geometry.digest,digest);
  assert.equal(JSON.stringify(actual.geometry.layout?.data??actual.geometry.data),layout);
  if(positions.length){
    assert.deepEqual(actual.geometry.data.positions,positions);
    assert.equal(actual.geometry.digest,replayDigest(JSON.stringify({layout:digest,positions})));
  }
}
test('repeated sweeps avoid serializing unchanged terrain while retaining every moving coordinate',t=>{
  const map=court(),history=nativeMovementHistory();
  const stringify=JSON.stringify;
  let encodes=0;
  t.mock.method(JSON,'stringify',(value,...args)=>{
    if(value?.bounds && value?.space?.plates)encodes++;
    return stringify(value,...args);
  });
  const samples=[];
  for(let tick=0;tick<50;tick++){
    map.space.housingPlates[0].minX+=0.25;map.space.movingPlates[0].floor++;
    samples.push(capture(map,history).geometry);
  }
  assert.equal(encodes,1);
  assert.equal(new Set(samples.map(g=>g.digest)).size,50);
  assert.equal(samples[0].data.positions[0],-24.75);
  assert.equal(samples[49].data.positions.at(-1),85);
});

test('exact replay window always agrees with a fresh layout after in-place edits and owner changes',()=>{
  const m=court(),s=m.space,a=s.plates[0],h=nativeMovementHistory();
  let b=actor,maxX=4096;
  const compare=()=>check(m,h,maxX,b);
  compare();
  for(const change of [
    ()=>s.floor++,()=>s.radius++,()=>s.contact.turnTicks++,()=>s.contact.traction++,
    ()=>s.gravityFluid.bottom++,()=>s.gravityFluid.acceleration++,()=>s.gravityFluid.traction++,
    ()=>s.gravityFluid.turnTicks++,()=>s.gravityFluid=null,()=>delete s.gravityFluid,
    ()=>a.floor++,()=>a.minX++,()=>a.maxZ--,()=>a.minZ++,()=>a.maxX++,()=>a.thickness++,
    ()=>a.gradeX++,()=>a.gradeZ++,()=>a.id='edited',()=>a.drifting=true,
    ()=>a.corners[2][0]--,()=>a.nookTrack.from[0]++,()=>a.nookTrack.to[1]++,
    ()=>a.nookTrack.next.push('placed'),()=>a.nookTrack.entry=false,()=>a.contact.traction++,
    ()=>s.plates.reverse(),()=>s.housingPlates[0].gradeX++,
    ()=>s.movingPlates[0].thickness++,()=>s.movingPlates[0].hp=0,
    ()=>s.housingPlates.push(s.plates.pop()),()=>s.housingPlates[0].minX=1000,
    ()=>s.solids[0].x++,()=>s.solids[0].z--,()=>s.solids[0].halfWidth++,
    ()=>s.solids[0].halfDepth--,()=>s.solids[0].top++,()=>s.solids[0].drifting=false,
    ()=>s.roundSolids[0].vertices[0][1]++,()=>s.roundSolids[0].bottom++,
    ()=>s.roundSolids[0].shape='column',()=>s.roundSolids.splice(0,1),
    ()=>s.solids=[],()=>maxX++,()=>b={...actor,x:256*PLATE_SCALE},()=>b={...actor,z:-256*PLATE_SCALE},
    ()=>s.plates=[],()=>s.housingPlates=[]
  ]){change();compare();compare();}
  s.walls=[{}];
  assert.match(capture(m,h).boundary,/Unsupported chamber walls/);
});

test('frozen owners with mutable nested movement settings still detect component edits',()=>{
  const map=court(),h=nativeMovementHistory(),custom=Object.freeze(structuredClone(plan));
  assert.ok(capture(map,h,4096,actor,custom).geometry);
  custom.gears[0].limit++;
  assert.match(capture(map,h,4096,actor,custom).boundary,/Unsupported movement component/);
  assert.ok(capture(map,h).geometry);
});
