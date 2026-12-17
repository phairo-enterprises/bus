import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import {withArrivalBank} from '../plate/arrival-cabinets.js';
import {rearDeckHeight} from '../plate/dock-views.js';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {courtyardCadence} from '../plate/courtyard-cadence.js';
import {createTraversalScene} from '../plate/traversal-scene.js';
import {effectiveRenderingLabel} from '../plate/rendering-profiles.js';
import '../plate/observation-map.js';

const ui=await readFile(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
const displayState=ui.slice(ui.indexOf('let displayFrame ='),ui.indexOf('let commandsBlocked'));
const loadoutSync=ui.slice(ui.indexOf('function syncDisplayLoadout(){'),ui.indexOf("document.addEventListener('maxloadoutchange',syncDisplayLoadout)"));
const frameSource=ui.slice(ui.indexOf('function frame(time)'),ui.indexOf('function syncShell()'));

function dockStyle(){
  const properties=new Map();
  return {getPropertyValue:key=>properties.get(key)??'',setProperty:(key,value)=>properties.set(key,value)};
}

test('initial and restored minimaps measure the visible pane rectangles before painting',()=>{
  const source=ui.slice(ui.indexOf('function paintObservationPanes('),ui.indexOf('function refreshMapPresentation()'));
  const canvases=[],paints=[],copies=[],paneSizes=['small'];
  let height=40;
  function createCanvas(){
    const attributes=new Map();
    return {
      hidden:false,style:{},dataset:{},
      get clientWidth(){return this.hidden?0:120/canvases.filter(pane=>!pane.hidden).length;},
      get clientHeight(){return this.hidden?0:height;},
      setAttribute:(key,value)=>attributes.set(key,value),getAttribute:key=>attributes.get(key),
      getContext:()=>({clearRect:(x,y,w,h)=>paints.push([w,h]),drawImage:()=>copies.push(true)})
    };
  }
  const primary=createCanvas();
  primary.hidden=true;
  primary.parentElement={style:dockStyle(),children:canvases,append:pane=>canvases.push(pane)};
  canvases.push(primary);
  const paint=runInNewContext(source+'\npaintObservationPanes',{
    observationMap:primary,document:{createElement:createCanvas},arcadeColors:{},
    ObservationMap:globalThis.ObservationMap
  });
  const snapshot={primary:{x:0,y:0,z:0},cameraBasis:{
    eye:{x:0,y:0,z:0},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:1},
    projection:{x:1,y:1,offsetX:0,offsetY:0}
  }};
  const selection={geometry:[],revision:1};
  paint(snapshot,{time:0,normal:1,selection,paneSizes},true,1);
  assert.equal(primary.parentElement.style.getPropertyValue('--map-aspect'),'1');
  assert.deepEqual(paints,[[120,40]]);
  globalThis.ObservationMap.hide(primary);
  paneSizes.push('small');
  height=36;
  paints.length=0;
  paint(snapshot,{time:200,normal:1,selection,paneSizes},true,1);
  assert.deepEqual(paints,[[60,36],[60,36]]);
  assert.equal(copies.length,1);
  assert.ok(canvases.every(pane=>!pane.hidden));
});

const emptyFrame=()=>({primary:{x:0,y:0,z:0},cameraBasis:{
  eye:{x:0,y:25,z:-100},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:1},
  projection:{x:1,y:2,offsetX:0,offsetY:0}}});

