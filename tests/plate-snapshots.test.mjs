import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPlateSnapshots,snapshotPlateId} from '../plate/plate-snapshots.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
function fixture({glass=false,extraGlass=false}={}){
  const scene=new T.Scene(),stage=new T.Group(),owner=new T.Group();
  scene.add(stage);stage.add(owner);owner.userData.plateId='civic-hall';
  const body=new T.Mesh(new T.BoxGeometry(80,90,60),new T.MeshBasicMaterial({
    color:0x38b287,transparent:glass,opacity:glass?.6:1,depthWrite:!glass}));
  owner.add(body);owner.position.z=-900;
  const facade=new T.Mesh(new T.BoxGeometry(80,80,1),new T.MeshBasicMaterial({transparent:true,opacity:.5,depthWrite:false}));
  if(extraGlass){facade.position.z=35;owner.add(facade);}
  const camera=new T.PerspectiveCamera(50,1,.1,6000);
  let target=null,submissions=0,fail=false;
  const renderer={autoClear:true,getRenderTarget:()=>target,getClearColor:c=>c.set(0x443322),
    getClearAlpha:()=>1,setClearColor(){},setRenderTarget:value=>{target=value;},clear(){},outputEncoding:T.sRGBEncoding};
  const calls=[];
  const cache=createPlateSnapshots(T,renderer,scene,[],capture=>{
    submissions++;
    calls.push({objects:capture.children.slice(),color:body.material.colorWrite,writes:body.material.depthWrite});
    if(fail)throw Error('capture failed');
  });
  const entries=owner.children.map(object=>({object,band:'far',shown:true}));
  for(const entry of entries)cache.add(entry);
  cache.finishIndex();
  const borders={bounds:object=>new T.Box3().setFromObject(object),admits:()=>true};
  function step({admit=true,volume,scope,focal=480,lens=camera}={}){
    scene.updateMatrixWorld();lens.updateMatrixWorld();
    cache.update(lens,focal,volume,borders,fn=>{if(admit)fn();},256,scope);
  }
  return {stage,owner,body,facade,camera,cache,entries,step,renderer,calls,get target(){return target;},
    fail:()=>{fail=true;},get submissions(){return submissions;}};
}

test('the whole warm plate substitutes only inside the display pass, with aligned depth and live glass',()=>{
  const f=fixture({extraGlass:true}),{cache,body,facade}=f;
  assert.equal(snapshotPlateId(body),'civic-hall');
  f.step({admit:false});
  cache.draw(()=>assert.ok(body.visible));
  f.step();
  const tile=cache.active.get('civic-hall');
  assert.ok(tile);assert.ok(tile.target.depthTexture.isDepthTexture);
  assert.equal(tile.target.texture.encoding,T.sRGBEncoding);
  const card=tile.proxies[0];
  f.cache.draw(()=>{
    const frustum=new T.Frustum(),projection=new T.Matrix4();
    const accepts=camera=>!card.frustumCulled || frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)).intersectsObject(card);
    assert.ok(accepts(f.camera));
    const crop=f.camera.clone();
    crop.setViewOffset(960,540,0,0,96,54);
    assert.equal(accepts(crop),false);
  });
  assert.match(tile.proxies[0].material.fragmentShader,/uniform highp sampler2D depthImage;/);
  assert.deepEqual(f.calls[0].objects,[body]);assert.equal(f.target,null);
  assert.equal(cache.inspect().drawTriangles,2);assert.equal(cache.inspect().sourceTriangles,12);
  cache.draw(()=>{
    assert.equal(body.visible,false);assert.equal(facade.visible,true);assert.equal(tile.proxies[0].visible,true);
    assert.deepEqual(body.parent,f.owner);
  });
  assert.ok(body.visible);assert.equal(tile.proxies[0].visible,false);
  assert.throws(()=>cache.draw(()=>{throw Error('draw failed');}));assert.ok(body.visible);
  f.step();assert.equal(f.submissions,1);
  const p=new T.Vector3(1,2,-900);
  assert.ok(p.clone().applyMatrix4(tile.viewProjection).applyMatrix4(tile.inverseViewProjection).distanceTo(p)<1e-7);
  f.step({scope:'civic-hall'});assert.equal(cache.active.size,0);
  f.entries[1].band='middle';f.step();assert.equal(cache.active.size,0);
  f.entries[1].band='far';f.step();assert.equal(cache.active.size,1);
  f.step({volume:{planes:[new T.Plane(new T.Vector3(1,0,0),0)],floorShadows:[]}});assert.equal(cache.active.size,0);
  cache.dispose();assert.equal(tile.proxies[0].parent,null);assert.equal(cache.inspect().pixels,0);
});

test('a centred plate capture matches the projected pixel footprint including its one-texel border',()=>{
  const f=fixture(),near=900-60/2;
  f.step({focal:900});
  const tile=f.cache.active.get('civic-hall');
  for(const [side,extent] of [[tile.width,80],[tile.height,90]]){
    const demand=900*extent/near+2;
    assert.ok(side>=demand && side-demand<8);
  }
  f.cache.dispose();
});

