import {createPixelSurfaceMaterial} from './pixel-surface.js';
import {createPlateMaterials} from './plate-materials.js?v=a2b309878af7';
import {createAvatarSurface} from './avatar-surface.js';
import {displayPixelRatio} from './plate-display.js';
import {createPlateFields, PLATE_UNITS_PER_METRE} from './plate-fields.js?v=b57fb30a1356';
import {createNearFieldPass} from './near-field-pass.js?v=bd36c08648c5';
import {PLATE_HZ} from './plate-movement.js';

// Plate maps supply positions in world pixels, with positive y downward.
// Collision stays on their prescribed movement plane. The camera, meshes,
// cabinet monitors and depth buffer live in an ordinary 3D coordinate system.
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const actorColor = 0x9bf5d8;
const activeColor = 0xffdb92;
const logoAspect = 1408 / 1029;

function makeAvatar(T, own) {
  const root = new T.Group();
  root.scale.setScalar(PLATE_UNITS_PER_METRE);
  const fill = own(new T.MeshBasicMaterial({color:actorColor, side:T.DoubleSide, transparent:true, opacity:.18, depthWrite:false}));
  const edge = own(new T.LineBasicMaterial({color:actorColor}));
  const triangles = own(new T.BufferGeometry());
  const positions = new T.BufferAttribute(new Float32Array(11 * 9), 3);
  positions.setUsage(T.DynamicDrawUsage);
  triangles.setAttribute('position', positions);
  const outline = own(new T.BufferGeometry());
  outline.setAttribute('position', positions);
  const indices = [];
  for (let i=0; i<33; i+=3) indices.push(i,i+1, i+1,i+2, i+2,i);
  outline.setIndex(indices);
  root.add(new T.Mesh(triangles,fill),new T.LineSegments(outline,edge));
  const head = own(new T.CylinderGeometry(.166,.205,.34,5));
  const skull = new T.Mesh(head, fill);
  const skullEdges = new T.LineSegments(own(new T.EdgesGeometry(head)),edge);
  skull.position.y = skullEdges.position.y = 1.66;
  root.add(skull, skullEdges);
  const eye = new T.Line(own(new T.BufferGeometry().setFromPoints([
    new T.Vector3(-.12,1.67,-.16), new T.Vector3(.12,1.67,-.16)
  ])), own(new T.LineBasicMaterial({color:0xf1fff4})));
  root.add(eye);
  // The existing World's Fastest body() mesh and walk cycle, in native units.
  function pose(shift) {
    const coords = positions.array;
    let index=0;
    const triangle = (a,b,c) => { coords.set(a,index); coords.set(b,index+3); coords.set(c,index+6); index+=9; };
    const limb = (a,b,r) => triangle([a[0]-r,a[1],a[2]], [a[0]+r,a[1]+.025,a[2]], b);
    limb([-.16,.81,0],[-.22,.43,shift],.11);
    limb([-.22,.45,shift],[-.26,.06,shift+.04],.072);
    limb([.16,.81,0],[.22,.43,-shift],.11);
    limb([.22,.45,-shift],[.26,.06,-shift+.04],.072);
    triangle([-.25,1.45,0],[.25,1.45,0],[0,.79,.10]);
    triangle([-.25,1.45,0],[0,.79,.10],[-.16,.83,-.09]);
    triangle([.25,1.45,0],[.16,.83,-.09],[0,.79,.10]);
    limb([-.28,1.4,0],[-.46,1.15,-shift],.085);
    limb([-.46,1.15,-shift],[-.51,.93,-shift-.07],.055);
    limb([.28,1.4,0],[.46,1.15,shift],.085);
    limb([.46,1.15,shift],[.51,.93,shift-.07],.055);
    positions.needsUpdate = true;
  }
  pose(0);
  return {root,pose};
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
  function addFloor(x,y,width,height,depth,z) {
    // Split long platforms for sight tests while retaining only their original
    // perimeter edges. The same platform still supplies the collision surface.
    const cells=Math.ceil(width/(PLATE_UNITS_PER_METRE*2)), size=width/cells;
    for (let i=0;i<cells;i++) {
      const tile=block(stage,x+(i+.5)*size,-y-height/2,z,size,height,depth,plateColor,null);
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
  scene.add(avatar.root);
  const avatarSurface=createAvatarSurface(T,renderer,avatar.root);
  scene.add(avatarSurface.object);
  let scopeBody = null, scopeAvatar = null, scopeSurface = null;
  function toggleObserver(state) {
    if (scopeBody) { scopeBody=null; return false; }
    if (state?.map?.id !== stageId || !state.actor) return false;
    scopeBody = {mapId:stageId,x:state.actor.x,y:state.actor.y,facing:state.actor.facing < 0 ? -1 : 1};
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
    scopeBody=null;
    freeCenter=null;
    slots=hub ? state.devices.map(d=>({id:d.id,name:d.name,x:d.x,y:d.y}))
      : [{id:'start',name:'Start',x:map.spawn[0],y:map.spawn[1]},
         ...(map.checkpoints||[]).map((g,i)=>({id:'gate-'+i,name:g.label||'Gate '+(i+1),x:g.x,y:g.y})),
         ...(map.exit?[{id:'finish',name:'Finish',x:map.exit[0],y:map.exit[1]}]:[])];
    shot=null;
    for(const [x,y,width] of map.platforms) {
      const thickness=hub?20:12,depth=hub?170:48;
      addFloor(x,y,width,thickness,depth,hub?-22:0);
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
  let previousWidth=0,previousHeight=0,previousScale=0,lastX=null,aimX=0,aimY=0;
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
    const targetY=-actor.y+32;
    aimX=snap?actor.x:aimX+(actor.x-aimX)*.19;
    aimY=snap?targetY:aimY+(targetY-aimY)*.16;
    lastX=actor.x;
    const distance=(w/h<.85?300:255)*(view==='close'?.7:view==='wide'?1.45:1);
    const cp=Math.cos(pitch);
    center.set(aimX,aimY,0);
    shot=view==='director'?findShot(actor.x,actor.y):null;
    if (shot) {
      const stationAngle=yaw-.95;
      camera.position.set(shot.x+distance*Math.sin(stationAngle)*cp,
        -shot.y+48+distance*Math.sin(pitch+.12),distance*Math.cos(stationAngle)*cp);
    } else if (view==='first') {
      const facing=actor.facing<0?-1:1;
      camera.position.set(actor.x,-actor.y+47,0);
      center.set(actor.x+facing*Math.cos(yaw)*cp*60,camera.position.y+Math.sin(pitch-.20)*60,-Math.sin(yaw)*cp*60);
    } else {
      if (view==='free') {
        if (!freeCenter) freeCenter=center.clone();
        center.copy(freeCenter);
      }
      camera.position.set(center.x+distance*Math.sin(yaw)*cp,center.y+distance*Math.sin(pitch),center.z+distance*Math.cos(yaw)*cp);
    }
    camera.lookAt(center);
    const title=map.id==='backup-strats'&&state.mode==='demo'&&!options.program;
    const horizontal=title?(w/h>1?.64:.57):.50;
    camera.setViewOffset(w,h,(.5-horizontal)*w,0,w,h);
    camera.updateMatrixWorld();
    const tick=options.reducedMotion?0:state.tick;
    const walking=Math.abs(actor.vx||0)>.05;
    const phase=Math.floor(tick/4);
    const time=phase/30;
    avatar.pose(walking?Math.sin(time*7)*.20:Math.sin(time*2)*.035);
    avatar.root.position.set(actor.x,-actor.y,0);
    avatar.root.rotation.y=-(actor.facing||1)*.60;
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
    if (view!=='first') avatarSurface.update(camera,(walking?'walk':'idle')+phase);
    avatarSurface.object.visible=view!=='first';
    const requestedScope = options.program ? state.observationAvatar : scopeBody;
    const scope = requestedScope && requestedScope.mapId===stageId && Number.isFinite(requestedScope.x) &&
      Number.isFinite(requestedScope.y) && [-1,1].includes(requestedScope.facing) ? requestedScope : null;
    if (scope) {
      if (!scopeAvatar) {
        scopeAvatar=makeAvatar(T,own);
        scene.add(scopeAvatar.root);
        scopeSurface=createAvatarSurface(T,renderer,scopeAvatar.root);
        scene.add(scopeSurface.object);
      }
      scopeAvatar.root.position.set(scope.x,-scope.y,0);
      scopeAvatar.root.rotation.y=-scope.facing*.60;
      scopeSurface.update(camera,'observer');
    }
    if (scopeSurface) scopeSurface.object.visible=Boolean(scope);
    fields.update(actor,state.tick/PLATE_HZ,camera,scope);
    nearPass.draw(scene,camera,fields.inspect().near>0);
  }
  function destroy() {
    if(disposed) return;
    disposed=true;
    canvas.removeEventListener('pointerdown',down);
    canvas.removeEventListener('pointermove',move);
    canvas.removeEventListener('lostpointercapture',release);
    setVideo(null);
    avatarSurface.dispose();
    scopeSurface?.dispose();
    nearPass.dispose();
    fields.dispose();
    for(const resource of transient) resource.dispose();
    for(const resource of fixed) resource.dispose();
    renderer.dispose();
  }
  return {draw,orbit,destroy,viewState,setView,fields,toggleObserver};
}
