import {createPixelSurfaceMaterial} from './pixel-surface.js';
import {createPlateMaterials} from './plate-materials.js?v=a2b309878af7';
import {displayPixelRatio} from './plate-display.js';
import {createPlateFields, PLATE_UNITS_PER_METRE} from './plate-fields.js?v=spatial1';
import {createNearFieldPass, NEAR_FIELD_LAYER} from './near-field-pass.js?v=bd36c08648c5';
import {PLATE_HZ} from './plate-movement.js';

// Plate maps supply positions in world pixels, with positive y downward.
// Height is negative map y. The plate also carries feet and vision origins
// in z. Authored side-view courses keep their own movement rules.
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const actorColor = 0x9bf5d8;
const activeColor = 0xffdb92;
const logoAspect = 1408 / 1029;

function makeAvatar(T, own) {
  const root = new T.Group();
  // The shell's spherical character has a physical silhouette at every camera
  // angle. The existing near-field pass provides close-up pixels and depth.
  const radius = 16;
  const geometry = own(new T.SphereGeometry(radius, 24, 16));
  const surface = own(new T.MeshStandardMaterial({color:actorColor, flatShading:true,
    roughness:.72, metalness:.08, emissive:0x0b2829}));
  const sphere = new T.Mesh(geometry, surface);
  sphere.position.y = radius;
  sphere.layers.set(NEAR_FIELD_LAYER);
  root.add(sphere);
  return root;
}

function heading(actor) {
  return actor.lookX || actor.lookZ ? Math.atan2(actor.lookX,actor.lookZ) : (actor.facing<0?-1:1)*Math.PI/2;
}

