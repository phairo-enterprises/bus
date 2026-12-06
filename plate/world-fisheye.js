// Map a straight camera image onto a curved display. The rectangular boundary
// stays on screen. Contours of r become rounder towards the optical center.
function radialGain(nx,ny,coverage){
  const edge=Math.max(Math.abs(nx),Math.abs(ny));
  if(!coverage || edge>=1)return 1;
  const xx=nx*nx,yy=ny*ny,radius=Math.sqrt(xx+yy-xx*yy);
  const t=(radius-1+coverage)/coverage;
  return t>0?1+.72*t*t*(1-edge):1;
}

export function fisheyePoint(x,y,width,height,coverage){
  const nx=2*x/width-1,ny=2*y/height-1;
  const gain=radialGain(nx,ny,coverage);
  return gain===1?{x,y}:{x:(1+nx*gain)*width/2,y:(1+ny*gain)*height/2};
}

export function unfisheyePoint(x,y,width,height,coverage){
  const nx=2*x/width-1,ny=2*y/height-1;
  if(radialGain(nx,ny,coverage)===1)return {x,y};
  // The radial mapping is monotone on every ray. Its inverse never leaves
  // the segment between the center and the requested screen coordinate.
  let lo=0,hi=1;
  for(let i=0;i<20;i++){
    const t=(lo+hi)/2;
    if(t*radialGain(nx*t,ny*t,coverage)<1)lo=t;
    else hi=t;
  }
  const t=(lo+hi)/2;
  return {x:(1+nx*t)*width/2,y:(1+ny*t)*height/2};
}

let filterCount=0;

// A compositor filter works on both a WebGL drawable and a 2D fallback
// without reading back the scenery, creating a second GL context, or moving
// HUD text. Only a coverage or viewport change regenerates the small table.
export function createWorldFisheye(surface){
  let coverage=0,svg,image,displacement,observer,filterId;
  let lastWidth=0,lastHeight=0,lastCoverage=0;
  const doc=surface.ownerDocument;
  function element(tag,attributes={}){
    const node=doc.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
    return node;
  }
  function refresh(){
    const width=surface.clientWidth,height=surface.clientHeight;
    if(!coverage || !width || !height || (width===lastWidth && height===lastHeight && coverage===lastCoverage))return;
    lastWidth=width;lastHeight=height;lastCoverage=coverage;
    const bitmap=doc.createElement('canvas');
    const side=129;
    bitmap.width=bitmap.height=side;
    const ctx=bitmap.getContext('2d'),pixels=ctx.createImageData(side,side);
    const offsets=new Float32Array(side*side*2);
    let reach=1;
    for(let row=0;row<side;row++)for(let col=0;col<side;col++){
      const x=(col+.5)*width/side,y=(row+.5)*height/side;
      const sample=unfisheyePoint(x,y,width,height,coverage);
      const i=(row*side+col)*2;
      offsets[i]=sample.x-x;offsets[i+1]=sample.y-y;
      reach=Math.max(reach,Math.abs(offsets[i]),Math.abs(offsets[i+1]));
    }
    for(let i=0;i<offsets.length;i+=2){
      const dx=offsets[i],dy=offsets[i+1],j=i*2;
      pixels.data[j]=Math.round(127.5+127.5*dx/reach);
      pixels.data[j+1]=Math.round(127.5+127.5*dy/reach);
      // Eight-bit channels cannot encode exactly 0.5. Composite untouched
      // source pixels over the protected center so text and edges stay sharp.
      pixels.data[j+2]=Math.max(Math.abs(dx),Math.abs(dy))<.01?255:0;
      pixels.data[j+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    image.setAttribute('width',width);image.setAttribute('height',height);
    image.setAttribute('href',bitmap.toDataURL());
    displacement.setAttribute('scale',2*reach);
    surface.style.filter='url(#'+filterId+')';
    // Turn holds and cabinet transfers present raw copies of this drawable.
    // Share the same compositor mapping with the full-size sibling surfaces.
    surface.parentElement?.style.setProperty('--world-fisheye',surface.style.filter);
  }
  function enable(){
    filterId='world-fisheye-'+(++filterCount);
    svg=element('svg',{width:0,height:0,'aria-hidden':'true'});
    svg.style.cssText='position:absolute;pointer-events:none;overflow:hidden';
    const filter=element('filter',{id:filterId,x:'0%',y:'0%',width:'100%',height:'100%',
      primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'});
    image=element('feImage',{x:0,y:0,preserveAspectRatio:'none',result:'lens'});
    displacement=element('feDisplacementMap',{in:'SourceGraphic',in2:'lens',
      xChannelSelector:'R',yChannelSelector:'G',result:'curved'});
    const mask=element('feColorMatrix',{in:'lens',type:'matrix',result:'flat',
      values:'0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0'});
    const center=element('feComposite',{in:'SourceGraphic',in2:'flat',operator:'in',result:'center'});
    const edges=element('feComposite',{in:'curved',in2:'flat',operator:'out',result:'edges'});
    // Sum disjoint premultiplied contributions. A source-over merge would
    // double-paint partially transparent pixels in the protected region.
    const blend=element('feComposite',{in:'center',in2:'edges',operator:'arithmetic',k2:1,k3:1});
    filter.append(image,displacement,mask,center,edges,blend);
    svg.append(filter);surface.after(svg);
    observer=new ResizeObserver(refresh);observer.observe(surface);
  }
  function disable(){
    observer?.disconnect();observer=null;
    svg?.remove();svg=image=displacement=null;
    surface.parentElement?.style.removeProperty('--world-fisheye');
    surface.style.filter='';lastCoverage=0;
  }
  function setCoverage(value){
    const next=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
    if(next===coverage)return;
    coverage=next;
    if(!coverage){disable();return;}
    if(!svg)enable();
    refresh();
  }
  function anchor(point){
    if(!point || !coverage)return point;
    const w=surface.clientWidth,h=surface.clientHeight;
    const center=fisheyePoint(point.x,point.y,w,h,coverage);
    const rim=fisheyePoint(point.x+point.radius,point.y,w,h,coverage);
    return {...center,radius:Math.hypot(rim.x-center.x,rim.y-center.y)};
  }
  function footprint(points){
    if(!points || !coverage)return points;
    const w=surface.clientWidth,h=surface.clientHeight;
    return points.map(([x,y])=>{
      const p=fisheyePoint(x,y,w,h,coverage);
      return [p.x,p.y];
    });
  }
  return {setCoverage,anchor,footprint,
    project:(x,y,w,h)=>fisheyePoint(x,y,w,h,coverage),
    unproject:(x,y,w,h)=>unfisheyePoint(x,y,w,h,coverage),
    speech:p=>p && coverage?fisheyePoint(p.x,p.y,1,1,coverage):p,
    destroy:()=>{if(svg){coverage=0;disable();}}};
}
