import {installShellPigment} from './marble-shader.js';
import {createCharacterShell} from './character-shell.js';
import {createSwirlSugar} from './swirl-sugar.js';
import {eyeHeading} from './avatar-eye.js';

// A single tint overlay for the existing shell. Alpha here is the amount
// of pigment in the glass. The shell's visibility and opacity stay separate.
const size=64;
const shadow=0x102035,shine=0xf6ffff;

export function marblePattern(finish){
  if(finish==='glass' || finish==='spiral' || finish==='crystal')return finish;
}

// Project a handful of colored facets inside the existing flat image. The
// pigment lives in world axes, independent of the player's look direction.
// The shell keeps its original size, opacity, depth and number of draws.
const studio=[1,0,0,0,0,1,0,0,0,0,1];
const facets={spiral:[],glass:[],crystal:[]};
const ribbons=[];
for(const [finish,turns,offset,colors] of [
  ['spiral',1.55,0,[0x0249ff,0x00edff,shine,0x00bfff,0x0265ff]],
  ['glass',.56,.65,[0x146ac4,0x67ffcf,shine]],
  ['glass',.56,.65+Math.PI,[0x422aca,0x88dfff,shine]]
]){
  let previous;
  // The coil has a closed cross section. A turn seen edge-on still has
  // thickness. The two glass ribbons cross in front of one another.
  const profile=finish==='spiral'?
    [[.41,-.16],[.56,-.29],[.71,.06],[.65,.20],[.43,.20],[.41,-.16]]:
    [[.55,-.24],[.55,-.12],[.55,.12],[.55,.20]];
  const rows=[],ring=new Float32Array(37*3);
  ribbons.push({finish,turns,offset,colors,profile,rows,ring});
  for(let i=0;i<=36;i++){
    const u=i/36,y=(2*u-1)*.89,r=Math.sqrt(1-y*y),a=(u-.5)*turns*2*Math.PI+offset;
    const row=profile.map(([width,side])=>[
      r*(width*Math.cos(a)-side*Math.sin(a)),y,r*(width*Math.sin(a)+side*Math.cos(a))
    ]);
    rows.push(row);
    ring.set([r*Math.cos(a),y,r*Math.sin(a)],i*3);
    if(previous)for(let j=0;j<colors.length;j++){
      facets[finish].push([previous[j],previous[j+1],row[j],colors[j]],
        [row[j],row[j+1],previous[j+1],colors[j]]);
    }
    previous=row;
  }
}
const girdle=[[.53,0,.24],[-.24,0,.53],[-.53,0,-.24],[.24,0,-.53]];
for(let i=0;i<4;i++){
  const a=girdle[i],b=girdle[(i+1)%4];
  facets.crystal.push([a,b,[0,.76,0],[0x96ffff,0xf6ffff,0x879fff,0x59d6ff][i]],
    [a,b,[0,-.61,0],[0x225bf5,0x7244ff,0x4023c6,0x00b5ff][i]]);
}

const vertices={};
for(const [name,triangles] of Object.entries(facets))
  vertices[name]=[...new Set(triangles.flatMap(([a,b,d])=>[a,b,d]))];
