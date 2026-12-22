import {mountRatTerrain} from './rat-course/terrain-mesh.js';
import {mountRegisteredSurvey} from './survey-stage.js';
import {buildPaving} from './world-landmarks.js?v=void-20261202-1';
import {addDepthCourse} from './course-slope.js';
import {buildWorkshopMeshes} from './workshop-geometry.js';
import {createDrawSubmissions} from './draw-submissions.js';
import {mountJungleTree} from './jungle-tree.js';
import {createDrawingCamera} from './plate-camera.js';
import {createCameraAim} from './camera-aim.js';
import {createObservationCamera} from './observation-camera.js';
import {createNearFieldPass,NEAR_FIELD_LAYER,NEAR_RIM_LAYER} from './near-field-pass.js?v=bd36c08648c5';
import {worldPixelRatio,readFieldRadii} from './plate-display.js';
import {unitsPerMetre} from './community-geometry.js';
import {gpuPreference,webglDevice} from './graphics-settings.js';
import {sceneColors,originalCourtyard,arcadeColors} from './arcade-palette.js';


// r128 registers a disposal listener per renderer on a global Sprite quad.
// A private quad per view releases the retired renderer and context without
// touching an active game or replay.
function spriteLibrary(three,own){
  let quad;
  class Sprite extends three.Sprite {
    constructor(material){
      super(material);
      this.geometry=quad??=own(this.geometry.clone());
    }
  }
  return Object.create(three,{Sprite:{value:Sprite}});
}

export function createPlateStage(canvas,onFrameVertices,editing=false){
  const three = globalThis.THREE;
  if (!three) return null;
  const preference=gpuPreference();
  const requireHardware=!editing && preference!=='low-power';
  let renderer;
  try {
    renderer = new three.WebGLRenderer({canvas,antialias:true,alpha:true,stencil:true,powerPreference:preference,
      failIfMajorPerformanceCaveat:requireHardware});
  } catch (error) {
    if (/creating WebGL context/i.test(error.message)) return null;
    throw error;
  }
  const gl=renderer.getContext();
  const device=webglDevice(gl,renderer.capabilities.isWebGL2);
  // Repeated depth and transparency passes can stall pointer input when the
  // driver performs them on the CPU. The software scene has its own renderer.
  if(requireHardware && /swiftshader|llvmpipe|softpipe|microsoft basic render driver|software rasterizer/i.test(device)){
    renderer.dispose();
    return null;
  }
  if(!renderer.capabilities.isWebGL2 &&
    !(renderer.extensions.has('WEBGL_depth_texture') && renderer.extensions.has('EXT_frag_depth'))){
    // The Canvas renderer also separates the Center from the Donut on
    // devices without the depth support needed to composite the GPU passes.
    renderer.dispose();
    return null;
  }
  const fixed=new Set(),transient=new Set(),retired=[];
  const own = value => { fixed.add(value); return value; };
  const perMap = value => { transient.add(value); return value; };
  const T=spriteLibrary(three,own);
  canvas.style.imageRendering='auto';
  const scene = new T.Scene();
  scene.background = new T.Color(sceneColors.void);
  const camera = new T.PerspectiveCamera(46,1,1,18000);
  const stage = new T.Group();
  scene.add(stage);
  const submissions=createDrawSubmissions(renderer,onFrameVertices);
  const skyLight = new T.HemisphereLight(sceneColors.skyLight,sceneColors.groundLight,1.0);
  scene.add(skyLight);
  const sun = new T.DirectionalLight(sceneColors.keyLight,1.15);
  sun.position.set(-.35,1,.65);
  scene.add(sun);
  const lights=[skyLight,sun];
  const maxDisplaySide = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
  return {T,gl,renderer,device,fixed,transient,retired,own,perMap,scene,camera,stage,submissions,lights,maxDisplaySide};
}

export function mountWorkshopGround(T,stage,own,map){
  const course=map.sharedJungle;
  buildPaving(T,stage,own,map.jungleGround.exterior);
  if(!mountRegisteredSurvey(T,stage,own,course,false,true))throw Error('Missing native survey.');
  addDepthCourse(T,stage,own,course.depthCourse);
  mountJungleTree(T,stage,own,course);
}

