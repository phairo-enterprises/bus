// Cabinet and minimap consume the same cap vertices as the World renderer.
// Overview reads toward the finish. Driving views keep forward at the top.
import {locusText} from '../locus-canvas.js';
import {swatchCss,arcadeColors} from '../arcade-palette.js';
import {paints} from './block.js';
import {quadrilateral} from './terrain-mesh.js';
import {atlasFrame} from './atlas/frame.js';
const ink=swatchCss(0x041429),paper=swatchCss(0x0a233d),snow=swatchCss(arcadeColors.wire);
const gold=swatchCss(0xffce55),ice=swatchCss(0x65d9e6),light=swatchCss(paints.spray);
const green=swatchCss(0x9be784),rose=swatchCss(paints.rose),slate=swatchCss(paints.steel);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function line(c,points,fill,stroke,weight=1){
 if(!points.length)return;
 c.beginPath();c.moveTo(...points[0]);
 for(const p of points.slice(1))c.lineTo(...p);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.lineWidth=weight;c.strokeStyle=stroke;c.stroke();}
}
// Keep the survey diagonal, with one fill per triangle and only the
// outside rim outlined. An overlapping fill would change the opacity.
export function drawCap(ctx,points,color,secondColor,stroke,weight){
 if(secondColor==null)return line(ctx,points,color,stroke,weight);
 const [a,b,c,d]=points;
 line(ctx,[a,b,c],color);
 line(ctx,[a,c,d],swatchCss(secondColor));
 if(stroke)line(ctx,[a,b,c,d,a],null,stroke,weight);
}
export function diamond(c,x,y,r,tone,stroke=ink){
 line(c,[[x-r,y],[x,y-r],[x+r,y],[x,y+r]],tone,stroke,2);
}
export function label(c,text,x,y,size,tone,width,align='left'){
 c.fillStyle=tone;c.textAlign=align;c.textBaseline='middle';c.font=size+'px "Locus Text"';
 locusText.reading.fill(c,text,x,y,width);
}
const shapes=new WeakMap(),register=new WeakMap();
// A window drawn behind a door can be animated but never stepped on.
// Only the live support copies supply top faces for a moving map.
export function movingFaces(motion){
 if(!motion)return [];
 const pieces=motion.index?
  [...motion.index.values()].filter(v=>v.visible&&!v.mask&&v.plate.hp).map(v=>v.plate):
  motion.local??[];
 return pieces.map(p=>({p,n:Number(p.id.slice(4,7)),corners:quadrilateral(p),kind:'active',color:swatchCss(p.color)}));
}
export function activeFaces(b,motion){
 if(!shapes.has(b)){
  const all=b.plates.map(p=>({p,corners:quadrilateral(p),kind:b.roles[p.id],color:swatchCss(p.color)}));
  shapes.set(b,all.sort((a,b)=>b.p.floor-a.p.floor));
 }
 const base=shapes.get(b);
 if(!motion)return base;
 return base.filter(f=>!motion.ids.has(f.p.id)).concat(movingFaces(motion).filter(f=>f.n===b.number))
  .sort((a,b)=>b.p.floor-a.p.floor);
}
export function stage(model){
 if(register.has(model))return register.get(model);
 const fronts=['tee','plank','basin','turnback','undertail','roof','wood','cup','wrap','skip','home'];
 const table=model.geometry.parts.filter(p=>fronts.includes(p.group)).map(part=>{
  const {box,points}=part,ink=part.capInk??part.ink;
  const first=part.walkFace??0,color=Array.isArray(ink)?ink[first]:ink;
  const rim=first===8?[1,2,6,5]:[3,7,6,2];
  const p={...box,id:part.id,floor:box.top,color};
  if(Array.isArray(ink)&&ink[first+1]!==color)p.secondColor=ink[first+1];
  return {p,corners:rim.map(i=>points[i]),
   color:swatchCss(color),kind:part.group};
 }).sort((a,b)=>b.p.floor-a.p.floor);
 register.set(model,table);return table;
}
export function projectFrame(model,state,width,height){
 if(state.walk&&model.atlas)return atlasFrame(model,state,width,height);
 const body=state.actor,follow=body&&(state.layer==='avatar'||state.layer==='inside');
 // The axis of the continuous route is +Z. The gap is a side branch below it.
 const box=follow?body:{x:-1550,y:80,z:11600};
 const scale=follow?Math.min(width/(state.physical===99?4900:3200),height/2060):
  Math.min((width-102)/45000,(height-56)/25300);
 const angle=follow?Math.atan2(body.lookX??0,body.lookZ??1):-Math.PI/2;
 const sin=follow?Math.sin(angle):1,cos=follow?Math.cos(angle):0;
 function point(x,y,z){
  const a=x-box.x,b=z-box.z;
  return follow?[width/2+(-a*cos+b*sin)*scale,height*.61+(-a*sin-b*cos+(y-box.y)*.13)*scale]:
   [width/2+b*scale,height/2+(-a*.78+(y-box.y)*.13)*scale];
 }
 return {point,trace:p=>point(p.x,p.y,p.z),scale,follow};
}
const paths=new WeakMap();
function trails(model){
 if(paths.has(model))return paths.get(model);
 const sites=model.ctx.sites,result=[];
 for(const course of model.courses)for(const route of course.routes){
  const key=route.id.slice(8),primary=route.role==='primary'||route.role==='forward';
  const shortcut=['high-cut','against-flow'].includes(key);
  const below=course.number!==1;
  const recovery=route.role==='recovery'||below;
  if(!primary&&!shortcut&&!recovery&&!['fern-fan','inside-fan','outside-rock','inside-rock'].includes(key))continue;
  result.push({course:course.number,primary,shortcut,recovery,below,key,
   points:route.sites.map(k=>sites.get(k))});
 }
 paths.set(model,result);return result;
}
const clock=t=>Math.floor(t/7200)+':'+String(Math.floor(t/120)%60).padStart(2,'0');
export function drawProjection(c,model,state,w,h,{mini=false}={}){
 const W=mini?560:912,H=mini?368:666,header=mini?58:82,footer=mini?59:93;
 const V=H-header-footer;
 const {point,trace,follow,scale}=projectFrame(model,state,W,V);
 const glass=state.layer==='glass',bottom=state.physical===99||state.physical===87;
 const tags=[],layout=Math.min(w/W,h/H),ox=(w-W*layout)/2,oy=(h-H*layout)/2;
 const seats=model.lineup.seats,where=follow?state.actor:seats[state.seat-1];
 const onMap=([x,y],pad=8)=>x>=-pad&&y>=-pad&&x<=W+pad&&y<=V+pad;
 const gate=state.gate??0;
 c.save();c.clearRect(0,0,w,h);c.translate(ox,oy);c.scale(layout,layout);
 c.globalAlpha=glass?.80:mini?.67:.95;c.fillStyle=ink;c.fillRect(0,0,W,H);
 c.save();c.beginPath();c.rect(0,header,W,V);c.clip();c.translate(0,header);
 function faces(items,opacity,measured=false){
  for(const {corners,kind,color,p} of items){
   const ps=corners.map(q=>point(...q));
   if(ps.every(p=>p[0]<0)||ps.every(p=>p[0]>W)||ps.every(p=>p[1]<0)||ps.every(p=>p[1]>V))continue;
   const floor=kind==='basin'||kind==='recovery-ground';
   if(measured&&bottom&&kind!=='cup'&&kind!=='wrap')continue;
   c.globalAlpha=opacity*(floor?.41:1);
   drawCap(c,ps,color,p.secondColor,follow?ink:null,.94);
  }
 }
 // Broad floors remain darker than raised choices. Long branches below are
 // translucent at the cabinet and solid after a real landing on them.
 if(glass||bottom){
  faces(activeFaces(model.courses[1]),bottom?.93:.25);
  faces(activeFaces(model.courses[2]),bottom?.96:.38);
 }
 faces(stage(model),glass?.42:bottom?.17:.79,true);
 faces(activeFaces(model.courses[0]),glass?.56:bottom?.13:.95);
 c.lineJoin='round';c.lineCap='round';
 for(const path of trails(model)){
  if(path.below&&!bottom&&!glass)continue;
  if(bottom&&!path.below&&path.key!=='river-return')continue;
  const color=path.shortcut?ice:path.recovery?light:path.primary?gold:green;
  const p=path.points.map(trace),thick=path.primary?3.3:path.shortcut?2.9:1.85;
  c.globalAlpha=follow?.83:path.below?.34:path.recovery?.39:.96;
  line(c,p,null,ink,thick+2.7);line(c,p,null,color,thick);
 }
 c.globalAlpha=1;
 if(!bottom){
  for(const d of model.race.coins)if(!state.taken?.has(d.id)){
   const p=trace(d);if(!onMap(p))continue;
   if(follow)diamond(c,p[0],p[1],mini?5:6,gold);
   else if(!glass){c.fillStyle=gold;c.fillRect(p[0]-1.7,p[1]-1.7,3.4,3.4);}
  }
  if(follow)for(const d of seats){
   const p=trace(d);if(!onMap(p))continue;
   const r=clamp(scale*9,1,4);
   c.fillStyle=d.number===state.seat?gold:light;c.fillRect(p[0]-r,p[1]-r,2*r,2*r);
  }
 }
 for(const rival of state.racers??[]){
  const p=trace(rival);if(onMap(p))diamond(c,p[0],p[1],state.size===100?5:8,rose);
 }
 const player=trace(where);
 const current=state.target;
 if(follow&&current){
  const q=trace(current),a=player[0],b=player[1],dx=q[0]-a,dy=q[1]-b;
  const t=Math.min(1,(dx<0?a-17:W-a-17)/Math.max(1,Math.abs(dx)),(dy<0?b-17:V-b-17)/Math.max(1,Math.abs(dy)));
  const x=a+dx*t,y=b+dy*t;
  const color=bottom?light:gold;
  diamond(c,x,y,13,color);diamond(c,x,y,5,ink,null);
  if(t<1){c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));line(c,[[14,0],[0,-9],[0,9]],color,ink,2);c.restore();}
 }
 if(!follow){
  const dot=(name,p,dx,dy,color,width)=>{
   const [x,y]=trace(p),u=clamp(x+dx,width/2+7,W-width/2-7),v=clamp(y+dy,20,V-20);
   line(c,[[x,y],[u,v]],null,color,2);
   diamond(c,x,y,8,color);
   c.fillStyle=ink;c.fillRect(u-width/2,v-15,width,30);
   c.strokeStyle=color;c.lineWidth=1.8;c.strokeRect(u-width/2,v-15,width,30);
   label(c,name,u,v+1,23,color,width-8,'center');
  };
  const jungle=model.courses[0],cut=jungle.sites['cut-lip'];
  const finish=model.ctx.sites.get(jungle.terminal)??jungle.sites['finish-line'];
  dot('Start '+state.seat,where,7,61,snow,114);
  for(const [i,g]of model.race.checkpoints.entries())
   dot((i+1)+'  •  '+g.requiredCoins,g,[-20,75,-40][i],[54,-54,-73][i],gold,84);
  if(cut)dot('High cut',cut,-22,95,ice,108);
  if(finish)dot('Finish',finish,12,-128,snow,97);
  const tip=state.outside&&trace(state.outside);
  if(tip&&onMap(tip)){
   const [x,y]=tip;diamond(c,x,y,10,light);
   label(c,'YOU',x+17,y-17,23,snow,67);
  }
 }else{
  const [x,y]=player;
  line(c,[[x,y-17],[x+13,y+12],[x,y+6],[x-13,y+12]],snow,ink,4);
 }
 c.restore();c.globalAlpha=mini?.81:.98;c.fillStyle=paper;
 c.fillRect(0,0,W,header);c.fillRect(0,H-footer,W,footer);
 c.fillStyle=ice;c.fillRect(0,header-3,W,3);c.fillRect(0,H-footer,W,2);c.globalAlpha=1;
 if(mini){
  label(c,bottom?'Lower return':gate===3?'Finish':'Gate '+(gate+1),16,29,28,snow,199);
  label(c,(state.bank??0)+(gate===3?'':' / '+model.race.checkpoints[gate].requiredCoins),W/2,29,29,gold,149,'center');
  label(c,clock(state.ticks),W-15,29,27,light,113,'right');
  label(c,state.short,16,H-27,24,snow,W-32);
 }else{
  label(c,'01    Safe Side Jungle',18,33,32,snow,515);
  label(c,bottom?'JUNGLE CLIFFSIDE     /     LOWER RETURN':'JUNGLE CLIFFSIDE     /     PRACTICE',19,63,21,light,530);
  label(c,'Seat '+state.seat+'    •    '+(state.size===1?'Solo':state.size+' racers'),W-20,41,23,gold,319,'right');
  label(c,state.message,19,H-63,23,gold,W-38);
  label(c,state.hint,19,H-26,23,snow,W-38);
 }
 c.restore();return tags;
}
