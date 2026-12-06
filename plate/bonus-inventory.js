import {bonusRoute} from './bonus-route.js';
import {bonusEntrance} from './bonus-gallery.js';
import {spiralPlates} from './dev-spiral-path.js';
import {bonusCourses} from './bonus-courses.js';
import {plateFloorAt} from './tectonic-plates.js';

const cache=new WeakMap();
const identity=(ownerPlateId,placementId)=>({ownerPlateId,placementId});
const entryBoard='spiral-board-'+bonusRoute.chapters[0].board;
export const bonusEntranceOwner=identity(entryBoard,entryBoard+'/bonus-entrance');

// A pickup keeps this identity when its mesh moves onto another actor or map.
const cargo={
  'first-stamp':identity('bonus-painting-hinged-slab','bonus-painting/first-stamp'),
  'ribbon-spool':identity('bonus-dragon-far-ledge','bonus-dragon/ribbon-spool')
};
export const bonusCarryOwner=name=>Object.hasOwn(cargo,name)?cargo[name]:null;

export function bonusSpiralScenery(boardNumber) {
  const index=boardNumber-1;
  return spiralPlates.slice(Math.max(0,index-5),index+6);
}

function inventory(map) {
  const {bonus}=map;
  if(cache.has(bonus))return cache.get(bonus);
  const report={mapId:map.id,terrain:[],pickups:[],fixtures:[],obstacles:[]},meshes=new Map();
  const sourcePlates=new Map([...map.space.plates,...bonus.ribbonPlates].map(p=>[p.id,p]));
  const p=bonus.points,chapter=bonus.chapterId;
  function supportAt(point) {
    const candidates=[...sourcePlates.values()].filter(plate=>point.x>=plate.minX && point.x<=plate.maxX &&
      point.z>=plate.minZ && point.z<=plate.maxZ);
    const distance=plate=>Math.abs(plateFloorAt(plate,point.x,point.z)-point.y);
    return candidates.sort((a,b)=>distance(a)-distance(b))[0];
  }
  function place(group,owner,label,at,names=[]) {
    const {x,y,z}=at;
    report[group].push({id:owner.placementId,...owner,label,x,y,z});
    for(const name of names)meshes.set(name,owner);
  }
  function prop(group,key,label,plate,at,...names) {
    place(group,identity(map.id+'-'+plate,map.id+'/'+key),label,at,names);
  }
  function slab(plate,owner,names) {
    const {minX:x,minZ:z,floor:y}=plate;
    const label=(plate.role??plate.id).replaceAll('-',' ');
    place('terrain',owner,label,{x,y,z},[plate.id,...names]);
  }
  for(const plate of sourcePlates.values()) {
    const aliases={
      'gallery-landing':['gallery-landing-inlay'],'gallery-upper':['gallery-upper-inlay'],
      ribbon:['first-place-ribbon','unfurled-ribbon']
    };
    slab(plate,identity(plate.id,map.id+'/terrain/'+plate.role),aliases[plate.role]??[]);
  }
  // The visible boards already belong to the real Spiral. Neighbouring views
  // of the same board must resolve to the same placement even when unloaded.
  for(const plate of bonusSpiralScenery(bonus.board))
    slab(plate,identity(plate.id,plate.id+'/surface'),[]);
  if(chapter==='painting')
    place('fixtures',bonusEntranceOwner,'Dev Spiral entrance clock',bonusEntrance);
  for(const s of map.space.solids) {
    const support=supportAt({x:s.x,y:s.base,z:s.z});
    if(!support)throw Error('Bonus fixture has no supporting plate: '+s.id);
    const key=s.id.slice(map.id.length+1);
    place('obstacles',identity(support.id,map.id+'/'+key),key.replaceAll('-',' '),{x:s.x,y:s.base,z:s.z},[s.id]);
  }
  if(chapter==='painting') {
    prop('fixtures','portrait','Loose portrait and gilded frame','gallery-upper',p.frame,'loose-gilt-frame','painted-summit');
    prop('fixtures','light-mark','Lit frame socket','gallery-upper',p.mark,'gallery-floor-mark');
    prop('fixtures','summit-press','Summit stamping press','hinged-slab',p.hinge,'summit-stamp');
    place('pickups',cargo['first-stamp'],'FIRST stamp',p.hinge);
  }else if(chapter==='dragon') {
    const base=map.space.solids.find(s=>s.role==='plinth');
    prop('fixtures','dragon-statue','Stone dragon','court',{x:base.x,y:base.top,z:base.z},'stone-dragon');
    prop('fixtures','stamp-socket','Stamp socket','court',p.plinth,'stamp-plinth');
    prop('fixtures','bell-arch','Bell arch','far-ledge',p.bell,'bell-arch');
    prop('fixtures','bell','Hanging bell','far-ledge',{...p.bell,y:p.bell.y-47},'bell');
    place('pickups',cargo['ribbon-spool'],'Ribbon spool',p.bell);

  }
  // A moving objective arrow is one local script fixture. Changes of target
  // and changes to the portal clock face do not create new source placements.
  const deckAt=point=>supportAt(point).role;
  const course=bonusCourses[chapter];
  for(const item of course?.props??[]) {
    const at=p[item.point];
    prop(item.group??'fixtures',item.key,item.label,item.plate??deckAt(at),at,...item.meshes);
  }
  prop('fixtures','time-portal','Time portal',deckAt(p.portal),p.portal,'time-gate-case','time-gate-hand');
  prop('fixtures','objective-marker','Objective marker',deckAt(p.spawn),p.spawn,'current-objective');
  // A script contact belongs to the prop or floor that it tests. Keep the
  // strip's high-side contact and its hinge under the same stamping press,
  // for example, instead of counting two more pieces of furniture.
  const contactSources={
    spawn:map.id+'-'+deckAt(p.spawn),portal:'time-gate-case',frame:'loose-gilt-frame',mark:'gallery-floor-mark',
    high:'summit-stamp',hinge:'summit-stamp',plinth:'stamp-plinth',ribbonStart:'first-place-ribbon',
    ribbonEnd:'first-place-ribbon',bell:'bell'
  };
  const byId=new Map([report.terrain,report.pickups,report.fixtures,report.obstacles].flat().map(row=>[row.id,row]));
  for(const [key,point] of Object.entries(p)) {
    const mesh=course ? (key==='portal'?'time-gate-case':course.props?.find(item=>item.point===key)?.meshes[0]??supportAt(point)?.id) : contactSources[key];
    if(!meshes.has(mesh))throw Error('No supporting placement for '+map.id+' contact '+key);
    const row=byId.get(meshes.get(mesh).placementId);
    (row.contacts??=[]).push({id:map.id+'/contact/'+key,x:point.x,y:point.y,z:point.z});
  }
  const result={report,meshes};
  cache.set(bonus,result);
  return result;
}

export const bonusCourseInventory=map=>inventory(map).report;
export const bonusMeshOwner=(map,name)=>inventory(map).meshes.get(name)??bonusCarryOwner(name);