test('moving a plate rigidly reuses its angle, changing the view or material restores the source immediately',()=>{
  const f=fixture(),{cache,camera,owner,body}=f;
  f.step();const original=cache.active.get('civic-hall');
  owner.position.x+=37;camera.position.x+=37;f.step();assert.equal(original,cache.active.get('civic-hall'));
  const image=new T.Vector3(37,0,-900).applyMatrix4(original.viewProjection);
  assert.ok(Math.abs(image.x)<1e-6);
  camera.position.x+=280;f.step({admit:false});assert.equal(cache.active.size,0);
  f.step();assert.equal(f.submissions,2);
  camera.position.x-=280;f.step();assert.equal(cache.active.get('civic-hall'),original);
  body.material.color.set(0xffb425);f.step({admit:false});assert.equal(cache.active.size,0);
  f.step();assert.equal(f.submissions,3);
  cache.invalidateViews();assert.equal(cache.inspect().pixels,0);
  f.step();assert.equal(f.submissions,4);
  cache.dispose();
});

test('warm plate transforms change only when the plate translates',t=>{
  const f=fixture();
  t.after(()=>f.cache.dispose());
  f.step();
  const tile=f.cache.active.get('civic-hall'),card=tile.proxies[0];
  assert.ok(tile.viewProjection.equals(tile.baseProjection));
  assert.ok(tile.inverseViewProjection.equals(tile.baseProjection.clone().invert()));
  assert.ok(card.position.equals(tile.anchor));
  const products=t.mock.method(tile.viewProjection,'multiplyMatrices');
  const inverses=t.mock.method(tile.inverseViewProjection,'invert');
  const placements=t.mock.method(card.position,'copy');
  const lens=f.camera.clone();
  lens.position.x=.25;
  for(let i=0;i<120;i++){
    // The second lens views the same warm tile. The plate moves once and returns.
    const shift=i>=40 && i<80?37:0;
    f.owner.position.x=shift;
    lens.position.x=shift+.25;
    f.step({lens,admit:false});
    assert.equal(f.cache.active.get('civic-hall'),tile);
    assert.equal(card.position.x,tile.anchor.x+shift);
    const point=new T.Vector3(shift,0,-900);
    const image=point.clone().applyMatrix4(tile.viewProjection);
    assert.ok(Math.abs(image.x)<1e-8);
    assert.ok(image.applyMatrix4(tile.inverseViewProjection).distanceTo(point)<1e-8);
  }
  assert.deepEqual([products,inverses,placements].map(operation=>operation.mock.callCount()),[2,2,2]);
  assert.equal(f.submissions,1);
});

test('near plates first classify their snapshot materials on admission to the far field',()=>{
  const f=fixture(),material=f.body.material;
  let reads=0;
  Object.defineProperty(material,'colorWrite',{get(){reads++;return true;}});
  try{
    f.entries[0].band='near';
    f.step({admit:false});
    assert.equal(reads,0);
    f.entries[0].band='far';
    f.step({admit:false});
    assert.ok(reads>0);
  }finally{f.cache.dispose();}
});

test('translucent plates retain blended color and capture nearest-surface depth independently',()=>{
  const f=fixture({glass:true}),{cache,body}=f;
  f.step();const tile=cache.active.get('civic-hall');
  assert.deepEqual(f.calls.map(({color,writes})=>[color,writes]),[[true,false],[false,true]]);
  assert.deepEqual([body.material.colorWrite,body.material.depthWrite],[true,false]);
  assert.equal(tile.proxies.length,1);assert.equal(tile.proxies[0].material.transparent,true);
  assert.equal(tile.proxies[0].material.depthWrite,false);
  cache.dispose();
});

test('failed capture restores render state and keeps the original plate available',()=>{
  const f=fixture();
  f.fail();assert.throws(()=>f.step(),/capture failed/);
  assert.equal(f.target,null);assert.ok(f.renderer.autoClear);assert.ok(f.body.visible);
  assert.equal(f.cache.active.size,0);f.cache.dispose();
});

test('a hidden city alternative never blocks a card, and changing the visible members invalidates it',()=>{
  const f=fixture({extraGlass:true}),{body,facade,entries,cache}=f;
  f.step();
  body.visible=false;entries[0].shown=false;
  f.step({admit:false});
  assert.equal(cache.active.size,0);assert.equal(body.visible,false);
  f.step();assert.deepEqual(f.calls.at(-1).objects,[facade]);
  cache.draw(()=>{assert.equal(body.visible,false);assert.equal(facade.visible,false);});
  assert.equal(body.visible,false);assert.equal(facade.visible,true);
  body.visible=true;entries[0].shown=true;facade.visible=false;entries[1].shown=false;
  f.step();assert.deepEqual(f.calls.at(-1).objects,[body]);
  cache.dispose();
});

test('nested environment LOD keeps its displayed variant after capturing the original plate surface',()=>{
  const f=fixture(),{body,cache}=f;
  const original=body.geometry,paint=body.material;
  body.environmentLod={geometry:original,material:paint};
  const display=new T.PlaneGeometry(1,1),displayPaint=new T.MeshBasicMaterial({color:0xff00ff});
  body.geometry=display;body.material=displayPaint;
  f.step();
  const tile=cache.active.get('civic-hall');assert.ok(tile);
  assert.equal(tile.parts[0].geometry,original);assert.equal(tile.parts[0].material,paint);
  assert.equal(body.geometry,display);assert.equal(body.material,displayPaint);
  f.step();assert.equal(f.submissions,1);
  cache.dispose();
});
