import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createTrailPlayback, createTrailGpu, createTrailCanvas, trailStrokes} from '../plate/comma-trail-view.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const sample=(tMs,xMm,yMm=0,zMm=0,yawMrad=0)=>({tMs,xMm,yMm,zMm,yawMrad});
const event=(samples,fields={})=>({trip:'test',segment:0,samples,live:false,...fields});

test('replay follows timestamps, crosses the heading wrap through the short arc and resumes without a background jump',()=>{
  const playback=createTrailPlayback();
  const data=[sample(200,0,0,0,3100),sample(1200,10000,1000,200,-3100)];
  playback.receive(event(data),0);
  playback.frame(100);
  const halfway=playback.frame(600);
  assert.deepEqual([halfway.car.xMm,halfway.car.yMm,halfway.car.zMm],[5000,500,100]);
  assert.ok(Math.abs(halfway.car.yaw-Math.PI)<1e-6);
  playback.suspend();
  assert.equal(playback.frame(8000).time,700);
  playback.toggle();
  assert.equal(playback.frame(9000).time,700);
  playback.seek(1200);playback.toggle();
  assert.equal(playback.frame(10000).time,200);
});

test('live tail deduplicates replayed chunks, ages out the preview and starts a separate segment at its own origin',()=>{
  const playback=createTrailPlayback();
  const plan={lanes:[],path:[[0,0,0],[1200,0,0]]};
  const samples=Array.from({length:2100},(_,i)=>sample(i*100,i*1000));
  playback.receive(event(samples,{live:true,preview:plan}),100);
  let current=playback.frame(100);
  assert.equal(current.samples.length,2048);assert.equal(current.start,0);
  assert.deepEqual(current.preview,plan);
  playback.receive(event(samples.slice(-2),{live:true,append:true,preview:plan}),200);
  current=playback.frame(2800);
  assert.equal(current.samples.length,2048);assert.equal(current.preview,null);assert.equal(current.stale,true);
  playback.receive(event([sample(1000000,0)],{live:true,append:true,segment:1}),2900);
  const reset=playback.frame(2900);
  assert.equal(reset.start,1000000);assert.equal(reset.samples.length,1);
  playback.receive(null);assert.equal(playback.frame(4000),null);
});

test('body-frame prediction stays anchored to its measured heading and expires after one second of replay',()=>{
  const playback=createTrailPlayback();
  const p=sample(0,0);
  p.telemetry={preview:{path:[[0,0,0],[10000,1000,500]],lanes:[]}};
  playback.receive(event([p,sample(1000,1000),sample(3000,3000)]),0);
  playback.frame(0);
  const frame=playback.frame(500), plans=[];
  trailStrokes(frame,(a,b,color)=>{if(color===0xffb950)plans.push([a,b]);});
  assert.deepEqual(plans,[[[0,.08,.5],[1,.58,-9.5]]]);
  assert.equal(playback.frame(1500).preview,null);
});

test('both engine renderers receive finite, three-dimensional driven and predicted strokes from the same pose',()=>{
  const playback=createTrailPlayback();
  playback.receive(event([sample(0,0),sample(1000,10000,2000,1000,1571)],{live:true,preview:{
    path:[[0,0,0],[4000,1000,500]],lanes:[[[0,-1200,0],[4000,-1200,0]]]
  }}),0);
  const frame=playback.frame(0);
  let vertices,segments=0;
  const gpu=createTrailGpu(T,{render(scene,camera){
    assert.equal(camera.aspect,1.5);
    const g=scene.children[0].geometry;
    vertices=g.drawRange.count;
    assert.ok(vertices>100);
    assert.ok(g.getAttribute('position').array.slice(0,vertices*3).every(Number.isFinite));
  }});
  const ctx={fillRect(){},beginPath(){},moveTo(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));},
    lineTo(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));},stroke(){segments++;}};
  gpu.draw(frame,600,400);gpu.dispose();
  createTrailCanvas(T,ctx)(frame,600,400);
  assert.ok(segments>vertices/2-20 && segments<=vertices/2);
});

test('natural completion requests one further part while an explicit end seek stays on that part',()=>{
  const play=createTrailPlayback(), data=event([sample(0,0),sample(150,10)],{more:true});
  play.receive(data,0);
  assert.equal(play.frame(10).nextPart,false);
  assert.equal(play.frame(160).nextPart,true);
  assert.equal(play.frame(340).nextPart,false);
  play.receive(data,1000);
  play.seek(150);
  assert.equal(play.frame(1250).nextPart,false);
});
