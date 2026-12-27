import {BASIS_SCALE,GRAVY_PHYSICS_REVISION,PLATE_HZ} from './plate-movement.js?v=void-20261202-1';

const key='max.local-demo.attract.v1';
export const jungleBotKey='max.local-demo.attract.jungle.v1';
const registration=map=>map.worldFoundation && map.id==='backup-strats'?map.sharedJungle?.raceRecordId:undefined;
const integer=n=>Number.isSafeInteger(n) && Math.abs(n)<2**48;
const natural=n=>integer(n) && n>=0;
const list=(v,max,check)=>Array.isArray(v) && v.length<=max && v.every(check);
const scalarBody=['x','y','z','vx','vy','vz','facing','lookX','lookZ','coyote','logicTick','dashTicks',
  'dashX','dashZ','airJumpsUsed','rollRemainderX','rollRemainderZ'];
const bodyFlags=['grounded','clutchActive','clutchForced','airJumpSpent','airDashSpent','airDashing','lipJump',
  'dashDescending','inVoid','flatLaunch','freeDrift','diceyDiving'];
const motionNumbers=['speed','gainBlend','gear','retainedSpeed','retainedGear','retentionTicks','dirX','dirZ',
  'remainderX','remainderZ','scanLength','activeCode','retainUntil','nextAdmission','blendLength'];

