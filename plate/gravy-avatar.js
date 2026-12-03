import {actorInks} from './actor-inks.js';
import {dominantSwatch} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';
import {ZERO_CAST} from './zero-cast.js';

// The production Gravy Guy from bf71d9a. Its orthographic portrait framed
// 36 authored units in 64 texels. The body itself was 32 units tall.
const radius=16, frame=36, pixels=64, unitsPerMetre=29;
const surface={color:0x9bf5d8,roughness:.72,metalness:.08,emissive:0x0b2829,flatShading:true};
const studioLight={sky:0xc8e4ff,ground:0x566078,sun:0xfff0da,sunIntensity:1.15};

// All restorative and ammunition pickups share the Gravy figure's flat lighting.
// Radii are in simulation pixels. The artwork can change without moving a contact.
const vanilla=getArcadeLook()==='vanilla';
export const pickupLook=Object.freeze({
  glob:{radius:12,color:vanilla?0xb5eabf:actorInks.drop},
  unit:{radius:10,color:vanilla?0xb9a8eb:actorInks.ghost},
  gun:{radius:11,color:vanilla?0xe6be9a:actorInks.shot},
  shield:{radius:12,color:vanilla?0x7fc9e0:actorInks.zeroShot},
  move:{radius:9,color:vanilla?0xffd586:actorInks.loot}
});
export function makePickupMesh(T,own,kind='avatar'){
  const tint=pickupLook[kind]?.color??surface.color;
  let geometry;
  if(kind==='unit') {
    const profile=[[0,-16],[9,-10],[9,8],[6,14],[0,14]];
    geometry=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),8);
  } else if(kind==='shield') {
    geometry=new T.SphereGeometry(16,6,4);
    geometry.scale(.83,1,.32);
  } else if(kind==='gun') {
    geometry=new T.OctahedronGeometry(16);
    geometry.scale(.72,1,.72);
  } else if(kind==='move') {
    // A faceted star with a raised face on each side, readable edge-on as well.
    const vertices=[0,0,5,0,0,-5],faces=[];
    for(let i=0;i<10;i++){
      const angle=Math.PI/2+i*Math.PI/5,r=i%2?7:16;
      vertices.push(Math.cos(angle)*r,Math.sin(angle)*r,0);
      const a=i+2,b=(i+1)%10+2;
      faces.push(0,a,b,1,b,a);
    }
    geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setIndex(faces);geometry.computeVertexNormals();
  } else geometry=new T.SphereGeometry(radius,24,16);
  return new T.Mesh(own(geometry),own(new T.MeshStandardMaterial({...surface,color:tint})));
}
export function createGravyAvatar(T,own,tint=surface.color){
  const root=new T.Group();
  const sphere=new T.Sprite(avatarMaterial(T,own,tint));
  sphere.scale.set(frame,frame,1);
  sphere.position.y=radius;
  root.add(sphere);
  return root;
}

