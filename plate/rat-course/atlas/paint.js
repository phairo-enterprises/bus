// Real collision faces, side paths, street dividers and a heading-up locator.
// Text shares the World font and the current cabinet's opaque paints.
import {swatchCss,arcadeColors} from '../../arcade-palette.js';
import {paints} from '../block.js';
import {activeFaces,movingFaces,stage,line,drawCap,label,diamond} from '../projection.js';
import {atlasFrame} from './frame.js';
const ink=swatchCss(0x041429),paper=swatchCss(0x0a233d),snow=swatchCss(arcadeColors.wire);
const gold=swatchCss(0xffce55),water=swatchCss(0x65d9e6),pale=swatchCss(paints.spray);
const mint=swatchCss(0x9be784),rose=swatchCss(paints.rose),slate=swatchCss(paints.steel);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const number=n=>String(n).padStart(2,'0');
const focusWords={glass:'GLASS',solid:'ROUTE',avatar:'AVATAR',inside:'WALK'};
const sideRoles=new Set(['secret','recovery','skill','alternative','detour','connection','bypass',
 'garage','tunnel','shortcut','treasure','unordered','risk','drop','pit-access','outside','inside','climb']);
const maps=new WeakMap();
function surfaces(model){
 if(maps.has(model))return maps.get(model);
 const groups=model.courses.map(c=>activeFaces(c).slice());
 for(const p of stage(model))groups[['cup','wood','wrap'].includes(p.kind)?98:0].push(p);
 for(const group of groups)group.sort((a,b)=>b.p.floor-a.p.floor);
 const sides=model.courses.map(c=>c.routes.filter(r=>sideRoles.has(r.role)).map(r=>
  r.sites.map(key=>model.ctx.sites.get(key))));
 // A follow frame checks a local cell plus its neighbors, including large
 // plates whose centers are out of frame. Keep the geometry in native units.
 const cells=new Map(),large=[];
 for(const [i,group]of groups.entries())for(const item of group){
  const a=item.p,row={...item,n:i+1},x0=Math.floor(a.minX/4096),x1=Math.floor(a.maxX/4096),
   z0=Math.floor(a.minZ/4096),z1=Math.floor(a.maxZ/4096);
  if((x1-x0+1)*(z1-z0+1)>36){large.push(row);continue;}
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
   const k=x+'/'+z;
   if(!cells.has(k))cells.set(k,[]);
   cells.get(k).push(row);
  }
 }
 const local=body=>{
  const x=Math.floor(body.x/4096),z=Math.floor(body.z/4096);
  const visible=new Set(large);
  for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++)
   for(const item of cells.get(i+'/'+j)??[])visible.add(item);
  return [...visible].filter(a=>Math.abs(a.p.floor-body.y)<3400||a.p.floor+(a.p.gradeX||a.p.gradeZ||0)<body.y+3400&&a.p.floor>body.y-3400)
   .sort((a,b)=>b.p.floor-a.p.floor);
 };
 const cache={groups,sides,local};maps.set(model,cache);return cache;
}

