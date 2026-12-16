// Local cabinet visits only. All positions and decisions come from the reviewed
// export. A new release replaces the data and its reader as one verified graph.
import progress from './progress.json' with {type:'json'};
import {atArrival} from '../../arrival-cabinets.js';
import {openRatLens} from '../cabinet.js';
import {progressGround} from './progress-geometry.js';
import {openAtlas,atlasPanel} from './session.js';
import {mountCourseHall} from './miniatures.js';
import {recordsHall,stationAt} from './old-hall.js';
import {chartSurface} from './placement-glass.js';
import {avatarCrownHeight} from '../../plate-camera.js';

const byLevel=new Map(progress.slots.map(row=>[row.level,row]));
const number=n=>String(n).padStart(2,'0');
export function inspectMap(state,id,root){
 const door=atArrival(state);
 if(!door||door.id!==id)return null;
 const candidate=door.view==='hall',chart=door.view==='atlas';
 const map=progressGround(door.id,candidate?mountCourseHall:null);
 // Same point and heading in both comparison cabinets. Choose an existing
 // supported landing without moving the resident or rewriting a race start.
 const bay=recordsHall(map.ratWorld).bays[86];
 const landing=chart?null:{level:11,entry:bay.pad,lookPitch:Math.atan2(
  bay.pad.y-avatarCrownHeight-bay.slot.floor-8,bay.slot.minZ-1-bay.pad.z)};
 const atlas=openAtlas(map,landing),build=root?.dataset?.titleBuild;
 const title=chart?'Rat Race atlas':candidate?'Old Hall proposal':'Integrated map';
 const reference=candidate?'Candidate '+progress.revision.slice(0,8):
  chart?'Review '+progress.revision.slice(0,8):'Live map'+(/^[a-f0-9]{12}$/.test(build)?' '+build:'');
 const summary=candidate?progress.counts.practicePads+' miniature courses on the records floor':
  'Recent changes · Safe refresh and Revive retirement';
 const surface=chart?chartSurface(progress,atlas.model):null;
 const {view,draw,picked,status}=atlas;
 atlas.choose(door.level);
 atlas.caption=()=>title+'   ·   '+number(atlas.selected)+' '+byLevel.get(atlas.selected).label;
 atlas.status=layer=>{
  if(layer==='glass'){
   const row=byLevel.get(atlas.selected);
   return chart?(row.status==='confirmed'?'Confirmed link':'Tentative · '+row.candidates.map(number).join(' '))+
    ' · '+row.reason:reference+' · '+summary;
  }
  if(atlas.r&&atlas.selected===11&&!chart){
   const pad=stationAt(atlas.model,atlas.r);
   if(pad)return candidate?'Proposal · Bay '+number(pad.number):'Integrated · Original bays';
  }
  return status(layer);
 };
 atlas.view=options=>{
  const v=view(options);
  v.short=atlas.status(v.layer);
  v.placementOverview=chart&&v.layer==='glass';
  if(v.layer==='glass'||v.layer==='solid')v.hint='Use to focus   ·   Map for levels or Back';
  v.inspection={title,reference,candidate,chart};
  return v;
 };
 atlas.picked=(u,v,layer)=>chart&&layer==='glass'?surface.picked(u,v):picked(u,v,layer);
 atlas.draw=(c,v,w,h,opts)=>{
  if(v.placementOverview)return surface.paint(c,v,w,h);
  draw(c,v,w,h,opts);
 };
 atlas.panel=atlasPanel;
 return openRatLens(state,id,{root,inspection:atlas});
}
