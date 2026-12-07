import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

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
    this.classList={toggle:(name,on)=>{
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
function fixture(memory=new Map(),onControl) {
  const win=new Events(), doc=new Events();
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
  const actions=Object.fromEntries(context.keys.map(id=>[id,{label:id,
    down:token=>control(id,true,token),up:token=>control(id,false,token)}]));
  runInNewContext(readFileSync(new URL('../qwerty-presentation.js',import.meta.url),'utf8'),{window:win});
  runInNewContext(readFileSync(new URL('../command-layout.js',import.meta.url),'utf8'),{window:win});
  runInNewContext(readFileSync(new URL('../command-board.js',import.meta.url),'utf8'),{window:win});
  const board=win.MAXCommandBoard.create({root,canvas,actions,readContext:()=>context,isActive:()=>active,
    onStick:(x,y)=>moves.push([x,y])});
  const panel=root.querySelector('.command-board'),stick=root.querySelector('.cb-stick');
  const cap=code=>root.querySelector('button[data-code="'+code+'"]');
  const mode=id=>root.querySelector('button[data-movement-mode="'+id+'"]');
  const start=(id=1)=>stick.emit('pointerdown',{pointerId:id,clientX:80,clientY:80});
  return {win,doc,root,canvas,board,panel,stick,cap,mode,start,moves,keys,memory,
    context:value=>{context={...context,...value};board.refresh();},active:value=>{active=value;board.refresh();}};
}

test('G and the touch clutch send a held control and release on interruption',()=>{
  const f=fixture(),g=f.cap('KeyG');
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

test('a touch clutch tapped and released between two movement ticks enters the summit nook',async()=>{
  const {createPlateGame}=await import('../plate/plate-runtime.js');
  const game=createPlateGame(),{map}=game.start({mode:'play'});
  const entry=map.space.plates.find(p=>p.nookTrack?.entry);
  const [x,y,z]=entry.nookTrack.from;
  game.placeActor({x,y,z},{arrival:true});
  const f=fixture(new Map(),(id,down)=>game.press(id,down));
  f.panel.emit('pointerdown',{target:f.cap('KeyG'),pointerId:11});
  f.win.emit('pointerup',{pointerId:11});
  game.step(2);
  assert.equal(game.getState().actor.nookTrack,entry.id);
});

test('Keys / Stick / Both preserve QWERTY mapping and release simultaneous direction keys',()=>{
  const f=fixture(),w=f.cap('KeyW'),a=f.cap('KeyA');
  const placement=[w.style['--cb-x'],a.style['--cb-x']];
  assert.deepEqual(placement,[2.5,1.75]);
  assert.equal(f.cap('KeyS').style['--cb-x']-w.style['--cb-x'],.25);
  assert.equal(f.cap('ShiftLeft').dataset.profile,'wide');
  assert.equal(f.mode('both').getAttribute('aria-pressed'),'true');
  f.panel.emit('pointerdown',{target:w,pointerId:11});
  f.panel.emit('pointerdown',{target:a,pointerId:12});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['left',true]]);
  f.win.emit('pointercancel',{pointerId:11});
  assert.equal(a.hasAttribute('data-held'),true);
  f.mode('stick').emit('click');
  assert.deepEqual(f.keys.slice(-2).map(([id,down])=>[id,down]),[['up',false],['left',false]]);
  assert.equal(w.hasAttribute('data-concealed'),true);
  f.board.openFull();
  assert.equal(w.hasAttribute('data-concealed'),false);
  assert.deepEqual([w.style['--cb-x'],a.style['--cb-x']],placement);
  f.board.close();f.mode('keys').emit('click');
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
    const f=fixture();f.start();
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
    f=>f.board.releaseInputs(),f=>f.board.openApps(),f=>f.mode('keys').emit('click'),
    f=>f.root.querySelector('.cb-size').emit('click')]) {
    const f=fixture();f.start();interrupt(f);assert.deepEqual(f.moves.at(-1),[0,0]);
  }
});

test('Hollow Soul keeps shared discrete bindings while hiding unsupported analog controls',()=>{
  const f=fixture();f.mode('stick').emit('click');f.start();
  f.context({inputContext:'hollow-soul:forecourt',analog:false});
  assert.deepEqual(f.moves.at(-1),[0,0]);
  assert.equal(f.stick.hidden,true);
  assert.equal(f.root.querySelector('.cb-movement-options').hidden,true);
  assert.equal(f.cap('KeyW').hasAttribute('data-concealed'),false);
  const count=f.moves.length;
  f.start();assert.equal(f.moves.length,count);
  f.panel.emit('pointerdown',{target:f.cap('KeyW'),pointerId:2});
  assert.equal(f.keys.at(-1)[0],'up');
  f.context({inputContext:'hollow-soul:next-room'});
  assert.equal(f.keys.at(-1)[1],false);
});

