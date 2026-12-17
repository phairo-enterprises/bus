import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import {playImmersion} from '../plate/immersion.js';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replaceAll('\r\n','\n');
const dom=read('tests/command-board-movement.test.mjs');
const {Events,Element}=runInNewContext(dom.slice(dom.indexOf('class Events'),dom.indexOf('const largeLayout='))+'\n({Events,Element})');

// Preserve capture order and immediate cancellation at the title. The shared
// movement fixture deliberately does not need either for its simpler events.
function events(target){
  const list=new Map();
  target.addEventListener=(type,fn,capture=false)=>{
    if(!list.has(type))list.set(type,[]);
    list.get(type).push({fn,capture:capture===true||capture.capture===true});
  };
  target.emit=(type,props={})=>{
    let stop=false;
    const event={type,target,detail:0,preventDefault(){},stopImmediatePropagation(){stop=true;},...props};
    for(const handler of [...(list.get(type)||[])].sort((a,b)=>Number(b.capture)-Number(a.capture))){
      handler.fn(event);
      if(stop)break;
    }
  };
  return target;
}

// Mount the real title click/keyboard handlers and the real entrance commands.
// The launch request pauses at the unresolved map, outside this input test.
function title(memory=new Map(),wait=false,prepare){
  const win=events(new Events()),doc=new Events(),make=tag=>new Element(tag,doc);
  const body=make('body'),canvas=make('canvas'),root=make('div'),prompt=events(make('button'));
  const caption=read('index.html').match(/<button id="immersion-prompt"[^>]*>([^<]*)<\/button>/)[1];
  const nodes={'nexus-canvas':canvas,'shell-overlay':root,'immersion-prompt':prompt,
    'game-player':make('div'),'entry-status':make('p')};
  const classes=new Set(['immersive-entry','single-shell']);
  body.classList={add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name),
    toggle:(name,on)=>on?classes.add(name):classes.delete(name)};
  prompt.textContent=caption;
  prompt.rect={width:320,height:64,left:240,top:376};
  prompt.click=()=>prompt.emit('click');
  body.append(root);root.append(prompt);
  Object.assign(doc,{body,currentScript:{dataset:{}},readyState:'loading',defaultView:win,createElement:make,
    createTextNode:text=>Object.assign(make('span'),{textContent:text}),querySelector:()=>null,querySelectorAll:()=>[],
    getElementById:id=>nodes[id]||null,dispatchEvent:event=>doc.emit(event.type)});
  Object.assign(win,{innerWidth:800,innerHeight:600,document:doc,Event,localStorage:{
    getItem:key=>memory.get(key)||null,setItem:(key,val)=>memory.set(key,val)
  },setTimeout:()=>0,clearTimeout(){},matchMedia:()=>({matches:false})});
  const context={window:win,document:doc,Event,URL,URLSearchParams,location:{search:'',origin:'https://local.invalid'},
    navigator:{},mapStreamReady:new Promise(()=>{}),console};
  const calls={native:0,command:0,launch:0};
  const listen=prompt.addEventListener;
  prompt.addEventListener=(type,fn,capture)=>type==='click'&&!capture?
    listen(type,e=>{calls.native++;fn(e);},capture):listen(type,fn,capture);
  doc.addEventListener('shellstatechange',()=>{if(classes.has('loading-game'))calls.launch++;});
  prepare?.(context);
  runInNewContext(read('main.js'),context);
  const enter=prompt.enter;
  if(enter)prompt.enter=()=>{calls.command++;return enter();};
  function connect(){
    for(const file of ['qwerty-presentation.js','command-layout.js','command-board.js'])runInNewContext(read(file),context);
    const cave=read('cave-controls.js');
    const end=cave.indexOf('try {\nconst scene = new THREE.Scene();');
    assert.ok(end>0);
    return runInNewContext(cave.slice(0,end)+'\nconnectCaveKeyboard(entryActions);return caveBoard;})();',context);
  }
  const hit=(code,repeat=false)=>{
    for(const type of ['keydown','keyup'])win.emit(type,{target:canvas,code,repeat});
  };
  return {prompt,calls,caption,root,classes,memory,win,doc,canvas,hit,board:wait?null:connect()};
}

