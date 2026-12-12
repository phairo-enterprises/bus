import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {traversalApp} from '../plate/traversal-commands.js';
import {createCardTable} from '../plate/card-table.js';
import {createCardPlatformer} from '../plate/card-platformer.js';
import {courtyardTourView} from '../plate/card-tour-view.js';
import {createHollowSoulScene} from '../plate/hollow-soul-scene.js';
import {createAxiomPanel} from '../plate/axiom-panel.js';

function element(tag,textContent=''){
  return Object.assign(new EventTarget(),{tag,textContent,children:[],style:{},dataset:{},
    append(...nodes){this.children.push(...nodes);},
    replaceChildren(...nodes){this.children=nodes;},
    setAttribute(key,value){this[key]=value;},
    querySelectorAll(){return [];},getContext(){return null;},add(){},remove(){}});
}
function browser(t,extra={}){
  const storage={getItem:()=>null};
  for(const [key,value] of Object.entries({document:Object.assign(new EventTarget(),{createElement:element}),
    window:new EventTarget(),location:{origin:'https://backupstrats.com',search:''},localStorage:storage,
    sessionStorage:storage,Option:class {},...extra})){
    const prior=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(prior)Object.defineProperty(globalThis,key,prior);else delete globalThis[key];});
  }
}

test('feature and route reads retain command visits and retry without mounting a loading paragraph',async t=>{
  const request={error:Error('Route read failed')};
  browser(t,{indexedDB:{open:()=>request}});
  const deck={openPage(page){this.page?.onClose();this.page=page;this.pageId=page.id;}};
  const plate={ownerDocument:document,append:node=>{plate.message=node.children.at(-1).textContent;}};
  document.createElement=tag=>Object.defineProperty(element(tag),'childElementCount',{get(){return this.children.length;}});
  const ctx=createFeatureKeyboard(plate,()=>deck,assert.fail).begin('Vector Traversal');
  const current=ctx.currentVisit();
  assert.equal(current(),true);
  assert.equal(plate.message,undefined);
  const ready=traversalApp(ctx).run();
  assert.equal(current(),false);
  assert.equal(deck.pageId,'traversal-opening');
  assert.equal(deck.page.items[0].id,'retry');
  assert.equal(plate.message,undefined);
  request.onerror();
  await ready;
  assert.equal(plate.message,'Route read failed');
  assert.equal(deck.page.items[0].id,'retry');
});

test('card cabinet and platformer keep return controls and report failed opens',async t=>{
  const read=Promise.withResolvers();
  browser(t,{fetch:()=>read.promise});
  const table=createCardTable(()=>{});
  table.openCabinet();
  const [status,content,back]=table.root.children;
  assert.equal(status.role,'status');
  assert.equal(status.textContent,'');
  assert.equal(back.textContent,'Return to courtyard');
  read.reject(new TypeError());
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(status.textContent,/Could not reach/);
  assert.equal(content.children[0].textContent,'Reopen card table');
  table.close();

  const visit=Promise.withResolvers();
  const game=createCardPlatformer({element,button:label=>element('button',label),
    post:kind=>kind==='smb-enter'?visit.promise:Promise.resolve()});
  const entering=game.start();
  assert.equal(game.root.children[1].textContent,'');
  assert.equal(game.root.children.at(-1).textContent,'Return to Cards');
  visit.reject(Error('Seat unavailable'));
  await entering;
  assert.equal(game.root.children[1].textContent,'Seat unavailable');
  game.close();
});

test('tour and Gauge openings leave status regions available for failures',async t=>{
  browser(t);
  const tour=courtyardTourView({devices:new Map(),panel:element('dialog'),park(){},unpark(){}});
  const [,message,choose]=tour.root.children;
  choose.children[0].children[0].value='resume';
  const start=choose.children.at(-1),watch=start.onclick();
  assert.equal(start.disabled,true);
  assert.equal(message.textContent,'');
  await watch;
  assert.match(message.textContent,/no saved courtyard tour/i);
  assert.equal(start.disabled,false);
  tour.close();

  const read=Promise.withResolvers();
  let panel;
  const gauge=createAxiomPanel({call:()=>read.promise,getScope:()=>'fixture',setBoard(){},open:root=>{panel=root;}});
  const opening=gauge.show();
  assert.equal(panel.children[0].textContent,'');
  read.reject(Error('Catalog unavailable'));
  await opening;
  assert.equal(panel.children[0].textContent,'Catalog unavailable');
});

test('Hollow Soul retains the busy guard and failed-action retry while the status stays clear',async()=>{
  const turn=Promise.withResolvers();
  const room={revision:1,room:'starter:K0',roomLabel:'Kilnreach Forecourt',avatar:{x:233,y:125},
    bounds:{minX:220,maxX:245,minY:110,maxY:145},landmarks:[],lowWalks:[],offers:[]};
  const scene=createHollowSoulScene({loadClient:async()=>({open:async()=>room,input:()=>turn.promise})});
  const entering=scene.open();
  assert.equal(scene.getState().status,'');
  assert.equal(await entering,true);
  const step=scene.input('left');
  assert.equal(scene.getState().busy,true);
  assert.equal(scene.input('right'),false);
  assert.equal(scene.getState().status,'');
  turn.reject(Error('Interrupted'));
  assert.equal(await step,false);
  assert.equal(scene.getState().retryLabel,'Retry action');
  assert.match(scene.getState().status,/not confirmed/);
  scene.close();
});