// Both map backends use the original mesh and a CPU raster of the r128
// flat-shaded standard material. This keeps the fixed pixel grid available
// when the browser cannot create a WebGL context.
function createPortrait(T,document,kind,tint,size=pixels){
  const image=document.createElement('canvas');
  image.width=image.height=size;
  const ctx=image.getContext('2d'), raster=ctx.createImageData(size,size);
  const body=makePickupMesh(T,resource=>resource,kind);
  if(Number.isInteger(tint))body.material.color.setHex(tint);
  const vertices=body.geometry.getAttribute('position'), indices=body.geometry.index?.array??Array.from({length:vertices.count},(_,i)=>i);
  const rotated=Array.from({length:vertices.count},()=>new T.Vector3());
  const screenX=new Float64Array(vertices.count),screenY=new Float64Array(vertices.count);
  const sun=new T.Vector3(-.35,1,.65).normalize(),eye=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
  const half=new T.Vector3(),normal=new T.Vector3(),edge=new T.Vector3(),rotation=new T.Matrix4();
  const sky=new T.Color(studioLight.sky).toArray(),ground=new T.Color(studioLight.ground).toArray();
  const direct=new T.Color(studioLight.sun).multiplyScalar(studioLight.sunIntensity).toArray();
  const diffuse=body.material.color.toArray().map(c=>c*(1-surface.metalness));
  const specular=body.material.color.toArray().map(c=>.04+(c-.04)*surface.metalness);
  const emission=body.material.emissive.toArray(), color=new Uint8ClampedArray(3);
  const alpha2=surface.roughness**4;
  let lastKey;
  function shade(){
    const nl=Math.max(0,normal.dot(sun)), nv=Math.max(0,normal.dot(eye)), nh=Math.max(0,normal.dot(half));
    const skyWeight=normal.y*.5+.5, lh=Math.max(0,sun.dot(half));
    const fresnel=2**((-5.55473*lh-6.98316)*lh);
    const visibility=.5/Math.max(1e-6,nl*Math.sqrt(alpha2+(1-alpha2)*nv*nv)+nv*Math.sqrt(alpha2+(1-alpha2)*nl*nl));
    const distribution=alpha2/(nh*nh*(alpha2-1)+1)**2;
    for(let c=0;c<3;c++){
      const hemi=ground[c]+(sky[c]-ground[c])*skyWeight;
      const reflectance=specular[c]+(1-specular[c])*fresnel;
      color[c]=255*(emission[c]+diffuse[c]*hemi+nl*direct[c]*(diffuse[c]+reflectance*visibility*distribution));
    }
  }
  function update(basis,pose){
    const x=pose.x*unitsPerMetre,z=pose.z*unitsPerMetre;
    eye.copy(basis.forward).negate();
    if(basis.eye){
      eye.set(basis.eye.x-x,basis.eye.y-pose.y*unitsPerMetre,basis.eye.z-z);
      if(eye.lengthSq()>1e-6)eye.normalize();
      else eye.copy(basis.forward).negate();
    }
    right.crossVectors(basis.up,eye);
    if(right.lengthSq()<1e-10)right.copy(basis.right);
    right.normalize();up.crossVectors(eye,right).normalize();
    const key=[x,z,right.x,right.y,right.z,up.x,up.y,up.z].join(',');
    if(key===lastKey)return;
    lastKey=key;
    half.copy(sun).add(eye).normalize();
    body.rotation.set(z/radius,0,-x/radius);
    rotation.makeRotationFromEuler(body.rotation);
    for(let i=0;i<vertices.count;i++){
      const p=rotated[i].fromBufferAttribute(vertices,i).applyMatrix4(rotation);
      screenX[i]=size/2+p.dot(right)*size/frame;
      screenY[i]=size/2-p.dot(up)*size/frame;
    }
    const data=raster.data;data.fill(0);
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      normal.subVectors(rotated[b],rotated[a]).cross(edge.subVectors(rotated[c],rotated[a])).normalize();
      if(normal.dot(eye)<=0)continue;
      shade();
      const ax=screenX[a],ay=screenY[a],bx=screenX[b],by=screenY[b],cx=screenX[c],cy=screenY[c];
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(size-1,Math.floor(Math.max(ax,bx,cx)-.5));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(size-1,Math.floor(Math.max(ay,by,cy)-.5));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const sx=x+.5,sy=y+.5;
        if((bx-ax)*(sy-ay)-(by-ay)*(sx-ax)>0 || (cx-bx)*(sy-by)-(cy-by)*(sx-bx)>0 ||
           (ax-cx)*(sy-cy)-(ay-cy)*(sx-cx)>0)continue;
        const p=4*(y*size+x);
        data[p]=color[0];data[p+1]=color[1];data[p+2]=color[2];data[p+3]=255;
      }
    }
    ctx.putImageData(raster,0,0);
  }
  return {image,update,dispose(){body.geometry.dispose();body.material.dispose();}};
}

const castPortraits=new Map();
let componentPortrait=null;
const castMaterials=new WeakMap();
const residentColors=[actorInks.localPeople,actorInks.localBots,
  ...[0x91bfa0,0x849ac4,0xc6a2b1,0xc3b780].map(color=>dominantSwatch(color,.45))];
const costumeColors=new Set(Object.values(ZERO_CAST).map(character=>character.color));
export function peerTint(peer){
  if(peer.manualDrivingBody)return 0x94b8ec;
  if(peer.ghost)return actorInks.ghost;
  if(ZERO_CAST[peer.character]?.color)return ZERO_CAST[peer.character].color;
  if(!peer.approximate)return surface.color;
  const ordinal=Number.isInteger(peer.ordinal)?peer.ordinal:0;
  return residentColors[(ordinal+(peer.bot?1:0))%residentColors.length];
}