const depth=new Float32Array(size*size),pigment=new Uint32Array(size*size);
function projectFinish(finish,c,s,m){
  depth.fill(-1);
  // World X/Z spin followed by the actual view, including pitch and roll.
  const rx=c*m[0]+s*m[2],rz=c*m[2]-s*m[0],ux=c*m[4]+s*m[6],uz=c*m[6]-s*m[4];
  const ex=c*m[8]+s*m[10],ez=c*m[10]-s*m[8];
  const half=size/2;
  for(const point of vertices[finish]){
    const [x,y,z]=point;
    point.px=(1+rx*x+m[1]*y+rz*z)*half-.5;
    point.py=(1-ux*x-m[5]*y-uz*z)*half-.5;
    point.depth=ex*x+m[9]*y+ez*z;
  }
  for(const [a,b,d,ink] of facets[finish]){
    const x1=b.px-a.px,y1=b.py-a.py,x2=d.px-a.px,y2=d.py-a.py,det=x1*y2-y1*x2;
    if(Math.abs(det)<1e-7)continue;
    const left=Math.ceil(Math.min(a.px,b.px,d.px)),right=Math.max(a.px,b.px,d.px);
    const top=Math.ceil(Math.min(a.py,b.py,d.py)),bottom=Math.max(a.py,b.py,d.py);
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const dx=x-a.px,dy=y-a.py;
      const u=(dx*y2-dy*x2)/det,v=(dy*x1-dx*y1)/det;
      if(u<0 || v<0 || u+v>1)continue;
      const z=a.depth+u*(b.depth-a.depth)+v*(d.depth-a.depth),index=y*size+x;
      if(z>depth[index]){depth[index]=z;pigment[index]=ink;}
    }
  }
}

function paint(data,finish,angle,m=studio,detail){
  const c=Math.cos(angle),s=Math.sin(angle);
  const interior=Boolean(facets[finish]);
  if(detail?.sugar?.visible)pipedFinish(detail,angle,m);
  else if(interior)projectFinish(finish,c,s,m);
  // The same key light as the court, expressed in image coordinates.
  const light=i=>(-.35*m[i]+m[i+1]+.65*m[i+2])/Math.sqrt(1.545);
  const lx=light(0),ly=-light(4),lz=light(8);
  const half=Math.sqrt(Math.max(1e-6,2+2*lz));
  for(let i=0;i<size*size;i++){
    const x=(i%size+.5)*2/size-1,y=(Math.floor(i/size)+.5)*2/size-1;
    const r2=x*x+y*y;
    const z=Math.sqrt(Math.max(0,1-r2));
    let ink=shadow,weight=0;
    if(interior || finish==='resident'){
      const facing=x*lx+y*ly+z*lz;
      const reflection=(facing+z)/half;
      weight=.49*(1-z)+.24*Math.max(0,.48-facing);
      if(interior && depth[i]>-1){
        ink=pigment[i];
        weight=finish==='crystal'?.91:.74+.26*depth[i];
      }
      if(reflection>.976 || (r2>.74 && r2<.84 && facing<-.69)){
        ink=shine;weight=reflection>.991?.98:.53;
      }
    }
    data[4*i]=ink>>16;data[4*i+1]=(ink>>8)&255;data[4*i+2]=ink&255;
    data[4*i+3]=Math.round(weight*255);
  }
}

// A translation cannot change an orthographic portrait. Compare rotation
// alone, including bank, and never keep a mutable reference to the camera.
function rotated(cache,m=studio){
  const prior=cache.view;
  if(prior && prior[0]===m[0] && prior[1]===m[1] && prior[2]===m[2] &&
      prior[4]===m[4] && prior[5]===m[5] && prior[6]===m[6])return false;
  cache.view??=new Float64Array(7);
  for(let i=0;i<=6;i++)cache.view[i]=m[i];
  return true;
}

// Bake pigment into the opaque region of a peer portrait before adding
// costume artwork. The portrait frame includes a clear border around the ball.
const patterns=new Map();
export function bakeMarblePortrait(data,width,frameRatio,finish){
  let pattern=patterns.get(finish);
  if(!pattern){
    pattern=new Uint8Array(size*size*4);
    paint(pattern,finish,0);
    patterns.set(finish,pattern);
  }
  const sample=x=>Math.floor(size*(.5+((x+.5)/width-.5)*frameRatio));
  for(let y=0;y<width;y++){
    const v=sample(y);
    if(v<0 || v>=size)continue;
    for(let x=0;x<width;x++){
      const i=4*(y*width+x);
      if(!data[i+3])continue;
      const u=sample(x);
      if(u<0 || u>=size)continue;
      const p=4*(v*size+u),a=pattern[p+3]/255;
      for(let j=0;j<3;j++)data[i+j]=data[i+j]*(1-a)+pattern[p+j]*a;
    }
  }
}

