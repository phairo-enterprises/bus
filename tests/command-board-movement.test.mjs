import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {bindDialogBack,createDialogCommandSearch} from '../plate/dialog-command-search.js';
import {bindLookPointers} from '../plate/look-lock.js';

// A small event/DOM fixture exercises the shared keyboard without a renderer.
class Events {
  listeners=new Map();
  addEventListener(type,fn) {this.listeners.set(type,[...(this.listeners.get(type)||[]),fn]);}
  emit(type,values={}) {
    const event={type,target:this,button:0,detail:0,preventDefault(){},stopImmediatePropagation(){},...values};
    for(const fn of this.listeners.get(type)||[])fn(event);
  }
}
const dataKey=name=>name.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
class Element extends Events {
  constructor(tag,doc) {
    super();this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];
    this.dataset={};this.attributes=new Map();this.captures=new Set();this.className='';
    this.hidden=false;this.disabled=false;this.style={setProperty(name,value){this[name]=value;}};
    this.clientWidth=800;this.clientHeight=600;this.offsetWidth=600;this.offsetHeight=300;
    this.classList={remove:name=>this.classList.toggle(name,false),toggle:(name,on)=>{
      const set=new Set(this.className.split(' ').filter(Boolean));
      if(on??!set.has(name))set.add(name);else set.delete(name);
      this.className=[...set].join(' ');
    }};
  }
  append(...nodes) {
    for(const node of nodes){
      if(node.parentElement)node.parentElement.children=node.parentElement.children.filter(n=>n!==node);
      this.children.push(node);node.parentElement=this;
    }
  }
  replaceChildren(...nodes){for(const child of this.children)child.parentElement=null;this.children=[];this.append(...nodes);}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(child=>child!==this);this.parentElement=null;}
  get firstElementChild(){return this.children[0]||null;}
  setAttribute(name,value){if(name.startsWith('data-'))this.dataset[dataKey(name)]=String(value);else this.attributes.set(name,String(value));}
  getAttribute(name){return name.startsWith('data-')?this.dataset[dataKey(name)]??null:this.attributes.get(name)??null;}
  hasAttribute(name){return this.getAttribute(name)!==null;}
  removeAttribute(name){if(name.startsWith('data-'))delete this.dataset[dataKey(name)];else this.attributes.delete(name);}
  toggleAttribute(name,on){if(on??!this.hasAttribute(name))this.setAttribute(name,'');else this.removeAttribute(name);}
  matches(selector){
    return selector.split(',').some(piece=>{
      const s=piece.trim();
      if(s.startsWith('.'))return this.className.split(' ').includes(s.slice(1));
      const match=/^(\w+)?(?:\[([^=\]]+)(?:="?([^"\]]*)"?)?\])?$/.exec(s);
      return !!match && (!match[1]||this.tagName===match[1].toUpperCase()) &&
        (!match[2]||(match[3]===undefined?this.hasAttribute(match[2]):this.getAttribute(match[2])===match[3]));
    });
  }
  closest(selector){return this.matches(selector)?this:this.parentElement?.closest(selector)||null;}
  querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches(selector)?[child]:[]),...child.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  getBoundingClientRect(){return this.rect||{left:0,top:0,width:100,height:100,right:100,bottom:100};}
  focus(){this.ownerDocument.activeElement=this;}
  setPointerCapture(id){this.captures.add(id);}
  hasPointerCapture(id){return this.captures.has(id);}
  releasePointerCapture(id){this.captures.delete(id);}
}
const largeLayout=()=>new Map([['max.command-board.v1',JSON.stringify({extended:true})]]);
function fixture(memory=new Map(),onControl,apps=[],discover,extraActions=[],win=new Events()) {
  const doc=new Events();
  Object.assign(win,{innerWidth:390,innerHeight:844,localStorage:{
    getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value)
  },setTimeout:()=>0,clearTimeout(){},matchMedia:()=>({matches:true})});
  Object.assign(doc,{defaultView:win,hidden:false,createElement:tag=>new Element(tag,doc),
    createTextNode:text=>Object.assign(new Element('span',doc),{textContent:text}),
    querySelector:()=>null,elementFromPoint:()=>doc.hit});
  const root=doc.createElement('main'),canvas=doc.createElement('canvas');
  const moves=[],keys=[];
  let context={id:'arcade',inputContext:'courtyard',keys:['up','down','left','right','use','clutch']},active=true;
  function control(id,down,token){
    keys.push([id,down,token]);
    onControl?.(id,down);
  }
  const actions=Object.fromEntries([...context.keys,'crawl',...extraActions].map(id=>[id,{label:id,
    down:token=>control(id,true,token),up:token=>control(id,false,token)}]));
  runInNewContext(readFileSync(new URL('../qwerty-presentation.js',import.meta.url),'utf8'),{window:win});
  runInNewContext(readFileSync(new URL('../command-layout.js',import.meta.url),'utf8'),{window:win});
  runInNewContext(readFileSync(new URL('../command-board.js',import.meta.url),'utf8'),{window:win,Event});
  const board=win.MAXCommandBoard.create({root,canvas,actions,apps,discover,readContext:()=>context,isActive:()=>active,
    onStick:(x,y)=>moves.push([x,y])});
  const panel=root.querySelector('.command-board'),stick=root.querySelector('.cb-stick');
  const cap=code=>root.querySelector('button[data-code="'+code+'"]');
  const command=id=>root.querySelector('button[data-command="'+id+'"]');
  const reformat=()=>{
    board.openMenu();
    panel.emit('click',{target:command('board.reformat')});
  };
  const chooseMode=id=>{
    reformat();
    panel.emit('click',{target:command('board.movement-'+id)});
    board.close();
  };
  const start=(id=1)=>stick.emit('pointerdown',{pointerId:id,clientX:80,clientY:80});
  return {win,doc,root,canvas,actions,board,panel,stick,cap,command,reformat,chooseMode,start,moves,keys,memory,
    context:value=>{context={...context,...value};board.refresh();},active:value=>{active=value;board.refresh();}};
}

const choices=f=>f.panel.querySelectorAll('.cb-key').filter(cap=>cap.dataset.kind==='key'&&cap.dataset.command);
const caption=cap=>cap.querySelector('.cb-key-name').textContent;
const tapKey=(f,cap)=>f.panel.emit('click',{target:cap});

function bumperBack(f){f.win.MAXCommandBoard.current(f.doc).bumperInput('board.back','bumper:tap','click');}

function customHud() {
  const profile={stick:{visible:true},'play.up':{visible:true},'play.left':{visible:true}};
  return new Map([['max.command-board.v1',JSON.stringify({movementMode:'both',hud:{portrait:{'arcade.second':profile,hollow:profile}}})]]);
}

test('a camera touchpad spans scene and map, only a pointing device can pick a physical target',()=>{
  const scene=new EventTarget(),strip=new EventTarget(),keyboard=new EventTarget();
  const cursorPress=new WeakSet(),picks=[],turns=[],lifts=[],zooms=[];
  const mouse={ownsPress:e=>cursorPress.has(e)};
  scene.ownerDocument={getElementById:id=>id==='max-mouse'?mouse:null};
  const stop=bindLookPointers(scene,strip,(e,mayPick)=>picks.push([e.pointerId,mayPick]),
    e=>turns.push(e.pointerId),e=>lifts.push(e.pointerId),e=>{e.preventDefault();zooms.push(e.currentTarget);});
  const send=(node,type,id,pointerType='touch',mode='')=>{
    const e=Object.assign(new Event(type,{cancelable:true}),{pointerId:id,pointerType});
    if(mode==='cursor')cursorPress.add(e);
    if(mode==='wake')e.preventDefault();
    return node.dispatchEvent(e);
  };
  send(keyboard,'pointerdown',0);
  send(scene,'pointerdown',1);
  send(strip,'pointerdown',2);
  send(strip,'pointermove',2);
  send(scene,'pointermove',1);
  send(strip,'pointercancel',2);
  send(scene,'lostpointercapture',1);
  assert.deepEqual(picks,[[1,false],[2,false]]);
  assert.deepEqual(turns,[2,1]);assert.deepEqual(lifts,[2,1]);
  assert.equal(send(strip,'wheel',3,'mouse'),false);
  assert.equal(send(scene,'wheel',4,'mouse'),false);
  assert.equal(send(keyboard,'wheel',5,'mouse'),true);
  assert.deepEqual(zooms,[strip,scene]);
  send(scene,'pointerdown',6,'mouse');
  send(scene,'pointerdown',7,'touch','cursor');
  send(scene,'pointerdown',7);
  send(strip,'pointerdown',8,'touch','cursor');
  send(scene,'pointerdown',9,'mouse','wake');
  scene.ownerDocument.pointerLockElement=scene;
  send(scene,'pointerdown',10,'mouse');
  assert.deepEqual(picks.slice(2),[[6,true],[7,true],[7,false],[8,false],[9,false],[10,false]]);
  scene.ownerDocument.pointerLockElement=null;
  strip.getBoundingClientRect=()=>({left:0,right:320,top:360,bottom:440});
  send(strip,'pointerdown',12,'mouse');
  function pressAt(id,clientY){
    scene.dispatchEvent(Object.assign(new Event('pointerdown'),{pointerId:id,pointerType:'mouse',clientX:23,clientY}));
  }
  pressAt(13,360);pressAt(14,359);pressAt(15,440);
  assert.deepEqual(picks.slice(8),[[12,false],[13,false],[14,true],[15,true]]);
  stop();
  send(scene,'pointerdown',11,'mouse');
  assert.equal(picks.length,12);
  assert.equal(send(strip,'wheel',12,'mouse'),true);
});

test('a temporarily unreadable command profile survives a later movement edit',()=>{
  const key='max.command-board.v1',original={typing:false,hud:{portrait:{'arcade.second':{keyboard:{x:0,y:.48}}}}};
  for(const present of [false,true]){
    const profile=present?{...original,movementMode:'both'}:original;
    const memory=new Map([[key,JSON.stringify(profile)]]);
    let first=true;
    const f=fixture({get(k){
      if(k===key && first){first=false;throw Error('temporarily unreadable');}
      return memory.get(k);
    },set:(k,v)=>memory.set(k,v)});
    f.chooseMode('stick');
    assert.deepEqual(JSON.parse(memory.get(key)),present?profile:{...profile,movementMode:'stick'});
    if(present)f.chooseMode('both'); // An exact match confirms the recovered field.
    f.chooseMode('keys');
    assert.deepEqual(JSON.parse(memory.get(key)),{...profile,movementMode:'keys'});
  }
});

test('invalid command profiles stay intact while in-memory controls work',()=>{
  const key='max.command-board.v1';
  for(const text of ['{','null','true','0','[]','"unknown"']){
    const memory=new Map([[key,text]]),f=fixture(memory);
    f.chooseMode('stick');
    assert.equal(memory.get(key),text);
    f.board.openFull();
    assert.equal(f.stick.hidden,false);
  }
  const memory=customHud(),f=fixture(memory),prior=memory.get(key);
  const storage=f.win.localStorage,{getItem}=storage;
  storage.getItem=k=>k===key?'':getItem(k);
  f.chooseMode('stick');
  assert.equal(memory.get(key),prior);
  storage.getItem=getItem;
  f.win.MAXCommandBoard.changeLoadout('keyboard',{x:.25});
  assert.equal(JSON.parse(memory.get(key)).movementMode,'stick');
});

test('command edits recover after a failed read, refused write, dropped write or missing confirmation',()=>{
  const key='max.command-board.v1';
  for(const failure of ['read','write','dropped','confirmation']){
    const memory=customHud(),f=fixture(memory),storage=f.win.localStorage;
    const {getItem,setItem}=storage;
    let writes=0;
    storage.getItem=k=>{
      if(failure==='read'||failure==='confirmation' && writes)throw Error('unavailable');
      return getItem(k);
    };
    storage.setItem=(k,v)=>{
      writes++;
      if(failure==='write')throw Error('unavailable');
      if(failure!=='dropped')setItem(k,v);
    };
    f.chooseMode('stick');
    Object.assign(storage,{getItem,setItem});
    f.win.MAXCommandBoard.changeLoadout('keyboard',{x:0,y:.5});
    const read=()=>JSON.parse(memory.get(key));
    assert.equal(read().movementMode,'stick');
    assert.equal(read().hud.portrait['arcade.second'].keyboard.x,0);
    f.chooseMode('keys');
    assert.equal(read().movementMode,'keys');
  }
});

test('stale command boards preserve independent edits and leave conflicting fields intact',()=>{
  const key='max.command-board.v1',memory=customHud(),a=fixture(memory),b=fixture(memory);
  const read=()=>JSON.parse(memory.get(key));
  a.chooseMode('stick');
  b.win.MAXCommandBoard.changeLoadout('keyboard',{x:.25,y:.4});
  assert.equal(read().movementMode,'stick');
  b.chooseMode('keys');
  a.win.MAXCommandBoard.changeLoadout('keyboard',{x:.75,y:.6});
  assert.equal(read().movementMode,'stick');
  assert.equal(read().hud.portrait['arcade.second'].keyboard.x,.25);
  assert.equal(fixture(memory).win.MAXCommandBoard.loadoutBox('keyboard').x,.25);
});

test('command startup converts old key coordinates once and keeps unrelated settings across launches',()=>{
  const key='max.command-board.v1',memory=customHud(),original=JSON.parse(memory.get(key));
  original.typing=false;
  original.hud.portrait['arcade.second']['play.up']={x:.4,y:.32,visible:true};
  original.hud.landscape={entrance:{status:{x:0,y:.1,visible:false}}};
  memory.set(key,JSON.stringify(original));
  const first=fixture(memory),after=memory.get(key),stored=JSON.parse(after);
  const box=first.win.MAXCommandBoard.loadoutBox('play.up');
  assert.ok(Math.abs(box.x-.4)<1e-8 && Math.abs(box.y-.32)<1e-8);
  assert.equal(stored.typing,false);
  assert.deepEqual(stored.hud.landscape,original.hud.landscape);
  assert.ok(Number.isFinite(stored.hud.portrait['arcade.second']['play.up'].dx));
  const again=fixture(memory);
  assert.equal(memory.get(key),after);
  assert.equal(again.win.MAXCommandBoard.loadoutBox('play.up').x,box.x);
});

test('one document keeps a single command profile when attaching the entrance and returning',()=>{
  const key='max.command-board.v1',memory=customHud(),f=fixture(memory);
  const registry=f.win.MAXCommandBoard,keyboard=registry.current(f.doc);
  f.chooseMode('stick');
  registry.create({root:f.doc.createElement('main'),canvas:f.canvas,mode:'cave',rawActions:[],
    readContext:()=>({id:'cave',keys:[]})});
  registry.changeLoadout('status',{x:0,visible:false});
  assert.equal(registry.current(f.doc),keyboard);
  f.board.refresh(true);
  registry.changeLoadout('keyboard',{x:.25});
  const profile=JSON.parse(memory.get(key));
  assert.equal(registry.current(f.doc),keyboard);
  assert.deepEqual(profile.hud.portrait.entrance.status,{x:0,visible:false});
  assert.equal(profile.hud.portrait['arcade.second'].keyboard.x,.25);
  assert.equal(profile.movementMode,'stick');
  memory.delete(key);
  f.chooseMode('keys');
  assert.equal(memory.has(key),false);
});

test('a command profile replaced during preparation is preserved until another edit',()=>{
  const key='max.command-board.v1',memory=customHud(),f=fixture(memory);
  const replacement=JSON.stringify({...JSON.parse(memory.get(key)),typing:false});
  const {getItem}=f.win.localStorage;
  f.win.localStorage.getItem=k=>{
    const before=getItem(k);
    memory.set(key,replacement);
    return before;
  };
  f.chooseMode('stick');
  assert.equal(memory.get(key),replacement);
  f.win.localStorage.getItem=getItem;
  f.win.MAXCommandBoard.changeLoadout('keyboard',{x:.3});
  const stored=JSON.parse(memory.get(key));
  assert.equal(stored.movementMode,'stick');
  assert.equal(stored.typing,false);
  assert.equal(stored.hud.portrait['arcade.second'].keyboard.x,.3);
});

test('a keyboard paint measures its mount once and takes fresh dimensions on the next paint',()=>{
  const f=fixture(customHud());
  f.win.MAXCommandBoard.changeLoadout('play.up',{dx:.125,dy:-.25,w:.0625,h:.125});
  for(const [width,height] of [[800,600],[400,900]]){
    let widths=0,heights=0;
    Object.defineProperties(f.root,{
      clientWidth:{configurable:true,get(){widths++;return width;}},
      clientHeight:{configurable:true,get(){heights++;return height;}}
    });
    f.board.refresh(true);
    assert.deepEqual([widths,heights],[1,1]);
    const {style}=f.command('play.up');
    assert.equal(style['--cb-dx'],width/8+'px');
    assert.equal(style['--cb-dy'],-height/4+'px');
    assert.equal(style['--cb-edited-w'],width/16+'px');
    assert.equal(style['--cb-edited-h'],height/8+'px');
  }
});

test('Escape and Backspace stay with the host while bumper Back returns through live keyboard pages',()=>{
  const memory=new Map([['max.command-board.v1',JSON.stringify({layouts:{'play.arcade':{
    'play.clutch':'Backspace','board.apps':'Escape','board.search':'Backspace'
  }}})]]);
  const f=fixture(memory),old=memory.get('max.command-board.v1');
  function send(code,extra={}){
    let caught=false;
    for(const type of ['keydown','keyup'])f.win.emit(type,{code,target:f.canvas,
      preventDefault(){caught=true;},...extra});
    return caught;
  }
  assert.equal(f.command('play.clutch'),f.cap('KeyG'));
  assert.equal(f.command('board.apps'),f.cap('Backquote'));
  assert.equal(f.cap('Backquote').querySelector('kbd').textContent,'~');
  assert.equal(send('KeyQ'),false);
  for(const code of ['Escape','Backspace']){
    assert.equal(send(code),false);
    assert.equal(f.panel.dataset.view,'play');
    if(code==='Escape')assert.equal(f.cap(code),null);
    else assert.equal(f.cap(code).disabled,true);
  }
  assert.deepEqual(f.keys,[]);
  assert.equal(send('Backquote'),true);
  assert.equal(f.command('board.reformat'),f.cap('KeyS'));
  assert.equal(send('KeyS'),true);
  assert.equal(send('Escape'),false);
  assert.equal(send('Unidentified',{key:'Escape'}),false);
  assert.equal(f.panel.dataset.view,'reformat');
  assert.equal(send('Backspace'),false);
  assert.equal(f.panel.dataset.view,'reformat');bumperBack(f);
  assert.equal(f.panel.dataset.view,'apps');
  assert.equal(send('Backspace',{repeat:true}),false);
  assert.equal(f.panel.dataset.view,'apps');
  assert.equal(send('Backspace',{ctrlKey:true}),false);
  assert.equal(send('Unidentified',{key:'Backspace'}),false);
  assert.equal(f.panel.dataset.view,'apps');bumperBack(f);
  assert.equal(f.panel.dataset.view,'play');
  assert.equal(send('Backspace'),false);
  f.board.openFull();
  assert.equal(send('Escape'),false);
  assert.equal(f.command('board.back'),null);
  tapKey(f,f.cap('Backspace'));
  assert.ok(f.board.visible&&f.cap('Backspace').hidden&&f.cap('CapsLock').hidden);
  tapKey(f,f.cap('Backquote'));tapKey(f,f.cap('KeyS'));
  assert.equal(f.panel.dataset.view,'reformat');
  tapKey(f,f.cap('Backquote'));
  assert.equal(f.panel.dataset.view,'play');assert.ok(f.board.visible);
  assert.equal(memory.get('max.command-board.v1'),old);
});
test('a stale Demo page cannot intercept Back, Backspace, Full, layout or movement',()=>{
  const f=fixture();
  let calls=0;
  const stale={id:'camera',path:['Demo','Camera'],keys:[{id:'demo.exit',code:'KeyW',label:'Exit Demo',run(){calls++;}}],
    back(){calls++;}};
  const hit=(code,opts={})=>f.win.emit('keydown',{target:f.canvas,code,...opts});
  f.board.openFull();f.context({demo:stale});f.board.refresh(true);
  hit('Escape');hit('Backspace',{repeat:true});hit('Backspace',{isComposing:true});
  assert.equal(calls,0);
  hit('Backspace');hit('Backspace');hit('Escape');
  assert.equal(calls,0);
  assert.equal(f.panel.dataset.tour,undefined);
  assert.equal(f.command('demo.exit'),null);
  assert.ok(f.board.visible);assert.equal(f.panel.dataset.view,'play');
  assert.equal(f.keys.length,0);
  hit('KeyW');f.win.emit('keyup',{target:f.canvas,code:'KeyW'});
  assert.deepEqual(f.keys,[['up',true,'key:KeyW'],['up',false,'key:KeyW']]);
  f.board.openLayout();f.context({demo:stale});
  assert.ok(f.win.MAXCommandBoard.editing);bumperBack(f);
  assert.equal(f.win.MAXCommandBoard.editing,false);
  bumperBack(f);assert.ok(!f.board.visible);assert.equal(calls,0);
});

test('dialog Back avoids a second action after Escape, text editing and nested search',()=>{
  const f=fixture(),dialog=f.doc.createElement('dialog'),field=f.doc.createElement('textarea');
  let closed=0,search=false;
  bindDialogBack(dialog,()=>closed++,()=>search);
  function key(code,extra={}){
    let count=0;
    dialog.emit('keydown',{code,target:dialog,stopPropagation(){},preventDefault(){count++;},...extra});
    return count;
  }
  assert.equal(key('Escape'),0);
  dialog.emit('cancel');
  assert.equal(closed,0);
  f.win.emit('keyup',{code:'Escape'});
  dialog.emit('cancel');
  assert.equal(closed,1);
  assert.equal(key('Backspace',{target:field}),0);
  assert.equal(key('Backspace',{ctrlKey:true}),0);
  assert.equal(key('Backspace',{isComposing:true}),0);
  search=true;
  assert.equal(key('Backspace'),0);
  search=false;
  assert.equal(key('Backspace',{repeat:true}),0);
  assert.equal(closed,1);
  assert.equal(key('Backspace'),0);
  assert.equal(closed,1);dialog.emit('cancel');assert.equal(closed,2);
  key('Escape');f.win.emit('blur');dialog.emit('cancel');
  assert.equal(closed,3);
});
test('automatic landscape placement exposes the top row and preserves deliberate offsets',()=>{
  const fit=memory=>{
    const f=bumperFixture(memory);
    f.root.clientWidth=f.win.innerWidth=780;f.root.clientHeight=f.win.innerHeight=360;
    f.win.emit('resize');f.board.openFull();
    return f;
  };
  const f=fit(new Map());
  assert.ok(parseFloat(f.panel.style.top)>=0);
  assert.ok(parseFloat(f.panel.style.top)+parseFloat(f.panel.style.height)<=f.win.innerHeight);
  assert.equal(f.cap('F2'),null);
  assert.equal(f.command('board.apps'),f.cap('Backquote'));
  const stored=new Map([['backup-strats.desktop-bumper.v1',JSON.stringify({positions:{landscape:[.5,.1]}})]]);
  const original=JSON.stringify([...stored]);
  assert.ok(parseFloat(fit(stored).panel.style.top)<0);
  assert.equal(JSON.stringify([...stored]),original);
});

test('keyboard history follows the single live board, search, remap, and nested Back',()=>{
  const f=fixture(),b=f.board;
  const trail=f.panel.querySelector('.cb-history');
  const labels=()=>trail.querySelectorAll('.cb-step').map(e=>e.textContent);
  assert.equal(trail.hidden,true);
  b.openMenu();
  assert.deepEqual(labels(),['Keyboard','Menu']);
  f.panel.emit('click',{target:f.command('board.reformat')});
  assert.deepEqual(labels(),['Keyboard','Menu','System']);
  assert.equal(f.command('app.settings'),null);
  assert.equal(f.command('app.screens'),null);
  b.back();b.openRemap();
  assert.deepEqual(labels(),['Keyboard','Menu','Remap keys']);
  b.back();
  assert.deepEqual(labels(),['Keyboard','Menu']);
  const parent=()=>b.openPage({id:'places',title:'Places',items:[],back:()=>b.openMenu()});
  parent();b.openPage({id:'street',title:'Street',back:parent,items:[],refreshKey:3});
  b.openPage({id:'street',title:'Street',back:parent,items:[],refreshKey:3});
  assert.deepEqual(labels(),['Keyboard','Menu','Places','Street']);
  b.openSearch();
  assert.deepEqual(labels(),['Keyboard','Menu','Places','Street','Search']);
  b.back();b.back();
  assert.deepEqual(labels(),['Keyboard','Menu','Places']);
  assert.equal(trail.querySelector('[aria-current="page"]').textContent,'Places');
  assert.equal(f.root.querySelectorAll('.cb-grid').length,1);
  assert.equal(f.command('board.back'),null);
  b.close();
  assert.equal(trail.hidden,true);
  assert.deepEqual(labels(),[]);
});

test('keyboard history explains a discarded branch without replaying stale actions or fields',()=>{
  const f=fixture(),b=f.board,trail=f.panel.querySelector('.cb-history');
  let calls=0;
  b.openPage({id:'first',title:'Slot',back:()=>calls++,items:[]});
  b.openPage({id:'second',title:'Review',items:[]});
  assert.match(trail.querySelector('.cb-expired').textContent,/Slot closed · no return action/);
  assert.equal(trail.querySelectorAll('button').length,0);
  b.back();assert.equal(calls,0);
  f.reformat();
  f.context({inputContext:'another cabinet'});
  assert.match(trail.querySelector('.cb-expired').textContent,/activity changed/);
  f.active(false);
  assert.equal(trail.hidden,true);
  assert.equal(trail.children.length,0);
  assert.equal(f.memory.size,0);
});

test('a keyboard-first World menu fits the screen and a saved offscreen bumper still wins',()=>{
  const first=bumperFixture();
  first.board.openMenu();
  assert.equal(parseFloat(first.bar.style.left),(first.win.innerWidth-first.bar.offsetWidth)*.035);
  assert.ok(parseFloat(first.panel.style.left)>=0);
  const memory=new Map([['backup-strats.desktop-bumper.v1',JSON.stringify({positions:{portrait:[-1,.3]}})]]);
  const saved=bumperFixture(memory);
  saved.board.openMenu();
  assert.equal(parseFloat(saved.bar.style.left),-(saved.win.innerWidth-saved.bar.offsetWidth));
});

test('the Four-Gate course reopens its full keyboard after a collapsed World transition',()=>{
  for(const offscreen of [false,true]){
    const prefs=offscreen?{positions:{portrait:[-1,.3]}}:{};
    const f=bumperFixture(new Map([['backup-strats.desktop-bumper.v1',JSON.stringify(prefs)]]));
    f.board.openMenu();f.board.close();
    for(const [id,inputContext] of [['course','world-proof-course:false'],['arcade','courtyard']]){
      f.context({id,inputContext});
      f.board.openMenu();
      const expected=offscreen?f.bar.offsetWidth-f.win.innerWidth:(f.win.innerWidth-f.bar.offsetWidth)*.035;
      assert.equal(parseFloat(f.bar.style.left),expected);
      f.board.close();
    }
  }
});

test('the menu strip shows the full held label and restores the live path on cancellation',()=>{
  const f=fixture(),trail=f.panel.querySelector('.cb-history');
  let taps=0;
  f.board.openPage({id:'test',title:'Commands',items:[
    {id:'test.long',label:'World destinations',code:'KeyT',run:()=>taps++}
  ]});
  f.panel.emit('pointerdown',{pointerId:31,button:0,target:f.command('test.long')});
  assert.equal(trail.dataset.legend,'T · World destinations');
  f.win.emit('pointercancel',{pointerId:31});
  assert.equal(trail.dataset.legend,undefined);
  assert.equal(trail.querySelector('[aria-current="page"]').textContent,'Commands');
  assert.equal(taps,0);
});

