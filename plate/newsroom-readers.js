// The host and device writer step the same three existing resident identities.
// Inputs are the qualified physical destinations published at the newsroom.
const scale=4096, speed=2, readTime=360, visitTime=480;
const readerIds=['sandbox-B0998','sandbox-B0999','sandbox-B1000'];
const phases=['reading','visiting','arrived','returning','away'];
const validTick=t=>Number.isSafeInteger(t)&&t>=0;
const point=p=>p&&[p.x,p.y,p.z].every(n=>Number.isSafeInteger(Math.round(n*scale))&&Number.isFinite(n));
const quantize=n=>Math.round(n*scale)/scale;
const copy=p=>({x:quantize(p.x),y:quantize(p.y),z:quantize(p.z)});
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.z-b.z));
const identity=p=>p.cityProfile?.id??p.exampleId;
const destination=p=>typeof identity(p)==='string'&&p.exampleActive!==false&&point(p.arrival);
const hash=n=>{n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);return (n^(n>>>15))>>>0;};

function choose(rows,seed,ordinal,issue){
  if(!rows.length)return null;
  // Each reader notices two listings. Within that shortlist the higher
  // published attention wins; ties keep the bulletin's display order.
  const h=hash(seed^hash(ordinal+1)^hash(issue));
  const a=h%rows.length,b=hash(h+1)%rows.length;
  const left=rows[a],right=rows[b];
  const metric=(place,key)=>{const row=place.cityProfile??place.exampleRow;return row?.[key]>0?row[key]:0;};
  for(const key of ['subscribers','usage']){
    const difference=metric(left,key)-metric(right,key);
    if(difference)return difference>0?left:right;
  }
  return rows[Math.min(a,b)];
}