// One pigment raster per finish and view, shared by every resident color.
// The two-triangle portrait and the Canvas fallback use the same cutout.
function residentMask(frameRatio){
  const samples=[];
  const sample=x=>Math.min(size-1,Math.max(0,Math.floor(size/2+(x+.5-size/2)*frameRatio)));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const coverage=.5+size/(2*frameRatio)-Math.hypot(x+.5-size/2,y+.5-size/2);
    if(coverage>0)samples.push(4*(y*size+x),4*(sample(y)*size+sample(x)),Math.round(255*Math.min(1,coverage)));
  }
  return new Uint16Array(samples);
}
const residentViews=new WeakMap();
export function residentPortrait(doc,tint,frameRatio,finish,view,owner=doc){
  let cache=residentViews.get(owner);
  if(!cache){
    cache={finishes:new Map(),samples:residentMask(frameRatio)};
    residentViews.set(owner,cache);
  }
  const name=marblePattern(finish)??'resident';
  let frame=cache.finishes.get(name);
  if(!frame){
    frame={inks:new Map(),pattern:new Uint8Array(size*size*4),revision:0};
    cache.finishes.set(name,frame);
  }
  if(rotated(frame,view)){
    paint(frame.pattern,name,0,view);
    frame.revision++;
  }
  let art=frame.inks.get(tint);
  if(!art){
    const canvas=doc.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    art={canvas,ctx,pixels:ctx.createImageData(size,size)};
    frame.inks.set(tint,art);
  }
  if(art.revision!==frame.revision){
    const data=art.pixels.data,{samples}=cache,{pattern}=frame;
    for(let n=0;n<samples.length;n+=3){
      const i=samples[n],p=samples[n+1],a=pattern[p+3]/255;
      data[i]=pattern[p]*a+(tint>>16)*(1-a);
      data[i+1]=pattern[p+1]*a+((tint>>8)&255)*(1-a);
      data[i+2]=pattern[p+2]*a+(tint&255)*(1-a);
      data[i+3]=samples[n+2];
    }
    art.ctx.putImageData(art.pixels,0,0);
    art.revision=frame.revision;
  }
  return art;
}

// Reference for the software renderer and the reduced portraits.
export function marblePigment(data,actor,view=studio){
  const finish=marblePattern(actor?.marbleFinish);
  if(!finish){data.fill(0);return;}
  paint(data,finish,Number.isFinite(actor.spinAngle)?actor.spinAngle:0,view);
}

export function bindMarbleShell(T,own,material){
  const update=installShellPigment(T,material,{ribbons,facets,shadow,shine});
  let lastFinish,lastAngle;
  const cache={};
  return (actor,view=studio)=>{
    const finish=marblePattern(actor?.marbleFinish);
    const angle=Number.isFinite(actor.spinAngle)?actor.spinAngle:0;
    if(!rotated(cache,view) && finish===lastFinish && angle===lastAngle)return;
    update(finish,angle,view);
    lastFinish=finish;lastAngle=angle;
  };
}

