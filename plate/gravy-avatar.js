import {actorInks} from './actor-inks.js';
import {arcadeColors,dominantSwatch,originalCourtyard} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';
import {ZERO_CAST} from './zero-cast.js';
import {eyeHeading} from './avatar-eye.js';
import {avatarRadius as radius} from './plate-camera.js';
import {bakeMarblePortrait,bindMarbleShell,marblePattern,residentPortrait} from './marble-surface.js';

// The production Gravy Guy from bf71d9a. Its orthographic portrait framed
// 36 authored units in 64 texels. The body itself was 32 units tall.
const frame=36, pixels=64, unitsPerMetre=29;
export const avatarFrameRatio=frame/(2*radius);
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

export function avatarEyeOpacity(state,view,camera,eye){
  if(view==='first' || state.drivingBodies || state.actor.hollowSoulTraveler)return 0;
  // Looking out from inside the shell is first person. From every external
  // lens the same translucent surface shows the ground through the player.
  return camera.position.distanceToSquared(eye)>radius*radius ? .32 : 0;
}

export function avatarDisplayScale(anchor,pixelRatio){
  if(!anchor || !(anchor.radius>0))return 1;
  return Math.max(1,1.25/(anchor.radius*Math.min(1,pixelRatio)));
}

// The local player's transparent shell shades each covered pixel once.
// Posed irises and costume colors belong to the independently scaled portrait
// inside the survey and to externally viewed actors.
export function createAvatarEyeMesh(T,own){
  const mesh=new T.Mesh(own(new T.SphereGeometry(radius,24,16)),own(new T.MeshBasicMaterial({
    color:surface.color,transparent:true,opacity:0,depthWrite:false,toneMapped:false
  })));
  const paint=bindMarbleShell(T,own,mesh.material);
  // Prepare the selected finish independently of the live eye, rotation and pose.
  function sampleMaterial(actor){
    const copy=mesh.material.clone();
    bindMarbleShell(T,own,copy)(actor);
    return copy;
  }
  return {mesh,sampleMaterial,update(actor,eye,opacity,displayScale=1,camera){
    mesh.position.copy(eye);
    if(displayScale>1)mesh.quaternion.copy(camera.quaternion);
    else mesh.rotation.set(-(actor.lookPitch??0),eyeHeading(actor),actor.lookRoll??0,'YXZ');
    // Expand only the image-plane axes when the true shell is subpixel.
    // Its center and its extent along the main optical depth stay physical.
    mesh.scale.set(displayScale,displayScale,1);
    mesh.material.color.setHex(avatarShellTint(actor));
    mesh.material.opacity=opacity;
    paint(actor,camera?.matrixWorld.elements);
  }};
}

export function avatarShellTint(actor){return actor.color??surface.color;}

