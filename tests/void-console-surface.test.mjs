import assert from 'node:assert/strict';
import test from 'node:test';
import {createVoidConsoleSurface} from '../plate/void-console-surface.js';

test('Void console uses one existing star picture, draws only when size changes, frees its buffer on exit',()=>{
  let surface, callback, paints=[],removed=0,disconnected=0;
  const scene={};
  const root={clientWidth:960,clientHeight:540,dataset:{},
    ownerDocument:{createElement:()=>({width:300,height:150,setAttribute(){},remove(){removed++;}})},
    insertBefore(node,target){assert.equal(target,scene);surface=node;}};
  class Observer{constructor(fn){callback=fn;}observe(node){assert.equal(node,root);}disconnect(){disconnected++;}}
  const view=createVoidConsoleSurface(root,scene,{observer:Observer,paint:(canvas,w,h)=>{canvas.width=w;canvas.height=h;paints.push([w,h]);}});
  view.show();view.show();callback();
  assert.deepEqual(paints,[[960,540]]);
  assert.equal(root.dataset.voidConsole,'true');assert.equal(view.active,true);
  root.clientWidth=1200;callback();callback();
  assert.deepEqual(paints,[[960,540],[1200,540]]);
  view.hide();view.hide();callback();
  assert.equal(view.active,false);assert.equal(root.dataset.voidConsole,undefined);
  assert.equal(removed,1);assert.equal(disconnected,1);
  assert.equal(surface.width,0);assert.equal(surface.height,0);
});
