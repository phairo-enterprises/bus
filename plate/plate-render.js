import {createAvatarSurface} from './avatar-surface.js';
import {createPixelSurfaceMaterial} from './pixel-surface.js';
import {createPlateMaterials} from './plate-materials.js?v=a2b309878af7';
import {displayPixelRatio} from './plate-display.js';
import {createPlateFields, PLATE_UNITS_PER_METRE} from './plate-fields.js?v=void-20261202-1';
import {createNearFieldPass, NEAR_FIELD_LAYER} from './near-field-pass.js?v=bd36c08648c5';
import {PLATE_HZ, BASIS_SCALE} from './plate-movement.js?v=void-20261202-1';
import {buildCourt, court} from './arcade-court.js?v=void-20261202-1';
import {buildWorldLandmarks} from './world-landmarks.js?v=void-20261202-1';
import {buildWorldActivity} from './activities-world.js?v=local-world-20261202-2';
import {createSessionBadges} from './session-badges.js';
import {cabinetArtwork, courtLabels} from './court-signage.js?v=hollow-cabinet-1';
import {AVATAR_HALF_ANGLE} from './avatar-vision.js?v=arcade-playability-1';
import {createCameraAim} from './camera-aim.js';
import {addHollowSoulFloor} from './hollow-soul-floor.js';
import {platesInBounds,solidsInBounds} from './tectonic-plates.js?v=void-20261202-1';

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

  root.add(sphere);
  return root;
}

function heading(actor) {
  return actor.lookX || actor.lookZ ? Math.atan2(actor.lookX,actor.lookZ) : (actor.facing<0?-1:1)*Math.PI/2;
}