test('the unchanged outer title is the sole live cave.play cap on the existing board',t=>{
  const f=title(),{root,board,prompt,caption}=f;
  const panel=root.querySelector('.command-board');
  assert.equal(caption,'// INITIATE IMMERSION //');
  const sole=expected=>{
    const matches=root.querySelectorAll('[data-command="cave.play"]');
    assert.equal(matches.length,1);assert.ok(matches[0]===expected);
    assert.equal(matches[0].dataset.code,'Enter');
    assert.equal(root.querySelectorAll('.command-board').length,1);
  };
  sole(prompt);assert.equal(prompt.textContent,caption);
  assert.equal(prompt.style.width,'');assert.equal(prompt.style.height,'');assert.equal(prompt.style.translate,'');
  assert.ok(board.ownsCode('Enter'));
  board.toggleKeys();
  const enter=panel.querySelector('[data-code="Enter"]');
  sole(enter);assert.ok(f.classes.has('qwerty-visible'));
  const before=panel.querySelectorAll('[data-command]').map(k=>k.dataset.command).sort();
  board.toggleKeys();sole(enter);
  assert.deepEqual(panel.querySelectorAll('[data-command]').map(k=>k.dataset.command).sort(),before);
  board.back();sole(prompt);
  assert.ok(!f.classes.has('qwerty-visible'));assert.equal(prompt.textContent,caption);
  t.diagnostic(JSON.stringify({caption,owner:prompt.dataset.command,code:prompt.dataset.code,boards:root.querySelectorAll('.command-board').length}));
});

test('existing entrance resize, move, reload and Reset act on that same physical key',t=>{
  const f=title(),{prompt,board,memory,hit}=f;
  const size=p=>['--cb-edited-w','--cb-edited-h','--cb-dx','--cb-dy'].map(k=>parseFloat(p.style[k]));
  board.openLayout(undefined,'cave.play');
  const editor=f.root.querySelector('.cb-layout-editor');
  assert.equal(editor.dataset.selected,'cave.play');
  assert.equal(editor.querySelector('[data-code="Enter"]').dataset.layoutId,'cave.play');
  hit('Enter');assert.equal(f.calls.launch,0);
  for(const key of ['F6','F8','ArrowRight','ArrowUp'])hit(key);
  board.back();
  assert.equal(prompt.dataset.command,'cave.play');
  assert.equal(prompt.style.width,'var(--cb-edited-w)');assert.equal(prompt.style.height,'var(--cb-edited-h)');
  const stored=JSON.parse(memory.get('max.command-board.v1')).hud.landscape.entrance['cave.play'];
  assert.deepEqual(size(prompt),[324,67.2,stored.dx*800,stored.dy*600]);
  assert.ok(stored.dx>0&&stored.dy<0);
  const restored=title(memory);
  assert.deepEqual(size(restored.prompt),size(prompt));
  restored.board.openLayout(undefined,'cave.play');restored.hit('F11');restored.board.back();
  for(const property of ['width','height','maxWidth','translate'])assert.equal(restored.prompt.style[property],'');
  assert.equal(restored.prompt.textContent,f.caption);
  t.diagnostic(JSON.stringify({fixture:[800,600],before:[320,64],stored,after:size(prompt),reset:restored.prompt.textContent}));
});

test('initial press, title tap, Enter, Space, remap and Full each enter once',t=>{
  for(const trigger of ['early','click','Enter','Space','remap','Full']){
    const memory=new Map();
    if(trigger==='remap')memory.set('max.command-board.v1',JSON.stringify({layouts:{'play.cave':{'cave.play':'KeyJ'}}}));
    const f=title(memory,trigger==='early');
    f.board?.refresh(true);f.board?.refresh(true);
    if(trigger==='early'||trigger==='click')f.prompt.click();
    else if(trigger==='Full'){
      f.board.openFull();const panel=f.root.querySelector('.command-board');
      panel.emit('click',{target:panel.querySelector('[data-command="cave.play"]')});
    }else{
      const code=trigger==='remap'?'KeyJ':trigger;
      if(trigger==='remap')assert.equal(f.prompt.dataset.code,code);
      f.hit(code,true);assert.equal(f.calls.launch,0);
      f.hit(code);
    }
    assert.deepEqual(f.calls,{native:trigger==='early'?1:0,command:trigger==='early'?0:1,launch:1},trigger);
    t.diagnostic(JSON.stringify({trigger,...f.calls}));
  }
});

