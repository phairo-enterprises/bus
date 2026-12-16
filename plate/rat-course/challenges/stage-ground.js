// The native collision reader already supports moving plates. Make a local
// copy only of the moving faces. Keep all other survey points shared.
import {PLATE_SCALE as S} from '../../plate-movement.js';
import {paints} from '../block.js';

export function shiftOf(movement,id){
 if(!movement?.ids.has(id))return;
 return movement.index?.get(id)??{x:movement.offset,y:0,z:0,visible:true};
}
export function stageGround(base,n){
 const b=base.ratWorld.ctx.blocks.get(n),extra=[],index=new Map(),ids=new Set();
 const decor=[];
 const movement={ids,index,extra,level:n,revision:0,offset:0};
 function watch(p,{mask=false,open=false}={}){
  if(!p||ids.has(p.id))throw Error('Unresolved moving plate');
  const plate={...p,hp:open||mask?0:1,corners:p.corners?.map(v=>v.slice()),ratCarrier:true};
  const row={plate,source:p,x:0,y:0,z:0,visible:!open,mask};
  index.set(p.id,row);ids.add(p.id);
  return row;
 }
 function take(k){return watch(base.ratWorld.ctx.pieces.get(b.id+'-'+k));}
 function box(key,x,h,z,w,d,t,color,options){
  const at=b.world(x,h,z),minX=Math.round(at.x-w/2),minZ=Math.round(at.z-d/2);
  const p={id:b.id+'-'+key,region:b.id,color:paints[color],floor:at.y,thickness:t,minX,minZ,
   maxX:minX+w,maxZ:minZ+d};
  if(!p.color||base.ratWorld.ctx.pieces.has(p.id))throw Error('Invalid moving surface '+key);
  extra.push(p);return watch(p,options);
 }
 function show(row,visible){
  if(row.visible===visible)return false;
  row.visible=visible;row.plate.hp=visible&&!row.mask?1:0;
  movement.revision++;
  return true;
 }
 // Move an intact plate. A detached racer keeps its own momentum. Bounds,
 // corners, floor and render offsets are adjusted by identical integers.
 function place(row,x,y,z,players){
  if(x===row.x&&y===row.y&&z===row.z)return;
  if(![x,y,z].every(Number.isSafeInteger))throw Error('Nonintegral support shift');
  const {plate:p,source:q}=row;
  for(const key of ['minX','maxX'])p[key]=q[key]+x;
  for(const key of ['minZ','maxZ'])p[key]=q[key]+z;
  p.floor=q.floor+y;
  if(q.corners)for(const [i,[a,c]] of q.corners.entries()){p.corners[i][0]=a+x;p.corners[i][1]=c+z;}
  if(players&&p.hp)for(const r of players.values()){
   if(r.phase!=='running'||!r.body.grounded||r.support!==p.id)continue;
   r.body.x+=(x-row.x)*S;r.body.z+=(z-row.z)*S;r.body.y+=(y-row.y)*S;
  }
  row.x=x;row.y=y;row.z=z;movement.revision++;
 }
 // One shared address. A neighboring heat may update a group of these
 // same surfaces. Preserve our collision object and render ID across starts.
 function reflect(m){
  if(!m)return;
  for(const id of m.ids){
   const row=m.index?.get(id);
   if(!ids.has(id)){
    const p=row?.source??base.ratWorld.ctx.pieces.get(id);
    if(!base.ratWorld.ctx.pieces.has(id))extra.push(p);
    watch(p,{mask:!!row?.mask});
   }
   const to=index.get(id);
   if(row){
    place(to,row.x,row.y,row.z);show(to,row.visible);
   }else place(to,m.offset,0,0);
  }
 }
 // Unmoving glass and reliefs render as one batch per material. They are
 // never supports or goals and are not part of a walkable map outline.
 function relief(key,x,h,z,w,d,t,color){
  const at=b.world(x,h,z),minX=Math.round(at.x-w/2),minZ=Math.round(at.z-d/2);
  decor.push({id:b.id+'-'+key,region:b.id,color:paints[color]??color,floor:at.y,thickness:t,
   minX,minZ,maxX:minX+w,maxZ:minZ+d});
 }
 function map(){
  const road=base.space.plates.filter(p=>!ids.has(p.id));
  const dynamic=Array.from(index.values()).filter(r=>!r.mask).map(r=>r.plate);
  const movingPlates=[...base.space.movingPlates??[],...dynamic];
  const space={...base.space,plates:road,movingPlates,
   residentSupport:new Map([...road,...movingPlates].map(p=>[p.id,p]))};
  return {...base,space,sharedJungle:{...base.sharedJungle},
   ratWorld:{...base.ratWorld,movement,pieces:base.ratWorld.pieces.concat(extra,decor)},
   worldLayout:{...base.worldLayout,signature:base.worldLayout.signature+';active-'+n}};
 }
 return {b,box,take,show,place,movement,map,reflect,relief};
}
