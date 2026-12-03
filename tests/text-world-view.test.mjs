import assert from 'node:assert/strict';
import test from 'node:test';
import {createTextWorldView} from '../plate/text-world-view.js';

// A DOM fixture exercises the actual view controls without starting a browser or renderer.
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.events=new Map();this.attrs={};this.value='';this._text='';}
  set textContent(value){this._text=String(value);this.children=[];}
  get textContent(){return this._text+this.children.map(e=>e.textContent).join('');}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this._text='';this.children=[...nodes];}
  setAttribute(key,value){this.attrs[key]=value;}
  removeAttribute(key){delete this.attrs[key];}
  addEventListener(key,fn){this.events.set(key,fn);}
  emit(key){return this.events.get(key)?.({currentTarget:this});}
  add(option){this.children.push(option);}
  child(tag){const child=new Element(tag);this.append(child);return child;}
  createTHead(){return this.child('thead');}
  createTBody(){const body=this.child('tbody');this.tBodies=[body];return body;}
  insertRow(){return this.child('tr');}
  *walk(){for(const e of this.children){yield e;yield* e.walk();}}
  querySelector(tag){return Array.from(this.walk()).find(e=>e.tag===tag);}
  get lastElementChild(){return this.children.at(-1);}
}
function harness(t){
  t.mock.method(globalThis,'setTimeout',()=>0);
  const g=globalThis;
  const fixture={document:{createElement:tag=>new Element(tag)},Option:class extends Element{
    constructor(label,value){super('option');this.textContent=label;this.value=value;}
  }};
  for(const [k,v] of Object.entries(fixture)){
    const prior=Object.getOwnPropertyDescriptor(g,k);
    Object.defineProperty(g,k,{value:v,configurable:true});
    t.after(()=>{if(prior)Object.defineProperty(g,k,prior);else delete g[k];});
  }
  const room={id:'cubby-1',name:'Gallery',parentId:null,canView:true,canEnter:false,isOwner:false,admission:'approval',
    anchor:{x:0,y:0,z:0},occupancy:1,queueLength:0,queuePosition:0};
  const calls=[];
  const state={location:'Courtyard',position:{x:12,y:30,z:4},controls:[{id:'left',label:'Step left'}],
    destinations:[{id:'cave',label:'Cave',group:'World places'},{id:'rat',label:'Rat Race',group:'World activities'}]};
  const terms={units:7,periodMs:3600000,previousPaidThrough:0};
  const world={live:()=>true,plateScope:{},waitRooms:{available:()=>true,state:()=>({currentId:null,currentRoom:null,rooms:[room]}),
    nearEntrance:()=>true,command:async cmd=>{
      calls.push(cmd);
      if(cmd.op==='plateQuote')return {plateTerms:terms};
      if(cmd.op==='subscribePlate')room.plateSubscription={active:true,paidThrough:Date.now()+terms.periodMs};
    }}};
  const view=createTextWorldView({world,openConnection:()=>calls.push('connection'),navigation:{read:()=>state,release:()=>calls.push('release'),
    act:async id=>{calls.push(id);return true;},travel:async id=>{calls.push(id);state.location='Cave';return true;}}});
  view.node.isConnected=true;t.after(view.close);
  const button=label=>Array.from(view.node.walk()).find(node=>node.tag==='button' && node.textContent===label);
  return {view,button,calls,state,terms};
}

test('the text directory filters real destinations and updates the displayed avatar after travel',async t=>{
  const {view,button,calls}=harness(t);
  await button('Shared World session').emit('click');
  await button('Step left').emit('click');
  await button('Cave').emit('click');
  assert.deepEqual(calls,['connection','left','cave']);
  assert.equal(view.node.querySelector('h3').textContent,'Cave');
  const search=view.node.querySelector('input');search.value='rat';search.emit('input');
  assert.ok(button('Rat Race'));assert.equal(button('Cave'),undefined);
});

test('a nonowner can request and cancel a quote, then explicitly sponsor a table at the displayed price',async t=>{
  const {button,calls,terms}=harness(t);
  await button('Chat tables').emit('click');
  assert.ok(button('Gallery'));assert.ok(button('Request entry'));
  assert.equal(button('Pay 7 Gravy Globs for 1 hour'),undefined);
  await button('Get 3D plate subscription price').emit('click');
  assert.equal(calls.length,1);
  await button('Cancel quote').emit('click');
  assert.equal(calls.length,1);assert.equal(button('Pay 7 Gravy Globs for 1 hour'),undefined);
  await button('Get 3D plate subscription price').emit('click');
  await button('Pay 7 Gravy Globs for 1 hour').emit('click');
  assert.deepEqual(calls.at(-1),{op:'subscribePlate',roomId:'cubby-1',...terms});
  assert.ok(button('Request entry'));
  assert.equal(button('Pay 7 Gravy Globs for 1 hour'),undefined);
});