function bumperFixture(memory=new Map()){
  const f=fixture(memory),{doc,win,root}=f;
  const classes=new Set(),timers=new Map();
  doc.body=root;root.classList.add=name=>classes.add(name);root.classList.contains=name=>classes.has(name);
  doc.getElementById=()=>null;doc.querySelector=selector=>root.querySelector(selector);
  win.dispatchEvent=event=>win.emit(event.type);
  runInNewContext(readFileSync(new URL('../plate/desktop-bumper.js',import.meta.url),'utf8'),{
    window:win,document:doc,localStorage:win.localStorage,
    get innerWidth(){return win.innerWidth;},get innerHeight(){return win.innerHeight;},
    URLSearchParams,location:{search:''},Event,
    setTimeout:fn=>{const id=Symbol();timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id)
  });
  // The dock now samples the panel's fitted rectangle on first drag. Report
  // the layout the board wrote, just as the bumper fixture does for its bar.
  f.panel.getBoundingClientRect=()=>{
    const [left,top,width,height]=['left','top','width','height'].map(k=>parseFloat(f.panel.style[k])||0);
    return {left,top,width,height,right:left+width,bottom:top+height};
  };
  const bar=root.querySelector('.cave-bumper');
  bar.offsetWidth=172;bar.offsetHeight=70;
  bar.getBoundingClientRect=()=>{
    const left=Number.parseFloat(bar.style.left)||0,top=Number.parseFloat(bar.style.top)||0;
    return {left,top,right:left+172,bottom:top+70,width:172,height:70};
  };
  const wake=(x,y,type)=>doc.emit('pointerdown',{target:f.canvas,pointerId:1,clientX:x,clientY:y,pointerType:type});
  const find=cls=>bar.querySelector('.bumper-'+cls);
  return {...f,bar,wake,find,hold:()=>{for(const fn of timers.values())fn();}};
}

test('the existing Settings Mouse key commits once on release, independently of a compatibility click',()=>{
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const a=ui.indexOf("button('Mouse',()=>{"),b=ui.indexOf('})]:[]',a);
  assert.ok(a>=0&&b>a);
  const f=bumperFixture(),calls=[];
  const mouse=runInNewContext(ui.slice(a,b+2),{
    button:(label,run)=>({id:'mouse',label,run}),window:f.win,Event,
    closeDialog:()=>{calls.push('close');f.board.close();},lookLock:{release:()=>calls.push('release')}
  });
  f.win.addEventListener('max:toggle-pointer',()=>calls.push('toggle'));
  const open=()=>{
    f.board.openPage({id:'plate-settings',title:'Settings',items:[mouse]});
    const target=f.command('mouse');
    assert.equal(caption(target),'Mouse');
    return target;
  };
  let pointer=20;
  function press(kind,interrupt){
    const target=open(),event={target,pointerId:++pointer,pointerType:kind,isPrimary:true,isTrusted:true};
    f.doc.hit=target;
    f.panel.emit('pointerdown',event);
    if(interrupt==='outside')f.doc.hit=f.canvas;
    else if(interrupt==='exit')f.board.close();
    else if(interrupt==='suspend')f.active(false);
    else if(interrupt)f.win.emit(interrupt,event);
    f.win.emit('pointerup',event);f.win.emit('lostpointercapture',event);
    if(interrupt==='suspend')f.active(true);
    return event;
  }
  for(const kind of ['touch','mouse']){
    const event=press(kind);
    assert.deepEqual(calls,['close','release','toggle']);
    f.panel.emit('click',{...event,detail:1});
    assert.deepEqual(calls,['close','release','toggle']);
    calls.length=0;
  }
  for(const stop of ['pointercancel','lostpointercapture','blur','suspend','exit','outside']){
    const event=press('touch',stop);
    f.panel.emit('click',{...event,detail:1});
    assert.deepEqual(calls,[],stop);
  }
  tapKey(f,open());assert.deepEqual(calls,['close','release','toggle']);
});

test('a leftover tour marker cannot take over the World bumper or change the saved handle',()=>{
  for(const open of [false,true]){
    const saved={layouts:{arcade:{handle:'board.apps',handleLabel:'Menu',keyboardEdge:'right',
      slots:[{id:'back',command:'board.back',edge:'left',label:'Back'}]}}};
    const memory=new Map([['backup-strats.desktop-bumper.v1',JSON.stringify(saved)]]),f=bumperFixture(memory);
    const handle=f.find('handle'),original=handle.title;
    if(open)f.wake(28,320,'touch');
    let toggles=0;
    f.win.addEventListener('max:toggle-pointer',()=>toggles++);
    f.doc.getElementById=id=>id==='max-mouse'?{}:null;
    const before=[...memory],place=[f.bar.style.left,f.bar.style.top];
    const key=f.cap('KeyW'),closest=key.closest.bind(key);
    key.closest=s=>s.includes('data-tour')?f.panel:closest(s);
    for(const pointerType of ['mouse','touch']){
      f.doc.emit('pointerdown',{target:key,pointerType,
        preventDefault(){assert.fail('claimed key');},stopImmediatePropagation(){assert.fail('swallowed key');}});
      assert.equal(f.bar.dataset.demoMouse,undefined);
      assert.equal(f.bar.hidden,!open);
      assert.equal(handle.title,original);
      assert.deepEqual([f.bar.style.left,f.bar.style.top],place);
    }
    assert.equal(f.win.MAXBumper.tourMouse,undefined);
    assert.deepEqual([...memory],before);
    if(open){
      handle.emit('click',{detail:1});assert.equal(f.panel.dataset.view,'apps');
      bumperBack(f);assert.ok(!f.board.visible);
    }
    assert.equal(toggles,0);
  }
});

test('old saved Demo slots stay absent from the bumper and layout without erasing other commands',()=>{
  const gone=['app.demo','app.page.settings.demo','app.page.settings.take-control','app.page.session.demo-mode',
    'app.page.world.demo-mode','app.page.menu.return-to-title-demo'];
  const kept=['board.back','app.page.settings.mouse','app.page.world.two-bot-courtyard-tour','app.page.players.take-control'];
  const slots=[...kept,...gone].map((command,i)=>({id:i?'slot-'+i:'back',command,label:command,edge:'bottom'}));
  const layouts={'play.arcade':Object.fromEntries(gone.map((id,i)=>[id,'Digit'+(i+1)]))};
  const memory=new Map([['max.command-board.v1',JSON.stringify({layouts})],
    ['backup-strats.desktop-bumper.v1',JSON.stringify({layouts:{arcade:{handle:'board.apps',slots,keyboardEdge:'right'}}})]]);
  const original=[...memory];
  for(let visit=0;visit<2;visit++){
    const f=bumperFixture(memory);f.wake(25,120,'touch');f.board.openFull();
    assert.deepEqual(f.bar.querySelectorAll('[data-command]').map(k=>k.dataset.command),kept);
    for(const [id,code] of Object.entries(layouts['play.arcade'])){
      assert.equal(f.command(id),null);
      for(const type of ['keydown','keyup'])f.win.emit(type,{target:f.canvas,code});
    }
    assert.deepEqual(f.keys,[]);assert.equal(f.panel.dataset.view,'play');
    f.board.openLayout();
    for(const id of gone)assert.equal(f.command(id),null);
    bumperBack(f);f.win.MAXBumper.configure();
    for(const [index,slot] of slots.entries()){
      const button=f.command('bumper.slot.'+slot.id);
      assert.equal(!!button,index<kept.length,slot.command);
    }
    assert.deepEqual([...memory],original);
  }
});

test('the bumper has no global Alt+B shortcut; title pointer and Nested QWERTY still operate it',()=>{
  const f=bumperFixture(),{doc,win,bar}=f;
  let prevented=0;
  const altB=()=>doc.emit('keydown',{code:'KeyB',altKey:true,preventDefault(){prevented++;}});
  assert.equal(bar.hidden,true);
  altB();
  assert.equal(bar.hidden,true);
  assert.equal(prevented,0);
  f.wake(18,122,'mouse');
  assert.equal(bar.hidden,false);
  f.find('keyboard').emit('click');
  assert.equal(f.board.visible,true);
  altB();
  assert.equal(bar.hidden,false);
  assert.equal(f.board.visible,true);
  assert.equal(prevented,0);
  // The existing title keyboard's B command still sends the same pin action.
  const cave=readFileSync(new URL('../cave-controls.js',import.meta.url),'utf8');
  const entry=runInNewContext(cave.slice(cave.indexOf('function entryActions()'),cave.indexOf('function connectCaveKeyboard('))+'\nentryActions()',
    {immersionEntry:true,document:{getElementById:()=>null},window:win,Event,openPhoneControl(){}});
  const pin=entry.find(action=>action.id==='cave.bar');
  assert.equal(pin.code,'KeyB');
  pin.run();
  assert.equal(f.find('handle').getAttribute('aria-pressed'),'true');
});

test('unadmitted receiving starts draggable despite a saved world pin, and honors an explicit visit pin',()=>{
  const memory=new Map([['backup-strats.desktop-bumper.v1',JSON.stringify({locked:true})]]);
  const f=bumperFixture(memory);
  f.context({entryReceiving:true});
  f.wake(18,122,'mouse');
  const handle=f.find('handle'),position=()=>[parseFloat(f.bar.style.left),parseFloat(f.bar.style.top)];
  const pinned=()=>handle.getAttribute('aria-pressed');
  assert.equal(pinned(),'false');
  const before=position();
  handle.emit('pointerdown',{pointerId:21,clientX:46,clientY:100});
  handle.emit('pointermove',{pointerId:21,clientX:126,clientY:280});
  handle.emit('pointerup',{pointerId:21});handle.emit('click',{detail:1});
  assert.deepEqual(position(),[before[0]+80,before[1]+180]);
  assert.equal(pinned(),'false');
  // Deliberate receiving pin is real, not a cosmetic label.
  handle.emit('click');assert.equal(pinned(),'true');
  const held=position();
  handle.emit('pointerdown',{pointerId:22,clientX:126,clientY:280});
  handle.emit('pointermove',{pointerId:22,clientX:166,clientY:320});
  handle.emit('pointerup',{pointerId:22});
  assert.deepEqual(position(),held);
  assert.equal(JSON.parse(memory.get('backup-strats.desktop-bumper.v1')).locked,true);
  // Admission restores the saved world preference, not a new global setting.
  f.context({entryReceiving:false});assert.equal(pinned(),'true');
  f.context({entryReceiving:true});assert.equal(pinned(),'false');
});

test('touch and mouse summon the same movable bumper; keyboard docks on either side and pin survives reload',()=>{
  const memory=new Map(),f=bumperFixture(memory);
  assert.ok(f.bar.hidden);
  f.wake(18,122,'touch');
  assert.ok(!f.bar.hidden);
  assert.deepEqual([f.bar.style.left,f.bar.style.top],['25px','87px']);
  const handle=f.find('handle');
  handle.emit('pointerdown',{pointerId:2,clientX:46,clientY:100});
  handle.emit('pointermove',{pointerId:2,clientX:116,clientY:380});
  handle.emit('pointerup',{pointerId:2});handle.emit('click',{detail:1});
  assert.equal(f.board.visible,false);
  f.find('keyboard').emit('click');
  assert.equal(f.board.visible,true);
  assert.equal(f.find('keyboard').getAttribute('aria-expanded'),'true');
  const [up,down]=f.bar.querySelectorAll('.bumper-arrow');
  up.emit('click');assert.equal(parseFloat(f.panel.style.top)+parseFloat(f.panel.style.height),parseFloat(f.bar.style.top));
  down.emit('click');
  assert.equal(f.panel.style.top,Number.parseFloat(f.bar.style.top)+70+'px');
  assert.equal(f.find('pin'),null);
  assert.equal(f.find('configure'),null);
  handle.emit('click');
  assert.equal(handle.getAttribute('aria-pressed'),'true');
  f.find('shortcut').emit('pointerdown',{pointerId:3});
  f.hold();assert.ok(f.bar.hidden);assert.equal(f.board.visible,false);
  const second=bumperFixture(memory);
  second.wake(380,810,'mouse');
  assert.deepEqual([second.bar.style.left,second.bar.style.top],[f.bar.style.left,f.bar.style.top]);
  assert.equal(second.find('handle').getAttribute('aria-pressed'),'true');
});

test('dragging the bumper carries the whole keyboard past the screen edge on the selected side',()=>{
  const f=bumperFixture();
  f.root.clientWidth=f.win.innerWidth;f.root.clientHeight=f.win.innerHeight;
  f.wake(16,135,'mouse');
  f.board.openFull();
  f.win.MAXCommandBoard.changeLoadout('keyboard',{x:.3,y:.8});
  const handle=f.find('handle'),[up,down]=f.bar.querySelectorAll('.bumper-arrow');
  const size=()=>[parseFloat(f.panel.style.width),parseFloat(f.panel.style.height)];
  const [width,height]=size();
  const initial=f.bar.getBoundingClientRect();
  up.emit('click');
  assert.deepEqual(f.bar.getBoundingClientRect(),initial);
  assert.equal(parseFloat(f.panel.style.top),initial.top-height);
  assert.ok(parseFloat(f.panel.style.left)<0);
  handle.emit('pointerdown',{pointerId:7,clientX:initial.left,clientY:initial.top});
  for(const y of [60,30,0]){
    handle.emit('pointermove',{pointerId:7,clientX:0,clientY:y});
    assert.equal(parseFloat(f.panel.style.top),y-height);
    assert.equal(parseFloat(f.panel.style.left),(f.bar.offsetWidth-width)/2);
    assert.deepEqual(size(),[width,height]);
    assert.equal(up.dataset.current,'true');
  }
  handle.emit('pointerup',{pointerId:7});
  f.board.openMenu();
  assert.deepEqual(size(),[width,height]);
  assert.equal(parseFloat(f.panel.style.top),-height);
  down.emit('click');
  assert.equal(f.bar.getBoundingClientRect().top,0);
  handle.emit('pointerdown',{pointerId:8,clientX:0,clientY:0});
  handle.emit('pointermove',{pointerId:8,clientX:390,clientY:844});
  handle.emit('pointerup',{pointerId:8});
  assert.equal(parseFloat(f.panel.style.top),844);
  assert.ok(parseFloat(f.panel.style.left)+width>390);
  assert.equal(down.dataset.current,'true');
  assert.deepEqual(size(),[width,height]);
});

function resizeBumper(f,width,height){
  f.root.clientWidth=f.win.innerWidth=width;
  f.root.clientHeight=f.win.innerHeight=height;
  f.win.emit('resize');
}

test('an automatic World wake near a cabinet opens the whole keyboard on a narrow screen',()=>{
  for(const [x,y] of [[160,323],[4,278],[317,520]]){
    const memory=new Map(),f=bumperFixture(memory);
    f.doc.querySelectorAll=selector=>f.root.querySelectorAll(selector);
    resizeBumper(f,320,568);
    f.canvas.id='scene';
    const initial=[...memory];
    f.wake(x,y,'touch');
    assert.equal(f.bar.hidden,false);
    f.board.openFull();
    const n=k=>parseFloat(f.panel.style[k]);
    assert.ok(n('left')>=0 && n('left')+n('width')<=320,'complete row from '+x);
    assert.ok(n('top')>=0 && n('top')+n('height')<=568,'complete column from '+y);
    assert.deepEqual([...memory],initial,'no placement written');
  }
});

for(const [wakeX,expectedAnchor] of [[26,119/800],[547,.5]])
test('window resize keeps the active view dock and fitted anchor after another view moves · wake '+wakeX,()=>{
  const f=bumperFixture();
  f.doc.querySelectorAll=selector=>f.root.querySelectorAll(selector);
  resizeBumper(f,1280,720);
  f.wake(wakeX,460,'mouse');
  const handle=f.find('handle'),view=mode=>{f.win.ObservationMap={mode};f.board.refresh(true);};
  const move=dx=>{
    handle.emit('pointerdown',{pointerId:7,clientX:0,clientY:0});
    handle.emit('pointermove',{pointerId:7,clientX:dx,clientY:0});
    handle.emit('pointerup',{pointerId:7});
  };
  const center=()=>parseFloat(f.bar.style.left)+f.bar.offsetWidth/2;
  const anchor=()=>{const {left,width}=f.panel.getBoundingClientRect();return (center()-left)/width;};
  view('second');assert.equal(anchor(),expectedAnchor);
  move(900);assert.equal(anchor(),expectedAnchor);
  const right=center();assert.ok(right>960);
  view('cinematic');move(wakeX===26?-800:-900);assert.ok(center()<320);
  view('second');assert.equal(center(),right);
  const before=[...f.memory];
  for(const width of [990,1280]){
    resizeBumper(f,width,610);
    assert.ok(Math.abs(center()-right*width/1280)<.001,'Active dock switched to the other view');
    assert.equal(anchor(),expectedAnchor);
  }
  assert.deepEqual([...f.memory],before);
});

test('window resize preserves offscreen dock centers and scales custom dimensions without writing preferences',()=>{
  const prefs={hud:{landscape:{'arcade.second':{bumper:{x:-.44,y:1.28,w:.22,h:.16}}}}};
  const fallback={positions:{landscape:[.91,.65],portrait:[.21,.33]}};
  const f=bumperFixture(new Map([['max.command-board.v1',JSON.stringify(prefs)],
    ['backup-strats.desktop-bumper.v1',JSON.stringify(fallback)]]));
  f.doc.querySelectorAll=selector=>f.root.querySelectorAll(selector);
  f.wake(30,300,'touch');
  const before=[...f.memory];
  for(const [w,h] of [[1280,720],[990,640],[1280,720]]){
    resizeBumper(f,w,h);
    assert.equal(f.bar.style.width,w*.22+'px');
    assert.equal(f.bar.style.height,h*.16+'px');
    assert.ok(Math.abs(parseFloat(f.bar.style.left)+f.bar.offsetWidth/2+w*.44)<.001);
    assert.ok(Math.abs(parseFloat(f.bar.style.top)+f.bar.offsetHeight/2-h*1.28)<.001);
  }
  resizeBumper(f,390,844);
  assert.equal(f.bar.style.width,'');
  assert.equal(f.bar.style.height,'');
  assert.equal(parseFloat(f.bar.style.left),.21*(390-f.bar.offsetWidth));
  assert.equal(parseFloat(f.bar.style.top),.33*(844-f.bar.offsetHeight));
  assert.deepEqual([...f.memory],before);
});

test('window resize retains a single saved dock axis and the other axis keeps its orientation fallback',()=>{
  const prefs={hud:{landscape:{'arcade.second':{bumper:{x:.14}}}}};
  const f=bumperFixture(new Map([['max.command-board.v1',JSON.stringify(prefs)],
    ['backup-strats.desktop-bumper.v1',JSON.stringify({positions:{landscape:[.88,.38]}})]]));
  f.doc.querySelectorAll=selector=>f.root.querySelectorAll(selector);
  f.wake(30,300,'mouse');
  resizeBumper(f,1280,720);
  resizeBumper(f,940,560);
  assert.ok(Math.abs(parseFloat(f.bar.style.left)+f.bar.offsetWidth/2-.14*940)<.001);
  assert.equal(parseFloat(f.bar.style.top),.38*(560-f.bar.offsetHeight));
});

test('bumper configuration uses key pages to choose, save and remove a shortcut',()=>{
  const f=bumperFixture();
  f.wake(140,420,'mouse');
  const hit=id=>{
    const key=f.command(id);
    assert.ok(key,'Missing keyboard command '+id);
    assert.equal(key.className,'cb-key');
    f.panel.emit('click',{target:key});
  };
  f.win.MAXBumper.configure();
  hit('bumper.slot.new');hit('bumper.command');hit('play.up');
  hit('bumper.edge');hit('right');hit('bumper.save');
  const slot=f.bar.querySelector('button[data-command="play.up"]');
  assert.ok(slot);
  assert.ok(slot.parentElement.className.includes('bumper-right'));
  const saved=JSON.parse(f.memory.get('backup-strats.desktop-bumper.v1')).layouts.arcade.slots;
  assert.ok(saved.some(entry=>entry.id==='slot-1'&&entry.command==='play.up'&&entry.edge==='right'));
  f.win.MAXBumper.configure();hit('bumper.slot.slot-1');hit('bumper.remove');
  assert.equal(f.bar.querySelector('button[data-command="play.up"]'),null);
  assert.equal(f.panel.querySelector('.bumper-editor'),null);
});

test('per-game bumper attachments preserve simultaneous action holds and release on interruption',()=>{
  const config={layouts:{arcade:{handle:'board.apps',keyboardEdge:'top',slots:[
    {id:'back',command:'board.back',edge:'left',label:'Back'},
    {id:'slot-1',command:'play.up',edge:'right',label:'Forward'},
    {id:'slot-2',command:'play.left',edge:'bottom',label:'Left'}]}}};
  const f=bumperFixture(new Map([['backup-strats.desktop-bumper.v1',JSON.stringify(config)]]));
  f.wake(120,500,'touch');
  const [back,forward,left]=['board.back','play.up','play.left'].map(id=>f.bar.querySelector('button[data-command="'+id+'"]'));
  assert.ok(back&&forward&&left);
  forward.emit('pointerdown',{pointerId:11});left.emit('pointerdown',{pointerId:12});
  f.win.emit('blur');
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['left',true],['up',false],['left',false]]);
  f.context({id:'course',inputContext:'new-course:local'});
  assert.equal(f.bar.querySelectorAll('.bumper-shortcut').length,1);
  f.context({id:'arcade',inputContext:'courtyard'});
  assert.equal(f.bar.querySelectorAll('.bumper-shortcut').length,3);
});

function ownershipFixture(){
  const memory=customHud(),layouts={arcade:{slots:[
    {id:'back',command:'board.back',edge:'left',label:'Back'},
    {id:'slot-1',command:'play.up',edge:'right',label:'Forward'},
    {id:'slot-2',command:'play.use',edge:'bottom',label:'Use'}]}};
  memory.set('backup-strats.desktop-bumper.v1',JSON.stringify({layouts}));
  const f=bumperFixture(memory);
  f.wake(120,500,'touch');
  const slot=id=>f.bar.querySelector('button[data-command="'+id+'"]');
  const tap=(button,pointerId=31)=>{
    const e={pointerId,detail:1,pointerType:'touch'};
    f.doc.hit=button;
    for(const event of ['pointerdown','pointerup','click'])button.emit(event,e);
  };
  return {...f,back:slot('board.back'),up:slot('play.up'),use:slot('play.use'),tap};
}

function overlappingForward(){
  const f=ownershipFixture();
  for(const id of ['widget-1','widget-2'])f.win.MAXCommandBoard.changeLoadout(id,{keys:['play.up']});
  const host=f.root.querySelector('.cb-widgets');
  const faces=()=>[f.panel.querySelector('[data-code="KeyW"]'),...host.querySelectorAll('.cb-widget-face')];
  const widgets=()=>host.children.forEach((group,i)=>host.emit('pointerdown',{target:group.firstElementChild,pointerId:11+i}));
  const hardware=down=>f.win.emit(down?'keydown':'keyup',{code:'KeyW',target:f.canvas});
  return {...f,faces,widgets,hardware};
}

test('cropped keys keep the physical cap, width and pitch row from the source board, including the edit preview',()=>{
  const f=fixture(customHud(),undefined,[],undefined,['jump']);
  f.context({keys:['up','down','left','right','jump']});
  f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.up','play.jump']});
  const grid=f.panel;
  function check(host,editing){
    const faces=host.querySelectorAll('.cb-widget-face');
    assert.equal(faces.length,2);
    for(const [code,row] of [['KeyW',2],['Space',5]]){
      const original=grid.querySelector('[data-code="'+code+'"]');
      const cap=faces.find(el=>el.dataset.capCode===code);
      assert.ok(cap,code);
      assert.equal(cap.dataset.capRow,String(row));
      assert.equal(cap.dataset.profile,original.dataset.profile);
      assert.equal(cap.style['--cb-width'],original.style['--cb-width']);
      assert.equal(cap.style['--cb-x'],original.style['--cb-x']);
      assert.equal(cap.querySelectorAll('.wire-cap').length,1);
      assert.equal(cap.querySelector('.wire-cap').getAttribute('aria-hidden'),'true');
      assert.equal(cap.dataset.code,editing?undefined:code);
      assert.equal(cap.querySelector('kbd').textContent,original.querySelector('kbd').textContent);
    }
  }
  check(f.root.querySelector('.cb-widgets'),false);
  f.board.openLayout();
  check(f.root.querySelector('.cb-layout-stage'),true);
});

test('overlapping Forward starts on the bumper and paints both cropped keys through the last release',()=>{
  const f=overlappingForward(),idle=f.board.widgetImage;
  f.up.emit('pointerdown',{pointerId:10});
  const held=f.board.widgetImage;
  assert.notEqual(held,idle);
  assert.equal(f.faces().length,3);
  assert.ok(f.faces().every(key=>key.hasAttribute('data-held')));
  f.widgets();f.hardware(true);
  f.up.emit('pointercancel',{pointerId:10});
  f.win.emit('lostpointercapture',{pointerId:11});
  f.hardware(false);
  assert.equal(f.board.widgetImage,held);
  assert.ok(f.faces().every(key=>key.hasAttribute('data-held')&&!key.hasAttribute('data-physical')));
  f.win.emit('pointerup',{pointerId:12});
  assert.equal(f.board.widgetImage,idle);
  assert.ok(f.faces().every(key=>!key.hasAttribute('data-held')));
  assert.equal(f.keys.filter(([,down])=>down).length,4);
  assert.equal(f.keys.filter(([,down])=>!down).length,4);
});

test('overlapping Forward releases during keyboard removal leave both restored widgets idle',()=>{
  const f=overlappingForward();
  const view=mode=>{f.win.ObservationMap={mode};f.board.refresh(true);};
  view('cinematic');f.win.MAXCommandBoard.changeLoadout('keyboard',{removed:true});view('second');
  f.hardware(true);f.widgets();f.up.emit('pointerdown',{pointerId:10});
  assert.ok(f.faces().every(key=>key.hasAttribute('data-physical')));
  view('cinematic');
  assert.equal(f.panel.hidden,true);
  assert.equal(f.keys.filter(([,down])=>!down).length,4);
  f.hardware(false);
  f.win.emit('pointercancel',{pointerId:11});f.win.emit('pointerup',{pointerId:12});
  f.up.emit('lostpointercapture',{pointerId:10});
  view('second');
  assert.equal(f.keys.length,8);
  assert.equal(f.faces().length,3);
  assert.ok(f.faces().every(key=>!key.hasAttribute('data-physical')&&!key.hasAttribute('data-held')));
  const idle=f.board.widgetImage;
  f.hardware(true);assert.notEqual(f.board.widgetImage,idle);
  f.hardware(false);assert.equal(f.board.widgetImage,idle);
});

test('bumper ownership respects nested commands, blocked play, and the layout editor',()=>{
  const f=ownershipFixture();
  const inner={id:'inner',title:'Inner',items:[],back:()=>f.board.close()};
  f.board.openPage({id:'outer',title:'Outer',items:[{id:'next',label:'Next',run:()=>f.board.openPage(inner)}]});
  f.win.emit('keydown',{code:'KeyQ',target:f.canvas});f.win.emit('keyup',{code:'KeyQ',target:f.canvas});
  assert.equal(f.board.pageId,'inner');
  f.tap(f.up);f.tap(f.use);
  assert.equal(f.board.pageId,'inner');assert.deepEqual(f.keys,[]);
  f.tap(f.back);assert.equal(f.board.blocking,false);
  f.context({blocked:true});f.tap(f.up);f.tap(f.use);
  f.context({blocked:false});f.board.openLayout();f.tap(f.up);f.tap(f.use);
  assert.deepEqual(f.keys,[]);
});

test('ordinary bumper taps reach the receiving surface only after nested Back is exhausted',()=>{
  const f=ownershipFixture(),steps=[];
  f.context({backFromPlay:()=>steps.push('title')});
  f.board.openPage({id:'entry-test',title:'Entry',items:[],back:()=>{steps.push('entry');f.board.close();}});
  f.tap(f.back);
  assert.deepEqual(steps,['entry']);
  f.tap(f.back);
  assert.deepEqual(steps,['entry','title']);
  f.context({backFromPlay:undefined});
  f.tap(f.back);
  assert.deepEqual(steps,['entry','title']);
});

