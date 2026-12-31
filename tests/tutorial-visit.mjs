// Reuse the keyboard tests' event surface and run the registered MAX handlers.
// No browser, renderer, simulated player controller or substitute lesson registry.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {buildTutorialScene} from '../plate/tutorial-scene.js';
import {runInNewContext} from 'node:vm';
import {EngineLessons} from '../tutorial-catalog.js';
import {workRecordApps} from '../plate/work-record-commands.js';
import {phoneGhost} from '../plate/live-car.js';
import {createTraversalScene} from '../plate/traversal-scene.js';
import {EngineLessonPanel} from '../tutorial-panel.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createSandboxPopulation} from '../plate/sandbox-population.js';
import {createWorldPlay} from '../plate/world-play.js';
import {newsroomId} from '../plate/newsroom-controls.js';
import {districtServiceAt} from '../plate/district-service.js';
import {atBonusEntrance} from '../plate/bonus-gallery.js';
import {createTutorialMap, TUTORIAL_GATE,TUTORIAL_ID,tutorialRoomAt,tutorialJunctionAt,atTutorialExit} from '../plate/tutorial-rooms.js';

const source=path=>readFileSync(new URL(path,import.meta.url),'utf8').replace(/\r\n/g,'\n');
function part(s,start,end){
  const i=s.indexOf(start),j=s.indexOf(end,i+1);
  assert(i>=0&&j>i,'Update the source locator for '+start);
  return s.slice(i,j);
}
const ui=source('../plate/plate-ui.js'),fixtureURL=new URL('command-board-movement.test.mjs',import.meta.url);
const fixture=part(readFileSync(fixtureURL,'utf8'),'class Events {','const choices=')
  .replaceAll('import.meta.url','fixtureURL');
