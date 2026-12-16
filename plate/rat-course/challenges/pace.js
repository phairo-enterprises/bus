// Optional practice rivals. Start from the numbered grid and join the
// line under power. The replay may supply inputs only. The heat owns
// positions, items, contacts, interruptions and the actual finish order.
import {controlsAt} from '../field.js';
import {PLATE_SCALE as S} from '../../plate-movement.js';
import {paceLines,forks} from './pace-lines.js';

const live=r=>r.phase==='running';
const row=(x,z,hold,strength,span=120)=>[span,hold,x*1024,z*1024,strength,-1,-1,-1,0];
function approach(heat,number){
 const a=heat.rules.seats[0],b=heat.rules.seats[number-1];
 const x=a.x-b.x,z=a.z-b.z,d=Math.hypot(x,z);
 if(!d)return [];
 // The added second on the long grid puts the rider at the same global
 // input phase. The two independent moves meet the counted street line.
 if(heat.level===98&&x===0&&z===-62)return [row(0,-1,15,512),row(0,-1,72,428)];
 if(heat.level===40&&x===39&&z===0)return [row(1,0,57,376)];
 if(d!==34||x&&z)throw Error('No measured practice departure on '+heat.level);
 return [row(Math.sign(x),Math.sign(z),48,480)];
}
export function paceSeat(n,seat){
 const other=n===8?Math.ceil(seat/10)===3?2:21:n===40?25:n===98?3:2;
 return seat===other?1:other;
}
export function hasPace(n){return !!paceLines[n];}
// Player-facing directions use the physical feature at the split.
const labels={3:'left column',4:'upper inside',12:'chute',14:'first cave',15:'tomb',
 17:'notches',20:'shoulder',23:'lower catch',24:'needle',31:'outer curl',33:'outer wall',
 36:'cable',38:'outer crux',41:'hoist',42:'exposed ledge',43:'shelf',44:'rib',45:'rim',
 46:'second drop',47:'outer slope',48:'outer lip',52:'lower knuckle',54:'drain',60:'launch',
 61:'fin',65:'six',67:'canal',68:'chime',71:'outer dial',74:'fingertip',75:'short cut',
 76:'bridge',77:'low exit',81:'lower cable',82:'cheese counter',85:'drain',86:'shelter'};
export function forkName(n){
 const route=forks[n];
 return route?(labels[n]??route[0].replaceAll('-',' ')):null;
}
export function paceField(heat,driver,kind=1){
 const n=heat.level;
 if(!hasPace(n))return null;
 const number=paceSeat(n,driver.number),entry=approach(heat,number);
 const other=heat.enroll({owner:'Route rival',number,snack:n===60?1:0});
 if(!other)throw Error('Practice rival could not register for '+n);
 const route=paceLines[n],alt=kind===2?forks[n]:null;
 const stream=alt?[...entry,...route.slice(0,alt[1]),...alt[3],...route.slice(alt[2])]:[...entry,...route];
 let i=0,t=0,lift=0;
 function defend(){
  const b=other.body,p=heat.map.ratWorld.courses[52].sites.platform;
  const fight=live(driver)&&driver.goal.current.has('platform');
  const dx=(fight?driver.body.x/S:p.x)-b.x/S,dz=(fight?driver.body.z/S:p.z)-b.z/S;
  const d=Math.hypot(dx,dz);
  if(!fight&&d<44)return {};
  const key={dash:fight&&other.bank>=3&&d<62&&!b.dashTicks&&heat.clock%96===0};
  // A stopped Gravy cannot dash without a steering direction. Two rivals
  // can share the center after an equally clean climb.
  if(d<=.1&&key.dash)return {dash:true,right:true};
  if(d>.1)key.stick={x:Math.round(1024*dx/d),z:Math.round(1024*dz/d),strength:fight?590:410};
  return key;
 }
 function play(){
  const command=stream[i];
  if(command==='door'){i++;return {portal:true};}
  if(command==='clock'){
   const d=other.goal.dial;i++;
   return {hand:(d.start+d.direction*d.turns+11)%12+1};
  }
  if(!command)return n===53?defend():{};
  if(!t)lift=n===19&&i===entry.length+6&&other.slipstream?.ticks>=100?56:0;
  const key=controlsAt(command,t);
  if(other.fast)key.cruise=true;
  if(n===8){
   const flag=heat.objectives.field.flag;
   if(!flag.carrier&&flag.looseAt===null&&other.goal.current.has(flag.location)&&heat.clock>=118)
    key.use=!other.goal.previous.use;
   else if(flag.carrier===driver&&heat.clock%120===0)key.use=true;
  }
  if(lift&&t>=command[1]-lift)delete key.stick;
  if(++t>=command[0]-lift){i++;t=0;}
  return key;
 }
 return {roster:[other],get complete(){return i>=stream.length;},
  fill(inputs){
   if(live(other))inputs.set(other.owner,play());
   else inputs.delete(other.owner);
  }};
}
