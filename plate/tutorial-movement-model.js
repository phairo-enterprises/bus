import {
  BASIS_SCALE, MOVEMENT_COMPONENTS, PLATE_HZ, PLATE_SCALE,
  compileMovement, spawnPlateBody, stepPlateBody
} from './plate-movement.js';

const unit=PLATE_SCALE/16;
const stage={platforms:[[-100000,0,200000]],space:{
  minX:-100000,minZ:-100000,maxZ:100000,spawnZ:0,radius:7,floor:0,solids:[]
}};
const skills={groundJump:true,airJump:true,groundDash:true,airDash:true};
const basis={rightX:BASIS_SCALE,rightZ:0};
const lanes=[
  {id:'previous',label:'Previous',color:'#9aafff'},
  {id:'current',label:'Current',color:'#7ce3bf'},
  {id:'proposed',label:'Proposed',color:'#ffbd77'}
];

// The compiler accepts both portable script files and older character files.
// Normalize both into a lossless, editable copy of the live compiled plan.
function componentFor(source) {
  const raw=typeof source==='string'?MOVEMENT_COMPONENTS[source]:source;
  const plan=compileMovement(raw);
  // Keep every source instruction. Expand the three implicit legacy fields
  // exactly as the compiler does, and freeze derived gear defaults before edits.
  const script=structuredClone(raw.script??[]);
  if(!Object.hasOwn(raw,'script')||!Object.hasOwn(raw,'id'))
    script.unshift(['stride',plan.stride],['leap',plan.leap/unit],['gravity',plan.gravity/unit]);
  const gears=script.find(([op])=>op==='gears');
  if(gears)gears[1]=structuredClone(plan.gears);
  return {id:plan.id,name:plan.name,...(plan.color!==undefined?{color:raw.color}:{}),script};
}
const args=component=>({blink:80,...Object.fromEntries(component.script)});

function fields(component) {
  const data=args(component), result=[];
  function add(id,label,min,max,scenario,description,path=[id],gear=null){
    let value=data;
    for(const part of path)value=value[part];
    result.push({id,label,min,max,scenario,description,path,gear,value:Number(value)});
  }
  if(data.stride)add('stride',data.gears?'Starting speed':'Movement speed',1,300,'start',
    data.gears?'Initial speed on the first admitted blend, capped by the first gear.':'Sixteenths of a pixel traveled per simulation tick.');
  if(data.leap)add('leap','Jump power',1,450,'jump','Upward launch speed in sixteenths of a pixel per tick. Compare the apex.');
  if(data.gravity)add('gravity','Gravity',1,100,'jump','Downward acceleration in sixteenths of a pixel per tick squared. Compare hang time.');
  add('blink','Teleport distance',16,160,'blink','Distance in world pixels for one directed teleport on clear ground.');
  const gears=data.gears??[];
  gears.forEach((row,i)=>{
    const prev=gears[i-1],next=gears[i+1];
    const f=(key,name,min,max,action,help)=>add('gear-'+(i+1)+'-'+key,'Gear '+(i+1)+' · '+name,min,max,action,help,['gears',i,key],i);
    f('at','Entry speed',i ? prev.at+1 : 0,i ? Math.min(prev.limit,row.limit,(next?.at??301)-1) : 0,'accelerate',
      i?'The first speed assigned to this gear. Watch the gear number as the sphere accelerates.':'Gear 1 starts at rest. This threshold is fixed.');
    f('add','Acceleration',next?1:0,300,'accelerate','Speed gained on each completed gain interval while this gear is active.');
    f('every','Gain interval',1,120,'accelerate','Admitted input blends between speed gains. Larger values delay the next gain.');
    f('limit',next?'Speed ceiling':'Maximum speed',Math.max(1,row.at,prev?.limit??0,next?.at??0,next?0:(data.retain?.maxSpeed??0)),
      next?.limit??300,'cap','Speed ceiling for acceleration in this gear. At the next gear threshold the next row takes over.');
    f('coast','Sliding traction',1,900,'coast','Speed lost per admitted blend after input is released. Compare stopping distance.');
    f('brake','Reversal braking',1,900,'reverse','Speed spent per blend before the sphere can move in the opposite direction.');
  });
  if(data.retain){
    add('retain-speed','Retained speed ceiling',0,gears.at(-1).limit,'retain','Maximum speed recovered when input resumes during the retention window.',['retain','maxSpeed']);
    add('retain-ticks','Retention window',0,3600,'hold','Number of simulation ticks that saved speed survives after release in a higher gear.',['retain','holdTicks']);
  }
  if(data.handling){
    add('turn','Turn time',1,120,'turn','Ticks used to steer toward the next heading during a held corner.',['handling','turnTicks']);
    add('descent','Carry descent through air dash',0,1,'dash','1 preserves downward motion on a descending dash. 0 uses the rising dash curl.',['handling','carryDescent']);
  }
  return result;
}
function update(component,field,value){
  const copy=structuredClone(component), entry=copy.script.find(([op])=>op===field.path[0]);
  if(!entry && field.id==='blink')copy.script.push(['blink',value]);
  else if(field.path.length===1)entry[1]=value;
  else {
    let target=entry[1];
    for(const key of field.path.slice(1,-1))target=target[key];
    target[field.path.at(-1)]=field.id==='descent'?Boolean(value):value;
  }
  compileMovement(copy);
  return copy;
}