test('the covered World does not take the key until launch, and title return reuses the same board',()=>{
  const f=title(),{doc,root,win,prompt,classes}=f;
  const registry=win.MAXCommandBoard,shared=registry.current(doc);
  const game=doc.createElement('main'),canvas=doc.createElement('canvas');
  const world=registry.create({root:game,canvas,isActive:()=>classes.has('playing'),readContext:()=>({id:'arcade',inputContext:'courtyard',keys:[]})});
  assert.equal(prompt.dataset.command,'cave.play');
  assert.equal(game.querySelectorAll('.command-board').length,0);
  classes.add('playing');doc.emit('shellstatechange');world.refresh();
  assert.ok(registry.current(doc)===shared);
  assert.equal(game.querySelectorAll('.command-board').length,1);
  assert.equal(root.querySelectorAll('.command-board').length,0);
  assert.equal(prompt.dataset.command,undefined);
  classes.delete('playing');doc.emit('shellstatechange');
  assert.ok(registry.current(doc)===shared);
  assert.equal(root.querySelectorAll('.command-board').length,1);
  assert.equal(game.querySelectorAll('.command-board').length,0);
  assert.equal(prompt.dataset.command,'cave.play');assert.equal(prompt.textContent,f.caption);
});

test('the authored CRT borrows and restores the registered key itself',async t=>{
  const f=title(),{prompt}=f,poses=[];
  const box=left=>({getBoundingClientRect:()=>({left,width:16,top:396,height:24}),
    animate(steps,options){poses.push({steps,options});return {finished:Promise.resolve(),cancel(){}};}});
  const sky={...box(0),getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})},signal={hidden:true};
  const nodes={'entry-sky':sky,'entry-signal':signal};
  const original=prompt.querySelectorAll.bind(prompt);
  prompt.querySelectorAll=selector=>selector==='.entry-initial'?[box(280),box(412)]:
    selector==='.entry-tail'?[box(244),box(296),box(428),box(518)]:selector==='.entry-frame'?[box(240)]:original(selector);
  for(const [name,value] of Object.entries({innerWidth:800,innerHeight:600,document:{getElementById:id=>nodes[id]},
    matchMedia:()=>({matches:false}),getComputedStyle:()=>({color:'rgba(0, 255, 255, 0.7)'})})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name];});
  }
  const transition=playImmersion(prompt);
  assert.ok(transition);assert.equal(poses.length,8);
  assert.equal(prompt.innerHTML.replace(/<[^>]*>/g,''),f.caption);
  assert.equal(prompt.dataset.command,'cave.play');
  await transition.beat;assert.equal(signal.hidden,false);
  transition.close();
  assert.equal(prompt.textContent,f.caption);assert.equal(prompt.dataset.entering,undefined);
  assert.equal(prompt.dataset.command,'cave.play');
  prompt.click();assert.deepEqual(f.calls,{native:0,command:1,launch:1});
  t.diagnostic(JSON.stringify({channels:poses.length,ms:poses[0].options.duration,caption:prompt.textContent}));
});

for(const pressed of [true,false])test('explicit Play verifies again after a failed '+(pressed?'launch':'preload'),async()=>{
  const attempts=[],plates=[],errors=[],first='a'.repeat(64),second='b'.repeat(64);
  const pending=Promise.withResolvers();
  const service={controller:null,getRegistration:async()=>null,async register(url){
    attempts.push(new URL(url));
    if(attempts.length<=4)return {installing:{state:'redundant'}};
    await pending.promise;
    this.controller={state:'activated',scriptURL:url,postMessage(){}};
    return {active:this.controller};
  }};
  const f=title(new Map(),false,context=>{
    Object.assign(context,{navigator:{serviceWorker:service},isSecureContext:true,
      AbortController,setTimeout,clearTimeout,crypto:{randomUUID:()=>'probe'},
      console:{error:(_,error)=>errors.push(error.message)},
      fetch:async url=>{
        if(url.pathname==='/map-stream-version.js')
          return {ok:true,text:async()=> 'export const version="'+(attempts.length<4?first:second)+'";'};
        plates.push(String(url));
        return new Promise(()=>{});
      }});
    runInNewContext(read('map-bootstrap.js'),context);
  });
  f.doc.emit('DOMContentLoaded');
  if(pressed)f.prompt.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(errors,pressed?['The game release could not be verified.']:[]);
  assert.equal(attempts.length,2);
  assert.equal(plates.length,0);
  assert.equal(f.prompt.dataset.command,'cave.play');
  f.prompt.click();f.prompt.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(attempts.length,4);
  assert.equal(plates.length,0);
  f.hit('Enter');f.prompt.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(plates.length,0);
  assert.deepEqual(attempts.map(u=>u.searchParams.get('release')),[first,first,first,first,second]);
  assert.deepEqual(attempts.map(u=>u.searchParams.has('retry')),[false,true,false,true,false]);
  pending.resolve();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.calls.launch,pressed?3:2);
  assert.equal(errors.length,pressed?2:1);
  assert.equal(plates.length,1);
  assert.match(plates[0],/^\/plate\/index\.html\?/);
});
