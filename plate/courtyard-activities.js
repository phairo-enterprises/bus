import {BASIS_SCALE,PLATE_HZ,PLATE_SCALE,WORLD_DASH_SPEED} from './plate-movement.js?v=void-20261202-1';
import {PLATE_DEVICES} from './plate-devices.js';
import {courtPlate} from './arcade-court.js';
import {arcadeDistrictPlates} from './arcade-district.js';
import {createResidentNavigation,residentPathBlocked} from './resident-navigation.js';
import {plateContains,plateFloorAt,plateFloorAtFixed} from './tectonic-plates.js?v=void-20261202-1';

const bridge=arcadeDistrictPlates.find(p=>p.id==='arcade-west-bridge');
const ramp=arcadeDistrictPlates.find(p=>p.id==='arcade-gallery-ramp');
const bridgeZ=(bridge.minZ+bridge.maxZ)/2;
const rampX=(ramp.minX+ramp.maxX)/2;
const entranceIds=new Set([courtPlate.id,'west-cabinet-gallery',...arcadeDistrictPlates.map(p=>p.id)]);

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
  // The same four cabinets stay in the shuffle. On a return visit, take a
  // different approach through the open aisles. Choose once at departure:
  // changing targets during a turn makes the sphere hunt back and forth.
  const routes=[
    {name:'Rat Race dash',action:'dash',end:approach('subgame-2',76),lanes:[
      [{x:386,z:200}],[{x:392,z:151},{x:534,z:110}],[{x:486,z:134}]]},
    {name:'Hollow Soul jump',action:'jump',end:approach('hollow-soul',81),lanes:[
      [{x:295,z:36}],[{x:416,z:115},{x:206,z:123}],[{x:242,z:137}]]},
    {name:'Center jump',action:'jump',end:approach('subgame-0',80),lanes:[
      [{x:548,z:62},{x:451,z:80}],[{x:220,z:72},{x:370,z:155}],[{x:425,z:148},{x:510,z:49}]]},
    {name:'Revive slalom',action:'dash',end:approach('subgame-3',155),lanes:[
      [{x:338,z:58},{x:238,z:-14},slalomBend],[{x:357,z:134},{x:238,z:10},slalomBend],
      [{x:390,z:72},{x:242,z:20},slalomBend]]}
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
    previous=bag.pop();
    const {name,action,lanes,end,next=0}=previous;
    route={name,action,via:[...lanes[next],end]};
    previous.next=(next+1)%lanes.length;
    index=0;from={x,z};started=legStart=tick;
    approachPath=courtApproach(x,z);
    pulsed=false;best=Infinity;settled=0;detour=[];lastAttempt=null;
  }
  function input(body,tick,map){
    const x=body.x/PLATE_SCALE,z=body.z/PLATE_SCALE;
    if(!route)begin(x,z,tick);
    if(settled){if(--settled===0)begin(x,z,tick);return {};}
    const destination=approachPath[0]??route.via[index];
    // A slow slide along a driving cabinet can still clear the aisle.
    // Replan the entrance only at the existing stalled-route deadline.
    const checkAfter=approachPath.length?2*PLATE_HZ:PLATE_HZ/3;
    if(body.grounded && tick-legStart>=checkAfter && map?.space?.solids &&
        !detour.length && destination!==lastAttempt){
      lastAttempt=destination;
      // Restrict detours to connected entrance floors at the actual contact height.
      const decks=map.space.plates?.filter(p=>entranceIds.has(p.id))??[courtPlate];
      const home=decks.find(p=>plateContains(p,x,z) && plateFloorAtFixed(p,body.x,body.z,PLATE_SCALE)===body.y);
      const goalDeck=decks.find(p=>plateContains(p,destination.x,destination.z));
      const start={x,y:body.y/PLATE_SCALE,z};
      const goal=goalDeck && {...destination,y:plateFloorAt(goalDeck,destination.x,destination.z)};
      if(home && goal && residentPathBlocked(start,goal,map.space.solids)){
        if(walls!==map.space.solids){
          walls=map.space.solids;
          // A rolling turn needs floor around the corner. Deck joins still
          // use the shared seam, including the narrow western bridge.
          navigation=createResidentNavigation(decks,walls,{cornerMargin:map.space.radius,leaveContact:true});
        }
        const path=navigation(home,start,goalDeck.id,goal);
        if(!path){begin(x,z,tick);return {};}
        detour=path.slice(0,-1).map(({point:{x,z}})=>({x,z}));
        if(approachPath.length)started=tick;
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
    // Reserve the braking run before each bend. The old driver held boost
    // into a cabinet, or ran out of floor during a neutral takeover.
    if(arrived || body.motion?.speed>=WORLD_DASH_SPEED && (target===slalomBend || length<215))return {};
    const direction=(v)=>Math.round(BASIS_SCALE*v/length);
    const stick={x:direction(dx),z:direction(dz),strength:Math.round(BASIS_SCALE*Math.min(1,Math.max(.32,length/68)))};
    const action=!approachPath.length && !detour.length && !pulsed && body.grounded && tick-started>=12 && length>86;
    if(action)pulsed=true;
    const jump=action&&route.action==='jump';
    return {stick,jump,jumpHeld:jump,dash:action&&route.action==='dash'};
  }
  return {input,view:()=>route?{name:route.name,target:detour[0]??approachPath[0]??route.via[index],finished,last}:null};
}