function displayFixture(){
  const idle=()=>{},off=()=>false,on=()=>true,identity=value=>value;
  const scene={mapId:'backup-strats',map:{},mode:'play',actor:{}};
  const lens={view:'follow',zoom:1,pitch:0};
  const panes=[];
  const dock={style:dockStyle(),children:panes,get lastElementChild(){return {remove:()=>panes.pop()};}};
  const mapCanvas={hidden:true,parentElement:dock,dataset:{}},panel={open:false};
  panes.push(mapCanvas);
  const allowed={extraView:true,status:true},toast={textContent:'ready',classList:{remove(){}}};
  let releases=0,closed=0,cleared=0;
  const submissions=[],ticks=[],activePaints=[];
  let hold=false;
  // A stationary hologram and regular view share the display cadence.
  // Exercise the real display loop, including the idle timer and input wakeup.
  const renderer={
    viewState:()=>lens,viewAngles:()=>[lens.view,lens.pitch,lens.zoom],setCinematic:idle,overviewProgress:()=>0,
    mapAnchor:idle,fields:{displayState:()=>({outer:1}),inspect:()=>({configured:{outer:1}}),farResolution:()=>1,mapFrame:idle,mapSolids:()=>[]},
    draw(_scene,{drawMap}){
      submissions.push(Boolean(drawMap));
      if(drawMap)mapCanvas.hidden=false;
    }
  };
  const runtime={
    dismissClosedRatPage:null,
    traversalScene:createTraversalScene(()=>scene),effectiveRenderingLabel,withArrivalBank,
    graphicsEdition:()=>'5.0',root:{dataset:{},querySelector:()=>null},renderer,panel,performance,advanceCabinetTurn:idle,showTurnForecast:idle,isOpeningWalk:off,
    createTurnRendering:()=>({prepare:()=>({hold,paint:false}),painted:idle,reset:idle}),
    extraViewVisible:true,statusVisible:true,commandBoard:{loadoutVisible:id=>allowed[id]},
    turnPanelKey:'old',turnNotice:{hidden:false,replaceChildren:()=>cleared++},$:()=>toast,toastTimer:null,clearTimeout,
    shortcut:null,carFeed:null,laVisit:null,touchDemo:null,touchDeck:{pageId:'minimap-pin-position-1'},releaseInputs:()=>releases++,closeDialog:()=>closed++,
    preparePinMap:()=>{},lastPinSample:{},observationMap:mapCanvas,minimapPins:{revision:0},courtyardCadence,hubId:scene.mapId,originalCourtyard:true,terrainPaint:idle,
    shellActive:on,savedSceneHolds:new Set(),document:{},currentDialog:'settings',controlsBlocked:off,commandsBlocked:false,pollPad:idle,
    isMapWalk:off,freeFlight:off,courtyardTour:null,program:false,raceSpectator:null,spiralPortals:{},transfer:null,
    world:{tick:time=>ticks.push(time),view:identity,live:off,status:idle,recorder:{privateFlight:false},waitRooms:{state:()=>({})}},
    game:{getState:()=>scene,notePaint:(_time,_cost,_gap,_budget,active)=>activePaints.push(active),driving:{view:identity}},playBudget:()=>({rendering:false}),gauge:{syncScope:idle},
    revive:{getState:()=>({})},hollowScene:{getState:()=>({})},lessonOpen:false,lastLessonRoom:null,
    canvas:{clientWidth:960,clientHeight:540,before(el){this.underlay=el;},
      ownerDocument:{createElement(){return {style:{},setAttribute(){},remove(){this.removed=true;},
        getContext:()=>({clearRect(){}})};}}},devicePixelRatio:1,screenFeeds:{hasSources:off},
    heldSources:new Map(),flightStick:{x:0,y:0},
    arcadeColors:{},reducedMotion:{matches:false},ObservationMap:{clearBackdrop:globalThis.ObservationMap.clearBackdrop,mode:'second',visibility:0,layer:{normal:1,hologram:.74},hide:canvas=>{canvas.hidden=true;}},
    worldRasterMode:idle,centerRasterMode:idle,outlineMode:idle,cabinetDetail:idle,textViewActive:off,pendingFrameComparison:false,
    avatarHud:{update:idle},newsroom:{view:idle},reviveOptics:{draw:idle},tutorialRoomAt:idle,renderTutorialCaptions:idle,
    renderSpiralMarker:idle,updateHud:idle,isHollowSoul:off,reviveActive:off,localCourtyard:on,
    localPortalWalk:idle,renderPortalNetwork:idle,ARCHITECT_GATES:[],renderSpeech:idle,nearbyRoom:null,
    renderWaitRooms:idle,broadcast:null,requestAnimationFrame:idle
  };
  const refresh=ui.slice(ui.indexOf('function refreshMapPresentation()'),ui.indexOf('function enterMovementView()'));
  const [frame,sync]=runInNewContext(displayState+'\n'+refresh+'\n'+frameSource+'\n'+loadoutSync+'\n[frame,syncDisplayLoadout]',runtime);
  return {frame,sync,runtime,renderer,lens,mapCanvas,panel,panes,allowed,toast,submissions,ticks,activePaints,
    hold:()=>{hold=true;},get releases(){return releases;},get closed(){return closed;},get cleared(){return cleared;}};
}

test('Studio flight pauses local portal entry and the program feed until World play returns',()=>{
  const {frame,runtime}=displayFixture();
  const walks=[],sent=[];
  runtime.localPortalWalk=scene=>walks.push(scene?.mapId??null);
  runtime.broadcast={frameDue:()=>true,send:scene=>sent.push(scene.mapId)};
  frame(0);
  runtime.world.recorder.privateFlight=true;
  frame(100);
  assert.deepEqual(walks,['backup-strats',null]);
  assert.deepEqual(sent,['backup-strats']);
  runtime.world.recorder.privateFlight=false;
  frame(200);
  assert.deepEqual(walks,['backup-strats',null,'backup-strats']);
  assert.deepEqual(sent,['backup-strats','backup-strats']);
});

test('the live deadline runs before the driving view, even on a pending timeout',()=>{
  const {frame,runtime}=displayFixture(),order=[];
  runtime.carFeed={expireIfDue(){order.push('deadline');}};
  runtime.game.driving.view=state=>{order.push('view');return state;};
  frame(0);
  assert.deepEqual(order,['deadline','view']);
  runtime.document.hidden=true;
  frame(10);
  assert.deepEqual(order,['deadline','view']);
});