// The newsroom aisle, east street, main court and city spine are continuous
// authored floors. The final branches use the Halo and Gears slips, independent
// of the compilation currently occupying either one. Each bend clears a slab
// edge, the cabinet bank, or a solid by the resident's radius.
const street=[[1544,-136],[1384,-80],[976,16],[976,64],[960,72]];
const slips=[
  {goal:[252,786.9],road:[[592,192],[584,640],[560,776],[544,784]]},
  {goal:[1006,1047.9],road:[[608,184],[616,1056]]}
];
function streetRoute(chair,landing){
  if(chair.y!==430||Math.abs(chair.x-1540)>72||chair.z < -175||chair.z > -140)return null;
  const slip=slips.find(({goal:[x,z]})=>landing.y===430&&Math.abs(x-landing.x)<=8&&Math.abs(z-landing.z)<=8);
  const walk=[chair,...street.concat(slip?slip.road:[[592,192]]).map(([x,z])=>({x,y:430,z}))];
  if(slip)return [...walk,landing].map(point=>({point,mode:'walking'}));
  // Cross the court normally before calling on Vector Traversal to cover
  // the gap to a detached or relocated plate.
  return [...walk.map(point=>({point,mode:'walking'})),...airLegs(walk.at(-1),landing).slice(1)];
}
function airLegs(from,to){
  // In the starting district and its city gallery, all authored ground along
  // this corridor is at or below y=217 (y grows downward). Outside it, clear
  // the entire authored terrain envelope, including the summit.
  const central=p=>p.x>=100&&p.x<=1620&&p.z>=-195&&p.z<=1720;
  const cruise=Math.min(from.y,to.y,central(from)&&central(to)?150:-3700);
  return [copy(from),{...copy(from),y:cruise},{...copy(to),y:cruise},copy(to)].map(point=>({point,mode:'vehicle'}));
}
function flight(from,to){
  let path=streetRoute(from,to);
  if(!path){
    const back=streetRoute(to,from);
    path=back?back.map((p,i)=>({point:p.point,mode:back[i+1]?.mode??p.mode})).reverse():airLegs(from,to);
  }
  const stops=path.map(p=>copy(p.point)),modes=path.slice(1).map(p=>p.mode);
  const durations=stops.slice(1).map((stop,i)=>Math.max(1,Math.ceil(distance(stops[i],stop)/(modes[i]==='walking'?1:speed))));
  return {stops,durations,modes};
}
function inFlight(route,elapsed){
  for(let i=0;i<route.durations.length;i++){
    const duration=route.durations[i],a=route.stops[i],b=route.stops[i+1];
    if(elapsed<=duration){
      const t=Math.max(0,elapsed),coordinate=k=>quantize(a[k]+(b[k]-a[k])*t/duration);
      return {x:coordinate('x'),y:coordinate('y'),z:coordinate('z')};
    }
    elapsed-=duration;
  }
  return {...route.stops.at(-1)};
}
function at(s,tick){return s.flight?inFlight(s.flight,tick-s.since):s.position;}
// A moving reader sends only already committed legs through the next slow
// poll. The first leg retains its exact starting tick and point so a reader
// on either side of a bend follows the same fixed-point positions as the host.
function confirmedMotion(s,tick){
  if(!s.flight)return null;
  let start=s.since,motion=null;
  const {stops,durations}=s.flight;
  for(let i=0;i<durations.length;i++){
    const duration=durations[i],end=start+duration;
    if(end>tick){
      const a=stops[i],b=stops[i+1];
      motion??=[start,a.x,a.y,a.z];
      motion.push(duration,b.x-a.x,b.y-a.y,b.z-a.z);
      if(end>=tick+600)break;
    }
    start=end;
  }
  return motion;
}
function startTrip(s,phase,from,to,tick){
  s.phase=phase;s.since=tick;s.flight=flight(from,to);s.position=copy(from);
  s.due=tick+s.flight.durations.reduce((a,b)=>a+b,0);
}
function resetReader(readerId,desk,index,tick){
  const position={x:desk.x+[-72,0,72][index],y:desk.y,z:desk.z+[21,54,21][index]};
  return {readerId,phase:'reading',issue:0,since:tick,due:tick+readTime+index*120,position,
    compilationId:null,plateId:null,title:null,readTick:null,arrivalTick:null,flight:null};
}
function validSaved(s,i){
  return s?.readerId===readerIds[i]&&phases.includes(s.phase)&&validTick(s.since)&&validTick(s.due)&&
    s.due>=s.since&&validTick(s.issue)&&point(s.position)&&
    (s.readTick===null||validTick(s.readTick))&&(s.arrivalTick===null||validTick(s.arrivalTick))&&
    (s.phase!=='visiting'&&s.phase!=='arrived'||typeof s.compilationId==='string'&&typeof s.plateId==='string')&&
    (s.phase==='visiting'||s.phase==='returning'?s.flight?.stops?.length>=2&&s.flight.stops.length<=20&&s.flight.stops.every(point)&&
      s.flight.durations?.length===s.flight.stops.length-1&&s.flight.durations.every(t=>validTick(t)&&t>0):s.flight===null);
}
function copyStates(states){
  return states.map(s=>({...s,position:{...s.position},flight:s.flight?{stops:s.flight.stops.map(p=>({...p})),
    durations:[...s.flight.durations],modes:[...(s.flight.modes??[])]}:null}));
}

