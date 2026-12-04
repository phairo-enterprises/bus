// Usage: node moving-camera.cjs RELEASE_CHECKOUT CANDIDATE_CHECKOUT
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

async function trace(checkout) {
  const root = path.resolve(checkout);
  const Three = require(path.join(root, 'vendor/three-r128.min.js'));
  const {createNearFieldPass,NEAR_FIELD_LAYER} = await import(pathToFileURL(path.join(root,'plate/near-field-pass.js')));
  const scene = new Three.Scene();
  const group = new Three.Group();
  group.position.set(-7373.43, -319, 5399.99);
  scene.add(group);
  const eye = new Three.PerspectiveCamera(60, 16/9, 1, 3000);
  const box = new Three.BoxGeometry(3, 4, 4);
  const actor = new Three.Mesh(box, new Three.MeshBasicMaterial());
  const sign = new Three.Mesh(box, new Three.MeshBasicMaterial({transparent:true,opacity:.4,depthWrite:false}));
  const distant = new Three.Mesh(box, new Three.MeshBasicMaterial());
  actor.name = 'actor'; sign.name = 'glass'; distant.name = 'landmark';
  actor.layers.set(NEAR_FIELD_LAYER); sign.layers.set(NEAR_FIELD_LAYER);
  sign.position.set(1,0,-25); distant.position.set(10,0,-65);
  group.add(actor, sign, distant);
  const referenceParent = group.clone(false), referenceActor = actor.clone(false);
  referenceParent.add(referenceActor);
  const referenceEye = eye.clone();
  scene.updateMatrixWorld();
  const frames = [];
  let target=null, perDraw, currentPixels, updates=0, firstFramePixel, movingFrames=0;
  const matrixUpdate=scene.updateMatrixWorld;
  scene.updateMatrixWorld=function(...args){updates++;return matrixUpdate.apply(this,args);};
  const renderer={
    domElement:{clientWidth:640,clientHeight:360},outputEncoding:Three.LinearEncoding,autoClear:true,
    getDrawingBufferSize:v=>v.set(640,360),getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},
    getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearColor:c=>c.set(0),
    getClearAlpha:()=>1,setClearColor(){},clear(){},
    render(drawn,lens){
      if(drawn.autoUpdate)drawn.updateMatrixWorld();
      if(!lens.parent)lens.updateMatrixWorld();
      if(drawn!==scene){perDraw.push(['composite']);return;}
      const actorPoint = new Three.Vector3().setFromMatrixPosition(actor.matrixWorld).project(lens);
      assert.ok(actorPoint.distanceTo(currentPixels)<1e-9,'Actor and camera must have the current frame transforms on every pass');
      const projection=new Three.Matrix4().multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
      const frustum=new Three.Frustum().setFromProjectionMatrix(projection);
      perDraw.push([actor,sign,distant].filter(m=>m.layers.test(lens.layers) && frustum.intersectsObject(m)).map(m=>m.name));
    }
  };
  const pass=createNearFieldPass(Three,renderer);
  for(let i=0;i<72;i++){
    const t=i/71;
    const local=new Three.Vector3(18*t,0,-18-3*t);
    const cameraPosition=new Three.Vector3(-7373.43+4*t,-313,5411.99);
    const parentYaw=.35*t, yaw=.95*Math.sin(2*Math.PI*t);
    for(const m of [actor,referenceActor])m.position.copy(local);
    group.rotation.y=referenceParent.rotation.y=parentYaw;
    for(const c of [eye,referenceEye]){c.position.copy(cameraPosition);c.rotation.set(-.12,yaw,0,'YXZ');}
    referenceParent.updateMatrixWorld(true);referenceEye.updateMatrixWorld(true);
    currentPixels=new Three.Vector3().setFromMatrixPosition(referenceActor.matrixWorld).project(referenceEye);
    if(!firstFramePixel)firstFramePixel=currentPixels.clone();
    else if(currentPixels.distanceTo(firstFramePixel)>.01)movingFrames++;
    perDraw=[];updates=0;
    pass.draw(scene,eye,true);
    assert.equal(scene.autoUpdate,true);
    frames.push({pixel:[(currentPixels.x+1)*320,(1-currentPixels.y)*180],passes:perDraw,updates});
  }
  pass.dispose();
  assert.ok(movingFrames>65);
  return frames;
}
async function main(){
  const [before,after]=await Promise.all(process.argv.slice(2,4).map(trace));
  assert.equal(before.length,72); assert.equal(after.length,72);
  for(let i=0;i<before.length;i++){
    assert.deepEqual(before[i].pixel,after[i].pixel);
    assert.deepEqual(before[i].passes,after[i].passes);
    assert.equal(after[i].updates,1);
  }
  const visible=f=>f.passes.some(p=>p.includes('actor'));
  const admitted=after.filter(visible).length;
  assert.ok(admitted>0 && admitted<after.length,'Turn should move the actor into and out of view');
  console.log(JSON.stringify({frames:after.length,actorAdmittedFrames:admitted,actorOutsideFrames:after.length-admitted,
    renderCalls:after.reduce((n,f)=>n+f.passes.length,0),pixelMismatches:0,passMismatches:0,
    baselineSceneUpdates:before.reduce((n,f)=>n+f.updates,0),candidateSceneUpdates:after.reduce((n,f)=>n+f.updates,0)},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
