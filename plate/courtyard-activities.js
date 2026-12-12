import {BASIS_SCALE,PLATE_HZ,PLATE_SCALE,WORLD_DASH_SPEED} from './plate-movement.js?v=void-20261202-1';
import {PLATE_DEVICES} from './plate-devices.js';
import {courtPlate} from './arcade-court.js';
import {arcadeDistrictPlates} from './arcade-district.js';
import {createResidentNavigation,residentPathBlocked} from './resident-navigation.js';

const bridge=arcadeDistrictPlates.find(p=>p.id==='arcade-west-bridge');
const ramp=arcadeDistrictPlates.find(p=>p.id==='arcade-gallery-ramp');
const bridgeZ=(bridge.minZ+bridge.maxZ)/2;
const rampX=(ramp.minX+ramp.maxX)/2;

// Saved western cabinets face the motor hall. The upper ride first needs
// the ramp. Cross the bridge along the aisle before starting a timed run.
function courtApproach(x,z){
  if(x>=courtPlate.minX)return [];
  const via=[];
  if(z<=ramp.minZ){x=rampX;via.push({x,z});}
  via.push({x,z:bridgeZ},{x:120,z:bridgeZ});
  return via;
}

// A shuffle bag of traversals between real stations. The title controller
// submits the same stick, jump and dash inputs as a player. No pose writes,
// cabinet activation, account progress, or competitive records.
export function createCourtyardActivities(random=Math.random){
  const station=id=>PLATE_DEVICES.find(d=>d.id===id);
  const approach=(id,clearance)=>{const d=station(id);return {x:d.x+clearance*d.normalX,z:d.z+clearance*d.normalZ};};
  const slalomBend={x:290,z:-87};
  const routes=[
    {name:'Rat Race dash',via:[{x:452,z:88},approach('subgame-2',76)],action:'dash'},
    {name:'Hollow Soul jump',via:[{x:295,z:36},approach('hollow-soul',81)],action:'jump'},
    {name:'Center jump',via:[{x:548,z:62},{x:451,z:80},approach('subgame-0',80)],action:'jump'},
    {name:'Revive slalom',via:[{x:338,z:58},{x:238,z:-14},slalomBend,approach('subgame-3',155)],action:'dash'}
  ];
  let bag=[],previous,route,from,index,started,legStart,pulsed=false,finished=0,last=null,best=Infinity,settled=0;
  let approachPath,detour=[],lastAttempt,navigation,walls;
  function begin(x,z,tick){
    if(!bag.length){
      bag=routes.slice();
      for(let i=bag.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        [bag[i],bag[j]]=[bag[j],bag[i]];
      }
      if(bag.at(-1)===previous)bag.reverse();
    }
    previous=route=bag.pop();index=0;from={x,z};started=legStart=tick;
    approachPath=courtApproach(x,z);
    pulsed=false;best=Infinity;settled=0;detour=[];lastAttempt=null;
  }
  function input(body,tick,map){
    const x=body.x/PLATE_SCALE,z=body.z/PLATE_SCALE;
    if(!route)begin(x,z,tick);
    if(settled){if(--settled===0)begin(x,z,tick);return {};}
    const destination=approachPath[0]??route.via[index];
    // Detect a stalled approach from measured progress. Replan around the
    // current cabinet or editor obstacle instead of pushing against a wall.
    // Never overwrite the actual body or award an obstructed finish.
    if(body.grounded && tick-legStart>=PLATE_HZ/3 && map?.space?.solids && !approachPath.length &&
        !detour.length && destination!==lastAttempt && x>=courtPlate.minX && x<=courtPlate.maxX &&
        z>=courtPlate.minZ && z<=courtPlate.maxZ && body.y===courtPlate.floor*PLATE_SCALE){
      lastAttempt=destination;
      const start={x,y:courtPlate.floor,z},goal={...destination,y:courtPlate.floor};
      if(residentPathBlocked(start,goal,map.space.solids)){
        if(walls!==map.space.solids){
          walls=map.space.solids;
          navigation=createResidentNavigation([courtPlate],walls);
        }
        const path=navigation(courtPlate,start,courtPlate.id,goal);
        if(!path){begin(x,z,tick);return {};}
        detour=path.slice(0,-1).map(({point:{x,z}})=>({x,z}));
        legStart=tick;best=Infinity;
      }
    }
    const target=detour[0]??destination,dx=target.x-x,dz=target.z-z;
    const length=Math.hypot(dx,dz),end=!detour.length && !approachPath.length && index===route.via.length-1;
    const arrived=length<(detour.length?3:end || approachPath.length?20:30);
    // The basin and the open air share X/Z with the court. A jump may
    // legitimately reach the station before landing. Wait for contact.
    if(arrived && (!end || body.grounded && body.y===courtPlate.floor*PLATE_SCALE)){
      if(end){
        last={name:route.name,from,to:target,ticks:tick-started};finished++;
        settled=Math.round(PLATE_HZ/3);
      }else if(detour.length){
        detour.shift();legStart=tick;best=Infinity;
      }else if(approachPath.length){
        approachPath.shift();legStart=tick;best=Infinity;
        if(!approachPath.length){from={x,z};started=tick;}
      }else{index++;legStart=tick;best=Infinity;}
      return {};
    }
    if(length<best-1){best=length;legStart=tick;}
    // A workshop edit can obstruct an aisle. Skip a stalled route, without
    // crediting a finish or warping through the new geometry.
    if(tick-legStart>2*PLATE_HZ || tick-started>10*PLATE_HZ){begin(x,z,tick);return {};}
    // Lift the demo stick before the northbound bend. Carrying boost
    // into the final turn can leave too little floor for a neutral takeover.
    if(arrived || (target===slalomBend && body.motion?.speed>=WORLD_DASH_SPEED))return {};
    const direction=(v)=>Math.round(BASIS_SCALE*v/length);
    const stick={x:direction(dx),z:direction(dz),strength:Math.round(BASIS_SCALE*Math.min(1,Math.max(.32,length/68)))};
    const action=!approachPath.length && !detour.length && !pulsed && body.grounded && tick-started>=12 && length>86;
    if(action)pulsed=true;
    const jump=action&&route.action==='jump';
    return {stick,jump,jumpHeld:jump,dash:action&&route.action==='dash'};
  }
  return {input,view:()=>route?{name:route.name,target:detour[0]??approachPath[0]??route.via[index],finished,last}:null};
}
