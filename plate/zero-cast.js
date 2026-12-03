import {actorInks} from './actor-inks.js';
import {getArcadeLook} from './arcade-look.js';
import {airJumpBudget,EXTRA_JUMP_STAGES} from './zero-jumps.js';

export const ZERO_CAST=Object.freeze({
  gravy:{name:'Gravy Guy',color:0x9bf5d8},
  tangy:{name:'Tangy Tie',color:0xf1b269},
  spicy:{name:'Spicy Spy',color:0xec826e},
  dicey:{name:'Dicey Dive',color:0x82bde6},
  janky:{name:'Janky Jai',color:0xca99dc}
});
const recruits={'safeside-jungle':'tangy','carton-expeller':'spicy','core-exchange-labyrinth':'dicey','severed-land':'janky'};

// Playtest tuning: Janky starts at 1.5 times the shared running pace. Every
// distinct movement pickup adds another eighth, including numbered pickups.
export function createStoryMovement(base) {
  const maxUpgrades=4+Object.keys(EXTRA_JUMP_STAGES).length;
  const plans={};
  for(const id of ['janky','dicey']){
    plans[id]=Array.from({length:1+maxUpgrades},(_,i)=>Object.freeze({
      ...base,id,name:ZERO_CAST[id].name,paceEighths:(id==='janky'?12:8)+i,
      // Provisional: ten puffs at recruitment and ten per distinct pickup.
      ...(id==='dicey'?{puffCharges:10*(1+i)}:{})
    }));
  }
  return (id,pickups)=>{
    if(!Object.hasOwn(plans,id))return base;
    const upgrades=Number(pickups.groundJump)+Number(pickups.groundDash)+Number(pickups.airDash)+airJumpBudget(pickups);
    return plans[id][upgrades];
  };
}

// Unlock levels and numbered pad groups are fixed. Each marker is placed on
// an actual existing ledge, so adding navigation leaves historic collisions intact.
export function addZeroLandmarks(map) {
  const walk=map.platforms.slice(0,map.platforms.findIndex(p=>p[1]===map.exit[1] && map.exit[0]>=p[0] && map.exit[0]<=p[0]+p[2])+1);
  function point(ledge,numerator,denominator) {
    return [ledge[0]+Math.trunc(ledge[2]*numerator/denominator),ledge[1]];
  }
  map.tagPad=point(walk[0],3,5);
  map.telepads=Array.from({length:10},(_,i)=>{
    const ledge=walk[Math.floor(i*(walk.length-1)/9)];
    return {group:i%5+1,position:point(ledge,i%2?3:1,4)};
  });
  // Place both ends apart on any repeated ledge, including the first one.
  const member=recruits[map.id];
  if(member)map.recruit={id:member,position:member==='tangy'?[map.secret[0]-24,map.secret[1]]:point(walk[walk.length-3],3,4)};
  const shortcuts={
    'laughing-meadows':['carton-expeller','Carton Expeller'],
    'carton-expeller':['laughing-meadows','Laughing Meadows'],
    'hardland':['good-luck-empire','Good Luck Empire'],
    'good-luck-empire':['hardland','Hardland']
  };
  const link=shortcuts[map.id];
  if(link){
    const [x,y]=point(walk[walk.length-2],2,3);
    (map.passages??=[]).push({x,y,to:link[0],label:link[1]});
  }
}

export function readZeroCast(file,readAbilities) {
  const source=file?.cast, members={gravy:readAbilities(file)};
  if(source?.members && typeof source.members==='object') {
    for(const id of Object.keys(ZERO_CAST)) {
      if(Object.hasOwn(source.members,id))members[id]=readAbilities({abilities:source.members[id]});
    }
  }
  const active=Object.hasOwn(members,source?.active)?source.active:'gravy';
  const pads={};
  for(const [id,mask] of Object.entries(source?.pads??{})) {
    if(/^[a-z0-9-]+$/.test(id) && Number.isInteger(mask) && mask>0 && mask<1024)pads[id]=mask;
  }
  const moved={};
  for(const [id,pt] of Object.entries(source?.moved??{})) {
    if(/^[a-z0-9-]+$/.test(id) && Array.isArray(pt) && (pt.length===2 || pt.length===3) && pt.every(Number.isSafeInteger))moved[id]=[...pt];
  }
  return {active,members,pads,moved};
}

export const telepadColors=getArcadeLook()==='vanilla'?[0x76b4e0,0xc692d5,0x99cf82,0xf1bc7d,0x91d6c2]:
  [actorInks.zeroShot,actorInks.ghost,actorInks.drop,actorInks.shot,actorInks.loot];
export function padDestination(map,mask,source) {
  const group=map.telepads[source].group, count=map.telepads.length;
  for(let offset=1;offset<count;offset++){
    const i=(source+offset)%count;
    if(map.telepads[i].group===group && (mask & (1<<i)))return i;
  }
  return -1;
}

// Tangy converts descent into banked lift. Releasing Glide lets gravity take
// over. Only Dive builds a reserve and the ground clears it on every landing.
export function tangyFlight(body,input,held,plan,scale) {
  if(body.grounded){body.glideReserve=0;return input;}
  const controlled={...input,dash:false};
  if(!held.dash)return controlled;
  const unit=scale/16;
  if(held.dive){
    body.vy=Math.min(10*scale,Math.max(0,body.vy)+4*unit);
    body.glideReserve=Math.min(plan.leap,Math.max(body.glideReserve||0,body.vy));
  }else if(input.jump && body.glideReserve>0){
    body.vy=-body.glideReserve;
    body.glideReserve=0;controlled.jump=false;
  }else if(body.vy>0){
    body.vy=Math.min(body.vy,2*scale)-plan.gravity;
  }
  return controlled;
}
