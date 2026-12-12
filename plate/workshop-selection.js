import {transformPart,rotate} from './workshop-parts.js';
import {physicalWorkshopPart} from './community-workshop-geometry.js';
import {workshopSources} from './browser-workshop-geometry.js';
import {plateCost} from './editor-mesh.js';

const axes=['x','y','z'];
function bounds(){return {min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};}
function extend(range,point){
  for(let i=0;i<3;i++){
    range.min[i]=Math.min(range.min[i],point[i])+0;
    range.max[i]=Math.max(range.max[i],point[i])+0;
  }
}

// Authoring heights point up. The collision model uses floor - height.
// Inspect actual transformed surfaces, preserving half-unit radii until snap.
function placementBounds(p,item,sources){
  const range=bounds();
  for(const local of item.parts){
    const part=transformPart(p,local);
    if(part.mesh){
      for(const [x,y,z] of part.mesh.vertices){
        const [dx,dz]=rotate(x,z,part.turn);
        extend(range,[part.x+dx,part.y+y,part.z+dz]);
      }
      continue;
    }
    const {plates,roundSolids,solids}=physicalWorkshopPart(part,0,sources);
    if(!plates.length&&!roundSolids.length&&!solids.length)
      throw Error(p.id+' · '+part.asset+' has no available physical bounds.');
    for(const slab of plates){
      const {minX,minZ,maxX,maxZ,gradeX,gradeZ,thickness,floor}=slab;
      for(const [x,z] of slab.corners??[[minX,minZ],[minX,maxZ],[maxX,minZ],[maxX,maxZ]]){
        const top=-(floor+gradeX*(x-minX)/(maxX-minX)+gradeZ*(z-minZ)/(maxZ-minZ));
        extend(range,[x,top,z]);extend(range,[x,top-thickness,z]);
      }
    }
    for(const s of [...roundSolids,...solids]){
      extend(range,[s.x-s.halfWidth,s.bottom==null?part.y:-s.bottom,s.z-s.halfDepth]);
      extend(range,[s.x+s.halfWidth,-s.top,s.z+s.halfDepth]);
    }
  }
  return range;
}
function inspect(doc,rows){
  const sources=workshopSources(),items=new Map(doc.items.map(i=>[i.id,i]));
  return rows.map(p=>({p,...placementBounds(p,items.get(p.item),sources)}));
}
export function selectionBounds(doc,ids){
  const range=bounds(),rows=doc.placements.filter(p=>ids.includes(p.id));
  if(!rows.length||rows.length!==ids.length)throw Error('Select current placements.');
  for(const {min,max} of inspect(doc,rows)){extend(range,min);extend(range,max);}
  return range;
}

export function regionSelection(doc,min,max,contained){
  if(![min,max].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isSafeInteger))||
      min.some((n,i)=>n>max[i]))throw Error('Enter three minimums followed by three maximums.');
  return inspect(doc,doc.placements).filter(row=>min.every((n,i)=>contained?
    row.min[i]>=n&&row.max[i]<=max[i]:row.max[i]>=n&&row.min[i]<=max[i])).map(row=>row.p.id);
}

export function arrange(doc,placements,axis,mode){
  const k=axes.indexOf(axis);
  if(k<0||!['min','max','center','distribute'].includes(mode))throw Error('Select an alignment and axis.');
  if(placements.length<(mode==='distribute'?3:2))throw Error('Select two placements for alignment or three for distribution.');
  const rows=inspect(doc,placements);
  const lo=Math.min(...rows.map(r=>r.min[k])),hi=Math.max(...rows.map(r=>r.max[k]));
  for(const row of rows)row.center=(row.min[k]+row.max[k])/2;
  rows.sort((a,b)=>a.center-b.center);
  const start=rows[0].center,end=rows.at(-1).center;
  let snapped=0;
  rows.forEach(({p,min,max,center},i)=>{
    const exact=mode==='min'?lo-min[k]:mode==='max'?hi-max[k]:mode==='center'?(lo+hi)/2-center:
      start+(end-start)*i/(rows.length-1)-center;
    const delta=Math.round(exact);
    if(delta!==exact)snapped++;
    p[axis]+=delta;
  });
  return snapped;
}

export function selectionCost(doc,ids){
  const placements=doc.placements.filter(p=>ids.includes(p.id));
  const used=new Set(placements.map(p=>p.item)),items=doc.items.filter(i=>used.has(i.id));
  const details=new Map(items.map(i=>[i.id,i.parts.reduce((n,p)=>n+(p.detail?.faces.length??0),0)]));
  function summarize(placements){
    const {vertices,polygons,detailVertices}=plateCost({items,placements});
    return {vertices,polygons,detailVertices,detailFaces:placements.reduce((n,p)=>n+details.get(p.item),0)};
  }
  return {count:placements.length,definitions:items.length,instances:summarize(placements),
    stored:summarize(items.map(i=>({item:i.id})))};
}
export function displayCost(cost){
  const line=c=>c.vertices+' vertices / '+c.polygons+' polygons · detail '+c.detailVertices+' vertices / '+c.detailFaces+' triangles';
  return cost.count+' placements · '+line(cost.instances)+'\n'+cost.definitions+' unique definitions · '+line(cost.stored);
}