function demonstration(field,component,settings){
  const d=args(component), gears=d.gears, scenario=field.scenario;
  const row=gears?.[field.gear??0];
  let speed=0,release=10,resume=26,active=105;
  const top=gears?.at(-1).limit??0;
  if(row && field.gear!==null){
    speed=row.at;
    if(['coast','reverse'].includes(scenario))speed=Math.max(row.at,Math.min(row.limit,(gears[field.gear+1]?.at??(row.limit+1))-1));
    if(scenario==='cap')speed=Math.max(row.at,row.limit-Math.max(1,row.add));
    if(field.path.at(-1)==='at')speed=Math.max(0,Math.min(...settings)-3);
    if(scenario==='accelerate')active=Math.max(active,Math.min(390,row.every*3+25));
  } else if(['retain','hold','turn'].includes(scenario))speed=top;
  if(scenario==='hold'){
    resume=release+Math.ceil((Math.min(...settings)+Math.max(...settings))/2);
    active=resume+70;
  }
  if(scenario==='jump'){
    const jump=field.id==='leap'?Math.max(...settings):d.leap??0;
    const gravity=field.id==='gravity'?Math.min(...settings):d.gravity??0;
    active=Math.max(90,Math.min(1000,Math.ceil(2*jump/Math.max(1,gravity))+28));
  }
  // Start a descending dash after a real jump; unusual component values may
  // shorten the flight enough that no descending air-dash input is possible.
  const dashTick=12+Math.ceil((d.leap??0)/Math.max(1,d.gravity??0));
  if(scenario==='dash')active=Math.max(active,dashTick+30);
  function input(t){
    switch(scenario){
      case 'jump':return {jump:t===5};
      case 'blink':return {right:t===8,teleport:t===8};
      case 'coast':return {right:t<release};
      case 'reverse':return {right:t<release,left:t>=release};
      case 'retain':case 'hold':return {right:t<release || t>=resume};
      case 'turn':return {right:t<release,backward:t>=release};
      case 'dash':return {right:true,jump:t===5,dash:t===dashTick};
      case 'start':return {right:t<19};
      default:return {right:true};
    }
  }
  const text={
    start:'From rest, hold right briefly and release.',jump:'From rest, jump once and land.',blink:'Teleport right once.',
    coast:'Enter at speed, release right, and coast to rest.',reverse:'Enter at speed, then reverse from right to left.',
    accelerate:'Enter near the selected gear and hold right.',cap:'Enter near the selected ceiling and hold right.',
    retain:'Enter at speed, release right, then resume right.',hold:'Enter at speed, release right for '+(resume-release)+' ticks, then resume.',
    turn:'Enter at speed, then steer through a right-angle turn.',dash:'Jump, then dash right on the descent.'
  }[scenario];
  return {speed,active,input,text};
}

function record(component,demo){
  const plan=compileMovement(component), body=spawnPlateBody(0,0,stage);
  // Warm up the real input blender equally, then set a shared entry velocity
  // for experiments about a particular gear. Every displayed tick is simulated.
  for(let t=0;t<12;t++)stepPlateBody(body,{right:demo.speed>0},plan,stage,100000*PLATE_SCALE,skills,basis,t);
  body.x=body.z=0;
  if(demo.speed && plan.gears){
    body.motion.speed=demo.speed;
    body.motion.gear=1+plan.gears.findLastIndex(row=>demo.speed>=row.at);
    body.motion.dirX=BASIS_SCALE;body.motion.dirZ=0;
    body.vx=Math.trunc(demo.speed*unit/3);body.vz=0;
    body.motion.gainBlend=body.motion.remainderX=body.motion.remainderZ=0;
  }
  const points=[],bounds={x:0,y:0,z:0};
  for(let t=0;t<demo.active;t++){
    const p={x:body.x/PLATE_SCALE,y:body.y/PLATE_SCALE,z:body.z/PLATE_SCALE,gear:body.motion?.gear??0,
      retention:body.motion?.retentionTicks??0};
    for(const axis of ['x','y','z'])bounds[axis]=Math.max(bounds[axis],Math.abs(p[axis]));
    points.push(p);
    stepPlateBody(body,demo.input(t),plan,stage,100000*PLATE_SCALE,skills,basis,t+12);
  }
  return {points,bounds};
}