const menu=part(ui,'  const apps = [','  const hasMinimap=');
const use=part(ui,"use:{label:'Use',down:",'\n').trim();
const host=runInNewContext(fixture+'\n;({fixture,Element,Events})',{readFileSync,URL,fixtureURL,runInNewContext,Event});
export function createVisit(startFeature=()=>assert.fail("Unrequested feature"),gameOptions={}){
  const tutorialMap=createTutorialMap(EngineLessons),maps=[tutorialMap];
  const game=createPlateGame(null,{...gameOptions,maps,cameraBasis:()=>({rightX:1024,rightZ:0})});
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>game.eyeBasis(),()=>{});
  const noop=()=>{},off=()=>false;
  const env={window:new host.Events(),phoneGhost,startFeature,workRecordApps,createTraversalScene,raceSpectator:null,courtyardTour:null,savedSceneHolds:new Set(),
    tutorialMap,EngineLessonPanel,game,world,TUTORIAL_ID,TUTORIAL_GATE,newsroomId,hubId:'backup-strats',
    tutorialRoomAt,tutorialJunctionAt,atTutorialExit,atBonusEntrance,districtServiceAt,
    program:null,ratLens:null,transfer:null,knownMaps:new Map([[TUTORIAL_ID,tutorialMap]]),
    isHollowSoul:off,freeFlight:off,extraViewVisible:false,closeDialog:noop,scheduleCityExamples:noop,updateHud:noop,
    shellActive:()=>true,sandbox:null,lookLock:{release:noop},flightStick:{},heldSources:new Map(),
    pressedKeys:new Set(),heldOnGuestExit:new Set(),previousHud:'',HTMLElement:host.Element};
  env.publicEntry=true;env.integrated=true;
  for (const [,key] of menu.matchAll(/run:(\w+)/g))
    if(key!=='openTutorial')env[key]=()=>assert.fail('Unexpected app '+key);
  const commands=runInNewContext([
    part(ui,'function takeControl() {','function startSelectedGame()'),
    part(ui,'function enter(id,','function openTextMe('),
    part(ui,'function localCourtyard(','function runWorldAction('),
    part(ui,'let lessonOpen=','function pickLandmark('),
    part(ui,'function interact() {','function message('),
    part(ui,'function enterMovementView()','function cycleMapView()'),
    part(ui,'function movement(label,short,action)','const textNavigation='),
    part(ui,'function hold(action, source,','const startOrUse ='),
    part(ui,'function localReplayState(display)','function startFeature(title'),
    part(ui,'async function launchRecordApp(','function moveWithStick('),
    menu,part(ui,'  const recordApps=','\n'),
    '({apps:[...apps,...recordApps.filter(app=>app.id!=="textme")],recordApps,traversalScene,actions:{...directions,'+use+'},teachLesson,travelLesson,tutorialView})'
  ].join('\n'),env);
  let pending;
  for(const item of commands.recordApps){
    const invoke=item.run;
    item.run=()=>{pending=invoke();return pending;};
  }
  const f=host.fixture(new Map(),(id,down)=>commands.actions[id][down?'down':'up']?.('board'),commands.apps,undefined,[],env.window);
  const {doc,win}=f;
  win.dispatchEvent=event=>win.emit(event.type,event);
  env.sandbox={population:createSandboxPopulation(win,()=>false,1)};
  Object.assign(env,{touchDeck:f.board,document:doc,canvas:f.canvas});
  Object.assign(host.Element.prototype,{
    insertBefore(node,ref){const i=this.children.indexOf(ref);assert(i>=0);this.children.splice(i,0,node);node.parentElement=this;},
    add(node){this.append(node);if(this.value===undefined)this.value=node.value;},
    getContext(){return null;},blur(){doc.activeElement=null;},
    showModal(){this.open=true;},close(){this.open=false;},
    click(){assert(!this.disabled&&!this.hidden,'Unavailable button '+this.textContent);this.emit('click');this.onclick?.();}
  });
  Object.defineProperties(host.Element.prototype,{
    valueAsNumber:{configurable:true,get(){return this.value===''?NaN:Number(this.value);}},
    selectedIndex:{configurable:true,get(){return this.children.findIndex(o=>o.value===this.value);}}
  });
  for(const e of [doc,win])e.removeEventListener=(type,listener)=>{
    e.listeners.set(type,(e.listeners.get(type)??[]).filter(f=>f!==listener));
  };
  doc.body=doc.createElement('body');doc.head=doc.createElement('head');
  doc.querySelectorAll=()=>[];
  doc.querySelector=s=>doc.head.querySelector(s)??doc.body.querySelector(s);
  const globals={document:doc,window:win,localStorage:win.localStorage,
    requestAnimationFrame:()=>0,cancelAnimationFrame:noop,
    Option:function(text,value){return Object.assign(doc.createElement('option'),{textContent:text,value});}};
  const old=Object.entries(globals).map(([name])=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]);
  Object.assign(globalThis,globals);
  let closed=false;
  function close(){
    if(closed)return;
    closed=true;EngineLessonPanel.close();game.destroy();
    for(const [name,prior] of old)if(prior)Object.defineProperty(globalThis,name,prior);else delete globalThis[name];
  }
  const tap=id=>{
    if(f.panel.dataset.view==='play') f.board.openFull();
    const target=f.command(id);
    assert.ok(target,'Missing visible command '+id+' in '+f.panel.querySelectorAll('.cb-key').map(k=>k.dataset.command).filter(Boolean));
    f.panel.emit('click',{target});
  };
  const launch=async id=>{
    pending=null;f.board.close();tap('board.apps');
    let page=1;
    while(!f.command('app.'+id)&&f.command('board.next-page')&&page<6){tap('board.next-page');page++;}
    tap('app.'+id);assert(pending,'Registered app '+id);await pending;
  };
  return {game,tutorialMap,f,tap,close,commands,launch,env,dialog:()=>doc.body.querySelector('dialog')};
}
const button=(d,title)=>{const v=d.querySelectorAll('button').find(b=>b.textContent===title);assert.ok(v,title);return v;};
function practice(v,d,id){
  const play=label=>button(d,label).click();
  const section=title=>d.querySelectorAll('details').find(a=>a.children[0].textContent===title);
  const actor=()=>{const {x,y,z}=v.game.getState().actor;return [x,y,z];};
  const parked=actor();
  let observed=null;
  if(id==='move-properties'){
    const lab=d.querySelector('.movement-lab'),input=lab.querySelector('input');
    const outputs=()=>Array.from(lab.querySelectorAll('output'),e=>Number(e.value));
    const power=outputs()[1],propose=x=>{input.value=x;input.emit('input');};
    assert.deepEqual(outputs(),[power,power,power]);
    propose(Number(input.max)+1);assert(button(d,'Apply to player').disabled);
    propose(power+12);assert.deepEqual(outputs(),[power,power,power+12]);
    assert.equal(v.game.getMovementSource(),'gravy');
    play('Replay');play('Apply to player');
    assert.deepEqual(outputs(),[power,power+12,power+12]);
    assert.equal(v.game.getMovementSource().script.find(([op])=>op==='leap')[1],power+12);
    observed='Jump power '+power+' → '+(power+12)+'. Apply reloaded '+outputs().join(' / ')+'. Invalid value disabled Apply.';
  }
  if(id==='move-tilt'){
    const slider=d.querySelector('input');
    slider.value=-15;slider.emit('input');
    assert.match(d.querySelector('output').value,/Body tilt -15°/);
    observed=d.querySelector('output').value+' Diagram only.';
  }
  if(id==='move-wall'){
    play('Make contact');play('Release jump');
    const out=d.querySelector('output');
    assert.match(out.value,/Released.+60\/100/);
    play('Make contact');play('Let timer expire');
    assert.match(out.value,/Expired.+remaining timer 0\/100/);
    assert(button(d,'Release jump').disabled);
    observed='Released at 60/100. At zero reserve the diagram disabled Release jump.';
  }
  if(id==='move-macros'){
    const area=d.querySelector('.macro-lab'),input=area.querySelectorAll('input')[1];
    input.value=361;input.oninput();assert(button(d,'Replay macro').disabled);
    input.value=14;input.oninput();play('Replay macro');
    assert.match(area.querySelector('output').value,/Tick 0 \/ 158/);
    observed='The practice double rejected 361 ticks. A 14-tick pause produced a 158-tick tape.';
  }
  if(id==='world-bots'||id==='play-teach'){
    const instructor=section('Change instructor'),field=instructor.querySelector('input');
    assert(!instructor.hidden);
    const line=()=>d.querySelector('.lesson-line').textContent;
    const before=line(),text='Arrival recorded.';
    if(id==='play-teach'){
      const author=section('Write a teaching script');
      author.querySelector('input').value='Handoff';
      const [lines,task]=author.querySelectorAll('textarea');
      lines.value=text+'\nAcceptance pending.';task.value='Ask for the receipt.';
      play('Save and teach');
      assert.equal(line(),text);
    }
    for(const n of [2,3]){
      field.value=n;play('Use bot');
      assert.equal(d.querySelector('strong').textContent,'Instructor B000'+n);
      assert.equal(line(),id==='play-teach'?text:before);
    }
    if(id==='play-teach'){
      play('Teach engine lesson');assert.equal(line(),before);
      assert.equal(JSON.parse(v.f.memory.get('max.engine.lesson-script.v1.'+id)).title,'Handoff');
    }
    observed='B0002 and B0003 retained the same '+(id==='play-teach'?'two-line local script. Original lesson restored.':'built-in script.');
  }
  assert.deepEqual(actor(),parked);
  return observed;
}
function tryKeyboard(v,lesson,d,i,pointer){
  const row=lesson.keyboardSteps?.[i];
  if(!row)return null;
  const [caption,action,refs]=row;
  const links=Array.from(d.querySelector('.lesson-exercise').querySelectorAll('a'));
  assert.equal(links.length,refs.length);
  for(const [n,[file,from,to]] of refs.entries())
    assert.equal(links[n].href,'https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/'+file+'#L'+from+'-L'+to);
  const {f,game,tap}=v,parked=structuredClone(game.getState().actor);
  const before=pointer.count;
  button(d,caption).click();
  assert(!v.dialog());
  const view=f.panel.dataset.view;
  assert.equal(view,{Menu:'apps',Full:'play',Pointer:'play',Remap:'remap',Search:'search'}[action]);
  assert.equal(pointer.count,before+Number(action==='Pointer'));
  f.board.close();tap('play.use');
  const shown=v.dialog();
  assert.equal(shown?.dataset.room,lesson.id);
  assert.equal(shown.querySelector('.lesson-line').textContent,lesson.script[i]);
  assert.deepEqual(game.getState().actor,parked);
  return {caption,view:action==='Pointer'?'max:toggle-pointer event':view,returned:i+1};
}
// Build the shipping Three scene graph. Capture sign text and resident
// transforms only. The no-raster paint sink cannot attest pixels or fonts.
function sceneGraph(map){
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const stage=new T.Group(),owned=new Set();
  const doc={createElement(){
    const words=[];
    const paint={clearRect(){words.length=0;},fillRect(){},fillText(t){words.push(t);},measureText:t=>({width:t.length*5})};
    return {words,getContext:()=>paint};
  }};
  const draw=buildTutorialScene(T,stage,r=>(owned.add(r),r),map,doc);
  const signs=stage.children.filter(o=>o.isSprite&&o.userData.landmarkId?.startsWith('lesson/'));
  assert.equal(signs.length,map.tutorial.rooms.length);
  const actors=stage.children.filter(o=>o.isMesh&&o.userData.translatedActivity&&o.geometry.type==='SphereGeometry');
  assert.equal(actors.length,4);
  return {visit(room,view){
    draw(view);
    const sign=signs.find(s=>s.userData.landmarkId==='lesson/'+room.id);
    assert.equal(sign.material.map.image.words.join(' '),room.title);
    assert.equal(actors.filter(a=>a.visible).length,room.station?4:1);
    assert.equal(actors[0].userData.landmarkId,'lesson/'+room.id);
    if(room.station)actors.slice(1).forEach((b,i)=>{
      const center=room.x+(i-1)*44;
      assert.equal(b.position.x,center+view.poses[i].z*10);
    });
  },close(){for(const r of owned)r.dispose();}};
}
export async function visitAtlas(){
  const v=createVisit(undefined,{sharedJungleGround:sharedJungleWorld}),scene=sceneGraph(v.tutorialMap);
  try{await freeSpawn(v);
    const {tap,game,dialog,tutorialMap,commands}=v;
    assert.equal(game.getState().mapId,'backup-strats');
    const xyz=()=>{const {x,y,z}=game.getState().actor;return [x,y,z];};
    const initial=xyz();commands.actions.right.down('board');game.step(24);
    commands.actions.right.up('board');game.step(90);
    const parked=xyz();assert.notDeepEqual(parked,initial);assert(game.getState().actor.grounded);
    tap('board.apps');
    let pages=1;
    while(!v.f.command('app.engine-tutorial')&&v.f.command('board.next-page')&&pages<6){
      tap('board.next-page');pages++;
    }
    tap('app.engine-tutorial');
    assert.equal(game.getState().mapId,TUTORIAL_ID);
    assert.equal(tutorialRoomAt(tutorialMap,game.getState().actor).id,'move-properties');
    tap('play.use');
    assert.equal(dialog()?.dataset.room,'move-properties');
    const rows=[],keyboard=[],pointer={count:0};
    v.f.win.addEventListener('max:toggle-pointer',()=>pointer.count++);
    let traveled=0;
    const screen=()=>{const d=dialog();assert(d?.open);return d;};
    const details=(d,title)=>d.querySelectorAll('details').find(el=>el.children[0]?.textContent===title);
    const mapRoom=()=>tutorialRoomAt(tutorialMap,game.getState().actor)?.id;
    for(const [i,lesson] of EngineLessons.lessons.entries()){
      let d=screen();const room=tutorialMap.tutorial.rooms[i];
      assert.equal(lesson.id,room.id);
      assert.equal(room.title,lesson.number+' · '+lesson.title);
      assert.equal(d.dataset.room,room.id);assert.equal(mapRoom(),room.id);
      assert.equal(d.querySelector('h2').textContent,lesson.title);
      assert.deepEqual(Array.from(commands.tutorialView(game.getState()).poses,p=>p.id),
        room.station?['previous','current','proposed']:[]);
      scene.visit(room,commands.tutorialView(game.getState()));
      const activity=practice(v,d,lesson.id);
      const lines=lesson.script;
      for(const [idx,line] of lines.entries()){
        if(idx>0)button(d,'Next line').click();
        assert.equal(d.querySelector('.lesson-line').textContent,line);
        const result=tryKeyboard(v,lesson,d,idx,pointer);
        if(result){keyboard.push(result);d=screen();}
      }
      assert(button(d,'Next line').disabled);
      if(lines.length>1)button(d,'Previous line').click();
      assert.equal(d.querySelector('.lesson-exercise').querySelector('p').textContent,lesson.exercise);
      const related=d.querySelector('.lesson-links').querySelectorAll('button');
      assert.equal(related.length,lesson.related.length);
      const select=details(d,'All lesson rooms').querySelector('select');
      assert.equal(select.value,lesson.id);
      assert.equal(select.querySelectorAll('option').length,EngineLessons.lessons.length);
      const row={id:lesson.id,activity,lines:lines.length,links:related.length,station:room.property,
        number:d.querySelector('.lesson-location').children[1].textContent};
      assert.equal(row.number,'Room '+lesson.number+' / '+EngineLessons.lessons.length);
      rows.push(row);
      const next=EngineLessons.lessons[i+1];
      if(!next)break;
      const forward=d.querySelector('.lesson-along').querySelectorAll('button').find(b=>b.textContent.endsWith(' →'));
      assert.ok(forward?.textContent.includes(next.title),lesson.id+' → '+next.id);
      forward.click();
    }
    // Walk the links using the actual dialog controls. Return through the
    // existing picker each time. Then traverse the arrows in reverse order.
    for(const lesson of EngineLessons.lessons.toReversed()){
      assert.equal(mapRoom(),lesson.id);
      for(const [i,target] of lesson.related.entries()){
        screen().querySelector('.lesson-links').querySelectorAll('button')[i].click();
        assert.equal(mapRoom(),target);assert.equal(screen().dataset.room,target);
        const list=details(screen(),'All lesson rooms').querySelector('select');
        assert(list.querySelectorAll('option').some(o=>o.value===lesson.id));
        list.value=lesson.id;button(screen(),'Enter room').click();
        assert.equal(mapRoom(),lesson.id);traveled++;
      }
      const back=screen().querySelector('.lesson-along').querySelectorAll('button').find(b=>b.textContent.startsWith('← '));
      if(lesson===EngineLessons.lessons[0])assert(!back);
      else back.click();
    }
    button(screen(),'Back to room').click();
    assert(!dialog());
    const {x,y,z}=tutorialMap.tutorial.rows[0];
    game.placeActor({x,y,z},{arrival:true});
    tap('play.use');
    assert.equal(game.getState().mapId,'backup-strats');
    const returned=game.getMovementSource();
    assert.equal(returned.script.find(([op])=>op==='leap')[1],120);
    for(const dt of [0,1,119,480]){
      if(dt)game.step(dt);
      const a=game.getState().actor;
      assert(a.grounded&&!a.inVoid);assert.deepEqual(xyz(),parked);
    }
    assert.equal(keyboard.length,7);
    return {entrance:true,pages,keyboard,rooms:rows.length,traveled,returnedLeap:120,parked,idleTicks:600,rows};
  }finally{scene.close();v.close();}
}

