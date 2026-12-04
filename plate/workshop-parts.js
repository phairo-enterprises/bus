export function rotate(x,z,q){
  switch(q&3){case 1:return [z,-x];case 2:return [-x,-z];case 3:return [-z,x];default:return [x,z];}
}

export function transformPart(parent,part){
  const [x,z]=rotate(part.x,part.z,parent.turn);
  return {...part,x:parent.x+x,y:parent.y+part.y,z:parent.z+z,turn:(parent.turn+part.turn)&3};
}

// Expand each selected item at every authored placement. Device assembly and
// shared collisions consume the same orientation, geometry and source IDs.
export function expandWorkshopParts(document,community){
  const items=new Map(document.items.map(item=>[item.id,item.parts]));
  const plateId=community?'community/'+document.id:document.id;
  return document.placements.flatMap(placement=>(items.get(placement.item)??[]).map((part,serial)=>({
    ...transformPart(placement,part),plateId,placement:placement.id,serial,...(community?{community}:{})
  })));
}
