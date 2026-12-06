import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createBlindSpotProjector} from '../plate/blind-spot-projector.js';
import {avatarEyeOpacity,avatarDisplayScale,createAvatarEyeMesh} from '../plate/gravy-avatar.js';
import {pullBackToOverview} from '../plate/observation-camera.js';
import {avatarScreenAnchor,avatarScreenFootprint,cameraBasis} from '../plate/plate-camera.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const state={actor:{x:0,y:0,z:0,lookX:0,lookZ:-1,lookRoll:.1}};

test('the local shell keeps one translucent opacity throughout external follow and survey views',()=>{
  const camera=new T.PerspectiveCamera(),eye=new T.Vector3();
  const body=createAvatarEyeMesh(T,resource=>resource);
  assert.equal(body.mesh.children.length,0);
  for(const view of ['follow','close','wide','free','director']){
    let exterior=0;
    for(let z=500;z>=1;z--){
      const zoom=z/100;
      camera.position.set(0,16,376*(5/zoom-1)/4);
      const opacity=avatarEyeOpacity(state,view,camera,eye,zoom);
      if(camera.position.distanceTo(eye)>16){
        assert.ok(opacity>0 && opacity<1);
        if(exterior)assert.equal(opacity,exterior);
        exterior=opacity;
      }else assert.equal(opacity,0);
      body.update(state.actor,eye,opacity);
      assert.equal(body.mesh.material.opacity,opacity);
      assert.equal(body.mesh.material.depthWrite,false);
      assert.equal(body.mesh.material.transparent,true);
      assert.equal(body.mesh.material.alphaTest,0);
    }
    assert.ok(exterior>0);
  }
  assert.equal(body.mesh.rotation.z,state.actor.lookRoll);
  for(const [s,v] of [[state,'first'],[{...state,drivingBodies:{}},'follow'],[{actor:{hollowSoulTraveler:true}},'follow']]){
    assert.equal(avatarEyeOpacity(s,v,camera,eye,2),0);
  }
});

test('the close survey footprint follows the physical silhouette through the near plane and viewport edge',()=>{
  const w=800,h=600,camera=new T.PerspectiveCamera(90,w/h,1,1000);
  camera.updateMatrixWorld();
  const anchor=new T.Vector3(0,0,-40);
  const footprint=()=>avatarScreenFootprint(camera,anchor,w,h);
  const center=footprint(),r=300*16/Math.sqrt(40**2-16**2);
  assert.ok(Math.abs(Math.max(...center.map(p=>p[0]))-(w/2+r))<1e-8);
  assert.ok(Math.abs(Math.min(...center.map(p=>p[1]))-(h/2-r))<1e-8);
  anchor.set(0,-16,-.75);
  assert.equal(avatarScreenAnchor(camera,anchor,w,h,false),null);
  const near=footprint();
  assert.ok(near.length>=3);
  for(const [x,y] of near)assert.ok(x>=-1e-8 && x<=w+1e-8 && y>=h/2-1e-8 && y<=h+1e-8);
  assert.ok(Math.max(...near.map(p=>p[1]))>h-.0001);
  anchor.set(0,0,50);assert.deepEqual(footprint(),[]);
  anchor.set(400,0,-40);assert.deepEqual(footprint(),[]);
});

test('a subpixel shell gains image-plane coverage while retaining its physical optical depth',()=>{
  const camera=new T.PerspectiveCamera(46,16/9,1,1e7),eye=new T.Vector3(15,20,-33);
  camera.position.set(100000,35000,-300000);camera.lookAt(eye);camera.updateMatrixWorld();
  const anchor=avatarScreenAnchor(camera,eye,768,432,false);
  const body=createAvatarEyeMesh(T,resource=>resource);
  for(const ratio of [1,.5]){
    const scale=avatarDisplayScale(anchor,ratio);
    assert.ok(Math.abs(anchor.radius*ratio*scale-1.25)<1e-8);
    body.update(state.actor,eye,.32,scale,camera);body.mesh.updateMatrixWorld();
    const forward=camera.getWorldDirection(new T.Vector3());
    const depthPoint=new T.Vector3(0,0,-16).applyMatrix4(body.mesh.matrixWorld).sub(eye).dot(forward);
    assert.ok(Math.abs(depthPoint-16)<1e-8);
    assert.equal(body.mesh.material.depthTest,true);assert.equal(body.mesh.material.depthWrite,false);
  }
  body.update(state.actor,eye,.32,avatarDisplayScale({radius:26},1),camera);
  assert.deepEqual(body.mesh.scale.toArray(),[1,1,1]);
});