export function checkKeys(){
  // Exercise the actual Play actions after dismissing the lesson. A pointer
  // click without a held source emits down and up before the next simulation.
  const v=createVisit();
  try{
    const {game,tap,dialog,f}=v,actor=()=>game.getState().actor;
    const pulse=()=>{
      const z=actor().z;
      tap('play.up');game.step(14);
      assert.equal(f.keys.slice(-2).map(k=>k.slice(0,2)).join('|'),'up,true|up,false');
      const end=actor().z;assert(end<z);return [z,end];
    };
    const world=pulse();
    tap('board.apps');for(let page=0;page<6&&!f.command('app.engine-tutorial')&&f.command('board.next-page');page++)tap('board.next-page');
    tap('app.engine-tutorial');tap('play.use');
    button(dialog(),'Back to room').click();
    const before=pulse();
    tap('play.use');
    const input=dialog().querySelector('.movement-lab').querySelector('input');
    input.value='120';input.emit('input');button(dialog(),'Apply to player').click();
    button(dialog(),'Back to room').click();
    const after=pulse();
    assert.deepEqual([world,before,after],[[116,115.5],[136,135.75],[135.75,135.5]]);
    return {world,before,after};
  }finally{v.close();}
}

// Each mounted panel is independent. Read the three outputs and the same
// rendered-lane values the scene requests, then leave the disposable game.
export function visitProperties(bench,groups){
  const trials=[];
  for(const lesson of EngineLessons.lessons.filter(l=>l.property)){
    for(const id of groups[lesson.id]){
      const m=bench.find(p=>p.id===id),v=createVisit();
      try{
        const {game,tap,dialog,commands,f}=v;
        tap('board.apps');
        for(let i=0;i<6&&!f.command('app.engine-tutorial')&&f.command('board.next-page');i++)tap('board.next-page');
        tap('app.engine-tutorial');tap('play.use');
        if(dialog().dataset.room!==lesson.id){
          const picker=dialog().querySelectorAll('details').find(el=>el.children[0].textContent==='All lesson rooms');
          picker.querySelector('select').value=lesson.id;
          button(picker,'Enter room').click();
        }
        const d=dialog();assert.equal(d.dataset.room,lesson.id);
        const lab=d.querySelector('.movement-lab');
        const menu=lab.querySelector('select'),field=lab.querySelector('input');
        const read=()=>Array.from(lab.querySelectorAll('output'),o=>Number(o.value));
        const lane=()=>Array.from(commands.tutorialView(game.getState()).poses,p=>p.value);
        const propose=n=>{field.value=String(n);field.emit('input');};
        const apply=button(lab,'Apply to player'),parked=structuredClone(game.getState().actor);
        assert.equal(menu.value,lesson.property);
        assert.equal(menu.children.length,bench.length);
        assert(menu.children.some(o=>o.value===id));
        assert.deepEqual(lane(),read());
        menu.value=id;menu.emit('change');
        assert.equal(menu.value,id);
        assert.deepEqual([Number(field.min),Number(field.max)],[m.min,m.max]);
        const equal=[m.value,m.value,m.value];
        assert.deepEqual(read(),equal);assert.deepEqual(lane(),equal);
        assert.equal(field.disabled,m.min===m.max);
        if(!field.disabled){
          for(const bad of [m.min-1,m.max+1,m.value+.5]){
            propose(bad);assert(apply.disabled);assert.deepEqual(read(),equal);
          }
          propose(m.trial);
          assert(!apply.disabled);
          assert.deepEqual(read(),[m.value,m.value,m.trial]);
          assert.deepEqual(lane(),read());
          button(lab,'Replay').click();
          assert.equal(game.getMovementSource(),'gravy');
          apply.click();
          assert.equal(typeof game.getMovementSource(),'object');
          assert(lab.querySelectorAll('p').some(p=>p.textContent.includes('All three dummies restarted.')));
        }else assert.equal(game.getMovementSource(),'gravy');
        assert(apply.disabled);assert.deepEqual(read(),m.applied);assert.deepEqual(lane(),read());
        assert.deepEqual(game.getState().actor,parked);
        button(d,'Back to room').click();assert(!dialog());
        tap('play.use');
        const again=dialog().querySelector('.movement-lab'),select=again.querySelector('select');
        select.value=id;select.emit('change');
        const reopened=Array.from(again.querySelectorAll('output'),o=>Number(o.value));
        assert.deepEqual(reopened,m.applied);
        trials.push({number:lesson.number,id,locked:field.disabled,reopened});
      }finally{v.close();}
    }
  }
  assert.equal(new Set(trials.map(t=>t.id)).size,bench.length);
  return trials;
}