export function readBotBody(raw,plan,map,player=false) {
  if(!raw || !['x','y','z','vx','vy','vz','lookX','lookZ','facing','coyote','dashTicks'].every(k=>integer(raw[k])) ||
      !['grounded','airJumpSpent','airDashSpent'].every(k=>typeof raw[k]==='boolean'))return null;
  const body={};
  for(const k of scalarBody)if(Object.hasOwn(raw,k)){
    if(!integer(raw[k]))return null;body[k]=raw[k];
  }
  for(const k of bodyFlags)if(Object.hasOwn(raw,k)){
    if(typeof raw[k]!=='boolean')return null;body[k]=raw[k];
  }
  if(!body.grounded && typeof raw.boardExit==='string' &&
      map.space?.plates?.some(p=>p.id===raw.boardExit && p.nookTrack))body.boardExit=raw.boardExit;
  if(!body.grounded && raw.tourJump===true)body.tourJump=true;
  if(body.grounded && raw.detour){
    const {x,z,dx,dz}=raw.detour;
    if([x,z,dx,dz].every(integer) && Math.abs(Math.hypot(dx,dz)-BASIS_SCALE)<1)body.detour={x,z,dx,dz};
  }
  if(raw.motion){
    const m=raw.motion, bits=['scanStartup','startup','steering'];
    const validCode=n=>natural(n) && n<=(player?10:9);
    const validStick=(code,s)=>code!==10?s==null:player && !!s &&
      [s.x,s.z,s.strength].every(integer) && s.strength>=1 && s.strength<=BASIS_SCALE &&
      Math.abs(s.x*s.x+s.z*s.z-BASIS_SCALE*BASIS_SCALE)<=2*BASIS_SCALE;
    const copyStick=s=>s?{x:s.x,z:s.z,strength:s.strength}:null;
    if(!motionNumbers.every(k=>integer(m[k])) || !bits.every(k=>typeof m[k]==='boolean') ||
        !plan.gears || m.gear<1 || m.gear>(plan.worldDrive && map.id==='backup-strats'?4:plan.gears.length) || !validCode(m.activeCode) ||
        !list(m.samples,4,validCode) || !list(m.followup,2,v=>v===2 || v===3) ||
        !validStick(m.activeCode,m.activeStick) || !validStick(m.samples.includes(10)?10:0,m.sampleStick) ||
        !list(m.pending,5,v=>v && natural(v.at) && validCode(v.code) && [2,3,4].includes(v.length) && validStick(v.code,v.stick)))return null;
    body.motion=Object.fromEntries([...motionNumbers,...bits].map(k=>[k,m[k]]));
    if(Object.hasOwn(m,'gradeTarget')){
      if(!plan.worldDrive || !natural(m.gradeTarget))return null;
      body.motion.gradeTarget=m.gradeTarget;
    }
    for(const key of ['lineX','lineZ','straight','spinTravel'])if(Object.hasOwn(m,key)){
      if(!integer(m[key]))return null;
      body.motion[key]=m[key];
    }
    for(const key of ['reversing','launchSpin'])if(typeof m[key]==='boolean')body.motion[key]=m[key];
    Object.assign(body.motion,{samples:m.samples.slice(),followup:m.followup.slice(),
      pending:m.pending.map(({at,code,length,stick})=>({at,code,length,stick:copyStick(stick)})),
      activeStick:copyStick(m.activeStick),sampleStick:copyStick(m.sampleStick)});
  }else body.motion=null;
  if(raw.voidTrail){
    const {first,count,samples}=raw.voidTrail,capacity=PLATE_HZ+1;
    if(!natural(first) || first>=capacity || !natural(count) || count>capacity ||
        !Array.isArray(samples) || samples.length!==capacity*4 || !samples.every(integer))return null;
    body.voidTrail={first,count,samples:Float64Array.from(samples)};
  }
  if(raw.pendingLip?.face!==undefined){
    // Restore the exact stationary survey face by value, never by array
    // offset. The file supplies an identity, not a new collision surface.
    const {owner,face}=raw.pendingLip;
    if(!plan.worldDrive || raw.grounded || !(map.surveyRevision>=8) ||
        typeof owner!=='string' || !owner || typeof face!=='string')return null;
    const from=map.space?.roundSolids?.find(f=>f.owner===owner && f.shape==='triangle' &&
      !f.drifting && JSON.stringify(f.vertices)===face);
    if(!from)return null;
    body.pendingLip={from};
  }else if(raw.pendingLip){
    const {edge,direction,axis,plate,slope,rolling}=raw.pendingLip;
    if(!integer(edge) || ![1,-1].includes(direction) || !['x','z'].includes(axis) || typeof rolling!=='boolean' ||
        (slope!=null && (!list(slope,4,Number.isFinite) || slope.length<3)))return null;
    const from=plate==null?null:(map.space?.plates?.find(p=>p.id===plate)??map.space?.housingPlates?.find(p=>p.id===plate));
    if(plate!=null && !from)return null;
    body.pendingLip={edge,direction,axis,from,fromCourse:slope,rolling};
  }
  return body;
}
const abilityNames=['groundJump','airJump','groundDash','airDash'];
export function readAttractBot(browser,map,plans,routeLength) {
  try{
    const course=registration(map);
    const text=browser.localStorage?.getItem(course?jungleBotKey:key);
    if(!text || text.length>32768)return null;
    const s=JSON.parse(text);
    const plan=plans.get(s?.movement);
    if(!plan || s?.version!==1 || s.physics!==GRAVY_PHYSICS_REVISION || s.mapId!==map.id || s.course!==course ||
        !s.abilities || !abilityNames.every(k=>typeof s.abilities[k]==='boolean') ||
        !natural(s.abilities.extraJumps) || s.abilities.extraJumps>31 ||
        !natural(s.waypoint) || s.waypoint>=Math.max(1,routeLength) || !natural(s.blocked) ||
        !natural(s.elapsedTicks) || !natural(s.nextTick) || s.elapsedTicks>s.nextTick)return null;
    const body=readBotBody(s.body,plan,map);
    return body?{body,plan,abilities:s.abilities,waypoint:s.waypoint,blocked:s.blocked,elapsedTicks:s.elapsedTicks,nextTick:s.nextTick}:null;
  }catch{return null;}
}
export function writeBotBody(body){
  const copy={...body}, trail=body.voidTrail, lip=body.pendingLip;
  if(trail)copy.voidTrail={first:trail.first,count:trail.count,samples:Array.from(trail.samples)};
  if(lip?.from?.shape==='triangle')
    copy.pendingLip={owner:lip.from.owner,face:JSON.stringify(lip.from.vertices)};
  else if(lip)copy.pendingLip={edge:lip.edge,direction:lip.direction,axis:lip.axis,rolling:lip.rolling,
    plate:lip.from?.id??null,slope:lip.fromCourse??null};
  return copy;
}
export function writeAttractBot(browser,map,plan,abilities,body,waypoint,blocked,elapsedTicks,nextTick){
  const copy=writeBotBody(body);
  try{
    const course=registration(map);
    browser.localStorage?.setItem(course?jungleBotKey:key,JSON.stringify({version:1,physics:GRAVY_PHYSICS_REVISION,course,
      mapId:map.id,movement:plan.id,abilities:{...Object.fromEntries(abilityNames.map(k=>[k,abilities?.[k]===true])),extraJumps:abilities?.extraJumps??0},
      waypoint,blocked,elapsedTicks,nextTick,body:copy}));
  }catch{/* The active local bot still runs when device storage is unavailable. */}
}
