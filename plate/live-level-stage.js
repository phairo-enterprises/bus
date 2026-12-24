// Private Level One room only. Source tables, stage registration, the
// competition course and native cabinet registry are never mutated.
import {createCourtyardMap} from './plate-runtime.js';
import {sharedJungleWorld} from './shared-jungle-world.js';
import {levelOneMap} from './rat-course/level-one.js';
import {connectedGround} from './rat-course/atlas/ground.js';
import {residentExterior} from './rat-course/housing.js';
import {attach,limits,drawCourse} from './rat-course/adaptation.js';
import {registerSurvey} from './survey-stage.js';
import {survey} from './recovered-blocks.js';
import {arrivalBank} from './arrival-cabinets.js';
import {deviceSolid,court} from './arcade-court.js';
import {arcadeColors} from './arcade-palette.js';
import {mark} from './paired-starts.js';
import {standingOn,crossSection} from './survey-support.js';

export const levelId='rat-001/safe-side-2/atlas-2';
export const stageId='s9-tee-01-005';
const fail=(ok,why)=>{if(!ok)throw Error(why);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const copy=value=>structuredClone(value);
const units=v=>Number.isSafeInteger(v)&&Math.abs(v)<=65536;
const real=v=>Number.isFinite(v)&&Math.abs(v)<=65536;
const equalFields=(a,b)=>a && typeof a==='object' && !Array.isArray(a) &&
  Object.keys(a).length===Object.keys(b).length && Object.keys(b).every(k=>Object.hasOwn(a,k));
const wanted=/^s9-(tee-0[12]|basin-04|plank-01)-\d\d\d$/;
const bound=2048;
let original;
function catalog(){
  if(original)return original;
  const resident=sharedJungleWorld(createCourtyardMap(null,true));
  const ground=connectedGround(levelOneMap(resident)),model=ground.ratWorld;
  const doors=arrivalBank({map:resident,mapId:resident.id,mode:'play'});
  fail(ground.space.terrainRevision===levelId && model.courses.length===100 &&
    model.lineup.seats.length===100 && doors.length===4 && resident.entryPlate.id===stageId,
    'The room requires the reviewed Level One and its four arrival displays.');
  const solids=model.geometry.space.plates;
  const sources=model.geometry.parts.filter(p=>wanted.test(p.id) && !solids.some(s=>s.id===p.id));
  const ids=new Set(sources.map(p=>p.id));
  const templates=new Map(doors.map(d=>[d.id,d]));
  templates.set('arrival-void',{id:'arrival-void',name:'Void Console',title:'Void Console',kind:'cabinet',
    bank:'north',color:arcadeColors.purple,blank:true,slot:null});
  const consoles=doors.map(({id,x,z})=>({id,mode:'display',support:stageId,x,z,yaw:0}));
  // A missing transform is deliberate. No proposed tip coordinate is a default.
  consoles.push({id:'arrival-void',mode:'removed',support:null,x:null,z:null,yaw:null});
  const plates=sources.map(({id})=>({id,dx:0,up:0,dz:0,first:0,last:0}));
  const starts=model.lineup.seats.map(s=>({number:s.number,x:s.x,z:s.z,support:s.support,
    fx:s.forward[0],fz:s.forward[2]}));
  const defaults={map:levelId,consoles,plates,starts};
  original={ground,model,templates,defaults,ids};
  return original;
}
export function sourceLevel(){return copy(catalog().defaults);}
export function levelGround(resident){
  const map=connectedGround(levelOneMap(resident));
  fail(map?.space.terrainRevision===levelId,'This local room needs the connected Level One ground.');
  return map;
}

// The ends are the two existing groups of four vertices. Each corner travels
// along its recorded longitudinal edge. All coordinates stay in native units.
function editPiece(g,p,r){
  const points=p.points.map(([x,y,z],i)=>{
    const other=p.points[i^4],amount=i<4?r.first:r.last;
    const length=Math.hypot(x-other[0],y-other[1],z-other[2]);
    fail(length>0 && length+r.first+r.last>0,'Do not collapse or invert a measured piece.');
    return [x+r.dx,y-r.up,z+r.dz].map((v,k)=>Math.round(v+amount*(p.points[i][k]-other[k])/length));
  });
  const host=g.space.plates.find(s=>s.id===p.plateId);
  fail(host,'Missing original tectonic plate.');
  const local=points.flatMap(([x,y,z])=>[x-host.minX,host.floor-y,z-host.minZ]);
  const [piece]=attach(host,[[p.id,local]],p.placement);
  fail(same(points,piece.points) && piece.roundSolids.length===survey.faces.length,'Inconsistent MAX survey contact.');
  return {part:{...p,points:piece.points,box:limits(piece.points)},faces:piece.roundSolids};
}
function changeGeometry(g,edits){
  if(!edits.size)return g;
  const changed=new Map();
  for(const [id,row] of edits){
    const p=g.footprints.get(id);
    fail(p,'Unknown measured surface.');
    changed.set(id,editPiece(g,p,row));
  }
  const swap=p=>changed.get(p.id)?.part??p;
  const parts=g.parts.map(swap),groups=new Map([...g.groups].map(([k,v])=>[k,v.map(swap)]));
  const roundSolids=g.space.roundSolids.filter(f=>!changed.has(f.owner));
  for(const item of changed.values())roundSolids.push(...item.faces);
  const scene={...g,parts,groups,footprints:new Map(parts.map(p=>[p.id,p])),
    space:{...g.space,plates:g.space.plates.slice(),roundSolids}};
  scene.draw=(T,stage,own,standalone)=>drawCourse(T,stage,own,scene,standalone);
  return scene;
}
function normalize(doc){
  const {defaults,ids}=catalog();
  fail(equalFields(doc,defaults)&&doc.map===levelId,'This is not the registered Level One scene.');
  const read=(name,validate)=>{
    const rows=doc[name],list=defaults[name];
    fail(Array.isArray(rows)&&rows.length===list.length,'Keep all native '+name+' records.');
    return rows.map((r,i)=>{
      const base=list[i];
      fail(equalFields(r,base) && r.id===base.id && r.number===base.number,'Keep the original '+name+' identities in order.');
      const item=Object.fromEntries(Object.keys(base).map(k=>[k,r[k]]));
      validate(item,base);
      return item;
    });
  };
  const consoles=read('consoles',(r,b)=>{
    if(r.mode==='removed'){
      fail((r.support===null&&r.x===null&&r.z===null&&r.yaw===null) ||
        (ids.has(r.support)&&units(r.x)&&units(r.z)&&real(r.yaw)),'Invalid removed cabinet.');return;
    }
    if(r.mode==='display'){fail(same(r,b),'Use placed for a moved cabinet.');return;}
    fail(r.mode==='placed'&&ids.has(r.support)&&units(r.x)&&units(r.z)&&real(r.yaw),
      'Choose a measured support, X, Z and yaw in degrees.');
  });
  const plates=read('plates',r=>fail([r.dx,r.up,r.dz,r.first,r.last].every(v=>units(v)&&Math.abs(v)<=bound),
    'Use whole-number plate offsets within the local edit range.'));
  const starts=read('starts',(r,b)=>{
    fail(ids.has(r.support)&&units(r.x)&&units(r.z)&&real(r.fx)&&real(r.fz)&&Math.hypot(r.fx,r.fz)>0,
      'Choose a valid start support, position and direction.');
    if(r.number===1)fail(same(r,b),'Keep the Green start anchor.');
  });
  return {map:levelId,consoles,plates,starts};
}
function solidOf(d){
  // Native cabinets normally face a cardinal aisle. Use the enclosing
  // horizontal footprint for an oblique upright, never a thinner collider.
  const s=deviceSolid({...d,normalX:0}),a=Math.abs(d.normalZ),b=Math.abs(d.normalX);
  return {...s,halfWidth:a*s.halfWidth+b*s.halfDepth,halfDepth:a*s.halfDepth+b*s.halfWidth,
    bottom:d.y,deviceId:d.id};
}
function overlaps(a,b){
  return a.top<b.bottom && a.bottom>b.top &&
    Math.abs(a.x-b.x)<a.halfWidth+b.halfWidth && Math.abs(a.z-b.z)<a.halfDepth+b.halfDepth;
}
const cache=new Map();
export function compileLevel(input){
  const {ground,defaults,templates,model}=catalog();
  const doc=input==null?defaults:normalize(input),key=JSON.stringify(doc);
  if(cache.has(key))return cache.get(key);
  const edits=new Map(doc.plates.filter((r,i)=>!same(r,defaults.plates[i])).map(x=>[x.id,x]));
  const geometry=changeGeometry(model.geometry,edits),space=geometry.space;
  const {spawn}=ground;
  const green=model.lineup.start;
  const entry=standingOn(space,spawn[0],ground.space.spawnZ,stageId);
  fail(entry,'Keep the arrival support clear.');
  const seats=doc.starts.map((r,i)=>{
    const old=model.lineup.seats[i];
    if(!edits.size && same(r,defaults.starts[i]))return old;
    const seat=mark(space,old,r.x,r.z,r.support,r.fx,r.fz);
    fail(seat,'Start '+r.number+' has no clear measured support.');
    if(!i)fail(seat.x===green[0]&&seat.z===green[2]&&seat.y===green[1],'Keep the Green start grounded.');
    return seat;
  });
  for(const [i,s] of seats.entries())if(!same(doc.starts[i],defaults.starts[i])){
    for(const t of seats)if(t!==s && Math.abs(t.y-s.y)<32)
      fail(Math.hypot(t.x-s.x,t.z-s.z)>=(s.width+t.width)/2,'Starting marks overlap.');
  }
  const doors=[],solids=[],occupied=[];
  for(const r of doc.consoles){
    if(r.mode==='removed')continue;
    const {id,support,x,z}=r,yaw=r.yaw*Math.PI/180;
    const foot=standingOn(space,x,z,support,100,27);
    fail(foot,id+' needs a clear measured surface.');
    const clean=v=>Math.abs(v)<1e-10?0:v;
    const d={...templates.get(id),x,y:foot[1],z,yaw,normalX:clean(Math.sin(yaw)),normalZ:clean(Math.cos(yaw)),support};
    const body=solidOf(d);
    fail(!occupied.some(v=>overlaps(body,v)),'Cabinets overlap.');
    if(r.mode==='placed'){
      fail(!overlaps(body,{x:entry[0],z:entry[2],top:entry[1]-2*court.radius,bottom:entry[1],
        halfWidth:court.radius,halfDepth:court.radius}),'Keep the player entrance clear.');
      fail(!seats.some(s=>overlaps(body,{x:s.x,z:s.z,halfWidth:s.width/2,halfDepth:s.depth/2,top:s.y-32,bottom:s.y})),
        'Keep the lineup clear.');
      // A projected source exhibit can overhang. An activated cabinet must
      // have all four corners of its rotated base on the nominated piece.
      const {halfWidth:w,halfDepth:h}=deviceSolid({...d,normalX:0});
      for(const dx of [-w,w])for(const dz of [-h,h])
        fail(standingOn(space,x+dx*d.normalZ+dz*d.normalX,z-dx*d.normalX+dz*d.normalZ,support,1,0),
          'Set the whole cabinet base back onto '+support+'.');
      solids.push(body);
    }
    doors.push(d);occupied.push(body);
  }
  const lineup={...model.lineup,seats};
  const ready={doc,edits,geometry,lineup,doors,solids,entry};
  cache.set(key,ready);
  if(cache.size>5)cache.delete(cache.keys().next().value);
  return ready;
}
// Coordinates are read from the same admitted triangles as the player.
// Avoid claiming a floor for a visitor in flight or on a different layer.
export function measuredSupport(value,actor){
  if(!actor?.grounded)return null;
  const {geometry,doc}=compileLevel(value),{x,y,z}=actor;
  const section=crossSection(geometry.space,x,z,court.radius);
  return section.find(p=>Math.abs(p.top-y)<.01 && doc.plates.some(s=>s.id===p.id))?.id??null;
}
export function readMeasurement(value){
  const {geometry,doc,doors}=compileLevel(value);
  return {plates:doc.plates.map(({id})=>({id,points:copy(geometry.footprints.get(id).points)})),
    consoles:doors.map(({id,x,y,z,support})=>({id,x,y,z,support}))};
}
export function validateLevel(value){return value===null?null:compileLevel(value).doc;}

// The rendering copy gets a registered course and new buffers. The solver
// uses its own map.space until refreshWorldLayout installs an admitted version.
export function mountLevel(map,input,visual=false){
  const {edits,geometry:g,lineup,doors,solids,entry}=compileLevel(input);
  const original=map.ratWorld.geometry;
  const surfaces=new Set(original.space.roundSolids);
  const ground={...map.sharedJungle.space,plates:g.space.plates.slice(),roundSolids:g.space.roundSolids};
  const geometry={...g,space:ground};
  registerSurvey(ground.plates,g.draw,{survey,terrain:geometry});
  const spawn=entry.slice(0,2);
  const course={...map.sharedJungle,space:ground,lineup,spawn};
  const ratWorld={...map.ratWorld,geometry,lineup};
  const entryPlate={id:stageId,...g.footprints.get(stageId).box};
  const mounted={...map,entryPlate,spawn,ratWorld,sharedJungle:course,levelOneDoors:doors};
  if(visual)return mounted;
  const roundSolids=edits.size?[...map.space.roundSolids.filter(s=>!surfaces.has(s)),...ground.roundSolids]:map.space.roundSolids;
  const space={...map.space,roundSolids,solids:map.space.solids.concat(solids)};
  residentExterior(space,map.space);
  return {...mounted,space,jungleGround:{...map.jungleGround,measured:ground,roundSolids:ground.roundSolids,plates:ground.plates}};
}
export function levelClear(before,after,actors){
  if(same(before,after))return true;
  const a=compileLevel(before),b=compileLevel(after);
  const changed=[...a.solids.filter(v=>!b.solids.some(w=>same(v,w))),...b.solids.filter(v=>!a.solids.some(w=>same(v,w)))];
  const touched=new Set(a.doc.plates.filter((p,i)=>!same(p,b.doc.plates[i])).map(p=>p.id));
  const r=court.radius;
  for(const {x,y,z,protectedEntry} of actors){
    // The host validates the future spawn against the revised support. It is not a parked avatar.
    if(protectedEntry)continue;
    if(changed.some(s=>overlaps(s,{x,z,top:y-2*r,bottom:y+.0001,halfWidth:r,halfDepth:r})))return false;
    if(touched.size){
      const nearby=scene=>crossSection(scene.geometry.space,x,z,r).filter(p=>touched.has(p.id)&&p.top<=y+.01&&p.bottom>=y-2*r);
      if(!same(nearby(a),nearby(b)))return false;
    }
  }
  return true;
}
