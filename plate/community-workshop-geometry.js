import {assembleCommunity} from './community-assembly.js';
import {rotate} from './workshop-parts.js';
import {triangleCollider} from './editor-face-contact.js';

export const shapeDefaults={box:{size:[116,24,87],color:0x637b8a},ramp:{size:[174,18,87],rise:[58,0],color:0x758c77},
  sphere:{size:[45,45,45],color:0x9bf5d8},column:{size:[44,87,44],color:0xb78768}};

export function terrainShape(p,courtFloor){
  const ox=p.minX-Math.round(p.minX),oz=p.minZ-Math.round(p.minZ);
  const oy=Math.round(courtFloor-p.floor)-(courtFloor-p.floor);
  const shape=[p.maxX-p.minX,p.maxZ-p.minZ,p.thickness,p.gradeX??0,p.gradeZ??0];
  if(p.corners||ox||oz||oy)shape.push(p.corners?.map(([x,z])=>[x-Math.round(p.minX),z-Math.round(p.minZ)])??null);
  if(ox||oz||oy)shape.push(ox,oz,oy);
  return shape;
}

function floorSlab(part,size,base){
  const [w,d,thickness,gx,gz,outline,ox=0,oz=0,oy=0]=size,corners=[];
  for(const a of [0,1])for(const b of [0,1]){
    const [x,z]=rotate(ox+a*w,oz+b*d,part.turn);
    corners.push([part.x+x,part.z+z,base+oy+gx*a+gz*b]);
  }
  const minX=Math.min(...corners.map(p=>p[0])),maxX=Math.max(...corners.map(p=>p[0]));
  const minZ=Math.min(...corners.map(p=>p[1])),maxZ=Math.max(...corners.map(p=>p[1]));
  const y=(x,z)=>corners.find(p=>p[0]===x&&p[1]===z)[2],floor=y(minX,minZ);
  const slab={id:'workshop-'+part.plateId+'-'+part.placement+'-'+part.serial,workshop:part.plateId,
    minX,maxX,minZ,maxZ,floor,thickness,gradeX:y(maxX,minZ)-floor,gradeZ:y(minX,maxZ)-floor};
  if(outline)slab.corners=outline.map(([x,z])=>{const [dx,dz]=rotate(x,z,part.turn);return [part.x+dx,part.z+dz];});
  return slab;
}

// The host uses floor=0 in its moving reference frame. The workshop passes
// the courtyard elevation. Every contact uses the same authored rotation.
export function physicalWorkshopPart(part,floor=0,sources) {
  const [type,id,layer]=part.asset.split('/'),base=floor-part.y;
  const plates=[],solids=[],roundSolids=[];
  if(part.mesh){
    const vertices=part.mesh.vertices.map(([x,y,z])=>{
      const [dx,dz]=rotate(x,z,part.turn);return [part.x+dx,base-y,part.z+dz];
    });
    for(const f of part.mesh.faces)roundSolids.push(triangleCollider(f.map(i=>vertices[i])));
  }else if(type==='terrain'){
    const shape=sources?.slab(id);
    if(shape)plates.push(floorSlab(part,shape,base));
  }else if(type==='shape'){
    const props=shapeDefaults[id],size=part.size??props.size;
    const [w,h,d]=size;
    if(id==='box'||id==='ramp'){
      const [rx,rz]=part.rise??props.rise??[0,0];
      plates.push(floorSlab(part,[w,d,h,id==='ramp'?-rx:0,id==='ramp'?-rz:0],base));
    }else roundSolids.push({shape:id,x:part.x,z:part.z,top:base-h,bottom:base,
      halfWidth:(part.turn%2?d:w)/2,halfDepth:(part.turn%2?w:d)/2});
  }else if(type==='cabinet' && layer==='body' && sources?.cabinet(id)!==undefined){
    const small=sources.cabinet(id),w=small?28:27,d=small?12:23;
    solids.push({x:part.x,z:part.z,top:base-(small?71:100),halfWidth:part.turn%2?d:w,halfDepth:part.turn%2?w:d});
  }else if(type==='landmark' && layer==='body'){
    for(const s of sources?.landmark(id)??[]){
      const [dx,dz]=rotate(s.x,s.z,part.turn);
      solids.push({x:part.x+dx,z:part.z+dz,top:base+s.top,halfWidth:part.turn%2?s.halfDepth:s.halfWidth,
        halfDepth:part.turn%2?s.halfWidth:s.halfDepth});
    }
  }
  return {plates,solids,roundSolids};
}

function box(row){
  return {minX:Math.floor(row.minX??row.x-row.halfWidth),maxX:Math.ceil(row.maxX??row.x+row.halfWidth),
    minZ:Math.floor(row.minZ??row.z-row.halfDepth),maxZ:Math.ceil(row.maxZ??row.z+row.halfDepth)};
}
export function workshopPartBounds(part,sources){
  const {plates,solids,roundSolids}=physicalWorkshopPart(part,0,sources);
  const ranges=[...plates,...solids,...roundSolids].map(box);
  if(!ranges.length)return {minX:part.x,maxX:part.x,minZ:part.z,maxZ:part.z};
  return {minX:Math.min(...ranges.map(b=>b.minX)),maxX:Math.max(...ranges.map(b=>b.maxX)),
    minZ:Math.min(...ranges.map(b=>b.minZ)),maxZ:Math.max(...ranges.map(b=>b.maxZ))};
}

export function measureCityAttachments(parts,places,sources){
  const found=new Map();
  if(!parts?.length)return found;
  assembleCommunity(parts,places,part=>workshopPartBounds(part,sources),(part,city,side,edge,centerZ)=>{
    const geometry=physicalWorkshopPart({...part,x:part.x-edge,z:part.z-centerZ},0,sources);
    const rows=[...geometry.plates,...geometry.solids,...geometry.roundSolids];
    if(!rows.length)return;
    let item=found.get(city.exampleId);
    if(!item){
      item={side,boxes:[],geometry:{plates:[],solids:[],roundSolids:[]}};
      found.set(city.exampleId,item);
    }
    for(const row of rows)item.boxes.push(box(row));
    for(const key of Object.keys(geometry))item.geometry[key].push(...geometry[key]);
  });
  return found;
}
