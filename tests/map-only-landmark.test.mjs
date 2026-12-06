import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {courtPlate} from '../plate/arcade-court.js';
import {createBlindSpotProjector} from '../plate/blind-spot-projector.js';
import {cameraBasis} from '../plate/plate-camera.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('a collapsed courtyard is locatable while distinct observations keep their geographic scale',()=>{
  const {draw,placement}=globalThis.ObservationMap;
  const projector=createBlindSpotProjector(T,new T.Scene());
  const camera=new T.PerspectiveCamera(46,1);
  camera.position.set(0,120000,200000);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const rects=[],labels=[];
  const paint={
    setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},save(){},restore(){},rect(){},clip(){},
    drawImage(){},strokeRect(){},strokeText(){},measureText(){return {width:80};},
    fillText(label){labels.push(label);},
    fillRect(x,y,w,h){rects.push({ink:this.fillStyle,x:x+w/2,y:y+h/2,w,h});}
  };
  const canvas={style:{},dataset:{},getContext:()=>paint,
    ownerDocument:{createElement:()=>({getContext:()=>({...paint,fillRect(){}})}),
      defaultView:{devicePixelRatio:1,matchMedia:()=>({matches:false})}}};
  const cameraFrame={primary:{x:4,y:0,z:0,yaw:0},cameraBasis:cameraBasis(camera),projector,visionRadius:2000,
    solids:[],secondary:{x:30000,y:0,z:0}};
  let optics;
  function sample(coverage,landmark={id:courtPlate.id,name:'Backup Strats'},visionPlacement='auto',magnification=1/5000){
    rects.length=0;labels.length=0;
    optics=draw(canvas,cameraFrame,{terrain:[courtPlate],landmark,view:'follow',visionPlacement,magnification,zoom:.001/coverage,
      viewport:{width:900,height:900},overviewProgress:coverage});
    return placement(canvas);
  }
  const first=sample(100),remote=()=>rects.find(p=>p.ink===projector.ink.observer);
  const offset=remote().x-first.x;
  assert.equal(labels[0],'Backup Strats');
  const expectedX=point=>new T.Vector3(point.x*29,point.y*29,point.z*29).project(camera).x*450*first.imageScale;
  const expectedOffset=expectedX(cameraFrame.secondary)-expectedX(cameraFrame.primary);
  assert.ok(Math.abs(expectedOffset)>0 && Math.abs(offset-expectedOffset)<1e-6);
  const second=sample(200);
  assert.equal(second.range,first.range);
  assert.ok(Math.abs(remote().x-second.x-offset)<1e-6);
  const wider=sample(200,undefined,'auto',1/10000);
  assert.equal(wider.range,first.range*2);
  assert.ok(Math.abs(remote().x-wider.x-offset/2)<1e-6);
  assert.equal(sample(1e13).placeSymbol.name,'Backup Strats');
  assert.equal(labels.length,1);
  for(const x of [NaN,1e60]){
    cameraFrame.secondary={x,y:0,z:0};sample(200);
    assert.equal(remote(),undefined);
  }
  assert.equal(sample(200,{id:'another-foundation',name:'Backup Strats'}).placeSymbol,null);
  assert.deepEqual(labels,[]);

  for(const view of ['first','follow','close','wide']){
    draw(canvas,cameraFrame,{terrain:[courtPlate],view,zoom:5,viewport:{width:900,height:900}});
    assert.equal(placement(canvas),null);
    assert.equal(canvas.hidden,true);
  }
  assert.ok(sample(100).frame.length>=3);
  for(const coverage of [2,4/1.2,4,1e13]){
    for(const pose of ['above','below','inverted','away']){
      camera.position.y=pose==='below'?-120000:120000;
      camera.up.set(0,pose==='inverted'?-1:1,0);
      camera.lookAt(0,0,pose==='away'?400000:0);camera.updateMatrixWorld();
      cameraFrame.cameraBasis=cameraBasis(camera);
      const housing=sample(coverage);
      if(pose==='above')assert.ok(housing);
      if(pose==='away')assert.equal(housing,null);
      assert.equal(optics.visionOpacity,1,pose+' at coverage '+coverage);
      for(const mode of ['aligned','beside']){
        sample(coverage,undefined,mode);
        assert.equal(optics.visionOpacity,1);
      }
    }
  }
});
