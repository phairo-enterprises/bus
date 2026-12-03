// First-octant face normals of the workshop's 12-sided column and 12 × 8
// sphere. Reflection covers the other octants. Only table generation uses
// trigonometry. Contacts and swept limits operate on the simulation lattice.
import {triangleSpan} from './editor-face-contact.js';
const profiles=new WeakMap();
const quantize=n=>BigInt(Math.round(n*2**36));
function faceTable(sphere){
  const faces=[];
  for(let band=0;band<(sphere?4:1);band++){
    const elevation=sphere?(band+.5)*Math.PI/8:0;
    for(let sector=0;sector<3;sector++){
      const angle=(sector+.5)*Math.PI/6,radial=Math.cos(elevation)/Math.cos(Math.PI/12);
      faces.push([radial*Math.cos(angle),Math.sin(elevation),radial*Math.sin(angle),
        sphere?Math.cos(Math.PI/16):1].map(quantize));
    }
  }
  if(!sphere)faces.push([0,1,0,1].map(quantize));
  return faces;
}
const faces={sphere:faceTable(true),column:faceTable(false)};

function profile(solid,scale){
  const saved=profiles.get(solid);
  if(saved?.scale===scale){
    if(solid.drifting){saved.center[0]=Math.round(solid.x*scale);saved.center[2]=Math.round(solid.z*scale);}
    return saved;
  }
  const half=[solid.halfWidth,(solid.bottom-solid.top)/2,solid.halfDepth].map(n=>BigInt(Math.round(n*scale)));
  const [x,y,z]=half,xyz=x*y*z;
  const result={scale,center:[solid.x,(solid.top+solid.bottom)/2,solid.z].map(n=>Math.round(n*scale)),
    half:half.map(Number),planes:faces[solid.shape].map(([a,b,c,k])=>[a*y*z,b*x*z,c*x*y,k*xyz])};
  profiles.set(solid,result);return result;
}

// Section through the convex solid at two known local coordinates. The
// character has the same square footprint and vertical span as on other slabs.
function spanAt(p,axis,b,db,c,dc){
  if(db>p.half[b] || dc>p.half[c])return -1;
  const first=BigInt(db),second=BigInt(dc);
  let span=BigInt(p.half[axis]);
  for(const plane of p.planes){
    const room=plane[3]-plane[b]*first-plane[c]*second;
    if(room<0n)return -1;
    if(plane[axis]){
      const limit=room/plane[axis];
      if(limit<span)span=limit;
    }
  }
  return Number(span);
}
const distance=(at,center,reach)=>Math.max(0,Math.abs(at-center)-reach);
export function workshopVerticalSpan(solid,x,z,radius,scale){
  if(solid.shape==='triangle'){
    const span=triangleSpan(solid,1,[x,0,z],[radius,0,radius],scale);
    return span&&{top:span[0],bottom:span[1]};
  }
  const p=profile(solid,scale),[cx,cy,cz]=p.center;
  const height=spanAt(p,1,0,distance(x,cx,radius),2,distance(z,cz,radius));
  return height<0?null:{top:cy-height,bottom:cy+height};
}
export function slideWorkshopShape(solid,from,to,cross,axis,feet,height,radius,scale){
  if(from===to || feet<=solid.top*scale || feet-height>=solid.bottom*scale)return to;
  if(solid.shape==='triangle'){
    const center=[0,feet-height/2,0];center[2-axis]=cross;
    const span=triangleSpan(solid,axis,center,[radius,height/2,radius],scale);
    if(!span)return to;
    if(from<=span[0]&&to>span[0])return span[0];
    if(from>=span[1]&&to<span[1])return span[1];
    return to;
  }
  const p=profile(solid,scale),other=2-axis,cy=p.center[1];
  const dy=Math.max(0,cy-feet,feet-height-cy);
  const span=spanAt(p,axis,1,dy,other,distance(cross,p.center[other],radius));
  if(span<=0)return to;
  const lo=p.center[axis]-span-radius,hi=p.center[axis]+span+radius;
  if(from<=lo && to>lo)return lo;
  if(from>=hi && to<hi)return hi;
  return to;
}

// A point on a steep side may round into a neighbouring wire millimetre on
// each axis. Within that cell, support height is monotone away from the centre.
export function workshopWireContact(solid,pose,radius,scale,half){
  const px=pose.x*scale,pz=pose.z*scale,y=pose.y*scale;
  if(solid.shape==='triangle'){
    if(y+half<solid.top*scale||y-half>solid.bottom*scale)return null;
    const xmin=Math.floor(px-half)+1,xmax=Math.ceil(px+half)-1;
    const zmin=Math.floor(pz-half)+1,zmax=Math.ceil(pz+half)-1;
    // Fast path for horizontal faces and the usual unambiguous wire cell.
    const match=(x,z)=>{const top=workshopVerticalSpan(solid,x,z,radius,scale)?.top;
      return Math.abs(y-top)<half?{x,y:top,z}:null;};
    const center=match(Math.round(px),Math.round(pz));if(center)return center;
    // Clip each row directly to centers whose body intersects the transmitted
    // height cell, then check the top contact at its ends and midpoint.
    const lo=Math.floor(y-half)+1,hi=Math.ceil(y+half)-1;
    if(lo>hi)return null;
    for(let x=xmin;x<=xmax;x++){
      // Use doubled units so a half-subpixel midpoint is exactly representable.
      const span=triangleSpan(solid,2,[2*x,lo+hi,0],[2*radius,hi-lo,2*radius],scale*2);
      if(!span)continue;
      const a=Math.max(zmin,Math.ceil(span[0]/2)),b=Math.min(zmax,Math.floor(span[1]/2));
      if(a>b)continue;
      for(const z of [a,b,Math.floor((a+b)/2)]){const hit=match(x,z);if(hit)return hit;}
    }
    return null;
  }
  if(y+half<=solid.top*scale || y-half>(solid.top+solid.bottom)*scale/2)return null;
  const check=(x,z)=>workshopVerticalSpan(solid,x,z,radius,scale)?.top??Infinity;
  const x=Math.round(px),z=Math.round(pz),top=check(x,z);
  if(Math.abs(y-top)<half)return {x,y:top,z};
  function range(value,center){
    const lo=Math.floor(value-half)+1,hi=Math.ceil(value+half)-1;
    const near=Math.min(hi,Math.max(lo,center)),far=center-lo>hi-center?lo:hi;
    return {near,step:Math.sign(far-near),length:Math.abs(far-near)};
  }
  const xs=range(px,solid.x*scale),zs=range(pz,solid.z*scale);
  for(let i=0;i<=xs.length;i++){
    const sx=xs.near+i*xs.step;
    if(check(sx,zs.near)>=y+half)break;
    let lo=0,hi=zs.length;
    while(lo<hi){
      const mid=Math.floor((lo+hi)/2);
      if(check(sx,zs.near+zs.step*mid)<=y-half)lo=mid+1;else hi=mid;
    }
    const sz=zs.near+zs.step*lo,sy=check(sx,sz);
    if(Math.abs(y-sy)<half)return {x:sx,y:sy,z:sz};
  }
  return null;
}
