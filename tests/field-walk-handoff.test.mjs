import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPlateFields,PLATE_UNITS_PER_METRE as unit} from '../plate/plate-fields.js';
import {NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('a moving visible body remains in the map and the world on both legs across a cold outer face',()=>{
  const scene=new T.Scene(),stage=new T.Group();
  const body=new T.Mesh(new T.SphereGeometry(1),new T.MeshBasicMaterial());
  scene.add(stage);stage.add(body);
  const camera=new T.PerspectiveCamera(60,1,1,10000);
  const actor={x:0,y:unit,z:0,facing:1,lookX:0,lookZ:1};
  camera.lookAt(0,0,10*unit);camera.updateMatrixWorld(true);
  // The texture limit leaves the far face unresolved for this viewport.
  const renderer={capabilities:{maxTextureSize:256},xr:{enabled:false},
    domElement:{clientWidth:360,clientHeight:360,addEventListener(){},removeEventListener(){}},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor(){},setRenderTarget(){},setClearColor(){},render(){}};
  const fields=createPlateFields(T,renderer,scene,stage,[]);
  fields.setFarResolution(1024);
  try{
    fields.indexStage();
    for(const radii of [[12,21.75],[16,29]]){
      fields.setRadii(...radii);
      const [inner,outer]=radii;
      const path=[inner-1,inner+.2,outer-.2,outer+.2,outer+1,outer+.2,outer-.2,inner+.2,inner-1];
      for(const [tick,metres] of path.entries()){
        body.position.set(0,0,metres*unit);
        fields.update(actor,tick/60,camera);
        const band=metres<inner?'near':metres<outer?'middle':'far';
        assert.equal(fields.inspect()[band],1);
        if(band==='far')assert.equal(body.layers.mask,1<<1);
        fields.drawVisible(()=>assert.equal(body.layers.mask,band==='near'?1<<NEAR_FIELD_LAYER:1));
        const solids=fields.mapSnapshot().solids;
        assert.equal(solids.length,1);
        assert.ok(Math.abs(solids[0].z-metres)<1e-5);
      }
      body.visible=false;
      fields.update(actor,1,camera);
      assert.equal(fields.mapSnapshot().solids.length,0);
      body.visible=true;
    }
  }finally{fields.dispose();body.geometry.dispose();body.material.dispose();}
});
