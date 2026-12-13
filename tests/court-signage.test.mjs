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

test('registered cabinet labels use the height and identity of the actual blocker',()=>{
  const nodes=[];
  const doc={createElement:()=>({
    style:{},setAttribute(){},append(node){nodes.push(node);},remove(){},offsetWidth:90,offsetHeight:24,
    getBoundingClientRect(){return {left:255,right:345,top:276,bottom:300};}
  })};
  const labels=courtLabels(T,{ownerDocument:doc,after(){}});
  const device={id:'target',name:'Rat Race',x:854,y:286,z:-280,normalX:0,normalZ:1,color:0x2266ee};
  const group=new T.Group(),camera=new T.PerspectiveCamera(60,1,.1,1000);
  camera.position.set(854,-181,-27);camera.updateMatrixWorld();
  labels.build(device);
  const visible=(bottom,id='other',z=-167)=>{
    const state={map:{worldFoundation:true,space:{solids:[
      {deviceId:device.id,x:854,z:-280,halfWidth:24,halfDepth:20,top:154,bottom:286},
      {deviceId:id,x:854,z,halfWidth:24,halfDepth:20,top:bottom-132,bottom}
    ]}}};
    labels.draw(camera,state,[{group,device,width:37}],600,600,true);
    return !nodes[0].hidden;
  };
  assert.equal(visible(126),true,'55 units of clearance under the other cabinet');
  assert.equal(visible(246),false,'the other cabinet actually blocks the ray');
  assert.equal(visible(430),true,'cabinet below the ray');
  assert.equal(visible(246,'other',device.z),false,'coincident footprint does not imply the same cabinet');
  assert.equal(visible(246,device.id),true,'a second body of the target is still the target');
  labels.destroy();
});

test('cabinet names stay visible through steady draws and motion until a placement changes',()=>{
  const nodes=[],writes=[];
  const doc={createElement:()=>({
    style:{},setAttribute(){},append(node){nodes.push(node);},remove(){},
    get hidden(){return this.concealed??false;},
    set hidden(value){writes.push([this.textContent,value]);this.concealed=value;},
    get offsetWidth(){return this.hidden?0:90;},get offsetHeight(){return this.hidden?0:24;}
  })};
  const labels=courtLabels(T,{ownerDocument:doc,after(){}}),camera=new T.PerspectiveCamera(60,1,1,1000);
  camera.position.z=240;
  const screens=[-80,0,80].map((x,id)=>{
    const device={id,name:'Station '+id,x,y:105,z:0,normalX:0,normalZ:1,color:0x2266ee};
    labels.build(device);
    return {device,width:64,group:new T.Group()};
  });
  function draw(width=600,enabled=true){
    camera.updateMatrixWorld();
    labels.draw(camera,{map:{space:{solids:[]}}},screens.values(),width,600,enabled);
  }
  draw();
  assert.deepEqual(nodes.map(label=>label.hidden),[false,false,false]);
  const first=nodes[0].style.transform;
  writes.length=0;
  draw();camera.position.x=1;draw();
  assert.notEqual(nodes[0].style.transform,first);
  assert.deepEqual(writes,[]);
  screens[1].group.layers.mask=0;draw();draw();
  assert.deepEqual(writes,[['Station 1',true]]);
  writes.length=0;
  draw(600,false);draw(600,false);
  assert.deepEqual(writes,[[undefined,true]]);
  draw(320);
  assert.equal(nodes[0].style.width,'99.2px');
  assert.deepEqual(nodes.map(label=>label.hidden),[false,true,false]);
  labels.destroy();
});