// Bake one view of the original faceted model per ink. The same picture
// supplies both Canvas and the two-triangle WebGL sprite at every distance.
function avatarArt(T,doc,tint,plainTint=false){
  if(plainTint && componentPortrait?.tint===tint)return componentPortrait.art;
  if(!plainTint && castPortraits.has(tint))return castPortraits.get(tint);
  const paint=!plainTint && costumeColors.has(tint)?dominantSwatch(tint,.45):tint;
  const portrait=createPortrait(T,doc,'avatar',paint,pixels*2);
  const forward=new T.Vector3(0,-.28,-1).normalize(),right=new T.Vector3(1,0,0);
  const up=new T.Vector3().crossVectors(right,forward);
  portrait.update({forward,right,up},{x:0,y:0,z:0});
  portrait.dispose();
  const image=portrait.image;
  if(!plainTint && tint===ZERO_CAST.tangy.color){
    const ctx=image.getContext('2d');
    ctx.save();ctx.scale(image.width/pixels,image.height/pixels);
    function polygon(fill,points){
      ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(...points[0]);
      for(const p of points.slice(1))ctx.lineTo(...p);
      ctx.closePath();ctx.fill();
    }
    // Three crown spikes and a knotted tie share the sphere's 64-texel grid.
    polygon('#925535',[[8,19],[5,6],[20,12]]);
    polygon('#f4d89d',[[8,19],[5,6],[13,14]]);
    polygon('#925535',[[24,9],[30,0],[37,9]]);
    polygon('#f4d89d',[[24,9],[30,0],[31,8]]);
    polygon('#925535',[[44,12],[58,6],[54,21]]);
    polygon('#f4d89d',[[44,12],[58,6],[50,15]]);
    polygon('#562c40',[[28,30],[36,30],[35,35],[38,48],[32,53],[27,48],[30,35]]);
    polygon('#c84f55',[[29,31],[35,31],[33,35],[36,47],[32,50],[29,47],[31,35]]);
    ctx.restore();
  }
  const coarse=doc.createElement('canvas');
  coarse.width=coarse.height=pixels;
  coarse.getContext('2d').drawImage(image,0,0,pixels,pixels);
  const art={detail:image,coarse};
  if(plainTint)componentPortrait={tint,art};
  else castPortraits.set(tint,art);
  return art;
}

export function avatarMaterial(T,own,tint,ghost=false){
  let inks=castMaterials.get(own);
  if(!inks){inks=new Map();castMaterials.set(own,inks);}
  const key=tint+'/'+ghost;
  if(!inks.has(key)){
    const texture=own(new T.CanvasTexture(avatarArt(T,globalThis.document,tint).detail));
    texture.magFilter=T.NearestFilter;
    const material=own(new T.SpriteMaterial({map:texture,transparent:ghost,opacity:ghost ? .45 : 1,
      depthWrite:!ghost,alphaTest:ghost ? .04 : .25,toneMapped:false}));
    material.addEventListener('dispose',()=>inks.delete(key));
    inks.set(key,material);
  }
  return inks.get(key);
}

export function drawGravyAvatar(ctx,x,y,screenRadius,basis,pose,tint=surface.color,coarse=false,plainTint=false){
  if(!(screenRadius>0))return;
  const art=avatarArt(globalThis.THREE,ctx.canvas.ownerDocument,tint,plainTint);
  const image=coarse?art.coarse:art.detail;
  const side=screenRadius*frame/radius;
  ctx.save();ctx.imageSmoothingEnabled=side<image.width;
  ctx.drawImage(image,x-side/2,y-side/2,side,side);ctx.restore();
}
globalThis.drawGravyAvatar=drawGravyAvatar;

const pickupPortraits=new Map(), stationary={x:0,y:0,z:0};
export function drawGravyPickup(ctx,x,y,screenRadius,basis,kind){
  let portrait=pickupPortraits.get(kind);
  if(!portrait){
    portrait=createPortrait(globalThis.THREE,ctx.canvas.ownerDocument,kind);
    pickupPortraits.set(kind,portrait);
  }
  // Fixed stage pickups have no rolling pose. All instances with the same
  // camera orientation reuse one shaded portrait, including the far captures.
  portrait.update({right:basis.right,up:basis.up,forward:basis.forward},stationary);
  const side=screenRadius*frame/radius;
  ctx.save();ctx.imageSmoothingEnabled=side<pixels;
  ctx.drawImage(portrait.image,x-side/2,y-side/2,side,side);ctx.restore();
}
