// The glass below the existing lintel is a relief of the other course.
// Each facet is cut from a real support. The live light comes from the
// other entry's native body. The silhouette is independent of its inputs.
import {PLATE_SCALE as S} from '../../plate-movement.js';
import {shiftOf} from './stage-ground.js';
const digits=['abcedf','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abcdfg'];
const strokes={a:[0,2,2,0],b:[1,1,0,2],c:[1,-1,0,2],d:[0,-2,2,0],e:[-1,-1,0,2],f:[-1,1,0,2],g:[0,0,2,0]};
const round=Math.round;
const midpoint=p=>[(p.minX+p.maxX)/2,p.floor,(p.minZ+p.maxZ)/2];
export function portalRelief(stage,room){
 const {b,box,place,relief,show}=stage;
 const {number:i,region,door,level,field}=room,sign=i>3?1:-1;
 const [ox,,oz]=b.origin,x=door.x-ox,z=door.z-oz+sign*122;
 const key='pane-'+i+'-';
 const blocks=region.plates.filter(p=>['landing','walk'].includes(region.roles[p.id])||
  field.map.ratWorld.movement?.ids.has(p.id));
 const points=blocks.flatMap(p=>[[p.minX,p.floor,p.minZ],[p.maxX,p.floor,p.maxZ]]);
 if(level===35)points.push([region.axis('bow').x+2400,region.axis('bow').y,region.axis('bow').z]);
 const extent=j=>{
  const s=points.map(p=>p[j]),l=Math.min(...s),r=Math.max(...s);
  return [(l+r)/2,r-l];
 };
 const [mx,w]=extent(0),[my,h]=extent(1),[mz,d]=extent(2);
 const k=Math.min(342/w,232/(d*.83+h*.29));
 // Read left to right from the hall. The stronger north edge faces the
 // reader with the same handedness as the running camera.
 const project=(a,b,c)=>[round(x-sign*(a-mx)*k),round(158-k*((c-mz)*.83+(b-my)*.29)),
   round(z-sign*(31-(b-my)*k*.075))];
 const digit=(n,base,px,py,pz,unit,tone)=>{
  const t=round(unit*.39);
  for(const part of digits[n]){
   const [u,v,w,h]=strokes[part];
   relief(key+base+'-'+part,px-sign*u*unit,round(py+unit*v+(unit*h+t)/2),pz,
    w*unit+t,4,h*unit+t,tone);
  }
 };
 relief(key+'glass',x,330,z,388,7,322,'glass');
 // The start side and the external mark repeat the same large numeral.
 relief(key+'inset',x,399,z-sign*86,296,8,63,'shadow');
 digit(i,'index',x+sign*97,368,z-sign*93,12,'amber');
 const id=String(level).padStart(2,'0');
 for(let j=0;j<2;j++)digit(Number(id[j]),'remote-'+j,x-sign*(36+j*46),368,z-sign*94,11,'snow');
 const sx=x-sign*212,sz=room.surface.z-oz;
 relief(key+'standard',sx,138,sz,89,9,138,'navy');
 digit(i,'outside',sx,82,sz-sign*8,21,'cream');
 const active=[];
 for(const [i,p]of blocks.entries()){
  const at=project(...midpoint(p)),w=Math.max(4,round((p.maxX-p.minX)*k)),
   h=Math.max(4,round((p.maxZ-p.minZ)*k*.83+Math.abs((p.gradeX??0)+(p.gradeZ??0))*k*.25));
  at[1]+=round(h/2);
  if(field.map.ratWorld.movement?.ids.has(p.id)){
   const tile=box(key+'support-'+i,...at,w,6,h,level===13?'ice':'sand',{mask:true});
   active.push([p,tile,at,h]);
  }else relief(key+'stone-'+i,...at,w,6,h,p.color);
 }
 const light=(name,width,tint,deep)=>box(key+name,x,round(158+width/2),z-sign*deep,width,7,width,tint,{mask:true});
 const guest=light('runner',14,'snow',64),frame=light('frame',21,'plum',54);
 const mark=light('short',14,'amber',50);
 const route=box(key+'open',x,305,z-sign*74,336,7,10,'amber',{mask:true});
 const other=box(key+'slow',x,305,z-sign*74,336,7,10,'spray',{mask:true});
 const set=(row,[a,b])=>place(row,a-x,158-b,0);
 function refresh(){
  const m=room.field.map.ratWorld.movement;
  for(const [p,tile,[a,b,c],height]of active){
   const shift=shiftOf(m,p.id);
   show(tile,shift.visible);
   if(!shift.visible)continue;
   const [u,v,w]=midpoint(p),[q,r,s]=project(u+shift.x,v+shift.y,w+shift.z);
   place(tile,q-a,b-r-round(height/2),s-c);
  }
  const driver=room.driver,v=driver.body;
  const point=project(v.x/S,v.y/S,v.z/S);
  const running=driver.phase==='running';
  for(const row of [guest,frame]){set(row,point);show(row,running);}
  const short=room.quick();
  set(mark,project(short.x,short.y,short.z));
  const fast=room.open();
  show(route,fast);show(mark,fast);show(other,!fast);
 }
 refresh();return {refresh,guest,frame,route,other,mark,active,project};
}
