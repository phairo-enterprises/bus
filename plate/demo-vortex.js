import {demoNetwork} from './demo-network.js';
import {alphabet,decodeRoutes,registration,startBody,exactStep} from './demo-paths.js';
import {bearing,steer} from './demo-steering.js';
import {feet,registeredFooting} from './runner-forecast.js';
import {PLATE_HZ} from './plate-movement.js';
import {replayDigest} from './replay-digest.js';

export const signature=value=>replayDigest(JSON.stringify(value));
export const networkKey=signature(demoNetwork);
export const openNetwork=map=>decodeRoutes(map,demoNetwork);
export const watchTicks=PLATE_HZ/2;

// The preceding release has the same ground, Runner and straight segments.
// Rebuild its registration from the retained rows, without the new bends.
// A change to any old measured step therefore closes the migration path.
const priorScene='d88211b6ec7b51be7898361e5ddc6d7ca129963f4a9932a6a3b0dcf13df665fc';
const priorNetwork='79af6896c5538cd40255008c4dff1f27c6d9ba63ab27071c843bc04bf2034c93';
function earlierRoutes(){
  const {steering,...source}=demoNetwork.source;
  source.scene=priorScene;
  const indices=new Map(),moves=[];
  const paths=demoNetwork.paths.map(([a,b,path])=>{
    let text='';
    for(let i=0;i<path.length;i+=2){
      const index=64*alphabet.indexOf(path[i])+alphabet.indexOf(path[i+1]);
      if(!indices.has(index)){indices.set(index,moves.length);moves.push(demoNetwork.moves[index]);}
      const old=indices.get(index);
      text+=alphabet[old>>6]+alphabet[old%64];
    }
    return [a,b,text];
  });
  return signature({source,points:demoNetwork.points,moves,paths})===priorNetwork?source:null;
}
const previous=earlierRoutes();
export const previousNetwork=key=>Boolean(previous)&&key===priorNetwork;

// A draw belongs to an actor and a junction visit. View changes, frame
// drops and different iteration orders consume no random numbers.
export function drawFor(seed,id,visit){
  let x=(seed^Math.imul(visit+1,0x9e3779b9))>>>0;
  for(let i=0;i<id.length;i++)x=Math.imul(x^id.charCodeAt(i),16777619);
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}

// A direction can have short and long runs along the same row. The
// magnitude is an input duration, never a velocity multiplier.
const openStops=new Set(['cross','middle','west','finish','front','blue','tipT','rim','top','stripe']);
const preferred=new Set(['landing:gallery','north:short','ramp:link','seam:center','lower:stone','lane:link']);
export function compileVortex(graph){
  const cells=new Map();
  for(const point of graph.values()){
    const options=[];
    let total=0;
    for(const edge of point.edges){
      const target=graph.get(edge.to);
      const dx=target.x-point.x,dz=target.z-point.z;
      const weight=preferred.has(point.id+':'+edge.to)?3:1;
      for(const hold of openStops.has(point.id)?[0,watchTicks]:[0]){
        total+=weight;
        options.push({edge,dx,dz,magnitude:edge.steps.length,hold,weight,limit:total});
      }
    }
    cells.set(point.id,{total,options});
  }
  return cells;
}
export function choose(cell,seed,id,visit){
  const slot=drawFor(seed,id,visit)/4294967296*cell.total;
  return cell.options.find(option=>option.limit>slot);
}

// Four actual legs: east, downhill with a lookout, west with a lookout,
// then uphill. Each choice is shared with unrelated walks. On R11 the four
// conditional probabilities are 1/4, 1/8, 1/8 and 1/4.
export const circuit=Object.freeze(['gallery','cross','middle','number','gallery']);
const rests=[0,watchTicks,watchTicks,0];
export const matchesLeg=(i,from,to,hold)=>from===circuit[i]&&to===circuit[i+1]&&hold===rests[i];
export function circuitDraw(cells,seed,id,visit=0){
  for(let i=0;i<4;i++){
    const action=choose(cells.get(circuit[i]),seed,id,visit+i);
    if(!matchesLeg(i,circuit[i],action.edge.to,action.hold))return false;
  }
  return true;
}

const fail=reason=>({ok:false,official:false,reason});
const same=(a,b)=>signature(a)===signature(b);
const counted=n=>Number.isSafeInteger(n)&&n>=0;

