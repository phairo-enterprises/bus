import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createBlindSpotProjector} from '../plate/blind-spot-projector.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {avatarScreenAnchor,cameraBasis} from '../plate/plate-camera.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const map=globalThis.ObservationMap;

function fixture(width,height,{heading=0,pitch=0,bank=0,roll=0,rise=15}={}){
  const volume=createVisionVolume(T),eye=new T.Vector3(133,16,-227);
  const pose={x:eye.x,y:0,z:eye.z,lookX:Math.sin(heading),lookZ:Math.cos(heading),lookPitch:pitch,lookRoll:bank};
  volume.update(pose,{});
  const projector=createBlindSpotProjector(T,new T.Scene());
  const primary={x:eye.x/29,y:eye.y/29,z:eye.z/29,yaw:heading,pitch,roll:bank};
  const tilt=new T.Euler(-pitch,heading,bank,'YXZ');
  const camera=new T.PerspectiveCamera(46,width/height,1,24000);
  camera.userData.levelFollowDepth=325;
  camera.position.copy(eye).add(new T.Vector3(0,rise,-325).applyEuler(tilt));
  camera.up.set(0,1,0).applyEuler(tilt);
  camera.lookAt(eye.clone().add(new T.Vector3(0,rise,0).applyEuler(tilt)));
  camera.rotateZ(roll);camera.updateMatrixWorld();
  const snapshot={cameraBasis:cameraBasis(camera),projector,primary,rearDeck:volume.rearDeck,visionRadius:volume.radiusMetres()};
  let rasterTransform,blit;
  const fills=[],paint={setTransform(...args){rasterTransform=args;},clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},
    stroke(){},fill(){},clip(){},save(){},restore(){},rect(){},drawImage(){}};
  const display={...paint,setTransform(){},drawImage(layer,...dest){blit={layer,dest};},fill(){fills.push([this.fillStyle,this.globalAlpha]);}};
  const canvas={style:{},dataset:{},getContext:()=>display,ownerDocument:{
    createElement:()=>({getContext:()=>({...paint})}),
    defaultView:{devicePixelRatio:1,matchMedia:()=>({matches:width<600})}}};
  const anchor=avatarScreenAnchor(camera,eye,width,height,false);
  function sample(opts={}){
    map.draw(canvas,snapshot,{view:'follow',zoom:1,anchor,viewport:{width,height},...opts});
    return map.placement(canvas);
  }
  const caster=new T.Raycaster(),point=new T.Vector3();
  const [a,b,c,d]=volume.rearDeck;
  function hitsDeck(x,y){
    caster.setFromCamera({x:2*x/width-1,y:1-2*y/height},camera);
    return Boolean(caster.ray.intersectTriangle(a,b,c,false,point)||caster.ray.intersectTriangle(a,c,d,false,point));
  }
  return {sample,hitsDeck,fills,raster:()=>({blit,rasterTransform})};
}

test('the optical raster crops empty housing area without changing sample pitch, phase, image registration or controls',t=>{
  const previous=map.detail;
  t.after(()=>map.setDetail(previous));
  for(const [width,height] of [[1280,720],[390,844]]){
    for(const [detail,qualityCap] of [['low',216],['medium',width<600?480:960]]){
      map.setDetail(detail);
      const {sample,raster}=fixture(width,height),ordinary=sample();
      const frame=ordinary.frame;
      const xs=frame.map(p=>p[0]),ys=frame.map(p=>p[1]);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
      const gridLeft=Math.max(0,Math.floor(left)-2),gridTop=Math.max(0,Math.floor(top)-2);
      const gridW=Math.min(width,Math.ceil(right)+2)-gridLeft,gridH=Math.min(height,Math.ceil(bottom)+2)-gridTop;
      const density=Math.min(1,qualityCap/Math.max(gridW,gridH));
      const dx=Math.round(gridW*density)/gridW,dy=Math.round(gridH*density)/gridH;
      for(const [pan,magnification] of [[0,.5],[.5,1],[1,2]]){
        const view=sample({pan,magnification}),{blit:{layer,dest},rasterTransform}=raster();
        const [x,y,w,h]=dest;
        assert.equal(rasterTransform[0],dx);assert.equal(rasterTransform[3],dy);
        for(const phase of [(x-gridLeft)*dx,(y-gridTop)*dy])assert.ok(Math.abs(phase-Math.round(phase))<1e-8);
        assert.ok(Math.abs(w*dx-layer.width)<1e-8 && Math.abs(h*dy-layer.height)<1e-8);
        const opticalW=width*view.imageScale/magnification,opticalH=height*view.imageScale/magnification;
        const cx=(left+right)/2,cy=(top+bottom)/2;
        assert.ok(x<=cx-opticalW/2+1e-8 && x+w>=cx+opticalW/2-1e-8);
        assert.ok(y<=cy-opticalH/2+1e-8 && y+h>=cy+opticalH/2-1e-8);
        assert.ok(layer.width<=opticalW*dx+8 && layer.height<=opticalH*dy+8);
        assert.equal(view.radius,Math.max(view.ballRadius+4,Math.min(gridW,gridH)/2));
        assert.deepEqual(view.frame,ordinary.frame);assert.deepEqual(view.lockPoint,ordinary.lockPoint);
        if(width===1280 && detail==='medium' && pan===.5){
          assert.ok(layer.width*layer.height<gridW*gridH*.6);
          t.diagnostic(`housing ${gridW}×${gridH}, optical raster ${layer.width}×${layer.height}`);
        }
      }
    }
  }
});