test('the receiver deadline precedes the normal shortcut and a stale Demo never borrows the lens',()=>{
  const {frame,runtime,ticks}=displayFixture(),order=[];
  runtime.carFeed={expireIfDue(){order.push('deadline');}};
  runtime.shortcut={draw(){order.push('shortcut');}};
  runtime.game.driving.pose={};
  runtime.updateDrivingControls=()=>runtime.shortcut.draw();
  runtime.touchDemo={active:true,paused:true,draw(){order.push('demo');}};
  runtime.savedSceneHolds.add('replay');
  frame(0);
  assert.deepEqual(order,[]);
  runtime.savedSceneHolds.clear();
  frame(10);
  assert.deepEqual(order,['deadline','shortcut']);
  assert.deepEqual(ticks,[10]);
});

test('a stale Demo reference cannot park World frames or bypass a hold or hidden tab',()=>{
  const {frame,runtime,submissions,ticks}=displayFixture();
  const painted=[];
  runtime.touchDemo={active:true,draw:time=>painted.push(time)};
  frame(0);
  runtime.savedSceneHolds.add('replay');frame(10);
  runtime.savedSceneHolds.clear();frame(20);
  runtime.document.hidden=true;frame(30);
  assert.deepEqual(painted,[]);
  assert.ok(submissions.length);
  assert.deepEqual(ticks,[0,20]);
  runtime.touchDemo.active=false;
  runtime.document.hidden=false;
  frame(40);
  assert.ok(submissions.length);
  assert.deepEqual(painted,[]);
  assert.deepEqual(ticks,[0,20,40]);
});

