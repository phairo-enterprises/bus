import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createNearFieldPass,NEAR_FIELD_LAYER,NEAR_RIM_LAYER} from '../plate/near-field-pass.js';
import {setCenterRaster,centerRasterMode} from '../plate/plate-display.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

// Record submissions at the pass boundary, including geometry groups. All
// source meshes fit inside both projections so this fixture isolates ordering.
function trace(surfaces,{autoUpdate=true,failDuringCrop=false}={}){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(46,16/9,.1,5000);
  scene.autoUpdate=autoUpdate;
  const background=new T.Color(0x223366);scene.background=background;
  const region={primary:new T.Vector3(),radius:400},records=[],clears=[];
  const ids=new Map([[null,'display']]);
  for(const [name,z,near,materials,wide=false] of surfaces){
    const geometry=new T.PlaneGeometry(wide?1000:5,5);
    const make=([opacity,depthWrite])=>new T.MeshBasicMaterial({transparent:opacity<1,opacity,depthWrite});
    const material=materials.length===1?make(materials[0]):materials.map(make);
    if(Array.isArray(material)){
      geometry.addGroup(0,3,0);geometry.addGroup(3,3,1);
    }
    const mesh=new T.Mesh(geometry,material);
    mesh.position.z=-z;mesh.name=name;
    if(near)mesh.layers.set(NEAR_FIELD_LAYER);
    scene.add(mesh);
  }
  let target=null;
  const renderer={domElement:{clientWidth:1280,clientHeight:720},autoClear:true,
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor:c=>c.set(0),setClearColor(){},
    clear(color,depth){clears.push([ids.get(target),color,depth]);},
    getDrawingBufferSize:v=>v.set(1280,720),
    setRenderTarget(t){target=t;if(!ids.has(t))ids.set(t,ids.size===1?'center':'alpha');},
    render(world,lens){
      if(world!==scene){records.push('display composite');return;}
      assert.equal(scene.autoUpdate,false);
      if(failDuringCrop && ids.get(target)==='center')throw Error('Interrupted crop');
      if(renderer.autoClear)assert.equal(world.background,background);
      for(const m of world.children)if(m.layers.test(lens.layers)){
        const materials=Array.isArray(m.material)?m.geometry.groups.map(g=>m.material[g.materialIndex]):[m.material];
        for(const mat of materials)if(mat.visible)records.push([ids.get(target),m.name,
          mat.colorWrite?'color':'depth',lens.layers.mask===1<<NEAR_RIM_LAYER?'rim':''].filter(Boolean).join(' '));
      }
    }};
  const pass=createNearFieldPass(T,renderer),mode=centerRasterMode();
  setCenterRaster('standard',false);
  try{
    const draw=()=>pass.draw(scene,camera,true,undefined,region);
    if(failDuringCrop)assert.throws(draw,/Interrupted crop/);
    else draw();
    assert.equal(scene.autoUpdate,autoUpdate);
    assert.equal(scene.background,background);assert.equal(target,null);
    assert.equal(renderer.autoClear,true);assert.equal(camera.layers.mask,1);
    for(const [i,mesh] of scene.children.entries()){
      assert.equal(mesh.layers.mask,surfaces[i][2]?1<<NEAR_FIELD_LAYER:1);
      for(const mat of [mesh.material].flat())assert.equal(mat.colorWrite,true);
    }
    return {records,clears};
  }finally{
    pass.dispose();setCenterRaster(mode,false);
    for(const mesh of scene.children){mesh.geometry.dispose();for(const mat of [mesh.material].flat())mat.dispose();}
  }
}

const solid=[[1,true]],glass=[[.5,false]],cutout=[[.7,true]];
test('an interrupted crop restores the original scene update mode and object layers',()=>{
  const surfaces=[['floor',160,false,solid],['pillar',100,true,solid],['glass',30,false,cutout]];
  for(const autoUpdate of [true,false])trace(surfaces,{autoUpdate,failDuringCrop:true});
});

test('native glass after the last Center run never replays opaque or transparent depth',()=>{
  assert.deepEqual(trace([['floor',160,false,solid],['pillar',100,true,solid],['glass',30,false,cutout]]).records,
    ['display floor color','center pillar color','display composite','display glass color']);
});

test('only native writers ahead of later Center glass reach its depth buffer; the crop still clears and the rim shares its depth',()=>{
  const {records,clears}=trace([['sky',220,false,[[1,false]]],['floor',200,false,solid],['rear-cutout',160,false,cutout],
    ['rear-glass',140,false,glass],['center-glass',100,true,glass,true],['front-cutout',30,false,cutout]]);
  assert.deepEqual(records,[
    'display sky color','display floor color','center floor depth',
    'display rear-cutout color','display rear-glass color','center rear-cutout depth',
    'center center-glass color','alpha center-glass depth','display center-glass color rim','display composite','display front-cutout color'
  ]);
  assert.deepEqual(clears,[['center',true,true],['center',true,false],['alpha',false,true]]);
});

test('materials drawn as geometry groups keep their passes even when single-material lists lack a writer',()=>{
  const scene=[['grouped',180,false,[[1,true],[.5,false]]],['center',100,true,glass],['tail',30,false,cutout]];
  const {records}=trace(scene);
  assert.ok(records.includes('display composite'));
  assert.ok(records.includes('center tail depth'));
  assert.ok(records.filter(r=>r==='display grouped color').length>=2);
});