const tiles=new WeakMap();
export function paintMarbleShell(ctx,actor,point,{halfW,halfH},view,detail){
  const finish=marblePattern(actor?.marbleFinish);
  if(!finish || !(halfW>0 && halfH>0)){ctx.fill();return;}
  const doc=ctx.canvas.ownerDocument;
  let tile=tiles.get(doc);
  if(!tile){
    const canvas=doc.createElement('canvas');
    canvas.width=canvas.height=size;
    const pen=canvas.getContext('2d');
    tile={canvas,pen,image:pen.createImageData(size,size)};
    tiles.set(doc,tile);
  }
  const angle=Number.isFinite(actor.spinAngle)?actor.spinAngle:0;
  const tint=Number.parseInt(ctx.fillStyle.slice(1),16);
  const piped=Boolean(detail?.sugar?.visible);
  if(rotated(tile,view) || tile.finish!==finish || tile.angle!==angle || tile.tint!==tint || tile.piped!==piped){
    tile.piped=piped;
    const data=tile.image.data;
    paint(data,finish,angle,view,detail);
    // Resolve pigment into the base tint first. Blend this opaque texture
    // through the shell's alpha only once, including on the rear backing.
    for(let i=0;i<data.length;i+=4){
      const a=data[i+3]/255;
      data[i]=data[i]*a+(tint>>16)*(1-a);
      data[i+1]=data[i+1]*a+((tint>>8)&255)*(1-a);
      data[i+2]=data[i+2]*a+(tint&255)*(1-a);
      data[i+3]=255;
    }
    tile.pen.putImageData(tile.image,0,0);
    tile.finish=finish;tile.angle=angle;tile.tint=tint;
  }
  ctx.clip();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(tile.canvas,point.x-halfW,point.y-halfH,2*halfW,2*halfH);
}

// Character identity and finish are separate. Only actual roster entries
// with a supplied cast id may replace an ordinary close resident.
const named=id=>id==='gravy' || id==='tangy' || id==='spicy' || id==='dicey';
export function shellPeer(actor){
  return named(actor?.character) && !actor.ghost && !actor.vehicle && !actor.manualDrivingBody &&
    actor.kind!=='parked' && actor.kind!=='strawman' && actor.kind!=='approximation' &&
    !actor.parkedIn && !actor.approximate && !actor.wireCoarse;
}
const coil=ribbons.find(r=>r.finish==='spiral');
export function shellWorld(state,options){
  return state.mode==='play' && !options.openingCamera &&
    !state.demoCamera && !state.bonus && !state.actor.hollowSoulTraveler &&
    !state.drivingBodies?.mounted && !state.arcadeRide && !state.map.waitRoom;
}

export function createShellDisplay(T,own,software=false){
  const slots=[];
  let camera,range,count=0,sugar,master;
  function begin(lens,radius){
    camera=lens;range=radius;count=0;
  }
  function pose(index,id,actor,state,tint,finish,opacity,open=false){
    const slot=slots[index]??={root:new T.Group()};
    const root=slot.root,local=index===0;
    slot.id=id;slot.marbleFinish=finish;slot.tint=tint;
    slot.spinAngle=Number.isFinite(actor.spinAngle)?actor.spinAngle:0;
    if(id){
      // Pose one authoring rig, then copy only its live transforms. All
      // visible residents share the immutable triangle buffers, including
      // any beyond the four merged portrait disks in the near pass.
      master??=createCharacterShell(T,own);
      master.update(id,actor,state,tint,opacity);
      if(!slot.model){
        slot.model=master.group.clone();
        root.add(slot.model);
      }
      slot.model.visible=true;
      const heading=local || actor.lookX || actor.lookZ || actor.facing?eyeHeading(actor):0;
      slot.model.rotation.set(-(actor.lookPitch??0),heading,actor.lookRoll??0,'YXZ');
      for(let i=0;i<master.group.children.length;i++){
        const from=master.group.children[i],to=slot.model.children[i];
        to.visible=from.visible;
        if(!to.visible)continue;
        to.position.copy(from.position);to.quaternion.copy(from.quaternion);to.scale.copy(from.scale);
      }
    }else if(slot.model)slot.model.visible=false;
    if(finish==='spiral' && !open){
      if(!slot.sugar){
        sugar??=createSwirlSugar(T,own,coil);
        slot.sugar=sugar.clone();
        root.add(slot.sugar);
      }
      slot.sugar.visible=true;
      slot.sugar.rotation.y=-slot.spinAngle;
    }else if(slot.sugar)slot.sugar.visible=false;
    if(software){
      slot.root.updateMatrixWorld(true);
      slot.matrix??=new T.Matrix4();
      (slot.view??=new T.Matrix4()).copy(camera.matrixWorldInverse).setPosition(0,0,0);
    }else prepareShell(T,own,slot,local,opacity,camera.matrixWorld.elements);
    return slot;
  }
  function player(state,actor,center,tint,opacity){
    // The World has a finish even without a cast assignment. A movement
    // component, appearance slot or color never assigns a character.
    const member=state.castMember??state.actor.character;
    const id=named(member)?member:null,finish=marblePattern(actor.marbleFinish);
    if(!(opacity>0) || state.actor.ghost || (!id && (member!=null || finish!=='spiral')))return;
    const open=(id==='spicy' && (state.web?.mode==='swing' || state.web?.mode==='zip')) ||
      (id==='dicey' && state.diving===true);
    // Never fill a live aperture with the closed, reduced ball on pullback.
    if(!open && camera.position.distanceToSquared(center)>=(range+16)**2)return;
    return pose(0,id,state.actor,state,tint,finish,opacity,open);
  }
  function resident(actor,tint,finish){
    return pose(++count,actor.character,actor,null,tint,marblePattern(finish),1);
  }
  return {begin,player,resident};
}

