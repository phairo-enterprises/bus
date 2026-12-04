import {communityNameKey} from './community-plate-names.js';

const landmarks=new Map([['gears of war','gears'],['halo','halo'],['dark souls','dark-souls'],
  ['grand theft auto v','gta-v'],['grand theft auto 5','gta-v'],['grand theft auto vi','gta-vi'],['grand theft auto 6','gta-vi']]);
const lexical=(a,b)=>a<b?-1:a>b?1:0;
const gameKey=value=>{
  const name=communityNameKey(String(value??'').normalize('NFKC').trim().replace(/ city$/i,''));
  return landmarks.get(name)??name;
};

function cityForExcerpt(part,places){
  const title=gameKey(part.community.title),source=part.plateId.replace(/^community\//,'');
  const cities=places.filter(p=>p.type==='city'||p.type==='district');
  const active=cities.filter(p=>p.exampleId);
  // The host publishes the playable visit IDs even before the detailed Gauge rows arrive.
  const ownsSource=p=>p.exampleId===source || p.exampleDestination===part.plateId ||
    p.exampleVisits?.some(v=>v.id===part.plateId) || p.exampleRow?.members?.some(m=>m.id===source);
  const matchesTitle=p=>[p.exampleId,p.name,p.exampleRow?.workTitle,p.exampleRow?.series,
    ...(p.exampleRow?.members??[]).flatMap(m=>[m.id,m.seriesId,m.series,m.workTitle,m.title])].some(value=>gameKey(value)===title);
  return active.find(p=>p.exampleId===source)??active.find(ownsSource)??active.find(matchesTitle)??
    cities.find(p=>!p.exampleId && gameKey(p.name)===title)??
    (!active.length?cities.find(p=>p.type==='city' && p.id===title):null);
}

// Keep an excerpt's internal coordinates and rotations. Dock the resulting
// footprints at their edges, with every plate's first placement at court height.
export function assembleCommunity(parts,places,bounds,onPlaced){
  const groups=new Map(),assembled=[],destinations=new Map();
  for(const p of parts){
    if(!p.community){assembled.push(p);continue;}
    let city=destinations.get(p.plateId);
    if(city===undefined){city=cityForExcerpt(p,places)??null;destinations.set(p.plateId,city);}
    const group=city?'city/'+city.id:'detached/'+gameKey(p.community.title);
    if(!groups.has(group))groups.set(group,new Map());
    const plates=groups.get(group);
    if(!plates.has(p.plateId))plates.set(p.plateId,[]);
    plates.get(p.plateId).push(p);
  }
  let nextZ=-480;
  for(const group of [...groups.keys()].sort(lexical)){
    const plates=[...groups.get(group).values()].sort((a,b)=>a[0].community.ordinal-b[0].community.ordinal ||
      lexical(a[0].plateId,b[0].plateId));
    const city=destinations.get(plates[0][0].plateId);
    const dock=city;
    // The pieces below are authored on whole pixels. Transfer the fractional
    // city offset once through the same anchor used by their collision and chart.
    const travel=city?.driftTarget||city?.cityTectonics?{city,x:Math.round(city.x),z:Math.round(city.z)}:null;
    // Unattached game groups extend west, clear of the native north-court cuts.
    const direction=!city || (city.exampleId??city.id)==='halo'?-1:1;
    const extent=city?.cityTectonics?.halfWidth??116;
    let edge=dock?Math.round(dock.x)+direction*extent:-1100;
    const dockEdge=edge;
    const entryZ=dock?Math.round(dock.z):nextZ;
    let deepest=0;
    for(const pieces of plates){
      let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity;
      for(const part of pieces){
        const box=bounds(part);
        left=Math.min(left,box.minX);right=Math.max(right,box.maxX);
        front=Math.min(front,box.minZ);back=Math.max(back,box.maxZ);
      }
      const dx=edge-(direction===1?left:right),dz=entryZ-back;
      const baseHeight=pieces[0].y;
      for(const part of pieces){
        const placed={...part,x:part.x+dx,y:part.y-baseHeight,z:part.z+dz,
          ...(travel?{travel}:{}),...(city?.exampleId?{cityOwner:city.exampleId}:{})};
        assembled.push(placed);
        if(city?.exampleId)onPlaced?.(placed,city,direction,dockEdge,entryZ);
      }
      deepest=Math.max(deepest,back-front);
      edge+=direction*Math.max(1,right-left);
    }
    if(!city)nextZ-=deepest+116;
  }
  return assembled;
}

// Coordinates are relative to the same mutable, authoritative city anchor
// read by the rider. Late readers can build at any tick on the trajectory.
export function attachToCity(object,travel){
  const {city,x,z}=travel;
  for(const [axis,origin,keys] of [['x',x,['minX','maxX','x']],['z',z,['minZ','maxZ','z']]]){
    for(const key of keys){
      const value=object[key];
      if(typeof value==='number')Object.defineProperty(object,key,{enumerable:true,configurable:true,get:()=>value+city[axis]-origin});
    }
  }
  for(const key of ['corners','vertices']){
    const points=object[key];
    if(!points)continue;
    Object.defineProperty(object,key,{enumerable:true,configurable:true,get:()=>points.map(p=>
      key==='corners'?[p[0]+city.x-x,p[1]+city.z-z]:[p[0]+city.x-x,p[1],p[2]+city.z-z])});
  }
}