test('bumper ownership keeps hidden keys usable but honors removal and restoration',()=>{
  const f=ownershipFixture(),g=f.win.MAXCommandBoard;
  g.changeLoadout('keyboard',{visible:false});g.changeLoadout('play.up',{visible:false});
  f.tap(f.up);assert.equal(f.keys.length,2);
  g.changeLoadout('play.up',{removed:true});f.tap(f.up);
  assert.equal(f.keys.length,2);
  g.changeLoadout('play.up',{removed:false});g.changeLoadout('keyboard',{removed:true});f.tap(f.up);
  assert.equal(f.keys.length,2);
  g.changeLoadout('keyboard',{removed:false});f.tap(f.up);
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['up',false],['up',true],['up',false]]);
});

test('bumper ownership cancels a pending Back on a page change, including its hold timer',()=>{
  const f=ownershipFixture(),e={pointerId:72,pointerType:'touch',detail:1};
  f.board.openPage({id:'outer',title:'Outer',items:[]});
  f.back.emit('pointerdown',e);
  f.board.openPage({id:'inner',title:'Inner',items:[],back:()=>f.board.close()});
  f.hold();assert.equal(f.bar.hidden,false);
  f.doc.hit=f.back;f.back.emit('pointerup',e);f.back.emit('click',e);
  assert.equal(f.board.pageId,'inner');
  f.tap(f.back);assert.equal(f.board.blocking,false);
});

test('bumper ownership accepts the first keyboard activation after a cancelled pointer',()=>{
  for(const end of ['pointercancel','lostpointercapture','blur']){
    const f=ownershipFixture();
    f.up.emit('pointerdown',{pointerId:45});
    if(end==='blur')f.win.emit('blur');else f.up.emit(end,{pointerId:45});
    f.win.emit('focus');f.up.emit('click',{detail:0});
    assert.deepEqual(f.keys.map(([,down,token])=>[down,token]),[
      [true,'bumper:45'],[false,'bumper:45'],[true,'bumper:key'],[false,'bumper:key']
    ],end);
  }
});

test('bumper ownership tracks two contacts on one shortcut independently',()=>{
  const f=ownershipFixture(),a={pointerId:51,pointerType:'touch',detail:1},b={...a,pointerId:52};
  f.board.openPage({id:'outer',title:'Outer',items:[],back:()=>f.board.close()});
  f.back.emit('pointerdown',a);f.back.emit('pointerdown',b);
  f.back.emit('pointercancel',a);f.doc.hit=f.back;
  f.back.emit('pointerup',b);f.back.emit('lostpointercapture',b);f.back.emit('click',b);
  assert.equal(f.board.blocking,false);
});

test('bumper ownership drops a delayed click if the page changed after pointerup',()=>{
  const f=ownershipFixture(),e={pointerId:71,pointerType:'touch',detail:1};
  f.doc.hit=f.back;f.back.emit('pointerdown',e);f.back.emit('pointerup',e);
  f.board.openPage({id:'inner',title:'Inner',items:[],back:()=>f.board.close()});
  f.back.emit('click',e);assert.equal(f.board.pageId,'inner');
});

test('the first blocked frame keeps a new command contact and still clears gameplay',()=>{
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const section=(from,to)=>{
    const a=ui.indexOf(from),b=ui.indexOf(to,a+1);
    assert.ok(a>=0 && b>a,from);return ui.slice(a,b);
  };
  for(const kind of ['grid','bumper','lesson','entry']){
    const f=ownershipFixture(),calls=[];
    const frame=runInNewContext([
      section('function clearMovementInputs(', 'const startOrUse ='),
      section('const controlsBlocked=()=>', 'const textNavigation=createTextNavigation('),
      'let commandsBlocked=false; ()=>{',section('  const blocked=controlsBlocked();','  pollPad(time);'),'}'
    ].join('\n'),{
      touchDeck:f.board,lessonOpen:kind==='lesson',choosingEntry:kind==='entry',lookLock:{release:()=>calls.push('release')},
      game:{clearInput:()=>calls.push('clear')},world:{clear(){}},reviveActive:()=>false,
      heldSources:new Map(),pressedKeys:new Map(),flightStick:{},reviveStick:{},document:{querySelectorAll:()=>[]}
    });
    f.win.emit('keydown',{target:f.canvas,code:'KeyW'});
    if(kind!=='lesson' && kind!=='entry'){
      const choose=()=>calls.push('selected');
      f.board.openPage({id:'inner',title:'Inner',items:[{id:'choice',label:'Choice',run:choose}],back:choose});
    }
    const button=kind==='grid'?f.cap('KeyQ'):f.back,host=kind==='grid'?f.panel:f.back;
    const e={pointerId:91,detail:1,pointerType:'touch',target:button};
    if(kind!=='lesson' && kind!=='entry')host.emit('pointerdown',e);
    frame();frame();
    assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['up',false]]);
    f.doc.hit=button;
    if(kind==='grid')f.win.emit('pointerup',e);
    if(kind==='bumper'){button.emit('pointerup',e);button.emit('click',e);}
    assert.deepEqual(calls,kind==='lesson'||kind==='entry'?['release','clear']:['release','clear','selected'],kind);
  }
});

test('first movement keeps the selected camera and the held source unless the new layout removes it',()=>{
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const section=(from,to)=>{
    const a=ui.indexOf(from),b=ui.indexOf(to,a+1);
    assert.ok(a>=0 && b>a,from);return ui.slice(a,b);
  };
  // The previous layout can still be on screen as input returns to the
  // courtyard. When Free camera is still selected, W moves only that lens.
  for(const [flight,removed] of [[false,false],[false,true],[true,false]]){
    const f=fixture(customHud()),calls=[];
    runInNewContext(readFileSync(new URL('../plate/observation-map.js',import.meta.url),'utf8'),f.win);
    const {ObservationMap}=f.win;
    assert.equal(ObservationMap.automatic,true);
    assert.equal(ObservationMap.mode,'cinematic');
    f.board.refresh(true);
    assert.equal(f.panel.dataset.loadout,'arcade.cinematic');
    f.win.MAXCommandBoard.changeLoadout('play.up',{visible:false,removed});
    const controls=runInNewContext([
      section('const bindings = new Map(', 'function clearMovementInputs('),
      section('function movement(label,short,action)', 'const textNavigation=createTextNavigation('),
      section('function enterMovementView(){', 'function cycleMapView(){'),
      '({directions,heldSources})'
    ].join('\n'),{
      game:{getState:()=>({mode:'play'}),mapId:'game',press:(action,down)=>calls.push([action,down])},
      hubId:'hub',world:{input(){}},isHollowSoul:()=>false,reviveActive:()=>false,extraViewVisible:true,
      freeFlight:()=>flight,renderer:{setView(){assert.fail('first movement changed the camera');}},ObservationMap,
      refreshMapPresentation(){f.context({inputContext:flight?'free-camera':'courtyard'});}
    });
    f.actions.up=controls.directions.up;f.context({inputContext:'free-camera'});
    f.win.emit('keydown',{code:'KeyW',target:f.canvas});
    assert.equal(f.panel.dataset.loadout,flight?'flight.cinematic':'arcade.cinematic');
    assert.equal(ObservationMap.mode,'cinematic');
    assert.equal(ObservationMap.automatic,false);
    assert.equal(controls.heldSources.get('forward')?.size||0,removed?0:1);
    assert.deepEqual(calls,removed||flight?[]:[['forward',true]]);
    f.win.emit('keyup',{code:'KeyW',target:f.canvas});
    assert.equal(controls.heldSources.get('forward')?.size||0,0);
    assert.deepEqual(calls,removed||flight?[]:[['forward',true],['forward',false]]);
  }
});

test('F4 and the bumper search live modal controls without changing form values or submitting',t=>{
  const f=fixture(),doc=f.doc,observers=[];
  const OriginalObserver=globalThis.MutationObserver;
  globalThis.MutationObserver=class {
    constructor(callback){this.callback=callback;observers.push(this);}
    observe(node){this.node=node;}
    disconnect(){this.node=null;}
  };
  t.after(()=>{if(OriginalObserver)globalThis.MutationObserver=OriginalObserver;else delete globalThis.MutationObserver;});
  const dialog=doc.createElement('dialog'),body=doc.createElement('section');
  const title=doc.createElement('h2'),draft=doc.createElement('textarea'),submit=doc.createElement('button');
  const bumper=doc.createElement('button'),details=doc.createElement('details');
  title.textContent='Messages';draft.value='unfinished message';draft.setAttribute('aria-label','Message body');
  submit.textContent='Send message';submit.isConnected=draft.isConnected=true;
  let submissions=0;submit.addEventListener('click',()=>submissions++);
  details.append(submit);body.append(draft,details);dialog.append(title,body);f.root.append(bumper,dialog);
  body.contains=node=>node.closest('section')===body;
  doc.querySelector=()=>bumper;doc.getElementById=()=>title;
  const search=createDialogCommandSearch(dialog,body,f.board,()=>[{control:submit,id:'send'}],control=>control.textContent);
  const sync=()=>observers.find(observer=>observer.node===dialog).callback();
  dialog.open=true;sync();draft.focus();
  assert.equal(bumper.parentElement.parentElement,dialog);
  dialog.emit('keydown',{code:'KeyM',target:draft,stopPropagation(){}});
  assert.equal(search.active,false);
  dialog.emit('keydown',{code:'F4',target:draft,stopPropagation(){}});
  assert.equal(search.active,true);
  assert.equal(f.panel.parentElement,bumper.parentElement);
  const field=f.panel.querySelector('.cb-search');
  assert.equal(doc.activeElement,field);
  field.value='send';field.emit('input');
  assert.equal(caption(f.cap('KeyQ')),'Send message');
  f.win.emit('keydown',{code:'Enter',target:field});
  assert.equal(search.active,true);assert.equal(submissions,0);
  assert.equal(draft.value,'unfinished message');
  const results=choices(f);
  assert.deepEqual(results.map(caption),['Send message']);
  tapKey(f,results[0]);
  assert.equal(search.active,false);assert.equal(doc.activeElement,submit);
  assert.equal(details.open,true);assert.equal(submissions,0);
  assert.equal(f.panel.parentElement,f.root);assert.equal(draft.value,'unfinished message');
  draft.focus();search.toggle();
  f.win.emit('keydown',{code:'F3',target:f.panel.querySelector('.cb-search')});
  assert.equal(choices(f).length,2);
  bumperBack(f);
  assert.equal(search.active,false);assert.equal(doc.activeElement,draft);
  const grid=f.panel.querySelector('.cb-grid'),letter=f.cap('KeyW');
  let opened=0,closed=0;
  f.win.MAXTouchDeck={keyboard(host,{keyGrid}){
    assert.equal(host,grid);assert.equal(keyGrid,grid);
    return {field:null,open(target){opened++;this.field=target;target.focus();},destroy(){closed++;}};
  }};
  dialog.emit('shellfieldkeyboard',{target:draft});
  assert.equal(f.board.editingField,draft);assert.equal(letter.dataset.qkey,'w');
  dialog.emit('keydown',{code:'F4',target:draft,stopPropagation(){}});
  assert.equal(f.panel.dataset.view,'search');assert.equal(letter.dataset.qkey,undefined);
  assert.equal(opened,1);assert.equal(closed,1);
  bumperBack(f);
  assert.equal(f.board.editingField,draft);assert.equal(f.cap('KeyW'),letter);
  assert.equal(opened,2);assert.equal(closed,1);
  f.win.emit('keydown',{code:'Escape',target:draft});
  assert.equal(f.board.editingField,draft);
  bumperBack(f);
  assert.equal(f.board.editingField,null);
  assert.equal(closed,2);assert.equal(search.active,false);assert.equal(doc.activeElement,draft);
  dialog.open=false;sync();assert.equal(bumper.parentElement,f.root);
});

test('G and the touch clutch send a held control and release on interruption',()=>{
  const f=fixture(),g=f.cap('KeyG');
  f.board.openFull();
  assert.equal(g.dataset.command,'play.clutch');
  assert.equal(g.querySelector('.wire-cap').getAttribute('aria-hidden'),'true');
  f.win.emit('keydown',{code:'KeyG',target:f.canvas});
  f.win.emit('keyup',{code:'KeyG',target:f.canvas});
  f.panel.emit('pointerdown',{target:g,pointerId:4});
  f.win.emit('pointercancel',{pointerId:4});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[
    ['clutch',true],['clutch',false],['clutch',true],['clutch',false]
  ]);
});

test('Crawl uses Z only while available, releases on cancellation and preserves the clutch and menu',()=>{
  const f=fixture();
  f.board.openFull();
  const keys=['up','down','left','right','use','clutch'];
  assert.ok(!f.command('play.crawl'));
  f.context({keys:[...keys,'crawl']});
  const z=f.cap('KeyZ');
  assert.equal(z.dataset.command,'play.crawl');
  assert.equal(f.cap('KeyG').dataset.command,'play.clutch');
  assert.equal(f.cap('Backquote').dataset.command,'board.apps');
  f.win.emit('keydown',{code:'KeyZ',target:f.canvas});
  f.win.emit('keyup',{code:'KeyZ',target:f.canvas});
  f.panel.emit('pointerdown',{target:z,pointerId:4});
  f.win.emit('pointercancel',{pointerId:4});
  f.panel.emit('pointerdown',{target:z,pointerId:5});
  f.context({keys});
  assert.ok(!f.command('play.crawl'));
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[
    ['crawl',true],['crawl',false],['crawl',true],['crawl',false],['crawl',true],['crawl',false]
  ]);
});

test('a saved Z assignment wins over the default Crawl key',()=>{
  const memory=new Map([['max.command-board.v1',JSON.stringify({layouts:{'play.arcade':{'play.up':'KeyZ'}}})]]);
  const f=fixture(memory);
  f.context({keys:['up','down','left','right','crawl']});
  f.board.openFull();
  assert.equal(f.cap('KeyZ').dataset.command,'play.up');
  assert.ok(f.command('play.crawl'));
  assert.equal(JSON.parse(memory.get('max.command-board.v1')).layouts['play.arcade']['play.up'],'KeyZ');
});

test('holding the touch Crawl key keeps physical movement in first gear until release',async()=>{
  const {createPlateGame}=await import('../plate/plate-runtime.js');
  const game=createPlateGame(),start=game.start({mode:'play'});
  assert.equal(start.hasCrawl,true);
  const f=fixture(new Map(),(id,down)=>game.press(id,down));
  f.context({keys:['left','right','crawl']});f.board.openFull();
  f.panel.emit('pointerdown',{target:f.cap('KeyZ'),pointerId:12});
  f.win.emit('keydown',{code:'KeyD',target:f.canvas});
  game.step(24);
  assert.ok(game.getState().actor.x>start.actor.x);
  assert.equal(game.getState().gear,1);
  f.win.emit('pointerup',{pointerId:12});game.step(12);
  assert.ok(game.getState().gear>1);
  f.win.emit('keyup',{code:'KeyD',target:f.canvas});
});

test('a touch clutch tapped and released between two movement ticks enters the summit nook',async()=>{
  const {createPlateGame}=await import('../plate/plate-runtime.js');
  const game=createPlateGame(),{map}=game.start({mode:'play'});
  const entry=map.space.plates.find(p=>p.nookTrack?.entry);
  const [x,y,z]=entry.nookTrack.from;
  game.placeActor({x,y,z},{arrival:true});
  const f=fixture(new Map(),(id,down)=>game.press(id,down));
  f.board.openFull();
  f.panel.emit('pointerdown',{target:f.cap('KeyG'),pointerId:11});
  f.win.emit('pointerup',{pointerId:11});
  game.step(2);
  assert.equal(game.getState().actor.nookTrack,entry.id);
});

test('Keys / Stick / Both preserve QWERTY mapping and release simultaneous direction keys',()=>{
  const f=fixture(customHud()),w=f.cap('KeyW'),a=f.cap('KeyA');
  const placement=[w.style['--cb-x'],a.style['--cb-x']];
  assert.deepEqual(placement,[2.5,1.75]);
  assert.equal(f.cap('KeyS').style['--cb-x']-w.style['--cb-x'],.25);
  assert.equal(f.cap('ShiftLeft').dataset.profile,'wide');
  f.reformat();assert.equal(f.command('board.movement-both').getAttribute('aria-pressed'),'true');f.board.close();
  f.panel.emit('pointerdown',{target:w,pointerId:11});
  f.panel.emit('pointerdown',{target:a,pointerId:12});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['left',true]]);
  f.win.emit('pointercancel',{pointerId:11});
  assert.equal(a.hasAttribute('data-held'),true);
  f.chooseMode('stick');
  assert.deepEqual(f.keys.slice(-2).map(([id,down])=>[id,down]),[['up',false],['left',false]]);
  assert.equal(w.hasAttribute('data-concealed'),true);
  f.board.openFull();
  assert.equal(w.hasAttribute('data-concealed'),false);
  assert.deepEqual([w.style['--cb-x'],a.style['--cb-x']],placement);
  f.board.close();f.chooseMode('keys');
  assert.equal(f.stick.hidden,true);
  assert.equal(w.hasAttribute('data-concealed'),false);
  f.board.openRemap();
  f.panel.emit('click',{target:w});
  f.panel.emit('click',{target:f.cap('KeyI')});
  assert.equal(f.cap('KeyI').dataset.command,'play.up');
  f.panel.emit('pointerdown',{target:f.cap('KeyI'),pointerId:13});
  assert.equal(f.keys.at(-1)[0],'up');
  f.win.emit('pointerup',{pointerId:13});
  assert.equal(JSON.parse(f.memory.get('max.command-board.v1')).layouts['play.arcade']['play.up'],'KeyI');
  assert.equal(f.root.querySelectorAll('.cb-grid').length,1);
});

test('stick strength is bounded and every interruption releases it before later input',()=>{
  for(const event of ['pointerup','pointercancel','lostpointercapture','blur','pagehide','resize']) {
    const f=fixture(customHud());f.start();
    const [x,y]=f.moves.at(-1);
    assert.ok(x>0&&y>0&&Math.abs(Math.hypot(x,y)-1)<1e-12,event);
    f.win.emit(event,{pointerId:1});
    assert.deepEqual(f.moves.at(-1),[0,0],event);
    const count=f.moves.length;
    f.stick.emit('pointermove',{pointerId:1,clientX:15,clientY:15});
    assert.equal(f.moves.length,count,event);
  }
  for(const interrupt of [f=>f.active(false),f=>{f.doc.hidden=true;f.doc.emit('visibilitychange');},
    f=>f.context({blocked:true}),f=>f.context({inputContext:'another-room'}),f=>f.board.suspend(),
    f=>f.board.releaseInputs(),f=>f.board.openApps(),f=>f.chooseMode('keys'),
    f=>f.board.openLayout(undefined,'keyboard')]) {
    const f=fixture(customHud());f.start();interrupt(f);assert.deepEqual(f.moves.at(-1),[0,0]);
  }
});

test('Hollow Soul keeps shared discrete bindings while hiding unsupported analog controls',()=>{
  const f=fixture(customHud());f.chooseMode('stick');f.start();
  f.context({inputContext:'hollow-soul:forecourt',analog:false});
  assert.deepEqual(f.moves.at(-1),[0,0]);
  assert.equal(f.stick.hidden,true);
  f.reformat();assert.equal(f.command('board.movement-stick'),null);f.board.close();
  assert.equal(f.cap('KeyW').hasAttribute('data-concealed'),false);
  const count=f.moves.length;
  f.start();assert.equal(f.moves.length,count);
  f.panel.emit('pointerdown',{target:f.cap('KeyW'),pointerId:2});
  assert.equal(f.keys.at(-1)[0],'up');
  f.context({inputContext:'hollow-soul:next-room'});
  assert.equal(f.keys.at(-1)[1],false);
});

test('independent width and height persist by orientation and shared-owner switches release the old stick',()=>{
  const f=fixture(customHud());f.start();f.board.openFull();f.board.openLayout(undefined,'keyboard');
  const editor=f.root.querySelector('.cb-layout-editor');
  const old=f.win.MAXCommandBoard.loadoutBox('keyboard');
  f.win.emit('keydown',{code:'F6',target:f.canvas});f.win.emit('keydown',{code:'F8',target:f.canvas});
  const saved=JSON.parse(f.memory.get('max.command-board.v1')).hud.portrait['arcade.second'].keyboard;
  assert.deepEqual(saved,{w:Math.round((old.w+.005)*1000)/1000,h:Math.round((old.h+.005)*1000)/1000});
  bumperBack(f);
  f.board.close();
  f.start();
  const nextRoot=f.doc.createElement('main');
  f.win.MAXCommandBoard.create({root:nextRoot,canvas:f.canvas,mode:'cave',rawActions:[],
    readContext:()=>({id:'cave',keys:[]})});
  assert.deepEqual(f.moves.at(-1),[0,0]);
  assert.equal(nextRoot.querySelectorAll('.command-board').length,1);
  assert.equal(f.root.querySelectorAll('.command-board').length,0);
  assert.equal(nextRoot.querySelector('.cb-stick').hidden,true);
});

test('the default HUD has no floating commands in any view and physical keys still work',()=>{
  const f=fixture();
  const visible=()=>f.panel.querySelectorAll('.cb-key').filter(key=>!key.hasAttribute('data-concealed')).map(key=>key.dataset.command);
  for(const mode of ['cinematic','second','projection']){
    f.win.ObservationMap={mode};f.board.refresh(true);
    assert.deepEqual(visible(),[]);
    assert.equal(f.stick.hidden,true);
  }
  f.chooseMode('stick');
  assert.deepEqual(visible(),[]);
  f.win.emit('keydown',{code:'KeyA',target:f.canvas});f.win.emit('keyup',{code:'KeyA',target:f.canvas});
  assert.deepEqual(f.keys.slice(-2).map(([id,down])=>[id,down]),[['left',true],['left',false]]);
  f.board.openFull();
  f.win.emit('keydown',{code:'KeyI',target:f.canvas});
  assert.equal(f.cap('KeyI').hasAttribute('data-physical'),true);
  f.win.emit('blur');
  assert.equal(f.cap('KeyI').hasAttribute('data-physical'),false);
});

test('resizing the game during a physical W hold preserves forward movement until keyup',()=>{
  const f=fixture();
  f.win.emit('keydown',{code:'KeyW',target:f.canvas});
  f.win.emit('resize');
  f.win.emit('keydown',{code:'KeyW',repeat:true,target:f.canvas});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true]]);
  f.win.emit('keyup',{code:'KeyW',target:f.canvas});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['up',false]]);
});

test('a hidden keyboard loadout keeps physical movement until release or a blocked game context',()=>{
  const f=fixture(customHud());
  f.win.MAXCommandBoard.changeLoadout('keyboard',{visible:false});
  assert.equal(f.panel.hidden,true);
  const press=()=>f.win.emit('keydown',{code:'KeyW',target:f.canvas});
  const release=()=>f.win.emit('keyup',{code:'KeyW',target:f.canvas});
  press();release();press();
  f.context({blocked:true});
  press();release();
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),
    [['up',true],['up',false],['up',true],['up',false]]);
  f.context({blocked:false});
  press();release();
  assert.equal(f.keys.length,6);
  assert.equal(f.panel.hidden,true);
});

for(const interruption of ['dialog','blocked'])test('a resize during '+interruption+' restores the active orientation before the first play input',()=>{
  const prefs={hud:{
    portrait:{'arcade.second':{keyboard:{visible:true},bumper:{x:.17,w:.28},'widget-1':{keys:['play.up']}}},
    landscape:{'arcade.second':{keyboard:{visible:false},bumper:{x:.78,w:.2},'widget-1':{keys:['play.right']}}}
  }};
  const f=bumperFixture(new Map([['max.command-board.v1',JSON.stringify(prefs)]]));
  f.doc.querySelectorAll=selector=>f.root.querySelectorAll(selector);
  f.wake(22,420,'touch');f.board.refresh(true);
  const before=[...f.memory];
  const pause=on=>interruption==='dialog'?f.active(!on):f.context({blocked:on});
  const verify=(width,height,center,scale,hidden,code,action)=>{
    pause(true);
    resizeBumper(f,width,height);
    assert.ok(f.panel.hidden);
    pause(false);
    assert.equal(f.panel.hidden,hidden);
    assert.equal(f.board.loadoutVisible('keyboard'),!hidden);
    assert.equal(f.bar.style.width,width*scale+'px');
    assert.ok(Math.abs(parseFloat(f.bar.style.left)+f.bar.offsetWidth/2-width*center)<.001);
    assert.deepEqual(f.root.querySelectorAll('.cb-widget-face').map(face=>face.dataset.code),[code]);
    const begin=f.keys.length;
    for(const type of ['keydown','keyup'])f.win.emit(type,{code,target:f.canvas});
    assert.deepEqual(f.keys.slice(begin),[[action,true,'key:'+code],[action,false,'key:'+code]]);
    assert.equal(f.root.querySelectorAll('.cb-grid').length,1);
    assert.deepEqual([...f.memory],before);
  };
  verify(1280,720,.78,.2,true,'KeyD','right');
  verify(390,844,.17,.28,false,'KeyW','up');
});

test('a key released while a dialog owns input stays released on return to the hidden board and its widget',()=>{
  const f=fixture();
  f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.up']});
  f.win.MAXCommandBoard.changeLoadout('keyboard',{visible:false});
  const key=type=>f.win.emit(type,{code:'KeyW',target:f.canvas});
  const face=()=>f.root.querySelector('.cb-widget-face');
  key('keydown');
  assert.ok(face().hasAttribute('data-physical'));
  f.active(false);
  key('keyup');
  f.active(true);
  assert.equal(f.panel.hidden,true);
  assert.equal(face().hasAttribute('data-physical'),false);
  assert.equal(face().hasAttribute('data-held'),false);
  assert.equal(f.panel.querySelector('[data-code=KeyW]').hasAttribute('data-physical'),false);
  assert.deepEqual(f.keys,[['up',true,'key:KeyW'],['up',false,'key:KeyW']]);
  key('keydown');
  assert.ok(face().hasAttribute('data-held'));
  key('keyup');
  assert.equal(f.keys.length,4);
});

test('compact keys follow the staggered board and retain only saved loadout offsets',()=>{
  const f=fixture(customHud()),registry=f.win.MAXCommandBoard;
  const w=f.cap('KeyW'),a=f.cap('KeyA'),original=registry.loadoutBox('play.up');
  assert.equal(f.panel.style.width,'720px');
  assert.equal(w.style['--cb-dx'],'0px');assert.equal(a.style['--cb-dx'],'0px');
  registry.changeLoadout('play.up',{dx:.1,dy:-.05});
  assert.equal(w.style['--cb-dx'],'80px');assert.equal(w.style['--cb-dy'],'-30px');
  registry.changeLoadout('keyboard',{x:.6});
  assert.ok(Math.abs(registry.loadoutBox('play.up').x-original.x-.2)<1e-9);
  assert.equal(a.style['--cb-dx'],'0px');
  f.board.openFull();assert.equal(w.style['--cb-dx'],'80px');
  const saved=JSON.parse(f.memory.get('max.command-board.v1')).hud.portrait['arcade.second']['play.up'];
  assert.deepEqual(saved,{visible:true,dx:.1,dy:-.05});
  registry.changeLoadout('play.up',{w:.056,h:.073});
  const geometry=()=>['--cb-dx','--cb-dy','--cb-edited-w','--cb-edited-h'].map(property=>w.style[property]);
  const fullGeometry=geometry();
  for(const open of [f.board.openMenu,f.board.openSearch,f.board.openFull]){
    open();
    assert.ok(w.hasAttribute('data-loadout-key'));
    assert.deepEqual(geometry(),fullGeometry);
  }
});