export function createMovementExperiment(game,clock=()=>performance.now()){
  const history=new Map();
  let current,proposed,selected='leap',traces,demo,values,extent,epoch,linkedHistory=false,worldPreset=false;
  const isWorldPreset=source=>source==='gravy'||source===MOVEMENT_COMPONENTS.gravy;
  const nativeSource=component=>worldPreset&&component===current?MOVEMENT_COMPONENTS.gravy:component;
  function reload(){
    const field=fields(current).find(f=>f.id===selected)??fields(current)[0];
    selected=field.id;
    let previous=current;
    linkedHistory=false;
    const saved=history.get(selected);
    if(saved){
      // Isolate this property even after other properties have been applied.
      // Some gear thresholds are only valid alongside their old neighbors.
      try{previous=update(current,field,saved.value);}
      catch{previous=saved.component;linkedHistory=true;}
    }
    const configs=[previous,current,proposed];
    values=configs.map(c=>fields(c).find(f=>f.id===selected)?.value??field.value);
    demo=demonstration(field,current,values);
    traces=configs.map(c=>record(nativeSource(c),demo));
    extent=Math.max(1,...traces.flatMap(tr=>Object.values(tr.bounds)));
    epoch=clock();
  }
  function sync(){
    const source=game.getMovementSource(),live=componentFor(source);
    if(!current || isWorldPreset(source)!==worldPreset || JSON.stringify(live)!==JSON.stringify(current)){
      worldPreset=isWorldPreset(source);
      current=live;proposed=live;history.clear();reload();
    }
  }
  function select(id){
    sync();
    if(selected===id || !fields(current).some(f=>f.id===id))return;
    selected=id;proposed=current;reload();
  }
  function propose(value){
    const field=fields(current).find(f=>f.id===selected);
    if(!Number.isSafeInteger(value)||value<field.min||value>field.max)throw new RangeError('Enter a whole number from '+field.min+' to '+field.max+'.');
    proposed=field.value===value?current:update(current,field,value);reload();
  }
  function apply(){
    const live=game.getMovementSource(),source=componentFor(live);
    if(isWorldPreset(live)!==worldPreset||JSON.stringify(source)!==JSON.stringify(current)){sync();return false;}
    if(values[1]===values[2] || !game.setMovement(proposed))return false;
    history.set(selected,{value:values[1],component:current});
    current=proposed;worldPreset=false;reload();
    return true;
  }
  function sample(now=clock()){
    if(!traces)sync();
    const tick=Math.min(demo.active-1,Math.floor(Math.max(0,now-epoch)*PLATE_HZ/1000)%(demo.active+32));
    return traces.map((trace,i)=>{
      const p=trace.points[tick];
      return {...lanes[i],x:p.x/extent,y:p.y/extent,z:p.z/extent,raw:p,tick,value:values[i]};
    });
  }
  function state(){
    if(!current)sync();
    return {properties:fields(current),selected,values:[...values],action:demo.text,name:current.name,linkedHistory,
      identical:traces[1].points.every((p,i)=>{const q=traces[2].points[i];return p.x===q.x && p.y===q.y && p.z===q.z && p.gear===q.gear;})};
  }
  // World drive belongs to the original preset only. Every actual edit still creates a portable script.
  function proposal(){
    const raw=nativeSource(proposed);
    return raw===MOVEMENT_COMPONENTS.gravy?raw:structuredClone(raw);
  }
  return {sync,select,propose,apply,sample,state,proposal,replay(){epoch=clock();}};
}

// 025. Four temporary bodies on the room's own floor. All take their
// second jump on the same tick. No powers or inputs go to the player.
export function compareEarnedDash(map){
  const room=map?.tutorial?.rooms.find(r=>r.id==='move-cast');
  if(!room)return null;
  const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
  const start={...map,space:{...map.space,spawnZ:room.z+26}};
  const runs=[];
  for(const earned of [true,false])for(const prior of [false,true]){
    const body=spawnPlateBody(room.x,room.y,start);
    if(!body.grounded)return null;
    runs.push({body,prior,access:{...skills,earnedAirDash:earned}});
  }
  function tick(input={}){
    for(const {body,access,prior} of runs){
      stepPlateBody(body,typeof input==='function'?input(prior):input,plan,map,map.space.width*PLATE_SCALE,access);
    }
  }
  tick({jump:true});tick();
  tick(prior=>({jump:prior}));
  if(runs.some(r=>r.body.airJumpSpent!==r.prior))return null;
  for(let i=0;i<5*PLATE_HZ && runs.some(r=>!r.body.grounded);i++)tick();
  if(runs.some(r=>!r.body.grounded))return null;
  tick({jump:true});tick();tick({dash:true});
  const first=runs[0].body;
  if(runs.some(({body})=>body.grounded || body.dashTicks ||
      ['x','y','z','vx','vy','vz','logicTick'].some(k=>body[k]!==first[k])))return null;
  const x=first.x;
  tick({right:true,dash:true});
  return runs.map(({body,prior,access})=>({
    earned:access.earnedAirDash,prior,dx:(body.x-x)/PLATE_SCALE,remaining:body.dashTicks
  }));
}
