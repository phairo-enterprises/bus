import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createBlindSpotProjector} from '../plate/blind-spot-projector.js';
import {avatarEyeOpacity,createAvatarEyeMesh} from '../plate/gravy-avatar.js';
import {pullBackToOverview} from '../plate/observation-camera.js';
import {avatarScreenAnchor,cameraBasis} from '../plate/plate-camera.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const state={actor:{x:0,y:0,z:0,lookX:0,lookZ:-1,lookRoll:.1}};

test('the world shell emerges continuously without hiding the forward view on the follow rail',()=>{
  const camera=new T.PerspectiveCamera(),eye=new T.Vector3();
  const body=createAvatarEyeMesh(T,resource=>resource);
  let previous=0;
  for(let distance=0;distance<=160;distance+=.25){
    camera.position.z=distance;
    const opacity=avatarEyeOpacity(state,'follow',camera,eye);
    assert.ok(opacity>=previous && opacity-previous<.004);
    if(distance<=16)assert.equal(opacity,0);
    body.update(state.actor,eye,opacity);
    body.mesh.traverse(part=>{
      assert.equal(part.material.opacity,opacity);
      assert.equal(part.material.depthWrite,false);
      assert.equal(part.material.transparent,true);
    });
    previous=opacity;
  }
  assert.ok(previous>0 && previous<.5);
  assert.equal(body.mesh.rotation.z,state.actor.lookRoll);
  for(const mode of ['close','wide'])assert.equal(avatarEyeOpacity(state,mode,camera,eye),previous);
  assert.equal(avatarEyeOpacity(state,'first',camera,eye),0);
  assert.equal(avatarEyeOpacity({...state,drivingBodies:{}},'follow',camera,eye),0);
  assert.equal(avatarEyeOpacity({actor:{hollowSoulTraveler:true}},'follow',camera,eye),0);
  for(const mode of ['free','director']){
    body.update(state.actor,eye,avatarEyeOpacity(state,mode,camera,eye));
    assert.equal(body.mesh.material.opacity,1);
    assert.equal(body.mesh.material.depthWrite,true);
  }
});