test('removing a held key ends the action, disallows hardware and pointer input, and restores on the same grid',()=>{
  const f=fixture(customHud()),g=f.win.MAXCommandBoard,w=f.cap('KeyW');
  f.win.emit('keydown',{code:'KeyW',target:f.canvas});
  g.changeLoadout('play.up',{removed:true});
  assert.equal(w.hidden,true);
  f.win.emit('keydown',{code:'KeyW',target:f.canvas});
  f.panel.emit('pointerdown',{target:w,pointerId:1});f.win.emit('pointerup',{pointerId:1});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['up',false]]);
  f.board.openFull();assert.equal(w.hidden,true);
  g.changeLoadout('keyboard',{removed:true});assert.equal(f.panel.hidden,true);
  f.board.toggleKeys();
  assert.equal(f.root.querySelectorAll('.command-board').length,1);
  assert.equal(f.root.querySelector('.cb-layout-editor').dataset.selected,'keyboard');
  f.win.emit('keydown',{code:'F10',target:f.canvas});bumperBack(f);
  assert.equal(g.loadoutVisible('keyboard'),true);
  g.changeLoadout('play.up',{removed:false});assert.equal(f.cap('KeyW'),w);
  f.win.emit('keydown',{code:'KeyW',target:f.canvas});f.win.emit('keyup',{code:'KeyW',target:f.canvas});
  assert.equal(f.keys.length,4);
});

test('standalone touch fallback uses the full keyboard geometry and releases physical game keys',()=>{
  const f=fixture(largeLayout()),host=f.doc.createElement('main'),events=[];
  runInNewContext(readFileSync(new URL('../plate/plate-touch.js',import.meta.url),'utf8'),{window:f.win,AbortController});
  f.win.KeyboardEvent=class {constructor(type,options){this.type=type;Object.assign(this,options);}};
  f.canvas.dispatchEvent=event=>events.push([event.type,event.code,event.key]);
  const keyboard=f.win.MAXTouchDeck.keyboard(host,{getGameTarget:()=>f.canvas});
  keyboard.open();
  const panel=host.querySelector('.command-board');
  const profiles=root=>root.querySelectorAll('.cb-key').map(key=>[
    key.dataset.code,key.style['--cb-x'],key.style['--cb-width'],key.querySelector('kbd').textContent,
    key.querySelector('.wire-cap')?.className,key.dataset.profile
  ]);
  assert.deepEqual(profiles(panel),profiles(f.panel));
  assert.equal(panel.querySelectorAll('button').length,panel.querySelectorAll('.cb-key').length);
  const enter=panel.querySelector('button[data-code="Enter"]');
  panel.emit('pointerdown',{target:enter,pointerId:2});
  panel.emit('pointerup',{target:enter,pointerId:2});
  assert.deepEqual(events,[['keydown','Enter','Enter'],['keyup','Enter','Enter']]);
  assert.equal(panel.querySelector('button[data-code="Escape"]'),null);
  assert.equal(keyboard.visible,true);
  panel.emit('click',{target:panel.querySelector('button[data-code="Backspace"]')});
  assert.equal(keyboard.visible,true);
  keyboard.close();assert.equal(keyboard.visible,false);
  keyboard.destroy();
});

test('typing into a field reuses the play grid, emits one edit, and restores the prior input owner',()=>{
  const f=fixture(),field=f.doc.createElement('textarea'),caps=f.root.querySelectorAll('.cb-key');
  f.win.navigator={};
  f.win.InputEvent=class {constructor(type,options){this.type=type;Object.assign(this,options);}};
  const events=[];
  Object.assign(field,{value:'',selectionStart:0,selectionEnd:0,maxLength:-1,getClientRects:()=>[{}],
    dispatchEvent:event=>{events.push(event.type);return true;},
    setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);this.selectionStart=this.selectionEnd=start+text.length;}});
  runInNewContext(readFileSync(new URL('../plate/plate-touch.js',import.meta.url),'utf8'),{window:f.win,AbortController});
  f.root.append(field);field.focus();assert.equal(f.board.openField(field),true);
  const key=f.cap('KeyA');
  const grid=f.panel.querySelector('.cb-grid');
  grid.emit('pointerdown',{target:key,pointerId:3});
  grid.emit('pointerup',{target:key,pointerId:3});grid.emit('click',{target:key,detail:1});
  assert.equal(field.value,'a');assert.deepEqual(events,['beforeinput','input']);assert.deepEqual(f.keys,[]);
  assert.equal(field.getAttribute('inputmode'),'none');f.board.back();assert.equal(field.getAttribute('inputmode'),null);
  for(const [index,cap] of f.root.querySelectorAll('.cb-key').entries())assert.equal(cap,caps[index]);
  f.win.emit('keydown',{code:'KeyA',target:f.canvas});f.win.emit('keyup',{code:'KeyA',target:f.canvas});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['left',true],['left',false]]);
});

function fieldFixture(useSegments=true,extended=false){
  const f=fixture(extended?largeLayout():new Map()),{win,doc,root,board,panel}=f,grid=panel.querySelector('.cb-grid');
  const timers=new Map();
  Object.assign(win,{navigator:{},Intl:useSegments?Intl:{},
    InputEvent:class {constructor(type,options){this.type=type;Object.assign(this,options);}},
    setTimeout(fn,delay){const token=Symbol();timers.set(token,{fn,delay});return token;},
    clearTimeout:token=>timers.delete(token)});
  doc.querySelectorAll=selector=>root.querySelectorAll(selector);
  grid.contains=node=>node.closest('.cb-grid')===grid;
  // The editor aborts its DOM listeners when replaced or dismissed.
  for(const node of [doc,win,grid]){
    const listen=node.addEventListener.bind(node);
    node.addEventListener=(type,fn,options)=>listen(type,event=>{if(!options?.signal?.aborted)fn(event);});
  }
  runInNewContext(readFileSync(new URL('../plate/plate-touch.js',import.meta.url),'utf8'),{window:win,AbortController});
  function field(value){
    const el=doc.createElement('textarea');
    Object.assign(el,{value,maxLength:-1,events:[],getClientRects:()=>el.parentElement?[{}]:[],
      dispatchEvent(event){this.events.push(event.type);this.emit(event.type);return true;},
      setSelectionRange(start,end,direction='none'){Object.assign(this,{selectionStart:start,selectionEnd:end,selectionDirection:direction});},
      setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);this.setSelectionRange(start+text.length,start+text.length);},
      focus(){if(doc.activeElement!==this){doc.activeElement=this;doc.emit('focusin',{target:this});}}});
    Object.defineProperty(el,'isConnected',{get:()=>!!el.parentElement});
    el.setSelectionRange(value.length,value.length);
    root.append(el);return el;
  }
  function press(code,pointerId=1){
    const target=f.cap(code);
    grid.emit('pointerdown',{target,pointerId});
  }
  function release(pointerId=1){grid.emit('pointerup',{pointerId});}
  function tap(code){press(code,2);release(2);}
  function tick(ms=440){for(const [id,t] of [...timers])if(t.delay===ms&&timers.delete(id))t.fn();}
  board.openPage({id:'nested',title:'Nested',items:[]});
  return {...f,field,press,release,tap,tick};
}

test('Position controls returns the field Caps Lock indicator to the same grid',()=>{
  const f=fieldFixture(true,true),field=f.field(''),grid=f.panel.querySelector('.cb-grid');
  const key=(code,altKey=false)=>{
    f.win.emit('keydown',{code,altKey,target:f.doc.activeElement});
    f.win.emit('keyup',{code,target:f.doc.activeElement});
  };
  const pressed=()=>f.cap('CapsLock').getAttribute('aria-pressed');
  f.board.openField(field);
  f.tap('CapsLock');assert.equal(pressed(),'true');
  key('F2',true);
  assert.equal(f.panel.dataset.view,'edit');assert.equal(pressed(),null);
  key('F2');key('F1');bumperBack(f);
  assert.equal(f.board.editingField,field);assert.equal(f.panel.querySelector('.cb-grid'),grid);
  const returned=pressed();
  f.tap('KeyM');assert.equal(field.value,'M');
  assert.equal(returned,'true');
  f.board.back();assert.equal(pressed(),null);
});

test('Position controls borrows the grid without inheriting or reviving field contacts',()=>{
  const f=fieldFixture(true,true),field=f.field(''),grid=f.panel.querySelector('.cb-grid');
  const down=()=>grid.querySelectorAll('[data-down]').map(key=>key.dataset.code).sort();
  f.board.openField(field);
  f.press('ShiftRight',9);f.press('KeyK',10);
  assert.equal(field.value,'K');assert.deepEqual(down(),['KeyK','ShiftLeft','ShiftRight']);
  f.board.openLayout();
  const borrowed=down();
  f.release(10);
  f.board.back();
  assert.equal(f.board.editingField,field);
  const returned=down(),shift=f.cap('ShiftLeft').getAttribute('aria-pressed');
  f.tap('KeyJ');f.release(9);f.tap('KeyI');
  assert.equal(field.value,'KJi');assert.deepEqual(down(),[]);
  assert.deepEqual({borrowed,returned,shift},{borrowed:[],returned:['ShiftLeft','ShiftRight'],shift:'true'});
  f.board.back();assert.deepEqual(f.keys,[]);
});

test('field editing respects a native selection and erases whole characters without directional caps',()=>{
  for(const useSegments of [true,false]){
    const f=fieldFixture(useSegments,true),el=f.field('q\n🚀x');
    f.board.openField(el);
    for(const code of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']){
      assert.equal(f.cap(code),null);
      f.win.emit('keydown',{code,target:el,preventDefault:assert.fail});
    }
    el.setSelectionRange(4,4);f.tap('Backspace');assert.equal(el.value,'q\nx');
    el.value='ab\n🚀x';el.setSelectionRange(1,5,'backward');
    f.tap('KeyW');assert.equal(el.value,'awx');
    el.value='\nword';el.setSelectionRange(1,1);f.tap('Backspace');assert.equal(el.value,'word');
    if(useSegments){
      el.value='e\u0301x\nab';el.setSelectionRange(2,2);f.tap('Backspace');assert.equal(el.value,'x\nab');
    }
    assert.deepEqual(f.keys,[]);
  }
});

test('field editing leaves empty delete ranges silent and allows shortening an oversized draft',()=>{
  const f=fieldFixture(true,true),el=f.field('abcd');f.board.openField(el);
  assert.equal(f.cap('Delete'),null);
  f.win.emit('keydown',{code:'Delete',target:el,preventDefault:assert.fail});
  el.setSelectionRange(0,0);f.tap('Backspace');assert.deepEqual(el.events,[]);
  el.maxLength=2;el.setSelectionRange(0,1);f.tap('Backspace');assert.equal(el.value,'bcd');
  assert.deepEqual(el.events,['beforeinput','input']);
});

test('field editing stops repeat on Tab and returns to the focused field in the nested page',()=>{
  const f=fieldFixture(true,true),a=f.field('abc'),b=f.field('XYZ');
  f.board.openField(a);f.press('Backspace');f.tap('Tab');f.tick();f.release();
  assert.equal(a.value,'ab');assert.equal(b.value,'XYZ');assert.ok(f.board.editingField===b);
  f.board.back();assert.equal(f.board.pageId,'nested');assert.ok(f.doc.activeElement===b);
  assert.deepEqual(f.keys,[]);
});

test('Backspace cannot dismiss an editor after its target stops accepting input',()=>{
  for(const change of [el=>el.remove(),el=>{el.readOnly=true;},el=>{el.disabled=true;}]){
    const f=fieldFixture(),el=f.field('rix');
    f.board.openField(el);change(el);f.tap('Backspace');
    assert.equal(f.panel.dataset.view,'field');
    assert.equal(el.value,'rix');assert.deepEqual(el.events,[]);assert.deepEqual(f.keys,[]);
    bumperBack(f);assert.equal(f.board.pageId,'nested');
  }
});

test('field editing stops repeat when its target disappears or loses editability',()=>{
  for(const change of [el=>el.remove(),el=>{el.readOnly=true;},el=>{el.disabled=true;}]){
    const f=fieldFixture(),el=f.field('abcd');f.board.openField(el);
    f.press('Backspace');f.tick();assert.equal(el.value,'ab');
    change(el);f.tick(65);f.release();assert.equal(el.value,'ab');
  }
});

test('field editing follows focus within a nested field group and restores each input mode',()=>{
  const f=fieldFixture(),group=f.doc.createElement('div'),a=f.field('abc'),b=f.field('XYZ');
  group.append(a,b);group.contains=node=>node.parentElement===group;
  a.setAttribute('inputmode','tel');b.setAttribute('inputmode','text');
  f.board.openPage({id:'group',title:'Group',field:group,items:[]});f.board.openField(a);
  b.focus();f.tap('KeyS');
  assert.deepEqual([a.value,b.value],['abc','XYZs']);
  assert.equal(a.getAttribute('inputmode'),'tel');assert.equal(b.getAttribute('inputmode'),'none');
  f.board.back();assert.ok(f.doc.activeElement===b);assert.equal(b.getAttribute('inputmode'),'text');
  assert.deepEqual(f.keys,[]);
});

test('field editing drops a pending change if beforeinput replaces or invalidates its target',()=>{
  for(const [change,expected] of [[(el,next)=>next.focus(),'abc'],[el=>el.remove(),'abc'],
    [el=>{el.readOnly=true;},'abc'],[el=>{el.value='replacement';},'replacement']]){
    const f=fieldFixture(),a=f.field('abc'),b=f.field('XYZ');f.board.openField(a);
    a.addEventListener('beforeinput',()=>change(a,b));f.tap('KeyW');
    assert.deepEqual(a.events,['beforeinput']);assert.equal(a.value,expected);
    assert.equal(b.value,'XYZ');assert.deepEqual(f.keys,[]);
  }
});

test('field editing follows activeElement when a WebView focus transfer omits focusin',()=>{
  for(const when of ['beforeinput','repeat','between presses']){
    const f=fieldFixture(),a=f.field('abc'),b=f.field('XYZ');
    f.board.openField(a);
    const transfer=()=>{f.doc.activeElement=b;};
    if(when==='beforeinput'){
      a.addEventListener('beforeinput',transfer);
      f.tap('KeyW');
      assert.deepEqual(a.events,['beforeinput']);
    }else if(when==='repeat'){
      f.press('Backspace');transfer();f.tick();f.release();
      assert.deepEqual(a.events,['beforeinput','input']);
    }else transfer();
    assert.equal(b.value,'XYZ');
    f.tap('KeyS');
    assert.deepEqual([a.value,b.value],[when==='repeat'?'ab':'abc','XYZs']);
    assert.ok(f.board.editingField===b);
    f.board.back();
    assert.ok(f.doc.activeElement===b);
    assert.equal(a.getAttribute('inputmode'),null);
    assert.equal(b.getAttribute('inputmode'),null);
    assert.deepEqual(f.keys,[]);
  }
});

test('field editing replaces the active editor without making it its own return page',()=>{
  const f=fieldFixture(),a=f.field('abc'),b=f.field('XYZ');
  f.board.openField(a);f.board.openField(b);f.tap('KeyW');f.board.back();
  assert.deepEqual([a.value,b.value],['abc','XYZw']);
  assert.equal(f.panel.dataset.view,'page');assert.equal(f.board.pageId,'nested');
  assert.ok(f.board.editingField===null);assert.ok(f.doc.activeElement===b);
  assert.equal(a.getAttribute('inputmode'),null);assert.equal(b.getAttribute('inputmode'),null);
});

test('field editing leaves search unchanged when Backspace has nothing to delete',()=>{
  const f=fixture();f.board.openSearch();
  const query=f.doc.activeElement;
  Object.assign(query,{selectionStart:0,selectionEnd:0,setRangeText(){assert.fail('No text precedes the cursor');}});
  for(const value of ['','東🚀']){
    query.value=value;query.emit('input');tapKey(f,f.cap('Backspace'));
    assert.equal(query.value,value);
  }
  assert.deepEqual(f.keys,[]);
});

test('Q-Star command search restores the launcher query and its backward selection',()=>{
  const f=fixture(new Map(),undefined,[{id:'pickup',label:'Q-Star',run:()=>f.board.openPage({
    id:'qstar-group',title:'Group',items:[{id:'invite',label:'Invite nearby peer',run:assert.fail}]
  })}]);
  f.board.openSearch();
  const field=f.doc.activeElement;
  field.setSelectionRange=function(start,end,direction){Object.assign(this,{selectionStart:start,selectionEnd:end,selectionDirection:direction});};
  field.value='q-star';field.emit('input');field.setSelectionRange(1,4,'backward');
  f.win.emit('keydown',{code:'Enter',target:field});tapKey(f,f.command('app.pickup'));
  tapKey(f,f.command('board.search'));field.value='invite';field.emit('input');field.setSelectionRange(0,2,'forward');
  f.board.back();assert.equal(f.board.pageId,'qstar-group');f.board.back();
  assert.equal(f.panel.dataset.view,'search');assert.ok(f.doc.activeElement===field);
  assert.deepEqual([field.value,field.selectionStart,field.selectionEnd,field.selectionDirection],['q-star',1,4,'backward']);
  assert.deepEqual(f.keys,[]);
});

test('Q-Star command search resumes the covered page once on Back or a result',()=>{
  for(const match of [true,false]){
    const f=fixture();let resumed=0;
    f.board.openPage({id:'qstar-group',title:'Group',items:[{id:'archive',label:'History',run:assert.fail}],
      onResume(){assert.equal(f.board.pageId,'qstar-group');resumed++;}});
    tapKey(f,f.command('board.search'));assert.equal(resumed,0);
    if(match){
      const field=f.doc.activeElement;field.value='History';field.emit('input');
      f.win.emit('keydown',{code:'Enter',target:field});tapKey(f,f.command('page.qstar-group.archive'));
    }else f.board.back();
    assert.equal(resumed,1);assert.deepEqual(f.keys,[]);
  }
});

// Use the menu's actual DOM, command dispatcher and HUD clock. A live
// countdown must not open a new page on every animation frame.
function ticketBoard(kind,modal=false){
  const f=fixture(),panelBody=f.doc.createElement('div'),title=f.doc.createElement('h2');
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const section=(a,b)=>ui.slice(ui.indexOf(a),ui.indexOf(b,ui.indexOf(a)+1));
  const ticket={id:4,number:1,phase:'reserved',kind};
  const state={map:{worldFoundation:true},mapId:'backup-strats',mode:'play',ratRaceActive:true};
  const jungle={active:()=>true,ticket,countdown:30,status:{ticket,globs:0,banked:0,claims:0}};
  const calls=[],notices=[],toast=f.doc.createElement('span');
  toast.classList.remove=()=>{};
  const create=f.doc.createElement;
  f.doc.createElement=tag=>{
    const n=create(tag);n.click=()=>n.emit('click');return n;
  };
  panelBody.contains=node=>panelBody.querySelectorAll('button').includes(node);
  const env={panelBody,document:f.doc,touchDeck:modal?null:f.board,panel:{open:modal},
    game:{getState:()=>state},world:{jungle},hubId:state.mapId,currentDialog:'jungle-tickets',
    openWorld:()=>calls.push('world'),closeDialog:()=>calls.push('play'),$:id=>id==='toast'?toast:title,
    integrated:!modal,commandBoard:!modal,statusVisible:true,toast:text=>{notices.push(text);toast.textContent=text;}};
  const tick=runInNewContext([
    section('const tex =','function makeSelect('),section('const labelOf =','function focusDialogCommand('),
    section('function showDialogKeys(', 'let drivingSession='),section('function canBookJungle(', 'function openLinkPlates('),
    section("let announcedStart='',offeredStart=null;",'function updateRaceLine('),
    `buildJungleTickets((id,name,...nodes)=>{
       panelBody.replaceChildren(...nodes);$('panel-title').textContent=name;
       if(commandBoard)showDialogKeys(id,name);
     });
     state=>{`,section('  const ticket=ticketStatus(state);','  updateRaceLine(state,'),'}'
  ].join('\n'),env);
  return {...f,calls,env,notices,jungle,ticket,state,tick:()=>tick(state),panelBody,
    description:()=>f.panel.getAttribute('aria-description')};
}

test('the active ticket description changes once a second without canceling a held Back key',()=>{
  const f=ticketBoard('spectator'),target=f.cap('KeyL');
  assert.match(f.description(),/Peaks · Spectator · Go in 30 s$/);
  let descriptions=0;
  const write=f.panel.setAttribute.bind(f.panel);
  f.panel.setAttribute=(name,value)=>{if(name==='aria-description')descriptions++;write(name,value);};
  f.panel.emit('pointerdown',{target,pointerId:9});
  for(let i=0;i<120;i++)f.tick();
  assert.equal(descriptions,0);
  f.jungle.countdown=29;f.tick();f.tick();
  assert.equal(descriptions,1);
  assert.match(f.description(),/Peaks · Spectator · Go in 29 s$/);
  f.doc.hit=target;f.win.emit('pointerup',{pointerId:9});
  assert.deepEqual(f.calls,['play']);
  assert.equal(f.notices.length,2);
});

test('an open ticket page drops expired time on a missed start, successful start and Peaks admission',()=>{
  for(const event of ['forfeit','racing','spectator','advance']){
    const peaks=['spectator','advance'].includes(event);
    const f=ticketBoard(peaks?event:'race');
    f.env.statusVisible=false;f.jungle.countdown=1;f.tick();
    assert.match(f.description(),/Go in 1 s$/);
    f.jungle.countdown=null;f.ticket.phase=peaks?'admitted':event;
    if(peaks){f.state.mapId='rat-002';f.state.map={};f.jungle.watching=event==='spectator';}
    f.tick();f.tick();
    assert.doesNotMatch(f.description(),/Go in /);
    assert.deepEqual(f.notices,[]);
    if(event==='forfeit'){
      assert.match(f.description(),/Ticket forfeited$/);
      assert.match(f.cap('KeyU').getAttribute('aria-label'),/Free ticket/);
    }else{
      assert.equal(f.cap('KeyU').dataset.command,undefined);
      if(event==='racing')assert.match(f.description(),/Level One · Racing$/);
      if(event==='spectator')assert.match(f.description(),/Level Two · Spectator$/);
    }
  }
});

test('ticket refresh preserves modal focus and leaves other keyboard pages alone',()=>{
  const f=ticketBoard('race',true),selector='[data-ticket-key="KeyP"]';
  const active=f.panelBody.querySelector(selector);active.focus();
  f.jungle.countdown=1;f.tick();
  assert.equal(f.doc.activeElement,active);
  assert.match(f.panelBody.querySelector('.ticket-clock').textContent,/1 s$/);
  f.jungle.countdown=null;f.ticket.phase='forfeit';f.tick();
  assert.equal(f.doc.activeElement,f.panelBody.querySelector(selector));
  assert.notEqual(f.doc.activeElement,active);
  const g=ticketBoard('race');
  g.board.openPage({id:'other',title:'Other',description:'Unrelated',items:[]});
  g.jungle.countdown=1;g.tick();
  assert.equal(g.description(),'Unrelated');
  assert.equal(g.board.pageId,'other');
});

test('Q-Star command refresh keeps only a continuous press on the same live target',()=>{
  for(const change of ['stable','moved','new owner','retargeted','canceled']){
    const f=fixture(),calls=[];
    const show=(owner,id,targetId='first')=>f.board.openPage({id:'qstar-task',title:'Task',refreshKey:owner,
      items:[{id,targetId,label:id,run:()=>calls.push(id)}]});
    show('offer-1','accept');
    const target=f.command('accept');f.panel.emit('pointerdown',{target,pointerId:7});
    show(change==='new owner'?'offer-2':'offer-1',change==='moved'?'decline':'accept',change==='retargeted'?'other':'first');
    if(change==='moved')show('offer-1','accept');
    if(change==='canceled')f.win.emit('pointercancel',{pointerId:7});
    f.doc.hit=target;f.win.emit('pointerup',{pointerId:7});f.win.emit('pointerup',{pointerId:7});
    assert.deepEqual(calls,change==='stable'?['accept']:[]);assert.deepEqual(f.keys,[]);
  }
});

test('Q-Star command bound to Enter waits for a separate action after submitting a query',()=>{
  for(const type of ['pointerdown','click']){
    const f=fieldFixture(true,true),grid=f.panel.querySelector('.cb-grid'),field=f.field('parcel');
    let submissions=0,invites=0;
    const page={id:'qstar-group',title:'Group',items:[{id:'invite',label:'Invite',code:'Enter',run:()=>invites++}]};
    f.board.openField(field,assert.fail,()=>{submissions++;f.board.openPage(page);});
    const target=f.cap('Enter');let stopped=false;
    const event={target,pointerId:3,detail:0,stopPropagation(){stopped=true;}};
    grid.emit(type,event);
    if(!stopped)f.panel.emit(type,event);
    if(type==='pointerdown'){f.doc.hit=target;f.win.emit('pointerup',event);}
    assert.equal(submissions,1);assert.equal(invites,0);assert.ok(f.command('invite')===target);
    tapKey(f,target);assert.equal(invites,1);assert.deepEqual(f.keys,[]);
  }
});

test('the contact that opens the second view stays held through the automatic input-context switch',()=>{
  const f=fixture(new Map(),(id,down)=>{
    if(id==='up' && down){
      f.win.ObservationMap.mode='second';
      f.context({inputContext:'courtyard'});
    }
  });
  f.win.ObservationMap={mode:'cinematic'};f.context({inputContext:'free-camera'});
  f.board.openFull();
  f.panel.emit('pointerdown',{pointerId:7,target:f.cap('KeyW')});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true]]);
  f.win.emit('pointerup',{pointerId:7});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['up',false]]);
});

test('editing an inactive equipped Spicy loadout and a Hollow Soul retry leaves live play and other layouts untouched',()=>{
  const f=fixture();
  f.win.ObservationMap={mode:'cinematic'};
  f.board.openLayout();
  const editor=f.root.querySelector('.cb-layout-editor');
  const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  function cycle(key,attr,id){
    for(let n=0;n<80&&editor.dataset[attr]!==id;n++)hit(key);
    assert.equal(editor.dataset[attr],id);
  }
  cycle('F2','loadout','course-side-spicy-multimode.projection');
  cycle('F4','selected','play.shoot');hit('F6');hit('F8');
  cycle('F2','loadout','retry');cycle('F4','selected','play.use');hit('F9');
  const data=JSON.parse(f.memory.get('max.command-board.v1')).hud.portrait;
  const shot=data['course-side-spicy-multimode.projection']['play.shoot'];
  assert.ok(shot.w>0 && shot.h>0);
  assert.deepEqual(data.retry['play.use'],{visible:true});
  assert.equal(data['arcade.cinematic'],undefined);assert.equal(f.keys.length,0);
});

test('editor moves the attached pair offscreen per loadout and keeps detached keyboard positions',()=>{
  const memory=new Map(),f=fixture(memory),g=f.win.MAXCommandBoard;
  const active='arcade.second',inactive='arcade.projection';
  f.root.clientWidth=f.win.innerWidth;f.root.clientHeight=f.win.innerHeight;
  f.win.MAXBumper={
    keyboardBelow:false,box:()=>({x:.4,y:.6,w:.2,h:.1}),dock:()=>null,sync(){}
  };
  g.changeLoadout('keyboard',{x:.2,y:.3,w:.8,h:.4});
  g.changeLoadout('play.up',{dx:.17});
  const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  const read=()=>JSON.parse(memory.get('max.command-board.v1')).hud.portrait;
  const keyboard=()=>f.root.querySelector('.cb-layout-keyboard');
  const y=()=>Number.parseFloat(keyboard().style['--hud-y'])/100;
  const move=(dx,dy)=>{
    const node=keyboard();
    node.emit('pointerdown',{pointerId:8,clientX:10,clientY:10});
    node.emit('pointermove',{pointerId:8,clientX:10+dx*f.win.innerWidth,clientY:10+dy*f.win.innerHeight});
    node.emit('pointerup',{pointerId:8});
  };
  f.board.openLayout(undefined,'keyboard');
  assert.ok(Math.abs(y()-.35)<1e-9);
  move(-2,-2);
  assert.deepEqual(read()[active].bumper,{x:-1.6,y:-1.4});
  assert.deepEqual(read()[active].keyboard,{x:.2,y:.3,w:.8,h:.4});
  assert.deepEqual(read()[active]['play.up'],{dx:.17});
  hit('F2');
  assert.equal(f.root.querySelector('.cb-layout-editor').dataset.loadout,inactive);
  f.win.MAXBumper.keyboardBelow=true;
  hit('ArrowDown');
  assert.deepEqual(read()[inactive].bumper,{y:.605});
  const boardHeight=Number.parseFloat(keyboard().style['--hud-h'])/100;
  assert.ok(Math.abs(y()-(.605+(.1+boardHeight)/2))<1e-9);
  move(2,2);
  const stage=f.root.querySelector('.cb-layout-stage');
  stage.emit('pointerdown',{clientX:.5*f.win.innerWidth,clientY:.5*f.win.innerHeight});
  assert.ok(Math.abs(y()-.5)<1e-9);
  assert.deepEqual(read()[active].bumper,{x:-1.6,y:-1.4});
  bumperBack(f);
  f.board.openLayout(undefined,'keyboard');
  assert.ok(Math.abs(y()-(-1.4+(.1+.4)/2))<1e-9);
  bumperBack(f);
  g.changeLoadout('bumper',{removed:true});
  f.board.openLayout(undefined,'keyboard');
  assert.equal(y(),.3);
  move(2,2);
  assert.deepEqual(read()[active].keyboard,{x:2.2,y:2.3,w:.8,h:.4});
  assert.deepEqual(read()[active].bumper,{x:-1.6,y:-1.4,removed:true});
});

