import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {vehicleDetailText, liveMotionReading} from '../plate/comma-trail-session.js';
import {createTrailPlayback, createTrailGpu, createTrailCanvas, trailStrokes} from '../plate/comma-trail-view.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const sample=(tMs,xMm,yMm=0,zMm=0,yawMrad=0)=>({tMs,xMm,yMm,zMm,yawMrad});
const event=(samples,fields={})=>({trip:'test',segment:0,samples,live:false,...fields});

test('the live readout separates measured motion, control requests and unavailable channels',()=>{
  const point={yawMrad:-22,telemetry:{standstill:false,speedMmps:-1,pitchMrad:0,gear:'reverse',
    steeringMdeg:0,accelMmps2:0,commandAccelMmps2:-1,brakePressed:false}};
  const original=structuredClone(point);
  const line=liveMotionReading(point);
  for(const term of ['Relative yaw -22 mrad','Speed -0.001 m/s','Acceleration 0 m/s²','Pitch 0 mrad',
      'Standstill no','gear reverse','steering angle 0°','Decel request 0.001 m/s²',
      'Gas pedal unavailable','Brake pedal released','Moving in reverse'])assert.ok(line.includes(term),term);
  assert.deepEqual(point,original);
  assert.equal(liveMotionReading(null),'');
  assert.equal(liveMotionReading({yawMrad:0}),'Relative yaw 0 mrad · Vehicle data unavailable');
});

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

test('invalid live ages cannot certify a fresh road overlay',()=>{
  for(const ageMs of [null,-1,NaN,Infinity,'10',1500]){
    const run=createTrailPlayback();
    run.receive(event([sample(100,9)],{live:true,ageMs,preview:{lanes:[],path:[[0,0,0],[1,0,0]]}}),500);
    const still=run.frame(500);
    assert.equal(still.stale,true);assert.equal(still.car.xMm,9);assert.equal(still.preview,null);
  }
});

test('a retry or late fit cannot restart the live clock, restore a road or rewind an earlier segment',()=>{
  const run=createTrailPlayback(), plan={lanes:[],path:[[0,0,0],[800,0,0]]};
  const frame=event([sample(100,7)],{live:true,segment:1,preview:plan,ageMs:1300});
  run.receive(frame,400);
  assert.equal(run.frame(599).stale,false);
  assert.equal(run.frame(600).stale,true);
  run.receive({...frame,append:true,ageMs:0},601);
  run.receive({...frame,append:true,samples:[],ageMs:0},602);
  run.receive({...frame,append:true,segment:0,samples:[sample(200,8)],ageMs:0},603);
  const still=run.frame(604);
  assert.equal(still.samples.length,1);assert.equal(still.car.xMm,7);
  assert.equal(still.stale,true);assert.equal(still.preview,null);
  run.receive({...frame,append:true,samples:[sample(350,11)],ageMs:0},605);
  assert.equal(run.frame(606).stale,false);
  assert.equal(run.frame(606).samples.length,2);
  run.receive(event([sample(0,9)]),607);
  assert.equal(run.frame(1800).live,false);
  assert.equal(run.frame(1800).car.xMm,9);
});

test('body-frame prediction stays anchored to its measured heading and expires after one second of replay',()=>{
  const playback=createTrailPlayback();
  const p=sample(0,0);
  p.telemetry={preview:{path:[[0,0,0],[10000,1000,500]],lanes:[]}};
  playback.receive(event([p,sample(1000,1000),sample(3000,3000)]),0);
  playback.frame(0);
  const frame=playback.frame(500), plans=[];
  trailStrokes({...frame,showRoad:true},(a,b,color)=>{if(color===0xffb950)plans.push([a,b]);});
  assert.deepEqual(plans,[[[0,.08,.5],[1,.58,-9.5]]]);
  assert.equal(playback.frame(1500).preview,null);
});

