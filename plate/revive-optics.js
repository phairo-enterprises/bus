import {unitsPerMetre} from './community-geometry.js';
import {VISION_WIDTH,VISION_HEIGHT,visionWallRadius} from './vision-volume.js';

// The scope samples a narrow frustum from a second optical origin. The
// observer camera may move around this projection without changing its aim.
const fieldOfView=22;
const tau=2*Math.PI;
const heading=a=>a.lookX || a.lookZ?Math.atan2(a.lookX,a.lookZ):(a.facing<0?-1:1)*Math.PI/2;

export function scopeEye(actor,aim,distance){
  return {x:actor.x+distance*aim.x,y:actor.y-distance*aim.y,z:(actor.z??0)+distance*aim.z,
    lookX:aim.x,lookY:aim.y,lookZ:aim.z,facing:aim.x<0?-1:1,fov:fieldOfView};
}

// Intersect the displayed ray with the requested sample sphere around the
// player. An elevated lens must keep the same landmark under the crosshair
// when the remote field opens. Detached views can miss that sphere entirely.
function remoteEye(actor,lens,aim,distance){
  if(!lens)return scopeEye(actor,aim,distance);
  const dir=lens.forward;
  const along=lens.x*dir.x-lens.y*dir.y+lens.z*dir.z;
  const lateralSquared=lens.x*lens.x+lens.y*lens.y+lens.z*lens.z-along*along;
  const chordSquared=distance*distance-Math.max(0,lateralSquared);
  if(chordSquared<0)return scopeEye(actor,dir,distance);
  const travel=Math.sqrt(chordSquared)-along;
  if(travel<0)return scopeEye(actor,dir,distance);
  const optic=scopeEye(actor,dir,travel);
  optic.x+=lens.x;optic.y+=lens.y;optic.z+=lens.z;optic.up=lens.up;
  return optic;
}

function projectPoint(basis,point,w,h){
  const x=point.x-basis.eye.x,y=point.y-basis.eye.y,z=point.z-basis.eye.z;
  const dot=axis=>x*axis.x+y*axis.y+z*axis.z;
  const depth=dot(basis.forward);
  if(depth<Math.max(1,basis.near) || depth>basis.far)return null;
  const focal=h/(2*Math.tan(basis.fov*Math.PI/360));
  return {x:w/2+focal*dot(basis.right)/depth,y:h/2-focal*dot(basis.up)/depth};
}

function inspectFields(canvas,basis,actor,range,wall,optic,bitmap){
  const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,w,h);
  function path(points,ink){
    ctx.beginPath();let connected=false;
    for(const p of points){
      const at=projectPoint(basis,p,w,h);
      if(at){if(connected)ctx.lineTo(at.x,at.y);else ctx.moveTo(at.x,at.y);}
      connected=Boolean(at);
    }
    ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.stroke();
  }
  const origin={x:actor.x,y:16-actor.y,z:actor.z??0},yaw=heading(actor);
  const sy=Math.sin(yaw),cy=Math.cos(yaw);
  function surface(radius,latitude,longitude,outer){
    const lateral=radius*Math.cos(latitude)*Math.cos(longitude)*(outer?VISION_WIDTH:1);
    const vertical=radius*Math.cos(latitude)*Math.sin(longitude)*(outer?VISION_HEIGHT:1);
    const forward=radius*Math.sin(latitude);
    return {x:origin.x+cy*lateral+sy*forward,y:origin.y+vertical,z:origin.z-sy*lateral+cy*forward};
  }
  for(const [r,color,outer] of [[range.centerDistance*unitsPerMetre,'#ffcd77',false],
      [range.middleDistance*unitsPerMetre,'#8affd1',false],[wall,'#91a2dc',true]]){
    path(Array.from({length:33},(_,i)=>surface(r,0,tau*i/32,outer)),color);
    for(const longitude of [0,Math.PI/2,Math.PI,Math.PI*1.5])
      path(Array.from({length:9},(_,i)=>surface(r,i*Math.PI/16,longitude,outer)),color);
  }
  if(!optic)return;
  const fieldSlope=Math.tan(optic.fov*Math.PI/360);
  const horizontal=Math.hypot(optic.lookX,optic.lookZ)||1;
  const right={x:-optic.lookZ/horizontal,y:0,z:optic.lookX/horizontal};
  const up={x:-right.z*optic.lookY,y:horizontal,z:right.x*optic.lookY};
  const eye={x:optic.x,y:16-optic.y,z:optic.z};
  function ring(d,a,r=d*fieldSlope){
    const side=r*Math.cos(a),lift=r*Math.sin(a);
    return {x:eye.x+d*optic.lookX+side*right.x+lift*up.x,
      y:eye.y+d*optic.lookY+lift*up.y,z:eye.z+d*optic.lookZ+side*right.z+lift*up.z};
  }
  path([origin,eye],'#f7d0f1');
  for(const a of [0,Math.PI/2,Math.PI,1.5*Math.PI])path([eye,ring(wall,a)],'#bb82ae');
  for(const [r,color] of [[range.centerDistance*unitsPerMetre,'#ffcd77'],[range.middleDistance*unitsPerMetre,'#8affd1'],[wall,'#cda5dd']]){
    const d=r/Math.sqrt(1+fieldSlope**2);
    path(Array.from({length:33},(_,i)=>ring(d,tau*i/32)),color);
  }
  // Place the optical image in the section at the far edge of its donut.
  // The image plane foreshortens and becomes edge-on under observer flight.
  const d=range.middleDistance*unitsPerMetre;
  const [left,rightEdge,top]=[Math.PI,0,Math.PI/2].map(a=>projectPoint(basis,ring(d,a),w,h));
  if(!left || !rightEdge || !top || !bitmap.width)return;
  const cx=(left.x+rightEdge.x)/2,cy2=(left.y+rightEdge.y)/2;
  ctx.save();
  ctx.transform((rightEdge.x-left.x)/2,(rightEdge.y-left.y)/2,cx-top.x,cy2-top.y,cx,cy2);
  ctx.beginPath();ctx.arc(0,0,1,0,tau);ctx.clip();
  ctx.drawImage(bitmap,-1,-1,2,2);
  ctx.restore();
}