test('an opaque map portrait holds its projected size on both sides of 1x until the world ball meets it',t=>{
  const w=1280,h=720,viewport={width:w,height:h};
  const camera=new T.PerspectiveCamera(46,w/h,1,1e7),eye=new T.Vector3(0,16,0);
  const projector=createBlindSpotProjector(T,new T.Scene());
  const primary={x:0,y:16/29,z:0,yaw:Math.PI,pitch:0,roll:0};
  let mapPaints=[],outlineOpacity=0,segments=0;
  const paint={setTransform(){},clearRect(){},beginPath(){segments=0;},moveTo(){},lineTo(){segments++;},closePath(){},
    fill(){},stroke(){if(segments===8 && this.lineWidth===1.25)outlineOpacity=this.globalAlpha;},
    save(){},restore(){},rect(){},clip(){},drawImage(){mapPaints.push(this.globalAlpha);}};
  const canvas={style:{},dataset:{},getContext:()=>paint,ownerDocument:{
    createElement:()=>({getContext:()=>({...paint})}),
    defaultView:{devicePixelRatio:1,matchMedia:()=>({matches:false})}}};
  let portrait;
  t.mock.method(globalThis,'drawGravyAvatar',(ctx,x,y,r,b,pose)=>{
    portrait={x,y,r,alpha:ctx.globalAlpha,pose};
  });
  function sample(zoom,hidePortrait=false,options={}){
    const target=new T.Vector3(0,60,-64);
    camera.position.copy(target).add(new T.Vector3(0,0,376));camera.lookAt(target);
    const progress=pullBackToOverview(camera,eye,zoom,w/h,10000,state.actor,1,376);
    camera.updateMatrixWorld();
    const anchor=avatarScreenAnchor(camera,eye,w,h,false);
    portrait=null;mapPaints=[];outlineOpacity=0;
    const solids=[-2,2].map(z=>({x:0,y:primary.y,z,w:.5,h:.5,d:.5}));
    globalThis.ObservationMap.draw(canvas,{primary,projector,cameraBasis:cameraBasis(camera),solids,visionRadius:10000/29},
      {view:'follow',zoom,overviewProgress:progress,anchor,viewport,hidePortrait,...options});
    if(hidePortrait){assert.equal(portrait,null);return;}
    assert.ok(portrait,'portrait on pullback at '+zoom);
    assert.equal(portrait.alpha,1);
    assert.equal(portrait.pose,primary);
    const deck=projector.localPoint({x:0,y:projector.socket.position.y,z:0});
    const deckY=h/2*(1-new T.Vector3(deck.x,deck.y,deck.z).project(camera).y);
    assert.ok(Math.abs(portrait.x-anchor.x)<.001);
    const placement=globalThis.ObservationMap.placement(canvas);
    const top=Number(canvas.style.transform.match(/,(-?\d+)px/)[1]);
    assert.ok(placement.frame.every(([,y])=>y>=top && y<=top+placement.height),'backing contains the projected casing at '+zoom);
    return {map:portrait.r,world:anchor.radius,portraitY:portrait.y,worldY:anchor.y,deckY,mapPaints,outlineOpacity,placement};
  }
  const start=sample(1);
  assert.ok(start.world>start.map);
  assert.ok(Math.abs(start.deckY-start.portraitY-start.map)<1);
  assert.ok(start.portraitY>start.worldY);
  assert.equal(start.outlineOpacity,.66);
  assert.equal(sample(2).outlineOpacity,0);
  const emerging=sample(1.9999).outlineOpacity;
  assert.ok(emerging>0 && emerging<1/255);
  let previous=Infinity;
  for(const zoom of [2,1.5,1,.75,.5,.35,.27,.25]){
    const {map,world}=sample(zoom);
    assert.ok(Math.abs(map-start.map)<.001,'map radius at '+zoom);
    assert.ok(world<previous);
    previous=world;
  }
  for(const zoom of [4.8,4,3])sample(zoom);
  const parityZoom=start.map/start.world;
  assert.ok(parityZoom>=.25 && parityZoom<1);
  const atParity=sample(parityZoom);
  assert.ok(Math.abs(atParity.world-atParity.map)<.001);
  assert.ok(Math.abs(atParity.worldY-atParity.portraitY)<.001);
  const magnified=sample(1,false,{magnification:2});
  assert.equal(magnified.map,start.map*2);
  assert.equal(magnified.placement.range,start.placement.range/2);
  assert.equal(magnified.world,start.world);
  assert.deepEqual(magnified.placement.frame,start.placement.frame);
  assert.deepEqual(magnified.placement.lockPoint,start.placement.lockPoint);
  const zoomedParity=sample(parityZoom*2,false,{magnification:2});
  assert.ok(Math.abs(zoomedParity.portraitY-zoomedParity.worldY)<.001);
  assert.ok(Math.abs(zoomedParity.map-zoomedParity.world)<.001);
  const views=[0,.5,1].map(pan=>sample(1,false,{pan}));
  for(const [i,v] of views.entries()){
    assert.deepEqual(v.placement.frame,start.placement.frame);
    assert.deepEqual(v.placement.lockPoint,start.placement.lockPoint);
    assert.equal(v.placement.pan,i/2);
    if(i)assert.ok(v.portraitY>views[i-1].portraitY);
  }
  assert.ok(views[0].placement.rearFaces>0 && views[0].placement.frontFaces===0);
  assert.ok(views[1].placement.rearFaces>0 && views[1].placement.frontFaces>0);
  assert.ok(views[2].placement.rearFaces===0 && views[2].placement.frontFaces>0);
  sample(1,true);
  const folded=sample(.25),opening=sample(.2499),unfolding=sample(.22);
  assert.equal(folded.mapPaints.length,1);
  assert.equal(opening.mapPaints[0],folded.mapPaints[0]);
  assert.ok(opening.mapPaints[1]>0 && opening.mapPaints[1]<1/255);
  assert.ok(unfolding.mapPaints[1]>opening.mapPaints[1] && unfolding.mapPaints[1]<folded.mapPaints[0]);
  t.diagnostic(`1280x720: world diameter ${(2*start.world).toFixed(2)} px at 1x; map diameter ${(2*start.map).toFixed(2)} px; parity at ${parityZoom.toFixed(4)}x`);
});
