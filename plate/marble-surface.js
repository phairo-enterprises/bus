// A single tint overlay for the existing shell. Alpha here is the amount
// of pigment in the glass. The shell's visibility and opacity stay separate.
const size=64;
const shadow=0x102035,shine=0xf6ffff;

export function marblePattern(finish){
  if(finish==='glass' || finish==='spiral' || finish==='crystal')return finish;
}

function phaseOf(actor){
  if(Number.isFinite(actor?.pixelPhase))return actor.pixelPhase-Math.floor(actor.pixelPhase);
  if(Number.isFinite(actor?.spinAngle) || Number.isFinite(actor?.speedRatio))return 0;
  return null;
}
function speedOf(actor){
  return Number.isFinite(actor?.speedRatio)?Math.min(1,Math.max(0,actor.speedRatio)):0;
}
function finishOf(actor,phase){
  return marblePattern(actor?.marbleFinish)??(phase===null?null:'plain');
}

// Project a handful of colored facets inside the existing flat image. The
// pigment lives in world axes, independent of the player's look direction.
// The shell keeps its original size, opacity, depth and number of draws.
const studio=[1,0,0,0,0,1,0,0,0,0,1];
const facets={spiral:[],glass:[],crystal:[]};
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
  for(let i=0;i<=36;i++){
    const u=i/36,y=(2*u-1)*.89,r=Math.sqrt(1-y*y),a=(u-.5)*turns*2*Math.PI+offset;
    const row=profile.map(([width,side])=>[
      r*(width*Math.cos(a)-side*Math.sin(a)),y,r*(width*Math.sin(a)+side*Math.cos(a))
    ]);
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

function paint(data,finish,angle,phase=null,speed=0,m=studio){
  const c=Math.cos(angle),s=Math.sin(angle);
  // An angular sector measured from the top in the rotating frame. The tip
  // marks the exact fraction. A trailing glint survives full-pixel strides.
  const halfArc=Math.PI*(phase??0),midX=Math.sin(halfArc),midY=-Math.cos(halfArc);
  const tipX=.81*Math.sin(2*halfArc),tipY=-.81*Math.cos(2*halfArc);
  const tail=Math.cos(speed*Math.PI/2),width=.045+.075*speed;
  const interior=Boolean(facets[finish]);
  if(interior)projectFinish(finish,c,s,m);
  // The same key light as the court, expressed in image coordinates.
  const light=i=>(-.35*m[i]+m[i+1]+.65*m[i+2])/Math.sqrt(1.545);
  const lx=light(0),ly=-light(4),lz=light(8);
  const half=Math.sqrt(Math.max(1e-6,2+2*lz));
  for(let i=0;i<size*size;i++){
    const x=(i%size+.5)*2/size-1,y=(Math.floor(i/size)+.5)*2/size-1;
    const u=c*x+s*y,v=c*y-s*x,r2=x*x+y*y;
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
    if(phase!==null && r2>.36 && r2<1){
      const radius=Math.sqrt(r2),edge=Math.abs(radius-.81);
      const tip=(u-tipX)**2+(v-tipY)**2;
      const arc=phase>0 && u*midX+v*midY>=-radius*midY;
      const trail=u<0 && -v>radius*tail;
      if(tip<(width+.07)**2 || ((arc || trail) && edge<width+.04)){
        const atTip=tip<(width+.035)**2;
        const streak=edge<width && (arc || trail);
        ink=atTip || streak ? shine : shadow;
        weight=atTip || !streak ? 1 : arc ? .72+.28*speed : speed;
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
    paint(frame.pattern,name,0,null,0,view);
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

export function bindMarbleShell(T,own,material){
  let texture,lastFinish,lastAngle,lastPhase,lastSpeed;
  const cache={};
  material.onBeforeCompile=shader=>{
    if(!material.map)return;
    // Project the same square used by Canvas onto the visible hemisphere.
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
      'vUv=vec2(.5)+vec2(.5,-.5)*normalize(normalMatrix*normal).xy;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 marble=texture2D(map,vUv);
      diffuseColor.rgb=mix(diffuseColor.rgb,marble.rgb,marble.a);`);
  };
  return (actor,view)=>{
    const phase=phaseOf(actor),speed=speedOf(actor),finish=finishOf(actor,phase);
    const angle=Number.isFinite(actor.spinAngle)?actor.spinAngle:0;
    if(finish && !texture)texture=own(new T.DataTexture(new Uint8Array(size*size*4),size,size));
    if(Boolean(material.map)!==Boolean(finish)){
      material.map=finish?texture:null;
      material.needsUpdate=true;
    }
    if(!finish || (!rotated(cache,view) && finish===lastFinish && angle===lastAngle && phase===lastPhase && speed===lastSpeed))return;
    paint(texture.image.data,finish,angle,phase,speed,view);
    texture.needsUpdate=true;
    lastFinish=finish;lastAngle=angle;lastPhase=phase;lastSpeed=speed;
  };
}

const tiles=new WeakMap();
export function paintMarbleShell(ctx,actor,point,{halfW,halfH},view){
  const phase=phaseOf(actor),speed=speedOf(actor),finish=finishOf(actor,phase);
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
  if(rotated(tile,view) || tile.finish!==finish || tile.angle!==angle || tile.tint!==tint || tile.phase!==phase || tile.speed!==speed){
    const data=tile.image.data;
    paint(data,finish,angle,phase,speed,view);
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
    tile.finish=finish;tile.angle=angle;tile.tint=tint;tile.phase=phase;tile.speed=speed;
  }
  ctx.clip();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(tile.canvas,point.x-halfW,point.y-halfH,2*halfW,2*halfH);
}