export function createPlateRenderer(canvas, {onCabinet, onLandmark, onScreen, canControl=()=>true}={}) {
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
  const aimCamera = createCameraAim(T,camera);
  const fixed = new Set(), transient = new Set();
  const own = value => { fixed.add(value); return value; };
  const perMap = value => { transient.add(value); return value; };
  const stage = new T.Group();
  scene.add(stage);
  const sky=new T.Mesh(own(new T.SphereGeometry(1,24,12)),own(new T.ShaderMaterial({
    side:T.BackSide,depthTest:false,depthWrite:false,
    vertexShader:'varying vec3 direction; void main(){direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec3 direction;
      void main(){
        float altitude=normalize(direction).y;
        vec3 mist=vec3(.66,.69,.65), upper=vec3(.15,.26,.34), lower=vec3(.26,.34,.36);
        vec3 skyColor=mix(mist,upper,smoothstep(-.025,.44,altitude));
        gl_FragColor=vec4(mix(skyColor,lower,smoothstep(.0,.48,-altitude)),1.);
      }`
  })));
  sky.renderOrder=-2000; sky.scale.setScalar(10000); scene.add(sky);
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
          if (part.materialIndex===3 || (part.materialIndex===0 && !(ends&2)) ||
              (part.materialIndex===1 && !(ends&1))) continue;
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
  scene.add(avatar);
  const avatarImage=createAvatarSurface(T,renderer,avatar,{bodyHeight:32,frameHeight:36,lights:[skyLight,sun]});
  scene.add(avatarImage.object);
  const sightPoints=[];
  for (const side of [-1,1]) {
    const x=Math.sin(side*AVATAR_HALF_ANGLE)*88;
    const z=Math.cos(AVATAR_HALF_ANGLE)*88;
    sightPoints.push(x,-9,z,x,13,z);
    for (let i=0;i<4;i++) {
      const start=side*(AVATAR_HALF_ANGLE-i*.11), end=start-side*.06;
      sightPoints.push(88*Math.sin(start),1,88*Math.cos(start),88*Math.sin(end),1,88*Math.cos(end));
    }
  }
  const sightGeometry=own(new T.BufferGeometry());
  sightGeometry.setAttribute('position',new T.Float32BufferAttribute(sightPoints,3));
  const sightBoundary=new T.LineSegments(sightGeometry,own(new T.LineBasicMaterial({
    color:0x84f7e5,transparent:true,opacity:.85,depthWrite:false
  })));
  scene.add(sightBoundary);
  const insetPoint=new T.Vector3(), avatarPoint=new T.Vector3();
  let insetAnchor=null;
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
  const screenMaterials = new Map();
  const signage=courtLabels(T,canvas);
  let stageId=null, roomLayout=null, plateLayout=null, spatialStage=false, updateActivity=null, coinObjects=[], gateObjects=[], screens=[];
  const peers=new Map();
  const roomMarkers=new Map();
  const markerStyle={loot:[0xe7ba59,7,10],drop:[0x8aead5,7,10],shot:[0xffbd6e,3,17]};
  const badges=createSessionBadges(T,canvas.ownerDocument);
  const ghostSurface=own(new T.MeshStandardMaterial({color:0xbeb6ff,emissive:0x302757,
    roughness:.72,flatShading:true,transparent:true,opacity:.45,depthWrite:false}));
  function placePeers(poses) {
    const present=new Set();
    for (const peer of poses) {
      if (peer.id==null || ![peer.x,peer.y,peer.z].every(Number.isFinite)) continue;
      present.add(peer.id);
      let body=peers.get(peer.id);
      if (!body) {
        body=avatar.clone();
        body.visible=true;
        stage.add(body);
        fields.trackObject(body);
        peers.set(peer.id,body);
      }
      body.children[0].material=peer.ghost ? ghostSurface : avatar.children[0].material;
      body.position.set(peer.x,-peer.y,peer.z);
      badges.update(body,peer);
      body.children[0].rotation.set(peer.z/16,0,-peer.x/16);
    }
    for (const [id,body] of peers) {
      if (present.has(id)) continue;
      badges.remove(body);
      fields.untrackObject(body);
      stage.remove(body);
      peers.delete(id);
    }
  }
  function placeRoomMarkers(markers) {
    const present=new Set();
    for (const {id,kind,x,y,z} of markers) {
      const style=markerStyle[kind];
      if (!style) continue;
      present.add(id);
      const [color,size,height]=style;
      let mesh=roomMarkers.get(id);
      if (!mesh) {
        mesh=new T.Mesh(pickupShape,material(color));
        mesh.scale.setScalar(size);
        stage.add(mesh);
        fields.trackObject(mesh);
        roomMarkers.set(id,mesh);
      }
      mesh.position.set(x,-y+height,z);
    }
    for (const [id,mesh] of roomMarkers) {
      if (present.has(id)) continue;
      fields.untrackObject(mesh);
      stage.remove(mesh);
      roomMarkers.delete(id);
    }
  }
  let secret=null, dash=null, sweeper=null;
  const outlineColor=0xffffff, plateColor=0x254049, cabinetColor=0x223366;
  function cabinet(device) {
    const group=new T.Group();
    group.userData.cabinetId=device.id;
    group.position.set(device.x,-device.y,device.z);
    group.rotation.y=device.yaw;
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
    const enamel=perMap(new T.MeshStandardMaterial({color:0x22363c,roughness:.8,metalness:.2}));
    // Opaque enclosures separate the display from the scenery. Preserve the
    // original wire shells and selection treatment around the enclosure.
    const core=new T.Mesh(box,enamel);
    core.position.y=small?48:54; core.scale.set(w-3,small?39:83,small?21:18);
    group.add(core);
    const accent=perMap(new T.MeshBasicMaterial({color:device.color}));
    plane(group,0,small?29:18,small?11:10,w-4,2.5,accent);
    plane(group,0,centerY,faceZ+.12,displayWidth,displayWidth/logoAspect,backing);
    const screen=plane(group,0,centerY,faceZ+.22,displayWidth,displayWidth/logoAspect,backing);
    const marqueeY=small?68:98;
    plane(group,0,marqueeY,faceZ+.12,w-5,2.2,accent);
    const idle=cabinetArtwork(T,canvas.ownerDocument,device,perMap);
    signage.build(device);
    const focus = block(group,0,2,0,w+5,2,small?27:40,activeColor);
    const monitor={id:device.id,slot:device.slot,screen,width:displayWidth,focus,shell,selected:null,device,group,idle};
    group.userData.prepareFarCapture=()=>updateScreen(monitor);
    screens.push(monitor);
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
  const avatarCameraModes=new Set(['follow','close','wide','first']);
  const cameraStore = 'max.plate.camera.v1';
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(cameraStore)) || {}; } catch {}
  let view = plateModes.some(([id])=>id===stored.mode) ? stored.mode : 'follow';
  let zoom=1, resetFraming=false;
  const pins = Object.assign(Object.create(null),stored.slots);
  let slots = [], shot = null, freeCenter = null;
  function viewState() {
    return {modes:plateModes,view,slots,slot:pins[stageId] || 'auto',active:shot?.name || '',zoom};
  }
  function setView(mode, slot) {
    if (!plateModes.some(([id])=>id===mode)) return;
    if (mode !== view) {freeCenter=null; zoom=1;}
    view=mode;
    if (slot !== undefined && (slot === 'auto' || slots.some(s=>s.id===slot))) pins[stageId]=slot;
    try {localStorage.setItem(cameraStore,JSON.stringify({mode:view,slots:pins}));} catch {}
    shot=null;
  }
  function setZoom(value) {
    if (Number.isFinite(value)) zoom=clamp(value,.10,5);
  }
  function resetView() {
    setView('follow');
    setZoom(1);
    resetFraming=true;
  }
  function findShot(x,y,z) {
    const pinned=slots.find(s=>s.id===pins[stageId]);
    if (pinned || !slots.length) return pinned || null;
    const dist=s=>Math.hypot(x-s.x,y-s.y,z-(s.z??0));
    let next=slots[0];
    for(const s of slots) if(dist(s)<dist(next)) next=s;
    return shot && dist(shot)<=dist(next)+12 ? shot : next;
  }

  function build(state) {
    stage.clear();
    signage.clear();
    for(const resource of transient) resource.dispose();
    transient.clear();
    const {map}=state,hub=map.id==='backup-strats';
    spatialStage=Boolean(map.space || map.room);
    sky.visible=Boolean(map.space);
    scene.background.setHex(hub ? 0x627781 : 0x101926);
    skyLight.color.setHex(hub ? 0xe2f2ef : 0xc8e4ff);
    sun.color.setHex(hub ? 0xffdbab : 0xfff0da);
    if (hub) {
      buildCourt(T,stage,perMap,box,map.space);
      buildWorldLandmarks(T,stage,perMap,map.worldLayout);
    }
    const authoredTerrain=new Set(stage.children);
    badges.clear();
    peers.clear();
    roomMarkers.clear();
    updateActivity=map.worldActivity ? buildWorldActivity(T,stage,perMap,box,map,canvas.ownerDocument) : null;
    if (!hub || stageId!==map.id) {
      scopeBody=null;
      freeCenter=null;
    }
    slots=hub ? state.devices.map(d=>({id:d.id,name:d.name,x:d.x,y:d.y,z:d.z}))
      : [{id:'start',name:'Start',x:map.spawn[0],y:map.spawn[1]},
         ...(map.checkpoints||[]).map((g,i)=>({id:'gate-'+i,name:g.label||'Gate '+(i+1),x:g.x,y:g.y})),
         ...(map.exit?[{id:'finish',name:'Finish',x:map.exit[0],y:map.exit[1]}]:[])];
    shot=null;
    const beforeTerrain=stage.children.length;
    if (map.room) {
      const {floor,width,depth,landmarks,barriers}=map.room;
      if (!addHollowSoulFloor(T,stage,perMap,map.room,material)) {
        block(stage,width/2,-floor-6,depth/2,width,12,depth,0x314732,null).userData.staticGround=true;
      }
      for (const mark of landmarks) {
        block(stage,mark.x,-floor+12,mark.z,6,24,6,0xbc9462,null);
        if (mark.label) sign(stage,mark.label,mark.x,-floor+34,mark.z,112,19);
      }
      for (const {from,to} of barriers) {
        const x=to.x-from.x, z=to.z-from.z;
        if (x || z) block(stage,from.x+x/2,-floor+18,from.z+z/2,Math.hypot(x,z),6,6,0xb87845,null)
          .rotation.y=Math.atan2(-z,x);
      }
    } else if (!spatialStage) for(const [x,y,width] of map.platforms) addFloor(x,y,width,12,48,0);
    for(const object of stage.children.slice(beforeTerrain))authoredTerrain.add(object);
    screens=[]; gateObjects=[]; coinObjects=[];
    if(hub) for(const device of state.devices) cabinet(device);
    for(const checkpoint of map.checkpoints||[]) gateObjects.push(gate(checkpoint.x,checkpoint.y,checkpoint.label));
    if(map.exit) gate(...map.exit,'Finish').material=material(activeColor);
    for(const p of map.passages || []) gate(p.x,p.y,p.label);
    for(const coin of map.coins||[]) coinObjects.push({x:coin.x,y:coin.y,object:marker(coinShape,activeColor,coin.x,coin.y,6)});
    secret=map.secret?marker(pickupShape,actorColor,...map.secret,7):null;
    dash=map.pickup?marker(pickupShape,activeColor,...map.pickup.position,9):null;
    sweeper=map.sweeper?block(stage,0,0,0,32,14,22,0xb56049,0xf4ad7e):null;
    const layoutKey=JSON.stringify([map.id,map.room?.signature,map.worldLayout?.signature,
      skyLight.color.getHex(),sun.color.getHex()]);
    fields.indexStage(layoutKey,authoredTerrain);
    stageId=map.id;
    roomLayout=map.room?.signature ?? map.worldLayout?.signature;
    plateLayout=map.space?.plates;
  }
  function feedMaterial({image,frame}) {
    let entry=screenMaterials.get(image);
    if(!entry) {
      const texture=image.tagName==='VIDEO' ? new T.VideoTexture(image) : new T.CanvasTexture(image);
      const screenMaterial=new T.MeshBasicMaterial({map:texture,polygonOffset:true,
        polygonOffsetFactor:-1,polygonOffsetUnits:-1});
      entry={texture,material:screenMaterial,frame};
      screenMaterials.set(image,entry);
    } else if(entry.frame!==frame) {
      entry.texture.needsUpdate=true;
      entry.frame=frame;
    }
    return entry.material;
  }
  function releaseScreenMaterials(active) {
    for(const [image,entry] of screenMaterials) if(!active.has(image)) {
      entry.material.dispose();
      entry.texture.dispose();
      screenMaterials.delete(image);
    }
  }
  function updateScreen(monitor) {
    const source=monitor.feed?.(monitor.id);
    monitor.image=source?.image;
    const aspect=source ? (source.image.videoWidth || source.image.width)/(source.image.videoHeight || source.image.height) : logoAspect;
    const content=(source && feedMaterial(source)) || (monitor.selected && monitor.slot===0 && logoMaterial) || monitor.idle;
    monitor.screen.visible=Boolean(content);
    monitor.screen.userData.liveScreen=Boolean(source);
    if(content)monitor.screen.material=content;
    monitor.screen.scale.x=Math.min(monitor.width,monitor.width/logoAspect*aspect);
    monitor.screen.scale.y=monitor.screen.scale.x/aspect;
  }
  let yaw=.32,pitch=.20,arrival=null,lastTick=null,lastZ=null;
  const right={rightX:BASIS_SCALE,rightZ:0};
  let basisYaw;
  function movementBasis(mapId,gameArrival) {
    // A cabinet arrival can precede its first display frame. Keep the new
    // cabinet-facing body heading until the camera has caught up with it.
    if (mapId!==stageId || gameArrival!==arrival || !avatarCameraModes.has(view)) return null;
    if (basisYaw!==yaw) {
      right.rightX=Math.round(Math.cos(yaw)*BASIS_SCALE);
      right.rightZ=Math.round(-Math.sin(yaw)*BASIS_SCALE);
      basisYaw=yaw;
    }
    return right;
  }
  const shadow=new T.Mesh(own(new T.CircleGeometry(16,24)),own(new T.MeshBasicMaterial({
    color:0x11282d, transparent:true,opacity:.55,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  })));
  shadow.rotation.x=-Math.PI/2;
  shadow.layers.set(NEAR_FIELD_LAYER);
  scene.add(shadow);
  const center=new T.Vector3();
  let previousWidth=0,previousHeight=0,previousScale=0,previousZoom=1,lastX=null,aimX=0,aimY=0,aimZ=0;
  function orbit(dx,dy) {
    if (Number.isFinite(dx)) yaw=(yaw-dx*.008)%(Math.PI*2);
    if (Number.isFinite(dy)) pitch=(pitch+dy*.006)%(Math.PI*2);
  }
  const raycaster=new T.Raycaster();
  raycaster.layers.enable(NEAR_FIELD_LAYER);
  const ndc=new T.Vector2();
  function pickCabinet(x,y) {
    if (!(onCabinet || onLandmark) || stageId!=='backup-strats') return;
    const bounds=canvas.getBoundingClientRect();
    if (x<bounds.left || x>=bounds.right || y<bounds.top || y>=bounds.bottom) return;
    const labelId=signage.pick(x,y);
    if (labelId) {onCabinet?.(labelId); return;}
    ndc.set((x-bounds.left)*2/bounds.width-1,1-(y-bounds.top)*2/bounds.height);
    raycaster.setFromCamera(ndc,camera);
    const roots=[stage,avatarImage.object];
    if (scopeAvatar) roots.push(scopeAvatar);
    for (const {object,uv} of raycaster.intersectObjects(roots,true)) {
      // Respect live observation layers and the frontmost visible surface.
      // A panorama capture is an image and cannot reveal a live station.
      if (!object.material?.visible) continue;
      if (object.isSprite) {
        const ink=object.userData.hitUv;
        if (!ink || !uv || uv.x<ink[0] || uv.x>ink[1] || uv.y<ink[2] || uv.y>ink[3]) continue;
      } else if (!object.isMesh) continue;
      let id=null, landmark=null, visible=true;
      for (let node=object;node;node=node.parent) {
        if (!node.visible) {visible=false; break;}
        if (node.userData.cabinetId) id=node.userData.cabinetId;
        if (node.userData.landmarkId) landmark=node.userData.landmarkId;
      }
      if (!visible) continue;
      if (id) {
        if (object.userData.liveScreen && onScreen) onScreen(id);
        else onCabinet?.(id);
      } else if (landmark) onLandmark?.(landmark);
      return;
    }
  }
  const contacts=new Map();
  let pinch=null;
  const span=() => {
    const [a,b]=contacts.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  };
  function down(event) {
    if (event.button!==0 || contacts.has(event.pointerId) || !canControl()) return;
    contacts.set(event.pointerId,{startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,dragged:false});
    if (contacts.size>=2) {
      for (const contact of contacts.values()) contact.dragged=true;
      pinch={span:span(),zoom};
    }
    try { canvas.setPointerCapture(event.pointerId); } catch { /* Bumper-relayed pointer. */ }
  }
  function move(event) {
    const contact=contacts.get(event.pointerId);
    if (!contact) return;
    let dx=event.clientX-contact.x,dy=event.clientY-contact.y;
    contact.x=event.clientX; contact.y=event.clientY;
    if (!canControl()) {contact.dragged=true; return;}
    if (pinch) {setZoom(pinch.zoom*span()/pinch.span);return;}
    if (!contact.dragged) {
      dx=contact.x-contact.startX;dy=contact.y-contact.startY;
      if (Math.hypot(dx,dy)<6) return;
      contact.dragged=true;
    }
    if (view==='free' && freeCenter && event.shiftKey) {
      freeCenter.x -= dx*Math.cos(yaw);
      freeCenter.z += dx*Math.sin(yaw);
      freeCenter.y += dy;
    } else orbit(dx,dy);
  }
  function release(event) {
    const contact=contacts.get(event.pointerId);
    if (!contact) return;
    contacts.delete(event.pointerId);
    pinch=contacts.size>=2?{span:span(),zoom}:null;
    if (event.type==='pointerup' && !contact.dragged && canControl() &&
      Math.hypot(event.clientX-contact.startX,event.clientY-contact.startY)<6) pickCabinet(event.clientX,event.clientY);
  }
  function wheel(event) {
    if (!canControl()) return;
    event.preventDefault();
    const unit=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;
    setZoom(zoom*Math.exp(clamp(-event.deltaY*unit*.0018,-2,2)));
  }
  function clearContacts() {contacts.clear();pinch=null;}
  window.addEventListener('blur',clearContacts);
  canvas.addEventListener('wheel',wheel,{passive:false});
  canvas.addEventListener('pointerdown',down);
  canvas.addEventListener('pointermove',move);
  for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,release);
  function draw(state,options={}) {
    if(disposed || !state?.map || !state.actor) return;
    const {map,actor}=state;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h) return;
    fields.beginFrame();
    const ratio=displayPixelRatio(w,h,globalThis.devicePixelRatio,maxDisplaySide);
    const resized=w!==previousWidth||h!==previousHeight||ratio!==previousScale;
    if(resized) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w,h,false);
      previousWidth=w; previousHeight=h; previousScale=ratio;
    }
    const reset=stageId!==map.id;
    if(reset || roomLayout!==(map.room?.signature ?? map.worldLayout?.signature) || plateLayout!==map.space?.plates) build(state);
    const hub=map.id==='backup-strats', actorZ=actor.z??0;
    const floor=map.room?.floor??map.space?.floor??court.floor;
    let surface=map.space?.plates ? null : floor;
    if(map.space?.plates)for(const plate of platesInBounds(map,actor.x,actor.x,actorZ,actorZ)){
      if(plate.floor>=actor.y && (surface===null || plate.floor<surface))surface=plate.floor;
    }
    if (updateActivity) updateActivity(state.worldActivity?.completedGates??0,state.worldActivity,actor);
    const peerPoses=options.peers??state.peers;
    if (peerPoses?.length || peers.size) placePeers(peerPoses??[]);
    if (state.markers?.length || roomMarkers.size) placeRoomMarkers(state.markers??[]);
    const arrived=spatialStage && state.arrival!==arrival;
    const recenter=resetFraming;
    if (reset || arrived || recenter) {
      yaw=spatialStage ? Math.atan2(-actor.lookX,-actor.lookZ)+(state.arrival?0:.13) : .32;
      if (lastX===null || recenter) pitch=spatialStage ? .35 : .20;
      arrival=state.arrival;
      resetFraming=false;
    }
    const snap=reset||arrived||recenter||zoom!==previousZoom||lastX===null||Math.hypot(actor.x-lastX,actorZ-lastZ)>100||options.reducedMotion;
    previousZoom=zoom;
    const followHub=spatialStage && ['follow','close','wide'].includes(view);
    const portrait=w/h<.85;
    const closeZoom=Math.max(1,zoom);
    const advance=followHub?(portrait?84:64)/closeZoom:0;
    const targetX=actor.x-Math.sin(yaw)*advance, targetZ=actorZ-Math.cos(yaw)*advance;
    const avatarCenter=-actor.y+16;
    const aboveSurface=surface===null ? 0 : Math.max(0,surface-actor.y);
    const courtAim=avatarCenter+44-Math.min(44,aboveSurface*.28);
    const targetY=followHub ? avatarCenter+(courtAim-avatarCenter)/closeZoom : -actor.y+(spatialStage?28:32);
    // The simulation tick clock gives the same tracking delay at 30 and 120 Hz.
    const ticks=Math.max(0,state.tick-(lastTick??state.tick));
    const blend=snap ? 1 : 1-Math.exp(-ticks/(PLATE_HZ*.055));
    aimX+=(targetX-aimX)*blend; aimY+=(targetY-aimY)*blend; aimZ+=(targetZ-aimZ)*blend;
    lastTick=state.tick; lastX=actor.x; lastZ=actorZ;
    // Preserve a usable horizontal span on tall screens; a fixed vertical
    // field of view otherwise reduces the entire court to a single cabinet.
    const fov=view==='first' ? 2*Math.atan(Math.tan(23*Math.PI/180)/zoom)*180/Math.PI : followHub && portrait?58:46;
    if (camera.fov!==fov) {camera.fov=fov;camera.updateProjectionMatrix();}
    const hubDistance=followHub ? Math.max(376,255/Math.max(.34,w/h)) : 292;
    const distance=(spatialStage ? hubDistance : (portrait?300:255))*(view==='close'?.72:view==='wide'?1.48:1)/zoom;
    const cp=Math.cos(pitch);
    center.set(aimX,aimY,aimZ);
    shot=view==='director'?findShot(actor.x,actor.y,actorZ):null;
    let viewYaw=yaw;
    if (shot) {
      const stationAngle=yaw-.95;
      viewYaw=stationAngle;
      camera.position.set(shot.x+distance*Math.sin(stationAngle)*cp,
        -shot.y+48+distance*Math.sin(pitch+.12),(shot.z??0)+distance*Math.cos(stationAngle)*cp);
    } else if (view==='first') {
      const look=spatialStage ? yaw+Math.PI : heading(actor)+yaw-.32;
      viewYaw=look+Math.PI;
      camera.position.set(actor.x,-actor.y+22,actorZ);
      center.set(actor.x+Math.sin(look)*cp*60,camera.position.y+Math.sin(pitch-(spatialStage?.35:.20))*60,actorZ+Math.cos(look)*cp*60);
    } else {
      if (view==='free') {
        if (!freeCenter) freeCenter=center.clone();
        center.copy(freeCenter);
      }
      camera.position.set(center.x+distance*Math.sin(yaw)*cp,center.y+distance*Math.sin(pitch),center.z+distance*Math.cos(yaw)*cp);
    }
    aimCamera(center,viewYaw,Boolean(shot));
    if (spatialStage) sky.position.copy(camera.position);
    camera.setViewOffset(w,h,0,0,w,h);
    camera.updateMatrixWorld();
    const tick=options.reducedMotion?0:state.tick;
    const phase=Math.floor(tick/4);
    const time=phase/30;
    avatar.position.set(actor.x,-actor.y,actorZ);
    avatar.children[0].rotation.set(actorZ/16,0,-actor.x/16);
    avatarImage.object.visible=view!=='first';
    if (avatarImage.object.visible) avatarImage.update(camera,avatar.children[0].rotation.toArray().slice(0,3).join(','));
    const avatarHeading=heading(actor);
    sightBoundary.visible=!options.program && state.mode==='play';
    sightBoundary.position.set(actor.x,-actor.y+20,actorZ);
    sightBoundary.rotation.y=avatarHeading;
    if (!options.mapPrimary && avatarImage.object.visible && ['follow','close','wide'].includes(view)) {
      insetPoint.set(actor.x-58*Math.sin(avatarHeading),-actor.y+10,
        actorZ-58*Math.cos(avatarHeading)).project(camera);
      avatarPoint.set(actor.x,-actor.y+16,actorZ).project(camera);
      insetAnchor=avatarPoint.z >= -1 && avatarPoint.z <= 1
        ? {x:(insetPoint.x+1)*w/2,y:(1-Math.min(insetPoint.y,avatarPoint.y))*h/2}
        : null;
    } else insetAnchor=null;
    let ground=surface!==null && actor.y<=surface ? surface : null;
    if (spatialStage && avatarImage.object.visible) {
      for (const solid of solidsInBounds(map,actor.x,actor.x,actorZ,actorZ)) {
        if (actor.y<=solid.top && (ground===null || solid.top<ground)) ground=solid.top;
      }
    }
    shadow.visible=spatialStage && avatarImage.object.visible && ground!==null;
    if (shadow.visible) {
      const height=Math.max(0,ground-actor.y);
      shadow.position.set(actor.x,-ground+1.2,actorZ);
      shadow.scale.setScalar(1+Math.min(.24,height/450));
      shadow.material.opacity=.55/(1+height/100);
    }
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
    const activeScreens=new Set();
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
      monitor.feed=options.screenFeed;
      const revision=options.screenFeedRevision?.(monitor.id);
      monitor.group.userData.screenRevision=revision ?? (monitor.feed ? state.tick : '');
      if(revision==='')monitor.image=null;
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
    for(const monitor of screens){
      if(monitor.group.layers.mask & (1 | (1<<NEAR_FIELD_LAYER)))updateScreen(monitor);
      if(monitor.image)activeScreens.add(monitor.image);
    }
    releaseScreenMaterials(activeScreens);
    badges.frame(camera);
    nearPass.draw(scene,camera,fields.inspect().near>0 || shadow.visible || Boolean(scope));
    signage.draw(camera,state,screens,w,h,hub && !options.program && !options.mapPrimary);
    fields.endFrame();
  }
  function destroy() {
    if(disposed) return;
    disposed=true;
    window.removeEventListener('blur',clearContacts);
    canvas.removeEventListener('wheel',wheel);
    canvas.removeEventListener('pointerdown',down);
    canvas.removeEventListener('pointermove',move);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.removeEventListener(type,release);
    releaseScreenMaterials(new Set());
    badges.clear();
    signage.destroy();
    avatarImage.dispose();
    nearPass.dispose();
    fields.dispose();
    for(const resource of transient) resource.dispose();
    for(const resource of fixed) resource.dispose();
    renderer.dispose();
  }
  return {draw,orbit,destroy,viewState,setView,setZoom,resetView,fields,toggleObserver,movementBasis,
    mapAnchor:()=>insetAnchor};
}
