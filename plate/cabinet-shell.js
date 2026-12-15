// The glass envelopes, screen and selection target are independent. This is
// the solid enamel and trim inside them, shared by both world renderers.
import {arcadeColors,courtyardFinish,tesseractLook,originalCourtyard} from './arcade-palette.js';
import {CABINET_DETAIL_METRES} from './object-lod.js';
export const cabinetScreenAspect=1408/1029;
export function cabinetScreenFrame(device) {
  const small=device.kind==='handheld',width=small?29:37;
  return {x:device.x+device.normalX*12.22,y:-device.y+(small?49:75),z:device.z+device.normalZ*12.22,
    rightX:device.normalZ,rightZ:-device.normalX,width,height:width/cabinetScreenAspect};
}

// The cabinet owns the pane. Test the full oriented rectangle against each
// camera plane before asking for live pixels. A cut edge stays drawable.
export function createCabinetScreenView(T) {
  const projection=new T.Matrix4(),frustum=new T.Frustum();
  return {
    update(camera) {
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
    },
    intersects(frame) {
      for(const {normal,constant} of frustum.planes) {
        const center=normal.x*frame.x+normal.y*frame.y+normal.z*frame.z+constant;
        const span=Math.abs(normal.x*frame.rightX+normal.z*frame.rightZ)*frame.width/2+
          Math.abs(normal.y)*frame.height/2;
        if(center+span<0)return false;
      }
      return true;
    }
  };
}
const pedestal=[[0,14,0,12,28,12],[0,49,0,56,43,24]];
const upright=[[0,21,0,43,42,35],[0,46,4,54,8,37],[0,75,0,48,50,24]];
export const cabinetGlass=small=>small?pedestal:upright;

export const cabinetDetails=[['auto','Automatic by distance'],['high','Detailed cabinet'],['low','Original cabinet']];
const detailKey='max.world.cabinet-detail.v1';
let detailMode='auto';
try {
  const saved=globalThis.localStorage?.getItem(detailKey);
  if(cabinetDetails.some(([key])=>key===saved))detailMode=saved;
} catch {}
export const cabinetDetail=()=>detailMode;
export function setCabinetDetail(mode) {
  if(!cabinetDetails.some(([key])=>key===mode))return false;
  detailMode=mode;
  try{globalThis.localStorage?.setItem(detailKey,mode);}catch{}
  return true;
}