export function mountWorkshopTerrain(T,stage,own,map,doc){
  const terrain=mountRatTerrain(T,stage,own,map.ratWorld);
  buildWorkshopMeshes(T,stage,own,map.worldLayout,map.devices,doc);
  return terrain;
}

// Reuse the free Workshop lens and Benchmark world passes. The selected
// geometry supplies the observation center without a character or play tick.
export function createPlateRenderer(canvas){
  const view=createPlateStage(canvas,undefined,true);
  if(!view)throw Error('MAX requires WebGL with depth textures.');
  const {T,renderer,scene,stage,camera,own,perMap,transient,submissions,lights,maxDisplaySide,device}=view;
  const aimCamera=createCameraAim(T,camera),drawingCamera=createDrawingCamera(T);
  const nearPass=createNearFieldPass(T,renderer,submissions.world,stage);
  const center=new T.Vector3(),radius=readFieldRadii().center*unitsPerMetre;
  const [skyLight,sun]=lights;
  if(originalCourtyard){
    skyLight.color.setHex(arcadeColors.wire);
    skyLight.groundColor.setHex(arcadeColors.ambient);
    sun.color.setHex(arcadeColors.wire);
  }
  for(const light of lights){
    light.layers.enable(NEAR_FIELD_LAYER);light.layers.enable(NEAR_RIM_LAYER);
  }
  let fixedCount,observer,zoom=1,terrain,previousWidth,previousHeight,previousScale;
  const extent=new T.Box3(),farthest=new T.Vector3();
  function mount(map){
    if(fixedCount===undefined){
      mountWorkshopGround(T,stage,own,map);
      fixedCount=stage.children.length;
    }
    while(stage.children.length>fixedCount)stage.remove(stage.children.at(-1));
    for(const resource of transient)resource.dispose();
    transient.clear();
    terrain=mountWorkshopTerrain(T,stage,perMap,map,canvas.ownerDocument);
    stage.traverse(child=>{if(child.material)child.layers.set(NEAR_FIELD_LAYER);});
    extent.setFromObject(stage);
    draw();
  }
  function frameSelection({minX,minZ,top,maxX,maxZ,bottom}){
    const min=[minX,-bottom,minZ],max=[maxX,-top,maxZ];
    const center=min.map((n,i)=>(n+max[i])/2);
    const radius=Math.hypot(...max.map((n,i)=>n-center[i]));
    observer=createObservationCamera({center,radius});
    zoom=1;draw();
  }
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||!observer||renderer.getContext().isContextLost())return;
    const ratio=worldPixelRatio(w,h,globalThis.devicePixelRatio,maxDisplaySide);
    if(w!==previousWidth||h!==previousHeight||ratio!==previousScale){
      renderer.setDrawingBufferSize(w,h,ratio);
      previousWidth=w;previousHeight=h;previousScale=ratio;
    }
    camera.aspect=w/h;
    const yaw=observer.frame(camera,center,null,w,h,zoom,radius,1,true);
    aimCamera(center,yaw);
    // Derive the clip range from mounted world bounds, preserving geometry units.
    for(const k of ['x','y','z'])farthest[k]=Math.max(Math.abs(extent.min[k]-camera.position[k]),Math.abs(extent.max[k]-camera.position[k]));
    camera.far=farthest.length()+1;
    camera.near=Math.max(1,camera.position.distanceTo(center)/4096);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    submissions.begin();
    nearPass.draw(scene,drawingCamera(camera,center),true,undefined,{primary:center,radius},camera);
    submissions.finish();
  }
  function navigate({orbit=[0,0],pan=[0,0],magnification=zoom}={}){
    if(![orbit,pan].every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(Number.isFinite))||
       !Number.isFinite(magnification)||magnification<=0)
      throw Error('Expected orbit and pan pairs and positive magnification.');
    observer.orbit(...orbit);observer.pan(...pan);zoom=magnification;draw();
    return {center:[center.x,-center.y,center.z],eye:[camera.position.x,-camera.position.y,camera.position.z],zoom};
  }
  canvas.addEventListener('webglcontextrestored',draw);
  new ResizeObserver(draw).observe(canvas);
  return {mount,frameSelection,navigate,draw,
    inspect:()=>({device,zoom,terrain:{...terrain},draws:submissions.inspect()})};
}