test('pullback projects the portrait through the world lens at the current hologram scale',t=>{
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
  let portrait,clock=0;
  t.mock.method(globalThis,'drawGravyAvatar',(ctx,x,y,r,b,pose,tint,coarse,plain,opacity,slice)=>{
    portrait={x,y,r,alpha:ctx.globalAlpha*opacity,pose,slice};
  });
  function sample(zoom,hidePortrait=false,options={},neutralShell){
    const target=new T.Vector3(0,60,-64);
    camera.position.copy(target).add(new T.Vector3(0,0,376));camera.lookAt(target);
    const progress=pullBackToOverview(camera,eye,zoom,w/h,10000,state.actor,1,376);
    camera.updateMatrixWorld();
    const anchor=avatarScreenAnchor(camera,eye,w,h,false);
    portrait=null;mapPaints=[];outlineOpacity=0;
    const solids=[-2,2].map(z=>({x:0,y:primary.y,z,w:.5,h:.5,d:.5}));
    const basis=cameraBasis(camera);
    if(neutralShell)basis.neutralShell=neutralShell;
    globalThis.ObservationMap.draw(canvas,{primary,projector,cameraBasis:basis,solids,visionRadius:10000/29},
      {view:'follow',zoom,overviewProgress:progress,anchor,viewport,hidePortrait,time:clock+=1000,...options});
    if(hidePortrait){assert.equal(portrait,null);return;}
    const placement=globalThis.ObservationMap.placement(canvas);
    const deck=projector.localPoint({x:0,y:projector.socket.position.y,z:0});
    const deckY=h/2*(1-new T.Vector3(deck.x,deck.y,deck.z).project(camera).y);
    const top=Number(canvas.style.transform.match(/,(-?\d+)px/)[1]);
    assert.ok(placement.frame.every(([,y])=>y>=top && y<=top+placement.height),'backing contains the projected casing at '+zoom);
    const depth=-eye.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const expectedMapRadius=Math.max(.65,16*h*.5*camera.projectionMatrix.elements[5]*placement.imageScale/Math.max(16,depth));
    const projected=eye.clone().project(camera);
    const x=depth>=placement.nearMetres*29?placement.imageX+projected.x*w/2*placement.imageScale:placement.imageX;
    const y=depth>=placement.nearMetres*29?placement.imageY-projected.y*h/2*placement.imageScale:placement.imageY;
    assert.ok(Math.hypot(x-placement.x,y-placement.y)<1e-6);
    assert.ok(Math.abs(placement.ballRadius-expectedMapRadius)<1e-6,'projected portrait radius at '+zoom);
    if(x+expectedMapRadius>0 && x-expectedMapRadius<w && y+expectedMapRadius>0 && y-expectedMapRadius<h){
      assert.ok(portrait,'visible portrait at '+zoom);
      assert.equal(portrait.alpha,mapPaints[0]);
      assert.ok(portrait.alpha>0 && portrait.alpha<1);
      assert.equal(portrait.pose,primary);
      assert.equal(portrait.r,placement.ballRadius);
    }else assert.equal(portrait,null,'the panned portrait is outside the viewport');
    return {map:placement.ballRadius,world:anchor?.radius,portraitY:y,worldY:anchor?.y,deckY,mapPaints,outlineOpacity,placement,slice:portrait?.slice};
  }
  const start=sample(1);
  assert.equal(start.slice,undefined);
  assert.equal(start.placement.pan,.5);
  assert.equal(start.outlineOpacity,0);
  let previous=Infinity;
  for(const zoom of [4.8,4,3,2,1.5,1,.75,.5,.35,.27,.25,.22,.01]){
    const {world,placement}=sample(zoom);
    assert.equal(placement.range,start.placement.range);
    assert.ok(world<previous);
    previous=world;
  }
  const focal=sample(4.8,false,{physicalFootprint:[[280,220],[380,220],[380,300],[280,300]]}).placement;
  assert.equal(focal.aperture,'body');
  assert.ok(focal.frame.every(([x,y])=>x>=280 && x<=380 && y>=220 && y<=300));
  const full=[[0,0],[w,0],[w,h],[0,h]];
  const low=[[0,h*.4],[w,h*.4],[w,h],[0,h]];
  const neutral=low.map(([x,y])=>[x/w,y/h]);
  for(const zoom of [4.4,4.75,4.99]){
    for(const pan of [0,.5,1]){
      const rest=sample(zoom,false,{physicalFootprint:low,pan},neutral);
      const turned=sample(zoom,false,{physicalFootprint:full,pan},neutral);
      assert.equal(rest.placement.aperture,'body');
      assert.equal(turned.placement.aperture,'body');
      assert.ok(Math.abs(rest.portraitY-turned.portraitY)<1);
      assert.deepEqual(rest.placement.frame,turned.placement.frame);
    }
  }
  const magnified=sample(1,false,{magnification:2});
  assert.equal(magnified.map,start.map*2);
  assert.equal(magnified.placement.range,start.placement.range/2);
  assert.equal(magnified.world,start.world);
  assert.deepEqual(magnified.placement.frame,start.placement.frame);
  assert.deepEqual(magnified.placement.lockPoint,start.placement.lockPoint);
  const views=[0,.5,1].map(pan=>sample(1,false,{pan}));
  for(const [i,v] of views.entries()){
    assert.deepEqual(v.placement.frame,start.placement.frame);
    assert.deepEqual(v.placement.lockPoint,start.placement.lockPoint);
    assert.equal(v.placement.pan,i/2);
    if(i)assert.ok(v.portraitY>views[i-1].portraitY);
  }
  assert.ok(views[1].placement.rearFaces>0 && views[1].placement.frontFaces>0);
  for(const v of views)assert.equal(v.slice,undefined,'the aperture clips the portrait in screen space');
  sample(1,true);
  for(const size of ['small','medium','large']){
    try{
      ObservationMap.setSize(size);
      const initial=sample(4.8),ordinary=sample(1),wide=sample(.22);
      assert.ok(initial.map>0 && ordinary.map>0 && wide.map>0);
      assert.ok(ordinary.placement.frame.length>=3 && wide.placement.frame.length>=3);
    }finally{ObservationMap.setSize('medium');}
  }
  t.diagnostic(`1280×720 world and map diameters at 1×: ${(2*start.world).toFixed(2)} and ${(2*start.map).toFixed(2)} px`);
});
