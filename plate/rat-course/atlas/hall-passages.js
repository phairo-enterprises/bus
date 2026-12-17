// Old Hall of Legends, level 11, second basement of the Temple.
// Physical additions to the July walk only. Each grade uses a real landing
// edge. No travel commands, arrival overrides or assumed house occupants.
import {paints} from '../block.js';
import {approaches,junctions,thresholds} from './hall-plan.js';

const floorY=1536,half=64,wall=14,height=100,lid=18;
const direction=(dx,dz)=>dx<0?'west':dx>0?'east':dz<0?'north':'south';
const mouth=(pad,x,z)=>{
 const a=Math.max(pad.minX,Math.min(x,pad.maxX));
 const b=Math.max(pad.minZ,Math.min(z,pad.maxZ));
 if((a===x)===(b===z))throw Error('Nonaxial Old Hall edge '+pad.id);
 const margin=a===x?Math.min(x-pad.minX,pad.maxX-x):Math.min(z-pad.minZ,pad.maxZ-z);
 if(margin<half)throw Error('Narrow Old Hall edge '+pad.id);
 return [a,b];
};

export function hallPassages(ctx,geometry){
 const hall=ctx.blocks.get(11),jungle=ctx.blocks.get(1);
 const ports=new Map(),houses=new Map(),depth=[],open=junctions.map(()=>new Set());
 const existing=geometry.space.plates;
 // Follow the clearing from the World house. The lower crossing does
 // not replace the T, span the tower separation or touch the numbered grid.
 const road='s9-basin-03-001';
 for(const [name,x,z] of [['house-west',-3120,-756],['house-corner',-3120,650],['house-road',-418,650]])
  jungle.ground(name,x,-430,z,road,112,112,'approach',{placement:'proposed'});
 if(jungle.sites['skybox-approach'])jungle.path('house-walk',
  ['skybox-approach','house-west','house-corner','house-road'],{step:'shared',role:'housing'});

 // Pass through the arch before turning along the opening between
 // its southern foot and the first fin. A diagonal cuts the old jamb.
 const cave=ctx.blocks.get(25),start=cave.axis('mouth');
 cave.ground('mouth-east',start.x-cave.origin[0]+244,0,start.z-cave.origin[2],
  start.support,72,100,'approach',{placement:'proposed'});
 cave.path('arch-turn',['mouth','mouth-east'],{role:'approach',step:'shared'});

 // Keep long buried runs in the resident terrain and out of each room's
 // local miniature. Native plates supply the visible and physical quads.
 function partSet(owner,key,rect,gx=0,gz=0){
  const [minX,minZ,maxX,maxZ]=rect;
  return (role,box,floor,thickness,paint)=>{
   const id=owner.id+'-basement-'+key+'-'+role;
   if(ctx.pieces.has(id))throw Error('Repeated passage '+id);
   const color=Number.isInteger(paint)?paint:paints[paint];
   const p={id,region:owner.id,color,minX,minZ,maxX,maxZ,...box,floor,thickness};
   if(gx)p.gradeX=gx;
   if(gz)p.gradeZ=gz;
   ctx.pieces.set(id,p);
   return id;
  };
 }
 function shell(owner,key,rect,floor,gx,gz,ends,color){
  const [minX,minZ,maxX,maxZ]=rect;
  const part=partSet(owner,key,rect,gx,gz);
  const support=part('path',{},floor,26,color);
  part('vault',{},floor-height-lid,lid,'basalt');
  const side=(name,edge)=>{
   if(!ends.has(name))part(name,edge,floor-height,height,'slate');
  };
  side('west',{maxX:minX+wall});side('east',{minX:maxX-wall});
  side('north',{maxZ:minZ+wall});side('south',{minZ:maxZ-wall});
  const bottom=floor+Math.max(0,gx,gz);
  if((gx||gz)&&bottom>430)depth.push({minX,minZ,maxX,maxZ,bottom});
  return support;
 }
 function join(owner,key,x,z,y,bx,bz,by,color){
  const horizontal=z===bz,sign=Math.sign(horizontal?bx-x:bz-z);
  const len=Math.abs(bx-x)+Math.abs(bz-z);
  if(!sign||!horizontal&&x!==bx)throw Error('Bad tunnel segment '+key);
  const ends=new Set(horizontal?['west','east']:['north','south']);
  const count=Math.ceil(len/11800),via=[];
  let a=horizontal?x:z,start=y;
  for(let i=1;i<=count;i++){
   const b=(horizontal?x:z)+sign*Math.round(len*i/count);
   const end=y+Math.round((by-y)*i/count);
   const lo=Math.min(a,b),hi=Math.max(a,b),grade=(end-start)*sign;
   const rect=horizontal?[lo,z-half,hi,z+half]:[x-half,lo,x+half,hi];
   via.push(shell(owner,key+'-'+i,rect,sign>0?start:end,
    horizontal?grade:0,horizontal?0:grade,ends,color));
   a=b;start=end;
  }
  return via;
 }
 const spans=junctions.map(([x,z,toward],i)=>{
  if(toward<0)return {x,z,toward,via:[]};
  const [a,b]=junctions[toward],u=Math.sign(a-x),v=Math.sign(b-z);
  open[i].add(direction(u,v));open[toward].add(direction(-u,-v));
  // One fluid footprint for the flat floor including the squares at
  // both ends. Plate subdivisions do not need duplicate chamber limits.
  depth.push({minX:Math.min(x,a)-half,maxX:Math.max(x,a)+half,
   minZ:Math.min(z,b)-half,maxZ:Math.max(z,b)+half,bottom:floorY});
  const via=join(hall,'run-'+i,x+u*half,z+v*half,floorY,a-u*half,b-v*half,floorY,'stone');
  return {x,z,toward,via};
 });
 for(const [n,name,index,apron] of approaches){
  const level=ctx.blocks.get(n),place=level.axis(name),[x,z]=junctions[index];
  const pad=apron?ctx.pieces.get(level.apron):
   ctx.pieces.get(place.support)??existing.find(p=>p.id===place.support);
  if(!pad||pad.floor!==place.y||pad.gradeX||pad.gradeZ)throw Error('Missing Hall landing '+place.id);
  const [a,b]=mouth(pad,x,z),u=Math.sign(a-x),v=Math.sign(b-z);
  open[index].add(direction(u,v));
  const via=join(level,'descent',a,b,pad.floor,x+u*half,z+v*half,floorY,'sand');
  ports.set(n,{from:place.id,landing:pad.id,x:a,y:pad.floor,z:b,via,index});
  if(n!==11)level.link('passage',11,name,'house-threshold','proposed','Continuous passage to the records hall.');
 }
 // The manuscript assigns one winner house to each level. Give the
 // unnamed connections an actual walk-in threshold on their own branch.
 // Do not infer an interior, owner or next destination from its number.
 for(const [n,i,u,v,radius,length] of thresholds){
  const level=ctx.blocks.get(n),{x,z}=spans[i],mouthSide=direction(u,v);
  if(open[i].has(mouthSide))throw Error('Occupied house approach '+level.id);
  open[i].add(mouthSide);
  const rect=(from,to,lo,hi)=>{
   const a=x+u*(half+from),b=z+v*(half+from);
   const c=x+u*(half+to),d=z+v*(half+to);
   return {minX:Math.min(a,c)+(v?lo:0),minZ:Math.min(b,d)+(u?lo:0),
    maxX:Math.max(a,c)+(v?hi:0),maxZ:Math.max(b,d)+(u?hi:0)};
  };
  const each=rect(0,length,-radius,radius),h=158,top=floorY-h;
  const panel=partSet(level,'house',[each.minX,each.minZ,each.maxX,each.maxZ]);
  const support=panel('threshold',{},floorY,26,level.material);
  panel('canopy',{},top-lid,lid,'basalt');
  panel('left',rect(0,length,-radius,wall-radius),top,h,'slate');
  panel('right',rect(0,length,radius-wall,radius),top,h,'slate');
  panel('back',rect(length-wall,length,wall-radius,radius-wall),top,h,level.material);
  const side=half-wall;
  panel('post-a',rect(0,wall,wall-radius,-side),top,h,level.edge);
  panel('post-b',rect(0,wall,side,radius-wall),top,h,level.edge);
  panel('lintel',rect(0,wall,-side,side),top,h-height,level.edge);
  depth.push({...each,bottom:floorY});
  const reach=half+Math.floor(length/2);
  houses.set(n,{index:i,support,x:x+u*reach,y:floorY,z:z+v*reach,placement:'proposed'});
 }
 for(const [i,node] of spans.entries()){
  const {x,z}=node;
  node.support=shell(hall,'turn-'+i,[x-half,z-half,x+half,z+half],floorY,0,0,open[i],'stone');
 }
 // Only the known three addresses receive names. Preserve the independent
 // 10 by 10 records, castle, upper basement and unresolved pyramid bearing.
 for(const [house,n,ref] of [[1,100,'entrance'],[2,1,'skybox-approach'],[3,54,'house-three']]){
  const site=ctx.blocks.get(n).sites[ref];
  const {index}=ports.get(n);
  houses.set(n,{index,house,entrance:site?.id??null,support:site?.support??null,
   x:site?.x,y:site?.y,z:site?.z,placement:site?.placement??'unresolved'});
 }
 return {ports,spans,depth,houses,entrance:hall.axis('house-threshold').id,records:hall.axis('records').id};
}

export function extendBasement(space,passages){
 const fluid=space.gravityFluid,old=fluid.chamber;
 space.gravityFluid={...fluid,chamber:{...old,extensions:[...(old.extensions??[]),...passages.depth]}};
}
