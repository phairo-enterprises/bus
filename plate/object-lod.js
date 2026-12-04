// Presentation defaults and local overrides are in metres from an observer.
// A camera field controls its raster, independently of the selected mesh.
export const OBJECT_LOD_KEY='max.world.object-lod-metres.v1';
export const WORKSHOP_DETAIL_METRES=12;
export const CABINET_DETAIL_METRES=21.75;
const valid=metres=>Number.isFinite(metres) && metres>=0;
let overrides;
export function reloadLodDistances(){
  let saved={};
  try{saved=JSON.parse(globalThis.localStorage.getItem(OBJECT_LOD_KEY))??{};}catch{}
  overrides=new Map(Object.entries(saved).filter(([,value])=>valid(value)));
}
export function lodDistance(key,defaultMetres){
  if(!overrides)reloadLodDistances();
  return overrides.get(key)??defaultMetres;
}
export function setLodDistance(key,metres){
  if(typeof key!=='string' || !key || (metres!==null && !valid(metres)))return false;
  if(!overrides)reloadLodDistances();
  if(metres===null)overrides.delete(key);else overrides.set(key,metres);
  try{globalThis.localStorage.setItem(OBJECT_LOD_KEY,JSON.stringify(Object.fromEntries(overrides)));}catch{}
  return true;
}
export function objectLodChoices(stage){
  const rows=new Map();
  stage?.traverse(object=>{
    for(const lod of [object.environmentLod,object.cabinetLod,object.workshopLod]){
      if(lod?.key)rows.set(lod.key,{key:lod.key,label:lod.label??lod.key,defaultMetres:lod.defaultMetres});
    }
  });
  return [...rows.values()].sort((a,b)=>a.label.localeCompare(b.label)||a.key.localeCompare(b.key));
}
