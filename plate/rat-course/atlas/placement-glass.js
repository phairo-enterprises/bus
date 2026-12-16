// Same 912 by 666 reading plane, Locus face and MAX paints as the normal
// cabinet. Labels may move away from a cluster. The contact never moves.
import {swatchCss,arcadeColors} from '../../arcade-palette.js';
import {quadrilateral} from '../terrain-mesh.js';
import {line,label,diamond} from '../projection.js';
const ink=swatchCss(0x041429),paper=swatchCss(0x0a233d),snow=swatchCss(arcadeColors.wire);
const gold=swatchCss(0xffce55),water=swatchCss(0x65d9e6),mint=swatchCss(0x9be784);
const num=n=>String(n).padStart(2,'0');
function lines(c,text,x,y,limit,w){
 let row='';
 for(const part of text.split(' ')){
  if(row&&row.length+part.length+1>limit){
   label(c,row,x,y,21,snow,w);row='';y+=27;
  }
  row+=(row?' ':'')+part;
 }
 if(row)label(c,row,x,y,21,snow,w);
}
export function chartSurface(data,model){
 const [west,,north,east,,south]=data.bounds,W=912,H=666;
 const scale=Math.min(562/(east-west),472/(south-north));
 const point=(x,z)=>[308+(x-(west+east)/2)*scale,326+(z-(north+south)/2)*scale];
 const positions=data.slots.map(row=>{
  const [x,,z]=row.entry,[x1,,z1,x2,,z2]=row.extent;
  const [left,top]=point(x1,z1),[right,bottom]=point(x2,z2);
  const path=model.atlas.table[row.level-1].path.map(p=>point(p.x,p.z));
  return {row,mark:point(x,z),path,box:[left,top,right-left,bottom-top],firm:row.status==='confirmed'};
 });
 const park=data.park.polygonXZ.map(([x,z])=>point(x,z)),tags=[];
 function paint(c,v,w,h){
  c.save();c.scale(w/W,h/H);
  const rect=(x,y,w,h,t)=>{c.fillStyle=t;c.fillRect(x,y,w,h);};
  rect(0,0,W,H,ink);rect(0,0,W,75,paper);rect(0,75,W,3,water);
  rect(615,78,297,500,paper);rect(0,578,W,88,paper);
  label(c,'Rat Race atlas',21,39,34,snow,325);
  label(c,data.counts.confirmed+' confirmed',375,40,25,mint,222);
  label(c,data.counts.candidate+' tentative',W-20,40,25,gold,268,'right');
  const selected=positions.find(a=>a.row.level===v.selected);
  const row=selected.row;
  for(const p of positions){
   const tone=p.firm?mint:gold;
   c.globalAlpha=p.firm?.15:.07;rect(...p.box,tone);
   c.globalAlpha=p.firm?.92:.7;c.strokeStyle=tone;
   c.setLineDash(p.firm?[]:[2,4]);c.lineWidth=1.6;c.strokeRect(...p.box);
   c.setLineDash([]);c.globalAlpha=p.firm?.72:.4;
   line(c,p.path,null,p.row.level===87?water:tone,p.row.level===87?2:1);
  }
  c.globalAlpha=1;c.strokeStyle=snow;c.lineWidth=2.5;
  c.setLineDash(selected.firm?[]:[3,4]);c.strokeRect(...selected.box);
  c.setLineDash([5,4]);line(c,[...park,park[0]],null,water,2);
  c.setLineDash([]);
  for(const p of positions)diamond(c,...p.mark,p.firm?4:2.7,p.firm?mint:gold,null);
  tags.length=0;
  const order=[selected,...positions.filter(p=>p.firm&&p!==selected),...positions.filter(p=>!p.firm&&p!==selected)];
  for(const p of order){
   const [x,y]=p.mark,focus=p===selected,tone=focus?snow:p.firm?mint:gold;
   // Show all proposed numbers on the selected slot and a legible sample
   // nearby. The Levels keys always reach dense or occluded locations.
   const name=p.firm?num(p.row.level):p.row.candidates.map(num).join(' ');
   const width=12+name.length*10,height=25;
   const spots=[[0,-21],[0,21],[width/2+10,0],[-width/2-10,0]];
   if(focus||p.firm)spots.push([0,46],[0,-46],[width/2+24,26],[-width/2-24,26]);
   const ok=([a,b])=>a>width/2+7&&a<608-width/2&&b>94&&b<556&&
    !tags.some(t=>Math.abs(t.a-a)<(t.width+width)/2+6&&Math.abs(t.b-b)<height+5);
   const position=spots.map(([dx,dy])=>[x+dx,y+dy]).find(ok);
   if(!position)continue;
   const [a,b]=position;tags.push({a,b,width,level:p.row.level});
   line(c,[[x,y],[a,b]],null,tone,1);
   rect(a-width/2,b-height/2,width,height,ink);
   c.strokeStyle=tone;c.lineWidth=1.4;c.setLineDash(p.firm?[]:[2,3]);
   c.strokeRect(a-width/2,b-height/2,width,height);c.setLineDash([]);
   label(c,name,a,b+1,18,tone,width-6,'center');
  }
  diamond(c,...selected.mark,7,snow,ink,2);
  const x=631,side=W-x-15;
  label(c,'SLOT '+num(row.slot),x,108,21,water,side);
  label(c,row.label,x,147,25,snow,side);
  label(c,selected.firm?'Confirmed link':'Possible levels',x,194,21,selected.firm?mint:gold,side);
  label(c,row.candidates.map(num).join('  '),x,228,25,selected.firm?mint:gold,side);
  lines(c,row.reason,x,274,21,side);
  label(c,'Rat Race Land',x,413,22,water,side);
  label(c,'Proposed only',x,441,20,gold,side);
  lines(c,data.park.conflicts.join(' '),x,472,23,side);
  label(c,data.counts.slots+' slots   ·   '+data.counts.throughContacts+' road contacts   ·   Positions can change',18,605,23,snow,W-36);
  label(c,'Use to focus   ·   Tap a number   ·   Map for all levels or Back',18,641,22,water,W-36);
  c.restore();
 }
 function picked(u,v){
  const x=u*W,y=v*H;
  const tag=tags.find(t=>Math.abs(x-t.a)<=t.width/2+2&&Math.abs(y-t.b)<=15);
  if(tag)return tag.level;
  let item=null,d=15;
  for(const p of positions){
   const h=Math.hypot(x-p.mark[0],y-p.mark[1]);
   if(h<d){d=h;item=p.row.level;}
  }
  return item;
 }
 return {paint,picked};
}