// The rear pass already has world depth and the low stencil bits for map
// coverage. Consume one spare bit per covered sample, including at the lips
// and teeth. A second surface must never make the local .32 ink darker.
export function singleShellInk(T,material){
  material.transparent=true;material.depthWrite=false;
  material.stencilWrite=true;material.stencilFunc=T.EqualStencilFunc;
  material.stencilFuncMask=material.stencilWriteMask=128;
  material.stencilRef=0;material.stencilZPass=T.InvertStencilOp;
}

// The coil shader projects a three-dimensional point onto the facing
// hemisphere. Use its exact spin, depth test and 64-cell lookup for the
// piped triangles too. The mesh carries its own vertex colors and height.
function sugarInk(T,own,mesh,local){
  const ink=mesh.material=own(mesh.material.clone());
  if(local){singleShellInk(T,ink);mesh.renderOrder=-.5;}
  const paint=bindMarbleShell(T,own,ink),compile=ink.onBeforeCompile;
  ink.customProgramCacheKey=()=>'max/marble/piped-spiral';
  ink.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer);
    shader.vertexShader='varying float pipedHeight;\n'+shader.vertexShader
      .replace('vMarbleUV=vec2(.5)+vec2(.5,-.5)*normalize(normalMatrix*normal).xy;',`
        vec3 insidePoint=mat3(modelViewMatrix)*position/16.0;
        vMarbleUV=vec2(.5)+vec2(.5,-.5)*insidePoint.xy;
        pipedHeight=insidePoint.z;`)
      .replace('#include <project_vertex>',`
        vec4 mvPosition=modelViewMatrix[3];
        mvPosition.xyz+=16.0*vec3(insidePoint.xy,sqrt(max(0.,1.-dot(insidePoint.xy,insidePoint.xy))));
        gl_Position=projectionMatrix*mvPosition;`);
    shader.fragmentShader='varying float pipedHeight;\n'+shader.fragmentShader
      .replace(/if\(hit\.a> -1\.0\)\{[^}]*\}else amount=[^;]+;/,
        'if(hit.a>pipedHeight)discard;');
  };
  return paint;
}