// Exercise the registered Cabinets item and the real local-practice gate.
// Only the panel container and renderer are supplied by the test.
export function mountCabinet(visit,services,ctx){
  const {game,commands,f,env,tap}=visit;
  let list;
  Object.assign(env,services,{commandBoard:f.board,renderer:{viewState:()=>({view:'first',zoom:1})},
    root:null,panel:{open:false},laVisit:null,laRequest:null,sandbox:null,touchDemo:null,
    loadoutRepaint:false,toast:assert.fail,closeDialog:()=>{list=null;ctx.show(null);f.board.close();},
    openDialog:(id,title,content)=>{assert.equal(title,'Cabinets');list=content;},
    choosingEntry:false,controlsBlocked:()=>false,cardTable:null});
  const cabinets=runInNewContext([
    part(ui,'const devices = new Map(PLATE_DEVICES','const slotColors ='),
    part(ui,'const deviceName = device','function makeSelect('),
    part(ui,'function ratPracticeAvailable(','function openDevice('),
    part(ui,'function syncShell() {','  if(!active) {')+'}',
    part(ui,'function openCabinets()','function openInstruments()'),
    part(ui,"Object.defineProperty(game,'ratLens'",'\n'),
    '({allowed:ratPracticeAvailable,open:openCabinets})'
  ].join('\n'),env);
  const item=commands.apps.find(app=>app.id==='cabinets');
  assert.equal(item.label,'Cabinets');item.run=cabinets.open;
  assert.equal(cabinets.allowed(game.getState()),true);
  return label=>{
    f.board.close();tap('board.apps');tap('app.cabinets');
    assert(list,'Cabinets did not open');
    const choice=button(list,label);list=null;choice.click();
  };
}