// Replay is deliberately independent of cached proxy deltas. Every input,
// including a stop during a forecast interval, goes through the real CMC.
// The seal is retained by the witnessing session, never supplied by a peer.
export function auditCycle(map,record,seal){
  if(!record||!seal||!record.witness||record.witness!==seal.witness||
      record.bot!==seal.bot||record.name!==seal.name||record.seed!==seal.seed||
      record.start!==seal.start||record.visit!==seal.visit||![1,2].includes(record.version)||
      !counted(record.visit)||!counted(record.start)||!counted(record.end))return fail('Unwitnessed start');
  const old=record.version===1;
  if(old ? !previousNetwork(record.network)||!same(record.source,previous)
         : record.network!==networkKey||!same(record.source,registration(map)))return fail('Different map or CMC');
  if(!Array.isArray(record.legs)||record.legs.length!==4)return fail('Incomplete circuit');
  const graph=openNetwork(map),cells=compileVortex(graph);
  const spawn=graph.get(circuit[0]);
  if(signature(record.origin)!==seal.origin||!record.origin.grounded||
      registeredFooting(map.space,feet(record.origin))!==spawn.support||
      !same(feet(record.origin),feet(startBody(map,spawn)))||
      (record.origin.logicTick??0)!==record.start)return fail('Different checkpoint');
  const b={...record.origin};
  let clock=record.start,native=0,recovered=0,contacts=0;
  for(let i=0;i<4;i++){
    const leg=record.legs[i],picked=choose(cells.get(circuit[i]),record.seed,record.bot,record.visit+i);
    if(!leg||leg.visit!==record.visit+i||!matchesLeg(i,leg.from,leg.to,leg.hold)||
        picked.edge.to!==leg.to||picked.hold!==leg.hold||leg.start!==clock||leg.teleport!==false||
        !Array.isArray(leg.runs))return fail('Broken intent or discontinuity');
    const next=old||leg.hold?null:choose(cells.get(leg.to),record.seed,record.bot,leg.visit+1).edge;
    const planned=old?picked.edge.steps:steer(picked.edge,bearing(b),next,graph.get(leg.from).support);
    let index=0;
    for(const run of leg.runs){
      if(!run||run.tick!==clock+1||!['exact','strawman'].includes(run.mode)||
          !counted(run.count)||!run.count||run.count>planned.length+leg.hold-index)return fail('Missing input span');
      for(let j=0;j<run.count;j++,index++){
        const row=planned[index];
        if(run.mask!==(row?.[0]??0)||run.contact!==(row?.[8]??false)||run.steer!==row?.[9])return fail('Different command');
        const hit=exactStep(map,b,run.mask,++clock,run.steer);
        if(hit!==run.contact||!b.grounded||b.inVoid||b.nookRide||
            registeredFooting(map.space,feet(b))!==(row?.[7]??graph.get(leg.to).support))return fail('Contact mismatch');
        if(hit)contacts++;
        if(run.mode==='exact')native++;else recovered++;
      }
    }
    if(index!==planned.length+leg.hold||clock!==leg.end||signature(b)!==leg.state||
        !same(feet(b),feet(startBody(map,graph.get(leg.to)))))return fail('Incomplete native leg');
  }
  if(clock!==record.end||record.end!==seal.end||signature(record)!==seal.digest)return fail('Different witness record');
  return {ok:true,official:false,clock,native,recovered,contacts,digest:seal.digest};
}

export function cycleLedger(map,seed,{reviewCost}={}){
  const seals=new Map(),recent=new Map(),proved=new Set();
  let serial=0,priorCount=0;
  function witness(actor,attempt){
    const {id:bot,name,clock:end}=actor;
    const witness='local-'+(++serial);
    const {legacy,...body}=attempt;
    const record={version:legacy?1:2,bot,name,seed,witness,end,source:legacy?previous:registration(map),
      network:legacy?priorNetwork:networkKey,...body};
    const {start,visit}=attempt;
    const seal={witness,bot,name,seed,start,end,visit,origin:signature(record.origin),digest:signature(record)};
    // Keep the most recent unclaimed capture per actor. An evicted or
    // replaced request cannot be used to claim another attempt.
    const old=recent.get(bot);
    if(old)seals.delete(old.record.witness);
    recent.set(bot,{record,seal});seals.set(witness,seal);
    return witness;
  }
  function request(id,submitted){
    const seal=seals.get(id);
    if(!seal)return fail('Capture expired');
    if(proved.has(id))return fail('Already counted');
    const record=submitted??recent.get(seal.bot).record;
    const result=auditCycle(map,record,seal);
    if(!result.ok)return result;
    // The demo only estimates work. No wallet, purchase or online rank API.
    const estimate=reviewCost?.({inputs:result.native+result.recovered,synthetic:true})??null;
    proved.add(id);
    return {...result,bot:seal.bot,name:seal.name,estimate,count:priorCount+proved.size,charged:0};
  }
  // Only the most recent seal per synthetic actor can still be requested.
  function snapshot(){
    return {serial,count:priorCount+proved.size,entries:[...recent.values()].map(({record,seal})=>
      ({record,seal,done:proved.has(seal.witness)}))};
  }
  function reopen({serial:cursor,count,entries},cast){
    if(!counted(cursor)||!counted(count)||count>cursor||entries.length>cast.size)throw Error('Invalid Demo ledger');
    for(const {record,seal,done} of entries){
      const {bot,witness}=seal;
      if(!cast.has(bot)||record.seed!==seed||recent.has(bot)||seals.has(witness)||
        !auditCycle(map,record,seal).ok)throw Error('Invalid Demo capture');
      seals.set(witness,seal);recent.set(bot,{record,seal});
      if(done)proved.add(witness);
    }
    if(proved.size>count)throw Error('Invalid Demo count');
    serial=cursor;priorCount=count-proved.size;
  }
  return {witness,request,snapshot,reopen,inspect(id){
    const r=recent.get(id);
    return r?{witness:r.record.witness,end:r.record.end,proved:proved.has(r.record.witness)}:null;
  },archive(id){const r=recent.get(id);return r&&structuredClone(r.record);},get count(){return priorCount+proved.size;}};
}
