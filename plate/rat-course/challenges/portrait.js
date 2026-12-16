// A small low-polygon portrait in the cabinet feed, facing the viewer.
// The same portrait appears on the projected map and the entered minimap.
import {swatchCss} from '../../arcade-palette.js';
import {profile} from './specimens.js';
import {paints} from '../block.js';
const colors=Object.fromEntries(Object.entries(paints).map(([k,v])=>[k,swatchCss(v)]));
const panels=['amber','jade','lilac','sky','coral','cream','ice','moss','rose','steel'];
const tints={
 fox:'ice',flamefox:'coral',dust:'sand',shadow:'plum',wood:'oak',sky:'ice',spots:'sand',camera:'steel',
 giant:'stone',crystal:'glass',slime:'leaf',clock:'cream',nuke:'olive',cheese:'sun',meat:'brick',farm:'leaf',
 horn:'lilac',cotton:'snow',rice:'snow',sick:'jade',blackout:'shadow',midnight:'navy',skull:'cream',
 storm:'slate',fire:'amber',flame:'coral',bat:'violet',cloud:'snow',fear:'rose',glide:'sky',tech:'jade'
};
const tau=2*Math.PI;
const point=(i,n,r,offset=0)=>[Math.sin(tau*i/n+offset)*r,-Math.cos(tau*i/n+offset)*r];
const ring=(n,r,a)=>Array.from({length:n},(_,i)=>point(i,n,r,a));
function shape(c,pts,color,stroke){
 c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.closePath();
 if(color){c.fillStyle=colors[color];c.fill();}
 if(stroke){c.strokeStyle=colors[stroke];c.lineWidth=1.2;c.stroke();}
}
export function portrait(c,v,x,y,r){
 const d=profile(v.number);
 if(!d)return;
 c.save();c.translate(x,y);c.scale(r/16,r/16);
 const t=v.frame/120,k=d.kind,base=tints[k]??panels[d.id%panels.length];
 const rim=v.suppressed?'stone':'snow';
 const tilt=k==='clock'?0:t*.44;
 if(k==='crazy'||k==='shred'){
  const n=k==='crazy'?20:12;
  shape(c,Array.from({length:n*2},(_,i)=>point(i,n*2,i%2?10:21,tilt)),k==='crazy'?'amber':'steel',rim);
 }
 if(k==='fox'||k==='flamefox'){
  for(let j=-1;j<=1;j++){
   const a=1.23+j*.45+Math.sin(t*3)*.08;
   shape(c,[point(0,1,6,a-.33),point(0,1,16,a-.14),point(0,1,23,a+.18),point(0,1,14,a+.14)],
    k==='fox'?'ice':j===0?'amber':'coral',rim);
  }
 }
 if(k==='antenna'||k==='horn'||k==='narwhal')shape(c,[[-4,-8],[3,-22],[4,-8]],'cream',rim);
 if(v.gliding)for(const u of [-1,1])shape(c,[[u*6,3],[u*23,-9],[u*19,3],[u*11,7]],'sky',rim);
 const outline=ring(10,k==='giant'?16:13.5,tilt);
 shape(c,outline,base,rim);
 shape(c,[outline[0],outline[1],outline[2],[0,0],outline[9]],k==='blackout'?'slate':'cream');
 shape(c,[outline[3],outline[4],outline[5],outline[6],outline[7],[0,2]],'basalt');
 if(['skull','spots','cheese','clock'].includes(k)){
  const phase=k==='clock'?Math.floor(t/2)%4:0;
  for(const u of [-1,1]){
   shape(c,ring(5,2.6).map(([x,y])=>[x+4.5*u,y-2]),phase===1?'ice':'navy');
   if(k==='clock'&&phase!==1)shape(c,[[u*3,-9],[u*(phase===2?13:10),phase===2?6:-15],[u*11,-5]],phase===3?'amber':'brick');
  }
  if(k==='clock'&&phase===1)shape(c,ring(4,4).map(([x,y])=>[x,y+4]),'lilac');
 }else if(k==='camera'||k==='tech'){
  shape(c,[[-8,-5],[8,-5],[8,6],[-8,6]],'navy','steel');
  shape(c,ring(8,4.4),'tide','snow');shape(c,ring(5,1.8),'ice');
 }else if(k==='dust'){
  for(const u of [-1,1])shape(c,[[-7*u,-6],[7*u,4],[7*u,6],[-7*u,-4]],'cream');
 }else if(k==='rainbow'||k==='swirl'){
  for(let i=-2;i<=2;i++)shape(c,[[-10,i*3-1],[0,i*3-3],[10,i*3],[0,i*3+1]],['rose','amber','leaf','sky','lilac'][i+2]);
 }else if(k==='neon'||k==='fire'||k==='shield'||k==='cannon'||k==='mystic'){
  shape(c,ring(14,17).map(([x,y])=>[x,y*.27-x*.13]),null,k==='fire'?'amber':'spray');
 }
 if(v.shield||v.suppressed)shape(c,ring(14,18),null,v.shield?'spray':'rose');
 c.restore();
}
