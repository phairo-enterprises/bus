// Tectonic positions are authoritative integer movement subpixels. A snapshot is
// the last command boundary; present positions and forecasts are pure readings.
import {PLATE_HZ,PLATE_SCALE as S} from './plate-movement.js';
import {CITY_TICKS_PER_SUBPIXEL} from './community-drift.js';

import {physicalFootprint,validateAttachments,cityOverlap,contactEscape,contactIntervals,diagonalContactTick} from './city-footprint.js';

const hour=3600*PLATE_HZ;
const coordinateLimit=30_000_000;
const integer=Number.isSafeInteger;
const count=n=>integer(n)&&n>=0;
const label=id=>typeof id==='string'&&id.length>0&&id.length<=256;
const position=p=>p&&[p.x,p.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=coordinateLimit&&integer(v*S));
const whole=p=>position(p)&&integer(p.x)&&integer(p.z);
// The reducer runtime has JSON but lacks browser structured cloning. Snapshots
// consist exclusively of finite numbers, strings, booleans, nulls and arrays.
const copy=globalThis.structuredClone??(value=>JSON.parse(JSON.stringify(value)));
const compare=(a,b)=>a<b?-1:a>b?1:0;
const approach=(a,b,n)=>a+Math.sign(b-a)*Math.min(Math.abs(b-a),n);
const clocks=new WeakMap();