import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {entryDestinations,openGameEntry} from '../plate/game-entry.js';

// Share the same board, body and World between local name entry and the walk.
// The title press itself has a separate test in immersion-key.test.mjs.
export async function freeSpawn(v){
  const {f,env,game}=v,{doc,win,root,board}=f,remembered=[];
  const first=structuredClone(game.getState().actor),make=doc.createElement;
  const original={startFeature:env.startFeature,closeDialog:env.closeDialog},mounted=win.MAXCommandBoard.current(doc);
  win.navigator={};win.document=doc;
  doc.createElement=tag=>{
    const el=make(tag);
    Object.defineProperty(el,'childElementCount',{get:()=>el.children.length});
    if(tag==='input'){
      el.setAttribute('type','text');
      Object.assign(el,{getClientRects:()=>[{}],select(){this.selectionStart=0;this.selectionEnd=this.value.length;}});
    }
    return el;
  };
  runInNewContext(source('../plate/plate-touch.js'),{window:win,AbortController});
  const key=createFeatureKeyboard(root,()=>board,assert.fail);
  env.sandbox.housing={canHaul:()=>false};
  Object.assign(env,{choosingEntry:true,entryVisit:null,root,commandBoard:board,renderer:{},controlsBlocked:()=>false,
    panel:{open:false},laVisit:null,laRequest:null,cardTable:null,entryDestinations,openGameEntry,
    currentWorldHost:()=>null,readWorldGuestName:()=>null,writeGuestName:n=>remembered.push(n),
    startFeature:(...args)=>key.begin(...args),closeDialog:()=>board.close(),toast:assert.fail});
  const start=runInNewContext([
    part(ui,'function ratPracticeAvailable(','function resumeRatMap()'),
    part(ui,'function chooseDestination(','function editDisplayCase()'),
    part(ui,'function syncShell() {','  if(!active) {')+'}',
    '()=>{'+part(ui,'if(choosingEntry)chooseDestination(', '\n')+'}'
  ].join('\n'),env);
  try{
    start();
    assert.equal(board.pageId,'entry-destinations');
    assert(f.command('free'));assert(f.command('phone-control'));
    f.panel.emit('click',{target:f.command('free')});
    const page=f.panel.dataset.view;assert.equal(page,'field');
    assert(!f.command('free'));assert(!f.command('rat'));
    assert.equal(win.MAXCommandBoard.current(doc),mounted);
    const field=board.editingField;assert.equal(field?.placeholder,'Player name · Letters only · Enter to play');
    field.value='Mira';field.emit('keydown',{key:'Enter'});
    await new Promise(resolve=>setImmediate(resolve));
    assert(!env.choosingEntry);assert.equal(env.world.playerName,'Mira');
    assert.deepEqual(remembered,['Mira']);assert(!env.world.live());
    assert.deepEqual(game.getState().actor,first);
    assert(mounted);assert.equal(win.MAXCommandBoard.current(doc),mounted);
    assert.equal(root.querySelectorAll('.command-board').length,1);
    return {page,choice:'free',local:true,originalBody:true,singleBoard:true};
  }finally{
    Object.assign(env,original);doc.createElement=make;
  }
}

