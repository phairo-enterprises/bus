import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createCompanionPanel} from '../plate/vtuber-stage.js';
const three=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('companion stage composites the shared capture, moves the authored portrait, and stops painting on close',t=>{
  const previous=globalThis.THREE;globalThis.THREE=three;
  t.after(()=>{if(previous===undefined)delete globalThis.THREE;else globalThis.THREE=previous;});
  let modal=true,next,live=true;const calls=[],eyes=[];
  const doc={createElement(tag){
    const events=new Map(),node={tag,style:{},ownerDocument:doc,children:[],isConnected:true,
      append(...nodes){this.children.push(...nodes);},setAttribute(){},addEventListener:(type,fn)=>events.set(type,fn),
      closest:()=>modal?{}:null,emit(type,fields){events.get(type)?.({preventDefault(){},stopPropagation(){},...fields});},
      getBoundingClientRect:()=>({left:0,top:0,width:1280,height:720}),focus(){},setPointerCapture(){}};
    if(tag==='canvas'){
      const context={canvas:node,globalAlpha:1,save(){},restore(){},scale(){},clip(){},arc(){},closePath(){},beginPath(){},fill(){},
        fillRect(){calls.length=0;},drawImage(...args){calls.push(args);},ellipse(...args){eyes.push(args);},
        createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){eyes.length=0;}};
      node.getContext=()=>context;
    }
    return node;
  }};
  const video={videoWidth:400,videoHeight:300};
  const feed={liveCapture:()=>live?9:null,drawable:()=>({image:video}),revision:()=>'9/frame'};
  const panel=createCompanionPanel(feed,{document:doc,navigator:{},requestAnimationFrame:fn=>{next=fn;}});
  const canvas=panel.children[0];
  function frame(){const fn=next;next=null;fn();}
  frame();assert.deepEqual(calls[0],[video,160,0,960,720]);assert.equal(calls.length,2);
  const [art,x,y]=calls[1];assert.equal(art.width,128);assert.ok(eyes.length>=2);
  canvas.emit('keydown',{key:'ArrowLeft'});frame();
  assert.ok(calls[1][1]<x);assert.equal(calls[1][2],y);
  const originalEye=eyes[0][0];canvas.emit('keydown',{key:'ArrowRight',shiftKey:true});frame();
  assert.notEqual(eyes[0][0],originalEye);
  const left=calls[1][1];
  canvas.emit('pointerdown',{button:0,pointerId:5,clientX:.825*1280,clientY:.78*720});
  canvas.emit('pointermove',{pointerId:5,clientX:550,clientY:320});
  canvas.emit('pointerup',{pointerId:5});frame();assert.ok(calls[1][1]<left);
  live=false;frame();assert.equal(calls.length,1);assert.equal(calls[0][0],art);
  modal=false;frame();assert.equal(next,null);
});