test('holographic view coasts at courtyard cadence, survives first person and pauses behind menus',async()=>{
  // Exercise the real selector before checking the explicitly opened dock.
  {
    const {frame,runtime,renderer,mapCanvas}=displayFixture(),context={};
    runInNewContext(await readFile(new URL('../plate/observation-map.js',import.meta.url),'utf8'),context);
    const map=runtime.ObservationMap=context.ObservationMap;
    const draws=[];
    renderer.draw=(_,options)=>draws.push(options);
    frame(0);
    assert.equal(map.moved(),true);
    frame(400);
    assert.equal(draws.length,2);
    for(const draw of draws){
      assert.equal(draw.projection,true);
      assert.equal(draw.blindOpacity,map.layer.hologram);
      assert.equal(draw.drawMap,null);
      assert.equal(typeof draw.drawBackdrop,'function');
    }
    assert.equal(runtime.root.dataset.viewLayout,'cinematic');
    assert.equal(runtime.root.dataset.dockOff,'false');
    assert.equal(mapCanvas.hidden,true);
    map.select('cinematic');frame(800);
    assert.equal(draws.at(-1).blindOpacity,0);
    assert.equal(draws.at(-1).projection,false);
    assert.equal(draws.at(-1).drawBackdrop,null);
    map.reset();map.setSize('off');frame(1200);
    assert.equal(draws.at(-1).blindOpacity,0);
    assert.equal(draws.at(-1).drawMap,null);
    assert.equal(draws.at(-1).drawBackdrop,null);
  }
  const f=displayFixture(),{frame,sync,runtime,lens,mapCanvas,panel,panes,allowed,toast,submissions,ticks,activePaints}=f;
  frame(0);
  frame(400);
  const beforeIdle=submissions.length;
  // Thirty 120 Hz callbacks span 250 ms. Three full paints are due.
  for(let i=1;i<=30;i++)frame(400+i*1000/120);
  assert.equal(submissions.length-beforeIdle,3);
  assert.ok(activePaints.slice(-3).every(active=>active===false));
  assert.equal(ticks.length,32);
  assert.equal(mapCanvas.hidden,false);

  runtime.savedSceneHolds.add('replay');
  const beforeReplay=submissions.length;
  frame(650);
  assert.equal(submissions.length,beforeReplay);
  assert.equal(ticks.length,32);
  runtime.savedSceneHolds.clear();

  lens.pitch=.4;
  frame(651);
  assert.equal(submissions.length,beforeIdle+4);
  assert.equal(activePaints.at(-1),true);
  assert.equal(mapCanvas.hidden,false);
  panel.open=true;
  frame(652);
  assert.equal(submissions.at(-1),false);
  assert.equal(mapCanvas.hidden,true);
  const menuPaints=submissions.length;
  frame(653);
  assert.equal(submissions.length,menuPaints);
  panel.open=false;
  frame(654);
  assert.equal(submissions.at(-1),true);
  assert.equal(mapCanvas.hidden,false);
  lens.view='first';
  frame(655);
  assert.equal(submissions.at(-1),true);
  lens.view='follow';
  frame(656);
  assert.equal(submissions.at(-1),true);
  f.hold();
  const beforeHold=submissions.length;
  frame(657);frame(658);
  assert.equal(submissions.length,beforeHold);
  assert.equal(ticks.at(-1),658);
  runtime.minimapPins.revision++;
  frame(659);
  assert.equal(submissions.length,beforeHold+1);
  // The keyboard's quick size command bypasses the settings dialog.
  runtime.ObservationMap.size='small';
  frame(659.5);
  assert.equal(runtime.root.dataset.mapSize,'small');
  assert.equal(submissions.length,beforeHold+2);

  // With no forward layer a compact dock must not become a full projection.
  runtime.ObservationMap.layer={normal:0,hologram:1};
  frame(659.6);
  assert.equal(runtime.root.dataset.viewLayout,'second');
  runtime.ObservationMap.size='off';
  frame(659.7);
  assert.equal(runtime.root.dataset.dockOff,'true');
  assert.equal(mapCanvas.hidden,true);
  assert.equal(submissions.at(-1),false);
  // Scope selects a compact dock even from projection mode. Respect Off
  // through the change in effective mode and keep the forward scope active.
  runtime.ObservationMap.layers=[{normal:1,hologram:.74}];
  runtime.ObservationMap.mode='projection';
  runtime.reviveOptics.enabled=true;
  frame(659.71);
  assert.equal(runtime.root.dataset.dockOff,'true');
  assert.equal(mapCanvas.hidden,true);
  assert.equal(submissions.at(-1),false);
  runtime.ObservationMap.size='large';
  frame(659.72);
  assert.equal(runtime.root.dataset.dockOff,'false');
  assert.equal(runtime.root.dataset.viewLayout,'second');
  runtime.reviveOptics.enabled=false;
  runtime.ObservationMap.mode='second';
  frame(659.8);
  assert.equal(runtime.root.dataset.dockOff,'false');
  assert.equal(runtime.root.dataset.viewLayout,'second');
  // A projection-only loadout must restore the ordinary picture when removed,
  // even during a held render turn. Re-enabling recovers the saved projection.
  Object.assign(runtime.ObservationMap,{mode:'projection',layer:{normal:0,hologram:1}});
  panes.push({},{});
  allowed.extraView=false;allowed.status=false;
  sync();sync();
  assert.equal(panes.length,1);assert.equal(mapCanvas.hidden,true);
  assert.equal(runtime.preparePinMap,null);assert.equal(runtime.lastPinSample,null);
  assert.equal(f.releases,1);assert.equal(f.closed,1);assert.equal(f.cleared,1);
  assert.equal(toast.textContent,'');assert.equal(runtime.turnNotice.hidden,true);
  frame(660);
  assert.equal(submissions.at(-1),false);
  assert.equal(runtime.root.dataset.viewLayout,'cinematic');
  assert.equal(runtime.root.dataset.dockOff,'false','hidden projection retains the full-height scene');
  const parked=submissions.length;
  frame(661);assert.equal(submissions.length,parked);
  allowed.extraView=true;allowed.status=true;sync();frame(662);
  assert.equal(submissions.length,parked+1);assert.equal(submissions.at(-1),true);
  assert.equal(runtime.root.dataset.viewLayout,'projection');assert.equal(runtime.statusVisible,true);
  assert.equal(f.releases,1);
});