test('independent width and height persist by orientation and shared-owner switches release the old stick',()=>{
  const f=fixture();f.start();f.board.openFull();f.root.querySelector('.cb-size').emit('click');
  const editor=f.root.querySelector('.cb-layout-editor');
  const [width,height]=editor.querySelectorAll('input');
  width.value='147';width.emit('input');height.value='52';height.emit('input');
  const saved=JSON.parse(f.memory.get('max.command-board.v1')).hud.portrait['arcade.second'].keyboard;
  assert.deepEqual(saved,{w:1.47,h:.52});
  editor.querySelectorAll('button').find(button=>button.textContent==='Done').emit('click');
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

test('the cinematic HUD shows forward while hidden actions still dispatch and unbound physical keys light up',()=>{
  const f=fixture();
  f.win.ObservationMap={mode:'cinematic'};
  f.board.refresh(true);
  const visible=()=>f.panel.querySelectorAll('.cb-key').filter(key=>!key.hasAttribute('data-concealed')).map(key=>key.dataset.command);
  assert.deepEqual(visible(),['play.up']);
  f.mode('stick').emit('click');
  assert.deepEqual(visible(),['play.up']);
  f.win.emit('keydown',{code:'KeyA',target:f.canvas});f.win.emit('keyup',{code:'KeyA',target:f.canvas});
  assert.deepEqual(f.keys.slice(-2).map(([id,down])=>[id,down]),[['left',true],['left',false]]);
  f.board.openFull();
  f.win.emit('keydown',{code:'Insert',target:f.canvas});
  assert.equal(f.cap('Insert').hasAttribute('data-physical'),true);
  f.win.emit('blur');
  assert.equal(f.cap('Insert').hasAttribute('data-physical'),false);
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

test('the contact that opens the second view stays held through the automatic input-context switch',()=>{
  const f=fixture(new Map(),(id,down)=>{
    if(id==='up' && down){
      f.win.ObservationMap.mode='second';
      f.context({inputContext:'courtyard'});
    }
  });
  f.win.ObservationMap={mode:'cinematic'};f.context({inputContext:'free-camera'});
  f.panel.emit('pointerdown',{pointerId:7,target:f.cap('KeyW')});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true]]);
  f.win.emit('pointerup',{pointerId:7});
  assert.deepEqual(f.keys.map(([id,down])=>[id,down]),[['up',true],['up',false]]);
});

test('editing an inactive equipped Spicy loadout and a Hollow Soul retry leaves live play and other layouts untouched',()=>{
  const f=fixture();
  f.win.ObservationMap={mode:'cinematic'};
  f.board.openLayout();
  const editor=f.root.querySelector('.cb-layout-editor'),[states,control]=editor.querySelectorAll('select');
  const [width,height,visible]=editor.querySelectorAll('input');
  assert.ok(states.querySelectorAll('option').some(o=>o.value==='loaded'));
  states.value='course-side-spicy-multimode.projection';states.emit('change');
  assert.ok(control.querySelectorAll('option').some(o=>o.value==='play.switchMode'));
  assert.ok(control.querySelectorAll('option').some(o=>o.textContent==='Web zip'));
  control.value='play.shoot';control.emit('change');
  width.value='23';width.emit('input');height.value='17';height.emit('input');
  states.value='retry';states.emit('change');control.value='play.use';control.emit('change');
  visible.checked=false;visible.emit('change');
  const data=JSON.parse(f.memory.get('max.command-board.v1')).hud.portrait;
  assert.deepEqual(data['course-side-spicy-multimode.projection']['play.shoot'],{w:.23,h:.17});
  assert.deepEqual(data.retry['play.use'],{visible:false});
  assert.equal(data['arcade.cinematic'],undefined);assert.equal(f.keys.length,0);
});

test('archived key pages copy legacy bindings, switch by name and restore only the active layout',()=>{
  const memory=new Map([['max.command-board.v1',JSON.stringify({
    layouts:{'play.arcade':{'play.up':'KeyI'},'play.course':{'play.up':'KeyO'}},movementMode:'keys'
  })]]);
  let f=fixture(memory);
  const hit=code=>f.win.emit('keydown',{code,target:f.canvas});
  const list=()=>{f.board.openRemap();hit('F3');};
  const pick=label=>{
    const button=f.root.querySelectorAll('.cb-result').find(button=>button.textContent===label);
    assert.ok(button,label);button.emit('click');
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
  assert.deepEqual(f.root.querySelectorAll('.cb-result').map(button=>button.textContent),[
    'Save a copy','Restore defaults','Page 1'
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
  assert.deepEqual(f.root.querySelectorAll('.cb-result').map(button=>button.textContent),[
    'Save a copy','Page 1','Page 2'
  ]);
  const current=f.root.querySelectorAll('.cb-result').find(button=>button.textContent==='Page 2');
  assert.equal(current.getAttribute('aria-pressed'),'true');
  f.root.querySelector('input').value='page 2';
  hit('KeyC');
  assert.match(f.root.querySelector('.cb-feedback').textContent,/already in use/);
  hit('Escape');assert.equal(f.panel.dataset.view,'remap');
  hit('Escape');assert.equal(f.panel.dataset.view,'play');
  assert.equal(JSON.parse(f.memory.get('max.command-board.v1')).keyPages['play.arcade'].copies.length,1);
});

test('command index rows activate menu choices and select remap slots while movement keeps its hold path',()=>{
  const f=fixture();
  const row=label=>f.root.querySelectorAll('.cb-binding').find(entry=>entry.children[1].textContent===label);
  f.board.openFull();
  assert.equal(row('Forward').tagName,'SPAN');
  row('Apps').emit('click');
  assert.equal(f.panel.dataset.view,'apps');
  row('Search').emit('click');
  assert.equal(f.panel.dataset.view,'search');
  f.board.close();f.board.openRemap();
  row('Forward').emit('click');
  assert.equal(row('Forward').getAttribute('aria-pressed'),'true');
  row('Left').emit('click');
  assert.equal(f.cap('KeyA').dataset.command,'play.up');
  assert.equal(f.cap('KeyW').dataset.command,'play.left');
  assert.deepEqual(f.keys,[]);
});
