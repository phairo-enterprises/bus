// Drive the mounted stick, action buttons and camera. Stop at the first
// missing landing. The movement adapter never writes actor coordinates.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {openRatLens} from '../plate/rat-course/cabinet.js';
import {eyeHeading} from '../plate/avatar-eye.js';
import {PLATE_SCALE as S,BASIS_SCALE as K} from '../plate/plate-movement.js';
import {platesAtFixed,plateFloorAtFixed} from '../plate/tectonic-plates.js';
import {command,controls} from './rat-atlas-walk.mjs';

const loop=JSON.parse(readFileSync(new URL('./rat-jungle-circuit.json',import.meta.url)));
const angles=new Map();
export function stick({x,z,strength}){
 // Saved integers name a cell on the unit circle. Re-normalizing its
 // rounded center can put the input one whole cell to either side. Pick
 // an angle inside the original cell before touching the analog control.
 const key=x+'/'+z+'/'+strength;
 if(angles.has(key))return angles.get(key);
 const u=Math.abs(x),v=Math.abs(z);
 const high=n=>Math.min(1,(n+.5)/K),low=n=>Math.max(0,(n-.5)/K);
 const a=Math.max(Math.acos(high(u)),Math.asin(low(v)));
 const b=Math.min(Math.acos(low(u)),Math.asin(high(v)));
 assert(a<=b,key);
 const angle=(a+b)/2,p=Math.sign(x)*Math.cos(angle),q=Math.sign(z)*Math.sin(angle);
 assert(Math.round(p*K)===x&&Math.round(q*K)===z,key);
 const pair=[-p*strength/K,-q*strength/K];
 angles.set(key,pair);return pair;
}
export async function circuit(mode='circuit'){
 const tour=mode==='circuit';
 if(!tour&&!['out','back'].includes(mode))throw Error('Choose circuit, out or back');
 const [keys,rows]=tour?[loop.keys,loop.rows]:controls['rat-087/everywhere-'+mode];
 const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,onDevice:()=>{}});
 game.start({mode:'play'});game.setRatRaceActive(true);
 const outside=game.getState(),lens=openRatLens(outside,'drive-rat-race',{seatView:true});
 try{
  assert(await lens.loadAtlas());assert(lens.selectLevel(tour?1:87,mode==='back',tour));assert(lens.focus());assert(lens.focus());
  const r=lens.walker,body=r.body,plan=lens.view().plan;
  assert.deepEqual(plan.map(q=>q.id),keys);
  lens.turn(eyeHeading(body)/.008,0);
  assert(lens.focus());
  const reached={},pose=()=>[body.x/S,body.y/S,body.z/S],contacts=new Set(),ties=[];
  let worst=0,air=0;
  for(const [i,row]of rows.entries()){
   const p=plan[i+1],cmd=command(row);
   for(let j=0;j<cmd.ticks;j++){
    const a=cmd.input(j);
    if(a.stick)lens.analog(...stick(a.stick));
    else lens.analog(0,0);
    lens.hold('jump',a.jump);lens.hold('dash',a.dash);lens.tick();
    if(!body.grounded)air++;
    if(r.phase!=='running'||body.warpSequence)throw Error('Walk stopped at '+p.id+' on tick '+r.clock);
   }
   const d=Math.hypot(p.x-body.x/S,p.y-body.y/S,p.z-body.z/S);
   let supported=r.support===p.support;
   if(!supported){
    // The 47 retaining wall and the 87 elbow share a top. The native
    // driver keeps the first plate. Require both at the exact resting height.
    const on=[...platesAtFixed(lens.world,body.x,body.z,S)].filter(q=>plateFloorAtFixed(q,body.x,body.z,S)===body.y);
    supported=on.some(q=>q.id===p.support)&&on.some(q=>q.id===r.support);
    if(supported)ties.push({id:p.id,expected:p.support,standing:r.support});
   }
   assert(r.body===body&&body.grounded&&supported&&d<=51,
    'Leg '+(i+1)+' to '+p.id+' expected '+p.support+' got '+r.support+' at '+pose()+' distance '+d);
   worst=Math.max(worst,d);
   if(!tour&&p.sharedWith)contacts.add(+p.sharedWith.slice(4,7));
   const stage=tour?Object.keys(loop.stages).find(k=>loop.stages[k][0]===i+1):
    p.sharedWith&&['001','025','038','099','100'].includes(p.sharedWith.slice(4,7))?p.id:null;
   if(stage){
    const state=lens.display(game.getState());
    assert.equal(state.map,lens.world);assert.equal(state.actor.x,body.x/S);
    assert.equal(state.race,null);assert.equal(lens.heat,null);
    if(tour)assert.equal(loop.stages[stage][2],r.clock);
    reached[stage]={id:p.id,tick:r.clock,on:r.support,area:r.district,next:state.ratLens.target?.id};
   }
  }
  if(!tour)assert.equal(contacts.size,99);
  assert.equal(lens.view().target,null);assert.deepEqual(outside.actor,game.getState().actor);
  assert.equal(lens.layer,'inside');assert.equal(r.support,plan[0].support);
  return {mode,legs:rows.length,air,ticks:r.clock,maximum:+worst.toFixed(3),districts:[...r.visited],contacts:contacts.size,ties,reached};
 }finally{lens.close();game.destroy();}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 for(const mode of process.argv.length>2?process.argv.slice(2):['circuit'])console.log(JSON.stringify(await circuit(mode)));
