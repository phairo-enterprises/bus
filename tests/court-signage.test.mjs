import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {courtLabels} from '../plate/court-signage.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('cabinet titles use the display face and refresh measured bounds after a late font load',()=>{
  const fonts=new EventTarget(),nodes=[];
  let height=24,reads=0,root,removed=false;
  const doc={fonts,createElement:()=>({
    style:{},setAttribute(){},append(node){nodes.push(node);},remove(){removed=true;},
    get offsetWidth(){return 140;},get offsetHeight(){reads++;return height;}
  })};
  const faces=[];
  fonts.load=face=>{faces.push(face);return Promise.reject(new Error('offline'));};
  const labels=courtLabels(T,{ownerDocument:doc,after(box){root=box;}});
  assert.deepEqual(faces,['12px "Locus Bitmap"']);
  const device={id:'arcade',name:'Rat Race',x:0,y:105,z:0,normalX:0,normalZ:1,color:0x2266ee};
  const camera=new T.PerspectiveCamera(60,1,1,1000);
  camera.position.z=240;camera.updateMatrixWorld();
  labels.build(device);
  const [label]=nodes;
  assert.equal(label.className,'court-marquee');
  assert.equal(label.textContent,device.name);
  assert.doesNotMatch(label.style.cssText,/monospace|font-family:/);
  const draw=()=>labels.draw(camera,{map:{space:{solids:[]}}},[{device,width:64,group:new T.Group()}],
    600,600,true,null,[{left:230,right:370,top:260,bottom:270,depth:100}]);
  draw();draw();
  assert.equal(root.hidden,false);assert.equal(label.hidden,false);
  assert.equal(reads,1);
  height=44;fonts.dispatchEvent(new Event('loadingdone'));draw();
  assert.equal(reads,2);
  assert.equal(label.hidden,true);
  labels.destroy();assert.equal(removed,true);
});
