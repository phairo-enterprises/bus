import {unitsPerMetre} from './community-geometry.js';
import {atAvatarEye} from './plate-camera.js';
import {VISION_WIDTH,VISION_HEIGHT,visionWallRadius} from './vision-volume.js';

// The first-person scope samples a narrow frustum along the player's view.
const fieldOfView=22;
const tau=2*Math.PI;
const heading=a=>a.lookX || a.lookZ?Math.atan2(a.lookX,a.lookZ):(a.facing<0?-1:1)*Math.PI/2;

export function scopeEye(actor,aim,distance){
  return {x:actor.x+distance*aim.x,y:actor.y-distance*aim.y,z:(actor.z??0)+distance*aim.z,
    lookX:aim.x,lookY:aim.y,lookZ:aim.z,facing:aim.x<0?-1:1,fov:fieldOfView};
}

const eyeStop=5;
function atEye({view,zoom}){
  return atAvatarEye(view,zoom);
}

// Wheel, pinch and held keys stop at the naked eye. Only the scope command
// opens the optic. Zooming back out still returns to the same eye endpoint.
export function createScopeControls(renderer,optic,atFirstPerson,changed,available){
  function enable(active){
    if(active===optic.enabled || active && !available())return;
    if(active)atFirstPerson();
    optic.toggle();
    changed(active);
  }
  return {
    enable,
    read:()=>optic.enabled?eyeStop*optic.power:renderer.viewState().zoom,
    set(value){
      if(!Number.isFinite(value))return;
      if(optic.enabled && value<=eyeStop){enable(false);return;}
      if(optic.enabled)optic.setPower(value/eyeStop);
      else renderer.setZoom(Math.min(value,eyeStop));
    }
  };
}

// Intersect the displayed ray with the requested sample sphere around the
// player. An elevated lens must keep the same landmark under the crosshair
// when the remote field opens. Detached views can miss that sphere entirely.
function remoteEye(actor,lens,distance){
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

function inspectFields(canvas,basis,actor,range,wall){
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

}

export function createReviveOptics(sceneCanvas,createSensor){
  const doc=sceneCanvas.ownerDocument;
  let inspector,bitmap,sensor,enabled=false,focus=0,power=2,lastSample=-Infinity,lastMap;
  let peerLens=null;
  function disposeSensor(){
    sensor?.destroy();sensor=null;bitmap?.remove();bitmap=null;
    lastSample=-Infinity;peerLens=null;lastMap=null;
  }
  function toggle(){
    enabled=!enabled;
    if(enabled)power=2;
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
    if(!show || !inspecting && !(enabled && atEye(renderer.viewState()))){hide();return;}
    const basis=renderer.opticalBasis();
    if(!basis)return;
    const w=sceneCanvas.clientWidth,h=sceneCanvas.clientHeight;
    if(!w || !h){hide();return;}
    const ranges=renderer.fields.inspect(),actor=state.actor;
    let optic=null;
    if(enabled && !inspecting){
      if(!sensor){
        bitmap=doc.createElement('canvas');bitmap.setAttribute('aria-label','Maximal Revive scope');
        bitmap.width=bitmap.height=384;
        Object.assign(bitmap.style,{position:'absolute',left:'50%',transform:'translate(-50%, -50%)',zIndex:'2',
          pointerEvents:'none',borderRadius:'50%',border:'2px solid #b9e6ef',boxSizing:'border-box'});
        sceneCanvas.after(bitmap);sensor=createSensor(bitmap);
      }
      if(sensor){
        const aim=basis.forward,aperture=Math.min(w,h)*.58;
        const fov=360/Math.PI*Math.atan(Math.tan(basis.fov*Math.PI/360)*aperture/(power*h));
        const lens={x:basis.eye.x-actor.x,y:16-basis.eye.y-actor.y,
          z:basis.eye.z-(actor.z??0),forward:aim,up:basis.up};
        if(focus===0){
          optic={...scopeEye(actor,aim,0),fromLens:true,x:basis.eye.x,y:16-basis.eye.y,z:basis.eye.z,up:basis.up,fov};
        }else{
          optic=remoteEye(actor,lens,focus*(ranges.configured?.outer??ranges.middleDistance)*unitsPerMetre);
          if(power!==2)optic.fov=360/Math.PI*Math.atan(Math.tan(fieldOfView*Math.PI/360)*2/power);
        }
        peerLens=optic;
        const size=Math.max(1,Math.round(Math.min(w,h)*.58));
        const pixels=Math.min(1024,Math.round(size*(globalThis.devicePixelRatio||1)));
        if(bitmap.width!==pixels){bitmap.width=bitmap.height=pixels;lastSample=-Infinity;}
        if(lastMap!==state.map || time-lastSample>=1000/16){
          sensor.draw(state,{...feeds,opticalEye:optic,peers:feeds.scopePeers?.(state,optic)??feeds.peers,
            sampledOccupants:renderer.sampledOccupants?.()});lastSample=time;lastMap=state.map;
        }
        bitmap.style.top=((sceneCanvas.offsetTop||0)+h/2)+'px';
        bitmap.style.width=bitmap.style.height=size+'px';bitmap.hidden=false;
      }
    }
    if(!inspecting){if(inspector)inspector.hidden=true;return;}
    hide();
    if(!inspector){
      inspector=doc.createElement('canvas');inspector.setAttribute('aria-label','Render field inspection');
      Object.assign(inspector.style,{position:'absolute',inset:'0',width:'100%',height:'100%',
        pointerEvents:'none'});
      sceneCanvas.after(inspector);
    }
    if(inspector.width!==w || inspector.height!==h){inspector.width=w;inspector.height=h;}
    inspector.hidden=false;
    inspectFields(inspector,basis,actor,ranges,visionWallRadius(state.map));
  }
  return {toggle,draw,hide,get hasSensor(){return Boolean(sensor && peerLens);},get peerLens(){return peerLens;},get enabled(){return enabled;},get focus(){return focus;},get power(){return power;},
    setPower(value){
      if(!Number.isFinite(value))return;
      const next=Math.max(1,Math.min(16,value));
      if(next!==power){power=next;lastSample=-Infinity;}
    },
    setFocus(value){if([0,1.25,2,4,8,16].includes(value)){focus=value;lastSample=-Infinity;}},
    destroy(){disposeSensor();inspector?.remove();}};
}