// Old courtyard saves have a supported terrace. Keep this doorway working
// independently of the registered World's parked-position return.
export function terrace(){
  const v=createVisit();
  try{
    const {game,tap,f,tutorialMap,dialog}=v;
    assert(!game.getState().map.worldFoundation);
    tap('board.apps');
    for(let n=0;n<6&&!f.command('app.engine-tutorial')&&f.command('board.next-page');n++)tap('board.next-page');
    tap('app.engine-tutorial');
    const {x,y,z}=tutorialMap.tutorial.rows[0];
    game.placeActor({x,y,z},{arrival:true});
    tap('play.use');game.step(120);
    const state=game.getState(),a=state.actor;
    assert.equal(state.mapId,'backup-strats');
    assert(a.grounded&&!a.inVoid);
    assert.deepEqual([a.x,a.y,a.z],[TUTORIAL_GATE.x,TUTORIAL_GATE.y,TUTORIAL_GATE.z+32]);
    assert.equal(districtServiceAt(state,true)?.id,TUTORIAL_GATE.id);
    tap('play.use');assert.equal(game.getState().mapId,TUTORIAL_ID);
    tap('play.use');assert.equal(dialog().dataset.room,'move-properties');
    return {pose:[a.x,a.y,a.z],reentered:true,idleTicks:120};
  }finally{v.close();}
}