test('admission preserves the selected director projection and registers every lower size in follow',()=>{
  const {frame,runtime,renderer,lens,mapCanvas,panes}=displayFixture();
  const calls=[],scene=runtime.game.getState(),handoff=[];
  const createPane=()=>({style:{},dataset:{},clientWidth:390,clientHeight:844,setAttribute(){},getAttribute(){}});
  Object.assign(mapCanvas,createPane());
  Object.assign(mapCanvas.parentElement,{append:pane=>panes.push(pane)});
  runtime.document.createElement=createPane;
  const snapshot={primary:{x:0,y:0,z:0},cameraBasis:{eye:{x:0,y:0,z:-100},
    right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:1},
    projection:{x:844/390,y:1,offsetX:0,offsetY:0}}};
  const settings=['small','medium','large'];
  runtime.ObservationMap={...globalThis.ObservationMap,automatic:true,mode:'second',size:'large',paneSizes:settings,
    draw(canvas,source,options){calls.push(options);options.readSolids?.();canvas.hidden=false;return {drawn:7};},
    hide(canvas){handoff.push('clear');canvas.hidden=true;}};
  runtime.arcadeColors={};runtime.extraViewVisible=true;
  runtime.paintObservationPanes=runInNewContext(ui.slice(ui.indexOf('function paintObservationPanes('),
    ui.indexOf('function refreshMapPresentation()'))+'\npaintObservationPanes',runtime);
  scene.mode='play';scene.map.space={plates:[],terrainPreview:[]};
  let live=true,surveys=0,feeds=[];
  lens.view='director';
  renderer.setCinematic=(_active,opening)=>assert.equal(opening,false);
  renderer.fields.mapFrame=()=>snapshot;
  renderer.fields.mapSolids=()=>{surveys++;return [];};
  renderer.draw=(_,options)=>{
    assert.equal(options.projection,true);
    if(live)assert.ok(!runtime.canvas.underlay || runtime.canvas.underlay.removed);
    assert.equal(options.drawMap().visionOpacity,1);
  };
  runtime.dockViews={draw:list=>{feeds=list;}};
  runtime.minimapPins={revision:0,angle:()=>.75,forMap:()=>[]};
  runtime.preparePinMap=()=>({geometry:[],revision:1});
  frame(0);
  assert.equal(runtime.root.dataset.viewLayout,'projection');
  assert.equal(runtime.root.dataset.dockOff,'false');
  assert.equal(surveys,1);assert.equal(panes.length,1);
  assert.equal(calls[0].projection,true);assert.equal(calls[0].compact,false);
  assert.equal(calls[0].angle,undefined);assert.equal(calls[0].selection,undefined);
  assert.equal(calls[0].terrain,scene.map.space.plates);
  assert.equal(calls[0].viewport.height,844);assert.equal(calls[0].viewport.width,390);
  assert.equal(calls[0].hidePortrait,true);
  const takeover=ui.slice(ui.indexOf('function takeControl() {'),ui.indexOf('function startSelectedGame()'));
  runtime.HTMLElement=class{};
  runtime.canvas.focus=()=>{};
  runtime.world.takeOver=()=>{handoff.push('play');scene.mode='play';};
  runInNewContext(takeover+'\ntakeControl()',runtime);
  assert.deepEqual(handoff,['play']);assert.equal(mapCanvas.hidden,false);
  assert.equal(lens.view,'director');
  live=false;lens.view='follow';
  frame(1);
  assert.equal(runtime.root.dataset.viewLayout,'second');
  assert.equal(panes.length,3);
  assert.deepEqual(panes.map(p=>p.dataset.size),settings);
  assert.equal(mapCanvas.parentElement.style.getPropertyValue('--map-aspect'),String(1/(844/390)));
  const behind=runtime.canvas.underlay;
  assert.equal(behind.style.opacity,'0.74');
  assert.equal(calls[1].projection,true);assert.equal(calls[1].cinematic,true);
  assert.equal(calls[1].terrain,calls[0].terrain);
  assert.equal(calls[1].selection,undefined);
  assert.equal(calls[1].normal,1);
  assert.equal(calls[1].hidePortrait,true);
  assert.equal(calls[1].viewport.width,960);
  assert.equal(calls[1].viewport.height,540);
  assert.equal(surveys,2);
  assert.equal(calls.at(-1).compact,true);assert.equal(calls.at(-1).angle,.75);
  assert.deepEqual(feeds,[],'the lower row never requests a first-person or regular camera feed');
  assert.deepEqual(calls.at(-1).paneSizes,settings);
  runtime.ObservationMap.automatic=false;
  renderer.setCinematic=()=>{};
  lens.view='director';live=true;frame(2);
  assert.equal(panes.length,1);
  assert.equal(calls.at(-1).projection,true);
  assert.equal(calls.at(-1).angle,undefined);
  assert.equal(behind.removed,true);
  lens.view='follow';live=false;frame(3);
  assert.equal(panes.length,3);assert.equal(calls.at(-1).compact,true);
});

function heldDock(auto=false){
  const f=displayFixture(),{runtime,renderer,mapCanvas,sync,frame}=f;
  const dock=mapCanvas.parentElement,canvases=[];
  Object.assign(runtime.root,{clientWidth:1331,clientHeight:900});
  Object.assign(dock,{clientWidth:1000,clientHeight:45});
  if(auto)Object.defineProperty(dock,'clientWidth',{get:()=>mapCanvas.hidden?0:1000});
  const snapshot={primary:{x:0,y:0,z:0},cameraBasis:{
    eye:{x:0,y:0,z:-100},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:1},
    projection:{x:1,y:1,offsetX:0,offsetY:0}
  }};
  runtime.ObservationMap={...globalThis.ObservationMap,mode:'second',size:'small',panes:[1],layer:{normal:1,hologram:.74}};
  runtime.minimapPins={revision:0,angle:()=>0,forMap:()=>[]};
  runtime.preparePinMap=()=>({geometry:[],revision:1});
  const end=ui.indexOf('function refreshMapPresentation()');
  runtime.paintObservationPanes=runInNewContext(ui.slice(ui.indexOf('function paintObservationPanes('),end)+'\npaintObservationPanes',runtime);
  runtime.arcadeColors={};
  Object.assign(mapCanvas,{style:{},setAttribute(){},getAttribute(){},getContext:()=>({clearRect(x,y,w,h){canvases.push([w,h]);}})});
  Object.defineProperties(mapCanvas,{
    clientWidth:{get:()=>mapCanvas.hidden?0:Math.min(dock.clientWidth,runtime.ObservationMap.size==='small'?180:360)},
    clientHeight:{get:()=>mapCanvas.hidden?0:dock.clientHeight}
  });
  renderer.fields.mapFrame=()=>snapshot;
  const requests=[];
  renderer.draw=(_state,options)=>{
    requests.push(options.wakeMap);
    options.drawMap?.();
  };
  f.hold();frame(0);
  assert.deepEqual(canvases,[[128,32]]);
  return {frame,sync,dock,requests,canvases,runtime};
}

