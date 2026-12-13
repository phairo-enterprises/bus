import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createRenderBorders} from '../plate/render-borders.js';
import {createPlateFields,PLATE_UNITS_PER_METRE as unit} from '../plate/plate-fields.js';
import {createNearFieldPass} from '../plate/near-field-pass.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const origin=new T.Vector3();
const cube=()=>new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial());
const pose=o=>new T.Vector3().setFromMatrixPosition(o.matrixWorld).toArray();

test('close actors, mobile platforms and new markers hold each cell through both render passes',()=>{
  const stage=new T.Group(),borders=createRenderBorders(T);
  const actor=new T.Group(),portrait=cube(),platform=cube(),marker=cube();
  actor.userData.plateOccupant={};
  portrait.position.set(.125,2.75,-.375);
  actor.add(portrait);
  platform.userData.translatedActivity=true;
  stage.add(actor,platform);
  for(const o of [actor,platform,marker])o.position.set(-.875,-2.125,3.125);
  borders.index(stage,new Set());
  stage.add(marker);borders.add(marker);
  for(let tick=0;tick<=8;tick++){
    const expected=tick<7?[-1,-2,3]:[0,-3,4];
    borders.refresh([origin],10);
    stage.updateWorldMatrix(true,true);
    stage.updateMatrixWorld(true);
    for(const o of [actor,platform,marker]){
      assert.deepEqual(pose(o),expected);
      assert.deepEqual(o.position.toArray(),[-.875+tick/8,-2.125-tick/8,3.125+tick/8]);
    }
    const child=expected.map((v,i)=>v+portrait.position.getComponent(i));
    assert.deepEqual(pose(portrait),child);
    assert.deepEqual(borders.bounds(portrait).getCenter(new T.Vector3()).toArray(),child);
    borders.restore();
    for(const o of [actor,platform,marker]){
      assert.deepEqual(pose(o),o.position.toArray());
      assert.equal(o.matrixAutoUpdate,true);
      o.position.add(new T.Vector3(.125,-.125,.125));
    }
  }
});

test('the exact nearest border chooses the field before stepping, including a second observer',()=>{
  const borders=createRenderBorders(T),marker=cube(),other=new T.Vector3(20,0,0);
  marker.position.x=25.5;
  borders.add(marker);
  borders.refresh([origin,other],5);
  assert.equal(pose(marker)[0],25.5);
  marker.position.x-=1/4096;
  borders.refresh([origin,other],5);
  assert.equal(pose(marker)[0],25);
  borders.refresh([origin],5);
  assert.equal(pose(marker)[0],25.5-1/4096);
  borders.refresh([other],5);
  assert.equal(pose(marker)[0],25);
  borders.refresh();
  assert.deepEqual(pose(marker),marker.position.toArray());
  borders.restore();
});

test('authored offsets survive indexing, compound motion and repeated refreshes',()=>{
  const stage=new T.Group(),borders=createRenderBorders(T);
  const fixed=cube(),cabinet=cube(),city=cube();
  city.userData.driftingCity=true;
  for(const o of [fixed,cabinet,city])o.position.set(2.125,3.25,-4.5);
  stage.add(fixed,cabinet,city);
  borders.index(stage,new Set([fixed]));
  city.position.x+=1.625;
  for(let pass=0;pass<2;pass++){
    borders.refresh([origin],12);
    for(const o of [fixed,cabinet])assert.deepEqual(pose(o),[2.125,3.25,-4.5]);
    assert.deepEqual(pose(city),[3.125,3.25,-4.5]);
  }
  borders.index(stage,new Set([fixed,cabinet,city]));
  assert.deepEqual(pose(city),[3.75,3.25,-4.5]);
  assert.equal(city.matrixAutoUpdate,true);
});

test('stepping a manual matrix under a scaled stage restores exact transforms on removal',()=>{
  const stage=new T.Group(),borders=createRenderBorders(T),marker=cube();
  stage.scale.set(2,4,2);stage.position.set(.125,.125,-.25);
  stage.add(marker);
  marker.matrixAutoUpdate=false;
  marker.matrix.makeTranslation(1.25,-1.125,-1.5);
  const original=marker.matrix.clone();
  borders.add(marker);
  borders.refresh([origin],12);
  stage.updateMatrixWorld(true);
  assert.deepEqual(pose(marker),[2,-4,-4]);
  borders.remove(marker);
  borders.restore();
  assert.equal(marker.matrixAutoUpdate,false);
  assert.ok(marker.matrix.equals(original));
  assert.deepEqual(pose(marker),[2.625,-4.375,-3.25]);
});

test('the field renderer steps only the near marker during submission and restores source poses at frame end',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(60,1,1,2000);
  scene.add(stage);
  camera.lookAt(0,0,1);camera.updateMatrixWorld(true);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const marker=cube(),actor={x:0,y:16,z:0,lookX:0,lookZ:1,facing:1};
  try{
    fields.indexStage();fields.setRadii(12,22);
    stage.add(marker);fields.trackObject(marker);
    for(const metres of [8,16,8]){
      marker.position.set(.875,-.125,metres*unit+.625);
      fields.beginFrame();
      fields.update(actor,0,camera);
      fields.drawVisible(()=>{
        scene.updateMatrixWorld(true);
        assert.deepEqual(pose(marker),metres<12?[0,0,metres*unit]:marker.position.toArray());
      });
      fields.endFrame();
      assert.deepEqual(pose(marker),marker.position.toArray());
    }
  }finally{fields.dispose();}
});