function enclosure(T,small,colorset,detailed,glazed) {
  const positions=[], colors=[], indices=[], swatches=new Map();
  const {shadow,dark,enamel,edge,shine,accent}=colorset;
  function quad(a,b,c,d,color) {
    if(!swatches.has(color))swatches.set(color,new T.Color(color));
    const {r,g,b:blue}=swatches.get(color),start=positions.length/3;
    for(const vertex of [a,b,c,d]){positions.push(...vertex);colors.push(r,g,blue);}
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function rim(y,w,d,z) {
    return [[-w/2,y,z+d/2],[w/2,y,z+d/2],[w/2,y,z-d/2],[-w/2,y,z-d/2]];
  }
  // Each station is one cross section through the body. Adjacent sections
  // fold into a bevel, a shadow under a lip, or the vertical enamel panel.
  function casing(sections,cap,windowBand=-1) {
    const rings=sections.map(([y,w,d,z])=>rim(y,w,d,z));
    const base=rings[0];quad(base[3],base[2],base[1],base[0],shadow);
    for(let j=1;j<rings.length;j++) {
      const a=rings[j-1],b=rings[j],front=sections[j][4];
      const toned=new T.Color(front);
      const side=toned.multiplyScalar(.80).getHex(),back=toned.multiplyScalar(.78).getHex();
      for(let i=0;i<4;i++) {
        const n=(i+1)%4,ink=i===0?front:i===2?back:side;
        if(glazed && j===windowBand){
          // Keep the corner posts. The existing outer envelope now supplies
          // the only broad pane between them, including from the rear aisle.
          const along=(row,t)=>row[i].map((v,k)=>v+(row[n][k]-v)*t);
          quad(a[i],along(a,.07),along(b,.07),b[i],ink);
          quad(along(a,.93),a[n],b[n],along(b,.93),ink);
        }else quad(a[i],a[n],b[n],b[i],ink);
      }
    }
    quad(...rings.at(-1),cap);
  }
  function faceRect(x,y,z,w,h,back=false) {
    const dx=(back?-1:1)*w/2;
    return [[x-dx,y-h/2,z],[x+dx,y-h/2,z],[x+dx,y+h/2,z],[x-dx,y+h/2,z]];
  }
  function panel(x,y,z,w,h,color,back=false) {quad(...faceRect(x,y,z,w,h,back),color);}
  // Build the control collars and caps into the same indexed draw as the enamel.
  function roundControl(x,z,sections,cap){
    let previous;
    for(const [y,r,color] of sections){
      const ring=Array.from({length:8},(_,i)=>{
        const angle=-i*Math.PI/4;
        return [x+r*Math.cos(angle),y,z+r*Math.sin(angle)];
      });
      if(previous)for(let i=0;i<8;i++){
        const j=(i+1)%8;quad(previous[i],previous[j],ring[j],ring[i],i<4?color:dark);
      }
      previous=ring;
    }
    for(let i=1;i<7;i+=2)quad(previous[0],previous[i],previous[i+1],previous[i+2],cap);
  }
  // Front-facing bands around an open hole. The innermost edge retreats to
  // the glass, leaving every point of the live video rectangle unobstructed.
  function bezel(x,y,rings,back=false) {
    let previous;
    for(const [w,h,z,tones] of rings) {
      const current=faceRect(x,y,z,w,h,back);
      if(previous)for(let i=0;i<4;i++){const n=(i+1)%4;quad(previous[i],previous[n],current[n],current[i],tones[i]);}
      previous=current;
    }
  }
  const width=small?56:48,screen=small?29:37,cy=small?49:75,top=small?69.5:99;
  const sh=screen/cabinetScreenAspect;
  // Both enamel profiles sit at the glass envelope's local floor, even
  // when the cabinet is unselected and the focus pad is hidden.
  if(!detailed) {
    if(small)casing([[0,10,10,0],[29,10,10,0,dark]],dark);
    else {
      casing([[0,39,30,0],[42,41,31,0,enamel]],dark);
      casing([[42,51,34,4],[49.5,51,34,4,edge]],enamel);
    }
    casing([[small?28:49,width-2,22,0],[top,width-2,22,0,enamel]],edge);
    panel(0,top-3,11.1,width-6,2,accent);
  } else {
    if(small) {
      casing([[0,12,11,0],[3,12,11,0,edge],[4,9,9,0,dark],[28,9,9,0,enamel]],dark);
    } else {
      casing([[0,39,30,0],[5,41,32,0,dark],[7,38,29,0,edge],[39,40,30,0,enamel],
        [42,41,31,0,dark]],shadow,3);
      // The original projecting control shelf gets a rolled nose and two
      // inset stations. The switches sit below the monitor's bottom edge.
      casing([[42,48,30,3],[44,52,34,4,dark],[47.5,52,35,4,enamel],[49.5,49,32,4,edge]],enamel);
      panel(0,46.5,21.55,46,.65,shine);
      roundControl(-12,16,[[49.5,3.6],[50.4,3.3,shadow],[50.7,1.0,edge],
        [53.9,.9,dark],[54.6,2.1,edge],[56.1,2.4,accent],[57.2,1.6,accent]],shine);
      for(const [x,z,color] of [[7,17.1,accent],[13,15.8,shine]]){
        roundControl(x,z,[[49.5,2.8],[50.2,2.8,shadow],[50.45,2.1,edge],
          [51.45,2.05,color],[51.75,1.65,color]],color);
      }
      bezel(0,24,[[31,20,15.62],[29,18,16.15,[edge,dark,dark,enamel]],
        [27,16,15.7,[dark,shadow,shadow,dark]]]);
      if(originalCourtyard && glazed){
        // Give the glass a real recess. A blue plane pressed against
        // orange or yellow glass used to leave a large brown rectangle.
        bezel(0,24,[[27,16,15.7],[19,10,11,[shine,accent,dark,enamel]]]);
        panel(0,24,11,19,10,accent);
      }else panel(0,24,15.72,27,16,tesseractLook?shadow:0x2b434b);
      panel(0,17.3,16.18,24,.8,accent);
    }
    casing([[small?28:49,width-5,19,0],[small?30:52,width-2,22,0,edge],
      [top-3,width-2,22,0,enamel],[top-1,width-3,21,0,edge],
      [top,width-5,19,0,dark]],enamel,2);
    const innerW=screen+.4,innerH=sh+.4,backZ=12.10;
    const frame=[[screen+5,sh+5,11.02],[screen+3,sh+3,13.5,[edge,enamel,shine,edge]],
      [innerW,innerH,12.26,[tesseractLook?edge:0x48616b,tesseractLook?enamel:0x344c55,shadow,dark]]];
    // Close the short return to the backing inside the glazed case. At a
    // steep angle the open seam showed the court ring above the video.
    if(glazed)frame.push([innerW,innerH,backZ,[shadow,shadow,shadow,shadow]]);
    bezel(0,cy,frame);
    panel(0,cy,backZ,innerW,innerH,tesseractLook?shadow:0x101820);
    panel(0,top-2.8,11.15,width-6,2.0,accent);
    if(tesseractLook){
      // A narrow spectrum label follows the physical marquee, including its
      // coarse capture. Gameplay footage always has the full screen rectangle.
      const lamps=[arcadeColors.red,arcadeColors.orange,arcadeColors.yellow,
        arcadeColors.green,arcadeColors.cyan,arcadeColors.blue,arcadeColors.purple];
      const cell=(width-8)/lamps.length;
      for(const [i,ink] of lamps.entries())
        panel((i-3)*cell,top-2.8,11.19,cell-.35,.78,courtyardFinish(ink).accent);
    }
    panel(0,top-4.55,11.08,width-8,.6,shadow);
    // Rear service panel has a raised cover with a shadowed return. Its three
    // short ventilation slots read from the reverse aisle as well as up close.
    const rearY=small?48:75,rearW=small?36:30;
    bezel(0,rearY,[[rearW,24,-11.04],[rearW-2,22,-11.75,[dark,edge,edge,dark]]],true);
    panel(0,rearY,-11.76,rearW-2,22,dark,true);
    for(let i=0;i<3;i++) {
      panel(0,rearY+i*3-1,-11.81,rearW*.62-i,1.2,shadow,true);
      panel(0,rearY+i*3-1.75,-11.82,rearW*.62-i,.3,edge,true);
    }
    if(small) {
      panel(0,30.6,11.12,40,1.4,accent);
      panel(-21,49,11.12,7,2.1,edge);panel(-21,49,11.15,2.1,7,edge);
      panel(20,47.7,11.12,2.4,2.4,accent);panel(23.5,50.2,11.12,2.4,2.4,shine);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return geometry;
}

export function cabinetBodies(T,own) {
  const shapes=new Map(), finish=own(new T.MeshBasicMaterial({vertexColors:true}));
  return (device,detailed=true,paint=null,glazed=false)=>{
    const small=device.kind==='handheld',key=[small,device.color,detailed,Boolean(paint),glazed].join(':');
    if(!shapes.has(key)) shapes.set(key,own(enclosure(T,small,paint??courtyardFinish(device.color),detailed,glazed)));
    return new T.Mesh(shapes.get(key),finish);
  };
}

export function mountCabinetBody(group,device,make,shell=[]) {
  group.cabinetLod={key:'cabinet/'+(device.id??[device.x,device.y,device.z].join(',')),
    label:device.name??device.id??'Cabinet',defaultMetres:device.lodMetres??CABINET_DETAIL_METRES};
  const glazed=tesseractLook && shell.length>0;
  const high=make(device,true,null,glazed),low=make(device,false);
  group.add(high,low);
  low.visible=false;
  high.userData.renderLodVariant='detailed';low.userData.renderLodVariant='simple';
  group.cabinetLod.visitSurvey=(limit,read)=>{
    if(!group.visible)return;
    const detailed=limit>96 && detailMode!=='low';
    for(const part of group.children){
      // Only the two enclosures and their glazing have visibility controlled
      // by the forward lens. Respect the ordinary visibility of every other part.
      if(part===high || (glazed && shell.includes(part))){
        if(!detailed)continue;
      }else if(part===low){
        if(detailed)continue;
      }else if(!part.visible)continue;
      read(part);
      for(const child of part.children)child.traverseVisible(read);
    }
  };
  const close=(body,range)=>body && Math.hypot(device.x-body.x,device.y-body.y,device.z-(body.z??0))<=range;
  return (body,range,secondary,authored=false)=>{
    high.visible=authored || detailMode==='high' || (detailMode==='auto' && Boolean(close(body,range)||close(secondary,range)));
    low.visible=!high.visible;
    group.userData.renderLodVariant=high.visible?'detailed':'simple';
    if(glazed)for(const part of shell)part.visible=high.visible;
  };
}