for(const mode of ['move','resize'])test('Done saves the widget '+mode+' before pointer release',()=>{
  const f=fixture();
  f.board.openLayout(undefined,'play.up');
  const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  hit('F12');
  const widget=f.root.querySelector('.cb-widget');
  const target=mode==='resize'?widget.querySelector('.cb-widget-grip'):widget;
  const original=f.win.MAXCommandBoard.loadoutBox('widget-1');
  widget.emit('pointerdown',{target,pointerId:5,clientX:10,clientY:30});
  widget.emit('pointermove',{pointerId:5,clientX:70,clientY:62});
  const preview=f.win.MAXCommandBoard.loadoutBox('widget-1');
  assert.ok(mode==='resize'?preview.w>original.w:preview.x>original.x);
  bumperBack(f);
  // The old pointer target can disappear before its release arrives.
  const reopened=fixture(f.memory).win.MAXCommandBoard.loadoutBox('widget-1');
  for(const axis of ['x','y','w','h'])assert.equal(reopened[axis],preview[axis],axis);
  const saved=f.memory.get('max.command-board.v1');
  widget.emit('pointermove',{pointerId:5,clientX:90,clientY:150});
  widget.emit('pointerup',{pointerId:5});
  assert.equal(f.memory.get('max.command-board.v1'),saved);
  assert.deepEqual(f.root.querySelectorAll('.cb-widget-face').map(k=>k.dataset.code),['KeyW']);
});

for(const source of ['physical','touch','assistive'])test(source+' keyboard controls edit widgets without a separate toolbar',()=>{
  const f=fixture();
  f.board.openLayout(undefined,'play.up');
  const editor=f.root.querySelector('.cb-layout-editor');
  assert.deepEqual(editor.children.map(child=>child.className),['cb-layout-stage','cb-layout-readout']);
  const hit=code=>{
    const cap=f.command('edit.'+code),target=cap.querySelector('.cb-key-name'),host=cap.closest('.cb-layout-keyboard');
    assert.ok(host&&!cap.hidden&&!cap.disabled&&!cap.hasAttribute('data-concealed'),code);
    if(source==='physical'){
      f.win.emit('keydown',{code,target:f.canvas});f.win.emit('keyup',{code,target:f.canvas});
    }else if(source==='touch'){
      host.emit('pointerdown',{pointerId:9,pointerType:'touch',target});
      host.emit('pointerup',{pointerId:9,pointerType:'touch',target});
      host.emit('click',{pointerType:'touch',target,detail:1});
    }else{
      cap.focus();host.emit('click',{target:cap,detail:0});
      if(code!=='Enter')assert.equal(f.doc.activeElement,cap);
    }
  };
  hit('F1');assert.equal(editor.dataset.loadout,'arcade.cinematic');
  hit('F2');assert.equal(editor.dataset.loadout,'arcade.second');
  hit('F4');assert.equal(editor.dataset.selected,'play.left');
  hit('F3');assert.equal(editor.dataset.selected,'play.up');
  hit('F12');assert.equal(editor.dataset.selected,'widget-1');
  for(let n=0;n<5;n++)hit('F4');
  assert.equal(editor.dataset.selected,'play.left');
  assert.equal(caption(f.command('edit.Insert')),'Add key to Widget 1');
  hit('Insert');assert.equal(caption(f.command('edit.Insert')),'Remove key from Widget 1');
  hit('Insert');hit('Insert');
  hit('F12');assert.equal(editor.dataset.selected,'widget-2');
  hit('Delete');if(source==='physical')bumperBack(f);else hit('Enter');
  assert.equal(f.root.querySelector('.cb-layout-editor'),null);
  assert.equal(f.root.querySelectorAll('.cb-widget').length,1);
  assert.deepEqual(f.root.querySelectorAll('.cb-widget-face').map(k=>k.dataset.command),['play.up','play.left']);
  assert.deepEqual(f.keys,[]);
});

test('Insert follows the highlighted widget after switching back to a loadout with multiple widgets',()=>{
  const f=fixture();
  const hit=(code,altKey=false)=>{
    for(const type of ['keydown','keyup'])f.win.emit(type,{code,altKey,target:f.canvas});
  };
  const select=code=>{
    const cap=f.cap(code);
    cap.closest('.cb-layout-keyboard').emit('click',{target:cap,detail:0});
  };
  hit('F2',true);
  const editor=f.root.querySelector('.cb-layout-editor');
  hit('F12');select('KeyD');hit('F12');
  assert.equal(editor.dataset.selected,'widget-2');
  hit('F1');select('KeyW');hit('F12');
  hit('F2');
  assert.equal(editor.dataset.loadout,'arcade.second');
  assert.equal(editor.dataset.selected,'widget-1');
  select('KeyS');
  assert.equal(caption(f.command('edit.Insert')),'Add key to Widget 1');
  hit('Insert');bumperBack(f);
  for(const board of [f,fixture(f.memory)]){
    const groups=board.root.querySelectorAll('.cb-widget');
    assert.deepEqual(groups.map(group=>group.children.map(key=>key.dataset.code)),[['KeyW','KeyS'],['KeyD']]);
    const key=groups[0].children[1];
    board.root.querySelector('.cb-widgets').emit('pointerdown',{target:key,pointerId:66});
    assert.ok(key.hasAttribute('data-held'));
    board.win.emit('pointerup',{pointerId:66});
    assert.ok(!key.hasAttribute('data-held'));
    assert.deepEqual(board.keys,[['down',true,'pointer:66'],['down',false,'pointer:66']]);
  }
  const saved=JSON.parse(f.memory.get('max.command-board.v1')).hud.portrait;
  assert.deepEqual(saved['arcade.cinematic']['widget-1'].keys,['play.up']);
  assert.deepEqual(saved['arcade.second']['widget-2'].keys,['play.right']);
});

test('the nested Control layout page stays open until Done returns to Key bindings',()=>{
  const f=fixture();
  const hit=code=>{
    for(const type of ['keydown','keyup'])f.win.emit(type,{code,target:f.canvas});
  };
  const id='plate-instruments';
  let paints=0;
  const render=()=>{
    paints++;
    f.board.openPage({id,title:'Key bindings',items:[{id:'layout',label:'Control layout',run(){
      f.board.openLayout(render);
      // A dialog control refreshes its commands only while its page is still showing.
      if(f.board.pageId===id)render();
    }}]});
  };
  render();
  hit(f.command('layout').dataset.code);
  assert.equal(f.board.pageId,null);
  assert.equal(f.board.locateCommand(id,'layout'),false);
  assert.equal(paints,1);
  assert.equal(f.panel.dataset.view,'edit');
  assert.equal(f.root.querySelectorAll('.command-board').length,1);
  assert.equal(f.board.blocking,true);
  hit('F12');
  bumperBack(f);
  assert.equal(f.board.pageId,id);
  assert.equal(paints,2);
  assert.equal(f.root.querySelector('.cb-layout-editor'),null);
  f.board.close();
  assert.deepEqual(f.root.querySelectorAll('.cb-widget-face').map(k=>k.dataset.code),['KeyW']);
  assert.deepEqual(f.keys,[]);
});

test('releasing W and Alt in the layout editor clears depressed keys on the board and widget',()=>{
  const f=fixture();
  f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.up']});
  const key=(type,code,altKey=false)=>f.win.emit(type,{code,altKey,target:f.canvas});
  const widget=()=>f.root.querySelector('.cb-widget-face');
  key('keydown','KeyW');
  assert.ok(widget().hasAttribute('data-physical'));
  assert.ok(widget().hasAttribute('data-held'));
  key('keydown','AltLeft',true);
  key('keydown','F2',true);
  key('keyup','F2',true);
  key('keyup','AltLeft');
  key('keyup','KeyW');
  assert.equal(f.panel.dataset.view,'edit');
  assert.deepEqual(f.panel.querySelectorAll('[data-physical]').map(el=>el.dataset.code),[]);
  bumperBack(f);
  assert.equal(widget().hasAttribute('data-physical'),false);
  assert.equal(widget().hasAttribute('data-held'),false);
  assert.deepEqual(f.keys,[['up',true,'key:KeyW'],['up',false,'key:KeyW']]);
  key('keydown','KeyW');
  assert.ok(widget().hasAttribute('data-physical'));
  key('keyup','KeyW');
  assert.equal(widget().hasAttribute('data-physical'),false);
  assert.equal(f.keys.length,4);
});

test('rotation during editing ends the old drag and resolves widget membership in the new orientation',()=>{
  const f=fixture();
  f.board.openLayout(undefined,'play.up');
  const editor=f.root.querySelector('.cb-layout-editor');
  const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  const rotate=()=>{
    [f.win.innerWidth,f.win.innerHeight]=[f.win.innerHeight,f.win.innerWidth];
    f.root.clientWidth=f.win.innerWidth;f.root.clientHeight=f.win.innerHeight;
    f.win.emit('resize');
  };
  const saved=()=>JSON.parse(f.memory.get('max.command-board.v1')).hud;
  hit('F12');
  const old=f.root.querySelector('.cb-widget');
  old.emit('pointerdown',{pointerId:8,clientX:60,clientY:60});
  old.emit('pointermove',{pointerId:8,clientX:70,clientY:70});
  rotate();
  assert.equal(editor.dataset.selected,'keyboard');
  assert.equal(f.root.querySelector('.cb-widget'),null);
  assert.ok(saved().portrait['arcade.second']['widget-1'].x>.5);
  old.emit('pointermove',{pointerId:8,clientX:200,clientY:200});
  hit('F11');
  rotate();hit('F3');
  assert.equal(editor.dataset.selected,'widget-1');
  hit('F11');
  for(let n=0;n<5;n++)hit('F4');
  assert.equal(editor.dataset.selected,'play.left');
  rotate();hit('Insert');
  assert.equal(saved().landscape['arcade.second']['widget-1'],undefined);
  rotate();hit('Insert');
  assert.deepEqual(saved().portrait['arcade.second']['widget-1'].keys,['play.up','play.left']);
});

test('Control layout edits the active shared key after a swap, a loadout switch and a nested return',()=>{
  for(const swap of [false,true]){
    const memory=new Map(),create=()=>fixture(memory,undefined,[],undefined,['warp','recall']);
    const f=create(),hit=code=>{
      for(const type of ['keydown','keyup'])f.win.emit(type,{code,target:f.canvas});
    };
    f.context({keys:['up','warp']});
    if(swap){f.board.openRemap();hit('KeyT');hit('KeyW');}
    const code=swap?'KeyW':'KeyT',up=swap?'KeyT':'KeyW';
    f.context({keys:['up','recall']});
    f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.up']});
    f.win.MAXCommandBoard.changeLoadout('widget-2',{keys:['play.right']});
    const key=f.cap(code);
    assert.equal(key.dataset.command,'play.recall');
    const nested=()=>f.board.openPage({id:'instruments',title:'Key bindings',items:[]});
    if(swap)nested();
    f.board.openLayout(swap?nested:undefined,'widget-1');
    const editor=f.root.querySelector('.cb-layout-editor');
    hit('F1');hit('F2');
    editor.querySelector('[data-id="widget-1"]').emit('click');
    key.closest('.cb-layout-keyboard').emit('click',{target:key});
    assert.equal(editor.dataset.selected,'play.recall');
    assert.equal(caption(f.command('edit.Insert')),'Add key to Widget 1');
    hit('Insert');bumperBack(f);
    if(swap){assert.equal(f.board.pageId,'instruments');f.board.close();}
    const saved=JSON.parse(memory.get('max.command-board.v1')).hud.portrait['arcade.second'];
    assert.deepEqual(saved['widget-1'].keys,['play.up','play.recall']);
    assert.deepEqual(saved['widget-2'].keys,['play.right']);
    for(const replay of [f,create()]){
      const codes=()=>replay.root.querySelectorAll('.cb-widget-face').map(k=>k.dataset.code);
      replay.context({keys:['up','recall']});
      assert.deepEqual(codes(),[up,code]);
      assert.equal(replay.panel.querySelector('[data-code="'+code+'"]').dataset.command,'play.recall');
      replay.context({keys:['up','warp']});
      assert.deepEqual(codes(),[up]);
    }
  }
});

test('Control layout previews the live owner of a shared crop regardless of saved member order',()=>{
  for(const action of ['warp','recall']){
    const f=fixture(new Map(),undefined,[],undefined,['warp','recall']);
    f.context({keys:['up',action]});
    const other=action==='warp'?'recall':'warp';
    f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.'+other,'play.'+action,'play.up']});
    const before=f.root.querySelectorAll('.cb-widget-face').map(k=>k.style['--cell-x']);
    f.board.openLayout();
    const preview=f.root.querySelectorAll('.cb-widget-face');
    assert.deepEqual(preview.map(k=>k.style['--cell-x']),before);
    assert.equal(caption(preview[0]),caption(f.cap('KeyT')));
    assert.equal(f.cap('KeyT').dataset.layoutId,'play.'+action);
    assert.equal(f.root.querySelectorAll('.command-board').length,1);
  }
});

test('a temporarily unavailable command keeps its displaced slot in the saved widget crop',()=>{
  for(const [first,other] of [['warp','recall'],['recall','warp']]){
    const memory=new Map(),create=()=>fixture(memory,undefined,[],undefined,[first,other]);
    const f=create(),hit=code=>f.win.emit('keydown',{code,target:f.canvas});
    f.context({keys:['up',first]});
    f.board.openRemap();hit('KeyT');hit('KeyW');
    f.context({keys:['up',other]});
    f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.up','play.'+other]});
    const geometry=board=>{
      const [up]=board.root.querySelectorAll('.cb-widget-face');
      return [up.dataset.code,up.style['--cell-x'],up.style['--cell-w']];
    };
    const expected=geometry(f);
    assert.equal(f.cap('KeyW').dataset.command,'play.'+other);
    assert.deepEqual(expected,['KeyT','75%','25%']);
    for(const board of [f,create()]){
      for(const keys of [['up'],['up',first]]){
        board.context({keys});
        assert.equal(board.root.querySelectorAll('.cb-widget-face').length,1);
        assert.deepEqual(geometry(board),expected);
      }
    }
  }
});

test('Warp and Recall can share a remapped empty key and swap together with an occupied key',()=>{
  const memory=new Map(),create=()=>fixture(memory,undefined,[],undefined,['warp','recall']);
  const f=create(),move=(from,to)=>{
    f.board.openRemap();
    for(const code of [from,to])f.win.emit('keydown',{code,target:f.canvas});
  };
  f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.up','play.warp','play.recall']});
  for(const action of ['warp','recall']){
    f.context({keys:['up',action]});
    assert.equal(f.cap('KeyI').dataset.command,undefined);
    move('KeyT','KeyI');
  }
  function verify(shared,up){
    for(const board of [f,create()])for(const action of ['warp','recall']){
      board.context({keys:['up',action]});
      assert.equal(board.cap(shared).dataset.command,'play.'+action);
      assert.equal(board.cap(up).dataset.command,'play.up');
      const faces=board.root.querySelectorAll('.cb-widget-face');
      assert.deepEqual(faces.map(k=>k.dataset.code),[up,shared]);
      assert.equal(faces[1].dataset.command,'play.'+action);
    }
  }
  verify('KeyI','KeyW');
  move('KeyI','KeyW');verify('KeyW','KeyI');
  move('KeyW','KeyU');
  f.context({keys:['up','warp']});
  assert.equal(f.cap('KeyW').dataset.command,'play.warp');
  f.context({keys:['up','recall']});
  assert.equal(f.cap('KeyU').dataset.command,'play.recall');
});

test('bound Settings actions follow Mouse availability on the same map and survive reload',()=>{
  const memory=new Map(),id='app.page.settings.mouse',calls=[];
  let mouse=true,reads=0;
  const discover=()=>{
    reads++;
    return mouse?[{id:'page.settings.mouse',searchOnly:true,
      label:'Mouse · Settings',run:()=>calls.push('settings')}]:[];
  };
  const create=()=>fixture(memory,undefined,[],discover,['launch']);
  const f=create(),hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  f.board.openRemap();hit('KeyI');hit(f.command(id).dataset.code);
  f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.up',id]});
  const visible=(board,on)=>{
    assert.equal(board.cap('KeyI').dataset.command,on?id:undefined);
    assert.deepEqual(board.root.querySelectorAll('.cb-widget-face').map(k=>k.dataset.code),on?['KeyW','KeyI']:['KeyW']);
  };
  visible(f,true);
  const saved=memory.get('max.command-board.v1');
  mouse=false;f.context({keys:['up','launch']});
  visible(f,false);hit('KeyI');assert.deepEqual(calls,[]);
  const count=reads;
  f.board.refresh();f.board.refresh(true);
  assert.equal(reads,count);
  const reopened=create();reopened.context({keys:['up','launch']});
  visible(reopened,false);
  mouse=true;
  for(const board of [f,reopened]){
    board.context({keys:['up']});visible(board,true);
    assert.equal(caption(board.cap('KeyI')),'Mouse · Settings');
  }
  assert.equal(memory.get('max.command-board.v1'),saved);
  hit('KeyI');assert.deepEqual(calls,['settings']);
});

test('a cropped keyboard switches the shared T slot between Warp and Recall without moving adjacent keys',()=>{
  for(const commands of [['play.warp','play.recall'],['play.recall','play.warp']]){
    const f=fixture(new Map(),undefined,[],undefined,['warp','recall']);
    f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:[...commands,'play.up']});
    const faces=()=>f.root.querySelectorAll('.cb-widget-face');
    const upX=faces()[0].style['--cell-x'];
    for(const action of ['warp','recall','warp']){
      f.context({keys:['up',action]});
      const [slot,up]=faces();
      assert.equal(faces().length,2);
      assert.equal(slot.dataset.code,'KeyT');
      assert.equal(slot.dataset.command,'play.'+action);
      assert.equal(up.style['--cell-x'],upX);
      f.root.querySelector('.cb-widgets').emit('pointerdown',{target:slot,pointerId:4});
      f.win.emit('pointerup',{pointerId:4});
      assert.deepEqual(f.keys.slice(-2),[[action,true,'pointer:4'],[action,false,'pointer:4']]);
    }
  }
});

test('tapping a widget key sends movement without summoning the hidden bumper',()=>{
  const f=bumperFixture();
  f.win.MAXCommandBoard.changeLoadout('widget-1',{keys:['play.up']});
  const host=f.root.querySelector('.cb-widgets');
  const event={pointerId:1,pointerType:'touch',clientX:135,clientY:222,target:host.querySelector('kbd')};
  assert.ok(f.bar.hidden);
  f.doc.emit('pointerdown',event);host.emit('pointerdown',event);
  f.win.emit('pointerup',event);
  assert.ok(f.bar.hidden);
  assert.deepEqual(f.keys,[['up',true,'pointer:1'],['up',false,'pointer:1']]);
  f.wake(135,222,'touch');assert.ok(!f.bar.hidden);
});

test('archived key pages copy legacy bindings, switch by name and restore only the active layout',()=>{
  const memory=new Map([['max.command-board.v1',JSON.stringify({
    layouts:{'play.arcade':{'play.up':'KeyI'},'play.course':{'play.up':'KeyO'}},movementMode:'keys'
  })]]);
  let f=fixture(memory);
  const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  const list=()=>{f.board.openRemap();hit('F3');};
  const pick=label=>{
    const button=choices(f).find(cap=>caption(cap)===label);
    assert.ok(button,label);tapKey(f,button);
  };
  assert.equal(f.cap('KeyI').dataset.command,'play.up');
  hit('KeyI');
  list();
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['up',false]]);
  const name=f.root.querySelector('input');
  name.value='Left hand';
  f.win.emit('keydown',{code:'Enter',target:name});
  f.board.openRemap();hit('KeyI');hit('KeyU');
  assert.equal(f.cap('KeyU').dataset.command,'play.up');
  f=fixture(memory);
  assert.equal(f.cap('KeyU').dataset.command,'play.up');
  list();pick('Page 1');
  assert.equal(f.cap('KeyI').dataset.command,'play.up');
  list();pick('Left hand');list();pick('Restore defaults');
  assert.equal(f.cap('KeyW').dataset.command,'play.up');
  list();pick('Page 1');
  assert.equal(f.cap('KeyI').dataset.command,'play.up');
  f.context({id:'course'});
  assert.equal(f.cap('KeyO').dataset.command,'play.up');
  list();
  assert.deepEqual(choices(f).map(caption).sort(),[
    'Page 1','Restore defaults','Save a copy'
  ]);
  pick('Restore defaults');assert.equal(f.cap('KeyW').dataset.command,'play.up');
  const prefs=JSON.parse(memory.get('max.command-board.v1'));
  assert.equal(prefs.layouts['play.arcade']['play.up'],'KeyI');
  assert.equal(prefs.movementMode,'keys');
});

test('layout copies can be named automatically and backing out or reusing a name preserves them',()=>{
  const f=fixture();
  const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  const list=()=>{f.board.openRemap();hit('F3');};
  list();hit('KeyC');
  list();
  assert.deepEqual(choices(f).map(caption).sort(),[
    'Page 1','Page 2','Save a copy'
  ]);
  const current=choices(f).find(cap=>caption(cap)==='Page 2');
  assert.equal(current.getAttribute('aria-pressed'),'true');
  f.root.querySelector('input').value='page 2';
  hit('KeyC');
  assert.match(f.root.querySelector('.cb-feedback').textContent,/already in use/);
  bumperBack(f);assert.equal(f.panel.dataset.view,'remap');
  bumperBack(f);assert.equal(f.panel.dataset.view,'play');
  assert.equal(JSON.parse(f.memory.get('max.command-board.v1')).keyPages['play.arcade'].copies.length,1);
});

test('menu and remap keep one grid without detached controls',()=>{
  const f=fixture();
  const grid=f.panel.querySelector('.cb-grid'),w=f.cap('KeyW');
  f.board.openFull();
  tapKey(f,f.command('board.apps'));
  assert.equal(f.panel.dataset.view,'apps');
  assert.equal(f.panel.querySelector('.cb-head'),null);
  assert.equal(f.panel.querySelector('.cb-bindings'),null);
  assert.equal(f.panel.querySelector('.cb-results'),null);
  assert.equal(f.panel.querySelectorAll('button').filter(button=>!button.hidden && !button.closest('.cb-grid')).length,0);
  tapKey(f,f.command('board.search'));
  assert.equal(f.panel.dataset.view,'search');
  assert.equal(f.panel.querySelector('.cb-grid'),grid);
  f.board.close();f.board.openRemap();
  tapKey(f,w);
  assert.equal(w.getAttribute('aria-pressed'),'true');
  tapKey(f,f.cap('KeyA'));
  assert.equal(f.cap('KeyA').dataset.command,'play.up');
  assert.equal(f.cap('KeyW'),w);
  assert.equal(w.dataset.command,'play.left');
  assert.deepEqual(f.keys,[]);
});

test('long command pages and empty remap slots select actions on the same keyboard',()=>{
  const f=fixture(),selected=[];
  const items=Array.from({length:130},(_,index)=>({id:'item-'+index,label:'Item '+index,run:()=>selected.push(index)}));
  f.board.openPage({id:'many-commands',title:'Commands',items});
  const w=f.cap('KeyW'),seen=new Set(choices(f).map(key=>key.dataset.command));
  while(f.command('board.next-page')){
    const before=seen.size;tapKey(f,f.command('board.next-page'));
    for(const key of choices(f))seen.add(key.dataset.command);
    assert.ok(seen.size>before);
  }
  assert.equal(seen.size,items.length);
  assert.equal(f.cap('KeyW'),w);
  tapKey(f,f.command('item-129'));
  assert.deepEqual(selected,[129]);
  while(f.command('board.prev-page'))tapKey(f,f.command('board.prev-page'));
  assert.ok(f.command('item-0'));
  assert.equal(f.board.locateCommand('many-commands','item-129'),true);
  assert.equal(f.doc.activeElement,f.command('item-129'));
  f.board.openFull();f.board.openRemap();
  tapKey(f,f.cap('KeyZ'));
  assert.equal(f.panel.getAttribute('aria-label'),'Assign Z');
  const target=f.command('play.up');
  assert.ok(target);tapKey(f,target);
  assert.equal(f.cap('KeyZ').dataset.command,'play.up');
});

test('menu search lists registered commands, preserves availability and reaches nested pages by keyboard',()=>{
  let launches=0,changes=0;
  const f=fixture(new Map(),undefined,[{id:'cabinet-one',label:'Test cabinet',searchOnly:true,run:()=>launches++}]);
  const hit=(code,target=f.canvas)=>f.win.emit('keydown',{code,target});
  const results=()=>choices(f);
  const search=needle=>{
    const field=f.root.querySelector('.cb-search');
    field.value=needle;field.emit('input');return field;
  };
  f.board.toggleMenu();
  assert.equal(f.panel.getAttribute('aria-label'),'Menu');
  const empty=f.panel.querySelectorAll('.cb-key').filter(key=>key.hasAttribute('data-concealed'));
  assert.ok(empty.length>0);
  assert.ok(empty.every(key=>key.disabled));
  assert.equal(f.command('app.cabinet-one'),null);
  hit(f.command('board.search').dataset.code);
  hit('F3');
  assert.ok(results().some(item=>caption(item).startsWith('Forward · W')));
  assert.ok(results().some(item=>caption(item)==='System'));
  f.context({keys:['left','right']});
  search('play.up');
  assert.equal(results()[0].disabled,true);
  assert.match(caption(results()[0]),/unavailable here/);
  const field=search('Test cabinet');
  assert.equal(launches,0);
  hit('Enter',field);
  assert.equal(launches,0);
  assert.equal(f.panel.dataset.view,'search');
  assert.equal(f.doc.activeElement,f.panel);
  assert.equal(f.cap('KeyQ').dataset.command,'app.cabinet-one');
  hit('KeyQ',f.panel);
  assert.equal(launches,1);
  assert.equal(f.panel.dataset.view,'play');
  f.board.openPage({id:'lens',title:'Lens',items:[{id:'near',label:'Near plane',run:()=>changes++}]});
  hit('F4');
  const near=search('near');
  hit('Enter',near);
  assert.equal(f.panel.dataset.view,'search');
  hit(f.command('page.lens.near').dataset.code,f.panel);
  assert.equal(f.board.pageId,'lens');
  assert.equal(changes,0);
  hit(f.command('near').dataset.code);
  assert.equal(changes,1);
});

test('on-screen Search Enter shows matches without executing, preserves typing on reopen and permits an empty result',()=>{
  const launched=[];
  const f=fixture(largeLayout(),undefined,['one','two'].map(id=>({
    id,label:'Cabinet '+id,searchOnly:true,run:()=>launched.push(id)
  })));
  f.board.openSearch();
  const field=f.root.querySelector('.cb-search');
  field.value='Cabinet';field.emit('input');
  assert.equal(f.cap('Enter').dataset.command,undefined);
  tapKey(f,f.cap('Enter'));
  assert.deepEqual(launched,[]);
  assert.equal(f.doc.activeElement,f.panel);
  assert.ok(f.command('app.one'));assert.ok(f.command('app.two'));
  tapKey(f,f.command('app.two'));
  assert.deepEqual(launched,['two']);
  f.board.openSearch();
  assert.equal(f.cap('Enter').dataset.kind,'type');
  field.value='missing-entry';field.emit('input');
  f.win.emit('keydown',{code:'Enter',target:field});
  assert.equal(f.doc.activeElement,f.panel);
  assert.equal(choices(f).length,0);
  tapKey(f,f.command('board.typing'));
  assert.equal(f.doc.activeElement,field);
  assert.equal(field.value,'missing-entry');
  assert.equal(f.cap('Enter').dataset.kind,'type');
  assert.deepEqual(launched,['two']);
});

