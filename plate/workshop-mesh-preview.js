import {locusText} from './locus-canvas.js';
import {meshExtents} from './editor-mesh.js';

// Display only. The command board remains the sole input surface.
export function meshPreview(document,{vertices,faces},plane){
  const [horizontal,vertical,label]=[[0,2,'X / Z'],[0,1,'X / height'],[2,1,'Z / height']][plane];
  const bounds=meshExtents(vertices);
  const center=i=>(bounds[i*2]+bounds[i*2+1])/2;
  const span=i=>bounds[i*2+1]-bounds[i*2];
  const step=2**Math.max(0,Math.ceil(Math.log2(Math.max(1,span(horizontal)/18,span(vertical)/9))));
  const caption=label+' · grid '+step;
  const canvas=document.createElement('canvas');
  const c=canvas.getContext?.('2d');
  if(!c)return {caption};
  canvas.width=400;canvas.height=220;
  canvas.style.cssText='display:block;max-width:100%;height:auto';
  canvas.setAttribute('aria-label','Mesh preview · '+caption);
  const unit=20/step,x0=200-center(horizontal)*unit,y0=110+center(vertical)*unit;
  const at=v=>[x0+unit*v[horizontal],y0-unit*v[vertical]];
  c.fillStyle='#172531';c.fillRect(0,0,400,220);
  c.strokeStyle='#314956';c.beginPath();
  for(let x=x0%20;x<400;x+=20){c.moveTo(x,0);c.lineTo(x,220);}
  for(let y=y0%20;y<220;y+=20){c.moveTo(0,y);c.lineTo(400,y);}
  c.stroke();
  c.strokeStyle='#78c5b8';c.fillStyle='rgba(92,192,177,.18)';
  for(const [a,b,d] of faces){
    c.beginPath();c.moveTo(...at(vertices[a]));c.lineTo(...at(vertices[b]));c.lineTo(...at(vertices[d]));
    c.closePath();c.fill();c.stroke();
  }
  c.fillStyle='#ffd990';c.font='12px monospace';
  for(const [i,v] of vertices.entries()){
    const [x,y]=at(v);
    c.fillRect(x-2,y-2,5,5);
    if(vertices.length<=24)locusText.fill(c,String(i),x+4,y-4);
  }
  return {caption,content:canvas};
}