function inside(points,x,y){
  let hit=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,ay]=points[i],[bx,by]=points[j];
    if((ay>y)!==(by>y) && x<ax+(bx-ax)*(y-ay)/(by-ay))hit=!hit;
  }
  return hit;
}

test('rear housing and drag polygon coincide with optical rays into the physical deck',()=>{
  for(const [width,height,pose] of [[1280,720,{}],[390,844,{}],[1280,720,{heading:.6,pitch:.19,bank:-.23,roll:.42}],
    [390,844,{heading:.7,pitch:-.24,bank:.27,roll:Math.PI}]]){
    const {sample,hitsDeck}=fixture(width,height,pose);
    const placement=sample(),frame=placement.frame;
    let on=0,off=0;
    for(let y=5;y<height;y+=17)for(let x=5;x<width;x+=19){
      const hit=hitsDeck(x,y);
      // The lip is raised 0.05 units and has a shallow bevel.
      if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>hitsDeck(x+dx,y+dy)!==hit))continue;
      assert.equal(inside(frame,x,y),hit,`deck at ${x},${y} on ${width}px, roll ${pose.roll??0}`);
      if(hit)on++;else off++;
    }
    assert.ok(on>40 && off>40);
    assert.ok(inside(frame,placement.lockPoint.x,placement.lockPoint.y));
    assert.equal(placement.inverted,pose.roll===Math.PI);
    const [rear,middle,front]=[0,.5,1].map(pan=>sample({pan}));
    assert.deepEqual(front.frame,rear.frame);
    assert.deepEqual(front.lockPoint,rear.lockPoint);
    assert.equal(front.ballRadius,rear.ballRadius,'panning moves the survey without zooming it');
    assert.ok(Math.abs(middle.x-(front.x+rear.x)/2)<.1);
    assert.ok(Math.abs(middle.y-(front.y+rear.y)/2)<.1);
    const magnified=sample({magnification:2,pan:.5});
    assert.deepEqual(magnified.frame,middle.frame);
    assert.equal(magnified.ballRadius,2*middle.ballRadius);
    assert.equal(sample({view:'first'}),null);
    assert.equal(sample({zoom:5}),null);
  }
});

test('the physical deck provides the follow backing and the smaller housing remains selectable',()=>{
  const {sample,fills}=fixture(1280,720);
  const medium=sample();
  assert.equal(medium.visionOpacity,1);
  assert.ok(fills.every(([style])=>style!=='#070b10'));
  try{
    map.setSize('small');
    const small=sample();
    const span=frame=>Math.max(...frame.map(p=>p[1]))-Math.min(...frame.map(p=>p[1]));
    assert.ok(span(small.frame)<span(medium.frame)*.8);
  }finally{map.setSize('medium');}
  const savedOpacity=map.opacity;
  let time=1000;
  try{
    for(const opacity of [0,.58,1]){
      map.setOpacity(opacity);
      for(const [coverage,blend] of [[2,0],[3,.5],[4,1],[100,1]]){
        fills.length=0;
        const overview=sample({overviewProgress:coverage,time:time+=100});
        assert.equal(overview.visionOpacity,1);
        const expected=opacity*blend*.16;
        assert.deepEqual(fills.filter(([color])=>color==='#070b10').map(([,alpha])=>alpha),expected?[expected]:[]);
      }
    }
  }finally{map.setOpacity(savedOpacity);}
  fills.length=0;
  sample({overviewProgress:4,visionPlacement:'aligned'});
  assert.ok(fills.every(([style])=>style!=='#070b10'));
});

test('the inverted hologram retains its transparent underside',()=>{
  const medium=fixture(1280,720).sample();
  const below=fixture(1280,720,{rise:-32,roll:Math.PI});
  const inverted=below.sample(),underside=below.sample({overviewProgress:4});
  assert.ok(inverted.frame.length>=3);
  assert.equal(inverted.inverted,true);
  assert.equal(underside.visionOpacity,1);
  assert.equal(inverted.range,medium.range);
  assert.ok(below.fills.every(([style,opacity])=>style!=='#070b10'||opacity!==1));
});

test('phone rotation changes the apparent plane while the chosen survey range stays fixed',()=>{
  for(const zoom of [2,1,.5,.25]){
    const upright=fixture(390,844).sample({zoom});
    const banked=fixture(390,844,{heading:.9,pitch:1.2,roll:.87}).sample({zoom});
    const inverted=fixture(390,844,{pitch:-.9,roll:Math.PI,rise:-48}).sample({zoom});
    assert.notDeepEqual(upright.frame,banked.frame);
    assert.equal(banked.range,upright.range);
    assert.equal(inverted.range,upright.range);
    assert.equal(inverted.coverage,upright.coverage);
  }
});