// Both map backends use the original mesh and a CPU raster of the r128
// flat-shaded standard material. This keeps the fixed pixel grid available
// when the browser cannot create a WebGL context.
function createPortrait(T,document,kind,tint,size=pixels,tangy=false,finish){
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
  // The costume was drawn in the original studio portrait's 64-texel frame.
  // Lift those same vertices onto the front of the sphere; crown tips extend beyond the shell.
  const studioUp=new T.Vector3(0,1,-.28).normalize(),studioEye=new T.Vector3(0,.28,1).normalize();
  const ornaments=tangy?tangyArtwork.map(([ink,points])=>[ink,points.map(([px,py])=>{
    const x=(px/pixels-.5)*frame,y=(.5-py/pixels)*frame;
    return new T.Vector3(x,0,0).addScaledVector(studioUp,y)
      .addScaledVector(studioEye,Math.sqrt(Math.max(0,radius**2-x*x-y*y)));
  })]):null;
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
  function update(basis,pose,slice){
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
    const oriented=Number.isFinite(pose.yaw);
    const low=radius*(slice?.min??-1),high=radius*(slice?.max??1);
    const sliced=low>-radius || high<radius;
    const key=[oriented?pose.yaw:x,oriented?pose.pitch:z,pose.roll,right.x,right.y,right.z,up.x,up.y,up.z,low,high].join(',');
    if(key===lastKey)return;
    lastKey=key;
    half.copy(sun).add(eye).normalize();
    if(oriented)body.rotation.set(-(pose.pitch??0),pose.yaw,pose.roll??0,'YXZ');
    else body.rotation.set(z/radius,0,-x/radius);
    rotation.makeRotationFromEuler(body.rotation);
    for(let i=0;i<vertices.count;i++){
      const p=rotated[i].fromBufferAttribute(vertices,i).applyMatrix4(rotation);
      screenX[i]=size/2+p.dot(right)*size/frame;
      screenY[i]=size/2-p.dot(up)*size/frame;
    }
    const data=raster.data;data.fill(0);
    if(sliced){
      // Looking into a cut hemisphere reveals its section. From the side the
      // same section is edge-on and only the admitted shell contributes.
      normal.set(0,0,1).applyMatrix4(rotation);
      const nx=normal.dot(right),ny=normal.dot(up),nz=normal.dot(eye);
      const plane=nz>0?high:low;
      if(Math.abs(nz)>1e-6 && Math.abs(plane)<radius){
        if(nz<0)normal.negate();
        shade();
        for(let y=0;y<size;y++)for(let x=0;x<size;x++){
          const vx=(x+.5-size/2)*frame/size,vy=(size/2-y-.5)*frame/size;
          const depth=(plane-nx*vx-ny*vy)/nz;
          if(vx*vx+vy*vy+depth*depth>radius**2)continue;
          const p=4*(y*size+x);
          data[p]=color[0];data[p+1]=color[1];data[p+2]=color[2];data[p+3]=255;
        }
      }
    }
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      normal.subVectors(rotated[b],rotated[a]).cross(edge.subVectors(rotated[c],rotated[a])).normalize();
      if(normal.dot(eye)<=0)continue;
      shade();
      const ax=screenX[a],ay=screenY[a],bx=screenX[b],by=screenY[b],cx=screenX[c],cy=screenY[c];
      let crosses=false,za=0,dzdx=0,dzdy=0;
      if(sliced){
        za=vertices.getZ(a);
        const zb=vertices.getZ(b),zc=vertices.getZ(c);
        const min=Math.min(za,zb,zc),max=Math.max(za,zb,zc);
        if(min>high || max<low)continue;
        crosses=min<low || max>high;
        if(crosses){
          const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
          if(!det)continue;
          dzdx=((zb-za)*(cy-ay)-(zc-za)*(by-ay))/det;
          dzdy=((zc-za)*(bx-ax)-(zb-za)*(cx-ax))/det;
        }
      }
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(size-1,Math.floor(Math.max(ax,bx,cx)-.5));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(size-1,Math.floor(Math.max(ay,by,cy)-.5));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const sx=x+.5,sy=y+.5;
        if((bx-ax)*(sy-ay)-(by-ay)*(sx-ax)>0 || (cx-bx)*(sy-by)-(cy-by)*(sx-bx)>0 ||
           (ax-cx)*(sy-cy)-(ay-cy)*(sx-cx)>0)continue;
        if(crosses){
          const z=za+dzdx*(sx-ax)+dzdy*(sy-ay);
          if(z<low || z>high)continue;
        }
        const p=4*(y*size+x);
        data[p]=color[0];data[p+1]=color[1];data[p+2]=color[2];data[p+3]=255;
      }
    }
    if(finish)bakeMarblePortrait(data,size,avatarFrameRatio,finish);
    ctx.putImageData(raster,0,0);
    if(oriented){
      // Project a small iris tangent to the sphere. It turns edge-on at the
      // silhouette and disappears on the rear, just like its physical eye.
      normal.set(0,0,1).applyMatrix4(rotation);
      const front=normal.dot(eye);
      if(front>.12 && high>=radius*.98){
        const r=radius*size/frame,dx=normal.dot(right),dy=-normal.dot(up);
        const cx=size/2+dx*r*.98,cy=size/2+dy*r*.98,angle=Math.atan2(dy,dx);
        for(const [fraction,ink] of [[.27,'#337a78'],[.14,'#122d3c']]){
          ctx.fillStyle=ink;ctx.beginPath();
          ctx.ellipse(cx,cy,r*fraction*front,r*fraction,angle,0,2*Math.PI);ctx.fill();
        }
        normal.set(-.066,.066,1).normalize().applyMatrix4(rotation);
        if(normal.dot(eye)>0){
          ctx.fillStyle='#e1fff4';ctx.beginPath();
          ctx.arc(size/2+r*normal.dot(right),size/2-r*normal.dot(up),r*.032,0,2*Math.PI);ctx.fill();
        }
      }
    }
    if(ornaments){
      for(const [ink,points] of ornaments){
        let contour=points;
        if(sliced)for(const [cut,sign] of [[low,1],[high,-1]]){
          const clipped=[];
          let a=contour.at(-1);
          for(const b of contour){
            if((a.z<cut)!==(b.z<cut))clipped.push(a.clone().lerp(b,(cut-a.z)/(b.z-a.z)));
            if((b.z-cut)*sign>=0)clipped.push(b);
            a=b;
          }
          contour=clipped;
        }
        if(contour.length<3)continue;
        const projected=contour.map(point=>{
          const v=edge.copy(point).applyMatrix4(rotation);
          return [size/2+v.dot(right)*size/frame,size/2-v.dot(up)*size/frame,v.dot(eye)];
        });
        // Back-facing crown tips can still protrude beyond the silhouette.
        if(projected.some(p=>p[2]<0)){
          ctx.save();ctx.beginPath();ctx.rect(0,0,size,size);
          ctx.arc(size/2,size/2,radius*size/frame,0,2*Math.PI);ctx.clip('evenodd');
          paintPolygon(ctx,ink,projected);ctx.restore();
        }
        const visible=[];
        let previous=projected.at(-1);
        for(const p of projected){
          if((previous[2]<0)!==(p[2]<0)){
            const t=previous[2]/(previous[2]-p[2]);
            visible.push([previous[0]+(p[0]-previous[0])*t,previous[1]+(p[1]-previous[1])*t]);
          }
          if(p[2]>=0)visible.push(p);
          previous=p;
        }
        if(visible.length>=3)paintPolygon(ctx,ink,visible);
      }
    }
  }
  return {image,update,dispose(){body.geometry.dispose();body.material.dispose();}};
}