test('held minimap uses the newly selected HUD dimensions before capturing a turn',()=>{
  const {runtime,frame,dock,sync,requests,canvases}=heldDock();
  let changed=false;
  runtime.updateHud=()=>{
    if(changed)return;
    changed=true;dock.clientHeight=81;sync();
  };
  frame(15);
  assert.deepEqual(canvases,[[128,32],[142,64]]);
  assert.deepEqual(requests,[true,true]);
  sync();frame(16);frame(400);
  assert.equal(requests.length,2,'unchanged HUD must keep the held image');
});

test('held minimap invalidates the pane width after a quick size change inside a fixed dock',()=>{
  const {runtime,frame,canvases,requests}=heldDock();
  runtime.ObservationMap.paneSizes=['large'];runtime.ObservationMap.size='large';frame(12);frame(240);
  assert.deepEqual(canvases,[[128,32],[128,16]]);
  assert.deepEqual(requests,[true,true]);
});

test('held minimap wakes the software draw on a viewport change without resizing a saved dock',()=>{
  const {runtime,frame,sync,requests}=heldDock();
  runtime.root.clientWidth=1047;sync();frame(9);frame(20);
  assert.deepEqual(requests,[true,true]);
  runtime.devicePixelRatio=1.75;frame(28);frame(29);
  assert.deepEqual(requests,[true,true,true]);
});

test('held minimap measures an automatic dock after showing all canvases',()=>{
  const {frame,sync,requests}=heldDock(true);
  sync();frame(16);frame(250);
  assert.deepEqual(requests,[true],'the visible row already fits');
});

test('held minimap wakes a lower bearing change inside an unchanged row',()=>{
  const {frame,runtime,requests}=heldDock();
  Object.assign(runtime,{dockViews:{clear(){}},touchDeck:{refresh(){}}});
  runtime.minimapPins.angle=()=>Math.PI/12;
  runtime.minimapPins.revision++;
  runtime.refreshMapPresentation();
  frame(16);frame(32);
  assert.deepEqual(requests,[true,true]);
});

test('a restored minimap paints current peers even when the new selector repeats a revision',()=>{
  const {frame,runtime,renderer,mapCanvas,allowed,sync}=displayFixture();
  const dock=mapCanvas.parentElement;
  Object.assign(runtime.root,{clientWidth:1280,clientHeight:720});
  Object.assign(dock,{clientWidth:1272,clientHeight:153});
  const positions=[],revisions=[],pins=[];
  let clears=0,peerX=-40;
  const ctx={save(){},restore(){},clip(){},beginPath(){},closePath(){},fill(){},stroke(){},moveTo(){},lineTo(){},
    clearRect(){clears++;positions.length=0;},ellipse(x){positions.push(x);}};
  Object.assign(mapCanvas,{style:{},clientWidth:144,clientHeight:153,setAttribute(){},getAttribute(){},getContext:()=>ctx});
  const snapshot={primary:{x:0,y:0,z:0},cameraBasis:{
    eye:{x:0,y:66,z:312},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:-1},
    projection:{x:1,y:1,offsetX:0,offsetY:0}
  }};
  runtime.ObservationMap={...globalThis.ObservationMap,mode:'second',size:'small',panes:[1]};
  runtime.THREE=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  runtime.arcadeColors=null;
  runtime.minimapPins={revision:0,angle:()=>0,forMap:()=>pins};
  runtime.preparePinMap=null;
  runtime.createPinMapFrame=T=>{
    const select=createPinMapFrame(T);
    return (...args)=>{const value=select(...args);revisions.push(value.revision);return value;};
  };
  const end=ui.indexOf('function refreshMapPresentation()');
  runtime.paintObservationPanes=runInNewContext(ui.slice(ui.indexOf('function paintObservationPanes('),end)+'\npaintObservationPanes',runtime);
  renderer.fields.mapFrame=()=>snapshot;
  renderer.fields.mapSolids=()=>[{round:true,surveyId:'peer',x:peerX/29,y:0,z:-30/29,w:20/29,h:20/29,color:0xffffff}];
  renderer.draw=(_scene,options)=>options.drawMap?.();
  frame(0);
  assert.equal(clears,1);assert.equal(positions.length,2);assert.ok(positions[0]<72);
  allowed.extraView=false;sync();frame(20);
  peerX=40;frame(140);
  assert.equal(mapCanvas.hidden,true);assert.equal(clears,1);
  allowed.extraView=true;sync();frame(200);
  assert.equal(revisions[0],revisions[1]);
  assert.equal(clears,2);assert.equal(positions.length,2);assert.ok(positions[0]>72);
  frame(720);frame(1400);
  assert.equal(clears,2,'the restored stationary pane stays cached');
});