test('Search previews live ranks and keeps direct Q, E and R selection separate from query typing',()=>{
  const launched=[];
  const labels=['Via cobalt','Cobalt two','Cobalt three','Cobalt four','Cobalt five','Cobalt','Notes'];
  const f=fixture(new Map(),undefined,labels.map((label,index)=>({
    id:'item-'+index,label,keywords:'cobalt',code:index===0?'KeyQ':undefined,run:()=>launched.push(label)
  })));
  const key=(code,extra={})=>f.win.emit('keydown',{code,target:f.doc.activeElement,...extra});
  const query=text=>{
    const field=f.root.querySelector('.cb-search');field.value=text;field.emit('input');
  };
  const visible=()=>Array.from('QWERTYU',letter=>caption(f.cap('Key'+letter)));
  const ranked=['Cobalt','Cobalt two','Cobalt three','Cobalt four','Cobalt five','Via cobalt','Notes'];
  f.board.openSearch();query('cobalt');
  assert.deepEqual(visible(),ranked);
  assert.equal(f.cap('KeyE').dataset.kind,'type');
  key('KeyE');assert.deepEqual(launched,[]);
  query('cobalt thr');assert.equal(caption(f.cap('KeyQ')),'Cobalt three');
  assert.equal(caption(f.cap('KeyW')),'');
  query('cobalt');key('Enter');assert.deepEqual(visible(),ranked);
  assert.deepEqual(launched,[]);
  key('F3');assert.equal(f.doc.activeElement.value,'cobalt');
  assert.equal(f.cap('KeyQ').dataset.kind,'type');
  key('Enter');key('KeyE');assert.deepEqual(launched,['Cobalt three']);
  f.board.openSearch();tapKey(f,f.cap('Enter'));tapKey(f,f.cap('KeyR'));
  assert.deepEqual(launched,['Cobalt three','Cobalt four']);
  f.board.openSearch();key('KeyQ',{altKey:true});
  assert.deepEqual(launched,['Cobalt three','Cobalt four','Cobalt']);
});

test('Search keeps the full keyboard and pages reachable after Enter',()=>{
  const launched=[];
  const f=fixture(largeLayout(),undefined,Array.from({length:170},(_,i)=>({
    id:'opt-'+i,label:'Marble '+i,run:()=>launched.push(i)
  })));
  f.board.openSearch();
  const field=f.root.querySelector('.cb-search');field.value='marble';field.emit('input');
  f.win.emit('keydown',{target:field,code:'Enter'});
  assert.ok(choices(f).length>26);
  assert.equal(caption(f.cap('KeyP')),'Marble 9');
  assert.equal(caption(f.cap('KeyA')),'Marble 10');
  assert.equal(caption(f.cap('KeyM')),'Marble 25');
  assert.equal(caption(f.cap('Digit1')),'Marble 26');
  while(f.command('board.next-page'))tapKey(f,f.command('board.next-page'));
  assert.deepEqual(launched,[]);
  tapKey(f,f.command('app.opt-169'));assert.deepEqual(launched,[169]);
});

test('reformat alphabetizes the menu, persists changed keys and opens position controls',()=>{
  const apps=[{id:'z',label:'Zebra',run(){}},{id:'a',label:'Apple',run(){}}];
  const memory=new Map();
  const f=fixture(memory,undefined,apps);
  const tap=id=>f.panel.emit('click',{target:f.command(id)});
  f.reformat();tap('board.sort-name');
  assert.equal(f.panel.dataset.view,'apps');
  assert.equal(f.cap('KeyQ').dataset.command,'app.a');
  const reopened=fixture(memory,undefined,apps);
  reopened.board.openMenu();assert.equal(reopened.cap('KeyQ').dataset.command,'app.a');
  f.reformat();tap('board.layout');
  assert.ok(f.root.querySelector('.cb-layout-editor'));
  bumperBack(f);
  assert.equal(f.panel.dataset.view,'reformat');
  assert.equal(f.keys.length,0);
});

for(const shown of [true,false])test('story Search follows the mounted file picker · Return '+(shown?'available':'hidden'),()=>{
  const actions=[],title='Select a file',scope='app.page.zero-file.';
  const play='play-selected-file',back='return-to-safeside-jungle';
  const action=(id,label)=>({id,label,run:()=>actions.push('Teal '+id)});
  const items=[action(play,'Play selected file'),action(back,'Return to Safeside Jungle')];
  // Initial discovery only knows the startup preference. The real picker
  // has subsequently opened another file or recovered a failed read.
  const discover=()=>items.map(({id,label})=>({id:'page.zero-file.'+id,label:label+' · '+title,
    searchOnly:true,disabled:id===back && shown,run:()=>actions.push('reopened Blue')}));
  const f=fixture(new Map(),undefined,[],discover);
  const page={id:'plate-zero-file',title,searchPrefix:scope,items:shown?items:items.slice(0,1)};
  function results(label){
    f.board.openSearch();
    const field=f.root.querySelector('.cb-search');
    field.value=label;field.emit('input');
    f.win.emit('keydown',{code:'Enter',target:field});
  }
  f.board.openPage(page);
  results(items[0].label);
  assert.equal(f.cap('KeyQ').dataset.command,scope+play);
  assert.equal(f.cap('KeyW').dataset.command,'page.plate-zero-file.'+play);
  f.win.emit('keydown',{target:f.panel,code:'KeyQ'});
  assert.deepEqual(actions,[]);
  assert.equal(f.board.pageId,page.id);
  assert.equal(f.doc.activeElement,f.command(play));
  results(items[1].label);
  assert.equal(f.cap('KeyQ').dataset.command,scope+back);
  assert.equal(f.cap('KeyQ').disabled,!shown);
  f.win.emit('keydown',{target:f.panel,code:'KeyQ'});
  assert.deepEqual(actions,[]);
  if(shown){
    assert.equal(f.doc.activeElement,f.command(back));
    f.win.emit('keydown',{code:f.command(back).dataset.code});
    assert.deepEqual(actions,['Teal '+back]);
  }else assert.equal(f.panel.dataset.view,'search');
  f.board.openFull();
  results(items[0].label);
  f.win.emit('keydown',{target:f.panel,code:'KeyQ'});
  assert.equal(actions.at(-1),'reopened Blue');
});

test('first-visit discovery indexes option names without activating a setting and resolves saved commands on fresh play',()=>{
  let builds=0,opens=0,changes=0;
  const memory=new Map([['max.command-board.v1',JSON.stringify({layouts:{'play.arcade':{'app.page.camera.turn':'KeyI'}}})]]);
  const discover=()=>{
    builds++;
    return [{id:'page.camera.turn',label:'Mouse turn speed · Camera',keywords:'Normal Fast Very fast',searchOnly:true,
      run:()=>{
        opens++;
        f.board.openPage({id:'camera',title:'Camera',items:[{id:'turn',choices:true,label:'Mouse turn speed',run:()=>
          f.board.openPage({id:'turn',title:'Mouse turn speed',items:[{id:'fast',label:'Very fast',run:()=>changes++}]})
        }]});
        f.board.locateCommand('camera','turn');
      }}];
  };
  const f=fixture(memory,undefined,[],discover);
  assert.equal(f.cap('KeyI').dataset.command,'app.page.camera.turn');
  f.board.openSearch();
  const field=f.root.querySelector('.cb-search');
  field.value='Very fast';field.emit('input');
  assert.equal(caption(f.cap('Enter')),'');
  const reads=builds;
  f.board.refresh();f.board.refresh();
  assert.equal(builds,reads);assert.equal(opens,0);assert.equal(changes,0);
  f.win.emit('keydown',{target:field,code:'Enter'});
  assert.equal(opens,0);assert.equal(changes,0);
  assert.equal(caption(f.cap('KeyQ')),'Mouse turn speed · Camera');
  f.win.emit('keydown',{target:f.panel,code:'KeyQ'});
  assert.equal(f.board.pageId,'turn');assert.equal(changes,0);
  f.win.emit('keydown',{target:f.canvas,code:f.command('fast').dataset.code});
  assert.equal(changes,1);
  f.board.close();
  f.win.emit('keydown',{target:f.canvas,code:'KeyI'});
  assert.equal(opens,2);assert.equal(f.board.pageId,'turn');
});

test('a keyboard gap or unused key moves the assembly freely and a blank tap recovers a fully parked board',()=>{
  const f=bumperFixture();f.wake(18,122,'touch');f.board.openFull();
  const initial=f.bar.getBoundingClientRect(),gap=f.panel.querySelector('.cb-row'),blank=f.cap('KeyI');
  assert.equal(blank.disabled,true);
  const pointer=(type,target,id,x,y)=>f.doc.emit(type,{target,pointerId:id,clientX:x,clientY:y,pointerType:'touch'});
  const start=(target,id)=>pointer('pointerdown',target,id,300,420);
  const move=(id,x,y)=>pointer('pointermove',f.panel,id,x,y);
  const finish=(type,id)=>pointer(type,f.panel,id,0,0);
  start(blank,2);
  assert.ok(f.panel.hasPointerCapture(2));
  move(2,298,420);
  assert.deepEqual(f.bar.getBoundingClientRect(),initial);
  move(2,230,400);
  assert.equal(f.bar.getBoundingClientRect().left,initial.left-70);
  finish('pointercancel',2);
  const partial=f.bar.getBoundingClientRect();
  move(2,0,0);f.wake(40,500,'mouse');
  assert.deepEqual(f.bar.getBoundingClientRect(),partial);
  start(gap,3);move(3,0,0);finish('pointerup',3);
  assert.ok(f.bar.getBoundingClientRect().right<0 && f.bar.getBoundingClientRect().bottom<0);
  assert.ok(f.win.MAXCommandBoard.loadoutBox('bumper').x<0);
  // The rightmost edge of an empty row still intersects the viewport; all painted keys are outside.
  f.panel.rect={left:-390,top:-180,right:10,bottom:120,width:400,height:300};
  for(const cap of f.panel.querySelectorAll('.cb-key'))cap.rect={left:-50,top:-30,right:-10,bottom:10,width:40,height:40};
  f.wake(140,530,'touch');
  assert.equal(f.bar.getBoundingClientRect().left,140-86);
  assert.equal(f.bar.getBoundingClientRect().top,530-35);
  assert.equal(f.board.visible,true);
  assert.deepEqual(f.keys,[]);
});

test('assigned keys, fields, and a pinned keyboard retain their input while keyboard gaps drag',()=>{
  const f=bumperFixture();f.wake(18,360,'mouse');f.board.openFull();
  const initial=f.bar.getBoundingClientRect(),key=f.cap('KeyW'),input=f.doc.createElement('input');
  f.panel.append(input);
  let id=2;
  function begin(target){
    const event={target,pointerId:id,clientX:125,clientY:250,pointerType:'mouse'};
    f.doc.emit('pointerdown',event);f.panel.emit('pointerdown',event);
  }
  function sweep(){
    f.doc.emit('pointermove',{target:f.panel,pointerId:id,clientX:180,clientY:210});
    f.doc.emit('pointerup',{target:f.panel,pointerId:id});
    f.win.emit('pointerup',{pointerId:id++});
  }
  begin(key);sweep();
  assert.deepEqual(f.keys.map(([action,down])=>[action,down]),[['up',true],['up',false]]);
  begin(input);sweep();
  f.find('handle').emit('click');begin(f.cap('KeyI'));sweep();
  assert.deepEqual(f.bar.getBoundingClientRect(),initial);
  f.find('handle').emit('click');begin(f.panel.querySelector('.cb-grid'));sweep();
  assert.equal(f.bar.getBoundingClientRect().left,initial.left+55);
  assert.equal(f.bar.getBoundingClientRect().top,initial.top-40);
});

test('with the bumper hidden by the loadout a drag saves the keyboard center independently',()=>{
  const f=bumperFixture();f.wake(18,360,'mouse');f.board.openFull();
  f.bar.inert=true;
  f.win.MAXCommandBoard.changeLoadout('bumper',{visible:false});
  f.panel.getBoundingClientRect=()=>{
    const left=parseFloat(f.panel.style.left),top=parseFloat(f.panel.style.top);
    const width=parseFloat(f.panel.style.width),height=parseFloat(f.panel.style.height);
    return {left,top,width,height,right:left+width,bottom:top+height};
  };
  f.board.refresh(true);
  const initial=f.panel.getBoundingClientRect(),bumper=f.bar.getBoundingClientRect();
  const event={target:f.panel.querySelector('.cb-grid'),pointerId:4,clientX:110,clientY:100};
  f.doc.emit('pointerdown',event);
  f.doc.emit('pointermove',{...event,clientX:70,clientY:120});
  f.doc.emit('pointerup',event);
  const saved=f.win.MAXCommandBoard.loadoutBox('keyboard');
  assert.ok(Math.abs(saved.x-(initial.left-40+initial.width/2)/f.root.clientWidth)<1e-8);
  assert.ok(Math.abs(saved.y-(initial.top+20+initial.height/2)/f.root.clientHeight)<1e-8);
  assert.deepEqual(f.bar.getBoundingClientRect(),bumper);
});

test('a compact loadout exposes a small grab margin around painted keys and leaves empty game space alone',()=>{
  const f=bumperFixture(customHud());f.wake(240,450,'touch');f.board.close();
  const pos=f.bar.getBoundingClientRect(),key=f.cap('KeyW');
  key.rect={left:120,top:150,right:170,bottom:190,width:50,height:40};
  const pointer=(type,id,x,y)=>f.doc.emit(type,{target:f.canvas,pointerId:id,clientX:x,clientY:y});
  pointer('pointerdown',3,185,179);pointer('pointermove',3,230,189);pointer('pointerup',3,230,189);
  assert.deepEqual(f.bar.getBoundingClientRect(),pos);
  pointer('pointerdown',4,173,179);pointer('pointermove',4,153,189);pointer('pointerup',4,153,189);
  assert.equal(f.bar.getBoundingClientRect().left,pos.left-20);
  assert.equal(f.bar.getBoundingClientRect().top,pos.top+10);
  assert.deepEqual(f.keys,[]);
});

test('a first mouse or touch drag can wake the bumper and start looking from the scene or minimap strip',()=>{
  for(const pointerType of ['mouse','touch'])for(const id of ['scene','map-look']){
    const f=bumperFixture(customHud());
    const target=id==='scene'?f.canvas:f.doc.createElement('div');
    target.id=id;
    let stopped=false,prevented=false;
    const start={target,pointerId:3,pointerType,clientX:173,clientY:179,
      stopImmediatePropagation(){stopped=true;},preventDefault(){prevented=true;}};
    f.doc.emit('pointerdown',start);
    assert.equal(f.bar.hidden,false);
    assert.equal(stopped,false);
    assert.equal(prevented,true,'a wake tap cannot also pick a cabinet');
    f.doc.emit('pointerup',start);
    assert.equal(stopped,false);
    // A browser can target the new keyboard button with the wake click
    // even though down and up both arrived on the scene (320 x 568).
    const key=f.find('keyboard');
    assert.ok(key);
    const follow={...start,detail:1,target:key};
    prevented=false;
    f.doc.emit('click',{...follow,pointerId:4});
    f.doc.emit('click',{...follow,detail:0});
    assert.equal(stopped,false,'unrelated pointer and keyboard activation');
    f.doc.emit('click',follow);
    assert.equal(stopped,true,'wake click cannot open a newly painted key');
    assert.equal(prevented,true);
    stopped=false;
    f.doc.emit('pointerdown',{...follow,target:key});
    f.doc.emit('click',follow);
    assert.equal(stopped,false,'a new press stays with the control');
    f.board.close();
    f.cap('KeyW').rect={left:120,top:150,right:170,bottom:190,width:50,height:40};
    prevented=false;
    f.doc.emit('pointerdown',start);
    const mouseRim=pointerType==='mouse';
    assert.equal(stopped,mouseRim,'only the mouse can grab the existing five-pixel key rim');
    assert.equal(prevented,mouseRim);
  }
});

test('a blank world tap passes through a compact loadout with no visible controls',()=>{
  const f=bumperFixture();
  f.wake(120,300,'touch');f.board.close();
  f.bar.inert=true;
  const before=f.win.MAXCommandBoard.loadoutBox('keyboard');
  let consumed=false;
  f.doc.emit('pointerdown',{target:f.canvas,pointerId:9,clientX:30,clientY:50,
    preventDefault(){consumed=true;}});
  assert.equal(consumed,false);
  assert.deepEqual(f.win.MAXCommandBoard.loadoutBox('keyboard'),before);
});

test('default board geometry leaves room for the bumper in portrait and landscape',()=>{
  const f=fixture();
  for(const [width,height] of [[390,844],[844,390],[1920,1080]]){
    f.root.clientWidth=f.win.innerWidth=width;f.root.clientHeight=f.win.innerHeight=height;
    for(const enter of [()=>f.board.openFull(),()=>f.board.openMenu(),()=>f.board.openSearch()]){
      enter();f.win.emit('resize');
      const boardHeight=parseFloat(f.panel.style.height);
      const bottom=parseFloat(f.panel.style.top)+boardHeight;
      assert.ok(bottom<=height-Math.max(height*.15,height*.1+36)+.01);
      assert.ok(parseFloat(f.panel.style.width)<=Math.min(800,width*.9)+.01);
    }
  }
});

test('legacy height and placement stay in the bottom strip across loadouts and resize cycles',()=>{
  const profile={extraView:{x:.5,y:-1,w:1,h:.91}};
  const raw=JSON.stringify({hud:{portrait:{'arcade.second':profile},landscape:{'arcade.second':profile}}});
  const memory=new Map([['max.command-board.v1',raw]]);
  const f=fixture(memory);
  f.win.ObservationMap={mode:'second',size:'large'};
  for(let n=0;n<50;n++){
    for(const [w,h] of [[1280,720],[390,844],[844,390],[320,240],[3840,2160]]){
      f.win.innerWidth=f.root.clientWidth=w;f.win.innerHeight=f.root.clientHeight=h;
      for(const [size,cap] of [['small',.10],['medium',.15],['large',.20]]){
        f.win.ObservationMap.size=size;
        f.win.emit('resize');
        const b=f.win.MAXCommandBoard.loadoutBox('extraView');
        assert.equal(b.h,cap);
        assert.ok(b.y-b.h/2>=.775&&b.y+b.h/2<=1);
      }
    }
  }
  assert.equal(memory.get('max.command-board.v1'),raw);
  f.win.MAXCommandBoard.changeLoadout('extraView',{y:.96,h:.03});
  assert.equal(f.win.MAXCommandBoard.loadoutBox('extraView').y,.96);
});

test('map size changes immediately place the saved dock without a resize or profile switch',()=>{
  for(const extraView of [{x:.5,y:.98},{x:.5,y:.98,h:.91}]){
    const raw=JSON.stringify({hud:{portrait:{'arcade.second':{extraView}}}});
    const memory=new Map([['max.command-board.v1',raw],['max.minimap-display-size','small']]);
    const f=fixture(memory),dock=f.doc.createElement('div');
    f.doc.querySelectorAll=selector=>selector==='#map-dock'?[dock]:[];
    f.win.innerWidth=f.root.clientWidth=720;
    f.win.innerHeight=f.root.clientHeight=800;
    runInNewContext(readFileSync(new URL('../plate/observation-map.js',import.meta.url),'utf8'),f.win);
    f.win.ObservationMap.select('second');
    function check(height){
      const pixels=axis=>parseFloat(dock.style['--hud-'+axis])*800/100;
      assert.equal(dock.hasAttribute('data-loadout-height'),Number.isFinite(extraView.h));
      assert.equal(pixels('h'),height);
      assert.ok(Math.abs(pixels('y')+height/2-797)<1e-6);
    }
    f.board.refresh(true);
    check(80);
    f.board.openMapSize();
    tapKey(f,f.command('map-size.large'));
    check(160);
    // The settings dialog changes the same preference during normal play.
    f.win.ObservationMap.setSize('medium');
    f.board.refresh();
    check(120);
    f.win.emit('resize');
    check(120);
    assert.equal(memory.get('max.command-board.v1'),raw);
  }
});

test('cinematic widget projections survive unchanged keyboard refreshes and opening the full grid',()=>{
  const f=fixture(customHud()),board=f.win.MAXCommandBoard;
  board.changeLoadout('widget-1',{keys:['play.up','play.down'],x:.2,y:.4});
  board.changeLoadout('widget-2',{keys:['play.right'],x:1.08,y:.9});
  const [group,other]=f.root.querySelectorAll('.cb-widget'),[w,s]=group.children;
  group.dataset.avatarPlane='12';group.style.setProperty('--avatar-transform','matrix(.5,0,0,.5,3,4)');
  const before=f.memory.get('max.command-board.v1');
  f.board.openFull();f.win.emit('resize');f.board.refresh(true);
  assert.ok(f.root.querySelectorAll('.cb-widget')[0]===group,'projected group detached');
  assert.ok(group.children[0]===w&&group.children[1]===s);
  assert.equal(group.dataset.avatarPlane,'12');
  assert.equal(group.style['--avatar-transform'],'matrix(.5,0,0,.5,3,4)');
  assert.equal(f.memory.get('max.command-board.v1'),before);
  f.context({keys:['down','left','right']});
  const live=f.root.querySelectorAll('.cb-widget');
  assert.deepEqual(live.flatMap(node=>node.children.map(key=>key.dataset.code)),['KeyS','KeyD']);
  assert.ok(live[1]===other,'unrelated crop was rebuilt');
  assert.equal(f.root.querySelectorAll('.command-board').length,1);
});

test('cinematic widget presses refresh a held image only when a projected key face changes',()=>{
  const f=fixture(customHud()),board=f.win.MAXCommandBoard;
  board.changeLoadout('widget-1',{keys:['play.up','play.down']});
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const section=(start,end)=>{
    const a=ui.indexOf(start),b=ui.indexOf(end,a+1);
    assert.ok(a>=0 && b>a,start);return ui.slice(a,b);
  };
  const lens={view:'director',zoom:.5};
  const renderer={viewState:()=>lens,cameraInputRevision:7};
  let previous;
  const createTurnRendering=display=>({
    holding:true,reset(){assert.fail('a key face must not reset the turn');},
    prepare(){
      const current=display.cameraInputRevision,paint=previous!==current;
      previous=current;return {hold:true,paint};
    }
  });
  const prepare=runInNewContext([
    section('let paintedPinRevision=', 'root.dataset.graphicsEdition='),
    '(time,paint=false)=>{',section('  const renderTurns=', '  if(paint || pendingFrameComparison)'), 'const requested=paint||loadoutRepaint;const wake=loadoutRepaint;loadoutRepaint=false;return {requested,wake};}'
  ].join('\n'),{
    renderer,createTurnRendering,showTurnForecast(){},hasAvatarHudProjection:()=>lens.view==='director'&&lens.zoom<1,touchDeck:f.board,commandBoard:board,root:f.root,
    program:false,raceSpectator:null,hollow:{visible:false},campaign:false,practice:{visible:false},
    courtyardTour:null,obscured:false,transfer:false,state:{mode:'play'},game:{},textViewActive:()=>false,
    pendingFrameComparison:false,showMap:false,scoped:false
  });
  function present(expected,message){
    const {requested,wake}=prepare(10);
    assert.equal(requested,expected,message);
    assert.equal(wake,expected,'fallback wake for '+message);
    assert.equal(renderer.cameraInputRevision,7,'camera input unchanged');
  }
  const key=(event,code='KeyW')=>f.win.emit(event,{code,target:f.canvas});
  present(true,'initial image');present(false,'idle');
  key('keydown');present(true,'W pressed');present(false,'unchanged hold');
  const widgets=f.root.querySelector('.cb-widgets'),w=widgets.querySelector('[data-code=KeyW]');
  widgets.emit('pointerdown',{pointerId:80,target:w});
  key('keyup');present(false,'the second source still holds W');
  f.win.emit('lostpointercapture',{pointerId:80});present(true,'last contact released');
  f.board.openFull();present(false,'identical crop');
  key('keydown','KeyD');present(false,'key outside this crop');key('keyup','KeyD');
  board.changeLoadout('widget-1',{visible:false});present(true,'removed faces');
  board.changeLoadout('widget-1',{visible:true});present(true,'restored faces');
  lens.zoom=1;key('keydown');present(false,'full scale uses live buttons');key('keyup');
  lens.view='follow';lens.zoom=.4;key('keydown');present(false,'ordinary follow view');
});

test('a live cropped widget shares press tokens, persists, and respects hidden keyboard and loadout changes',()=>{
  const memory=new Map(),f=fixture(memory),hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  f.board.openLayout();
  hit('F12');
  const editor=f.root.querySelector('.cb-layout-editor');
  const choose=id=>{for(let i=0;i<55&&editor.dataset.selected!==id;i++)hit('F4');assert.equal(editor.dataset.selected,id);};
  choose('play.down');hit('Insert');choose('widget-1');hit('F6');hit('F8');
  const before=JSON.parse(memory.get('max.command-board.v1')).hud.portrait['arcade.second']['widget-1'];
  assert.deepEqual(before.keys,['play.up','play.down']);
  bumperBack(f);
  f.win.MAXCommandBoard.changeLoadout('keyboard',{visible:false});
  const widgets=f.root.querySelector('.cb-widgets');
  assert.equal(widgets.querySelectorAll('button').length,2);
  const key=widgets.querySelector('[data-code=KeyW]');
  widgets.emit('pointerdown',{target:key,pointerId:12});
  hit('KeyW');assert.ok(key.hasAttribute('data-physical'));
  f.win.emit('pointerup',{pointerId:12});assert.ok(key.hasAttribute('data-held'));
  f.win.emit('keyup',{code:'KeyW',target:f.canvas});
  assert.equal(key.hasAttribute('data-held'),false);
  assert.deepEqual(f.keys,[['up',true,'pointer:12'],['up',true,'key:KeyW'],['up',false,'pointer:12'],['up',false,'key:KeyW']]);
  f.context({id:'course'});assert.equal(widgets.children.length,0);
  const restored=fixture(memory);
  assert.equal(restored.root.querySelectorAll('.cb-widget-face').length,2);
  restored.board.openLayout();
  const select=restored.root.querySelector('.cb-layout-editor');
  for(let i=0;i<55&&select.dataset.selected!=='widget-1';i++)restored.win.emit('keydown',{code:'F4',target:restored.canvas});
  restored.win.emit('keydown',{code:'Delete',target:restored.canvas});
  bumperBack(restored);
  assert.equal(restored.root.querySelectorAll('.cb-widget-face').length,0);
});

