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

function separate(f){return f.root.querySelector('[data-entry-space]');}
function startCap(f){return separate(f)?.querySelector('[data-code=Space]');}
function pressStart(f){separate(f).emit('click',{target:startCap(f)});}

test('one original Space on a second board; normal Space stays blank at title and Full',t=>{
  const f=title(),{root,board,prompt,caption}=f;
  const normal=root.querySelector('.command-board'), entry=separate(f),cap=startCap(f);
  assert.equal(caption,'// INITIATE IMMERSION //');
  const sole=()=>{
    const matches=root.querySelectorAll('[data-command="cave.play"]');
    assert.equal(matches.length,1);assert.ok(matches[0]===cap);
    assert.equal(cap.dataset.code,'Space');assert.equal(root.querySelectorAll('.command-board').length,2);
    assert.equal(cap.querySelector('.cb-key-name').textContent,'INITIATE IMMERSION');
    assert.equal(normal.querySelector('[data-code=Space]').dataset.command,undefined);
    assert.equal(normal.querySelector('[data-code=Space]').querySelector('.cb-key-name').textContent,'');
    assert.equal(entry.querySelectorAll('button[data-code]').length,1);
    assert.equal(cap.style['--cb-width'],6.25);assert.equal(cap.style['--cb-x'],0);
    assert.equal(prompt.dataset.command,undefined);assert.ok(f.classes.has('entry-space-ready'));
  };
  sole();board.openFull();sole();assert.ok(f.classes.has('qwerty-visible'));
  board.back();sole();assert.ok(!f.classes.has('qwerty-visible'));
  board.openMenu();assert.ok(separate(f)===null);board.back();sole();
  t.diagnostic(JSON.stringify({caption,code:cap.dataset.code,boards:root.querySelectorAll('.command-board').length}));
});

test('canonical second-instance proportions at desktop and phone dimensions; existing saved bindings untouched',t=>{
  const f=title(),{win,board,memory}=f;
  const cap=startCap(f), entry=separate(f), normal=f.root.querySelector('.command-board');
  for(const [w,h] of [[1365,768],[390,844]]){
    win.innerWidth=w;win.innerHeight=h;win.emit('resize');
    const width=parseFloat(entry.style.width),height=parseFloat(entry.style.height);
    assert.ok(width>0&&height>0&&width<=w-24);assert.equal(width/height,6.25);
    assert.ok(parseFloat(entry.style.top)>=0);assert.equal(cap.style['--cb-width'],6.25);
    assert.equal(normal.querySelector('[data-code=Space]').style['--cb-width'],6.25);
    t.diagnostic(JSON.stringify({viewport:[w,h],width,height,top:entry.style.top}));
  }
  board.openLayout();assert.ok(separate(f)===null);board.back();assert.ok(startCap(f));
  assert.equal(JSON.parse(memory.get('max.command-board.v1')||'{}').layouts?.['play.cave']?.['cave.play'],undefined);
});

test('initial press, title tap, actual Space, Enter and Full each enter once',t=>{
  for(const trigger of ['early','click','SpaceCap','Enter','Space','Full']){
    const f=title(new Map(),trigger==='early');
    f.board?.refresh(true);f.board?.refresh(true);
    if(trigger==='early'||trigger==='click')f.prompt.click();
    else if(trigger==='Full'){f.board.openFull();pressStart(f);}
    else if(trigger==='SpaceCap')pressStart(f);
    else {f.hit(trigger,true);assert.equal(f.calls.launch,0);f.hit(trigger);}
    assert.deepEqual(f.calls,{native:['SpaceCap','Full'].includes(trigger)?0:1,command:['SpaceCap','Full'].includes(trigger)?1:0,launch:1},trigger);
    assert.ok(separate(f)===null);t.diagnostic(JSON.stringify({trigger,...f.calls}));
  }
});

test('the covered World does not take the key until launch, and title return reuses the same board',()=>{
  const f=title(),{doc,root,win,prompt,classes}=f;
  const registry=win.MAXCommandBoard,shared=registry.current(doc);
  const game=doc.createElement('main'),canvas=doc.createElement('canvas');
  const world=registry.create({root:game,canvas,isActive:()=>classes.has('playing'),readContext:()=>({id:'arcade',inputContext:'courtyard',keys:[]})});
  assert.equal(prompt.dataset.command,undefined);
  assert.equal(game.querySelectorAll('.command-board').length,0);
  classes.add('playing');doc.emit('shellstatechange');world.refresh();
  assert.ok(registry.current(doc)===shared);
  assert.equal(game.querySelectorAll('.command-board').length,1);
  assert.equal(root.querySelectorAll('.command-board').length,0);
  assert.equal(prompt.dataset.command,undefined);
  classes.delete('playing');doc.emit('shellstatechange');
  assert.ok(registry.current(doc)===shared);
  assert.equal(root.querySelectorAll('.command-board').length,2);
  assert.equal(game.querySelectorAll('.command-board').length,0);
  assert.equal(prompt.dataset.command,undefined);assert.equal(startCap(f)?.dataset.command,'cave.play');assert.equal(prompt.textContent,f.caption);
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
  assert.equal(prompt.dataset.command,undefined);
  await transition.beat;assert.equal(signal.hidden,false);
  transition.close();
  assert.equal(prompt.textContent,f.caption);assert.equal(prompt.dataset.entering,undefined);
  assert.equal(prompt.dataset.command,undefined);
  pressStart(f);assert.deepEqual(f.calls,{native:0,command:1,launch:1});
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
  assert.equal(f.prompt.dataset.command,undefined);assert.equal(startCap(f)?.dataset.command,'cave.play');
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

// Exercise the actual inline pre-main latch, then load the unchanged launcher.
test('pre-main title tap is latched and consumed exactly once by main',()=>{
  const f=title(new Map(),true,context=>{
    const early=read('index.html').split('// Retain a press during the initial launcher download or a retry.')[1].split('function retryTitleLauncher')[0];
    runInNewContext(early,context);context.document.getElementById('immersion-prompt').click();
  });
  assert.equal(f.prompt.dataset.playRequested,'true');
  assert.equal(f.calls.launch,0);f.doc.emit('DOMContentLoaded');assert.equal(f.calls.launch,1);
});

test('full menu selected glyph uses the actual key; Space caption changes without new binding or geometry',()=>{
  const f=title(),{board,root}=f,panel=root.querySelector('.command-board');
  board.openMenu();board.toggleKeys();
  const space=panel.querySelector('[data-code=Space]');
  const key=panel.querySelectorAll('button[data-code]').find(k=>k.dataset.command&&/^Key[A-Z]$/.test(k.dataset.code)&&!k.dataset.source);
  assert.ok(key);assert.equal(key.querySelector('.cb-key-name').dataset.icon,key.dataset.code.slice(3));
  assert.equal(space.dataset.command,undefined);
  assert.equal(space.querySelector('.cb-key-name').textContent,'');
  const geometry=()=>panel.querySelectorAll('button[data-code]').map(k=>[k.dataset.code,k.style['--cb-x'],k.style['--cb-width']]);
  const before=geometry();
  panel.emit('pointerover',{target:key});
  assert.equal(space.querySelector('.cb-key-name').textContent,key.title);
  assert.deepEqual(geometry(),before);assert.equal(space.dataset.command,undefined);
  panel.emit('pointerleave');assert.equal(space.querySelector('.cb-key-name').textContent,'');
  panel.emit('focusin',{target:key});assert.equal(space.querySelector('.cb-key-name').textContent,key.title);
  board.back();assert.equal(space.querySelector('.cb-key-name').textContent,'');
});
