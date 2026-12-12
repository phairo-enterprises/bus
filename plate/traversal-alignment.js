import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {replayDigest} from './replay-digest.js';
import {compatibleObservation,readDriveObservations,sameDeclaration} from './pass-app-observations.js';
import {listDrivingSegments,readDrivingSamples} from './comma-replay-client.js';
import {readPhoneRoute} from './traversal-catalog.js';

const item=(id,label,run)=>({id,label,run});
const digest=point=>replayDigest(canonicalJson(point));
const showNumber=value=>Number(value.toPrecision(9));
const pairName=(phone,drive)=>phone.name+' #'+phone.segment+' → '+drive.name+' #'+drive.segment+' · '+drive.kind;

// Work relative to one exact pair to avoid subtracting two epoch-sized
// timestamps after multiplication by a fitted clock rate.
export function fitClocks(anchors,phone,drive,drift=false){
  if(!anchors.length)throw Error('Match a clock event first.');
  const sorted=anchors.slice().sort((a,b)=>a.t-b.t);
  for(let i=0;i<sorted.length;i++){
    const {t,tMs}=sorted[i];
    if(!Number.isSafeInteger(t)||!Number.isSafeInteger(tMs)||t<phone.firstMs||t>phone.lastMs||
        tMs<drive.firstMs||tMs>drive.lastMs)throw Error('Anchor outside the retained segment.');
    if(i&&(t<=sorted[i-1].t||tMs<=sorted[i-1].tMs))throw Error('Match distinct events in increasing clock order.');
  }
  if(drift&&sorted.length<2)throw Error('Clock drift needs at least two independent matched times.');
  const {t:phoneBase,tMs:driveBase}=sorted[0];
  const mean=fn=>anchors.reduce((sum,a)=>sum+fn(a),0)/anchors.length;
  const x=mean(a=>a.t-phoneBase),y=mean(a=>a.tMs-driveBase);
  const rate=drift?mean(a=>(a.t-phoneBase-x)*(a.tMs-driveBase-y))/mean(a=>(a.t-phoneBase-x)**2):1;
  // Two exact matches bound their drift line. Inverting a rounded slope can
  // exclude either measured endpoint, even when both clocks start at zero.
  const pair=drift&&sorted.length===2,correction=pair?0:y-rate*x;
  // Other fits apply only inside the two segment envelopes and never
  // extrapolate drift outside the measured events.
  const first=pair?phoneBase:Math.max(phone.firstMs,drift?phoneBase:-Infinity,
    phoneBase+(drive.firstMs-driveBase-correction)/rate);
  const last=pair?sorted[1].t:Math.min(phone.lastMs,drift?sorted.at(-1).t:Infinity,
    phoneBase+(drive.lastMs-driveBase-correction)/rate);
  if(first>last)throw Error('No overlapping clock interval.');
  const model={kind:'clock',units:'ms',assumption:drift?'constant fitted rate':'equal rate',drift,rate,
    phoneBase,driveBase,correction,interval:[first,last],...(pair?{driveEnd:sorted[1].tMs}:{})};
  model.residuals=anchors.map(a=>a.tMs-driveBase-clockDelta(model,a.t));
  return model;
}
function clockDelta(model,t){
  // Keep the measured endpoint exact in both projections and residuals.
  if(model.driveEnd!==undefined&&t===model.interval[1])return model.driveEnd-model.driveBase;
  return (t-model.phoneBase)*model.rate+model.correction;
}
export function mappedTime(model,t){
  if(t<model.interval[0]||t>model.interval[1])throw Error('Outside the applicable phone interval.');
  return model.driveBase+clockDelta(model,t);
}

// The Android horizontal plane uses east/south. The retained vehicle
// plane uses forward/right. A proper 2D rotation preserves handedness.
export function fitFrames(anchors){
  const base={kind:'frame',units:'mm',phoneAxes:['east','south'],vehicleAxes:['forward','right'],
    assumption:'rigid horizontal plane · unit scale',vertical:null};
  if(anchors.some(a=>![a.east,a.south,a.forward,a.right].every(Number.isSafeInteger)))
    throw Error('Match observations with complete horizontal positions.');
  if(anchors.length<2)return {...base,reason:'Orientation unknown · match at least two distinct positions.'};
  // Centre the rotation calculation on local differences. A large common
  // translation must not turn zero covariance into a suggested orientation.
  const origin=anchors[0];
  const mean=field=>anchors.reduce((sum,a)=>sum+(a[field]-origin[field]),0)/anchors.length;
  const ex=mean('east'),sz=mean('south'),fx=mean('forward'),ry=mean('right');
  let dot=0,cross=0,phoneSpread=0,driveSpread=0;
  for(const a of anchors){
    const x=a.east-origin.east-ex,y=a.south-origin.south-sz;
    const u=a.forward-origin.forward-fx,v=a.right-origin.right-ry;
    dot+=x*u+y*v;cross+=x*v-y*u;
    phoneSpread+=x*x+y*y;driveSpread+=u*u+v*v;
  }
  const norm=Math.hypot(dot,cross);
  if(!phoneSpread||!driveSpread||norm<=64*Number.EPSILON*Math.sqrt(phoneSpread*driveSpread))
    return {...base,reason:'Degenerate anchors · no unique orientation. Choose separated, consistent positions.'};
  const model={...base,east:origin.east+ex,south:origin.south+sz,
    forward:origin.forward+fx,right:origin.right+ry,cos:dot/norm,sin:cross/norm,
    angleRadians:Math.atan2(cross,dot)};
  model.residuals=anchors.map(a=>{
    const p=mappedPoint(model,a.east,a.south);
    return Math.hypot(a.forward-p.forward,a.right-p.right);
  });
  return model;
}
export function mappedPoint(model,east,south){
  if(model.reason||model.kind!=='frame')throw Error(model.reason||'No valid frame registration.');
  const x=east-model.east,y=south-model.south;
  return {forward:model.forward+model.cos*x-model.sin*y,right:model.right+model.sin*x+model.cos*y};
}
const uncertainty=mm=>mm==null?'unknown':mm+' mm';
function positions(a){
  return ['Phone east / south · '+a.east+' / '+a.south+' mm · uncertainty '+uncertainty(a.phoneUncertaintyMm),
    'Vehicle forward / right · '+a.forward+' / '+a.right+' mm · uncertainty '+uncertainty(a.driveUncertaintyMm)].join('\n');
}

