// Local cabinet visits only. All positions and decisions come from the reviewed
// export. A new release replaces the data and its reader as one verified graph.
import progress from './progress.json' with {type:'json'};
import {atArrival} from '../../arrival-cabinets.js';
import {openRatLens} from '../cabinet.js';
import {progressGround} from './progress-geometry.js';
import {openAtlas,atlasPanel} from './session.js';
import {mountCourseHall} from './miniatures.js';
import {recordsHall,stationAt} from './old-hall.js';
import {chartSurface,approachSurface} from './placement-glass.js';
import {avatarCrownHeight} from '../../plate-camera.js';

const byLevel=new Map(progress.slots.map(row=>[row.level,row]));
const number=n=>String(n).padStart(2,'0');
export function inspectMap(state,id,root,park,player){
 const door=atArrival(state);
 if(!door||door.id!==id)return null;
 const hall=door.view==='hall',chart=door.view==='atlas',candidate=hall||door.view==='park';
 if((door.view==='park')!==!!park||park&&park.revision!==progress.revision)return null;
 const map=progressGround(door.id,hall?mountCourseHall:null,park);
 const path=park?.route.map(([x,y,z])=>({x,y,z}));
 // These camera starts are supported on accepted ground. The two records
 // hall views share one standing point. The approach is seen from the gallery.
 let landing=null;
 if(park){
  const gallery=map.ratWorld.ctx.sites.get('rat-001/gallery-turn');
  const entry={...gallery,...path[1]};
  const {x,y,z}=path[2],facing={x:x-entry.x,z:z-entry.z};
  landing={level:1,entry,facing,lookPitch:Math.atan2(entry.y-avatarCrownHeight-y,Math.hypot(facing.x,facing.z))};
 }else if(!chart){
  const bay=recordsHall(map.ratWorld).bays[86];
  landing={level:11,entry:bay.pad,lookPitch:Math.atan2(
   bay.pad.y-avatarCrownHeight-bay.slot.floor-8,bay.slot.minZ-1-bay.pad.z)};
 }
 const atlas=openAtlas(map,landing),build=root?.dataset?.titleBuild,title=door.name;
 const reference=candidate?'Candidate '+progress.revision.slice(0,8):
  chart?'Review '+progress.revision.slice(0,8):'Live map'+(/^[a-f0-9]{12}$/.test(build)?' '+build:'');
 const summary=hall?progress.counts.practicePads+' miniature courses on the records floor':
  park?park.plates.length+' exterior pieces · Site undecided':'Arrival cabinets · Revive arena retired';
 const surface=chart?chartSurface(progress,atlas.model):park?approachSurface(progress,park,atlas.model):null;
 const {view,draw,picked,status}=atlas;
 atlas.choose(door.level);
 atlas.caption=()=>title+'   ·   '+number(atlas.selected)+' '+byLevel.get(atlas.selected).label;
 atlas.status=layer=>{
  if(layer==='glass'){
   const row=byLevel.get(atlas.selected);
   return chart?(row.status==='confirmed'?'Confirmed link':'Tentative · '+row.candidates.map(number).join(' '))+
    ' · '+row.reason:reference+' · '+summary;
  }
  if(park&&atlas.selected===1&&!atlas.tour&&atlas.r?.phase!=='void'){
   if(atlas.r?.support==='rat-001-park-terrace')return 'Terrace · Site undecided';
   return 'Proposal · Exterior only';
  }
  if(atlas.r&&atlas.selected===11&&!chart&&!park){
   const pad=stationAt(atlas.model,atlas.r);
   if(pad)return candidate?'Proposal · Bay '+number(pad.number):'Integrated · Original bays';
  }
  return status(layer);
 };
 atlas.view=options=>{
  const v=view(options);
  v.short=atlas.status(v.layer);
  if(park&&v.selected===1&&!v.tour){
   v.plan=path;
   v.target=v.support==='rat-001-park-terrace'?null:
    ['rat-001-park-turn','rat-001-park-approach-link-3'].includes(v.support)?path[3]:path[2];
  }
  v.placementOverview=(chart||!!park&&atlas.selected===1)&&v.layer==='glass';
  if(v.layer==='glass'||v.layer==='solid')v.hint='Use to focus   ·   Map for levels or Back';
  v.inspection={title,reference,candidate,chart};
  return v;
 };
 atlas.picked=(u,v,layer)=>surface&&layer==='glass'&&(chart||atlas.selected===1)?surface.picked(u,v):picked(u,v,layer);
 atlas.draw=(c,v,w,h,opts)=>{
  if(v.placementOverview)return surface.paint(c,v,w,h);
  draw(c,v,w,h,opts);
 };
 atlas.panel=atlasPanel;
 return openRatLens(state,id,{root,inspection:atlas,player});
}
