import {DEV_SPIRAL_LEVELS,spiralPlates} from './dev-spiral-path.js';
import {plateFloorAt,platesAtFixed} from './tectonic-plates.js';

// Playtest tuning. The first completion of a level earns its second portal.
export const PORTALS_PER_PLATE=4;
const prefix='max.spiral.v1/';
const levelAt=n=>DEV_SPIRAL_LEVELS[n-1];
const routeSpace={space:{plates:spiralPlates}};
const boardNumbers=new Map(spiralPlates.map((plate,i)=>[plate,i+1]));
const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
const pointKey=p=>[p.level,p.x,p.z].join(',');
const boardKey=(a,b)=>pointKey(a)+'>'+pointKey(b);
export const levelPoint=(level,edge)=>({level,...levelAt(level)[edge]});
const contactDistance=(p,actor,scale)=>(actor.x-p.x*scale)**2+(actor.y-p.y*scale)**2+(actor.z-p.z*scale)**2;

function surfacePoint(level,x,z){
  if(!Number.isInteger(level)||![x,z].every(Number.isSafeInteger))return null;
  const slab=spiralPlates[level-1];
  if(!slab||x<slab.minX||x>slab.maxX||z<slab.minZ||z>slab.maxZ)return null;
  let side=0;
  for(let i=0;i<slab.corners.length;i++){
    const [a,b]=slab.corners[i],[c,d]=slab.corners[(i+1)%slab.corners.length];
    const sign=Math.sign((c-a)*(z-b)-(d-b)*(x-a));
    if(sign && side && side!==sign)return null;
    if(sign)side=sign;
  }
  return {level,x,y:Math.round(plateFloorAt(slab,x,z)),z};
}
function decodePoint(value){
  if(!/^\d{1,5},-?\d{1,9},-?\d{1,9}$/.test(value))return null;
  return surfacePoint(...value.split(',').map(Number));
}
export function routeFromCode(code){
  if(typeof code!=='string'||code.length>100)return null;
  const parts=code.trim().split('>');
  if(parts.length!==2)return null;
  const [from,to]=parts.map(decodePoint);
  return from && to && dist2(from,to)>=16?{from,to,code:boardKey(from,to)}:null;
}
export function boardAt(p){
  if(!p?.grounded)return null;
  const x=Math.round(p.x),z=Math.round(p.z);
  for(const plate of platesAtFixed(routeSpace,x,z,1)){
    const point=surfacePoint(boardNumbers.get(plate),x,z);
    if(point && Math.abs(point.y-p.y)<2)return point;
  }
  return null;
}
function isFullLevel(from,to){
  if(from.level!==to.level)return false;
  const {start,finish}=levelAt(from.level);
  return (dist2(from,start)<=1 && dist2(to,finish)<=1) || (dist2(from,finish)<=1 && dist2(to,start)<=1);
}