test('the registered plate keyboard edits the exact toggled assembly, keeps one grid and reopens destination Undo',async()=>{
  const {createFeatureKeyboard}=await import('../plate/feature-keyboard.js');
  const {createWorkshop,createPieceLibrary}=await import('../plate/plate-workshop.js');
  const {openWorkshopCommands}=await import('../plate/workshop-commands.js');
  const {withWorkshopLock}=await import('../plate/workshop-revisions.js');
  const library=createPieceLibrary([],null);
  let raw=null,serial=0;
  const store={getItem:()=>raw,setItem:(_,value)=>{raw=value;}};
  const open=()=>createWorkshop({storage:store,library,makeId:key=>key+'-'+(++serial)});
  const workshop=open(),at={x:10,y:0,z:0,turn:0};
  workshop.newPlate('Target','east');const target=workshop.document;
  workshop.newPlate('Source','west');
  const a=workshop.place(library.entries.find(e=>e.id==='shape/box'),at);
  const b=workshop.place(library.entries.find(e=>e.id==='shape/ramp'),{...at,x:12,y:8,z:5,turn:1});
  const c=workshop.placeMesh('Mesh',{vertices:[[0,0,0],[1,0,0],[0,5,1]],faces:[[0,1,2]]},{...at,z:7},0x334455);
  const source=workshop.document,ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const entry=ui.slice(ui.indexOf('function openWorkshop()'),ui.indexOf('const game = createPlateGame'));
  const registration=ui.match(/\{id:'plate-editor',.*?run:openWorkshop\}/)[0];
  const app=runInNewContext(entry+'\n('+registration+')',{
    workshop,commandBoard:true,panel:{open:false},world:{},backgroundWorkshopRead(){},refreshWorkshopWorld(){},
    game:{getState:()=>({actor:at})},releaseInputs:()=>f.board.releaseInputs(),toast:assert.fail,
    withWorkshopLock:run=>withWorkshopLock(run,null),
    openWorkshopCommands:(ctx,options)=>openWorkshopCommands(ctx,{...options,browser:{document:f.doc}}),
    startFeature:title=>({...feature.begin(title),toast:assert.fail,returnTo3D:f.board.close})
  });
  const f=fixture(new Map(),undefined,[app]),feature=createFeatureKeyboard(f.root,()=>f.board,assert.fail);
  const make=f.doc.createElement;
  f.doc.createElement=tag=>{
    const el=make(tag);
    if(tag==='input'){
      el.setAttribute('type','text');
      Object.assign(el,{maxLength:-1,getClientRects:()=>[{}],dispatchEvent:()=>true,
        select(){this.selectionStart=0;this.selectionEnd=this.value.length;},
        setRangeText(text,a,b){
          this.value=this.value.slice(0,a)+text+this.value.slice(b);
          this.selectionStart=this.selectionEnd=a+text.length;
        }});
    }
    return el;
  };
  f.win.navigator={};f.win.InputEvent=class {constructor(type,values){Object.assign(this,{type},values);}};
  runInNewContext(readFileSync(new URL('../plate/plate-touch.js',import.meta.url),'utf8'),{window:f.win,AbortController});
  const grid=f.panel.querySelector('.cb-grid'),keys=grid.querySelectorAll('.cb-key');
  function press(...ids){
    for(const id of ids){
      const cap=f.command(id);assert.ok(cap&&!cap.disabled&&!cap.hidden,id+' on '+f.board.pageId);
      const event={target:f.canvas,code:cap.dataset.code};
      f.win.emit('keydown',event);f.win.emit('keydown',{...event,repeat:true});f.win.emit('keyup',event);
    }
  }
  f.board.openMenu();press('app.plate-editor','select','all','instance-'+c,'edit','assembly','pivot-placement','pivot-'+b);
  press('selection','instance-'+a,'instance-'+a,'edit','assembly','rotate');
  assert.deepEqual(workshop.document.placements.map(p=>[p.id,p.x,p.z,p.turn]),[[a,7,7,1],[b,12,5,2],[c,10,7,0]]);
  press('undo','assembly','copy-to','to-east');
  const field=f.board.editingField;assert.ok(field);
  assert.ok(f.cap('Digit5').hidden);
  grid.querySelector('[data-symbols]').emit('click');
  assert.ok(!f.cap('Digit5').hidden);
  for(const name of ['5','Space','2','Space','1','Enter']){
    const target=keys.find(cap=>cap.dataset.qkey===name);assert.ok(target);
    if(name==='Enter')assert.equal(field.value,'5 2 1');
    grid.emit('pointerdown',{target,pointerId:1});grid.emit('pointerup',{target,pointerId:1});
  }
  assert.equal(workshop.document.id,'east');
  assert.ok(f.cap('Digit5').hidden);
  assert.deepEqual(workshop.document.placements.map(p=>[p.x,p.y,p.z,p.turn]),[[15,2,1,0],[17,10,6,1]]);
  press('selection');
  for(const p of workshop.document.placements)assert.equal(f.command('instance-'+p.id).getAttribute('aria-pressed'),'true');
  const next=open();next.undo();assert.deepEqual(next.document,target);next.select('west');assert.deepEqual(next.document,source);
  assert.equal(f.panel.querySelectorAll('.cb-grid').length,1);assert.equal(f.panel.querySelector('.cb-grid'),grid);
  const final=grid.querySelectorAll('.cb-key');assert.equal(final.length,56);
  keys.forEach((key,i)=>assert.equal(final[i],key));assert.deepEqual(f.keys,[]);
});

