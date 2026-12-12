import {BASIS_SCALE,PLATE_HZ,PLATE_SCALE} from './plate-movement.js?v=void-20261202-1';
import {PLATE_DEVICES} from './plate-devices.js';

// A shuffle bag of traversals between real stations. The title controller
// submits the same stick, jump and dash inputs as a player. No pose writes,
// cabinet activation, account progress, or competitive records.
export function createCourtyardActivities(random=Math.random){
  const station=id=>PLATE_DEVICES.find(d=>d.id===id);
  const approach=(id,clearance)=>{const d=station(id);return {x:d.x+clearance*d.normalX,z:d.z+clearance*d.normalZ};};
  const routes=[
    {name:'Rat Race dash',via:[{x:452,z:88},approach('subgame-2',76)],action:'dash'},
    {name:'Hollow Soul jump',via:[{x:295,z:36},approach('hollow-soul',81)],action:'jump'},
    {name:'Center jump',via:[{x:548,z:62},{x:451,z:80},approach('subgame-0',80)],action:'jump'},
    {name:'Revive slalom',via:[{x:338,z:58},{x:238,z:-14},{x:290,z:-87},approach('subgame-3',155)],action:'dash'}
  ];
  let bag=[],previous,route,from,index,started,legStart,pulsed=false,finished=0,last=null,best=Infinity,settled=0;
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
    pulsed=false;best=Infinity;settled=0;
  }
  function input(body,tick){
    const x=body.x/PLATE_SCALE,z=body.z/PLATE_SCALE;
    if(!route)begin(x,z,tick);
    if(settled){if(--settled===0)begin(x,z,tick);return {};}
    const target=route.via[index],dx=target.x-x,dz=target.z-z;
    const length=Math.hypot(dx,dz),end=index===route.via.length-1;
    if(length<(end?20:30)){
      if(end){
        last={name:route.name,from,to:target,ticks:tick-started};finished++;
        settled=Math.round(PLATE_HZ/3);
      }else{index++;legStart=tick;best=Infinity;}
      return {};
    }
    if(length<best-1){best=length;legStart=tick;}
    // A workshop edit can obstruct an aisle. Skip a stalled route, without
    // crediting a finish or warping through the new geometry.
    if(tick-legStart>2*PLATE_HZ || tick-started>10*PLATE_HZ){begin(x,z,tick);return {};}
    const direction=(v)=>Math.round(BASIS_SCALE*v/length);
    const stick={x:direction(dx),z:direction(dz),strength:Math.round(BASIS_SCALE*Math.min(1,Math.max(.32,length/68)))};
    const action=!pulsed && body.grounded && tick-started>=12 && length>86;
    if(action)pulsed=true;
    const jump=action&&route.action==='jump';
    return {stick,jump,jumpHeld:jump,dash:action&&route.action==='dash'};
  }
  return {input,view:()=>route?{name:route.name,target:route.via[index],finished,last}:null};
}
