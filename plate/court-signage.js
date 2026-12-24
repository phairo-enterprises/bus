import {installerService,offersInstallers} from './max-installer-cabinet.js';
import {locusText} from './locus-canvas.js';
import {arcadeColors,courtyardFinish,mixSwatches,swatchCss} from './arcade-palette.js';

import {getArcadeLook} from './arcade-look.js';

const vanilla=getArcadeLook()==='vanilla';
// The title projects the sixteen corners through W = ±1 at distance two.
// The idle glass carries that same wire lattice behind its station symbol.
function glassLattice(ctx,finish){
  const points=Array.from({length:16},(_,i)=>{
    const x=i&1?1:-1,y=i&2?1:-1,z=i&4?1:-1,k=i&8?1:1/3;
    return [96+68*k*(x+.34*z),64+45*k*(y-.3*z)];
  });
  ctx.fillStyle=swatchCss(finish.accent)+'24';
  ctx.beginPath();
  for(const [i,j] of [8,9,11,10].entries()){
    const [x,y]=points[j];if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  ctx.closePath();ctx.fill();
  ctx.strokeStyle=swatchCss(arcadeColors.wire)+'50';ctx.lineWidth=1;
  ctx.beginPath();
  for(let i=0;i<16;i++)for(const axis of [1,2,4,8]){
    if(i&axis)continue;
    ctx.moveTo(...points[i]);ctx.lineTo(...points[i|axis]);
  }
  ctx.stroke();
}

// An idle display identifies a station at the near field's coarse resolution.
// A supplied video feed takes precedence over every idle display.
export function cabinetArtwork(T,doc,device,own) {
  const bitmap=doc.createElement('canvas');
  bitmap.width=device.connectScreen?864:216; bitmap.height=device.connectScreen?576:144;
  const c=bitmap.getContext('2d');
  c.scale(bitmap.width/192,bitmap.height/128);
  const slot=device.slot??(device.kind==='handheld'?10:9);
  const finish=courtyardFinish(device.color),ink=swatchCss(mixSwatches(finish.accent,arcadeColors.wire,.22));
  c.fillStyle=swatchCss(finish.shadow); c.fillRect(0,0,192,128);
  if(!vanilla)glassLattice(c,finish);
  c.fillStyle=ink;
  c.strokeStyle=ink; c.lineWidth=10; c.lineJoin='round'; c.lineCap='round';
  const line=points=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();};
  const polygon=points=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();};
  function ring(x,y,r){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();}
  if(device.id==='arrival-void' && device.blank){
    c.fillStyle=swatchCss(finish.shadow);c.fillRect(0,0,192,128);
  } else if(device.id?.startsWith('arrival-') && device.badge){
    c.fillStyle=swatchCss(finish.shadow);c.fillRect(0,0,192,128);
    c.fillStyle=ink;c.fillRect(10,10,172,6);c.fillRect(10,112,172,6);
    c.textAlign='center';c.textBaseline='middle';c.font='32px "Locus Text"';
    locusText.reading.fill(c,device.badge,96,48,173);
    c.font='19px "Locus Text"';
    locusText.reading.fill(c,device.view==='hall'||device.view==='park'?'PROPOSAL':device.view==='main'?'LIVE MAP':'RAT RACE',96,86,172);
  } else if(device.id==='la-cabinet') {
    device.drawLAPreview(c,192,128);
  } else if(device.id==='hollow-soul') {
    c.font='bold 69px monospace';c.textAlign='center';locusText.fill(c,'HS',96,87);
  } else if(slot===0) {
    polygon([[96,13],[108,49],[147,62],[108,76],[96,112],[82,77],[44,62],[83,48]]);
  } else if(slot===1) {
    line([[47,92],[88,64],[47,36]]);line([[94,92],[135,64],[94,36]]);
  } else if(slot===2) {
    line([[58,100],[58,30]]);
    for(let y=0;y<3;y++)for(let x=0;x<5;x++)if((x+y)%2===0)c.fillRect(62+x*15,27+y*15,15,15);
  } else if(slot===3) {
    c.fillRect(83,25,24,76);c.fillRect(57,51,76,24);
  } else if(slot===4 || slot===6) {
    ring(96,63,25);line(slot===4?[[47,90],[145,35]]:[[47,38],[145,88]]);
  } else if(slot===5 || slot===7) {
    line([[50,94],[85,43],[108,76],[130,54],[144,87]]);
    if(slot===7)c.fillRect(128,24,12,12);
  } else if(slot===8) {
    line([[48,35],[135,94]]);line([[48,94],[135,35]]);
  } else {
    c.strokeRect(55,27,70,66);c.strokeRect(69,40,70,66);
  }
  const texture=own(new T.CanvasTexture(bitmap));
  device.connectScreen?.(texture);
  return own(new T.MeshBasicMaterial({map:texture,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
}

// Cabinet names are navigation text. Keep them legible at the native display
// resolution while the cabinet itself obeys the world's near/middle/far passes.
export function courtLabels(T,canvas) {
  const doc=canvas.ownerDocument, root=doc.createElement('div');
  root.setAttribute('aria-hidden','true');
  root.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden';
  canvas.after(root);
  const pin=new T.Vector3(), ray=new T.Ray(), box=new T.Box3(), hit=new T.Vector3();
  // Start the existing keyboard face before hidden names become visible.
  // Keep entrance and fallback behavior independent of the font request.
  doc.fonts?.load?.('12px "Locus Bitmap"')?.catch(()=>{});
  const labels=new Map();
  let sizes=new WeakMap();
  // A late display face can reflow a multi-line name at the same width.
  const resetSizes=()=>{sizes=new WeakMap();};
  doc.fonts?.addEventListener?.('loadingdone',resetSizes);
  function labelSize(label,w) {
    const width=Math.min(w*.31,140),saved=sizes.get(label);
    if(saved?.viewport===w)return saved;
    label.style.width=width+'px';
    label.hidden=false;
    const size={viewport:w,width:label.offsetWidth,height:label.offsetHeight};
    label.hidden=true;
    sizes.set(label,size);
    return size;
  }
  function clear(){labels.clear();root.replaceChildren();}
  function build(device) {
    const label=doc.createElement('span');
    label.className='court-marquee';
    label.textContent=offersInstallers(device)?device.name+' · '+installerService.name:device.name;
    const finish=courtyardFinish(device.color);
    label.style.cssText='position:absolute;left:0;top:0;background:'+swatchCss(finish.shadow)+'ed;color:#f0f9f6;'+
      'font-size:clamp(11px,1.2vw,15px);line-height:1.18;text-align:center;padding:3px 6px;'+
      'border-radius:2px;max-width:9.8em;box-sizing:border-box;pointer-events:none;white-space:normal;';
    label.style.borderBottom='2px solid '+swatchCss(finish.accent);
    label.hidden=true;root.append(label);labels.set(device.id,label);
  }
  function draw(camera,state,screens,w,h,enabled,contains,opaqueBounds) {
    const hidden=!enabled;
    if (root.hidden!==hidden) root.hidden=hidden;
    if (hidden) return;
    const candidates=[],seen=[];
    for (const {group,device,width} of screens) {
      const label=labels.get(device.id);
      seen.push(label);
      // Exclude hidden and cached panorama layers. A view from behind a
      // cabinet cannot read its front marquee.
      if (!(group.layers.mask & 9) || ((camera.position.x-device.x)*device.normalX+
        (camera.position.z-device.z)*device.normalZ)<=0) continue;
      const zFace=13;
      pin.set(device.x+device.normalX*zFace,-device.y+(device.kind==='handheld'?76:105),
        device.z+device.normalZ*zFace);
      if(contains && !contains(pin))continue;
      ray.origin.copy(camera.position);
      ray.direction.copy(pin).sub(ray.origin);
      const distance=ray.direction.length();ray.direction.normalize();
      const m=camera.matrixWorld.elements;
      const cosine=-(ray.direction.x*m[8]+ray.direction.y*m[9]+ray.direction.z*m[10]);
      const depth=distance*cosine;
      // CSS labels have a fixed reading size. Release them as the actual
      // marquee leaves reading range, even if the avatar is beside it.
      if(depth<=camera.near || width*h*camera.projectionMatrix.elements[5]/(2*depth)<18)continue;
      pin.project(camera);
      if(pin.z>1)continue;
      const size=labelSize(label,w),x=(pin.x+1)*w/2,y=(1-pin.y)*h/2;
      const left=x-size.width/2,right=x+size.width/2,top=y-size.height;
      if(right<=0 || left>=w || y<=0 || top>=h)continue;
      if(opaqueBounds?.some(b=>depth>b.depth && left<b.right && right>b.left && top<b.bottom && y>b.top))continue;
      const start=camera.near/cosine;
      ray.origin.addScaledVector(ray.direction,start);
      if (state.map.space.solids.some(s=>{
        // A registered cabinet may stand above another cabinet or have several bodies.
        if (s.deviceId!=null ? s.deviceId===device.id : s.x===device.x && s.z===device.z) return false;
        box.min.set(s.x-s.halfWidth,-(s.bottom??device.y),s.z-s.halfDepth);
        box.max.set(s.x+s.halfWidth,-s.top,s.z+s.halfDepth);
        return ray.intersectBox(box,hit) && hit.distanceTo(ray.origin)<distance-start;
      })) continue;
      candidates.push({label,x,y,left,right,top,
        weight:(state.nearDeviceId===device.id?-10000:0)+(state.selectedDeviceId===device.id?-1000:0)+Math.abs(pin.x)*100+distance/12});
    }
    const placed=[];
    for (const item of candidates.sort((a,b)=>a.weight-b.weight)) {
      if (placed.length>=3) break;
      if (placed.some(p=>item.left<p.right+5 && item.right>p.left-5 && item.top<p.y+4 && item.y>p.top-4)) continue;
      item.label.style.transform='translate('+Math.round(item.x)+'px,'+Math.round(item.y)+'px) translate(-50%,-100%)';
      placed.push(item);
    }
    // Hide only after placement to avoid reflow on steady frames.
    for (const label of seen) {
      const hide=!placed.some(item=>item.label===label);
      if (label.hidden!==hide) label.hidden=hide;
    }
  }
  function pick(x,y) {
    if (root.hidden) return null;
    for (const [id,label] of labels) {
      if (label.hidden) continue;
      const rect=label.getBoundingClientRect();
      if (x>=rect.left && x<=rect.right && y>=rect.top && y<=rect.bottom) return id;
    }
    return null;
  }
  return {build,draw,clear,pick,destroy(){
    doc.fonts?.removeEventListener?.('loadingdone',resetSizes);
    root.remove();
  }};
}