export function createSpiralPortals(storage,records,completed){
  const values=new Map(),sessionOnly=new Set();
  const points=new Map(),cells=new Map(),visited=new Set(),cell=128,reach=24;
  let attempt=null,nearPoint=null;
  function read(key){
    if(sessionOnly.has(key))return values.get(key);
    try{return storage?.getItem(prefix+key)??values.get(key);}catch{return values.get(key);}
  }
  function save(key,value){
    values.set(key,value);
    try{
      storage.setItem(prefix+key,value);
      if(storage.getItem(prefix+key)===value){sessionOnly.delete(key);return;}
    }catch{}
    sessionOnly.add(key);
  }
  function register(p){
    const k=pointKey(p);
    if(points.has(k))return;
    points.set(k,p);
    for(let x=Math.floor((p.x-cell)/cell);x<=Math.floor((p.x+cell)/cell);x++){
      for(let z=Math.floor((p.z-cell)/cell);z<=Math.floor((p.z+cell)/cell);z++){
        const address=x+','+z;
        if(!cells.has(address))cells.set(address,[]);
        cells.get(address).push({p,k});
      }
    }
  }
  for(const level of DEV_SPIRAL_LEVELS)register(levelPoint(level.number,'start'));
  register(levelPoint(DEV_SPIRAL_LEVELS.length,'finish'));
  try{
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i);if(!key?.startsWith(prefix))continue;
      const local=key.slice(prefix.length);
      if(local.startsWith('visit/'))visited.add(local.slice(6));
      if(local.startsWith('extra/')){const p=decodePoint(storage.getItem(key));if(p)register(p);}
      if(local.startsWith('link/')){const r=routeFromCode(local.slice(5));if(r){register(r.from);register(r.to);}}
    }
  }catch{}
  function codes(){
    const keys=new Set(values.keys());
    try{for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(prefix))keys.add(k.slice(prefix.length));}}catch{}
    return [...keys].filter(k=>k.startsWith('link/')).map(k=>routeFromCode(k.slice(5))).filter(Boolean);
  }
  function earned(level){return read('earned/'+level)==='1';}
  function extra(level){const value=read('extra/'+level);return value?decodePoint(value):null;}
  function place(p){
    const point=boardAt(p);
    if(!point)throw Error('Stand on the Dev Spiral surface to place a point.');
    if(!earned(point.level))throw Error('Complete this level in either direction to earn its second portal.');
    if(extra(point.level))throw Error('The second portal for this level is already placed.');
    if(dist2(point,levelAt(point.level).start)<16)throw Error('Move clear of the existing point.');
    save('extra/'+point.level,pointKey(point));
    register(point);
    return point;
  }
  function arm(route){
    const candidate=routeFromCode(route?.code);
    if(!candidate)throw Error('Choose two distinct points on the Dev Spiral.');
    register(candidate.from);register(candidate.to);
    attempt={...candidate,started:null,radius2:Math.min(24**2,dist2(candidate.from,candidate.to)/16)};
  }
  function step(actor,scale,tick,arrival,warp){
    const address=Math.floor(actor.x/(scale*cell))+','+Math.floor(actor.z/(scale*cell));
    nearPoint=null;let closest=(cell*scale)**2;
    for(const {p,k} of cells.get(address)??[]){
      const d=contactDistance(p,actor,scale);
      if(d<closest){nearPoint=p;closest=d;}
      if(d<=(reach*scale)**2 && !visited.has(k)){visited.add(k);save('visit/'+k,'1');}
    }
    if(!attempt)return;
    if(attempt.started===null){
      if(contactDistance(attempt.from,actor,scale)>attempt.radius2*scale**2)return;
      Object.assign(attempt,{started:tick,arrival,warp});
      return;
    }
    if(attempt.arrival!==arrival || attempt.warp!==warp || tick<attempt.started){attempt=null;return;}
    if(contactDistance(attempt.to,actor,scale)>attempt.radius2*scale**2 || tick===attempt.started)return;
    const {code,from,to,started}=attempt;attempt=null;
    const ticks=tick-started;
    records.set('spiral/'+code,ticks);
    const regular=isFullLevel(from,to),newPortal=regular && !earned(from.level);
    if(regular)save('earned/'+from.level,'1');
    else save('link/'+code,'1');
    completed?.({from,to,ticks,regular,newPortal,
      sessionOnly:sessionOnly.has(regular?'earned/'+from.level:'link/'+code) || !records.retained?.('spiral/'+code) ||
        sessionOnly.has('visit/'+pointKey(from)) || sessionOnly.has('visit/'+pointKey(to))});
  }
  return {earned,extra,place,arm,step,codes,cancel:()=>{attempt=null;},get active(){return attempt;},
    get nearbyPoint(){return nearPoint;},get visitedCount(){return visited.size;},
    best:code=>records.get('spiral/'+code),
    bestRetained:code=>Boolean(records.retained?.('spiral/'+code)),
    get sessionOnly(){return sessionOnly.size>0;},
    earnedCount:()=>DEV_SPIRAL_LEVELS.reduce((n,l)=>n+Number(earned(l.number)),0),
    rewardId(n,makeId){
      const key='reward/'+n;
      let id=read(key);
      if(!id && makeId){id=makeId();save(key,id);}
      return id;
    }
  };
}
