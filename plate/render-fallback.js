import {buildCourt} from './arcade-court.js?v=local-world-20261202-2';
import {buildWorldLandmarks} from './world-landmarks.js?v=local-world-20261202-2';
import {buildWorldActivity} from './activities-world.js?v=local-world-20261202-2';
import {cabinetArtwork} from './court-signage.js';
import {createAvatarVision} from './avatar-vision.js';
import {readMiddleDistance, NEAR_METRES} from './plate-display.js';
import {PLATE_UNITS_PER_METRE as unit} from './plate-fields.js';
import {BASIS_SCALE} from './plate-movement.js?v=local-world-20261202-2';
import {createCameraAim} from './camera-aim.js';
import {addHollowSoulFloor} from './hollow-soul-floor.js';

const modes=[['follow','Third person'],['director','Director camera'],['close','Close follow'],['wide','Wide follow'],['first','First person'],['free','Free camera']];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const bearing=actor=>actor.lookX || actor.lookZ ? Math.atan2(actor.lookX,actor.lookZ) : (actor.facing<0?-1:1)*Math.PI/2;

// The simulation and command surfaces remain the plate's. Only the final projection
// changes when WebGL context creation fails. Static map vertices are transformed once.
export function createFallbackRenderer(canvas,{onCabinet,onScreen,onLandmark,canControl=()=>true}={}) {
  const T=globalThis.THREE;
  if (!T) return null;
  let surface=canvas, ctx=surface.getContext('2d');
  if (!ctx) {
    // A partially initialized WebGL context can lock the original canvas. Keep
    // it as the existing input target underneath a non-interactive drawing layer.
    surface=canvas.ownerDocument.createElement('canvas');
    surface.setAttribute('aria-hidden','true');
    Object.assign(surface.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
    ctx=surface.getContext('2d');
    if (!ctx) return null;
    canvas.after(surface);
  }
  const camera=new T.PerspectiveCamera(48,1,1,16000), viewProjection=new T.Matrix4();
  const aimCamera=createCameraAim(T,camera);
  const resources=new Set(), own=value=>{resources.add(value);return value;};
  const vision=createAvatarVision({retentionSeconds:0});
  let all=[], mapId, roomSignature, updateActivity, scope=null, marks=[], targets=[];
  let insetAnchor=null;
  let yaw=0,pitch=.33,zoom=1,view='follow',free=null,arrival=null,body=null,middle=readMiddleDistance();
  let saved = {};
  try { saved=JSON.parse(localStorage.getItem('max.plate.camera.v1')) || {}; } catch {}
  const slotsByMap=Object.assign(Object.create(null),saved.slots);
  if(modes.some(([id])=>id===saved.mode))view=saved.mode;
  let lastDraw=-Infinity, dirty=true, stations=[], shot=null;
  function setView(id,slot) {
    if (!modes.some(([mode])=>mode===id)) return;
    if(view!==id){free=null;zoom=1;}
    view=id;dirty=true;
    if(slot==='auto' || stations.some(s=>s.id===slot))slotsByMap[mapId]=slot;
    try {localStorage.setItem('max.plate.camera.v1',JSON.stringify({mode:view,slots:slotsByMap}));} catch {}
  }
  function orbit(dx,dy) {
    if(Number.isFinite(dx))yaw=(yaw-dx*.008)%(Math.PI*2);
    if(Number.isFinite(dy))pitch=(pitch+dy*.006)%(Math.PI*2);
    dirty=true;
  }
  function setZoom(n) {if(Number.isFinite(n))zoom=clamp(n,.10,5);dirty=true;}
  function disposeMap() {
    for (const item of resources) item.dispose?.();
    resources.clear();vision.clear();all=[];marks=[];targets=[];
  }
  function build(state) {
    disposeMap();
    const stage=new T.Group(), box=own(new T.BoxGeometry(1,1,1));
    const material=color=>own(new T.MeshBasicMaterial({color}));
    function block(parent,x,y,z,w,h,d,color) {
      const mesh=new T.Mesh(box,material(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
    }
    if (state.mapId==='backup-strats') {
      buildCourt(T,stage,own,box,state.map.space);
      buildWorldLandmarks(T,stage,own,state.map.worldLayout);
      for (const d of state.devices) {
        const group=new T.Group();group.position.set(d.x,-d.y,d.z);group.rotation.y=d.yaw;
        group.userData.cabinetId=d.id;stage.add(group);
        const small=d.kind==='handheld';
        block(group,0,small?14:22,0,small?14:43,small?28:44,small?12:35,0x294046);
        block(group,0,small?49:71,0,small?56:48,small?43:56,24,0x304355);
        if(!small)block(group,0,45,3,54,8,37,0x426269);
        const screen=new T.Sprite(own(new T.SpriteMaterial({map:cabinetArtwork(T,canvas.ownerDocument,d,own).map})));
        screen.userData.cabinetScreen=true;screen.position.set(0,small?49:74,12.3);
        screen.scale.set(36,26,1);group.add(screen);
      }
    } else if (state.map.room) {
      const {floor,width,depth,landmarks,barriers}=state.map.room;
      if (!addHollowSoulFloor(T,stage,own,state.map.room,material)) {
        block(stage,width/2,-floor-6,depth/2,width,12,depth,0x314732);
      }
      for (const mark of landmarks) block(stage,mark.x,-floor+12,mark.z,6,24,6,0xbc9462);
      for (const {from,to} of barriers) {
        const x=to.x-from.x, z=to.z-from.z;
        if (x || z) block(stage,from.x+x/2,-floor+18,from.z+z/2,Math.hypot(x,z),6,6,0xb87845)
          .rotation.y=Math.atan2(-z,x);
      }
    } else if (!state.map.space) {
      for (const [x,y,w] of state.map.platforms) block(stage,x+w/2,-y-6,0,w,12,48,0x476271);
      for (const p of [...(state.map.checkpoints||[]),...(state.map.passages||[]),...(state.map.exit?[{x:state.map.exit[0],y:state.map.exit[1]}]:[])]) {
        for (const dx of [-19,19])block(stage,p.x+dx,-p.y+26,-6,3,52,6,0xe9ba70);
        block(stage,p.x,-p.y+54,-6,42,6,6,0xe9ba70);
      }
    }
    updateActivity=state.map.worldActivity ? buildWorldActivity(T,stage,own,box,state.map,canvas.ownerDocument) : null;
    stage.updateMatrixWorld(true);
    const v=new T.Vector3();
    stage.traverse(object=>{
      if (!object.isMesh && !object.isLineSegments && !object.isSprite) return;
      let id=null,action=null;
      for(let p=object;p;p=p.parent) {
        if (p.userData.cabinetId) {id=p.userData.cabinetId;action=onCabinet;}
        if (p.userData.landmarkId) {id=p.userData.landmarkId;action=onLandmark;}
      }
      const center=object.getWorldPosition(new T.Vector3());
      const item={object,center,id,action,points:[],indices:[],scales:null};
      if(object.userData.translatedActivity)item.lastPosition=object.position.clone();
      if(object.isSprite) item.scales=object.getWorldScale(new T.Vector3());
      else {
        const geo=object.geometry, positions=geo.getAttribute('position');
        for(let i=0;i<positions.count;i++) item.points.push(v.fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld).clone());
        item.indices=geo.index?.array ?? item.points.map((_,i)=>i);
        geo.computeBoundingSphere();
        center.copy(geo.boundingSphere.center).applyMatrix4(object.matrixWorld);
      }
      const bounds=new T.Box3().setFromObject(object);
      item.bounds=bounds;
      all.push(item);
    });
    stations=state.devices?.length ? state.devices : [
      {id:'start',name:'Start',x:state.map.spawn[0],y:state.map.spawn[1],z:0},
      ...(state.map.checkpoints||[]).map((g,i)=>({id:'gate-'+i,name:g.label||'Gate '+(i+1),x:g.x,y:g.y,z:0})),
      ...(state.map.exit?[{id:'finish',name:'Finish',x:state.map.exit[0],y:state.map.exit[1],z:0}]:[])
    ];
    if (mapId!==state.mapId) arrival=null;
    if (mapId!==state.mapId || state.mapId!=='backup-strats') {free=null;scope=null;}
    mapId=state.mapId;roomSignature=state.map.room?.signature ?? state.map.worldLayout?.signature;dirty=true;
  }

  const direction=new T.Vector3(), center=new T.Vector3();
  function draw(state,options={}) {
    if(!state?.map||!state.actor) return;
    if(mapId!==state.mapId || roomSignature!==(state.map.room?.signature ?? state.map.worldLayout?.signature))build(state);
    const a=state.actor, w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const now=performance.now();
    if(!dirty && now-lastDraw<1000/24 && surface.width===w && surface.height===h)return;
    dirty=false;lastDraw=now;
    if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
    if(arrival!==state.arrival){arrival=state.arrival;yaw=state.map.space || state.map.room?bearing(a)+Math.PI:.32;free=null;}
    center.set(a.x,-a.y+31,a.z||0);
    if(view==='free'){free??=center.clone();center.copy(free);}
    const cp=Math.cos(pitch), sy=Math.sin(yaw), cy=Math.cos(yaw);
    const dist=(view==='close'?205:view==='wide'?490:325)/zoom;
    camera.aspect=w/h;camera.fov=view==='first'?52/Math.sqrt(zoom):52;camera.updateProjectionMatrix();
    const tracking=view==='director' && stations.length>0;
    if(view==='first'){
      camera.position.set(a.x,-a.y+24,a.z||0);
      center.copy(camera.position).add(direction.set(-sy*cp,Math.sin(pitch-.33),-cy*cp));
    }else if(tracking) {
      const distance=p=>Math.hypot(a.x-p.x,a.y-p.y,(a.z||0)-(p.z||0));
      shot=stations.find(s=>s.id===slotsByMap[mapId]) || stations.reduce((nearest,s)=>distance(s)<distance(nearest)?s:nearest);
      const angle=yaw-.95;
      camera.position.set(shot.x+dist*Math.sin(angle)*cp,-shot.y+48+dist*Math.sin(pitch+.12),(shot.z||0)+dist*Math.cos(angle)*cp);
    }else camera.position.copy(center).add(direction.set(sy*cp,Math.sin(pitch),cy*cp).multiplyScalar(dist));
    aimCamera(center,tracking?yaw-.95:yaw,tracking);
    camera.updateMatrixWorld();viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const m=viewProjection.elements;
    const project=p=>{
      const x=p.x,y=p.y,z=p.z,d=m[3]*x+m[7]*y+m[11]*z+m[15];
      return d<1?null:{x:(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d)*w/2,
        y:(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*h/2,d};
    };
    const focal=h/2/Math.tan(camera.fov*Math.PI/360);
    const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#466778');grad.addColorStop(.57,'#a3b6b5');grad.addColorStop(1,'#304b52');
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    const queue=[];targets=[];marks=[];
    body={x:a.x/unit,y:1-a.y/unit,z:(a.z||0)/unit,heading:bearing(a)};
    const observers=[body,...(scope?[{x:scope.x/unit,y:1-scope.y/unit,z:scope.z/unit,heading:bearing(scope)}]:[])];
    updateActivity?.(state.worldActivity?.completedGates||0,state.worldActivity,a);
    const nearest=new T.Vector3(), origin=new T.Vector3();
    for(const item of all) {
      const {object,points,indices,id}=item;
      if (!object.visible) continue;
      if (item.lastPosition && !item.lastPosition.equals(object.position)) {
        object.updateWorldMatrix(true,false);
        item.bounds.setFromObject(object);
        if (object.isSprite) item.center.copy(object.position);
        else {
          const geometry=object.geometry, positions=geometry.getAttribute('position');
          item.center.copy(geometry.boundingSphere.center).applyMatrix4(object.matrixWorld);
          for (let i=0;i<points.length;i++) points[i].fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld);
        }
        item.lastPosition.copy(object.position);
      }
      let distance=Infinity;
      for(const observer of observers) {
        origin.set(observer.x*unit,observer.y*unit,observer.z*unit);
        item.bounds.clampPoint(origin,nearest).multiplyScalar(1/unit);
        const seen=vision.observe(item,nearest,[observer],now/1000);
        if(seen.current)distance=Math.min(distance,seen.distance);
      }
      if(!Number.isFinite(distance))continue;
      if(id)marks.push({x:item.center.x/unit,z:item.center.z/unit,field:distance<NEAR_METRES?'near':distance<middle?'donut':'orb',cabinet:Boolean(item.action===onCabinet),selected:id===state.selectedDeviceId});
      const projectedCenter=project(item.center);
      if(distance>middle && id){
        if(!projectedCenter)continue;
        if(object.isSprite)queue.push({d:projectedCenter.d,point:projectedCenter,r:2,color:'#c4b9a7'});
        continue;
      }
      const material=object.material;
      if(object.isSprite) {
        if(!projectedCenter)continue;
        const feed=object.userData.cabinetScreen && (options.screenFeed?.(id)?.image || options.screenSource);
        const picture=feed||material.map?.image;
        item.screenActive=Boolean(feed);
        if(picture)queue.push({d:projectedCenter.d,point:projectedCenter,picture,w:focal*item.scales.x/projectedCenter.d,h:focal*item.scales.y/projectedCenter.d,item});
        continue;
      }
      const verts=points.map(project), line=object.isLineSegments, stride=line?2:3;
      const color='#'+material.color.getHexString(), opacity=material.opacity??1;
      for(let i=0;i<indices.length;i+=stride) {
        const p=verts[indices[i]],q=verts[indices[i+1]],r=line?null:verts[indices[i+2]];
        if(!p||!q||(!line&&!r))continue;
        if(r && material.side!==T.DoubleSide && (q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)>=0)continue;
        if(Math.max(p.x,q.x,r?.x??q.x)<0||Math.min(p.x,q.x,r?.x??q.x)>w||Math.max(p.y,q.y,r?.y??q.y)<0||Math.min(p.y,q.y,r?.y??q.y)>h)continue;
        queue.push({d:line?(p.d+q.d)/2:(p.d+q.d+r.d)/3,p,q,r,color,opacity,item});
      }
    }
    function ball(actor,color,radius=16,isActor=false) {
      if(!actor)return;
      const p=project({x:actor.x,y:-actor.y+radius,z:actor.z||0});
      if(p)queue.push({d:p.d,point:p,r:radius*focal/p.d,color,sphere:isActor});
    }
    const inset=project({x:a.x-58*Math.sin(body.heading),y:-a.y+10,z:(a.z||0)-58*Math.cos(body.heading)});
    const screenActor=project({x:a.x,y:-a.y+16,z:a.z||0});
    insetAnchor=!options.mapPrimary && ['follow','wide','close'].includes(view) && inset && screenActor
      ? {x:inset.x,y:Math.max(inset.y,screenActor.y)} : null;
    if(view!=='first')ball(a,'#79cbb6',16,true);
    for(const peer of state.peers||[]) {
      const seen=vision.observe(peer.id,{x:peer.x/unit,y:1-peer.y/unit,z:peer.z/unit},observers,now/1000);
      if(seen.current)ball(peer,'#82bcdb',16,true);
    }
    for (const marker of state.markers || []) {
      if (marker.kind==='shot') ball({...marker,y:marker.y-14},'#ffbd6e',3);
      else ball(marker,marker.kind==='drop'?'#8aead5':'#e7ba59',7);
    }
    for(const coin of state.race?.pickups||[])ball(coin,'#ffce74',6);
    if(state.pickup)ball({x:state.pickup.position[0],y:state.pickup.position[1]},'#ffce74',9);
    ball(state.secret,'#77efd2',7);ball(state.sweeper,'#cb785b',11);
    queue.sort((a,b)=>b.d-a.d);
    for(const f of queue) {
      const p=f.point;
      if(f.picture) {
        ctx.drawImage(f.picture,p.x-f.w/2,p.y-f.h/2,f.w,f.h);
        if(f.item.id)targets.push({item:f.item,l:p.x-f.w/2,r:p.x+f.w/2,t:p.y-f.h/2,b:p.y+f.h/2});
      } else if(p) {
        let paint=f.color;
        if(f.sphere) {
          paint=ctx.createRadialGradient(p.x-f.r*.36,p.y-f.r*.4,0,p.x,p.y,f.r);
          paint.addColorStop(0,'#d0ffea');paint.addColorStop(.58,f.color);paint.addColorStop(1,'#28504f');
        }
        ctx.fillStyle=paint;ctx.beginPath();ctx.arc(p.x,p.y,f.r,0,Math.PI*2);ctx.fill();
      } else {
        ctx.globalAlpha=f.opacity;ctx.beginPath();ctx.moveTo(f.p.x,f.p.y);ctx.lineTo(f.q.x,f.q.y);
        if(f.r) {ctx.lineTo(f.r.x,f.r.y);ctx.closePath();ctx.fillStyle=f.color;ctx.fill();}
        else {ctx.strokeStyle=f.color;ctx.stroke();}
        ctx.globalAlpha=1;
        if(f.r)targets.push(f);
      }
    }
  }
  function pick(x,y) {
    const cross=(a,b)=>(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);
    for(let i=targets.length-1;i>=0;i--){
      const f=targets[i];
      const inside=f.p?((cross(f.p,f.q)>=0&&cross(f.q,f.r)>=0&&cross(f.r,f.p)>=0)||(cross(f.p,f.q)<=0&&cross(f.q,f.r)<=0&&cross(f.r,f.p)<=0))
        :x>=f.l&&x<=f.r&&y>=f.t&&y<=f.b;
      if(inside){if(f.item.id)(f.item.screenActive && onScreen ? onScreen : f.item.action)?.(f.item.id);return;}
    }
  }
  const listeners=new AbortController(), signal=listeners.signal;
  const contacts=new Map();
  let pinch=null;
  const span=()=>{const [a,b]=contacts.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));};
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!canControl()||contacts.size>=2)return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,moved:false});
    if(contacts.size===2){
      for(const touch of contacts.values())touch.moved=true;
      pinch={span:span(),zoom};
    }
    try{canvas.setPointerCapture(e.pointerId);}catch{}
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    const dragging=contacts.get(e.pointerId);
    if(!dragging)return;
    const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
    dragging.x=e.clientX;dragging.y=e.clientY;
    if(pinch){setZoom(pinch.zoom*span()/pinch.span);return;}
    if(Math.hypot(e.clientX-dragging.ox,e.clientY-dragging.oy)>5)dragging.moved=true;
    if(dragging.moved){
      if(e.shiftKey && free){free.x-=dx*Math.cos(yaw);free.z+=dx*Math.sin(yaw);free.y+=dy;dirty=true;}
      else orbit(dx,dy);
    }
  },{signal});
  const release=e=>{
    const touch=contacts.get(e.pointerId);
    if(!touch)return;
    const rect=canvas.getBoundingClientRect();
    if(e.type==='pointerup'&&!touch.moved&&canControl())pick(e.clientX-rect.left,e.clientY-rect.top);
    contacts.delete(e.pointerId);pinch=null;
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release,{signal});
  window.addEventListener('blur',()=>{contacts.clear();pinch=null;},{signal});
  canvas.addEventListener('wheel',e=>{if(canControl()){e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.0018));}},{signal,passive:false});
  const fields={
    inspect:()=>({middleDistance:middle,observer:scope}),
    setDistance(value){middle=value;dirty=true;},
    mapSnapshot:()=>({primary:body&&{x:body.x,z:body.z,yaw:body.heading},
      secondary:scope&&{x:scope.x/unit,z:scope.z/unit,yaw:bearing(scope)},bearing:yaw+Math.PI,marks})
  };
  return {draw,orbit,setZoom,setView,fields,mapAnchor:()=>insetAnchor,
    movementBasis:(id=mapId,sequence=arrival)=>id===mapId && sequence===arrival && view!=='free' && view!=='director'
      ? {rightX:Math.round(Math.cos(yaw)*BASIS_SCALE),rightZ:Math.round(-Math.sin(yaw)*BASIS_SCALE)} : null,
    viewState:()=>({modes,view,zoom,slots:stations,slot:slotsByMap[mapId] || 'auto',active:view==='director'?shot?.name:''}),resetView(){setView('follow');setZoom(1);pitch=.33;arrival=null;},
    toggleObserver(state){scope=scope?null:{...state.actor,mapId:state.mapId};dirty=true;return Boolean(scope);},
    destroy(){listeners.abort();disposeMap();if(surface!==canvas)surface.remove();}
  };
}
