import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {replayDigest} from './replay-digest.js';
import {readDriveObservations} from './pass-app-observations.js';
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
  const correction=y-rate*x;
  // No drift extrapolation beyond measured anchors. A single equal-rate
  // match applies only to the two segment envelopes' common time range.
  const first=Math.max(phone.firstMs,drift?phoneBase:-Infinity,phoneBase+(drive.firstMs-driveBase-correction)/rate);
  const last=Math.min(phone.lastMs,drift?sorted.at(-1).t:Infinity,phoneBase+(drive.lastMs-driveBase-correction)/rate);
  if(first>last)throw Error('No overlapping clock interval.');
  return {kind:'clock',units:'ms',assumption:drift?'constant fitted rate':'equal rate',drift,rate,
    phoneBase,driveBase,correction,interval:[first,last],
    residuals:anchors.map(a=>a.tMs-driveBase-(a.t-phoneBase)*rate-correction)};
}
export function mappedTime(model,t){
  if(t<model.interval[0]||t>model.interval[1])throw Error('Outside the applicable phone interval.');
  return model.driveBase+((t-model.phoneBase)*model.rate+model.correction);
}

// The Android horizontal plane uses east/south. The retained vehicle
// plane uses forward/right. A proper 2D rotation preserves handedness.
export function fitFrames(anchors){
  const base={kind:'frame',units:'mm',phoneAxes:['east','south'],vehicleAxes:['forward','right'],
    assumption:'rigid horizontal plane · unit scale',vertical:null};
  if(anchors.some(a=>![a.east,a.south,a.forward,a.right].every(Number.isSafeInteger)))
    throw Error('Match observations with complete horizontal positions.');
  if(anchors.length<2)return {...base,reason:'Orientation unknown · match at least two distinct positions.'};
  const mean=field=>anchors.reduce((sum,a)=>sum+a[field],0)/anchors.length;
  const east=mean('east'),south=mean('south'),forward=mean('forward'),right=mean('right');
  let dot=0,cross=0,phoneSpread=0,driveSpread=0;
  for(const a of anchors){
    const x=a.east-east,y=a.south-south,u=a.forward-forward,v=a.right-right;
    dot+=x*u+y*v;cross+=x*v-y*u;
    phoneSpread+=x*x+y*y;driveSpread+=u*u+v*v;
  }
  const norm=Math.hypot(dot,cross);
  if(!phoneSpread||!driveSpread||norm<=64*Number.EPSILON*Math.sqrt(phoneSpread*driveSpread))
    return {...base,reason:'Degenerate anchors · no unique orientation. Choose separated, consistent positions.'};
  const model={...base,east,south,forward,right,cos:dot/norm,sin:cross/norm,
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

async function drivePoint(drive,index){
  const {trip,segment}=drive;
  if(drive.kind==='observed'){
    const [row]=await readDriveObservations(trip,segment,index,1);
    if(row?.index!==index)throw Error('No original observation at vehicle offset '+index+'.');
    return row.point;
  }
  const [point]=await readDrivingSamples(trip,segment,index,1);
  const stored=(await listDrivingSegments()).find(r=>r.trip===trip&&r.segment===segment);
  if(!point||!drive.replayHash||stored?.replayHash!==drive.replayHash)throw Error('Fitted vehicle revision unavailable.');
  return point;
}
async function matchAt(phone,drive,phoneIndex,driveIndex,recording){
  const observation=recording.observations[phone.segment]?.samples[phoneIndex];
  if(!observation)throw Error('Phone sample unavailable.');
  const point=await drivePoint(drive,driveIndex);
  return {phoneIndex,driveIndex,t:observation.t,tMs:point.tMs,phoneDigest:digest(observation),driveDigest:digest(point),
    east:observation.x,south:observation.z,phoneUncertaintyMm:observation.uncertaintyMm??null,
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
  let recording,problem;
  try{
    recording=await readPhoneRoute(phone.source);
    for(const anchor of anchors){
      if(!visit())return;
      const now=await matchAt(phone,drive,anchor.phoneIndex,anchor.driveIndex,recording);
      if(now.phoneDigest!==anchor.phoneDigest||now.driveDigest!==anchor.driveDigest)throw Error('Original matched sample changed.');
    }
  }catch(error){problem=error.message;}
  if(!visit())return;
  const refresh=()=>alignmentPage(ctx,phone,drive,saved,replace,back,kind);
  function apply(points,drift=false){
    const model=points.length?(frame?fitFrames(points):fitClocks(points,phone,drive,drift)):null;
    return replace(points.length?{kind,phone:phone.id,drive:drive.id,anchors:points,model}:null);
  }
  function pick(leg,label,done){
    ctx.edit(label+' offset · '+leg.firstIndex+'–'+leg.lastIndex,String(leg.firstIndex),value=>{
      const n=Number(value);
      if(!/^\d+$/.test(value.trim())||!Number.isSafeInteger(n)||n<leg.firstIndex||n>leg.lastIndex)
        throw Error('Enter an original segment offset.');
      return done(n);
    },refresh);
  }
  async function review(p,d){
    const current=ctx.currentVisit(),anchor=await matchAt(phone,drive,p,d,recording);
    if(!current())return;
    if(anchors.some(a=>a.phoneIndex===p||a.driveIndex===d))throw Error('Choose an independent match on each source.');
    if(frame)fitFrames([anchor]);
    ctx.show({id:'itinerary-pair',title:frame?'Matched position':'Matched event',
      description:pairName(phone,drive)+'\nPhone #'+p+' · '+anchor.t+' ms\nVehicle #'+d+' · '+anchor.tMs+' ms'+
        (frame?'\n'+positions(anchor):''),
      items:[item('evidence',frame?'Describe landmark':'Describe matched event',()=>ctx.edit('Basis for the match','',value=>{
        const basis=value.trim();
        if(!basis||basis.length>240)throw Error('Enter the match provenance in 1–240 characters.');
        return apply([...anchors,{...anchor,basis}],model?.drift);
      },refresh))],back:refresh});
  }
  const items=[];
  if(!problem){
    items.push(item('anchor',frame?'Match position':'Match clock event',()=>pick(phone,'Phone',p=>pick(drive,'Vehicle',d=>review(p,d)))));
    if(!frame&&anchors.length>=2)items.push(item('rate',model.drift?'Assume equal rate':'Fit clock drift',()=>apply(anchors,!model.drift)));
    if(model&&!model.reason)items.push(item('preview',frame?'Project phone point':'Map phone time',()=>pick(phone,'Phone',p=>{
      const {t,x,z,uncertaintyMm}=recording.observations[phone.segment].samples[p];
      if(frame){
        const pos=mappedPoint(model,x,z);
        return ctx.show({id:'itinerary-preview',title:'Derived vehicle coordinates',
          description:['Phone #'+p+' · '+t+' ms · east '+x+' mm · south '+z+' mm',
            'Phone uncertainty '+uncertainty(uncertaintyMm),
            'Derived forward '+showNumber(pos.forward)+' mm · right '+showNumber(pos.right)+' mm',
            'Height and transformed uncertainty unknown. Original coordinates unchanged.'].join('\n'),items:[],back:refresh});
      }
      ctx.show({id:'itinerary-preview',title:'Mapped time',description:'Phone '+t+' ms → vehicle '+mappedTime(model,t)+
        ' ms · derived time only. Observation at the projected time unknown.',items:[],back:refresh});
    })));
  }
  for(const [i,a] of anchors.entries())items.push(item('inspect-'+i,'#'+a.phoneIndex+' → #'+a.driveIndex+' · '+a.basis,()=>{
    ctx.show({id:'itinerary-anchor',title:(frame?'Position match ':'Clock match ')+(i+1),description:[a.basis,
      phone.source+' · segment '+phone.segment+' · #'+a.phoneIndex+' · '+a.t+' ms',
      drive.trip+' · '+drive.kind+' · segment '+drive.segment+' · #'+a.driveIndex+' · '+a.tMs+' ms',
      frame&&positions(a),model.reason||'Residual '+showNumber(model.residuals[i])+(frame?' mm':' ms')].filter(Boolean).join('\n'),
      items:[item('remove','Remove match',()=>apply(anchors.filter((_,j)=>j!==i),model.drift&&anchors.length>2))],back:refresh});
  }));
  ctx.show({id:'itinerary-alignment',title:pairName(phone,drive),
    description:[problem&&'Historical mapping only · '+problem,describe(model,frame)].filter(Boolean).join('\n'),items,back});
}
