// U.S. Census Bureau, TIGER/Line 2025. MAX LA overview, release 4dbef66b0da4.
import {locusText} from './locus-canvas.js';
import {atlas} from './la-geography.js';

// The authoring scale is separate from the LA projection. Both camera scales
// below consume the same north-up Census geometry. No plate positions change.
const ocean='#041429',county='#103451',land='#0a233d',city='#15445a';
const fast='#fecc76',road='#65d9e6';
export const cityView=Object.freeze({x:-11360,y:2600});
export function viewport(w,h,x,y,s){
  return {w,h,x,y,s,left:x-w/(2*s),top:y-h/(2*s),right:x+w/(2*s),bottom:y+h/(2*s),
    X:v=>(v-x)*s+w/2,Y:v=>(v-y)*s+h/2};
}
function shape(c,v,rings,fill,stroke,width){
  c.beginPath();
  for(const points of rings){
    c.moveTo(v.X(points[0][0]),v.Y(points[0][1]));
    for(let j=1;j<points.length;j++)c.lineTo(v.X(points[j][0]),v.Y(points[j][1]));
    if(fill)c.closePath();
  }
  if(fill){c.fillStyle=fill;c.fill('evenodd');}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function base(c,v,tiny=false){
  c.fillStyle=ocean;c.fillRect(0,0,v.w,v.h);
  shape(c,v,atlas.coast,land);
  shape(c,v,atlas.county,county,'#3c718d',tiny?.4:1);
  shape(c,v,atlas.city,city,'#53aeac',tiny?.45:1.3);
  if(tiny)return;
  const step=v.s<.03?10000:250;
  c.beginPath();
  for(let x=Math.floor(v.left/step)*step;x<v.right;x+=step){c.moveTo(v.X(x),0);c.lineTo(v.X(x),v.h);}
  for(let y=Math.floor(v.top/step)*step;y<v.bottom;y+=step){c.moveTo(0,v.Y(y));c.lineTo(v.w,v.Y(y));}
  c.lineWidth=.6;c.strokeStyle='#78c2e722';c.stroke();
}
function label(c,name,x,y,color,size=11,bold=false,angle=0){
  c.save();c.translate(x,y);c.rotate(angle);c.font=(bold?'bold ':'')+size+'px "Locus Text"';
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=3.5;
  c.fillStyle=color;locusText.fill(c,name,0,0);c.restore();
}
export function overview(c,v,tiny=false){
  c.save();base(c,v,tiny);c.lineJoin=c.lineCap='round';
  shape(c,v,atlas.major[1],null,tiny?'#44c9da':'#53cdd5ae',tiny?.38:1);
  shape(c,v,atlas.major[0],null,'#071d36',tiny?1.4:3);
  shape(c,v,atlas.major[0],null,fast,tiny?.72:1.55);
  if(!tiny){
    const placed=[];
    for(const [priority,name,x,y] of atlas.labels){
      const X=v.X(x),Y=v.Y(y),r=name.length*(priority===0?5:3.5)+8;
      if(X<r||X>v.w-r||Y<18||Y>v.h-18||placed.some(([a,b,d])=>Math.abs(X-a)<r+d&&Math.abs(Y-b)<24))continue;
      placed.push([X,Y,r]);
      label(c,name,X,Y,priority===0?'#e3fff1':'#cff5ff',priority===0?16:11,true);
    }
  }
  c.restore();
}
export function drawLAPreview(ctx,width,height){
  const v=viewport(width,height,cityView.x,cityView.y,Math.min(width/72000,height/69000));
  overview(ctx,v,width<160);
}

// Preserve the expanded cabinet's north-up overview independently of any
// local motion. A relative sample has no street coordinates to mark here.
export function mountLAOverview(T,stage,own,doc,station){
  const canvas=doc.createElement('canvas');
  canvas.width=1024;canvas.height=512;
  const c=canvas.getContext('2d',{alpha:false});
  c.scale(2,2);
  overview(c,viewport(512,256,cityView.x,cityView.y,Math.min(512/86500,256/73500)));
  const screen=own(new T.CanvasTexture(canvas));
  screen.magFilter=T.NearestFilter;
  const geometry=own(new T.PlaneGeometry(376,188,4,2));
  const panel=new T.Mesh(geometry,own(new T.MeshBasicMaterial({map:screen})));
  panel.userData.cabinetScreen=true;
  panel.position.set(station.x,94-station.y,station.z-140);
  stage.add(panel);
}