export function createNewsroomReaders({seed=318,saved,desk={x:1540,y:430,z:-195}}={}){
  if(!point(desk)||!Number.isInteger(seed))throw Error('Invalid newsroom coordinates or population seed.');
  let clock=null,states=[],catalogue=null,candidates=[],byPlate=new Map();
  if(saved!=null){
    if(saved.version!==1||!validTick(saved.clock)||!Array.isArray(saved.states)||
      saved.states.length!==readerIds.length||!saved.states.every(validSaved)||!Number.isInteger(saved.seed))
      throw Error('Invalid saved newsroom readers.');
    seed=saved.seed;clock=saved.clock;states=copyStates(saved.states);
  }
  function bulletin(places){
    if(places===catalogue)return;
    catalogue=places;candidates=places.filter(destination);byPlate=new Map(candidates.map(p=>[p.id,p]));
  }
  function destinationFor(s){
    const p=byPlate.get(s.plateId);
    return p&&identity(p)===s.compilationId?p:null;
  }
  function reading(s,index,tick){
    const fresh=resetReader(s.readerId,desk,index,tick);
    Object.assign(s,{...fresh,issue:s.issue});
  }
  function next(s,index,tick,onArrival){
    const chair=resetReader(s.readerId,desk,index,tick).position;
    if(s.phase==='reading'){
      const place=choose(candidates,seed,index,++s.issue);
      if(!place){s.since=tick;s.due=tick+readTime;return;}
      s.compilationId=identity(place);s.plateId=place.id;s.title=place.name;s.readTick=tick;
      startTrip(s,'visiting',chair,place.arrival,tick);return;
    }
    if(s.phase==='visiting'){
      const place=destinationFor(s),landed=at(s,tick);
      if(!place){startTrip(s,'returning',landed,chair,tick);return;}
      if(distance(landed,place.arrival)>speed){
        startTrip(s,'visiting',landed,place.arrival,tick);return;
      }
      s.position=copy(place.arrival);s.since=tick;s.due=tick+visitTime;s.flight=null;
      s.phase='arrived';s.arrivalTick=tick;
      onArrival({readerId:s.readerId,compilationId:s.compilationId,plateId:s.plateId,readTick:s.readTick,arrivalTick:tick});
      return;
    }
    if(s.phase==='arrived'){startTrip(s,'returning',s.position,chair,tick);return;}
    reading(s,index,tick);
  }
  function advance(tick,places,onArrival=()=>{},available=()=>true){
    if(!validTick(tick)||!Array.isArray(places))throw Error('Invalid newsroom bulletin or simulation tick.');
    if(clock!==null&&tick<clock)return;
    bulletin(places);
    if(clock===null){states=readerIds.map((id,i)=>resetReader(id,desk,i,tick));clock=tick;}
    const gap=tick-clock;
    // A suspended/unoccupied World has no observations for the missing time.
    // Move its deadlines forward, keeping the original read receipt identity.
    if(gap>120)for(const s of states){s.since+=gap;s.due+=gap;}
    for(const [i,s] of states.entries()){
      if(!available(s.readerId)){s.phase='away';s.flight=null;continue;}
      if(s.phase==='away')reading(s,i,tick);
      const place=destinationFor(s);
      if((s.phase==='visiting'||s.phase==='arrived')&&!place){
        startTrip(s,'returning',at(s,tick),resetReader(s.readerId,desk,i,tick).position,tick);
      }else if(s.phase==='arrived')s.position=copy(place.arrival);
    }
    // A host receipt can cover several ticks. Apply arrivals in world order
    // even when a later resident in the register reaches a city first.
    for(;;){
      let due=null,index=-1;
      for(const [i,s] of states.entries())if(s.phase!=='away'&&s.due<=tick&&(!due||s.due<due.due)){due=s;index=i;}
      if(!due)break;
      next(due,index,due.due,onArrival);
    }
    clock=tick;
  }
  function readers(withMotion=false){
    return states.filter(s=>s.phase!=='away').map(s=>{
      const motion=withMotion&&confirmedMotion(s,clock);
      const position={...at(s,clock)};
      let vehicle;
      if(!withMotion && s.flight && position.y!==desk.y){
        const {stops}=s.flight,a=stops[0],b=stops.at(-1);
        vehicle={heading:Math.atan2(b.x-a.x,b.z-a.z)};
      }
      return {readerId:s.readerId,phase:s.phase,compilationId:s.compilationId,plateId:s.plateId,
        title:s.title,readTick:s.readTick,arrivalTick:s.arrivalTick,position,...(vehicle?{vehicle}:{}),...(motion?{motion}:{})};
    });
  }
  return {advance,readers,snapshot:()=>clock===null?null:{version:1,seed,clock,states:copyStates(states)}};
}