test('GPU and Canvas show a moving Gravy Guy with zero strokes by default and two optional road strokes',()=>{
  const playback=createTrailPlayback();
  const plan={path:[[0,0,0],[4000,1000,500]],lanes:[[[0,-1200,0],[4000,-1200,0]]]};
  const first=sample(0,0), last=sample(1000,10000,2000,1000,1571);
  first.telemetry={preview:plan};
  playback.receive(event([first,last]),0);
  const frame=playback.frame(0);
  const drawPositions=[], marks=[];
  const doc={createElement:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(){},drawImage(){}})})};
  globalThis.document=doc;
  globalThis.THREE=T;
  try {
    const gpu=createTrailGpu(T,{render(scene,camera){
      assert.equal(camera.aspect,1.5);
      const [lines,avatar]=scene.children;
      assert.equal(avatar.children.length,1);
      assert.ok(avatar.children[0].isSprite && avatar.children[0].material.map.isCanvasTexture);
      drawPositions.push(avatar.position.toArray());
      marks.push(lines.geometry.drawRange.count/2);
      assert.equal(lines.visible,lines.geometry.drawRange.count>0);
    }});
    let strokes=0;
    const sprites=[];
    const canvas=createTrailCanvas(T,{canvas:{ownerDocument:doc},save(){},restore(){},fillRect(){},beginPath(){},
      moveTo(){},lineTo(){},stroke(){strokes++;},drawImage(image,x,y,w,h){sprites.push([x,y,w,h]);}});
    for (const v of [frame,playback.frame(1000),{...frame,showRoad:true}]) {
      gpu.draw(v,600,400);canvas(v,600,400);
    }
    gpu.dispose();
    assert.deepEqual(marks,[0,0,2]); assert.equal(strokes,2);
    assert.equal(sprites.length,3);assert.ok(sprites.flat().every(Number.isFinite));
    assert.notDeepEqual(drawPositions[0],drawPositions[1]);
    assert.notDeepEqual(sprites[0].slice(0,2),sprites[1].slice(0,2));
  } finally {delete globalThis.document;delete globalThis.THREE;}
});

test('opt-in vehicle status distinguishes pedals, a signed request and actual reverse motion',()=>{
  assert.equal(vehicleDetailText(undefined,{pedals:false,reverse:false}),'');
  const data={gear:'reverse',speedMmps:0,gasPressed:true,brakePressed:false,commandAccelMmps2:-1250};
  assert.equal(vehicleDetailText(data),'Gas pedal pressed · Brake pedal released · Decel request 1.25 m/s² · Reverse gear selected');
  assert.equal(vehicleDetailText({...data,speedMmps:-1},{pedals:false}),'Moving in reverse');
  assert.match(vehicleDetailText({gear:'drive',speedMmps:200,commandAccelMmps2:1000},{reverse:false}),
    /Gas pedal unavailable · Brake pedal unavailable · Accel request 1.00/);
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

test('optional live road projects forward/right/up from the sphere under a quarter turn in stage units',async()=>{
  const {forEachCommaRoadSegment}=await import('../plate/comma-road-lines.js');
  const preview={lanes:[],path:[[0,0,0],[1000,2000,3000]]};
  const lines=[];
  forEachCommaRoadSegment({x:7,y:12,z:13,lookX:1000,lookZ:0},preview,(a,b,tint)=>lines.push([a,b,tint]));
  assert.equal(lines.length,1);
  const [[a,b,tint]]=lines;
  assert.equal(tint,0xffb950);
  assert.ok(Math.abs(a.x-7)<1e-8 && Math.abs(a.y+9.68)<1e-8 && Math.abs(a.z-13)<1e-8);
  assert.ok(Math.abs(b.x-36)<1e-8 && Math.abs(b.y-77.32)<1e-8 && Math.abs(b.z-71)<1e-8);
  forEachCommaRoadSegment(null,preview,()=>assert.fail('missing actor'));
  forEachCommaRoadSegment({x:0,y:0,z:0,lookX:0,lookZ:0},preview,()=>assert.fail('no heading'));
});
