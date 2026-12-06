// Resident bodies keep their plate reservation while parked or outside the camera.
// Count each placement of shared geometry. A face with lighting can also be opaque.
const encoder=new TextEncoder();
const sizeOf=state=>encoder.encode(JSON.stringify(state)).byteLength;
const bodies=new Map();
let activeSlot=null;

export function beginPlateBodyBudget(slot,states){
  if(activeSlot!==slot){activeSlot=slot;bodies.clear();}
  const present=new Set();
  for(const state of states){
    present.add(state.id);
    const old=bodies.get(state.id);
    bodies.set(state.id,{...old,id:state.id,plateId:state.plateId,wireBytes:sizeOf(state)});
  }
  for(const id of bodies.keys())if(!present.has(id))bodies.delete(id);
}

export function plateBodyBudget(root,wireState){
  const cost={id:wireState.id,plateId:wireState.plateId,vertices:0,opaqueFaces:0,
    transparentFaces:0,texturedFaces:0,wireBytes:sizeOf(wireState)};
  root.traverse(object=>{
    if(!object.isMesh)return;
    const {geometry,material}=object,positions=geometry?.getAttribute('position');
    if(!positions)return;
    const instances=object.isInstancedMesh?object.count:1;
    cost.vertices+=positions.count*instances;
    const count=geometry.index?.count??positions.count;
    const range=geometry.drawRange;
    function faces(finish,start,end){
      if(!finish)return;
      const first=Math.max(range.start,start),last=Math.min(count,range.start+range.count,end);
      const triangles=instances*Math.floor(Math.max(0,last-first)/3);
      cost[finish.transparent?'transparentFaces':'opaqueFaces']+=triangles;
      if(finish.map || object.bounceLightTile)cost.texturedFaces+=triangles;
    }
    if(Array.isArray(material)){
      for(const group of geometry.groups)faces(material[group.materialIndex],group.start,group.start+group.count);
    }else faces(material,0,count);
  });
  return cost;
}

export function accountPlateBody(root,wireState){
  const cost=plateBodyBudget(root,wireState);
  const registered=bodies.get(cost.id);
  if(registered && registered.plateId===cost.plateId)bodies.set(cost.id,cost);
  return cost;
}

export function plateBodyTotals(){
  const plates=new Map();
  for(const body of bodies.values()){
    let entry=plates.get(body.plateId);
    if(!entry){
      entry={plateId:body.plateId,bodies:0,unmeasured:0,vertices:0,opaqueFaces:0,transparentFaces:0,texturedFaces:0,wireBytes:0};
      plates.set(body.plateId,entry);
    }
    entry.bodies++;
    entry.wireBytes+=body.wireBytes;
    if(body.vertices===undefined){entry.unmeasured++;continue;}
    for(const key of ['vertices','opaqueFaces','transparentFaces','texturedFaces'])entry[key]+=body[key];
  }
  return [...plates.values()];
}
