import assert from 'node:assert/strict';
import {practiceGround} from '../plate/rat-course/ground.js';
import {connectedGround} from '../plate/rat-course/atlas/ground.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {PLATE_SCALE as S} from '../plate/plate-movement.js';
import {createHeat} from '../plate/rat-course/challenges/race.js';
import {profile} from '../plate/rat-course/challenges/specimens.js';
import {outfit,ballView,supplies} from '../plate/rat-course/challenges/programs.js';
export {S};
export const xyz=b=>[b.x/S,b.y/S,b.z/S];
export function makeWorld(){
 const hub=sharedJungleWorld(createCourtyardMap(null,true));
 const map=connectedGround(practiceGround(hub));
 return {hub,map,ctx:map.ratWorld.ctx};
}
function race(s,level,id,options,player){
 const h=createHeat(s.map,{level,host:'cabinet',id,...options});
 const r=h.enroll({owner:'Driver',number:1,...player});
 return {h,r};
}
export function aim(dx,dz,power=1024){
 const d=Math.hypot(dx,dz);if(d<.001||!power)return {};
 return {stick:{x:Math.round(dx*1024/d),z:Math.round(dz*1024/d),strength:Math.min(1024,Math.max(1,Math.round(power)))}};
}
const fix=(ball,level,bag,state={})=>outfit({ball,level,bag,state,
 service:ball===83?{dawn:true,tick:12,levels:{21:24}}:null});
export function start(s,ball,{level=21,other=null,bag=supplies(),fund=10,state={monkey:true},id='sample-',gear=null}={}){
 const equipment=gear??fix(ball,level,bag,state);assert(equipment);
 const q=race(s,level,id+level+'-'+ball,{practiceOnly:true},{equipment,ball:equipment.base.name,carry:fund});
 const {h,r}=q;
 const v=other!==null?h.enroll({number:2,owner:'Guest',carry:fund,equipment:fix(other,level,supplies()),ball:profile(other).name}):null;
 assert(h.begin()&&r.body.grounded&&r.phase==='running');
 if(v)assert(v.body.grounded&&v.phase==='running');
 return {...q,v,bag};
}
export function step(q,d={},other={}){
 const inputs=new Map([[q.r.owner,d]]);
 if(q.v)inputs.set(q.v.owner,other);
 q.h.advance(inputs);
 assert.notEqual(q.r.phase,'void');assert(!q.r.body.warpSequence);
 return ballView(q.r);
}
export function sample(s,d){
 const q=start(s,d.id),a=xyz(q.r.body),observed=[];
 let high=0,landing=0,wing=0,glide=0;
 for(let tick=0;tick<420;tick++){
  const p=step(q,{right:true,jump:!tick,jumpHeld:true});
  const here=xyz(q.r.body),height=a[1]-here[1];
  high=Math.max(high,height);
  if(q.r.body.grounded&&!landing)landing=q.h.clock;
  if(p.gliding&&!q.r.body.grounded){glide++;if(!q.r.body.vy)wing++;}
  if([0,29,51,119,239,359,419].includes(tick)){
   observed.push({t:q.h.clock,height,x:here[0]-a[0],speed:p.pace,jump:p.leap,contact:p.contact,glide:p.gliding});
  }
  assert([q.r.body.x,q.r.body.y,q.r.body.z].every(Number.isSafeInteger));
 }
 assert(landing>0);
 return {id:d.id,name:d.name,home:d.level,source:d.source,draft:d.draft,high,landing,wing,glide,observed,
  support:q.r.support,started:q.r.number,events:q.h.journal.slice(1),end:xyz(q.r.body)};
}
export function hit(s,a,b){
 const q=start(s,a,{other:b,level:32}),{r,v,h}=q;
 step(q);
 const dir=aim(v.seat.x-r.seat.x,v.seat.z-r.seat.z);
 for(let i=0;i<14;i++)step(q,{...dir,dash:i===0});
 assert.equal(r.bank+v.bank,17);
 return {a,b,direction:dir,transfer:10-v.bank,aBank:r.bank,bBank:v.bank,shield:ballView(v).shield,
  aView:ballView(r),bView:ballView(v),events:h.journal};
}