test('the registered Dev Spiral board keeps the selected definition and original key grid through superseded pickers and reverse launch',async t=>{
  const {createFeatureKeyboard}=await import('../plate/feature-keyboard.js');
  const {openSpiralChallenges}=await import('../plate/spiral-challenges.js');
  const {createSpiralChallenges}=await import('../plate/spiral-challenge-store.js');
  const {createSpiralPortals}=await import('../plate/spiral-portals.js');
  const {createRaceRecords}=await import('../plate/race-records.js');
  const {createPlateGame}=await import('../plate/plate-runtime.js');
  const values=new Map(),storage={get length(){return values.size;},key:i=>[...values.keys()][i],
    getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const spiralPortals=createSpiralPortals(storage,createRaceRecords(storage),assert.fail);
  const game=createPlateGame(null,{spiralPortals,requestFrame:()=>0,cancelFrame(){}});
  t.after(()=>game.destroy());game.start({mode:'play'});
  const catalog=createSpiralChallenges(storage,()=>game.getState().map);
  const discarded=catalog.save({code:'1,600,320>1,693,320',name:'Earlier'});
  const selected=catalog.save({code:'1,620,320>1,694,320',name:'Current'});
  values.clear();
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const entry=ui.slice(ui.indexOf('function openSpiralBoards('),ui.indexOf('function openMuseumAssessments('));
  const spec=ui.match(/\{id:'spiral-boards',.*?run:openSpiralBoards\}/)[0];
  const pickers=[],browser={document:{createElement:()=>({click(){pickers.push(this);}})}};
  const app=runInNewContext(entry+'\n('+spec+')',{
    game,spiralPortals,world:{status:()=>({})},localCourtyard:()=>true,raceTime:String,raceStorage:storage,
    panel:{open:false},commandBoard:true,openDialog:assert.fail,spiralPanel:assert.fail,toast(){},
    closeDialog:()=>f.board.close(),takeControl:()=>game.takeControl(),
    startFeature:title=>({...feature.begin(title),game,releaseInputs:()=>f.board.releaseInputs(),toast:assert.fail}),
    openSpiralChallenges:(ctx,opts)=>openSpiralChallenges(ctx,{...opts,browser})
  });
  const f=fixture(new Map(),undefined,[app]),feature=createFeatureKeyboard(f.root,()=>f.board,assert.fail);
  const grid=f.panel.querySelector('.cb-grid'),keys=grid.querySelectorAll('.cb-key');
  function press(...commands){
    for(const id of commands){
      const cap=f.command(id);assert.ok(cap&&!cap.disabled&&!cap.hidden,id);
      const event={target:f.canvas,code:cap.dataset.code};
      f.win.emit('keydown',event);f.win.emit('keydown',{...event,repeat:true});f.win.emit('keyup',event);
    }
  }
  f.board.openMenu();press('app.spiral-boards','import');
  let finish;pickers[0].files=[{text:()=>new Promise(resolve=>{finish=resolve;})}];
  const earlier=pickers[0].onchange();press('import');
  finish(JSON.stringify(discarded));await earlier;
  assert.equal(values.size,0);assert.equal(pickers.length,2);
  pickers[1].files=[new Blob([JSON.stringify(selected)])];await pickers[1].onchange();
  assert.deepEqual(catalog.open(selected.id),selected);assert.equal(values.size,1);
  press('progress','back','open','saved-'+selected.id);
  assert.equal(spiralPortals.active,null);assert.equal(spiralPortals.visitedCount,0);
  assert.equal(spiralPortals.earnedCount(),0);assert.equal(spiralPortals.best(selected.code),undefined);
  press('reverse');assert.equal(spiralPortals.active.code,'1,694,320>1,620,320');
  assert.equal(game.getState().actor.x,694);assert.equal(f.board.blocking,false);
  assert.equal(feature.active,false);assert.equal(f.root.querySelectorAll('.command-board').length,1);
  const after=grid.querySelectorAll('.cb-key');assert.equal(after.length,56);
  keys.forEach((cap,i)=>assert.equal(cap,after[i]));assert.deepEqual(f.keys,[]);
});

function mountedSearch(t){
  const f=fixture(),{doc,board}=f,observers=[];
  const original=globalThis.MutationObserver;
  globalThis.MutationObserver=class {
    constructor(callback){this.callback=callback;observers.push(this);}
    observe(node){this.node=node;}
    disconnect(){this.node=null;}
  };
  t.after(()=>{if(original)globalThis.MutationObserver=original;else delete globalThis.MutationObserver;});
  const dialog=doc.createElement('dialog'),body=doc.createElement('section'),title=doc.createElement('h2');
  title.textContent='Messages';dialog.append(title,body);f.root.append(dialog);
  body.contains=node=>node.closest('section')===body;
  doc.getElementById=()=>title;
  const search=createDialogCommandSearch(dialog,body,board,()=>[],assert.fail);
  const field=label=>{
    const el=doc.createElement('textarea');el.value=label;el.setAttribute('aria-label',label);
    Object.defineProperty(el,'isConnected',{get:()=>body.contains(el)});
    return el;
  };
  const draft=field('Draft message');body.append(draft);dialog.open=true;draft.focus();
  dialog.emit('keydown',{code:'F4',target:draft,stopPropagation(){}});
  const query=doc.activeElement;query.value='Draft';query.emit('input');
  f.win.emit('keydown',{code:'Enter',target:query});
  const key=f.command('dialog.field-0');
  assert.ok(key&&key===f.cap('KeyQ'));assert.equal(search.active,true);
  f.panel.emit('pointerdown',{target:key,pointerId:7});
  const update=()=>observers.find(o=>o.node===body).callback();
  const release=()=>{doc.hit=key;f.win.emit('pointerup',{target:f.panel,pointerId:7});};
  return {...f,field,body,draft,search,key,update,release};
}

test('mounted Search drops a held result when a new field inherits its ID and label',t=>{
  const f=mountedSearch(t),next=f.field('Draft message');
  f.body.replaceChildren(next);f.update();f.release();
  assert.equal(f.search.active,true,'The replacement must wait for a fresh press');
  assert.ok(f.doc.activeElement!==next);
  tapKey(f,f.key);
  assert.equal(f.search.active,false);assert.ok(f.doc.activeElement===next);
  assert.deepEqual(f.keys,[]);
});

test('mounted Search drops a contact if a new first field moves the original down',t=>{
  const f=mountedSearch(t),next=f.field('Draft heading');
  f.body.replaceChildren(next,f.draft);f.update();f.release();
  assert.equal(f.search.active,true,'An inserted row cannot take the pending selection');
  assert.equal(caption(f.key),'Draft heading');
  tapKey(f,f.command('dialog.field-1'));
  assert.ok(f.doc.activeElement===f.draft);assert.equal(f.search.active,false);
});

test('mounted Search still focuses the same held field across an unrelated update',t=>{
  const f=mountedSearch(t);
  f.body.append(f.doc.createElement('p'));f.update();f.board.refresh();f.release();
  assert.equal(f.search.active,false);assert.ok(f.doc.activeElement===f.draft);
  assert.equal(f.draft.value,'Draft message');assert.deepEqual(f.keys,[]);
});

function widgetWindow(f,width,height){
  f.root.clientWidth=f.win.innerWidth=width;
  f.root.clientHeight=f.win.innerHeight=height;
  f.win.emit('resize');
}

function widgetDrag(f,group,dx,dy,grip=false,detour=false){
  const target=grip?group.querySelector('.cb-widget-grip'):group;
  const read=axis=>parseFloat(group.style['--hud-'+axis])/100;
  const x=Math.round((read('x')+(grip?read('w')/2:0))*f.root.clientWidth);
  const y=Math.round((read('y')+(grip?read('h')/2:0))*f.root.clientHeight);
  const event=(type,a,b)=>group.emit(type,{target,pointerId:13,clientX:x+a,clientY:y+b});
  event('pointerdown',0,0);
  if(detour)event('pointermove',45,41);
  event('pointermove',dx,dy);event('pointerup',dx,dy);
}

for(const [direction,dx,dy] of [['horizontal',39,0],['vertical',0,33],['return to start',0,0]]){
  test('widget grip preserves the untouched axis after window shrink and reload · '+direction,()=>{
    const f=fixture(),memory=f.memory;
    const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
    const group=()=>f.root.querySelector('.cb-layout-stage').querySelector('.cb-widget');
    const saved=()=>JSON.parse(memory.get('max.command-board.v1')).hud.landscape['arcade.second']['widget-1'];
    widgetWindow(f,1920,1080);
    f.board.openLayout(undefined,'play.up');hit('F12');
    widgetDrag(f,group(),119,-64);
    widgetDrag(f,group(),-28,-20,true);
    const before=saved();
    widgetWindow(f,642,398);
    assert.deepEqual(saved(),before);
    assert.ok(before.w*642<26&&before.h*398<26);
    widgetDrag(f,group(),dx,dy,true,true);
    const after=saved();
    if(!dx)assert.deepEqual([after.w,after.x],[before.w,before.x]);
    if(!dy)assert.deepEqual([after.h,after.y],[before.h,before.y]);
    assert.ok(Math.abs((after.w-before.w)*642-dx)<1e-8);
    assert.ok(Math.abs((after.h-before.h)*398-dy)<1e-8);
    assert.ok(Math.abs((after.x-before.x)*2*642-dx)<1e-8);
    assert.ok(Math.abs((after.y-before.y)*2*398-dy)<1e-8);
    widgetWindow(f,1920,1080);bumperBack(f);
    const fresh=fixture(memory);widgetWindow(fresh,1920,1080);
    for(const board of [f,fresh]){
      const live=board.root.querySelector('.cb-widget');
      for(const axis of ['x','y','w','h'])assert.equal(live.style['--hud-'+axis],100*after[axis]+'%');
      assert.deepEqual(live.children.map(key=>key.dataset.code),['KeyW']);
    }
  });
}

for(const [axis,less,more] of [['w','F5','F6'],['h','F7','F8']]){
  test('widget size minus cannot enlarge a saved '+axis+' below the narrow window minimum',()=>{
    const f=fixture(),hit=code=>f.win.emit('keydown',{code,target:f.canvas});
    const saved=()=>JSON.parse(f.memory.get('max.command-board.v1')).hud.landscape['arcade.second']['widget-1'];
    widgetWindow(f,1920,1080);
    f.board.openLayout(undefined,'play.up');hit('F12');
    widgetDrag(f,f.root.querySelector('.cb-widget'),-28,-20,true);
    const original=saved();
    widgetWindow(f,642,398);
    hit(less);assert.deepEqual(saved(),original);
    hit(more);
    const grown=saved();
    assert.equal(grown[axis],Math.round((original[axis]+.005)*1000)/1000);
    assert.deepEqual({...grown,[axis]:original[axis]},original);
    bumperBack(f);
    const fresh=fixture(f.memory);widgetWindow(fresh,1920,1080);
    assert.equal(fresh.win.MAXCommandBoard.loadoutBox('widget-1')[axis],grown[axis]);
  });
}

test('resized clone keeps a nested command on its saved key page through loadout changes and reload',()=>{
  const memory=new Map(),opened=[];
  const create=()=>fixture(memory,undefined,[],()=>[{id:'page.notes.order',label:'Note order',searchOnly:true,run(){
    f.board.openPage({id:'notes',title:'Notes',items:[{id:'order',label:'Order',choices:true,run(){
      opened.push('order');f.board.openPage({id:'order',title:'Order',items:[]});
    }}]});
    f.board.locateCommand('notes','order');
  }}]);
  let f=create();
  const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  const layouts=()=>{f.board.openRemap();hit('F3');};
  const pick=name=>tapKey(f,choices(f).find(key=>caption(key)===name));
  const select=code=>{const cap=f.cap(code);cap.closest('.cb-layout-keyboard').emit('click',{target:cap});};
  const group=()=>f.root.querySelector('[data-id="widget-1"]');
  widgetWindow(f,1920,1080);layouts();
  const name=f.root.querySelector('input');name.value='Notes layout';
  f.win.emit('keydown',{target:name,code:'Enter'});
  f.board.openRemap();hit('KeyI');
  const query=f.doc.activeElement;query.value='Note order';query.emit('input');pick('Note order');
  f.board.openLayout();hit('F12');select('KeyI');hit('Insert');
  widgetDrag(f,group(),-450,-21,true);
  const before=f.win.MAXCommandBoard.loadoutBox('widget-1');
  widgetWindow(f,768,432);hit('F1');select('KeyI');hit('F12');hit('F2');
  widgetDrag(f,group(),2,0,true);bumperBack(f);
  layouts();pick('Page 1');assert.equal(group().querySelector('[data-code=KeyI]'),null);
  layouts();pick('Notes layout');assert.deepEqual(opened,[]);
  f=create();widgetWindow(f,1920,1080);
  const after=f.win.MAXCommandBoard.loadoutBox('widget-1');
  assert.equal(after.h,before.h);assert.equal(after.y,before.y);
  assert.ok(Math.abs((after.w-before.w)*768-2)<1e-8);
  const target=group().querySelector('[data-code=KeyI]'),widgets=f.root.querySelector('.cb-widgets');
  assert.equal(target.dataset.command,'app.page.notes.order');
  widgets.emit('pointerdown',{target,pointerId:9});f.doc.hit=target;f.win.emit('pointerup',{pointerId:9});
  assert.deepEqual(opened,['order']);assert.equal(f.board.pageId,'order');
  assert.equal(f.root.querySelectorAll('.cb-grid').length,1);
});

test('Search modifiers keep their pressed state through query edits and the results face',()=>{
  const f=fixture(largeLayout()),tap=code=>tapKey(f,f.cap(code)),pressed=code=>f.cap(code).getAttribute('aria-pressed');
  f.board.openSearch();
  const field=f.root.querySelector('.cb-search');
  Object.assign(field,{
    dispatchEvent(e){this.emit(e.type);return true;},
    setRangeText(text,a,b){this.value=this.value.slice(0,a)+text+this.value.slice(b);this.selectionStart=this.selectionEnd=a+text.length;}
  });
  tap('CapsLock');tap('KeyA');
  const afterEdit=pressed('CapsLock');
  tap('KeyB');tap('ShiftLeft');tapKey(f,f.command('board.typing'));
  assert.equal(pressed('CapsLock'),null);
  tapKey(f,f.command('board.typing'));
  const returned=['CapsLock','ShiftLeft','ShiftRight'].map(pressed);
  tap('KeyC');
  assert.equal(field.value,'ABc');
  assert.equal(afterEdit,'true');
  assert.deepEqual(returned,['true','true','true']);
  assert.equal(pressed('CapsLock'),'true');
  assert.equal(pressed('ShiftLeft'),'false');
  tap('CapsLock');tap('KeyD');
  assert.equal(field.value,'ABcd');
  assert.equal(pressed('CapsLock'),'false');
});

test('A mounted field retains its own toggled and held modifiers on resize, then releases them on return',()=>{
  const f=fieldFixture(true,true),field=f.field(''),pressed=code=>f.cap(code).getAttribute('aria-pressed');
  f.board.openField(field);
  f.tap('CapsLock');f.win.emit('resize');
  const locked=pressed('CapsLock');
  f.tap('KeyA');
  f.press('ShiftRight',4);f.win.emit('resize');
  const held=['ShiftLeft','ShiftRight'].map(pressed);
  f.tap('KeyB');f.release(4);
  assert.equal(field.value,'Ab');
  assert.equal(locked,'true');
  assert.deepEqual(held,['true','true']);
  assert.equal(pressed('ShiftRight'),'false');
  f.board.back();
  assert.equal(f.board.pageId,'nested');
  for(const code of ['ShiftLeft','ShiftRight','CapsLock'])assert.equal(pressed(code),null);
});

// Both faces retain the same physical keys, bindings and press tokens.
const visibleCodes=panel=>panel.querySelectorAll('.cb-key').filter(k=>!k.hidden&&!k.hasAttribute('data-concealed')).map(k=>k.dataset.code);
const childOf=f=>f.panel.querySelector('[data-instance]');
const commandPage=(n,run=()=>{},props={})=>({id:'car',title:'Car mode',keyboard:'car.car',refreshKey:'car',
  items:Array.from({length:n},(_,i)=>({id:'action.'+i,targetId:i,label:'Action '+i,run:()=>run(i)})),...props});
function sizeBoard(f,w=360,h=780){
  f.root.clientWidth=f.win.innerWidth=w;f.root.clientHeight=f.win.innerHeight=h;
  f.win.emit('resize');return f;
}
function contact(f,key,id=5,release=key,end='pointerup'){
  f.panel.emit('pointerdown',{target:key,pointerId:id});
  f.doc.hit=release;f.win.emit(end,{target:release,pointerId:id});
}

test('Full and scene keep the same play commands, zoom signs and original hardware slots',()=>{
  const saved={'play.arcade':{'play.up':'Digit8','play.clutch':'KeyG','play.zoomOut':'Minus','play.zoomIn':'Equal'}};
  const memory=new Map([['max.command-board.v1',JSON.stringify({layouts:saved})]]);
  const f=fixture(memory,undefined,[],undefined,['zoomOut','zoomIn','camera','mapVisibility','mapFocus','dash','jump']);
  f.context({keys:['up','left','down','right','clutch','crawl','mapVisibility','camera','mapFocus','jump','dash','zoomIn','zoomOut']});
  f.board.openFull();
  const ids=()=>f.panel.querySelectorAll('[data-command]').map(k=>[k.dataset.code,k.dataset.command]);
  const full=ids();
  assert.equal(visibleCodes(f.panel).length,54);
  f.board.toggleKeys();
  assert.deepEqual(ids(),full);
  assert.equal(visibleCodes(f.panel).length,full.length);
  assert.deepEqual([...'GZXCV'].map(c=>f.cap('Key'+c).querySelector('kbd').textContent),[...'GZXCV']);
  for(const [action,source,mark] of [['zoomIn','Equal','+'],['zoomOut','Minus','−']]){
    const key=f.command('play.'+action);
    assert.equal(key.dataset.code,source);assert.equal(key.dataset.source,undefined);
    assert.equal(key.querySelector('.cb-key-name').dataset.icon,mark);
    assert.ok(!f.cap(source).hidden);
    contact(f,key,6,null,'pointercancel');
    assert.deepEqual(f.keys.slice(-2),[[action,true,'pointer:6'],[action,false,'pointer:6']]);
    assert.equal(key.hasAttribute('data-held'),false);
  }
  assert.equal(f.command('play.up').dataset.code,'Digit8');
  for(const visible of [54,full.length]){
    f.board.toggleKeys();
    assert.equal(visibleCodes(f.panel).length,visible);
    const code=f.command('play.up').dataset.code;
    assert.equal(code,'Digit8');
    for(const type of ['keydown','keyup'])f.win.emit(type,{code,target:f.canvas});
    assert.deepEqual(f.keys.slice(-2),[['up',true,'key:'+code],['up',false,'key:'+code]]);
  }
  assert.deepEqual(JSON.parse(memory.get('max.command-board.v1')).layouts,saved);
});

test('a saved digit never borrows a hidden letter or intercepts an input',()=>{
  const memory=new Map([['max.command-board.v1',JSON.stringify({layouts:{'play.arcade':{'play.up':'Digit8'}}})]]);
  const f=fixture(memory);
  f.board.openFull();
  const up=f.command('play.up'),letter=up.dataset.code,input=f.doc.createElement('input');
  assert.equal(f.cap('F2'),null);
  assert.equal(f.command('board.apps'),f.cap('Backquote'));
  const pair=(code,target=f.canvas)=>{
    for(const type of ['keydown','keyup'])f.win.emit(type,{code,target});
  };
  assert.equal(letter,'Digit8');
  pair('KeyI',input);pair(letter,input);
  assert.equal(f.panel.dataset.view,'play');assert.deepEqual(f.keys,[]);
  pair(letter);
  assert.deepEqual(f.keys,[['up',true,'key:'+letter],['up',false,'key:'+letter]]);
  f.board.close();f.keys.length=0;
  pair('KeyI');assert.deepEqual(f.keys,[]);
  pair('Digit8');assert.deepEqual(f.keys,[['up',true,'key:Digit8'],['up',false,'key:Digit8']]);
});

test('explicit Full and the saved typing layout stay independent and never expose Escape',()=>{
  const f=fixture();
  f.board.openSearch();assert.ok(f.cap('Digit5').hidden);
  for(const code of ['F5','ArrowRight','Insert','Delete','Escape','ControlRight'])assert.equal(f.cap(code),null);
  f.reformat();tapKey(f,f.command('board.extended'));
  const g=fixture(f.memory);g.board.openSearch();
  assert.equal(visibleCodes(g.panel).length,56);assert.ok(!g.cap('Digit5').hidden);
  for(const code of ['F5','ArrowRight','Insert','Delete','Escape','ControlRight'])assert.equal(g.cap(code),null);
  g.reformat();tapKey(g,g.command('board.extended'));g.board.openSearch();
  const compact=visibleCodes(g.panel);
  assert.ok(compact.includes('Enter')&&compact.includes('Backspace')&&!compact.includes('F5'));
  g.board.openLayout();assert.equal(g.cap('Escape'),null);
  g.board.back();assert.deepEqual(visibleCodes(g.panel),compact);
});

test('Backspace corrects one grapheme, native edits stay native, and only bumper Back dismisses',()=>{
  for(const extended of [false,true]){
    const f=fieldFixture(true,extended),field=f.field('a🚀');
    f.board.openField(field);
    assert.equal(f.cap('Backspace').dataset.qkey,'Erase');
    assert.equal(f.cap('Backspace').dataset.command,undefined);
    assert.ok(!f.cap('Enter').hidden&&!f.cap('Enter').disabled);
    assert.equal(f.cap('Enter').dataset.qkey,'Enter');
    assert.ok(!f.panel.querySelector('[data-edit]'));
    f.tap('Backspace');assert.equal(field.value,'a');
    assert.deepEqual(field.events,['beforeinput','input']);f.tap('KeyE');
    assert.equal(field.value,'ae');assert.ok(f.board.editingField===field);
    for(const code of ['Escape','Backspace','Unidentified']){
      f.win.emit('keydown',{code,key:code==='Escape'?code:'Backspace',target:field,preventDefault:assert.fail});
      assert.ok(f.board.editingField===field);
    }
    bumperBack(f);assert.equal(f.board.pageId,'nested');
    assert.equal(field.value,'ae');assert.equal(f.board.editingField,null);
    assert.equal(f.cap('Backspace').dataset.command,undefined);
    assert.ok(f.cap('Backspace').hidden&&f.cap('Backspace').disabled);
    assert.deepEqual(f.keys,[]);
  }
});

test('Car and Comma use separate reduced instances from the same layout with a single hardware owner',async()=>{
  const {createFeatureKeyboard}=await import('../plate/feature-keyboard.js');
  const f=sizeBoard(fixture()),deck=createFeatureKeyboard(f.root,()=>f.board,assert.fail);
  const owner=f.win.MAXCommandBoard.current(f.doc),calls=[];
  for(const [kind,id,count] of [['car','car',1],['car','car-map',2],['comma','passapp-source',5]]){
    const page=commandPage(count,i=>calls.push(i),{id});delete page.keyboard;
    const ctx=deck.begin(kind,kind);ctx.show(page);
    const child=childOf(f);
    assert.equal(child.dataset.instance,kind+'.'+id);
    assert.equal(child.querySelectorAll('.cb-key').length,count);
    assert.equal(f.root.querySelectorAll('.command-board').length,2);
    assert.equal(f.win.listeners.get('keydown').length,1);
    assert.ok(f.win.MAXCommandBoard.current(f.doc)===owner);
    assert.ok(!child.querySelector('[data-command="board.back"]'));
    const action=f.command('action.0');
    assert.ok(action.closest('.command-board')===child);
    assert.ok(action.querySelector('.wire-cap'));
    contact(f,action);assert.deepEqual(calls,[0]);calls.length=0;
    f.win.emit('keydown',{target:f.canvas,code:action.dataset.code});
    f.win.emit('keyup',{target:f.canvas,code:action.dataset.code});
    assert.deepEqual(calls,[0]);calls.length=0;
    assert.equal(f.command('board.back'),null);bumperBack(f);
    assert.equal(childOf(f),null);assert.equal(f.panel.dataset.view,'apps');
    f.board.close();
  }
  assert.deepEqual(f.keys,[]);
});

test('narrow Comma labels distinguish adjacent controls without changing meaning or callbacks',async()=>{
  const {createFeatureKeyboard}=await import('../plate/feature-keyboard.js');
  const f=sizeBoard(fixture()),ctx=createFeatureKeyboard(f.root,()=>f.board,assert.fail).begin('PassApp','comma');
  const actions=[],commands=[
    ['pair','Disconnect Comma','Disconnect'],['foot','Continue on foot','On foot'],
    ['export','Export fitted drive','Export fit'],['export-observations','Export original observations','Original'],
    ['next-range','Next 512 originals','Next 512'],['previous-range','Previous 512 originals','Prev 512']
  ];
  ctx.show({id:'passapp-source',title:'Comma connection',
    items:commands.map(([id,label])=>({id,label,run:()=>actions.push(id)}))});
  for(const [id,label,short] of commands){
    const cap=f.command(id);
    assert.ok(cap&&cap.closest('.command-board')===childOf(f));
    assert.equal(caption(cap),label);
    assert.ok(cap.getAttribute('aria-label').includes(label));
    assert.equal(cap.querySelector('.cb-key-name').dataset.brief,short);
    contact(f,cap);
  }
  assert.deepEqual(actions,commands.map(([id])=>id));
});

test('Comma cancels a pressed Connect when the same key becomes Disconnect',async()=>{
  const {createFeatureKeyboard}=await import('../plate/feature-keyboard.js');
  const f=sizeBoard(fixture()),calls=[],link={};
  const ctx=createFeatureKeyboard(f.root,()=>f.board,assert.fail).begin('PassApp','comma');
  const show=label=>ctx.show({id:'passapp-source',refreshKey:link,title:'Comma connection',
    items:[{id:'pair',label,run:()=>calls.push(label)}]});
  show('Connect paired Comma');
  const target=f.command('pair');
  f.panel.emit('pointerdown',{pointerId:8,target});
  show('Disconnect Comma');
  assert.ok(f.command('pair')===target);
  f.doc.hit=target;f.win.emit('pointerup',{pointerId:8});assert.deepEqual(calls,[]);
  contact(f,target);assert.deepEqual(calls,['Disconnect Comma']);
});

test('the compact search correction removes one grapheme or only the current selection',()=>{
  const f=fixture();f.win.Intl=Intl;f.board.openSearch();
  const input=f.doc.activeElement,value='query ✍🏽';
  Object.assign(input,{value,selectionStart:value.length,selectionEnd:value.length,
    setRangeText(text,a,b){this.value=this.value.slice(0,a)+text+this.value.slice(b);},
    dispatchEvent(e){this.emit(e.type);}});
  input.emit('input');
  const erase=f.cap('Backspace');
  assert.ok(erase&&!erase.hidden);
  tapKey(f,erase);assert.equal(input.value,'query ');
  input.selectionStart=1;input.selectionEnd=5;
  tapKey(f,erase);assert.equal(input.value,'q ');
  assert.equal(f.panel.dataset.view,'search');assert.deepEqual(f.keys,[]);
});

test('changing a held live target or leaving its child cancels the contact, and a stable repaint runs once',()=>{
  const f=fixture(),calls=[];
  const paint=(target,count=2)=>{
    const page=commandPage(count,i=>calls.push([i,target]));page.items[0].targetId=target;
    f.board.openPage(page);
  };
  const down=id=>f.panel.emit('pointerdown',{pointerId:id,target:f.command('action.0')});
  const up=id=>{f.doc.hit=f.command('action.0');f.win.emit('pointerup',{pointerId:id});};
  paint('nearby');down(1);paint('confirmed');up(1);assert.deepEqual(calls,[]);
  down(2);paint('confirmed');up(2);up(2);assert.deepEqual(calls,[[0,'confirmed']]);
  down(3);paint('confirmed',1);up(3);
  down(4);f.win.emit('blur');up(4);
  down(5);f.win.emit('pointercancel',{pointerId:5});up(5);
  down(6);f.board.close();paint('confirmed');up(6);
  assert.deepEqual(calls,[[0,'confirmed']]);
});

test('each compact child page preserves all 47 choices and the original command location at phone sizes',()=>{
  for(const [w,h] of [[320,568],[360,780],[568,320],[640,360],[780,360],[832,384],[1440,900]]){
    const f=sizeBoard(fixture(),w,h),seen=new Set(),runs=[];
    f.board.openPage(commandPage(47,i=>runs.push(i),{id:'passapp-replay',keyboard:'comma.passapp-replay'}));
    for(let turn=0;turn<12;turn++){
      const child=childOf(f),keys=child.querySelectorAll('.cb-key');
      assert.deepEqual(frameValues(child),[0,0,...frameValues(f.panel).slice(2)]);
      const grid=child.querySelector('.cb-grid');
      assert.equal(grid.children.length,5);
      assert.equal(Number(grid.style['--cb-units']),f.win.MAXKeyboardLayout.width);
      for(const cap of keys){
        const key=f.win.MAXKeyboardLayout.rows.flat().find(k=>k.code===cap.dataset.code);
        assert.equal(Number(cap.style['--cb-x']),key.x);
        assert.equal(Number(cap.style['--cb-width']),key.width);
        assert.equal(grid.children.indexOf(cap.parentElement),f.win.MAXKeyboardLayout.rows.findIndex(row=>row.includes(key)));
      }
      assert.ok(visibleCodes(f.panel).every(code=>code!=='Escape'&&f.win.MAXKeyboardLayout.rows.flat().some(key=>key.code===code)));
      for(const key of keys){assert.ok(!seen.has(key.dataset.command));seen.add(key.dataset.command);}
      const next=f.command('board.next-page');if(!next)break;
      contact(f,next);
    }
    assert.equal(seen.size,47);
    assert.ok(f.board.locateCommand('passapp-replay','action.0'));
    assert.ok(f.doc.activeElement===f.command('action.0'));
    assert.ok(f.board.locateCommand('passapp-replay','action.46'));
    contact(f,f.command('action.46'));assert.deepEqual(runs,[46]);
  }
});

function placeKeyboard(f){
  assert.ok(!f.panel.querySelector('[data-adjust]'));
  if(f.board.editingField){
    if(!f.command('board.apps'))f.board.toggleKeys();
    const menu=f.command('board.apps');
    assert.equal(menu.dataset.code,'Backquote');
    tapKey(f,menu);
  }else f.win.MAXCommandBoard.current(f.doc).bumperInput('board.apps','bumper:tap','click');
  tapKey(f,f.command('board.reformat'));
  tapKey(f,f.command('board.grid'));
  const editor=f.root.querySelector('.cb-placement');assert.ok(editor);
  return editor;
}
function dragFrame(editor,index,dx,dy,resize=false,end='pointerup'){
  const el=editor.querySelectorAll('.cb-frame')[index];
  const target=resize?el.querySelector('.cb-widget-grip'):el;
  el.emit('pointerdown',{target,pointerId:77,clientX:30,clientY:40});
  el.emit('pointermove',{target,pointerId:77,clientX:30+dx,clientY:40+dy});
  if(end)el.emit(end,{target,pointerId:77});
  return el;
}
function pressEditor(editor,code){
  editor.querySelector('[data-code="'+code+'"]').emit('click');
}
const frameValues=node=>['left','top','width','height'].map(k=>parseFloat(node.style[k]));
test('one bumper press changes the face without moving any slot, dropping a hold or moving the bumper',()=>{
  for(const [w,h] of [[320,568],[360,780],[390,844],[780,360],[844,390],[1280,720]]){
    const f=bumperFixture();
    f.win.navigator={userAgentData:{mobile:w<1000}};
    sizeBoard(f,w,h);f.wake(88,226,'touch');
    const press=()=>f.find('keyboard').emit('click');
    const bumper=()=>[f.bar.style.left,f.bar.style.top];
    const pose=bumper();
    const slots=()=>f.panel.querySelectorAll('.cb-key').map(k=>[
      k.dataset.code,k.dataset.command,k.parentElement.parentElement.children.indexOf(k.parentElement),
      ...['--cb-x','--cb-width','--cb-dx','--cb-dy','--cb-edited-w','--cb-edited-h'].map(v=>k.style[v])
    ]);
    f.win.emit('keydown',{code:'KeyW',target:f.canvas});
    press();
    const full=slots(),frame=frameValues(f.panel),[x,y,width,height]=frame;
    assert.equal(visibleCodes(f.panel).length,54);
    assert.ok(x>=0&&y>=0&&x+width<=w&&y+height<=h);
    assert.deepEqual(bumper(),pose);
    press();
    assert.deepEqual(slots(),full);
    assert.equal(visibleCodes(f.panel).length,full.filter(row=>row[1]).length);
    assert.deepEqual(frameValues(f.panel),frame);
    assert.deepEqual(bumper(),pose);
    assert.deepEqual(f.keys,[['up',true,'key:KeyW']]);
    f.win.emit('keyup',{code:'KeyW',target:f.canvas});
    assert.deepEqual(f.keys.at(-1),['up',false,'key:KeyW']);
    assert.ok(f.bar.querySelector('button[data-command="board.back"]'));
    bumperBack(f);assert.ok(!f.board.visible);
  }
});

test('Grid tools retain Full positions, complete labels and actions even when the edited keyboard leaves the screen',()=>{
  const slots=[['KeyR','Reset'],['KeyX','Cancel'],['Enter','Done']];
  for(const [w,h] of [[320,568],[390,844],[780,360],[844,390],[1280,720]]){
    const f=bumperFixture();
    f.win.navigator={userAgentData:{mobile:w<1000}};
    sizeBoard(f,w,h);f.wake(88,226,'touch');f.find('keyboard').emit('click');
    const bumper=()=>[f.bar.style.left,f.bar.style.top],pose=bumper();
    const before=frameValues(f.panel);
    const geometry=grid=>{
      const rows=grid.querySelectorAll('.cb-row');
      return [grid.hasAttribute('data-packed'),grid.style['--cb-units'],rows.length,...slots.map(([code])=>{
        const cap=grid.querySelector('[data-code="'+code+'"]');
        return [rows.indexOf(cap.parentElement),cap.style['--cb-x'],cap.style['--cb-width'],
          cap.dataset.profile,cap.className,!!cap.querySelector('.wire-cap')];
      })];
    };
    const full=geometry(f.panel.querySelector('.cb-grid'));
    function grid(){
      const editor=placeKeyboard(f),tools=editor.querySelector('.command-board');
      assert.deepEqual(geometry(tools.querySelector('.cb-grid')),full);
      assert.deepEqual(frameValues(tools).slice(2),before.slice(2));
      assert.equal(tools.querySelectorAll('.cb-key').length,3);
      for(const [code,label] of slots){
        const cap=tools.querySelector('[data-code="'+code+'"]');
        assert.equal(caption(cap),label);
        assert.equal(cap.getAttribute('aria-label'),label);
        assert.ok(!cap.hidden&&!cap.disabled);
        assert.equal(!!cap.querySelector('kbd').hidden,false);
      }
      return editor;
    }
    const cancel=grid();dragFrame(cancel,0,0,-72);pressEditor(cancel,'KeyX');
    assert.deepEqual(frameValues(f.panel),before);
    const move=grid();dragFrame(move,0,2*w,2*h,true);dragFrame(move,0,-5*w,-5*h);
    pressEditor(move,'Enter');
    const [x,y,width,height]=frameValues(f.panel);
    assert.ok(width>w&&height>h&&x+width<0&&y+height<0);
    const reset=grid();pressEditor(reset,'KeyR');pressEditor(reset,'Enter');
    assert.deepEqual(frameValues(f.panel),before);
    assert.deepEqual(bumper(),pose);
  }
});

test('Grid on a field preserves the draft, cursor, editor, submission and page lifetime',()=>{
  const f=sizeBoard(fieldFixture()),field=f.field('riXa');
  let closes=0,submits=0;
  f.board.openPage({id:'name',title:'Name',items:[],onClose(){closes++;}});
  field.setSelectionRange(2,3);
  f.board.openField(field,()=>f.board.close(),()=>submits++);
  const before=frameValues(f.panel);
  const editor=placeKeyboard(f);
  dragFrame(editor,0,0,-72);bumperBack(f);
  assert.equal(closes,0);
  assert.ok(f.board.editingField===field);
  assert.deepEqual([field.value,field.selectionStart,field.selectionEnd],['riXa',2,3]);
  assert.notDeepEqual(frameValues(f.panel),before);
  f.tap('Backspace');assert.equal(field.value,'ria');
  f.tap('Enter');assert.equal(submits,1);
  bumperBack(f);assert.equal(closes,1);
});

test('deliberate oversize and fully offscreen Grid placements persist until Reset',()=>{
  const f=sizeBoard(fixture());
  f.board.openFull();
  const initial=frameValues(f.panel);
  const editor=placeKeyboard(f);
  dragFrame(editor,0,560,1000,true);
  dragFrame(editor,0,-2160,-3120);
  bumperBack(f);
  const custom=frameValues(f.panel),[x,y,w,h]=custom;
  assert.ok(w>360&&h>780&&x+w<0&&y+h<0);
  f.board.toggleKeys();assert.deepEqual(frameValues(f.panel),custom);
  const restored=sizeBoard(fixture(f.memory));restored.board.openFull();
  assert.deepEqual(frameValues(restored.panel),custom);
  const reset=placeKeyboard(restored);pressEditor(reset,'KeyR');bumperBack(restored);
  assert.deepEqual(frameValues(restored.panel),initial);
});

test('grid placement commits the selected child only, keeps hardware idle and round-trips plain geometry',()=>{
  const f=sizeBoard(fixture()),runs=[];
  f.board.openPage(commandPage(2,i=>runs.push(i)));
  const before=frameValues(childOf(f)),base=frameValues(f.panel);
  const old=f.command('action.1');
  f.panel.emit('pointerdown',{target:old,pointerId:21});
  const editor=placeKeyboard(f);
  assert.equal(f.win.MAXCommandBoard.editing,true);assert.equal(f.board.pageId,'car');
  assert.equal(editor.dataset.selected,'car.car');assert.equal(editor.querySelectorAll('.cb-frame').length,2);
  f.doc.hit=old;f.win.emit('pointerup',{pointerId:21});
  contact(f,old);f.win.MAXCommandBoard.current(f.doc).bumperInput('board.apps','bumper:action','click');
  for(const code of ['KeyW','Space','Escape'])f.win.emit('keydown',{target:f.canvas,code});
  assert.ok(f.win.MAXCommandBoard.editing);assert.deepEqual(runs,[]);assert.deepEqual(f.keys,[]);
  dragFrame(editor,1,0,-90,false,'pointercancel');
  assert.deepEqual(frameValues(childOf(f)),before);
  dragFrame(editor,1,0,-126);dragFrame(editor,1,-48,30,true);
  assert.deepEqual(frameValues(f.panel),base);assert.notDeepEqual(frameValues(childOf(f)),before);
  assert.equal(f.memory.size,0);
  bumperBack(f);
  assert.ok(!f.win.MAXCommandBoard.editing);assert.equal(f.board.pageId,'car');
  const edited=frameValues(childOf(f));
  const profile=JSON.parse(f.memory.get('max.command-board.v1'));
  const saved=profile.keyboards.portrait['arcade.second'];
  assert.deepEqual(Object.keys(saved),['car.car']);
  assert.deepEqual(Object.keys(saved['car.car']).sort(),['h','w','x','y']);
  assert.ok(Object.values(saved['car.car']).every(v=>Number.isFinite(v)&&v>0&&v<=1));
  assert.equal(profile.layouts,undefined);assert.equal(profile.hud,undefined);
  const g=sizeBoard(fixture(new Map([['max.command-board.v1',JSON.stringify({keyboards:profile.keyboards})]])));
  g.board.openPage(commandPage(2));assert.deepEqual(frameValues(childOf(g)),edited);
  g.board.openPage(commandPage(2,undefined,{keyboard:'comma.passapp-source',id:'passapp-source'}));
  assert.deepEqual(frameValues(childOf(g)),before);
  g.board.openPage(commandPage(2));g.win.ObservationMap={mode:'cinematic'};g.board.refresh(true);
  assert.deepEqual(frameValues(childOf(g)),before);
  g.win.ObservationMap.mode='second';g.board.refresh(true);
  assert.deepEqual(frameValues(childOf(g)),edited);
  const reset=placeKeyboard(g);pressEditor(reset,'KeyR');pressEditor(reset,'Enter');
  assert.deepEqual(frameValues(childOf(g)),before);
});

test('a position drag cannot survive rotation, owner suspension, blur or an explicit cancel',()=>{
  const f=sizeBoard(fixture());
  f.board.openFull();
  const before=frameValues(f.panel);
  let editor=placeKeyboard(f);
  dragFrame(editor,0,0,-150);pressEditor(editor,'KeyX');
  assert.deepEqual(frameValues(f.panel),before);assert.equal(f.memory.size,0);
  editor=placeKeyboard(f);dragFrame(editor,0,0,-120,false,null);
  f.win.emit('blur');assert.deepEqual(frameValues(f.panel),before);
  const old=dragFrame(editor,0,0,-120,false,null);sizeBoard(f,780,360);
  old.emit('pointermove',{pointerId:77,clientX:20,clientY:10});old.emit('pointerup',{pointerId:77});
  assert.equal(f.win.MAXCommandBoard.editing,false);assert.equal(f.memory.size,0);
  editor=placeKeyboard(f);dragFrame(editor,0,0,30);
  f.board.suspend();assert.equal(f.win.MAXCommandBoard.editing,false);
  assert.equal(f.memory.size,0);assert.deepEqual(f.keys,[]);
});

test('trimmed boards use the requested real caps and never commit across sibling instances',()=>{
  const f=fixture(),calls=[];
  const crop=codes=>f.win.MAXCommandBoard.spawnTrimmed(f.root,codes);
  const a=crop('Space'),b=crop(['KeyW','KeyS','Space']);
  const item=id=>({id,label:id,run:()=>calls.push(id)});
  a.show(item('visit'));b.show([item('drive'),item('exit'),item('board')]);
  assert.deepEqual(visibleCodes(a.panel),['Space']);assert.deepEqual(visibleCodes(b.panel),['KeyW','KeyS','Space']);
  const cap=node=>node.panel.querySelector('[data-code=Space]');
  a.panel.emit('pointerdown',{pointerId:4,target:cap(a)});f.doc.hit=cap(b);
  f.win.emit('pointerup',{pointerId:4});assert.deepEqual(calls,[]);
  b.panel.emit('click',{target:cap(b)});assert.deepEqual(calls,['board']);
  b.show([item('one')]);assert.deepEqual(visibleCodes(b.panel),['KeyW']);
  f.board.openFull();
  a.panel.emit('pointerdown',{pointerId:5,target:cap(a)});
  const editor=placeKeyboard(f);
  f.doc.hit=cap(a);f.win.emit('pointerup',{pointerId:5});
  assert.deepEqual(calls,['board']);
  pressEditor(editor,'KeyX');
  a.show(null);b.show(null);
  assert.equal(f.root.querySelectorAll('.command-board').length,1);
  assert.equal(f.win.listeners.get('keydown').length,1);
  assert.throws(()=>crop('Escape'));assert.throws(()=>crop('Backspace'));
});

test('compact paging retains reserved hardware remaps, including a later menu command and PageDown',()=>{
  const ids=[['action.46','Digit8'],['action.45','KeyW'],['action.44','PageDown']];
  const bindings={layouts:{'page.car':Object.fromEntries(ids)}};
  const memory=new Map([['max.command-board.v1',JSON.stringify(bindings)]]);
  const f=sizeBoard(fixture(memory)),runs=[];
  f.board.openPage(commandPage(47,id=>runs.push(id)));
  assert.equal(f.command('action.46'),null);
  for(const [,code] of ids){
    f.win.emit('keydown',{code,target:f.canvas});
    f.win.emit('keyup',{code,target:f.canvas});
  }
  assert.deepEqual(runs,[46,45,44]);
  assert.ok(f.command('action.0'));
  contact(f,f.command('board.next-page'));assert.equal(f.command('action.0'),null);
  assert.deepEqual(runs,[46,45,44]);
  assert.deepEqual(JSON.parse(memory.get('max.command-board.v1')),bindings);
});

test('a command changing face releases the cap that originally lit up',()=>{
  const f=fixture();
  f.board.openFull();
  const menu=f.command('board.apps'),code=menu.dataset.code;
  assert.equal(code,'Backquote');
  f.win.emit('keydown',{code:'KeyI',target:f.canvas,altKey:true});
  f.win.emit('keyup',{code:'KeyI',target:f.canvas,altKey:true});
  assert.equal(f.win.MAXCommandBoard.editing,false);
  f.win.emit('keydown',{code,target:f.canvas});
  assert.equal(f.panel.dataset.view,'apps');
  f.win.emit('keyup',{code,target:f.canvas});
  assert.ok(!menu.hasAttribute('data-physical'));
  assert.deepEqual(f.keys,[]);
});

test('an explicit first-page PageDown assignment never loses either its cap or the route to the next page',()=>{
  const bindings={layouts:{'page.car':{'action.0':'PageDown'}}};
  const f=sizeBoard(fixture(new Map([['max.command-board.v1',JSON.stringify(bindings)]]))),runs=[];
  f.board.openPage(commandPage(47,i=>runs.push(i)));
  for(const n of [0,1]){
    const mapped=f.command('action.0'),next=f.command('board.next-page');
    assert.ok(mapped&&next);
    assert.equal(mapped.dataset.source,'PageDown');
    assert.equal(f.cap('PageDown'),null);
    assert.notEqual(next.dataset.code,mapped.dataset.code);
    contact(f,mapped);
    if(!n)f.board.toggleKeys();
  }
  contact(f,f.command('board.next-page'));
  assert.deepEqual(runs,[0,0]);
  assert.ok(!f.command('action.0'));
  for(const type of ['keydown','keyup'])f.win.emit(type,{code:'PageDown',target:f.canvas});
  assert.deepEqual(runs,[0,0,0]);
});

test('a phone launch ignores a stale tour and starts compact even with a saved desktop face',()=>{
  const saved=JSON.stringify({extended:true,layouts:{'play.arcade':{'play.up':'Digit8'}}});
  const memory=new Map([['max.command-board.v1',saved]]);
  for(const [width,height] of [[390,844],[844,390]]){
    for(const visit of [1,2]){
      const f=fixture(memory);
      f.win.navigator=visit===1?{userAgent:'Mozilla/5.0 (Linux; Android 15; Phone; wv)'}:{userAgentData:{mobile:true}};
      sizeBoard(f,width,height);
      f.context({id:'demo',demo:{id:'activity',path:['World'],keys:[{code:'KeyW',id:'exit',label:'Exit Demo'}]}});
      assert.equal(f.panel.dataset.tour,undefined);assert.equal(f.command('exit'),null);
      f.context({id:'arcade',demo:null});
      f.board.openSearch();
      assert.ok(visibleCodes(f.panel).includes('Enter'));
      assert.ok(['Insert','Delete','F1','F12','Escape'].every(code=>!f.cap(code)));
      f.board.openFull();
      assert.equal(f.command('play.up').dataset.code,'Digit8');
      assert.equal(f.win.MAXKeyboardLayout.defaultBox(width,height).width,Math.min(800,width-12));
      f.reformat();tapKey(f,f.command('board.extended'));f.board.openFull();
      assert.ok(!f.cap('Digit5').hidden&&!f.cap('F1')&&!f.cap('Insert')&&!f.cap('Escape'));
      f.board.close();
      assert.equal(memory.get('max.command-board.v1'),saved);
    }
  }
  const desktop=fixture(memory);desktop.board.openFull();
  assert.ok(!desktop.cap('Digit5').hidden&&!desktop.cap('F1')&&!desktop.cap('Escape'));
});

const routeResult=(f,label,id)=>{
  f.board.openSearch();
  const input=f.root.querySelector('.cb-search');
  input.value=label;input.emit('input');
  assert.ok(choices(f).every(key=>!key.dataset.route));
  tapKey(f,f.cap('Enter'));
  const cap=f.command(id);
  assert.ok(cap,id);
  return cap;
};

test('Route lesson follows the active layout at every depth without invoking page actions',()=>{
  let calls=0;
  const open=()=>calls++,child=()=>calls++;
  const first={open,scope:'page.plate-settings',items:[
    {id:'child',label:'Child',menuId:'app.page.settings.child',menuAction:child}
  ]};
  const second={open:child,scope:'page.plate-child',items:[
    {id:'target',label:'Target',menuId:'app.page.child.target',destination:'app.alias'},
    {id:'cycle',label:'Settings',menuId:'app.page.child.cycle',menuAction:open}
  ]};
  const discover=()=>[first,second].flatMap(menuPage=>menuPage.items.map(item=>({
    menuPage,id:item.menuId.slice(4),label:item.label,searchOnly:true,run:()=>calls++
  })));
  const layouts={apps:{'board.reformat':'KeyB'},reformat:{'app.settings':'KeyX'},
    'page.plate-settings':{child:'KeyK'},'page.plate-child':{target:'KeyU'}};
  const keyPages={apps:{active:1,copies:[{name:'Alternate',bindings:{'board.reformat':'KeyP'}}]}};
  const memory=new Map([['max.command-board.v1',JSON.stringify({layouts,keyPages})]]);
  const f=fixture(memory,undefined,[{id:'settings',label:'Settings',run:open},
    {id:'alias',label:'Alias',searchOnly:true,run:()=>calls++}],discover);
  assert.equal(routeResult(f,'Alias','app.alias').dataset.route,'~ › P › X › K › U');
  const result=routeResult(f,'target','app.page.child.target');
  assert.equal(result.dataset.route,'~ › P › X › K › U');
  assert.match(result.getAttribute('aria-label'),/P \(System\).*X \(Settings\).*K \(Child\).*U \(Target\)/);
  assert.equal(calls,0);
  tapKey(f,result);
  assert.equal(calls,1);
  f.board.toggleMenu();
  assert.ok(choices(f).every(key=>!key.dataset.route));
  const direct=fixture(new Map([['max.command-board.v1',JSON.stringify({layouts:{
    apps:{'app.page.child.target':'KeyG'},'play.arcade':{'app.page.child.target':'KeyY'}
  }})]]),undefined,[{id:'settings',label:'Settings',run:open}],discover);
  assert.equal(routeResult(direct,'target','app.page.child.target').dataset.route,'Y');
  assert.equal(calls,1);
});

test('Route lesson respects the pager, retained shortcuts and unbound results',()=>{
  const apps=Array.from({length:30},(_,i)=>({id:'item-'+i,label:'Option '+i,run:()=>assert.fail()}));
  apps.push({id:'private',label:'Find only',searchOnly:true,run:()=>assert.fail()});
  const make=bindings=>sizeBoard(fixture(new Map([['max.command-board.v1',
    JSON.stringify({layouts:{apps:bindings}})]]),undefined,apps));
  const normal=make({});
  assert.equal(routeResult(normal,'System','board.reformat').dataset.route,'~ › S');
  const route=routeResult(normal,'Option 20','app.item-20').dataset.route;
  assert.match(route,/^~ › PgDn › /);
  normal.board.back();
  normal.win.emit('keydown',{code:'PageDown',target:normal.canvas});
  const target=normal.command('app.item-20');
  assert.equal(route,'~ › PgDn › '+(target.dataset.source||target.dataset.code).replace('Key',''));
  const pinned=make({'app.item-20':'KeyW','app.item-0':'PageDown'});
  assert.equal(routeResult(pinned,'Option 20','app.item-20').dataset.route,'~ › W');
  assert.equal(routeResult(pinned,'Option 21','app.item-21').dataset.route,undefined);
  assert.equal(routeResult(pinned,'Find only','app.private').dataset.route,undefined);
});