export function drawAtlas(c,model,state,w,h,{mini=false}={}){
 const W=mini?560:912,H=mini?368:666,top=mini?54:82,base=mini?52:93,V=H-top-base;
 const {table,districts,stops}=model.atlas,selected=table[state.selected-1];
 const {trace,point,scale,follow}=atlasFrame(model,state,W,V);
 const glass=state.layer==='glass',global=selected.number===87;
 const near=state.tour?[25,99,3,37]:selected.adjacent,focus=selected.number,here=state.district??state.physical;
 const {groups,sides,local}=surfaces(model);
 const movement=state.movement,changed=movingFaces(movement);
 const surfacesAt=(rows,area)=>{
  if(!movement)return rows;
  const live=changed.filter(p=>area?p.n===area:Math.abs(p.p.floor-state.actor.y)<3400);
  return rows.filter(p=>!movement.ids.has(p.p.id)).concat(live).sort((a,b)=>b.p.floor-a.p.floor);
 };
 const ratio=Math.min(w/W,h/H),ox=(w-W*ratio)/2,oy=(h-H*ratio)/2;
 const tags=[],dividers=[],markers=[],player=trace(state.actor??state.outside??selected.entry);
 const inFrame=([x,y],r=10)=>x>=r&&x<=W-r&&y>=r&&y<=V-r;
 const rect=(x,y,w,h,t)=>{c.fillStyle=t;c.fillRect(x,y,w,h);};
 const outline=(a,b,w,h,t)=>{c.strokeStyle=t;c.lineWidth=1.8;c.strokeRect(a,b,w,h);};
 const fixed=(p,m=18)=>[clamp(p[0],m,W-m),clamp(p[1],m,V-m)];
 const mark=([x,y],color,r=8)=>{diamond(c,x,y,r,color);diamond(c,x,y,r*.33,ink,null);};
 const pin=fixed(player,23);
 const busy=[{x:pin[0],y:pin[1],w:48,h:44}];
 function tab(id,text,anchor,color,size=70){
  let best;
  for(const dy of [-32,33,-70,70,-108,108,0])for(const dx of [0,-64,64,-134,134,-230,230]){
   const x=clamp(anchor[0]+dx,size/2+9,W-size/2-9),y=clamp(anchor[1]+dy,21,V-21);
   if(busy.some(p=>Math.abs(x-p.x)<(size+p.w)/2+6&&Math.abs(y-p.y)<(32+p.h)/2+6))continue;
   const d=Math.hypot(x-anchor[0],y-anchor[1]);
   if(!best||best.d>d)best={x,y,w:size,h:32,d,id,text,anchor,color};
  }
  if(best){busy.push(best);tags.push(best);}
 }
 c.save();c.clearRect(0,0,w,h);c.translate(ox,oy);c.scale(ratio,ratio);
 c.globalAlpha=state.inspection&&!mini?1:glass?.66:mini?.66:.94;rect(0,0,W,H,ink);
 c.save();c.beginPath();c.rect(0,top,W,V);c.clip();c.translate(0,top);
 c.lineJoin='round';c.lineCap='round';
 function face({corners,color,kind,p},opacity){
  const q=corners.map(v=>point(...v));
  if(q.every(([x])=>x<0)||q.every(([x])=>x>W)||q.every(([,y])=>y<0)||q.every(([,y])=>y>V))return;
  const detail=scale*Math.max(p.maxX-p.minX,p.maxZ-p.minZ)>12;
  c.globalAlpha=opacity*(kind==='basin'||kind==='recovery-ground'?.56:1);
  drawCap(c,q,color,p.secondColor,detail?ink:null,.96);
 }
 const ribbon=(path,tone,size,alpha,edge=true)=>{
  const q=path.map(trace);c.globalAlpha=alpha;
  if(edge)line(c,q,null,ink,size+3);
  line(c,q,null,tone,size);
 };
 if(follow){
  for(const item of surfacesAt(local(state.actor)))face(item,item.n===here||item.n===focus?.98:.53);
 }else{
  // A district appears at the scale which also fits its next intersections.
  // At the world scale each district contributes its actual plan silhouette.
  for(const t of table){
   if(t.number===focus||t.number===87)continue;
   const neighbor=near.includes(t.number);
   if(!global&&neighbor)for(const item of surfacesAt(groups[t.number-1],t.number))face(item,glass?.33:.2);
   if(glass||neighbor||global)ribbon(t.path,neighbor?pale:slate,neighbor?2.25:1.4,neighbor?.57:.2,false);
  }
  if(!global)for(const item of groups[86])face(item,glass?.44:.21);
  for(const item of surfacesAt(groups[focus-1],focus))face(item,glass?.65:1);
 }
 if(!global)ribbon(table[86].path,water,3.1,follow&&here===87?1:.76);
 if(!global&&(!glass||follow))for(const path of sides[focus-1])ribbon(path,mint,1.9,.68,false);
 const plan=state.plan??selected.path;
 ribbon(plan,gold,follow?4:3.8,1);
 for(const d of districts){
  if(!global&&!follow&&(state.tour?![1,25,99,3].includes(d.a):d.a!==focus&&d.b!==focus))continue;
  const q=trace(d.divider);if(!inFrame(q,7))continue;
  const other=point(d.divider.x+d.divider.dx,d.divider.y,d.divider.z+d.divider.dz);
  const dx=other[0]-q[0],dy=other[1]-q[1],length=Math.hypot(dx,dy)||1;
  const r=global?5:17,a=dx/length*r,b=dy/length*r;
  const bar=[[q[0]-a,q[1]-b],[q[0]+a,q[1]+b]];
  c.globalAlpha=1;line(c,bar,null,ink,global?3.8:8);line(c,bar,null,snow,global?1.6:3.2);
  dividers.push({a:d.a,b:d.b,bar});
 }
 if(!follow){
  const start=trace(selected.entry),end=trace(state.tour?selected.entry:selected.terminal);
  c.globalAlpha=1;
  mark(start,gold,10);tab('start',global?'87 • START':'START',start,gold,global?133:96);
  if(Math.hypot(start[0]-end[0],start[1]-end[1])>12){mark(end,mint,10);tab('exit','END',end,mint,75);}
  if(global){
   for(const s of stops){
    const pt=trace(model.ctx.sites.get(s.local));
    if(inFrame(pt,3)){diamond(c,...pt,3.8,water,null);markers.push(s.n);}
   }
  }
  const labels=global?[1,38,50,89,98,99,100]:near;
  for(const n of labels){
   const at=stops.find(s=>s.n===n),q=trace(model.ctx.sites.get(at.local));
   const anchor=inFrame(q)?q:fixed(trace(table[n-1].entry));
   if(!glass&&!global&&!inFrame(q))continue;
   const caption=number(n)+(global?'':'  '+table[n-1].area);
   const width=global?60:clamp(28+caption.length*12,93,272);
   mark(anchor,water,7);tab('region-'+n,caption,anchor,water,width);
  }
  for(const t of tags)line(c,[t.anchor,[t.x,t.y]],null,t.color,1.6);
  for(const t of tags){
   rect(t.x-t.w/2,t.y-16,t.w,32,ink);outline(t.x-t.w/2,t.y-16,t.w,32,t.color);
   label(c,t.text,t.x,t.y+1,22,t.color,t.w-12,'center');
  }
 }
 // Do not project a neighboring race's coin onto the player's inventory.
 // Keep the names off the driving view. Shapes survive at the smallest scale.
 const cues=[];
 if(follow&&state.challenge){
  const visit=(type,p,tone,radius)=>{
   if(!p||Math.abs(p.y-state.actor.y)>1800)return;
   const q=trace(p);if(!inFrame(q,9))return;
   c.globalAlpha=1;mark(q,tone,radius);cues.push({type,id:p.id??p.name,point:q});
  };
  for(const p of state.coins??[])if(!state.taken?.has(p.id))visit('coin',p,gold,5);
  for(const p of state.targets.slice(1))visit('contact',p,mint,8);
  for(const q of state.racers)visit(q.ally?'ally':'rival',q,q.ally?mint:rose,7);
  for(const q of state.visitors)visit('visitor',q,swatchCss(0xa990c7),7);
  for(const door of state.doors??[]){
   if(!door.visited)visit('door',door.door,door.open?water:slate,9);
   if(!door.outside)visit('stamp',door.surface,gold,7);
  }
 }
 const pointer=(q,angle,tone)=>{
  c.save();c.translate(...q);c.rotate(angle);
  line(c,[[0,-17],[13,13],[0,8],[-13,13]],tone,ink,3);c.restore();
 };
 c.globalAlpha=1;
 if(follow&&state.target){
  const q=trace(state.target),x=q[0]-pin[0],y=q[1]-pin[1];
  const d=Math.min(1,(x>0?W-pin[0]-21:pin[0]-21)/Math.max(1,Math.abs(x)),
   (y>0?V-pin[1]-21:pin[1]-21)/Math.max(1,Math.abs(y)));
  const z=[pin[0]+x*d,pin[1]+y*d];
  if(d<1)pointer(z,Math.atan2(x,-y),gold);else mark(z,gold,12);
 }
 if(follow)pointer(pin,0,snow);
 else if(!inFrame(player,22))pointer(pin,Math.atan2(player[0]-pin[0],pin[1]-player[1]),rose);
 else{diamond(c,...pin,12,snow);diamond(c,...pin,6,rose);}
 c.restore();
 c.globalAlpha=mini?.87:.97;rect(0,0,W,top,paper);rect(0,H-base,W,base,paper);
 c.globalAlpha=1;rect(0,top-3,W,3,glass?water:gold);
 if(mini){
  state.portrait?.(c,29,top/2,18);
  label(c,number(focus)+'   '+selected.area,state.portrait?59:18,top/2,28,snow,W-(state.portrait?217:176));
  label(c,here?'ON '+number(here):'AIR',W-16,top/2,24,water,134,'right');
  label(c,state.short,16,H-base/2,25,gold,W-32);
 }else{
  rect(15,13,86,55,glass?water:gold);
  label(c,number(focus),58,42,38,ink,73,'center');
  state.portrait?.(c,W-168,42,24);
  if(state.inspection){
   label(c,state.inspection.title,120,26,29,snow,W-304);
   label(c,selected.area,120,58,23,gold,W-304);
  }else label(c,state.tour?'Jungle circuit':selected.area,120,41,36,snow,W-(state.portrait?330:305));
  label(c,state.inspection?.candidate?'PROPOSAL':state.challenge?'TRIAL':focusWords[state.layer],W-21,42,24,water,145,'right');
  label(c,state.short,22,H-64,25,gold,W-44);
  label(c,state.hint,22,H-27,23,snow,W-45);
 }
 c.restore();
 return {tags,markers,cues,dividers,player,pin,scale,follow,selected:focus};
}
