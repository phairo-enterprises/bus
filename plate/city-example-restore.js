import {translateTerrain} from './community-drift.js';

// Rebuild a retained excerpt outside the current eastern boundary. Movement,
// collision, streaming and both renderers see one transformed copy.
export function restoreDeck(visit,sha,space) {
  const minX=visit.slabs.reduce((min,p)=>Math.min(min,p.minX),0);
  const dx=Math.ceil(space.width-minX+128),dz=0;
  const prefix='recalled/'+sha+'/'+encodeURIComponent(visit.id)+'/';
  const slabs=visit.slabs.map(source=>{
    const p=structuredClone(source);p.id=prefix+p.id;
    translateTerrain(p,dx,dz);
    if(p.vertices)for(const vertex of p.vertices){vertex[0]+=dx;vertex[2]+=dz;}
    return p;
  });
  // A publication may consist entirely of cabinets or freestanding geometry.
  // Supply the entrance that the source courtyard provided under its cabinet.
  slabs.push({id:prefix+'entry-floor',name:visit.label,region:'archive-entry',floor:visit.arrival.y,
    thickness:10,color:0x426b77,minX:dx-18,maxX:dx+18,minZ:dz-18,maxZ:dz+18});
  function solid(source){
    const p=structuredClone(source);
    for(const key of ['x','minX','maxX'])if(Number.isFinite(p[key]))p[key]+=dx;
    for(const key of ['z','minZ','maxZ'])if(Number.isFinite(p[key]))p[key]+=dz;
    if(p.vertices)for(const vertex of p.vertices){vertex[0]+=dx;vertex[2]+=dz;}
    return p;
  }
  const parts=visit.parts.map(source=>({...source,plateId:prefix+source.plateId,x:source.x+dx,z:source.z+dz}));
  return {key:prefix,slabs,parts,solids:visit.solids.map(solid),roundSolids:visit.roundSolids.map(solid),
    arrival:{...visit.arrival,x:dx+visit.arrival.x,z:dz+visit.arrival.z}};
}

export function mountRestoreDeck(layout,deck) {
  if(!deck)return layout;
  const space={...layout.space,plates:[...layout.space.plates,...deck.slabs],
    solids:[...layout.space.solids,...deck.solids],roundSolids:[...(layout.space.roundSolids??[]),...deck.roundSolids]};
  for(const p of deck.slabs){
    space.minX=Math.min(space.minX,p.minX);space.width=Math.max(space.width,p.maxX);
    space.minZ=Math.min(space.minZ,p.minZ);space.maxZ=Math.max(space.maxZ,p.maxZ);
  }
  return {...layout,signature:layout.signature+';'+deck.key,space,workshopParts:[...(layout.workshopParts??[]),...deck.parts]};
}