export function createPlateRenderer(canvas) {
  const T = globalThis.THREE;
  if (!T) return null;
  let renderer;
  try {
    renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  } catch (error) {
    if (/creating WebGL context/i.test(error.message)) return null;
    throw error;
  }
  canvas.style.imageRendering='auto';
  const scene = new T.Scene();
  scene.background = new T.Color(0x101926);
  const camera = new T.PerspectiveCamera(46,1,1,18000);
  const fixed = new Set(), transient = new Set();
  const own = value => { fixed.add(value); return value; };
  const perMap = value => { transient.add(value); return value; };
  const stage = new T.Group();
  scene.add(stage);
  const skyLight = new T.HemisphereLight(0xc8e4ff,0x566078,1.0);
  scene.add(skyLight);
  const sun = new T.DirectionalLight(0xfff0da,1.15);
  sun.position.set(-.35,1,.65);
  scene.add(sun);
  const fields = createPlateFields(T, renderer, scene, stage, [skyLight,sun]);
  const nearPass = createNearFieldPass(T,renderer);
  const gl = renderer.getContext();
  const maxDisplaySide = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
  const box = own(new T.BoxGeometry(1,1,1));
  const boxEdges = own(new T.EdgesGeometry(box));
  const panel = own(new T.PlaneGeometry(1,1));
  const pickupShape = own(new T.OctahedronGeometry(1));
  const coinShape = own(new T.CylinderGeometry(1,1,.38,8));
  coinShape.rotateX(Math.PI/2);
  const material = createPlateMaterials(T,own);
  const galleryStone=own(new T.MeshStandardMaterial({color:0x223366,side:T.DoubleSide,
    roughness:1,flatShading:true}));
  const galleryFloor=own(new T.MeshStandardMaterial({color:0x25314d,roughness:.95,flatShading:true}));
  const backing = own(new T.MeshBasicMaterial({color:0x101820,side:T.DoubleSide,depthTest:true,depthWrite:true}));
  const markerEdges = new Map([[coinShape,own(new T.EdgesGeometry(coinShape))],
    [pickupShape,own(new T.EdgesGeometry(pickupShape))]]);
  function block(parent,x,y,z,w,h,d,face,edge=0xffffff) {
    const mesh=new T.Mesh(box,material(face));
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    if (edge !== null) mesh.add(new T.LineSegments(boxEdges,material(edge,'line')));
    parent.add(mesh);
    return mesh;
  }
  function plane(parent,x,y,z,w,h,mat) {
    const mesh=new T.Mesh(panel,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,1);
    parent.add(mesh);
    return mesh;
  }
  const floorEdges = new Map(), floorFaces = new Map();
  function addFloor(x,y,width,height,depth,z,solidFloor) {
    // Split long platforms for sight tests while retaining only their original
    // perimeter edges. The same platform still supplies the collision surface.
    const cells=Math.ceil(width/(PLATE_UNITS_PER_METRE*2)), size=width/cells;
    for (let i=0;i<cells;i++) {
      const tile=block(stage,x+(i+.5)*size,-y-height/2,z,size,height,depth,plateColor,null);
      if (solidFloor) tile.material=galleryFloor;
      const ends=(i===0?1:0)|(i===cells-1?2:0);
      if (!floorEdges.has(ends)) {
        // Internal end caps would show through the glass as extra vertical
        // panels. Keep only +X at the right endpoint and -X at the left.
        const faces=box.clone(), indices=[];
        for(const part of box.groups) {
          if ((part.materialIndex===0 && !(ends&2)) || (part.materialIndex===1 && !(ends&1))) continue;
          indices.push(...box.index.array.subarray(part.start,part.start+part.count));
        }
        faces.setIndex(indices); faces.clearGroups();
        floorFaces.set(ends,own(faces));
        const points=[];
        for(const a of [-.5,.5]) for(const b of [-.5,.5]) points.push(-.5,a,b,.5,a,b);
        for(const [bit,end] of [[1,-.5],[2,.5]]) if(ends&bit) {
          for(const side of [-.5,.5]) points.push(end,-.5,side,end,.5,side,end,side,-.5,end,side,.5);
        }
        const geometry=new T.BufferGeometry();
        geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
        floorEdges.set(ends,own(geometry));
      }
      tile.geometry=floorFaces.get(ends);
      tile.add(new T.LineSegments(floorEdges.get(ends),material(outlineColor,'line')));
    }
  }
  // The original shell encloses the scene in rings of twelve irregular,
  // triangulated facets. Run that cross-section along the existing plate.
  // Separate panels give avatar-based visibility real spatial bounds.
  function addCave(map) {
    const [start,floor,width]=map.platforms[0];
    const bands=Math.ceil(width/320), sides=12;
    const rings=[];
    for (let row=0;row<=bands;row++) {
      const ring=[];
      for (let i=0;i<sides;i++) {
        const angle=i*2*Math.PI/sides;
        const radius=1.08+.08*Math.sin(7*i+3*row);
        ring.push([start-230+row*(width+460)/bands+18*Math.sin(i+row),
          -floor+60+Math.cos(angle)*radius*225, -22+Math.sin(angle)*radius*320]);
      }
      rings.push(ring);
    }
    for (let row=0;row<bands;row++) for (let i=0;i<sides;i++) {
      const j=(i+1)%sides;
      const a=rings[row][i],b=rings[row+1][i],c=rings[row][j],d=rings[row+1][j];
      const face=perMap(new T.BufferGeometry());
      face.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...c,...b,...d],3));
      face.computeVertexNormals();
      stage.add(new T.Mesh(face,galleryStone));
    }
  }
  function sign(parent,text,x,y,z,w,h) {
    const bitmap=canvas.ownerDocument.createElement('canvas');
    bitmap.width=384; bitmap.height=64;
    const ctx=bitmap.getContext('2d');
    ctx.fillStyle='#dfede9'; ctx.font='bold 36px sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(text,192,33,360);
    const texture=perMap(new T.CanvasTexture(bitmap));
    const mat=perMap(new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:1/255,depthWrite:false}));
    plane(parent,x,y,z,w,h,mat);
  }
  const avatar=makeAvatar(T,own);
  scene.add(avatar);
  let scopeBody = null, scopeAvatar = null;
  function toggleObserver(state) {
    if (scopeBody) { scopeBody=null; return false; }
    if (state?.map?.id !== stageId || !state.actor) return false;
    const {x,y,z,lookX,lookZ,facing}=state.actor;
    scopeBody = {mapId:stageId,x,y,z,lookX,lookZ,facing:facing < 0 ? -1 : 1};
    return true;
  }
  let disposed=false, logoMaterial=null;
  own(new T.TextureLoader().load(new URL('./plate-logo.png',import.meta.url).href, texture => {
    if (!disposed) {
      logoMaterial=own(createPixelSurfaceMaterial(T,texture));
      logoMaterial.polygonOffset=true;
      logoMaterial.polygonOffsetFactor=logoMaterial.polygonOffsetUnits=-1;
    }
  }));
  let videoSource=null, videoTexture=null, videoMaterial=null;
  let stageId=null, coinObjects=[], gateObjects=[], screens=[];
  let secret=null, dash=null, sweeper=null;
  const outlineColor=0xffffff, plateColor=0x254049, cabinetColor=0x223366;
  function cabinet(device) {
    const group=new T.Group();
    group.position.set(device.x,-device.y,-42);
    stage.add(group);
    const small=device.kind==='handheld';
    const faceZ=12, w=small?56:48, displayWidth=small?29:37;
    if (small) {
      block(group,0,14,0,12,28,12,plateColor,outlineColor);
      block(group,0,49,0,w,43,24,cabinetColor,outlineColor);
    } else {
      block(group,0,21,0,43,42,35,cabinetColor,outlineColor);
      block(group,0,46,4,54,8,37,cabinetColor,outlineColor);
      block(group,0,75,0,w,50,24,cabinetColor,outlineColor);
    }
    const centerY=small?49:75;
    const shell=group.children.slice();
    plane(group,0,centerY,faceZ+.12,displayWidth,displayWidth/logoAspect,backing);
    const screen=plane(group,0,centerY,faceZ+.22,displayWidth,displayWidth/logoAspect,backing);
    sign(group,device.name,0,small?64:94,faceZ+.15,w-2,small?6:7);
    const focus = block(group,0,2,0,w+5,2,small?27:40,activeColor);
    screens.push({id:device.id,slot:device.slot,screen,width:displayWidth,focus,shell,selected:null});
  }
  function gate(x,y,label) {
    const group=new T.Group();
    group.position.set(x,-y,-6);
    stage.add(group);
    const body=0x425963;
    block(group,-19,26,0,3,52,6,body);
    block(group,19,26,0,3,52,6,body);
    const lintel=block(group,0,55,0,42,8,6,body);
    if(label) sign(group,label,0,55,3.1,40,7);
    return lintel;
  }
  function marker(shape,color,x,y,size) {
    const mesh=new T.Mesh(shape,material(color));
    mesh.add(new T.LineSegments(markerEdges.get(shape),material(color,'line')));
    mesh.position.set(x,-y+14,0);
    mesh.scale.setScalar(size);
    stage.add(mesh);
    return mesh;
  }
  const plateModes = [['follow','Third person'],['director','Director camera'],['close','Close follow'],['wide','Wide follow'],
    ['first','First person'],['free','Free camera']];
  const cameraStore = 'max.plate.camera.v1';
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(cameraStore)) || {}; } catch {}
  let view = plateModes.some(([id])=>id===stored.mode) ? stored.mode : 'follow';
  const pins = Object.assign(Object.create(null),stored.slots);
  let slots = [], shot = null, freeCenter = null;
  function viewState() {
    return {modes:plateModes,view,slots,slot:pins[stageId] || 'auto',active:shot?.name || ''};
  }
  function setView(mode, slot) {
    if (!plateModes.some(([id])=>id===mode)) return;
    if (mode !== view) freeCenter=null;
    view=mode;
    if (slot !== undefined && (slot === 'auto' || slots.some(s=>s.id===slot))) pins[stageId]=slot;
    try {localStorage.setItem(cameraStore,JSON.stringify({mode:view,slots:pins}));} catch {}
    shot=null;
  }
  function findShot(x,y) {
    const pinned=slots.find(s=>s.id===pins[stageId]);
    if (pinned || !slots.length) return pinned || null;
    const dist=s=>Math.hypot(x-s.x,y-s.y);
    let next=slots[0];
    for(const s of slots) if(dist(s)<dist(next)) next=s;
    return shot && dist(shot)<=dist(next)+12 ? shot : next;
  }

  function build(state) {
    stage.clear();
    for(const resource of transient) resource.dispose();
    transient.clear();
    const {map}=state,hub=map.id==='backup-strats';
    scene.background.setHex(hub ? 0x080812 : 0x101926);
    skyLight.color.setHex(hub ? 0xb0a4da : 0xc8e4ff);
    sun.color.setHex(hub ? 0xc2a8e4 : 0xfff0da);
    if (hub) addCave(map);
    scopeBody=null;
    freeCenter=null;
    slots=hub ? state.devices.map(d=>({id:d.id,name:d.name,x:d.x,y:d.y}))
      : [{id:'start',name:'Start',x:map.spawn[0],y:map.spawn[1]},
         ...(map.checkpoints||[]).map((g,i)=>({id:'gate-'+i,name:g.label||'Gate '+(i+1),x:g.x,y:g.y})),
         ...(map.exit?[{id:'finish',name:'Finish',x:map.exit[0],y:map.exit[1]}]:[])];
    shot=null;
    for(const [x,y,width] of map.platforms) {
      const thickness=hub?20:12;
      const depth=map.space ? map.space.maxZ-map.space.minZ : hub?170:48;
      const z=map.space ? (map.space.maxZ+map.space.minZ)/2 : hub?-22:0;
      addFloor(x,y,width,thickness,depth,z,hub);
    }
    screens=[]; gateObjects=[]; coinObjects=[];
    if(hub) for(const device of state.devices) cabinet(device);
    for(const checkpoint of map.checkpoints||[]) gateObjects.push(gate(checkpoint.x,checkpoint.y,checkpoint.label));
    if(map.exit) gate(...map.exit,'Finish').material=material(activeColor);
    for(const coin of map.coins||[]) coinObjects.push({x:coin.x,y:coin.y,object:marker(coinShape,activeColor,coin.x,coin.y,6)});
    secret=map.secret?marker(pickupShape,actorColor,...map.secret,7):null;
    dash=map.pickup?marker(pickupShape,activeColor,...map.pickup.position,9):null;
    sweeper=map.sweeper?block(stage,0,0,0,32,14,22,0xb56049,0xf4ad7e):null;
    fields.indexStage();
    stageId=map.id;
  }
  function setVideo(source) {
    if(source===videoSource) return;
    videoMaterial?.dispose(); videoTexture?.dispose();
    videoSource=source;
    videoTexture=source ? (source.tagName==='VIDEO'?new T.VideoTexture(source):new T.CanvasTexture(source)) : null;
    videoMaterial=videoTexture?new T.MeshBasicMaterial({map:videoTexture,polygonOffset:true,
      polygonOffsetFactor:-1,polygonOffsetUnits:-1}):null;
  }
  let yaw=.32,pitch=.20,drag=null;
  const center=new T.Vector3();
  let previousWidth=0,previousHeight=0,previousScale=0,lastX=null,aimX=0,aimY=0,aimZ=0;
  function orbit(dx,dy) {
    yaw=(yaw-dx*.008)%(Math.PI*2);
    pitch=clamp(pitch+dy*.006,-.12,1.12);
  }
  function down(event) {
    if(event.button!==0 || drag) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  }
  function move(event) {
    if(drag?.id!==event.pointerId) return;
    const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
    if (view==='free' && freeCenter && event.shiftKey) {
      freeCenter.x -= dx*Math.cos(yaw);
      freeCenter.z += dx*Math.sin(yaw);
      freeCenter.y += dy;
    } else orbit(dx,dy);
    drag.x=event.clientX; drag.y=event.clientY;
  }
  function release(event) { if(drag?.id===event.pointerId) drag=null; }
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('lostpointercapture',release);
  function draw(state,options={}) {
    if(disposed || !state?.map || !state.actor) return;
    const {map,actor}=state;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h) return;
    const ratio=displayPixelRatio(w,h,globalThis.devicePixelRatio,maxDisplaySide);
    const resized=w!==previousWidth||h!==previousHeight||ratio!==previousScale;
    if(resized) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w,h,false);
      previousWidth=w; previousHeight=h; previousScale=ratio;
    }
    const reset=stageId!==map.id;
    if(reset) build(state);
    const snap=reset||lastX===null||Math.abs(actor.x-lastX)>140||options.reducedMotion;
    const hub=map.id==='backup-strats', actorZ=actor.z??0;
    const followHub=hub && ['follow','close','wide'].includes(view);
    // Frame both the standing sphere and the selected cabinet face.
    const targetY=-actor.y+(followHub?44:hub?28:32);
    aimX=snap?actor.x:aimX+(actor.x-aimX)*.19;
    aimY=snap?targetY:aimY+(targetY-aimY)*.16;
    aimZ=snap?actorZ:aimZ+(actorZ-aimZ)*.19;
    lastX=actor.x;
    const hubDistance=followHub ? (w/h<.85?234:195) : (w/h<.85?175:145);
    const distance=(hub ? hubDistance : (w/h<.85?300:255))*(view==='close'?.7:view==='wide'?1.45:1);
    const cp=Math.cos(pitch);
    center.set(aimX,aimY,aimZ);
    shot=view==='director'?findShot(actor.x,actor.y):null;
    if (shot) {
      const stationAngle=yaw-.95;
      camera.position.set(shot.x+distance*Math.sin(stationAngle)*cp,
        -shot.y+48+distance*Math.sin(pitch+.12),distance*Math.cos(stationAngle)*cp);
    } else if (view==='first') {
      const look=heading(actor)+yaw-.32;
      camera.position.set(actor.x,-actor.y+22,actorZ);
      center.set(actor.x+Math.sin(look)*cp*60,camera.position.y+Math.sin(pitch-.20)*60,actorZ+Math.cos(look)*cp*60);
    } else {
      if (view==='free') {
        if (!freeCenter) freeCenter=center.clone();
        center.copy(freeCenter);
      }
      camera.position.set(center.x+distance*Math.sin(yaw)*cp,center.y+distance*Math.sin(pitch),center.z+distance*Math.cos(yaw)*cp);
    }
    camera.lookAt(center);
    camera.setViewOffset(w,h,0,0,w,h);
    camera.updateMatrixWorld();
    const tick=options.reducedMotion?0:state.tick;
    const phase=Math.floor(tick/4);
    const time=phase/30;
    avatar.position.set(actor.x,-actor.y,actorZ);
    avatar.children[0].rotation.set(actorZ/16,0,-actor.x/16);
    avatar.visible=view!=='first';
    if(secret) secret.visible=!!state.secret;
    if(dash) dash.visible=!!state.pickup;
    if(sweeper&&state.sweeper) sweeper.position.set(state.sweeper.x,-state.sweeper.y+7,0);
    for(const coin of coinObjects) {
      coin.object.visible=!!state.race?.pickups.some(p=>p.x===coin.x&&p.y===coin.y);
      coin.object.rotation.y=time*1.6;
    }
    for(const [i,gate] of gateObjects.entries()) {
      gate.material=material(i===state.race?.gateIndex?activeColor:0x628381);
    }
    setVideo(options.screenSource||null);
    const sourceWidth=videoSource?.videoWidth || videoSource?.width;
    const sourceHeight=videoSource?.videoHeight || videoSource?.height;
    const sourceAspect=sourceWidth && sourceHeight ? sourceWidth/sourceHeight : logoAspect;
    for(const monitor of screens) {
      const selected=monitor.id===state.selectedDeviceId;
      if(monitor.selected!==selected) {
        for(const part of monitor.shell) {
          part.material=material(part.material.color.getHex(),'face',selected);
          part.children[0].material=material(outlineColor,'line',selected);
        }
        monitor.selected=selected;
      }
      monitor.focus.visible=selected;
      const content=videoMaterial || (monitor.slot!==null && logoMaterial);
      monitor.screen.visible=Boolean(content);
      if(content) monitor.screen.material=content;
      monitor.screen.scale.x=Math.min(monitor.width,monitor.width/logoAspect*sourceAspect);
      monitor.screen.scale.y=monitor.screen.scale.x/sourceAspect;
    }
    const requestedScope = options.program ? state.observationAvatar : scopeBody;
    const scope = requestedScope && requestedScope.mapId===stageId && Number.isFinite(requestedScope.x) &&
      Number.isFinite(requestedScope.y) && [-1,1].includes(requestedScope.facing) ? requestedScope : null;
    if (scope) {
      if (!scopeAvatar) {
        scopeAvatar=makeAvatar(T,own);
        scene.add(scopeAvatar);
      }
      scopeAvatar.position.set(scope.x,-scope.y,scope.z??0);
    }
    if (scopeAvatar) scopeAvatar.visible=Boolean(scope);
    fields.update(actor,state.tick/PLATE_HZ,camera,scope);
    nearPass.draw(scene,camera,fields.inspect().near>0 || avatar.visible || Boolean(scope));
  }
  function destroy() {
    if(disposed) return;
    disposed=true;
    canvas.removeEventListener('pointerdown',down);
    canvas.removeEventListener('pointermove',move);
    canvas.removeEventListener('lostpointercapture',release);
    setVideo(null);
    nearPass.dispose();
    fields.dispose();
    for(const resource of transient) resource.dispose();
    for(const resource of fixed) resource.dispose();
    renderer.dispose();
  }
  return {draw,orbit,destroy,viewState,setView,fields,toggleObserver};
}