export function createReviveOptics(sceneCanvas,createSensor){
  const doc=sceneCanvas.ownerDocument;
  let inspector,bitmap,sensor,enabled=false,focus=0,power=2,lastSample=-Infinity,lastMap;
  let alignedLens=null,peerLens=null;
  let headingOffset=0,pitch=0;
  function disposeSensor(){
    sensor?.destroy();sensor=null;bitmap?.remove();bitmap=null;
    lastSample=-Infinity;alignedLens=null;peerLens=null;lastMap=null;
  }
  function toggle(){
    enabled=!enabled;
    if(enabled){headingOffset=0;pitch=0;power=2;}
    else disposeSensor();
    return enabled;
  }
  function hide(){
    peerLens=null;
    if(inspector)inspector.hidden=true;
    if(bitmap)bitmap.hidden=true;
    lastSample=-Infinity;
  }
  function draw(state,renderer,time,show,feeds){
    const inspecting=renderer.viewState().view==='free';
    if(!show || !enabled && !inspecting){hide();return;}
    const basis=renderer.opticalBasis();
    if(!basis)return;
    const w=sceneCanvas.clientWidth,h=sceneCanvas.clientHeight;
    if(!w || !h){hide();return;}
    const ranges=renderer.fields.inspect(),actor=state.actor;
    let optic=null;
    if(enabled){
      if(!sensor){
        bitmap=doc.createElement('canvas');bitmap.setAttribute('aria-label','Maximal Revive scope');
        bitmap.width=bitmap.height=384;
        Object.assign(bitmap.style,{position:'absolute',left:'50%',top:'50%',transform:'translate(-50%, -50%)',
          pointerEvents:'none',borderRadius:'50%',border:'2px solid #b9e6ef',boxSizing:'border-box'});
        sceneCanvas.after(bitmap);sensor=createSensor(bitmap);
      }
      if(sensor){
        if(!inspecting){
          const dir=basis.forward;
          if(Math.hypot(dir.x,dir.z)>.001)headingOffset=Math.atan2(dir.x,dir.z)-heading(actor);
          pitch=Math.asin(Math.max(-1,Math.min(1,dir.y)));
          const aperture=Math.min(w,h)*.58;
          const fov=360/Math.PI*Math.atan(Math.tan(basis.fov*Math.PI/360)*aperture/(power*h));
          alignedLens={map:state.map,x:basis.eye.x-actor.x,y:16-basis.eye.y-actor.y,
            z:basis.eye.z-(actor.z??0),forward:dir,up:basis.up,fov};
        }
        const yaw=heading(actor)+headingOffset,cp=Math.cos(pitch);
        const aim={x:Math.sin(yaw)*cp,y:Math.sin(pitch),z:Math.cos(yaw)*cp};
        const lens=alignedLens?.map===state.map?alignedLens:null;
        if(focus===0){
          optic={...scopeEye(actor,lens?.forward??aim,0),fromLens:true};
          if(lens){optic.x+=lens.x;optic.y+=lens.y;optic.z+=lens.z;optic.up=lens.up;optic.fov=lens.fov;}
        }else {
          optic=remoteEye(actor,lens,aim,focus*(ranges.configured?.outer??ranges.middleDistance)*unitsPerMetre);
          if(power!==2)optic.fov=360/Math.PI*Math.atan(Math.tan(fieldOfView*Math.PI/360)*2/power);
        }
        peerLens=optic;
        const size=Math.max(1,Math.round(Math.min(w,h)*.58));
        const pixels=Math.min(1024,Math.round(size*(globalThis.devicePixelRatio||1)));
        if(bitmap.width!==pixels){bitmap.width=bitmap.height=pixels;lastSample=-Infinity;}
        if(lastMap!==state.map || time-lastSample>=1000/16){
          sensor.draw(state,{...feeds,opticalEye:optic,sampledOccupants:renderer.sampledOccupants?.()});lastSample=time;lastMap=state.map;
        }
        bitmap.style.width=bitmap.style.height=size+'px';bitmap.hidden=inspecting;
      }
    }
    if(!inspecting){if(inspector)inspector.hidden=true;return;}
    if(!inspector){
      inspector=doc.createElement('canvas');inspector.setAttribute('aria-label','Render field inspection');
      Object.assign(inspector.style,{position:'absolute',inset:'0',width:'100%',height:'100%',
        pointerEvents:'none',filter:'var(--world-fisheye,none)'});
      sceneCanvas.after(inspector);
    }
    if(inspector.width!==w || inspector.height!==h){inspector.width=w;inspector.height=h;}
    inspector.hidden=false;
    inspectFields(inspector,basis,actor,ranges,visionWallRadius(state.map),optic,bitmap);
  }
  return {toggle,draw,hide,get peerLens(){return peerLens;},get enabled(){return enabled;},get focus(){return focus;},get power(){return power;},
    setPower(value){
      if(!Number.isFinite(value))return;
      const next=Math.max(2,Math.min(16,value));
      if(next!==power){power=next;lastSample=-Infinity;}
    },
    setFocus(value){if([0,1.25,2,4,8,16].includes(value)){focus=value;lastSample=-Infinity;}},
    destroy(){disposeSensor();inspector?.remove();}};
}