test('peer sprites keep the same pixel through depth, color and interrupted submissions',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(46,16/9,1,5000);
  scene.add(stage);camera.position.y=16;camera.updateMatrixWorld();
  const actor={x:0,y:0,z:0,lookX:0,lookZ:-1,facing:1};
  const body=new T.Group(),sprite=new T.Sprite(new T.SpriteMaterial({transparent:true}));
  body.userData.plateOccupant={};body.add(sprite);
  sprite.scale.set(36,36,1);sprite.position.y=16;
  const interrupt=new Error('interrupted submission'),submitted=[];
  let target=null,fail=false;
  const renderer={
    capabilities:{maxTextureSize:2048},autoClear:true,
    domElement:{clientWidth:1280,clientHeight:720,addEventListener(){},removeEventListener(){}},
    getDrawingBufferSize:v=>v.set(1280,720),getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearColor:c=>c.set(0),setClearColor(){},getClearAlpha:()=>1,clear(){},
    getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},
    render(world,lens){
      if(world!==scene || !body.visible || !sprite.visible || !sprite.layers.test(lens.layers))return;
      if(scene.autoUpdate)scene.updateMatrixWorld();
      submitted.push(pose(sprite));
      if(fail)throw interrupt;
    }
  };
  const fields=createPlateFields(T,renderer,scene,stage,[]),pass=createNearFieldPass(T,renderer);
  function draw(){
    fields.beginFrame();
    try{
      fields.update(actor,0,camera);
      stage.updateWorldMatrix(true,true);
      fields.drawVisible(()=>pass.draw(scene,camera,fields.hasVisibleNear(),null,fields.centerProjection()));
    }finally{fields.endFrame();}
  }
  try{
    fields.indexStage();fields.setRadii(12,22);
    stage.add(body);fields.trackObject(body);
    for(const [x,metres,abort] of [[-.875,4,false],[-.125,4,true],[-.125,4,false],[0,4,false],[.375,16,false]]){
      body.position.set(x,-.25,-metres*unit+.5);
      submitted.length=0;fail=abort;
      if(abort)assert.throws(draw,error=>error===interrupt);
      else draw();
      assert.ok(submitted.length>=(abort || metres===16?1:2));
      const expected=metres===16?[x,15.75,-metres*unit+.5]:[Math.floor(x),16,-metres*unit];
      for(const position of submitted)assert.deepEqual(position,expected);
      assert.deepEqual(pose(body),body.position.toArray());
      assert.equal(body.matrixAutoUpdate,true);
      assert.equal(scene.autoUpdate,true);
      assert.equal(target,null);
    }
  }finally{fields.dispose();pass.dispose();sprite.material.dispose();}
});

test('compound bounds match all eight corners through reflection, shear, projection and live vertex edits',()=>{
  const stage=new T.Group(),parent=new T.Group(),body=cube(),pane=cube(),borders=createRenderBorders(T);
  parent.matrixAutoUpdate=false;
  body.position.set(.0625,-4.75,1.25);
  body.rotation.set(.3,-.7,.5);
  body.scale.set(-2,.625,4);
  pane.userData.cabinetPane={width:5.25,height:10.5};
  pane.rotation.set(.2,-.8,.4);
  pane.scale.set(1,1,.125);
  parent.add(body,pane);
  stage.add(parent);
  borders.index(stage,new Set());
  const bases=[
    [1,0,0,-0,0,1,0,0,0,0,1,0,0,0,0,1],
    [0,-4,1,1024.75,3,0,-.625,-.3125,1,-2,-1,16,0,0,0,1],
    [2,-.3,1,4,7,1.5,-1,2,0,-1,.125,0,.0001,0,0,1],
    [1,0,0,2,0,0,0,1,0,0,-.25,-2,0,0,0,1]
  ];
  for(const entries of bases){
    parent.matrix.set(...entries);
    const attr=body.geometry.attributes.position;
    attr.setX(0,attr.getX(0)+1.625);
    attr.needsUpdate=true;
    pane.userData.cabinetPane.width+=.125;
    borders.refresh();
    const full=new T.Box3().setFromBufferAttribute(attr).applyMatrix4(body.matrixWorld);
    const {width,height}=pane.userData.cabinetPane;
    const aperture=new T.Matrix4().compose(pane.position,pane.quaternion,new T.Vector3(width,height,1));
    const glass=pane.geometry.boundingBox.clone().applyMatrix4(aperture.premultiply(parent.matrixWorld));
    assert.deepEqual(borders.bounds(body),full);
    assert.deepEqual(borders.bounds(pane),glass);
    assert.deepEqual(borders.bounds(parent),full.union(glass));
  }
});

test('empty, degenerate and nonfinite box transforms retain Three corner selection',()=>{
  const stage=new T.Group(),body=cube(),borders=createRenderBorders(T);
  body.matrixAutoUpdate=false;
  stage.add(body);
  borders.index(stage,new Set());
  const local=body.geometry.boundingBox;
  for(const extent of [0,-0,Number.MIN_VALUE,1e308,Infinity,null]){
    if(extent===null)local.makeEmpty();
    else local.set(new T.Vector3(-extent,0,-0),new T.Vector3(extent,1,0));
    body.matrix.set(2,1,-2,0,0,-.5,0,-0,-1,0,0,0,0,0,0,1);
    borders.refresh();
    assert.deepEqual(borders.bounds(body),local.clone().applyMatrix4(body.matrixWorld));
  }
});
