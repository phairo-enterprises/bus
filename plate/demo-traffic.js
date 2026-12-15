import {PLATE_HZ,PLATE_SCALE as unit} from './plate-movement.js';
import {feet,registeredFooting} from './runner-forecast.js';
import {forecastStep,startBody,findPath,exactStep,sameFoot} from './demo-paths.js';
import {choose,compileVortex,cycleLedger,matchesLeg,matchesGravyNetwork,networkKey,openNetwork,signature} from './demo-vortex.js';
import {previousNetwork,reopenClip} from './demo-archive.js';
import {bearing,walk,steer,steeringTable} from './demo-steering.js';
import {planDetour} from './demo-target.js';

export const exactBudget=6;
const cast=[
  ['Cedar','stage'],['Mica','gallery'],['June','riseT'],['Sol','wingT'],['Nori','arch'],['Flint','finish'],
  ['Saffron','crest'],['Reed','west'],['Echo','bank'],['Harbor','rail'],['Fern','stripe'],['Clove','number'],
  ['Orbit','bend'],['Pip','right'],['Cove','turn'],['Fennel','left'],['Ash','short'],['Pearl','upper'],
  ['Linden','cut'],['Aster','blue'],['Frost','edge'],['Kite','view'],['Lark','step'],['Marlow','center'],
  ['Bay','ramp'],['Cobalt','link'],['Wren','lane'],['Maple','lower'],['Gale','stone'],['Sage','front']
];
const inks=[0xffb63c,0x52e9e2,0xff838f,0xc3a2ff,0x9cdb69,0x82b5fc];
export const routines=[
  {id:'slope',name:'Ramp run',stops:['gallery','number','arch','seam','ramp','front']},
  {id:'rim',name:'Upper loop',stops:['west','rim','gallery','cross','bank','east','landing']},
  {id:'watch',name:'Lookout',stops:['top','view','blue'],hold:PLATE_HZ},
  {id:'return',name:'Hill climb',stops:['front','finish','ridge','rail','landing']},
  {id:'trio',name:'Trio loop',stops:['landing','east','stripe','rail','west','landing'],group:3},
  {id:'sweep',name:'Group run',stops:['gallery','arch','top','link','front'],group:6},
  {id:'wander',name:'Vortex',stops:[]}
];
const still=plate=>[0,0,0,0,0,5,true,plate,false];
const complete=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>
  k==='motion'?JSON.stringify(a.motion)===JSON.stringify(b.motion):a[k]===b[k]);
const pointOf=b=>({...feet(b),vx:b.vx/unit,vy:b.vy/unit,vz:b.vz/unit,
  lookX:b.lookX,lookZ:b.lookZ,lookPitch:0,lookRoll:0,facing:b.facing});
const once=(runs,tick,mode,row,hit)=>{
  const last=runs.at(-1);
  if(last?.mode===mode&&last.mask===row[0]&&last.steer===row[9]&&last.contact===hit&&last.tick+last.count===tick)last.count++;
  else runs.push({tick,mode,mask:row[0],...(row[9]?{steer:row[9]}:{}),count:1,contact:hit});
};