// A top-down detail of the surveyed gallery and proposed exterior. Both the
// unbuilt boundary and the outbound trace use the same map transform.
export function approachSurface(data,park,model){
 const W=912,H=666,edge=data.park.polygonXZ;
 const gallery=model.courses[0].plates.filter(p=>p.id.startsWith('rat-001-gallery-'));
 const [x1,,z1,x2,,z2]=park.extent,[gx,,gz]=park.route[0];
 const width=Math.max(gx,x2)-Math.min(gx,x1),depth=Math.max(gz,z2)-Math.min(gz,z1);
 const scale=Math.min(465/width,322/depth);
 const point=(x,z)=>[311+(x-(x1+x2)/2)*scale,323+(z-(z1+gz)/2)*scale];
 const path=park.trace.map(([,x,,z])=>point(x,z));
 const outline=edge.map(([x,z])=>point(x,z)),walk=data.park.approach.walk;
 function paint(c,v,w,h){
  c.save();c.scale(w/W,h/H);
  const rect=(x,y,w,h,t)=>{c.fillStyle=t;c.fillRect(x,y,w,h);};
  rect(0,0,W,H,ink);rect(0,0,W,75,paper);rect(0,75,W,3,water);
  rect(615,78,297,500,paper);rect(0,578,W,88,paper);
  label(c,'Rat Race Land',21,39,34,snow,367);
  label(c,'Exterior proposal',W-21,39,30,gold,451,'right');
  c.save();c.beginPath();c.rect(0,78,615,500);c.clip();
  c.setLineDash([9,8]);line(c,[...outline,outline[0]],null,water,4);c.setLineDash([]);
  for(const p of [...gallery,...park.plates]){
   const corners=quadrilateral(p).map(([x,,z])=>point(x,z));
   line(c,corners,swatchCss(p.color),ink,1.5);
  }
  line(c,path,null,ink,10);line(c,path,null,gold,5);
  const from=point(gx,gz),end=path.at(-1);
  diamond(c,...from,11,mint);diamond(c,...end,11,snow);
  label(c,'Terrace',end[0]+6,end[1]+67,23,snow,137,'center');
  rect(from[0]-183,from[1]-18,164,41,ink);
  label(c,'Gallery',from[0]-29,from[1]+4,23,mint,144,'right');
  c.restore();
  const x=632,b=261;
  label(c,'Site undecided',x,116,25,gold,b);
  label(c,'Dashed boundary',x,162,22,water,b);
  lines(c,'The path stops outside the proposed park.',x,208,21,b);
  label(c,park.plates.length+' exterior pieces',x,314,23,snow,b);
  label(c,'Site conflicts',x,375,23,water,b);
  lines(c,data.park.conflicts.join(' '),x,418,22,b);
  label(c,'Walk test   ·   '+walk.there+' ticks out   ·   '+walk.back+' back   ·   '+walk.hz+' Hz',18,605,23,snow,W-36);
  label(c,'Use to inspect from the gallery   ·   Map for levels or Back',18,641,22,water,W-36);
  c.restore();
 }
 return {paint,picked:()=>null};
}
