import {gravyGlobs} from './gravy-run.js';
import {equipmentSite} from './zero-equipment.js';
import {bonusCourseInventory} from './bonus-inventory.js';

// A native course owns its active effects until the simulation retires them or
// changes courses. A camera change has no bearing on the simulation snapshot.
export function runtimeCoursePlacements(map,state) {
  if(state?.mapId!==map.id)return [];
  const placements=(state.equipment?.shots??[]).map(shot=>({
    id:map.id+'/'+shot.id,ownerPlateId:map.id,label:'Shot',x:shot.x,y:shot.y,z:shot.z
  }));
  if(state.web?.mode==='zip' || state.web?.mode==='swing'){
    placements.push({id:map.id+'/spicy/web',ownerPlateId:map.id,label:'Web line anchor',...state.web.anchor});
  }
  return placements;
}

// Count source placements once in their course, before collection, character
// selection, or rendering. A terrace and its painted surfaces are one placement.
export function courseInventory(map) {
  if(map.bonus)return bonusCourseInventory(map);
  const terrain=[], pickups=[], fixtures=[], obstacles=[];
  const xy=({x,y,z=0})=>[x,y,z];
  function record(group,key,label,position,index=0,id=map.id+'/'+key+'/'+(index+1)) {
    const [x,y,z=0]=position;
    group.push({id,label,x,y,z});
  }
  for(const [i,[x,y]] of map.platforms.entries())record(terrain,'platform','Platform',[x,y],i);
  for(const [i,[x,y]] of (map.slopes??[]).entries())record(terrain,'slope','Slope',[x,y],i);
  for(const [i,p] of (map.depthCourse?.plates??[]).entries())
    record(terrain,'terrace',p.id,[p.minX,p.floor,p.minZ],i,map.id+'/terrace/'+p.id);
  if(map.jungleTree) {
    const {x,base,z}=map.jungleTree;
    record(terrain,'tree','Climbing tree',[x,base,z]);
  }
  for(const [i,coin] of (map.coins??[]).entries())record(pickups,'coin',
    coin.component?'Movement component · '+coin.component:coin.value+'-value coin',xy(coin),i);
  for(const [i,glob] of gravyGlobs(map).entries())record(pickups,'glob','Gravy Glob',xy(glob),i,glob.id);
  if(map.secret)record(pickups,'secret','Secret',map.secret);
  if(map.pickup) {
    const name=map.pickup.tier?'Extra jump '+map.pickup.tier:map.pickup.kind.replace(/[A-Z]/g,c=>' '+c.toLowerCase());
    record(pickups,'move','Move pickup · '+name,map.pickup.position);
  }
  const equipment=equipmentSite(map);
  if(equipment)record(pickups,'equipment',equipment.name,xy(equipment));
  for(const [i,g] of (map.checkpoints??[]).entries())record(fixtures,'checkpoint',g.label??'Checkpoint',xy(g),i);
  for(const [i,p] of (map.passages??[]).entries())record(fixtures,'passage',p.label??'Passage',xy(p),i);
  for(const [i,p] of (map.telepads??[]).entries())record(fixtures,'telepad','Teleport pad '+p.group,p.position,i);
  if(map.exit)record(fixtures,'finish','Finish',map.exit);
  if(map.tagPad)record(fixtures,'tag','Entry Tag Pad',map.tagPad);
  if(map.recruit)record(fixtures,'recruit-pad','Recruit Tag Pad',map.recruit.position);
  if(map.monkey)record(fixtures,'trainer','Monkey Ball trainer',map.monkey);
  if(map.sweeper)record(obstacles,'sweeper','Sweeper path start',map.sweeper.from);
  return {mapId:map.id,terrain,pickups,fixtures,obstacles};
}
