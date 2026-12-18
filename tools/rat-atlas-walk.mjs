// Replay actual inputs on the current cabinet ground. No app replay cache,
// substituted positions or intermediate respawns. Supply one level number
// or a complete route ID for a focused check. --all is the long audit.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {connectedGround} from '../plate/rat-course/atlas/ground.js';
import {walkBody,walkingStep} from '../plate/rat-course/atlas/walk.js';
import {PLATE_SCALE as S} from '../plate/plate-movement.js';
import {plateFloorAtFixed,platesAtFixed} from '../plate/tectonic-plates.js';
import {crossSection} from '../plate/survey-support.js';

export const controls=JSON.parse(readFileSync(new URL('./rat-atlas-controls.json',import.meta.url)));
const north={rightX:1024,rightZ:0,invertedPitch:false};
export function command([ticks,hold,x,z,p,jumps,dash,delay,veer]){
 const aim=(x,z,strength)=>strength?{stick:{x,z,strength}}:{};
 const start=aim(x,z,p),end=veer&&aim(...veer.slice(1));
 return {ticks,input:i=>({...((i>=delay&&i<hold)?(veer&&i>=veer[0]?end:start):{}),jump:jumps.includes(i),dash:dash===i})};
}
export function contact(map,k){
 const seat=k.match(/^rat-001\/seat-(\d+)$/);
 return seat?map.ratWorld.lineup.seats[+seat[1]-1]:map.ratWorld.ctx.sites.get(k);
}
const position=b=>[b.x/S,b.y/S,b.z/S];
function supports(map,b){
 const hit=[...platesAtFixed(map,b.x,b.z,S)].filter(p=>plateFloorAtFixed(p,b.x,b.z,S)===b.y).map(p=>p.id);
 if(b.grounded&&!hit.length)for(const r of crossSection(map.space,b.x/S,b.z/S))if(r.top*S===b.y)hit.push(r.id);
 return hit;
}
// The old road record ends on the other bank. Continue from the hook
// through the green turn in reverse. Keep every recorded destination and
// stop at the three intermediate faces as well, using the same live body.
function walkLine(id){
 const [keys,rows]=controls[id];
 if(id!=='rat-001/road-enter')return [keys,rows];
 const line=keys.slice(),hook=line.indexOf('rat-001/hook');
 const approach=rows.slice(0,hook);
 // The two pickups now sit on a continuous grade. Walk each segment
 // from rest instead of jumping toward the far edge of the old arch.
 for(const name of ['high-arch','lower-arch','rise-foot']){
  approach[line.indexOf('rat-001/'+name)-1]=name;
 }
 line.splice(hook+1,0,'rat-001/bank-foot','rat-001/green-out');
 line.splice(line.indexOf('rat-001/board-3'),0,'rat-001/turn-4');
 return [line,approach.concat(line.slice(hook+1).map(k=>k.slice(8)))];
}
function bankCommand(body,q,name){
 const dx=q.x-body.x/S,dz=q.z-body.z/S,d=Math.hypot(dx,dz);
 const x=Math.round(1024*dx/d),z=Math.round(1024*dz/d);
 const leg=(ticks,hold,jumps=[],dash=null,delay=0)=>command([ticks,hold,x,z,1024,jumps,dash,delay]);
 // Rise clear of the bottom of the green face before the air dash.
 if(name==='green-out')return leg(148,76,[0,1],44,44);
 if(name==='seat-17')return leg(142,48,[0,2],0);
 if(name==='stage')return leg(146,11,[0,2],0);
 // A full walk from rest includes the acceleration and the final coast.
 const hold=Math.round(d/2.25+44);
 // Leave the transverse plank before the near lip of 002. On the
 // way to 004, take off while 002 still supports the whole stride.
 const lead=name==='board-2'?88:name==='turn-4'?92:name==='pair-3'?57:0;
 const jump=lead?[Math.max(0,hold-lead)]:name==='seat-9'?[0]:[];
 // Seat 1 straddles the seam. Finish the coast on 003, before the
 // footprint starts climbing 001. The forward jump still starts at rest.
 return leg(hold+36,name==='seat-1'?hold-5:hold,jump);
}
export function replay(map,id,step=walkingStep(map),observer=null){
 const [keys,rows]=walkLine(id),start=contact(map,keys[0]);
 assert.equal(keys.length,rows.length+1,id);
 const body=walkBody(map,start);
 let ticks=0,air=0,landed=0,maximum=0;
 const legs=rows.length,digest=createHash('sha256'),buf=Buffer.allocUnsafe(32);
 const miss=(i,why)=>({id,legs,landed,ticks,reason:why,from:keys[i],to:keys[i+1],point:position(body),
  on:supports(map,body),expected:contact(map,keys[i+1])?.support});
 for(let j=0;j<legs;j++){
  const q=contact(map,keys[j+1]),row=rows[j];
  const cmd=typeof row==='string'?bankCommand(body,q,row):command(row);
  for(let i=0;i<cmd.ticks;i++){
   const input=cmd.input(i);
   if(!step(body,input,north,ticks++))return miss(j,'void or warp');
   if(!body.grounded)air++;
   observer?.(body,input,ticks,j);
   buf.writeInt32LE(ticks,0);buf.writeInt32LE(body.x,4);buf.writeInt32LE(body.y,8);buf.writeInt32LE(body.z,12);
   buf.writeInt32LE(body.vx,16);buf.writeInt32LE(body.vy,20);buf.writeInt32LE(body.vz,24);buf.writeInt32LE(+body.grounded,28);
   digest.update(buf);
  }
  const d=Math.hypot(body.x/S-q.x,body.y/S-q.y,body.z/S-q.z);
  if(!body.grounded||!supports(map,body).includes(q.support)||d>51)return miss(j,'landing');
  landed++;maximum=Math.max(maximum,d);
 }
 return {id,ticks,legs,landed,air,maximum:+maximum.toFixed(3),sha256:digest.digest('hex')};
}
export function world(){return connectedGround(practiceGround(sharedJungleWorld(createCourtyardMap(null,true))));}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const args=process.argv.slice(2),all=args.includes('--all');
 const selected=args.length?args:['1','25','99','3','37'];
 const ids=Object.keys(controls).filter(id=>all||selected.includes(id)||selected.includes(String(+id.slice(4,7))));
 assert(ids.length,'Give a level number or an exact route name');
 const map=world(),step=walkingStep(map);
 let legs=0,ticks=0,landed=0,errors=0;
 for(const id of ids){
  const r=replay(map,id,step);
  legs+=r.legs;ticks+=r.ticks;landed+=r.landed;
  if(r.reason)errors++;
  console.log(JSON.stringify(r));
 }
 console.log(JSON.stringify({cases:ids.length,legs,landed,ticks,errors}));
 if(errors)process.exitCode=1;
}
