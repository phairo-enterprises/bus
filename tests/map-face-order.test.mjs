import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createBlindSpotProjector} from '../plate/blind-spot-projector.js';
import {cameraBasis} from '../plate/plate-camera.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('map terrain keeps overlapping faces stable under a small zoom and paints separated faces back to front',()=>{
  const inks=['#321234','#abcded'],painted=[];
  const paint={setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},stroke(){},
    save(){},restore(){},clip(){},drawImage(){},fill(){if(inks.includes(this.fillStyle))painted.push(this.fillStyle);}};
  const canvas={style:{},dataset:{},getContext:()=>paint,ownerDocument:{
    createElement:()=>({getContext:()=>({...paint})}),defaultView:{devicePixelRatio:1,matchMedia:()=>({matches:false})}}};
  const projector=createBlindSpotProjector(T,new T.Scene());
  const camera=new T.PerspectiveCamera(46,1280/720,1,24000);
  const primary={x:0,y:0,z:0,yaw:0,pitch:0,roll:0};
  const solid=(x,z,tint)=>({x,y:0,z,w:1,h:.3,d:0,tint});
  function sample(zoom,difference){
    camera.position.set(0,30,-500/zoom);
    camera.lookAt(0,30,0);camera.updateMatrixWorld();
    // The nearer solid is admitted first; the two footprints overlap.
    const solids=[solid(0,-.8,inks[0]),solid(.25,-.8+difference,inks[1])];
    painted.length=0;
    ObservationMap.draw(canvas,{projector,primary,solids,cameraBasis:cameraBasis(camera)},{
      view:'follow',zoom,viewport:{width:1280,height:720}});
    return [...painted];
  }
  const firstSix=(first,second)=>[...Array(6).fill(first),...Array(6).fill(second)];
  for(const zoom of [.546399,.546401,.63]){
    assert.deepEqual(sample(zoom,1e-11),firstSix(...inks));
    assert.deepEqual(sample(zoom+.000002,.02),firstSix(inks[1],inks[0]));
  }
});