function dimensions(city){
  // One completed visit adds one area unit. Integer square root converts
  // cumulative area to a linear extension in authored plate units.
  const growth=Math.floor(Math.sqrt(city.visits*16));
  const halfWidth=city.baseWidth+growth,halfDepth=city.baseDepth+growth;
  const physical=physicalFootprint(halfWidth,halfDepth,city.attachments);
  // Unit density makes mass equal to the actual footprint area. The positive
  // base period preserves the slow-motion bound even for the tiniest plate.
  return {...physical,halfWidth,halfDepth,stepTicks:CITY_TICKS_PER_SUBPIXEL+physical.mass/4096};
}
function plan(cities) {
  const genres=new Map();
  for(const c of cities){
    Object.assign(c,dimensions(c));
    c.target=null;
    if(!c.active)continue;
    if(c.steer){c.target=c.steer;continue;}
    if(!c.genreId||!c.genreAnchor)continue;
    if(!genres.has(c.genreId))genres.set(c.genreId,[]);
    genres.get(c.genreId).push(c);
  }
  for(const peers of genres.values()){
    peers.sort((a,b)=>(b.subscribers??0)-(a.subscribers??0)||
      (b.usage??0)-(a.usage??0)||b.visits-a.visits||compare(a.id,b.id));
    let previous=null;
    for(const c of peers){
      if(!c.visits&&!(c.usage>0)&&!(c.subscribers>0))continue;
      // Successive occupied berths of a genre are spaced by real plate widths.
      const wanted=previous?previous.x+previous.east-c.bounds.minX+29:c.genreAnchor.x;
      const x=Math.max(-coordinateLimit,Math.min(coordinateLimit,wanted));
      c.target={x,z:c.genreAnchor.z};
      previous={x,east:c.bounds.maxX};
    }
  }
}
function steps(elapsed,period){
  const numerator=elapsed*4096,denominator=period*4096;
  return integer(numerator)?Math.floor(numerator/denominator):Number(BigInt(elapsed)*4096n/BigInt(denominator));
}
function delta(c,axis,start,end){
  if(!c.target)return 0;
  const distance=steps(end-c.epoch,c.stepTicks)-steps(start-c.epoch,c.stepTicks);
  return approach(c[axis],c.target[axis]*S,distance)-c[axis];
}
function collides(a,b){
  return cityOverlap(a,b,(b.x-a.x)/S,(b.z-a.z)/S);
}
function near(a,b){
  return cityOverlap(a,b,(b.x-a.x)/S,(b.z-a.z)/S,true);
}
function independent(cities){
  // Disjoint swept rectangles can jump straight to their destinations.
  const sweeps=cities.map(c=>{
    const x=c.target?c.target.x*S:c.x,z=c.target?c.target.z*S:c.z;
    return {left:Math.min(c.x,x)+c.bounds.minX*S,right:Math.max(c.x,x)+c.bounds.maxX*S,
      low:Math.min(c.z,z)+c.bounds.minZ*S,high:Math.max(c.z,z)+c.bounds.maxZ*S};
  }).sort((a,b)=>a.left-b.left);
  for(let i=0;i<sweeps.length;i++)for(let j=i+1;j<sweeps.length&&sweeps[j].left<=sweeps[i].right;j++){
    if(sweeps[i].low<=sweeps[j].high&&sweeps[j].low<=sweeps[i].high)return false;
  }
  return true;
}
function clearTravel(cities,start,end){
  // The proposed interval ends before any city finishes an axis. Relative
  // positions are linear there, with less than two subpixels of rounding
  // error from the two independently quantized clocks.
  const travel=cities.map(c=>({c,dx:delta(c,'x',start,end),dz:delta(c,'z',start,end)}));
  for(let i=0;i<travel.length;i++)for(let j=0;j<i;j++){
    const {c:a,dx:ax,dz:az}=travel[i],{c:b,dx:bx,dz:bz}=travel[j];
    if(!ax&&!az&&!bx&&!bz)continue;
    const x=a.x-b.x,z=a.z-b.z,ex=x+ax-bx,ez=z+az-bz;
    if(Math.min(x,ex)>(b.bounds.maxX-a.bounds.minX)*S+2||Math.max(x,ex)<(b.bounds.minX-a.bounds.maxX)*S-2||
      Math.min(z,ez)>(b.bounds.maxZ-a.bounds.minZ)*S+2||Math.max(z,ez)<(b.bounds.minZ-a.bounds.maxZ)*S-2)continue;
    // An identically phased pair with the same free translation keeps its
    // separation. Interference from a third plate is checked by its own pair.
    if(a.stepTicks===b.stepTicks&&a.epoch===b.epoch&&ax===bx&&az===bz&&!collides(a,b))continue;
    return false;
  }
  return true;
}
function integrate(cities,start,end,axis=null){
  // Every authored city half-extent is at least 8 units. The fastest plate
  // moves less than 6.6 units per axis in one hour, even under a long replay.
  // An unsteered plate stays wherever the contact left it.
  const prior=new Map(cities.map(c=>[c.id,[c.x,c.z,c.damage,c.contacts.join('\n')]]));
  for(const c of cities){
    c.x+=delta(c,'x',start,end);
    c.z+=delta(c,'z',start,end);
  }
  const contacts=new Map(cities.map(c=>[c.id,new Set()]));
  for(let i=0;i<cities.length;i++){
    const p=cities[i];
    for(let j=i+1;j<cities.length;j++){
      const q=cities[j];
      const [px,pz]=prior.get(p.id),[qx,qz]=prior.get(q.id);
      const x=(q.x-p.x)/S,z=(q.z-p.z)/S;
      const oldX=(qx-px)/S,oldZ=(qz-pz)/S;
      const xHit=axis!=='z'&&(axis==='x'||collides(p,q))?contactEscape(p,q,'x',oldX,x,z,axis==='x'):null;
      const zHit=axis!=='x'&&(axis==='z'||collides(p,q))?contactEscape(p,q,'z',oldZ,z,x,axis==='z'):null;
      if(xHit||zHit){
        const pushX=xHit&&(!zHit||xHit.entered&&!zHit.entered||
          xHit.entered===zHit.entered&&Math.abs(xHit.value-x)<=Math.abs(zHit.value-z));
        if(pushX)q.x=p.x+xHit.value*S;
        else q.z=p.z+zHit.value*S;
        if(p.mass>q.mass)contacts.get(q.id).add(p.id);
      }else if(q.contacts.includes(p.id))contacts.get(q.id).add(p.id);
    }
  }
  // A third plate can be squeezed between two heavier plates. Keep heavier
  // positions fixed, then use the nearest clear face of their union. Moving
  // to an exposed boundary guarantees separation even in a closed pocket.
  for(let j=1;j<cities.length;j++){
    const q=cities[j],blockers=cities.slice(0,j);
    if(!blockers.some(p=>collides(p,q)))continue;
    const choices=[];
    for(const p of blockers){
      for(const span of contactIntervals(p,q,'x',(q.z-p.z)/S))for(const edge of span)choices.push({x:p.x+edge*S,z:q.z});
      for(const span of contactIntervals(p,q,'z',(q.x-p.x)/S))for(const edge of span)choices.push({x:q.x,z:p.z+edge*S});
    }
    choices.sort((a,b)=>(Math.abs(a.x-q.x)+Math.abs(a.z-q.z))-(Math.abs(b.x-q.x)+Math.abs(b.z-q.z))||a.x-b.x||a.z-b.z);
    const escape=choices.find(pos=>!blockers.some(p=>collides(p,{...q,...pos})));
    Object.assign(q,escape);
  }
  const byId=new Map(cities.map(c=>[c.id,c]));
  for(const c of cities){
    // In a chain, the leading plate can sweep over more than one original
    // position. Only the adjacent physical face transmits the impact.
    const touching=[...contacts.get(c.id)].filter(id=>near(byId.get(id),c));
    c.damage+=touching.filter(id=>!c.contacts.includes(id)).length;
    c.contacts=touching;
  }
  return cities.some(c=>{const [x,z,damage,contacts]=prior.get(c.id);
    return x!==c.x||z!==c.z||damage!==c.damage||contacts!==c.contacts.join('\n');});
}
function ordered(cities){
  return cities.filter(c=>c.active).sort((a,b)=>b.mass-a.mass||compare(a.id,b.id));
}
function simulate(initial,tick,cache){
  // Samples replace scalar poses and contact lists, and share immutable rigid footprints.
  const rows=initial.cities.map(c=>({...c})), all=ordered(rows);
  if(!all.some(c=>c.target||c.contacts.length))return rows;
  let at=initial.tick;
  if(cache?.rows&&cache.tick<=tick&&cache.tick>at){
    const positions=new Map(cache.rows.map(c=>[c.id,c]));
    for(const c of rows)Object.assign(c,positions.get(c.id));
    at=cache.tick;
  }
  if(at>=tick)return rows;
  if(independent(all)){integrate(all,at,tick);return rows;}
  while(at<tick){
    let xMoves=false,zMoves=false,stop=Infinity;
    for(const c of all){
      if(!c.target)continue;
      const dx=Math.abs(c.x-c.target.x*S),dz=Math.abs(c.z-c.target.z*S);
      xMoves||=dx!==0;zMoves||=dz!==0;
      for(const distance of [dx,dz])if(distance){
        const eta=Math.ceil(c.epoch+(steps(at-c.epoch,c.stepTicks)+distance)*c.stepTicks);
        stop=Math.min(stop,Math.max(at+1,eta));
      }
    }
    const axis=xMoves&&!zMoves?'x':zMoves&&!xMoves?'z':null;
    let boundary=axis?stop:Math.min(stop,at+(hour-at%hour));
    let free=false;
    if(!axis&&tick-boundary>8*hour){
      // Leap over whole, collision-free hours on long routes. Halving a
      // candidate retains an hourly boundary as soon as contact is possible.
      const n=Math.floor((Math.min(stop,tick)-boundary)/hour);
      for(let hours=n;hours>=1;hours=Math.floor(hours/2)){
        const candidate=boundary+hours*hour;
        if(clearTravel(all,at,candidate)){boundary=candidate;free=true;break;}
      }
    }
    if(!axis&&!free&&(xMoves||zMoves)){
      // Event boundaries depend on the full physical interval, even for a
      // request ending earlier. A drawn intermediate frame cannot erase a hit.
      const duration=boundary-at;
      const motions=all.map(c=>[delta(c,'x',at,boundary),delta(c,'z',at,boundary)]);
      for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
        const a=all[i],b=all[j],dx=(motions[j][0]-motions[i][0])/S,dz=(motions[j][1]-motions[i][1])/S;
        if(!dx||!dz||b.contacts.includes(a.id)||collides(a,b))continue;
        const x=(b.x-a.x)/S,z=(b.z-a.z)/S;
        const first=diagonalContactTick(a,b,x,z,dx,dz,duration,t=>({
          x:x+(delta(b,'x',at,at+t)-delta(a,'x',at,at+t))/S,
          z:z+(delta(b,'z',at,at+t)-delta(a,'z',at,at+t))/S
        }));
        boundary=Math.min(boundary,at+first);
      }
    }
    const next=Math.min(tick,boundary);
    const changed=integrate(all,at,next,axis);
    // A query ending inside a straight-axis sweep is an observation, never
    // an integration boundary. Caching it could change a later contact count.
    if(next===boundary&&cache){cache.tick=next;cache.rows=rows.map(c=>({...c}));}
    if(!changed&&next-at>=hour&&all.every(c=>c.stepTicks<=next-at))break;
    at=next;
    if(at<tick&&at%hour===0&&all.every(c=>!c.target||c.x===c.target.x*S&&c.z===c.target.z*S))break;
  }
  return rows;
}
function validateEntry(e){
  validateAttachments(e?.attachments);
  if(!e||!label(e.id)||!label(e.plateId)||!position(e)||
    ![e.halfWidth,e.halfDepth].every(v=>integer(v)&&v>=8&&v<=coordinateLimit)||
    ![e.subscribers,e.usage].every(v=>v===null||count(v))||
    !(e.genreId===null||label(e.genreId))||!(e.genreAnchor===null||whole(e.genreAnchor)))throw Error('Invalid tectonic city.');
}
function publicSample(c){
  return {id:c.id,plateId:c.plateId,x:c.x/S,z:c.z/S,target:c.target&&{...c.target},genreId:c.genreId,
    bounds:c.bounds,footprint:c.footprint,mass:c.mass,visits:c.visits,damage:c.damage,halfWidth:c.halfWidth,halfDepth:c.halfDepth,
    stepTicks:c.stepTicks,epoch:c.epoch,steered:Boolean(c.steer)};
}
export function createCityTectonics(saved){
  let state={version:1,tick:0,cities:[],readers:[],running:false};
  if(saved){
    if(saved.version!==1||!count(saved.tick)||!Array.isArray(saved.cities)||!Array.isArray(saved.readers))throw Error('Invalid tectonic snapshot.');
    state=copy(saved);
    const ids=new Set(),readers=new Set();
    for(const c of state.cities){
      validateEntry({...c,x:c.x/S,z:c.z/S,halfWidth:c.baseWidth,halfDepth:c.baseDepth});
      if(ids.has(c.id)||!count(c.epoch)||c.epoch>state.tick||!count(c.visits)||c.visits>2**40||
        !count(c.damage)||typeof c.active!=='boolean'||!Array.isArray(c.contacts)||!c.contacts.every(label)||
        !(c.steer===null||whole(c.steer)))throw Error('Invalid tectonic city history.');
      ids.add(c.id);
    }
    for(const [id,tick] of state.readers){
      if(!label(id)||readers.has(id)||!count(tick)||tick>state.tick)throw Error('Invalid newsroom arrival history.');
      readers.add(id);
    }
    plan(state.cities);
  }
  let cache={},last=null,demandStarted=Boolean(state.running||state.cities.some(c=>c.visits||c.steer||c.usage>0||c.subscribers>0));
  const read=tick=>{
    if(!count(tick)||tick<state.tick)throw Error('Invalid tectonic sample tick.');
    if(last?.tick!==tick)last={tick,rows:simulate(state,tick,cache)};
    return last.rows;
  };
  function commit(tick){
    state={...state,tick,cities:copy(read(tick))};cache={};last=null;
  }
  function applyPlan(){
    plan(state.cities);
    // Growth or roster activation can establish contact at this exact tick,
    // including between cities with no current route.
    if(demandStarted)integrate(ordered(state.cities),state.tick,state.tick);
  }
  function sync(entries,tick){
    if(!Array.isArray(entries)||!count(tick)||tick<state.tick)return false;
    const ids=new Set(),slots=new Set();
    for(const e of entries){validateEntry(e);if(ids.has(e.id)||slots.has(e.plateId))throw Error('Duplicate tectonic city.');ids.add(e.id);slots.add(e.plateId);}
    const demands=entries.some(e=>e.usage>0||e.subscribers>0||e.attachments?.boxes.length);
    const previous=new Map(state.cities.map(c=>[c.id,c]));
    const same=entries.every(e=>{
      const old=previous.get(e.id);
      return old?.active&&old.plateId===e.plateId&&old.genreId===e.genreId&&old.genreAnchor?.x===e.genreAnchor?.x&&old.genreAnchor?.z===e.genreAnchor?.z&&
        old.baseWidth===e.halfWidth&&old.baseDepth===e.halfDepth&&JSON.stringify(old.attachments??null)===JSON.stringify(e.attachments??null)&&old.usage===e.usage&&old.subscribers===e.subscribers&&
        (demandStarted||old.x===e.x*S&&old.z===e.z*S);
    })&&state.cities.every(c=>c.active===ids.has(c.id));
    if(same)return false;
    commit(tick);
    const byId=new Map(state.cities.map(c=>[c.id,c]));
    for(const c of state.cities)c.active=ids.has(c.id);
    for(const e of entries){
      let c=byId.get(e.id);
      if(!c){
        c={id:e.id,x:e.x*S,z:e.z*S,epoch:tick,visits:0,damage:0,contacts:[],steer:null};
        state.cities.push(c);
      }else if(!demandStarted){c.x=e.x*S;c.z=e.z*S;}
      Object.assign(c,{plateId:e.plateId,genreId:e.genreId,genreAnchor:e.genreAnchor&&{...e.genreAnchor},
        attachments:e.attachments?copy(e.attachments):null,subscribers:e.subscribers,usage:e.usage,baseWidth:e.halfWidth,baseDepth:e.halfDepth,active:true});
    }
    demandStarted||=demands;
    applyPlan();return true;
  }
  function arrive({compilationId,plateId,readerId,readTick,arrivalTick}={}){
    if(!label(readerId)||!count(readTick)||!count(arrivalTick)||readTick>arrivalTick||arrivalTick<state.tick)return false;
    const index=state.cities.findIndex(c=>c.active&&c.id===compilationId&&c.plateId===plateId);
    const old=state.readers.find(([id])=>id===readerId);
    if(index<0||old&&old[1]>=readTick||state.cities[index].visits>=2**40)return false;
    commit(arrivalTick);
    const c=state.cities[index];c.visits++;c.epoch=arrivalTick;
    if(old)old[1]=readTick;else state.readers.push([readerId,readTick]);
    demandStarted=true;applyPlan();return true;
  }
  function steer(id,target,tick){
    if(!count(tick)||tick<state.tick||target!==null&&!whole(target))return false;
    const i=state.cities.findIndex(c=>c.active&&c.id===id);
    if(i<0)return false;
    const c=state.cities[i];
    if((c.steer?.x===target?.x)&&(c.steer?.z===target?.z))return false;
    commit(tick);state.cities[i].steer=target&&{x:target.x,z:target.z};
    demandStarted=true;applyPlan();return true;
  }
  return {sync,arrive,steer,snapshot:()=>({...copy(state),cities:state.cities.map(({footprint,...c})=>copy(c)),running:demandStarted}),get running(){return demandStarted;},
    sample(tick){return new Map(read(tick).filter(c=>c.active).map(c=>[c.id,publicSample(c)]));}};
}