test('the first regular title handoff measures the same full scene as the settled dock',()=>{
  function open(w,h,{view='follow',sightline='elevated',placed=false,measured,direct=false,hidden=false,menu=false}={}){
    const {runtime:r,renderer,lens,frame,mapCanvas}=displayFixture();
    const scene=r.game.getState(),dock=mapCanvas.parentElement,root=r.root;
    Object.assign(root,{clientWidth:w,clientHeight:h,getBoundingClientRect:()=>({width:w,height:h,bottom:h})});
    let band='';
    root.style={getPropertyValue:()=>band,setProperty:(key,value)=>{if(key==='--rear-band')band=value;}};
    if(measured!==undefined)root.dataset.dockInside=measured;
    const height=()=>root.dataset.viewLayout==='second' && root.dataset.dockInside!=='true'?Math.round(.9*h-3):h;
    Object.defineProperty(r.canvas,'clientHeight',{get:height});
    Object.assign(dock,{clientWidth:w-8,clientHeight:.1*h,hasAttribute:k=>placed && k==='data-loadout-placed',
      getBoundingClientRect:()=>({bottom:h-3,top:h-3-.1*h})});
    Object.assign(lens,{sightline,cameraHeight:0,zoom:1});
    renderer.setCinematic=active=>{lens.view=active?'director':view;};
    const snapshot={primary:{x:0,y:0,z:0},rearDeck:[[-200,0],[200,0],[200,-200],[-200,-200]].map(([x,z])=>({x,y:0,z})),
      cameraBasis:{eye:{x:0,y:25,z:-100},near:1,far:1000,right:{x:-1,y:0,z:0},up:{x:0,y:1,z:0},
        forward:{x:0,y:0,z:1},projection:{x:1,y:2,offsetX:0,offsetY:0}}};
    renderer.fields.mapFrame=()=>snapshot;
    r.rearDeckHeight=rearDeckHeight;
    r.ObservationMap={...globalThis.ObservationMap,automatic:true,mode:'second',size:'small',panes:[1]};
    r.minimapPins={revision:0,angle:()=>0,forMap:()=>[]};
    r.preparePinMap=()=>({geometry:[],revision:1});
    r.paintObservationPanes=()=>({visionOpacity:1,drawn:0});
    const seen=[];
    renderer.draw=(_state,options)=>{
      const before=height();
      options.drawMap?.();
      seen.push([before,height(),band]);
    };
    if(hidden || menu){
      r.extraViewVisible=!hidden;r.panel.open=menu;frame(0);
      assert.equal(root.dataset.viewLayout,'cinematic');
      assert.equal(root.dataset.dockInside,undefined);
      r.extraViewVisible=true;r.panel.open=false;
    }else if(!direct){scene.mode='demo';frame(0);}
    scene.mode='play';frame(16);frame(240);
    return seen;
  }
  for(const [w,h] of [[411,849],[480,900],[1280,720],[200,1600]]){
    const rows=open(w,h);
    assert.deepEqual(rows,[[h,h,''],[h,h,Math.floor(h/4)+'px'],[h,h,Math.floor(h/4)+'px']]);
    assert.deepEqual(open(w,h,{direct:true}),rows.slice(1),'Initiate Immersion can enter play without a demo frame');
    assert.deepEqual(open(w,h,{hidden:true}),rows,'an initially hidden pane measures on first display');
    assert.deepEqual(open(w,h,{menu:true}),rows,'closing an opening menu uses the same first measurement');
  }
  for(const saved of [{view:'first'},{sightline:'level'},{placed:true},{measured:'false'}]){
    assert.equal(open(411,849,saved)[1][0],761,'an existing layout or different lens retains the current measurement path');
  }
});

