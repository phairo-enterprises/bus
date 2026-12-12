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

// A twisted glass ribbon inside the sphere. Every horizontal slice has a
// finite width and depth. The back of a turn recedes behind the front rim.
// Cache the cross sections; spinning only rotates their X/Z components.
const coil=Array.from({length:size},(_,row)=>{
  const y=(row+.5)*2/size-1, r=Math.sqrt(Math.max(0,1-(y/.92)**2));
  const turn=y*Math.PI*1.65;
  return {x:r*Math.cos(turn),z:r*Math.sin(turn),r};
});

function paint(data,finish,angle,phase=null,speed=0){
  const c=Math.cos(angle),s=Math.sin(angle);
  // An angular sector measured from the top in the rotating frame. The tip
  // marks the exact fraction. A trailing glint survives full-pixel strides.
  const halfArc=Math.PI*(phase??0),midX=Math.sin(halfArc),midY=-Math.cos(halfArc);
  const tipX=.81*Math.sin(2*halfArc),tipY=-.81*Math.cos(2*halfArc);
  const tail=Math.cos(speed*Math.PI/2),width=.045+.075*speed;
  // A square equator between two unequal tips projects to four visible
  // triangular faces. Turn the equator in depth as the crystal spins.
  const extent=Math.max(Math.abs(c),Math.abs(s));
  const ridge=Math.abs(c)>Math.abs(s)?-s*Math.sign(c):c*Math.sign(s);
  function facet(side,top){
    const facing=extent+side*ridge,lateral=ridge-side*extent;
    const brightness=Math.max(0,Math.min(1,.28+.27*facing-.33*lateral+(top ? .18 : -.29)));
    return (Math.round(36+208*brightness)<<16) | (Math.round(30+222*brightness)<<8) |
      Math.round(97+158*brightness);
  }
  const topLeft=facet(1,true),topRight=facet(-1,true),bottomLeft=facet(1,false),bottomRight=facet(-1,false);
  for(let i=0;i<size*size;i++){
    const x=(i%size+.5)*2/size-1,y=(Math.floor(i/size)+.5)*2/size-1;
    const u=c*x+s*y,v=c*y-s*x,r2=x*x+y*y;
    const z=Math.sqrt(Math.max(0,1-r2));
    let ink=shadow,weight=0;
    if(finish!=='plain'){
      weight=.52*(1-z);
      if(finish==='spiral'){
        const slice=coil[Math.floor(i/size)];
        const depth=slice.z*c+slice.x*s;
        const center=.55*(slice.x*c-slice.z*s);
        const half=slice.r*(.19+.08*depth);
        const side=x-center;
        weight=.23*(1-z);
        if(Math.abs(side)<half){
          const edge=side/half;
          ink=edge<-.68?shine:edge>.55?0x0000ff:depth>0?0x00ffff:0x006bff;
          weight=.67+.29*depth;
        }
      }else if(finish==='glass'){
        // The rear strip bends away behind the front strip under the lens.
        const bend=.65*u*(1-u*u)+.12*z;
        if(Math.abs(v+bend)<.17*z){ink=0x185678;weight=.62;}
        if(Math.abs(v-bend)<.31*z){ink=v<bend?shine:shadow;weight=.8;}
      }else{
        const span=.58*(1-Math.abs(v)/(v<0 ? .76 : .61));
        if(Math.abs(u)<span*extent){
          const left=u<span*ridge;
          ink=v<0 ? (left?topLeft:topRight) : (left?bottomLeft:bottomRight);
          weight=.9;
        }
      }
      // Reflections stay on the glass while the interior rotates.
      if((x+.38)**2+2*(y+.56)**2<.045 || (x+.64)**2+(y+.32)**2<.006 ||
          (r2>.72 && r2<.83 && x>.25 && y>.32)){ink=shine;weight=.96;}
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

export function bindMarbleShell(T,own,material){
  let texture,lastFinish,lastAngle,lastPhase,lastSpeed;
  material.onBeforeCompile=shader=>{
    if(!material.map)return;
    // Project the same square used by Canvas onto the visible hemisphere.
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
      'vUv=vec2(.5)+vec2(.5,-.5)*normalize(normalMatrix*normal).xy;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 marble=texture2D(map,vUv);
      diffuseColor.rgb=mix(diffuseColor.rgb,marble.rgb,marble.a);`);
  };
  return actor=>{
    const phase=phaseOf(actor),speed=speedOf(actor),finish=finishOf(actor,phase);
    const angle=Number.isFinite(actor.spinAngle)?actor.spinAngle:0;
    if(finish && !texture)texture=own(new T.DataTexture(new Uint8Array(size*size*4),size,size));
    if(Boolean(material.map)!==Boolean(finish)){
      material.map=finish?texture:null;
      material.needsUpdate=true;
    }
    if(!finish || (finish===lastFinish && angle===lastAngle && phase===lastPhase && speed===lastSpeed))return;
    paint(texture.image.data,finish,angle,phase,speed);
    texture.needsUpdate=true;
    lastFinish=finish;lastAngle=angle;lastPhase=phase;lastSpeed=speed;
  };
}

const tiles=new WeakMap();
export function paintMarbleShell(ctx,actor,point,{halfW,halfH}){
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
  if(tile.finish!==finish || tile.angle!==angle || tile.tint!==tint || tile.phase!==phase || tile.speed!==speed){
    const data=tile.image.data;
    paint(data,finish,angle,phase,speed);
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
