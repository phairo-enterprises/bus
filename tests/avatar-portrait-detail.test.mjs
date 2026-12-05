import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {drawGravyAvatar} from '../plate/gravy-avatar.js';
import {ZERO_CAST} from '../plate/zero-cast.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('posed cast portraits retain their chosen size, eye direction and costume artwork',t=>{
  const previous=globalThis.THREE;
  globalThis.THREE=T;
  t.after(()=>previous===undefined?delete globalThis.THREE:globalThis.THREE=previous);
  const doc={createElement(){
    let path=[];
    const canvas={ownerDocument:doc};
    const ctx={canvas,globalAlpha:1,paths:[],save(){},restore(){},scale(){},closePath(){},clip(){},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData(pixels){this.pixels=pixels.data;this.paths=[];},beginPath(){path=[];},
      moveTo(...p){path.push(p);},lineTo(...p){path.push(p);},rect(){},arc(...p){path.push(p);},
      ellipse(...p){path.push(p);},fill(){this.paths.push([this.fillStyle,path]);},
      drawImage(source){this.source=source;}};
    canvas.getContext=()=>ctx;
    return canvas;
  }};
  const outer=doc.createElement('canvas').getContext('2d');
  const basis={forward:new T.Vector3(0,0,-1),up:new T.Vector3(0,1,0),right:new T.Vector3(1,0,0)};
  function paint(tint,yaw,roll=0,coarse=false,plain=false){
    drawGravyAvatar(outer,80,80,32,basis,{x:0,y:0,z:0,yaw,pitch:.1,roll},tint,coarse,plain);
    const source=outer.source;
    return {source,paths:structuredClone(source.getContext('2d').paths)};
  }
  for(const actor of Object.values(ZERO_CAST)){
    const front=paint(actor.color,0),turned=paint(actor.color,.75,.4);
    assert.equal(front.source.width,128,actor.name);
    const iris=p=>p.paths.find(([ink])=>ink==='#122d3c')?.[1];
    assert.ok(iris(front));
    assert.notDeepEqual(iris(front),iris(turned),actor.name);
    assert.equal(iris(paint(actor.color,Math.PI)),undefined,actor.name);
    assert.equal(paint(actor.color,0,0,true).source.width,64);
    assert.equal(paint(actor.color,0).source,front.source,'world and map reuse separate raster sizes');
  }
  const front=paint(ZERO_CAST.tangy.color,0),rolled=paint(ZERO_CAST.tangy.color,0,.8);
  const costume=p=>p.paths.filter(([ink])=>['#925535','#c84f55'].includes(ink));
  assert.ok(costume(front).length>=4,'three crown spikes and tie');
  assert.notDeepEqual(costume(front),costume(rolled),'the costume turns with the body');
  assert.deepEqual(costume(paint(ZERO_CAST.tangy.color,0,0,false,true)),[]);
  const sidePose={x:0,y:0,z:0,yaw:Math.PI/2,pitch:0,roll:0};
  function samples(slice){
    drawGravyAvatar(outer,80,80,32,basis,sidePose,0x9bf5d8,false,true,.58,slice);
    const image=outer.source,data=image.getContext('2d').pixels;
    const sample=x=>data[(Math.floor(image.height/2)*image.width+x)*4+3];
    return [sample(32),sample(96)];
  }
  assert.deepEqual(samples({min:-1,max:0}),[255,0],'side view admits just the rear hemisphere');
  assert.deepEqual(samples({min:0,max:1}),[0,255],'pulling the survey forward reveals the opposite hemisphere');
  assert.deepEqual(samples({min:-1,max:1}),[255,255],'a centered survey shows the whole sphere');
});