async function drivePoint(drive,index,basis){
  const {trip,segment}=drive;
  if(drive.kind==='observed'){
    const [row]=await readDriveObservations(trip,segment,index,1);
    if(row?.index!==index)throw Error('No original observation at vehicle offset '+index+'.');
    const origin=basis.origin??=index===drive.firstIndex?row:(await readDriveObservations(trip,segment,drive.firstIndex,1))[0];
    if(origin?.index!==drive.firstIndex || !compatibleObservation(row,origin))
      throw Error('Incompatible vehicle units, frame or clock origin at offset '+index+'.');
    // A segment can start before its first explicit frame declaration.
    for(const field of ['frame','referenceFrame','coordinateFrame']){
      for(const frame of [row.point[field],row.metadata?.[field]]){
        if(frame==null)continue;
        basis.frame??=frame;
        if(!sameDeclaration(frame,basis.frame))throw Error('Conflicting vehicle frame at offset '+index+'.');
      }
    }
    // New corroborations and alternatives do not replace the selected primary.
    return {point:row.point,sourceDigest:digest([row.source??null,row.metadata??null])};
  }
  const [point]=await readDrivingSamples(trip,segment,index,1);
  const stored=(await listDrivingSegments()).find(r=>r.trip===trip&&r.segment===segment);
  if(!point||!drive.replayHash||stored?.replayHash!==drive.replayHash)throw Error('Fitted vehicle revision unavailable.');
  return {point};
}
async function matchAt(phone,drive,phoneIndex,driveIndex,recording,basis={}){
  const observation=recording.observations[phone.segment]?.samples[phoneIndex];
  if(!observation)throw Error('Phone sample unavailable.');
  const {point,sourceDigest}=await drivePoint(drive,driveIndex,basis);
  return {phoneIndex,driveIndex,t:observation.t,tMs:point.tMs,phoneDigest:digest(observation),driveDigest:digest(point),
    ...(sourceDigest?{sourceDigest}:{}),east:observation.x,south:observation.z,phoneUncertaintyMm:observation.uncertaintyMm??null,
    forward:point.xMm??null,right:point.yMm??null,driveUncertaintyMm:point.uncertaintyMm??null};
}
function describe(model,frame){
  if(frame){
    if(!model)return 'No spatial registration. Match two or more distinct positions.';
    if(model.reason)return model.reason;
    return [model.assumption,'Phone east / south → vehicle forward / right · mm',
      'Rotation '+showNumber(model.angleRadians*180/Math.PI)+'° · height unknown',
      'Largest anchor residual '+showNumber(model.residuals.reduce((a,b)=>Math.max(a,b),0))+
        ' mm · registration uncertainty unknown'].join('\n');
  }
  if(!model)return 'No clock mapping. Original times remain independent.';
  return [model.assumption+' · rate '+model.rate,
    'Vehicle ms = '+model.driveBase+' + '+showNumber(model.correction)+' + rate × (phone ms − '+model.phoneBase+')',
    'Phone interval '+model.interval.join('–')+' ms · coverage gaps remain unknown'].join('\n');
}
export async function alignmentPage(ctx,phone,drive,saved,replace,back,kind){
  const frame=kind==='frame';
  const visit=ctx.currentVisit(),anchors=saved?.anchors||[],model=saved?.model;
  async function verify(points,active){
    const source=await readPhoneRoute(phone.source),basis={};
    for(const anchor of points){
      if(!active())return;
      const now=await matchAt(phone,drive,anchor.phoneIndex,anchor.driveIndex,source,basis);
      if(now.phoneDigest!==anchor.phoneDigest || now.driveDigest!==anchor.driveDigest ||
          (anchor.sourceDigest!==undefined && now.sourceDigest!==anchor.sourceDigest))
        throw Error('Original matched sample changed.');
    }
    return source;
  }
  let recording,problem;
  try{recording=await verify(anchors,visit);}catch(error){problem=error.message;}
  if(!visit())return;
  const refresh=()=>alignmentPage(ctx,phone,drive,saved,replace,back,kind);
  async function apply(points,drift=false){
    // Evidence entry can outlive the recording it described. Recheck before
    // extending a mapping or changing its rate. Historical matches stay removable.
    if(points.length>=anchors.length){
      const active=ctx.currentVisit();
      await verify(points,active);
      if(!active())return;
    }
    const model=points.length?(frame?fitFrames(points):fitClocks(points,phone,drive,drift)):null;
    return replace(points.length?{kind,phone:phone.id,drive:drive.id,anchors:points,model}:null);
  }
  // Retired controls must not capture the visit of the newly opened page.
  function show(page){
    let active;
    const guard=run=>()=>{if(active())return run();};
    ctx.show({...page,back:guard(page.back),items:page.items.map(i=>({...i,run:guard(i.run)}))});
    active=ctx.currentVisit();
  }
  function edit(label,initial,submit){
    let active;
    ctx.edit(label,initial,value=>{if(active())return submit(value);},()=>{if(active())return refresh();});
    active=ctx.currentVisit();
  }
  function pick(leg,label,done){
    edit(label+' offset · '+leg.firstIndex+'–'+leg.lastIndex,String(leg.firstIndex),value=>{
      const n=Number(value);
      if(!/^\d+$/.test(value.trim())||!Number.isSafeInteger(n)||n<leg.firstIndex||n>leg.lastIndex)
        throw Error('Enter an original segment offset.');
      return done(n);
    });
  }
  async function review(p,d){
    const current=ctx.currentVisit(),anchor=await matchAt(phone,drive,p,d,recording);
    if(!current())return;
    if(anchors.some(a=>a.phoneIndex===p||a.driveIndex===d))throw Error('Choose an independent match on each source.');
    if(frame)fitFrames([anchor]);
    show({id:'itinerary-pair',title:frame?'Matched position':'Matched event',
      description:pairName(phone,drive)+'\nPhone #'+p+' · '+anchor.t+' ms\nVehicle #'+d+' · '+anchor.tMs+' ms'+
        (frame?'\n'+positions(anchor):''),
      items:[item('evidence',frame?'Describe landmark':'Describe matched event',()=>edit('Basis for the match','',value=>{
        const basis=value.trim();
        if(!basis||basis.length>240)throw Error('Enter the match provenance in 1–240 characters.');
        return apply([...anchors,{...anchor,basis}],model?.drift);
      }))],back:refresh});
  }
  const items=[];
  if(!problem){
    items.push(item('anchor',frame?'Match position':'Match clock event',()=>pick(phone,'Phone',p=>pick(drive,'Vehicle',d=>review(p,d)))));
    if(!frame&&anchors.length>=2)items.push(item('rate',model.drift?'Assume equal rate':'Fit clock drift',()=>apply(anchors,!model.drift)));
    if(model&&!model.reason)items.push(item('preview',frame?'Project phone point':'Map phone time',()=>pick(phone,'Phone',p=>{
      const {t,x,z,uncertaintyMm}=recording.observations[phone.segment].samples[p];
      if(frame){
        const pos=mappedPoint(model,x,z);
        return show({id:'itinerary-preview',title:'Derived vehicle coordinates',
          description:['Phone #'+p+' · '+t+' ms · east '+x+' mm · south '+z+' mm',
            'Phone uncertainty '+uncertainty(uncertaintyMm),
            'Derived forward '+showNumber(pos.forward)+' mm · right '+showNumber(pos.right)+' mm',
            'Height and transformed uncertainty unknown. Original coordinates unchanged.'].join('\n'),items:[],back:refresh});
      }
      show({id:'itinerary-preview',title:'Mapped time',description:'Phone '+t+' ms → vehicle '+mappedTime(model,t)+
        ' ms · derived time only. Observation at the projected time unknown.',items:[],back:refresh});
    })));
  }
  for(const [i,a] of anchors.entries())items.push(item('inspect-'+i,'#'+a.phoneIndex+' → #'+a.driveIndex+' · '+a.basis,()=>{
    show({id:'itinerary-anchor',title:(frame?'Position match ':'Clock match ')+(i+1),description:[a.basis,
      phone.source+' · segment '+phone.segment+' · #'+a.phoneIndex+' · '+a.t+' ms',
      drive.trip+' · '+drive.kind+' · segment '+drive.segment+' · #'+a.driveIndex+' · '+a.tMs+' ms',
      frame&&positions(a),model.reason||'Residual '+showNumber(model.residuals[i])+(frame?' mm':' ms')].filter(Boolean).join('\n'),
      items:[item('remove','Remove match',()=>apply(anchors.filter((_,j)=>j!==i),model.drift&&anchors.length>2))],back:refresh});
  }));
  show({id:'itinerary-alignment',title:pairName(phone,drive),
    description:[problem&&'Historical mapping only · '+problem,describe(model,frame)].filter(Boolean).join('\n'),items,back});
}