export function createDemoTraffic(map,seed,options={}){
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw Error('A local Demo seed is required.');
  const graph=openNetwork(map),cells=compileVortex(graph),ledger=cycleLedger(map,seed,options);
  const actors=cast.map(([name,id],ordinal)=>{
    const point=graph.get(id),body=startBody(map,point);
    return {id:'demo-'+name.toLowerCase(),name,ordinal,color:inks[ordinal%inks.length],body,
      mode:'strawman',request:'auto',control:false,node:id,plate:point.support,clock:0,visit:0,
      checkpoint:{node:id,tick:0},lastNative:0,sequence:0,tasks:[],leg:null,attempt:null,
      pins:[],parked:null,departure:null,events:[],blocked:null};
  });
  const byId=new Map(actors.map(a=>[a.id,a]));
  const stats={exact:0,strawman:0,reconstructed:0,blocked:0};
  let selected=actors[0],clock=0,paused=false,preference='auto';
  const subscribers=new Map(),attended=new Set(),required=new Set();
  const known=new Set([...graph.values()].map(p=>p.support));
  const origin=graph.get('stage');
  const describe=node=>graph.get(node)?.label;
  const pointer=(to,title,hold=0)=>({node:to,label:describe(to),title,hold});
  const sequence=(a,title,goals,explicit=false)=>({id:a.id+'-'+(++a.sequence),title,goals,explicit,cursor:0});
  const approach=['tipT','wingT','lipT','stage','landing','gallery','number','arch','seam','ramp','front'];
  selected.tasks.push(sequence(selected,'Ramp run',approach.map(id=>pointer(id,'Ramp run'))));
  for(const a of actors.slice(2,4)){
    const path=a.name==='June'?['railT','stage','landing','crest','bank']:['tipT','stage','landing','west','rim'];
    a.tasks.push(sequence(a,'Starting T',path.map(id=>pointer(id,'Starting T'))));
  }

  // A subscription is a set of registered plate owners, independent of
  // rendering distance or the avatar chosen as director. Never promote a
  // stranger: the collection is closed over the synthetic cast above.
  function subscribe(observer,plates,{allowStrawman=false}={}){
    const list=new Set(plates.filter(p=>known.has(p)));
    if(list.size)subscribers.set(observer,{list,allowStrawman:allowStrawman===true});
    else subscribers.delete(observer);
    attended.clear();required.clear();
    for(const sub of subscribers.values())for(const plate of sub.list){
      attended.add(plate);
      if(!sub.allowStrawman)required.add(plate);
    }
  }
  function admissions(){
    const exact=new Set();
    if(preference==='strawman'&&!required.size)return exact;
    const consider=a=>{
      if(exact.size>=exactBudget||a.blocked)return;
      const watched=a.plate===selected.plate||attended.has(a.plate);
      if(required.has(a.plate)||preference!=='strawman'&&(
        a.request==='exact'||a.request==='auto'&&(a===selected||a.control||a.ordinal<exactBudget&&watched)
      ))exact.add(a.id);
    };
    consider(selected);
    for(const a of actors)if(a.control)consider(a);
    if(required.size)for(const a of actors)if(required.has(a.plate))consider(a);
    for(const a of actors)consider(a);
    return exact;
  }
  function event(a,type,more={}){
    a.events.push({tick:a.clock,type,...more});
    if(a.events.length>24)a.events.shift();
  }
  function fail(a,reason){
    a.blocked=reason;a.attempt=null;stats.blocked++;event(a,'blocked',{reason});
  }
  function inputAt(leg,step){
    return leg.steps[step]??leg.stationary;
  }

  // The prior full junction register remains parked for the current
  // action. Relinking reconstructs every proposed input since the last
  // native tick on that action, never a pose assignment or prize receipt.
  function restore(a){
    const leg=a.leg,prior=leg?.pending;
    if(!prior)return true;
    const b=structuredClone(prior.body);
    for(let i=prior.cursor;i<leg.cursor;i++){
      const row=inputAt(leg,i);
      const hit=exactStep(map,b,row[0],leg.start+i+1,row[9]);
      stats.reconstructed++;
      if(hit!==row[8])return false;
    }
    if(!complete(b,a.body))return false;
    leg.pending=null;
    event(a,'linked',{from:leg.start+prior.cursor});
    return true;
  }
  function transfer(a,exact){
    const mode=exact?'exact':'strawman';
    if(mode===a.mode)return;
    if(exact&&!restore(a)){fail(a,'Input mismatch');return;}
    a.mode=mode;
    event(a,mode);
  }
  function begin(a,edge,hold,activity,goal=null,visit=null,next){
    const point=graph.get(edge.to);
    const heading=edge.steps.length?bearing(a.body):undefined;
    const steps=edge.parts?walk(edge.parts,heading,a.plate,a.clock):
      edge.steps.length?steer(edge,heading,next,a.plate,a.clock):edge.steps;
    a.leg={from:edge.from,to:edge.to,steps,cursor:0,start:a.clock,hold,
      ...(heading!==undefined?{heading}:{}),...(next?{via:next.to}:{}),
      stationary:still(point.support),activity,goal,visit,runs:[],pending:null};
  }
  function wander(a){
    const visit=a.visit++,choice=choose(cells.get(a.node),seed,a.id,visit);
    const {edge,hold}=choice;
    if(a===selected&&matchesLeg(0,edge.from,edge.to,hold)){
      a.attempt={start:a.clock,origin:structuredClone(a.body),visit,legs:[]};
    }
    if(a.attempt&&!matchesLeg(a.attempt.legs.length,edge.from,edge.to,hold))a.attempt=null;
    // A preview never consumes a visit. The scheduled draw remains the
    // same regardless of subscription, display or simulation fidelity.
    const next=hold?undefined:choose(cells.get(edge.to),seed,a.id,a.visit).edge;
    begin(a,edge,hold,'Vortex',null,visit,next);
  }
  function plan(a){
    if(!a.tasks.length&&a.control){
      begin(a,{from:a.node,to:a.node,steps:[]},1,'Ready');
      a.leg.stationary=still(a.plate);
      return;
    }
    if(a.departure){
      begin(a,{from:a.node,to:a.node,steps:a.departure.back,parts:a.departure.inbound},0,'Return');
      a.leg.returning=a.departure.hit;
      a.departure=null;
      return;
    }
    if(!a.tasks.length){wander(a);return;}
    a.attempt=null;
    const task=a.tasks[0],goal=task.goals[task.cursor];
    const route=findPath(graph,a.node,goal.node);
    if(!route){fail(a,'No supported return');return;}
    if(route.length){
      const later=task.goals[task.cursor+1]??a.tasks[1]?.goals[0];
      const next=route[1]??(!goal.hold&&!goal.target&&later?
        findPath(graph,goal.node,later.node)?.[0]:undefined);
      begin(a,route[0],0,task.title,null,null,next);
    }else if(goal.target){
      const {out,outbound,point}=goal.target;
      begin(a,{from:a.node,to:a.node,steps:out,parts:outbound},goal.hold||1,task.title,goal);
      a.leg.stationary=still(point.support);
    }else begin(a,{from:a.node,to:a.node,steps:[]},goal.hold||1,task.title,goal);
  }
  function finish(a,leg){
    a.leg=null;
    // A directly commanded actor waits at the actual target. Only the
    // next command (or handback) needs the measured route to the graph.
    if(leg.activity==='Ready')return;
    const target=leg.goal?.target,end=target?.point??graph.get(leg.to);
    if(!sameFoot(feet(a.body),{...end,grounded:true})||end.support!==a.plate){
      fail(a,target?'Missed target':'Unreached junction');return;
    }
    a.node=leg.to;
    a.departure=target?.back.length?target:null;
    a.checkpoint=target?{target:leg.goal.label,...target.point,tick:a.clock}:{node:a.node,tick:a.clock};
    if(leg.goal&&a.tasks[0]?.goals[a.tasks[0].cursor]===leg.goal){
      const t=a.tasks[0];
      if(++t.cursor===t.goals.length){a.tasks.shift();event(a,'arrived',{id:t.id});}
    }
    if(a.attempt&&leg.visit!==null){
      const {from,to,start,visit,hold,runs}=leg;
      a.attempt.legs.push({from,to,start,visit,hold,runs,end:a.clock,state:signature(a.body),teleport:false});
      if(a.attempt.legs.length===4){
        if(a===selected){
          const witness=ledger.witness(a,a.attempt);
          event(a,'candidate',{witness});
        }
        a.attempt=null;
      }
    }
  }
  function advance(a,exact){
    if(a.blocked)return;
    if(a!==selected)a.attempt=null;
    if(!a.leg)plan(a);
    if(a.blocked)return;
    transfer(a,exact);
    if(a.blocked)return;
    const leg=a.leg,row=inputAt(leg,leg.cursor),b=a.body,tick=a.clock+1;
    if(leg.recorded){
      const [,frame,plate]=leg.frames[leg.cursor++];
      a.body=frame;a.clock=tick;a.plate=plate;
      if(leg.cursor===leg.frames.length)finish(a,leg);
      return;
    }
    let hit=row[8];
    if(exact){
      const before=structuredClone(b);
      hit=exactStep(map,b,row[0],tick,row[9]);stats.exact++;
      forecastStep(before,row,tick);
      if(hit!==row[8]||!complete(before,b)){
        fail(a,'Different native contact');return;
      }
      a.lastNative=tick;
    }else{
      leg.pending??={body:structuredClone(b),cursor:leg.cursor};
      forecastStep(b,row,tick);stats.strawman++;
    }
    a.plate=row[7];a.clock=tick;leg.cursor++;
    if(a.attempt)once(leg.runs,tick,a.mode,row,hit);
    if(leg.goal?.target&&leg.cursor===leg.steps.length&&!sameFoot(feet(b),leg.goal.target.point)){
      fail(a,'Missed target');return;
    }
    if(leg.cursor>=leg.steps.length+leg.hold)finish(a,leg);
  }

  function tick(count=1){
    if(!Number.isInteger(count)||count<0||count>PLATE_HZ)throw Error('Invalid Demo interval.');
    if(paused)return;
    for(let i=0;i<count;i++){
      const exact=admissions();
      for(const a of actors)advance(a,exact.has(a.id));
      clock++;
    }
  }

  function follow(id){
    const a=byId.get(id);
    if(!a||a.blocked)return false;
    selected=a;
    return true;
  }
  function handback(a){
    if(!a.control)return;
    a.control=false;
    if(a.parked){
      a.tasks.push(...a.parked);
      a.parked=null;
    }
    event(a,'handback');
  }
  function direct(id=selected.id){
    const a=byId.get(id);
    if(!a||a.blocked)return false;
    if(a.control)handback(a);
    else{
      for(const other of actors)handback(other);
      selected=a;
      a.control=true;
      event(a,'takeover');
    }
    return true;
  }
  function fidelity(mode,all=false){
    if(!['auto','exact','strawman'].includes(mode))return false;
    if(all&&mode!=='strawman'&&mode!=='auto')return false;
    if(mode==='strawman'&&(all?required.size:required.has(selected.plate)))return false;
    preference=all?mode:'auto';
    if(!all)selected.request=mode;
    else if(mode==='auto')for(const a of actors)a.request='auto';
    return true;
  }
  function replace(a,tasks,queue=false){
    a.attempt=null;
    if(queue)a.tasks.push(...tasks);
    else{
      if(a.control&&!a.parked&&a.tasks.length)a.parked=a.tasks;
      a.tasks=tasks;
    }
    event(a,queue?'queue':'command',{task:tasks[0]?.id??'vortex'});
  }
  function order(hit,action){
    const a=selected;
    if(!['go','watch','then'].includes(action)||a.blocked||a.tasks.length>=12&&action==='then')return false;
    const target=planDetour(map,graph,hit);
    if(!target)return false;
    const from=action==='then'&&a.tasks.length?a.tasks.at(-1).goals.at(-1).node:a.leg?.to??a.node;
    if(!findPath(graph,from,target.node))return false;
    // A one-way descent cannot strand a suspended upper task.
    const home=a.parked?.[0]??(a.control?a.tasks[0]:null);
    if(home&&!findPath(graph,target.node,home.goals[home.cursor].node))return false;
    const title=action==='watch'?'Stand watch':'Go here';
    const goal={...pointer(target.node,title,action==='watch'?PLATE_HZ*2:0),label:target.label,target};
    const task=sequence(a,title,[goal],true);
    replace(a,[task],action==='then');
    if(action!=='then')a.pins=a.pins.filter(pin=>a.parked?.some(t=>t.id===pin.id));
    a.pins.push({id:task.id,point:target.point,label:target.label});
    if(a.pins.length>12)a.pins.shift();
    return task.id;
  }
  function run(id){
    const routine=routines.find(r=>r.id===id);
    if(!routine)return false;
    const members=[selected,...actors.filter(a=>a!==selected&&!a.control&&!a.blocked&&!a.tasks.some(t=>t.explicit))]
      .slice(0,routine.group??1);
    if(members.length!==(routine.group??1))return false;
    for(const a of members){
      const home=a.parked?.[0]??(a.control?a.tasks[0]:null);
      if(home&&routine.stops.length&&!findPath(graph,routine.stops.at(-1),home.goals[home.cursor].node))return false;
    }
    for(const [i,a] of members.entries()){
      const stops=routine.stops;
      const chain=routine.group?[...stops.slice(i),...stops.slice(0,i)]:stops;
      const task=sequence(a,routine.name,chain.map(n=>pointer(n,routine.name,routine.hold)));
      replace(a,chain.length?[task]:[]);
      if(!chain.length)handback(a);
    }
    return members.map(a=>a.id);
  }
  function status(a=selected){
    const leg=a.leg,task=a.tasks[0],goal=task?.goals[task.cursor];
    const activity=a.blocked?'Stopped':leg?.hold>1&&leg.cursor>=leg.steps.length?'Stand watch':
      leg?.activity==='Stand watch'?'Go here':leg?.activity??task?.title??(a.control?'Ready':'Vortex');
    const dest=leg?.to??goal?.node??a.node;
    const path=task?task.goals.slice(task.cursor).map(p=>p.label):[describe(dest)];
    const row=leg?.cursor?inputAt(leg,leg.cursor-1):null;
    const direction=row?.[9]>0?(Math.abs(row[1])>Math.abs(row[3])?(row[1]<0?1:2):(row[3]<0?4:8)):row?.[0];
    const next=leg?.goal?.target?leg.goal.label:describe(dest);
    return {id:a.id,name:a.name,color:a.color,pose:pointOf(a.body),tick:a.clock,plate:a.plate,
      mode:a.mode,requested:required.has(a.plate)?'exact':preference==='strawman'?preference:a.request,control:a.control,activity,
      blocked:a.blocked,task:task?.id??a.id+'-v'+a.visit,taskName:task?.title??activity,
      checkpoint:{...a.checkpoint},cursor:leg?.cursor??0,duration:leg?leg.steps.length+leg.hold:0,
      key:direction??0,goal:next,path,
      queued:a.tasks.slice(1).map(t=>t.goals[t.cursor].label),visit:a.visit,
      lastNative:a.lastNative,mark:ledger.inspect(a.id),candidateCount:ledger.count,synthetic:true,official:false};
  }
  function pose(a){
    return {...pointOf(a.body),id:a.id,ordinal:a.ordinal,name:a.name,bot:true,synthetic:true,
      kind:'bot',plateId:a.plate,strawman:a.mode==='strawman',color:a.color};
  }
  function frame(state){
    return {...state,mode:'demo',mapTick:clock,tick:clock,arrival:0,actor:pose(selected),movement:'gravy',
      peers:actors.filter(a=>a!==selected).map(pose),peerSpace:'local-demo',peerExits:undefined,
      race:null,openingActivity:null,drivingBodies:undefined,nearDeviceId:null,ratRaceActive:false,
      raceExteriorVisible:true,peaksReservation:undefined};
  }
  // A checkpoint contains the current registers, intent and cursor, never
  // the World, rendered frames or a replay of the elapsed session.
  function snapshot(){
    const goal=g=>g?.target?{...g,target:g.target.hit}:g;
    const tasks=list=>list?.map(t=>({...t,goals:t.goals.map(goal)}))??null;
    const rows=actors.map(a=>{
      const {leg,tasks:active,parked,departure,events,...state}=a;
      const current=active[0];
      return {...state,body:structuredClone(a.body),tasks:tasks(active),parked:tasks(parked),departure:departure?.hit??null,
        leg:leg&&{...leg,steps:undefined,frames:undefined,goal:goal(leg.goal),
          current:!!leg.goal&&leg.goal===current?.goals[current.cursor]}};
    });
    return {networkKey,seed,clock,paused,preference,selected:selected.id,actors:rows,ledger:ledger.snapshot()};
  }
  function reopen(saved){
    const valid=ok=>{if(!ok)throw Error('Incompatible Demo checkpoint');};
    const count=v=>Number.isSafeInteger(v)&&v>=0;
    const legacy=previousNetwork(saved.networkKey);
    valid((legacy||matchesGravyNetwork(saved.networkKey))&&saved.seed===seed&&count(saved.clock)&&
      typeof saved.paused==='boolean'&&byId.has(saved.selected)&&saved.actors.length===actors.length&&
      ['auto','strawman'].includes(saved.preference));
    const target=hit=>{
      const t=planDetour(map,graph,hit);
      valid(t);return t;
    };
    function goal(g){
      valid(g&&graph.has(g.node)&&count(g.hold)&&g.hold<=PLATE_HZ*2);
      if(!g.target)return g;
      const t=target(g.target);
      valid(t.node===g.node&&t.label===g.label);
      return {...g,target:t};
    }
    function tasks(list){
      valid(Array.isArray(list)&&list.length<=24);
      return list.map(t=>{
        valid(count(t.cursor)&&t.cursor<t.goals.length&&t.goals.length<=approach.length);
        return {...t,goals:t.goals.map(goal)};
      });
    }
    for(const [i,row] of saved.actors.entries()){
      const a=actors[i];
      valid(a.id===row.id&&row.ordinal===i&&a.name===row.name&&graph.has(row.node)&&known.has(row.plate)&&
        count(row.sequence)&&count(row.visit)&&count(row.lastNative)&&row.lastNative<=row.clock&&
        (row.clock===saved.clock||row.blocked&&count(row.clock)&&row.clock<saved.clock)&&
        ['exact','strawman'].includes(row.mode)&&['auto','exact','strawman'].includes(row.request)&&
        [row.body.x,row.body.y,row.body.z,row.body.vx,row.body.vy,row.body.vz].every(Number.isSafeInteger)&&
        Array.isArray(row.pins)&&row.pins.length<=12);
      Object.assign(a,row,{tasks:tasks(row.tasks),parked:row.parked&&tasks(row.parked),
        departure:row.departure&&target(row.departure),events:[]});
      // A partial, unwitnessed circuit cannot straddle two movement laws.
      // The ledger below retains all witnessed records and previous credit.
      if(legacy)a.attempt=null;
      if(!row.leg)continue;
      const {current,...leg}=row.leg;
      valid(leg.from===row.node&&graph.has(leg.to)&&count(leg.start)&&count(leg.cursor)&&
        leg.start+leg.cursor===a.clock&&count(leg.hold)&&leg.hold<=PLATE_HZ*2);
      // An interrupted task can be parked or replaced mid-leg. Only the
      // original active goal may advance its command cursor on arrival.
      if(current){
        const t=a.tasks[0];leg.goal=t.goals[t.cursor];
      }else if(leg.goal)leg.goal=goal(leg.goal);
      if(leg.heading!==undefined)valid(!legacy&&count(leg.heading)&&leg.heading<steeringTable.bearings.length);
      const detour=leg.returning?target(leg.returning):leg.goal?.target;
      if(legacy||leg.recorded){
        valid(!a.attempt&&leg.heading===undefined);
        leg.recorded=true;leg.pending=null;
        leg.frames=reopenClip(map,graph,a,leg,detour);
        leg.steps=leg.frames.slice(0,leg.frames.length-leg.hold);
      }else if(detour){
        leg.steps=walk(leg.returning?detour.inbound:detour.outbound,leg.heading,detour.point.support,leg.start);
      }else if(leg.from===leg.to)leg.steps=[];
      else{
        const edge=graph.get(leg.from).edges.find(e=>e.to===leg.to);
        valid(edge);
        const next=graph.get(leg.to).edges.find(e=>e.to===leg.via);
        valid(!leg.via||next);
        leg.steps=steer(edge,leg.heading,next,graph.get(leg.from).support,leg.start);
      }
      valid(leg.steps&&leg.cursor<leg.steps.length+leg.hold);
      a.leg=leg;
    }
    ledger.reopen(saved.ledger,byId);
    selected=byId.get(saved.selected);clock=saved.clock;paused=saved.paused;preference=saved.preference;
  }
  if(options.checkpoint)reopen(options.checkpoint);
  return {graph,origin,frame,status:()=>status(),subscribe,tick,follow,direct,fidelity,run,order,snapshot,
    pause(value){paused=!!value;},get paused(){return paused;},get clock(){return clock;},
    inspect:id=>{const a=byId.get(id);return a&&structuredClone({...status(a),body:a.body,pins:a.pins,
      events:a.events,parked:a.parked?.map(t=>t.id),source:registeredFooting(map.space,feet(a.body))});},
    roster:()=>actors.map(a=>({id:a.id,name:a.name,mode:a.mode,control:a.control,plate:a.plate,blocked:a.blocked})),
    pin:()=>selected.pins.find(p=>p.id===selected.tasks[0]?.id)?.point??selected.departure?.point,
    pins:()=>selected.pins.map(p=>({...p,point:{...p.point}})),
    capture:()=>ledger.archive(selected.id),
    audit:(id,record)=>ledger.request(id,record),
    metrics:()=>({...stats,clock,paused,allProxy:preference==='strawman'&&!required.size,witnessed:ledger.count})};
}