function prepareShell(T,own,slot,local,opacity,view){
  if(slot.id){
    const parts=slot.model.children;
    if(!slot.skins){
      // Body, matching lips, then two unpigmented teeth. The source model
      // updates the tint by reference. Keep a stable program per finish
      // because the eye and rim bind their keys on first submission.
      slot.skins=[parts[0],parts[1]].map(mesh=>({base:mesh.material,variants:new Map()}));
      const fin=parts[3].material=parts[4].material=own(parts[3].material.clone());
      if(local){singleShellInk(T,fin);parts[3].renderOrder=parts[4].renderOrder=-.75;}
    }
    parts[3].material.opacity=opacity;
    const side=parts[0].visible?0:1,{base,variants}=slot.skins[side];
    let variant=variants.get(slot.marbleFinish);
    if(!variant){
      const ink=own(base.clone());
      if(local)singleShellInk(T,ink);
      variant={ink,paint:slot.marbleFinish && bindMarbleShell(T,own,ink)};
      if(side && variant.paint){
        // Split faces have flat normals. Use the fixed 16-unit outer pole
        // to recover positions about the center, including the moving lips.
        const compile=ink.onBeforeCompile,key=ink.customProgramCacheKey;
        ink.customProgramCacheKey=()=>key()+'/half';
        ink.onBeforeCompile=(shader,renderer)=>{
          compile(shader,renderer);
          shader.vertexShader=shader.vertexShader.replace('normalize(normalMatrix*normal).xy',
            '(mat3(modelViewMatrix)*(position/16.-vec3(1.,0.,0.))+normalize(modelViewMatrix[0].xyz)).xy');
        };
      }
      variants.set(slot.marbleFinish,variant);
    }
    variant.ink.color.set(slot.tint);
    variant.ink.opacity=opacity;
    variant.paint?.(slot,view);
    parts[side].material=variant.ink;
    if(side)parts[2].material=variant.ink;
  }
  if(slot.sugar?.visible){
    const mesh=slot.sugar.children[0];
    slot.pipe??=sugarInk(T,own,mesh,local);
    mesh.material.opacity=opacity;
    slot.pipe(slot,view);
  }
}

// Canvas uses the same posed triangle lists. Fit them to the existing
// projected footprint at two cells per unit, with room outside for the fins.
const span=size*1.5,finBit=1<<24,projected=new WeakMap(),pipeViews=new WeakMap();
function rasterPart(slot,mesh,width,zBuffer,inks,flag=0){
  const g=mesh.geometry,points=g.attributes.position.array,rgb=g.attributes.color?.array;
  const indices=g.index?.array,m=slot.matrix.multiplyMatrices(slot.view,mesh.matrixWorld).elements;
  let v=projected.get(g);
  if(!v){v=new Float32Array(points.length);projected.set(g,v);}
  for(let i=0;i<points.length;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2];
    v[i]=width/2-.5+2*(m[0]*x+m[4]*y+m[8]*z+m[12]);
    v[i+1]=width/2-.5-2*(m[1]*x+m[5]*y+m[9]*z+m[13]);
    v[i+2]=(m[2]*x+m[6]*y+m[10]*z+m[14])/16;
  }
  const n=indices?.length??points.length/3;
  for(let i=0;i<n;i+=3){
    const a=3*(indices?indices[i]:i),b=3*(indices?indices[i+1]:i+1),c=3*(indices?indices[i+2]:i+2);
    const x0=v[a],y0=v[a+1],x1=v[b]-x0,x2=v[c]-x0,y1=v[b+1]-y0,y2=v[c+1]-y0;
    const det=x1*y2-y1*x2;
    if(det>=0)continue;
    const left=Math.max(0,Math.ceil(Math.min(x0,v[b],v[c]))),right=Math.min(width-1,Math.max(x0,v[b],v[c]));
    if(left>right)continue;
    const top=Math.max(0,Math.ceil(Math.min(y0,v[b+1],v[c+1]))),bottom=Math.min(width-1,Math.max(y0,v[b+1],v[c+1]));
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      const u=((x-x0)*y2-(y-y0)*x2)/det,w=((y-y0)*x1-(x-x0)*y1)/det,t=1-u-w;
      if(u<0 || w<0 || t<0)continue;
      const z=t*v[a+2]+u*v[b+2]+w*v[c+2],k=y*width+x;
      if(z<=zBuffer[k])continue;
      zBuffer[k]=z;
      if(!rgb){inks[k]=0xffffff;continue;}
      const red=Math.round(255*(t*rgb[a]+u*rgb[b]+w*rgb[c]));
      const green=Math.round(255*(t*rgb[a+1]+u*rgb[b+1]+w*rgb[c+1]));
      const blue=Math.round(255*(t*rgb[a+2]+u*rgb[b+2]+w*rgb[c+2]));
      inks[k]=flag|(red<<16)|(green<<8)|blue;
    }
  }
}