// Keep forecast ownership out of public place records, which also travel through
// structuredClone/BroadcastChannel. A forecast of a passenger samples its carrier.
export function attachCityForecast(place,model,tick){
  clocks.set(place,{model,tick,id:place.exampleId});
}
export function forecastTectonicCity(place,horizon){
  const clock=clocks.get(place),now=place.cityTectonics;
  if(!clock||!now)return null;
  const next=clock.model.sample(clock.tick+horizon).get(clock.id);
  if(!next)return null;
  const distance=now.target?Math.max(Math.abs(now.x-now.target.x),Math.abs(now.z-now.target.z)):0;
  let remainingTicks=0;
  if(distance){
    remainingTicks=Math.ceil(now.epoch+(steps(clock.tick-now.epoch,now.stepTicks)+distance*S)*now.stepTicks)-clock.tick;
    // Only a city at least as massive can obstruct this route. A conservative
    // swept-envelope check avoids integrating years of travel to label one pin.
    const blocksRoute=[...clock.model.sample(clock.tick).values()].some(other=>{
      if(other.id===now.id||other.mass<now.mass)return false;
      const goal=other.target??other;
      const a=now.bounds,b=other.bounds;
      return Math.min(now.x,now.target.x)+a.minX<=Math.max(other.x,goal.x)+b.maxX&&
        Math.max(now.x,now.target.x)+a.maxX>=Math.min(other.x,goal.x)+b.minX&&
        Math.min(now.z,now.target.z)+a.minZ<=Math.max(other.z,goal.z)+b.maxZ&&
        Math.max(now.z,now.target.z)+a.maxZ>=Math.min(other.z,goal.z)+b.minZ;
    });
    if(blocksRoute||!count(clock.tick+remainingTicks))remainingTicks=null;
  }
  return {projected:{x:next.x,z:next.z},remainingTicks,mass:next.mass,damage:next.damage};
}
