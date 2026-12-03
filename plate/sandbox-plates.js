import {arcadeColors,arcadeFinish} from './arcade-palette.js';
import {platesInBounds,plateFloorAt} from './tectonic-plates.js?v=void-20261202-1';

// A scripted pack works the western approach to the Dev Spiral. All masses
// here are relative scenario weights; a founding landscape is stationary.
export const mobilePlateDefs=Object.freeze([
  {id:'skiff-1',x:445,z:310,size:38,mass:1,dx:-6,color:arcadeFinish(arcadeColors.cyan).accent},
  {id:'skiff-2',x:213,z:310,size:42,mass:1,dx:5,color:arcadeFinish(arcadeColors.orange).accent},
  {id:'tug',x:249,z:422,size:66,mass:3,dx:3,color:arcadeFinish(arcadeColors.blue).accent},
  {id:'skiff-3',x:438,z:422,size:38,mass:1,dx:-7,color:arcadeFinish(arcadeColors.purple).accent}
]);
const left=50,right=650;
export function plateTint(p){
  const fraction=p.hp>66?1:p.hp>33?.72:.46;
  return (Math.round((p.color>>>16)*fraction)<<16) |
    (Math.round(((p.color>>8)&255)*fraction)<<8) | Math.round((p.color&255)*fraction);
}
function shape(p){
  const half=p.size/2;
  p.minX=p.x-half;p.maxX=p.x+half;p.minZ=p.z-half;p.maxZ=p.z+half;
  return p;
}
function fresh(def,base){return shape({...def,floor:base,thickness:12,hp:100,rest:0,travel:0});}

export function createMobilePlates(clock,browser=globalThis,canWrite=()=>true){
  const key='max.sandbox.mobile-plates.v1', bodies=[], events=[];
  let contacts=new Set(), fixedMap=null,base=null,elapsed=0,serial=0,impacts=0,duels=0;
  let saved;
  try{saved=JSON.parse(browser.localStorage?.getItem(key));}catch{}
  function reload(){
    let snapshot;
    try{snapshot=JSON.parse(browser.localStorage?.getItem(key));}catch{}
    if(!snapshot || !Array.isArray(snapshot.bodies))return;
    saved=snapshot;bodies.length=0;events.length=0;contacts.clear();
    const map=fixedMap;detach();if(map)attach(map);
  }
  function checkpoint(){if(!bodies.length || !canWrite())return;
    try{browser.localStorage?.setItem(key,JSON.stringify({bodies,elapsed,serial,impacts,duels,events,contacts:[...contacts]}));}catch{}
  }
  browser.addEventListener?.('pagehide',checkpoint);
  function attach(map){
    if(fixedMap===map)return;
    fixedMap=map;base=map.space.plates[0].floor;
    if(!bodies.length){
      for(const d of mobilePlateDefs){
        const p=fresh(d,base),s=saved?.bodies?.find(x=>x.id===d.id);
        if(s && Number.isInteger(s.x) && s.x>=left-d.size && s.x<=right+d.size &&
          Math.abs(s.dx)===Math.abs(p.dx) && Number.isInteger(s.hp) && s.hp>=0 && s.hp<=100 &&
          Number.isInteger(s.rest) && s.rest>=0 && s.rest<=600)Object.assign(p,{x:s.x,dx:s.dx,hp:s.hp,rest:s.rest});
        bodies.push(shape(p));
      }
      if(saved){
        const number=v=>Number.isSafeInteger(v)&&v>=0?v:0;
        elapsed=number(saved.elapsed);serial=number(saved.serial);impacts=number(saved.impacts);duels=number(saved.duels);
        events.push(...(Array.isArray(saved.events)?saved.events.filter(s=>typeof s==='string').slice(-8):[]));
        contacts=new Set(Array.isArray(saved.contacts)?saved.contacts.filter(s=>typeof s==='string'):[]);
        saved=null;
      }
    }
    Object.defineProperty(map.space,'movingPlates',{value:bodies,configurable:true,enumerable:false});
  }
  function detach(){
    if(fixedMap?.space.movingPlates===bodies)delete fixedMap.space.movingPlates;
    fixedMap=null;
  }
  function report(message){
    events.push(++serial+'. '+message);
    if(events.length>8)events.shift();
  }
  function advance(map,body,scale){
    attach(map);clock.elapsed();elapsed++;
    const now=new Set(), rider=body?.grounded && bodies.find(p=>p.hp && body.y===p.floor*scale &&
      body.x>=p.minX*scale && body.x<=p.maxX*scale && body.z>=p.minZ*scale && body.z<=p.maxZ*scale);
    for(const p of bodies){
      p.travel=0;
      if(!p.hp){
        if(--p.rest<=0)Object.assign(p,fresh(mobilePlateDefs.find(d=>d.id===p.id),base));
        continue;
      }
      const x=p.x+p.dx,half=p.size/2;
      const hit=[...platesInBounds(map,x-half,x+half,p.minZ,p.maxZ)].find(q=>
        !q.mass && p.floor+p.thickness>plateFloorAt(q,x,p.z) && p.floor<plateFloorAt(q,x,p.z)+(q.thickness??12));
      if(hit){
        const collision=p.id+'/'+hit.id;now.add(collision);
        if(!contacts.has(collision)){p.hp=Math.max(0,p.hp-12);impacts++;report(p.id+' struck '+hit.id+' · −12');}
        p.dx=x<(hit.minX+hit.maxX)/2?-Math.abs(p.dx):Math.abs(p.dx);
      }else if(x<left || x>right){p.dx=-p.dx;}
      else {p.travel=p.dx;p.x=x;shape(p);}
      if(!p.hp)p.rest=600;
    }
    for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
      const a=bodies[i],b=bodies[j];
      if(!a.hp || !b.hp || a.maxX<b.minX || b.maxX<a.minX || a.maxZ<b.minZ || b.maxZ<a.minZ)continue;
      const collision=a.id+'/'+b.id;now.add(collision);
      if(!contacts.has(collision)){
        if(a.mass===b.mass){
          a.hp=Math.max(0,a.hp-8);b.hp=Math.max(0,b.hp-8);duels++;report(a.id+' and '+b.id+' exchanged attacks · −8 each');
        }else{
          const light=a.mass<b.mass?a:b,heavy=light===a?b:a;
          light.hp=Math.max(0,light.hp-6*heavy.mass);impacts++;report(light.id+' hit the heavier '+heavy.id);
        }
        for(const p of [a,b])if(!p.hp)p.rest=600;
      }
      a.dx=(a.x<=b.x?-1:1)*Math.abs(a.dx);b.dx=(a.x<=b.x?1:-1)*Math.abs(b.dx);
    }
    contacts=now;
    if(rider?.hp)body.x+=rider.travel*scale;
    if(elapsed%1800===0)checkpoint();
  }
  return {attach,detach,advance,checkpoint,reload,get bodies(){return bodies;},counts:()=>({duels,impacts,events:[...events]})};
}