// Focused successor check. Enter normally and use the existing links. Walk
// the actor from 083 to the real exit, including all six west connections.
export async function visitExercise21({integrated=false,practice=false}={}){
  const v=createVisit(undefined,{sharedJungleGround:sharedJungleWorld});
  const {game,tap,f,commands,tutorialMap:map,dialog}=v;
  const actor=()=>game.getState().actor,pose=()=>[actor().x,actor().y,actor().z];
  const screen=()=>{const d=dialog();assert(d?.open);return d;};
  function pick(id){
    const section=screen().querySelectorAll('details').find(e=>e.children[0].textContent==='All lesson rooms');
    const list=section.querySelector('select');
    assert.equal(list.querySelectorAll('option').length,91);
    list.value=id;button(screen(),'Enter room').click();
  }
  const links=[];
  function link(target){
    const lesson=EngineLessons.byId.get(target);
    links.push([EngineLessons.byId.get(screen().dataset.room).number,lesson.number]);
    button(screen().querySelector('.lesson-links'),lesson.number+' · '+lesson.title).click();
    assert.equal(screen().dataset.room,target);
    assert.equal(tutorialRoomAt(map,actor())?.id,target);
  }
  const keyboard=[],pointer={count:0},rows=[],stops=[];
  function read(id){
    const lesson=EngineLessons.byId.get(id);
    assert.equal(screen().dataset.room,id);
    assert.equal(tutorialRoomAt(map,actor())?.id,id);
    assert(actor().grounded);
    assert.equal(game.getMovementSource(),'gravy');
    assert.equal(screen().querySelector('.lesson-exercise').querySelector('p').textContent,lesson.exercise);
    const lines=lesson.script.length,related=screen().querySelector('.lesson-links').querySelectorAll('button');
    const number=screen().querySelector('.lesson-location').children[1].textContent;
    assert.equal(number,'Room '+lesson.number+' / 91');
    let activity=id==='world-bots'?practice(v,screen(),id):null;
    assert.equal(related.length,lesson.related.length);
    for(const [i,text] of lesson.script.entries()){
      if(i)button(screen(),'Next line').click();
      const tag=lesson.number+'.'+String(i+1).padStart(2,'0');
      assert.equal(screen().querySelector('.lesson-byline').children[1].textContent,
        tag+' · Line '+(i+1)+' of '+lines);
      assert.equal(screen().querySelector('.lesson-line').textContent,text);
      const each=tryKeyboard(v,lesson,screen(),i,pointer);
      if(each)keyboard.push(each);
    }
    assert(button(screen(),'Next line').disabled);
    if(id==='move-cast'){
      const practiceText=()=>screen().querySelector('.lesson-exercise').querySelector('p').textContent;
      const before=pose();
      activity=practiceText().slice(lesson.exercise.length).trim();
      assert.match(activity,/Earned without a puff 0 \/ 0, with a puff 8 \/ 11\. Direct without a puff 8 \/ 11, with a puff 8 \/ 11\./);
      button(screen(),'Previous line').click();assert.equal(practiceText(),lesson.exercise);
      button(screen(),'Next line').click();assert.equal(practiceText(),lesson.exercise+' '+activity);
      assert.deepEqual(pose(),before);
      assert.equal(game.getMovementSource(),'gravy');
    }
    rows.push({id,activity,lines,links:related.length,station:lesson.property??null,number});
    stops.push(pose());
  }
  try{
    const admission=await freeSpawn(v),start=pose();
    f.win.addEventListener('max:toggle-pointer',()=>pointer.count++);
    tap('board.apps');
    for(let n=0;n<6&&!f.command('app.engine-tutorial')&&f.command('board.next-page');n++)tap('board.next-page');
    tap('app.engine-tutorial');tap('play.use');
    assert.equal(screen().dataset.room,'move-properties');
    if(practice)read('move-properties');
    pick('move-brake');read('move-brake');
    link('move-lip');read('move-lip');
    link('move-brake');
    if(integrated){
      pick('render-bands');read('render-bands');
      link('render-far');read('render-far');
      link('render-bands');link('render-camera');read('render-camera');
      link('render-minimap');read('render-minimap');
      link('render-palette');read('render-palette');
      pick('world-bots');read('world-bots');
      pick('field-traversal');read('field-traversal');
    }
    if(practice){
      pick('move-dash');read('move-dash');
      link('move-jump');read('move-jump');
      pick('move-dash');link('move-cast');read('move-cast');
      link('move-dash');
      pick('render-screens');read('render-screens');
      pick('play-rat');read('play-rat');
      link('net-contact');read('net-contact');
      link('net-replay');read('net-replay');
      if(!integrated){pick('field-traversal');read('field-traversal');}
    }
    pick('play-input');read('play-input');
    assert.equal(keyboard.length,7);
    button(screen(),'Back to room').click();
    let steps=0;
    function approach(axis,target,action){
      const delta=()=>actor()[axis]-target;
      for(let pass=0;pass<5&&Math.abs(delta())>6;pass++){
        const dir=Math.sign(delta()),gap=Math.abs(delta()),stop=gap>125?11:3;
        const control=commands.actions[dir>0?action:axis==='x'?'right':'down'];
        control.down('walk');
        while(dir*delta()>stop&&steps<4000){game.step(1);steps++;}
        control.up('walk');game.step(64);steps+=64;
      }
      assert(Math.abs(actor()[axis]-target)<13,'Missed '+axis+' '+target+' at '+pose());
      assert(actor().grounded);
    }
    const {rows:decks}=map.tutorial;
    approach('z',decks.at(-1).z,'up');
    approach('x',decks.at(-1).x,'left');
    const returnFloors=[];
    for(const row of decks.toReversed().slice(1)){
      approach('z',row.z,'up');assert.equal(actor().y,row.y);returnFloors.push(actor().y);
    }
    const exit=pose();assert(atTutorialExit(map,actor()));
    tap('play.use');assert.equal(game.getState().mapId,'backup-strats');
    assert.equal(f.root.querySelectorAll('.command-board').length,1);
    for(const dt of [0,1,119,480]){
      if(dt)game.step(dt);
      assert(actor().grounded&&!actor().inVoid);assert.deepEqual(pose(),start);
    }
    return {admission,rows,stops,keyboard,links,returnFloors,
      steps,start,exit,restored:pose(),idleTicks:600};
  }finally{v.close();}
}