function pipedFinish(slot,angle,view){
  const mesh=slot.sugar.children[0];
  let cache=pipeViews.get(mesh.geometry);
  if(!cache){
    cache={z:new Float32Array(depth.length),ink:new Uint32Array(depth.length)};
    pipeViews.set(mesh.geometry,cache);
  }
  if(rotated(cache,view) || cache.angle!==angle){
    projectFinish('spiral',Math.cos(angle),Math.sin(angle),view);
    rasterPart(slot,mesh,size,depth,pigment);
    cache.z.set(depth);cache.ink.set(pigment);cache.angle=angle;
  }else{depth.set(cache.z);pigment.set(cache.ink);}
}

function shellTile(doc){
  const canvas=doc.createElement('canvas');
  canvas.width=canvas.height=span;
  const pen=canvas.getContext('2d');
  return {canvas,pen,image:pen.createImageData(span,span),pattern:new Uint8Array(size*size*4),
    z:new Float32Array(span*span),inks:new Uint32Array(span*span),pose:new Float64Array(5*16)};
}
export function paintCharacterShell(ctx,slot,point,halfW,halfH,opacity,view){
  const frame=slot.frame??=shellTile(ctx.canvas.ownerDocument);
  const {pattern,z,inks,pose}=frame,parts=slot.model.children;
  const piped=Boolean(slot.sugar?.visible);
  let changed=rotated(frame,view) || frame.id!==slot.id || frame.tint!==slot.tint ||
    frame.finish!==slot.marbleFinish || frame.angle!==slot.spinAngle || frame.piped!==piped;
  for(let i=0;i<parts.length;i++)if(parts[i].visible){
    const elements=parts[i].matrixWorld.elements;
    for(let j=0;j<16;j++)if(pose[16*i+j]!==elements[j]){pose[16*i+j]=elements[j];changed=true;}
  }
  if(changed){
    frame.id=slot.id;frame.tint=slot.tint;frame.finish=slot.marbleFinish;
    frame.angle=slot.spinAngle;frame.piped=piped;
    paint(pattern,frame.finish,frame.angle,view,slot);
    z.fill(-Infinity);
    for(let i=0;i<parts.length;i++)if(parts[i].visible)
      rasterPart(slot,parts[i],span,z,inks,i<3?0:finBit);
    const data=frame.image.data,pad=(span-size)/2;
    for(let k=0;k<z.length;k++){
      const i=k*4;
      if(z[k]===-Infinity){data[i+3]=0;continue;}
      const color=inks[k],x=k%span-pad,y=Math.floor(k/span)-pad;
      const p=4*(y*size+x);
      // r128 applies vertex colors after the pigment mix. Teeth carry
      // independent ink, while lip colors multiply the cast's own tint.
      const fin=color&finBit,tint=fin?0xffffff:slot.tint;
      const a=fin || x<0 || x>=size || y<0 || y>=size?0:pattern[p+3]/255;
      data[i]=((color>>16)&255)*((tint>>16)*(1-a)+(a?pattern[p]*a:0))/255;
      data[i+1]=((color>>8)&255)*(((tint>>8)&255)*(1-a)+(a?pattern[p+1]*a:0))/255;
      data[i+2]=(color&255)*((tint&255)*(1-a)+(a?pattern[p+2]*a:0))/255;
      data[i+3]=255;
    }
    frame.pen.putImageData(frame.image,0,0);
  }
  ctx.save();ctx.globalAlpha*=opacity;ctx.imageSmoothingEnabled=false;
  const dx=halfW*span/size,dy=halfH*span/size;
  ctx.drawImage(frame.canvas,point.x-dx,point.y-dy,2*dx,2*dy);
  ctx.restore();
}
