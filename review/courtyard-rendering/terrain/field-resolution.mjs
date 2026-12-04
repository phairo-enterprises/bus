import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

// node field-resolution.mjs path/to/public-baseline path/to/patched-release
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null}});
async function sample(dir){
  const base=pathToFileURL(path.resolve(dir)+'/'),plate=new URL('plate/',base);
  const T=createRequire(base)('./vendor/three-r128.min.js');
  const {titleBuild}=await import(new URL('map-stream-version.js',base));
  const d=await import(new URL('plate-display.js',plate));
  const {createPlateFields,PLATE_UNITS_PER_METRE:u}=await import(new URL('plate-fields.js',plate));
  const {NEAR_FIELD_LAYER}=await import(new URL('near-field-pass.js',plate));
  const scene=new T.Scene(),stage=new T.Group();scene.add(stage);
  const box=new T.BoxGeometry(),mat=new T.MeshBasicMaterial();
  const objects=[4,22,40].map(distance=>{
    const m=new T.Mesh(box,mat);m.position.set(0,u,distance*u);stage.add(m);return m;
  });
  const camera=new T.PerspectiveCamera(60,16/9,1,3000);
  camera.position.set(0,u,0);camera.lookAt(0,u,300);camera.updateMatrixWorld(true);
  const renderTargets=[],noop=()=>{};
  const renderer={capabilities:{maxTextureSize:1024},xr:{enabled:false},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearAlpha:()=>1,
    getClearColor:c=>c.set(0),setClearColor:noop,render:noop,readRenderTargetPixels:noop,
    setRenderTarget:t=>{if(t)renderTargets.push([t.width,t.height]);}};
  const fields=createPlateFields(T,renderer,scene,stage,[]);
  const actor={x:0,y:0,z:0,facing:1,lookX:0,lookZ:1};
  let layers,afterForward,gain;
  try{
    fields.indexStage();fields.update(actor,0,camera);
    layers=objects.map(m=>m.layers.mask);
    assert.deepEqual(layers,[1<<NEAR_FIELD_LAYER,1,2]);gain=fields.donutGain();
    actor.z=18*u;fields.update(actor,0,camera);
    afterForward=objects.map(m=>m.layers.mask);
    assert.deepEqual(afterForward,[1<<NEAR_FIELD_LAYER,1<<NEAR_FIELD_LAYER,1]);
  }finally{fields.dispose();mat.dispose();box.dispose();}
  const buffers={};
  for(const [mode] of d.CENTER_RESOLUTIONS){
    d.setCenterRaster(mode,false);buffers[mode]=d.centerBufferSize(1920,1080);
  }
  const faces={};
  for(const count of [1,6,72])for(const ceiling of d.FAR_RESOLUTIONS.filter(Boolean)){
    const keys=Array.from({length:count},(_,key)=>({key}));
    faces[[count,ceiling]]=Object.fromEntries(d.farFaceSizes(keys,256,ceiling));
  }
  const sourceUrl=new URL('far-panorama.js',plate);
  const source=(await readFile(sourceUrl,'utf8'))
    .replace(/from '(\.\/[^']+)'/g,(_,s)=>"from '"+new URL(s,sourceUrl)+"'")
    .replace('return {fields,beginFrame','return {spherePatches,fields,beginFrame');
  const {createFarPanoramas}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const globe=createFarPanoramas(T,{capabilities:{isWebGL2:false}},new T.Scene(),[1,4]);
  let allFaces,perFaceFaces;
  try{
    const first=globe.spherePatches(1);
    perFaceFaces=first.index.count/3;
    const steps=Math.sqrt(perFaceFaces/2);assert(Number.isInteger(steps));
    for(let mask=0;mask<64;mask++){
      const occupied=mask.toString(2).split('1').length-1,geo=globe.spherePatches(mask);
      assert.equal(geo.index.count/3,occupied*perFaceFaces);
      assert.equal(geo.attributes.position.count,occupied*(steps+1)**2);
    }
    const geo=globe.spherePatches(63),a=geo.attributes.position,edges=new Map();
    const xyz=index=>new T.Vector3().fromBufferAttribute(a,index).toArray().join(',');
    for(let f=0;f<6;f++){
      const idx=(i,j)=>f*(steps+1)**2+j*(steps+1)+i;
      for(let k=0;k<steps;k++)for(const [i,j] of [
        [idx(k,0),idx(k+1,0)],[idx(k,steps),idx(k+1,steps)],
        [idx(0,k),idx(0,k+1)],[idx(steps,k),idx(steps,k+1)]
      ]){
        const edge=[xyz(i),xyz(j)].sort().join('/');edges.set(edge,1+(edges.get(edge)??0));
      }
    }
    assert.equal(edges.size,12*steps);assert([...edges.values()].every(n=>n===2));
    allFaces={stepsPerFaceAxis:steps,trianglesPerFace:perFaceFaces,totalTriangles:geo.index.count/3,
      totalVertices:a.count,sharedEdgeSegments:edges.size,occupiedMasksChecked:64};
  }finally{globe.dispose();}
  const ratio=d.worldPixelRatio(1920,1080,1,8192,1);
  const pixels={centerAt1920x1080:buffers,midNativeDrawBuffer:[1920,1080].map(px=>Math.floor(px*ratio)),
    nativePixelRatioAtUnityGain:ratio,midGainAt22m:gain,
    farFaceDefault:d.readFarResolution(),oneOccupiedFaceAtDefaultCeiling:faces[[1,d.readFarResolution()]][0],
    availableFarResolutions:d.FAR_RESOLUTIONS};
  return {titleBuild,allFaces,pixels,faceAllocationTrials:faces,radii:d.readFieldRadii(),layers,afterForward};
}
const [before,after]=await Promise.all(process.argv.slice(2,4).map(sample));
assert.deepEqual(after.faceAllocationTrials,before.faceAllocationTrials);
assert.deepEqual(after.pixels,before.pixels);assert.deepEqual(after.radii,before.radii);
assert.deepEqual(after.layers,before.layers);assert.deepEqual(after.afterForward,before.afterForward);
assert.equal(before.allFaces.trianglesPerFace,288);assert.equal(after.allFaces.trianglesPerFace,242);
delete before.faceAllocationTrials;delete after.faceAllocationTrials;
console.log(JSON.stringify({before,after,
  reductions:{trianglesPerOccupiedFacePercent:100*(1-242/288),texturePixelsPercent:0}},null,2));