test('a fitted minimap restores the measured scene before the first mixed paint after hologram only',()=>{
  for(const via of ['cycle','menu','demo','resize','off','short','placed','height']){
    const {runtime:r,renderer,lens,frame,mapCanvas}=displayFixture(),root=r.root,dock=mapCanvas.parentElement;
    let w=411,h=849,band='',space=209,custom='';
    const scene=r.game.getState(),height=()=>root.dataset.viewLayout==='second' &&
      root.dataset.dockInside!=='true'?Math.round(.9*h-3):h;
    Object.assign(root,{getBoundingClientRect:()=>({width:w,height:h,bottom:h}),
      style:{getPropertyValue:()=>band,setProperty:(_,v)=>{band=v;}}});
    Object.assign(dock,{hasAttribute:key=>key===custom,getBoundingClientRect:()=>({bottom:h-3,top:custom?h/2:h-3-.1*h})});
    Object.assign(lens,{sightline:'elevated',cameraHeight:0,zoom:1});
    renderer.setCinematic=active=>{lens.view=active?'director':'follow';};
    renderer.fields.mapFrame=emptyFrame;
    r.rearDeckHeight=()=>space;
    r.ObservationMap={...globalThis.ObservationMap,automatic:true,mode:'second',size:'small',panes:[1]};
    r.minimapPins={revision:0,angle:()=>0,forMap:()=>[]};
    r.preparePinMap=()=>({geometry:[],revision:1});
    r.paintObservationPanes=()=>({visionOpacity:1,drawn:0});
    const seen=[];
    renderer.draw=(_,options)=>{const before=height();options.drawMap?.();seen.push([before,height(),band]);};
    function layer(i,time){r.ObservationMap.layer=r.ObservationMap.layers[i];r.ObservationMap.visibility=i;frame(time);}
    layer(0,0);layer(3,200);
    assert.deepEqual(seen.at(-1),[761,761,''],via+' enters the reserved strip');
    if(via==='resize'){w=1280;h=720;space=156;}
    if(via==='short')space=0;
    if(via==='placed'||via==='height')custom='data-loadout-'+via;
    layer(3,400);
    if(via==='cycle')layer(4,600);
    if(via==='off'){r.ObservationMap.size='off';frame(600);r.ObservationMap.size='small';}
    if(via==='menu'){r.panel.open=true;frame(600);r.panel.open=false;}
    if(via==='demo'){scene.mode='demo';frame(600);scene.mode='play';}
    layer(0,800);layer(0,1000);
    const expected=custom || !space?[761,761,'']:[h,h,space+'px'];
    assert.deepEqual(seen.at(-2),expected,via+' first mixed draw');
    assert.deepEqual(seen.at(-1),expected,via+' settled mixed draw');
  }
});

test('moving a compact dock without resizing restores the same scene on the first return from projection',async()=>{
  const css=await readFile(new URL('../plate/observation-map.css',import.meta.url),'utf8');
  // The DOM fixture has no CSS engine. Resolve the placed dock's local
  // height override, falling back to the last inherited automatic band.
  const placedRule=css.match(/#map-dock\[data-loadout-placed\]:not\(\[data-loadout-height\]\)\s*\{([^}]*)\}/)?.[1]??'';
  const localHeight=/--pane-height:\s*var\(--map-height\)/.test(placedRule);
  const {runtime:r,renderer,lens,frame,mapCanvas}=displayFixture(),root=r.root,dock=mapCanvas.parentElement;
  let w=411,h=849,band='',placed=false;
  const compact=()=>root.dataset.viewLayout==='second',inside=()=>root.dataset.dockInside==='true';
  const sceneHeight=()=>compact()&&!inside()?Math.round(.9*h-3):h;
  Object.assign(root,{getBoundingClientRect:()=>({width:w,height:h,bottom:h}),
    style:{getPropertyValue:()=>band,setProperty:(_,v)=>{band=v;}}});
  Object.assign(dock,{hasAttribute:key=>placed&&key==='data-loadout-placed',
    getBoundingClientRect(){
      const height=inside()&&band&&!(placed&&localHeight)?parseFloat(band)-3:h*.1;
      // At the upper drag stop the saved center is 15dvh above the inset.
      const center=h-3-(placed?h*.15:height/2);
      return {top:center-height/2,bottom:center+height/2};
    }});
  Object.assign(lens,{sightline:'elevated',cameraHeight:0,zoom:1});
  renderer.fields.mapFrame=emptyFrame;
  r.rearDeckHeight=()=>w===411?209:156;
  r.ObservationMap={...globalThis.ObservationMap,mode:'second',size:'small',panes:[1]};
  r.minimapPins={revision:0,angle:()=>0,forMap:()=>[]};
  r.preparePinMap=()=>({geometry:[],revision:1});
  r.paintObservationPanes=()=>({visionOpacity:1,drawn:0});
  const seen=[];
  renderer.draw=(_,options)=>{const before=sceneHeight();options.drawMap?.();seen.push([before,sceneHeight(),band]);};
  frame(0);
  r.ObservationMap.mode='projection';frame(200);
  w=2560;h=720;frame(400);
  r.ObservationMap.mode='second';placed=true;frame(600);frame(800);frame(1000);
  assert.deepEqual(seen.slice(-3),[[720,720,''],[720,720,''],[720,720,'']]);
  assert.equal(seen[0][2],'209px');
});
