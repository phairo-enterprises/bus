import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createBlindSpotProjector} from '../plate/blind-spot-projector.js';
import {cameraBasis} from '../plate/plate-camera.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('the oblique survey keeps depth ties stable and paints overlapping solids from far to near',()=>{
  const inks=['#321234','#abcded'],painted=[];
  const paint={setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},stroke(){},
    save(){},restore(){},clip(){},drawImage(){},fill(){if(inks.includes(this.fillStyle))painted.push(this.fillStyle);}};
  const canvas={style:{},dataset:{},getContext:()=>paint,ownerDocument:{
    createElement:()=>({getContext:()=>({...paint})}),defaultView:{devicePixelRatio:1,matchMedia:()=>({matches:false})}}};
  const projector=createBlindSpotProjector(T,new T.Scene());
  const camera=new T.PerspectiveCamera(46,1280/720,1,24000);
  const primary={x:0,y:0,z:0,yaw:0,pitch:0,roll:0};
  // This 30 cm prop fits the open survey at both magnifications.
  const unit=.3;
  const solid=(x,y,z,tint,d=0)=>({x:x*unit,y:y*unit,z:z*unit,w:unit,h:.3*unit,d:d*unit,tint});
  let time=0;
  function sample(zoom,magnification,solids){
    camera.position.set(0,30,-500/zoom);
    camera.lookAt(0,30,0);camera.updateMatrixWorld();
    painted.length=0;
    time+=1000;
    ObservationMap.draw(canvas,{projector,primary,solids,cameraBasis:cameraBasis(camera)},{
      view:'follow',zoom,magnification,time,viewport:{width:1280,height:720}});
    return [...painted];
  }
  const [a,b]=inks,repeat=(ink,n)=>Array(n).fill(ink);
  for(const [zoom,magnification] of [[.546399,1],[.546401,1],[.63,2]]){
    // At 45 degrees a zero-thickness card has one far bottom edge, four
    // coplanar middle faces and one near top edge. Ties keep admission order.
    const tied=(first,second)=>[first,second,...repeat(first,4),...repeat(second,4),first,second];
    assert.deepEqual(sample(zoom,magnification,[solid(0,0,-.8,a),solid(0,0,-.8,b)]),tied(a,b));
    assert.deepEqual(sample(zoom,magnification,[solid(0,0,-.8,b),solid(0,0,-.8,a)]),tied(b,a));
    assert.deepEqual(sample(zoom,magnification,[solid(0,0,-.8,a),solid(.25,0,-.8+1e-11,b)]),tied(a,b));
    // The second box moves along the survey sightline (+z, -y), so both
    // retain overlapping projected silhouettes. Its nearest face lies
    // behind the first box's farthest. The first box is admitted first.
    assert.deepEqual(sample(zoom,magnification,[solid(0,0,-.8,a,.1),solid(.65,-.4,-.4,b,.1)]),
      [...repeat(b,6),...repeat(a,6)]);
  }
});
