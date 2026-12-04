import {landmarkPlate} from './community-geometry.js';
import {MUSEUM_PLATES} from './museum-anchors.js';

const authoredGenrePlaces=new Map([
  ['museum:function/shortcut-return','museum-dark-souls'],
  ['museum:function/approach-choice','museum-halo'],
  ['museum:function/linked-route','native-dock-crosswell']
]);

// An authored genre has a real geographic reference. Newly qualifying genres
// use a playable excerpt of one of their members as their geographic reference.
export function tectonicEntries(places,landmarks=places){
  const destinations=new Map([...MUSEUM_PLATES,...landmarks].map(p=>[p.id,p]));
  const active=places.filter(p=>p.exampleId&&p.cityProfile?.id===p.exampleId);
  const centers=new Map();
  for(const p of [...active].sort((a,b)=>a.exampleId<b.exampleId?-1:1)){
    const genre=p.cityProfile.genres[0]?.id;
    if(!genre||centers.has(genre))continue;
    const fixed=MUSEUM_PLATES.find(m=>m.id===authoredGenrePlaces.get(genre));
    const anchor=fixed??destinations.get(p.exampleDestination)??p;
    centers.set(genre,{x:Math.round(anchor.x),z:Math.round(anchor.z)});
  }
  return active.map(p=>{
    const {cityTectonics,...original}=p;
    const slab=landmarkPlate(original);
    const {id,usage,genres}=p.cityProfile;
    // A device with unavailable participant counts can still move a city on
    // its observed resident votes. Public totals retain their unknown value.
    const subscribers=p.cityProfile.subscribers??p.cityProfile.residentSubscribers??null;
    const genreId=genres[0]?.id??null;
    return {id,plateId:p.id,x:p.x,z:p.z,genreId,genreAnchor:centers.get(genreId)??null,subscribers,usage,
      ...(p.cityAttachments?{attachments:{side:p.cityAttachments.side,boxes:p.cityAttachments.boxes}}:{}),
      halfWidth:Math.ceil(Math.max(p.x-slab.minX,slab.maxX-p.x)),
      halfDepth:Math.ceil(Math.max(p.z-slab.minZ,slab.maxZ-p.z))};
  });
}