const castPortraits=new Map();
let componentPortrait=null;
const castMaterials=new WeakMap();
const residentColors=originalCourtyard?
  ['cyan','orange','green','purple','yellow','blue','red'].map(name=>arcadeColors[name]):
  [actorInks.localPeople,actorInks.localBots,
  ...[0x91bfa0,0x849ac4,0xc6a2b1,0xc3b780].map(color=>dominantSwatch(color,.45))];
const costumeColors=new Set(Object.values(ZERO_CAST).map(character=>character.color));
const tangyArtwork=[
  ['#925535',[[8,19],[5,6],[20,12]]],
  ['#f4d89d',[[8,19],[5,6],[13,14]]],
  ['#925535',[[24,9],[30,0],[37,9]]],
  ['#f4d89d',[[24,9],[30,0],[31,8]]],
  ['#925535',[[44,12],[58,6],[54,21]]],
  ['#f4d89d',[[44,12],[58,6],[50,15]]],
  ['#562c40',[[28,30],[36,30],[35,35],[38,48],[32,53],[27,48],[30,35]]],
  ['#c84f55',[[29,31],[35,31],[33,35],[36,47],[32,50],[29,47],[31,35]]]
];
function paintPolygon(ctx,ink,points){
  ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
  ctx.closePath();ctx.fill();
}
export function peerTint(peer){
  if(peer.manualDrivingBody)return 0x94b8ec;
  if(peer.ghost)return actorInks.ghost;
  if(ZERO_CAST[peer.character]?.color)return ZERO_CAST[peer.character].color;
  if(Number.isInteger(peer.color) && peer.color>=0 && peer.color<=0xffffff)return peer.color;
  if(typeof peer.color==='string' && /^#[0-9a-f]{6}$/i.test(peer.color))return Number.parseInt(peer.color.slice(1),16);
  if(!peer.approximate)return surface.color;
  const ordinal=Number.isInteger(peer.ordinal)?peer.ordinal:0;
  return residentColors[(ordinal+(peer.bot?1:0))%residentColors.length];
}

// Bake one studio view per ink and finish for thumbnails and distant peers.
export function avatarArt(T,doc,tint,plainTint=false,finish){
  const pattern=marblePattern(finish),key=pattern?tint+'/'+pattern:tint;
  if(plainTint && componentPortrait?.key===key)return componentPortrait.art;
  if(!plainTint && castPortraits.has(key))return castPortraits.get(key);
  const paint=!plainTint && costumeColors.has(tint)?dominantSwatch(tint,.45):tint;
  const portrait=createPortrait(T,doc,'avatar',paint,pixels*2,false,pattern);
  const forward=new T.Vector3(0,-.28,-1).normalize(),right=new T.Vector3(1,0,0);
  const up=new T.Vector3().crossVectors(right,forward);
  portrait.update({forward,right,up},{x:0,y:0,z:0});
  portrait.dispose();
  const image=portrait.image;
  if(!plainTint && tint===ZERO_CAST.tangy.color){
    const ctx=image.getContext('2d');
    ctx.save();ctx.scale(image.width/pixels,image.height/pixels);
    for(const [ink,points] of tangyArtwork)paintPolygon(ctx,ink,points);
    ctx.restore();
  }
  const coarse=doc.createElement('canvas');
  coarse.width=coarse.height=pixels;
  coarse.getContext('2d').drawImage(image,0,0,pixels,pixels);
  const art={detail:image,coarse,frameRatio:avatarFrameRatio};
  if(plainTint)componentPortrait={key,art};
  else castPortraits.set(key,art);
  return art;
}

// Keep court arrivals from baking skin rasters or uploading new WebGL
// textures mid-stride. Share the cache used by actual peer sprites.
export function preloadResidentArt(T,own,renderer){
  const studio=new T.Matrix4().elements;
  for(const tint of residentColors){
    renderer.initTexture?.(avatarMaterial(T,own,tint).map);
    for(const finish of [undefined,'spiral','glass','crystal']){
      renderer.initTexture?.(avatarMaterial(T,own,tint,false,finish,studio).map);
    }
  }
}

// Avoid building the same constant suffix for ordinary numeric colors.
// Non-numeric callers keep the previous key, including decimal aliases.
function materialKey(tint,ghost,pattern,art){
  if(typeof tint==='number' && ghost===false && !pattern && !art)return tint;
  const key=tint+'/'+ghost+'/'+(pattern??'')+(art?'/near':'');
  const suffix='/false/';
  if(!key.endsWith(suffix))return key;
  const value=Number(key.slice(0,-suffix.length));
  return value+suffix===key?value:key;
}

export function avatarMaterial(T,own,tint,ghost=false,finish,view){
  let inks=castMaterials.get(own);
  if(!inks){inks=new Map();castMaterials.set(own,inks);}
  const pattern=ghost?undefined:marblePattern(finish);
  const art=view && !ghost && tint!==ZERO_CAST.tangy.color?
    residentPortrait(globalThis.document,tint,avatarFrameRatio,pattern,view,own):null;
  const key=materialKey(tint,ghost,pattern,art);
  if(!inks.has(key)){
    const texture=own(new T.CanvasTexture(art?.canvas??avatarArt(T,globalThis.document,tint,false,pattern).detail));
    texture.magFilter=T.NearestFilter;
    const material=own(new T.SpriteMaterial({map:texture,transparent:ghost,opacity:ghost ? .45 : 1,
      depthWrite:!ghost,alphaTest:ghost ? .04 : .25,toneMapped:false}));
    if(art)material.userData.portraitRevision=art.revision;
    let blob,lastVersion;
    material.userData.centerPeerMaterial=()=>{
      if(!blob){
        // Collapse the actual portrait to a single representative color. Its
        // physical circle still supplies coverage as it moves between cells.
        const image=texture.image,doc=image.ownerDocument??globalThis.document;
        const samples=art?.pixels.data??image.getContext('2d').getImageData(0,0,image.width,image.height).data;
        const rgb=[0,0,0];let alpha=0;
        for(let i=0;i<samples.length;i+=4){
          const a=samples[i+3];alpha+=a;
          for(let channel=0;channel<3;channel++)rgb[channel]+=a*samples[i+channel];
        }
        const mask=doc.createElement('canvas');mask.width=mask.height=32;
        const ctx=mask.getContext('2d'),pixels=ctx.createImageData(32,32);
        const area=alpha/(255*image.width*image.height);
        // A symmetric smoothstep feather of half-width h adds π h²/5
        // to the disk's integrated area. Match the authored alpha coverage.
        const disk=Math.sqrt(area/(Math.PI*(1+.1*.1/5))),feather=.1*disk;
        for(let y=0;y<32;y++)for(let x=0;x<32;x++){
          const r=Math.hypot(x-15.5,y-15.5)/32;
          const t=feather?Math.min(1,Math.max(0,(disk+feather-r)/(2*feather))):0,i=(y*32+x)*4;
          for(let channel=0;channel<3;channel++)pixels.data[i+channel]=rgb[channel]/Math.max(1,alpha);
          pixels.data[i+3]=255*t*t*(3-2*t);
        }
        ctx.putImageData(pixels,0,0);
        const map=own(new T.CanvasTexture(mask));map.generateMipmaps=false;
        map.minFilter=map.magFilter=T.LinearFilter;
        blob=own(new T.SpriteMaterial({map,transparent:true,opacity:material.opacity,
          alphaTest:1/255,depthWrite:material.depthWrite,toneMapped:false}));
        blob.onBeforeCompile=(shader,renderer)=>material.onBeforeCompile.call(material,shader,renderer);
        blob.customProgramCacheKey=()=>material.customProgramCacheKey()+'/one-cell-peer';
      }
      blob.clippingPlanes=material.clippingPlanes;blob.clipIntersection=material.clipIntersection;
      if(lastVersion!==material.version){lastVersion=material.version;blob.needsUpdate=true;}
      return blob;
    };
    material.addEventListener('dispose',()=>inks.delete(key));
    inks.set(key,material);
  }
  const material=inks.get(key);
  if(art && material.userData.portraitRevision!==art.revision){
    material.userData.portraitRevision=art.revision;
    material.map.needsUpdate=true;
  }
  return material;
}

const eyePortraits=[null,null];
export function drawGravyAvatar(ctx,x,y,screenRadius,basis,pose,tint=surface.color,coarse=false,plainTint=false,opacity=1,slice,finish,view){
  if(!(screenRadius>0))return;
  const doc=ctx.canvas.ownerDocument;
  let image;
  if(basis && Number.isFinite(pose?.yaw)){
    const slot=coarse?0:1;
    const paint=!plainTint && tint!==surface.color && costumeColors.has(tint)?dominantSwatch(tint,.45):tint;
    const tangy=!plainTint && tint===ZERO_CAST.tangy.color;
    let eyePortrait=eyePortraits[slot];
    if(!eyePortrait || eyePortrait.paint!==paint || eyePortrait.tangy!==tangy || eyePortrait.doc!==doc){
      eyePortrait?.portrait.dispose();
      const portrait=createPortrait(globalThis.THREE,doc,'avatar',paint,coarse?pixels:pixels*2,tangy);
      eyePortrait=eyePortraits[slot]={doc,paint,tangy,portrait};
    }
    eyePortrait.portrait.update(basis,pose,slice);
    image=eyePortrait.portrait.image;
  }else if(view && tint!==ZERO_CAST.tangy.color){
    image=residentPortrait(doc,tint,avatarFrameRatio,finish,view).canvas;
  }else{
    const art=avatarArt(globalThis.THREE,doc,tint,plainTint,finish);
    image=coarse?art.coarse:art.detail;
  }
  const side=screenRadius*frame/radius;
  ctx.save();ctx.globalAlpha*=opacity;ctx.imageSmoothingEnabled=side<image.width;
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
