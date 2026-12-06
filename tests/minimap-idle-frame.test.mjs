import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {courtyardCadence} from '../plate/courtyard-cadence.js';

const ui=await readFile(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
const displayState=ui.slice(ui.indexOf('let displayFrame ='),ui.indexOf('let commandsBlocked'));
const frameSource=ui.slice(ui.indexOf('function frame(time)'),ui.indexOf('function syncShell()'));

test('an offscreen minimap coasts at courtyard cadence and responds to camera and menu changes',()=>{
  const idle=()=>{},off=()=>false,on=()=>true,identity=value=>value;
  const scene={mapId:'backup-strats',map:{},mode:'play',actor:{}};
  const lens={view:'follow',zoom:1,pitch:0};
  const mapCanvas={hidden:true},panel={open:false};
  const submissions=[],ticks=[],inspectionFrames=[],activePaints=[];
  let hold=false;
  // The renderer projects the housing out of sight at the initial pitch.
  // Exercise the real display loop, including the idle timer and input wakeup.
  const renderer={
    viewState:()=>lens,viewAngles:()=>[lens.view,lens.pitch,lens.zoom],setCinematic:idle,overviewProgress:()=>0,
    mapAnchor:idle,fields:{inspect:()=>({configured:{outer:1}}),farResolution:()=>1,mapFrame:idle},
    draw(_scene,{drawMap}){
      submissions.push(Boolean(drawMap));
      if(drawMap)mapCanvas.hidden=lens.pitch===0;
    }
  };
  const runtime={
    renderer,panel,performance,advanceCabinetTurn:idle,showTurnForecast:idle,isOpeningWalk:off,
    createTurnRendering:()=>({prepare:()=>({hold,paint:false}),painted:idle,reset:idle}),
    observationMap:mapCanvas,courtyardCadence,hubId:scene.mapId,
    shellActive:on,document:{},currentDialog:'settings',controlsBlocked:off,commandsBlocked:false,pollPad:idle,
    isMapWalk:off,freeFlight:off,courtyardTour:null,program:false,raceSpectator:null,spiralPortals:{},transfer:null,
    world:{tick:time=>ticks.push(time),view:identity,live:off,status:idle,waitRooms:{state:()=>({})}},
    game:{getState:()=>scene,notePaint:(_time,_cost,_gap,_budget,active)=>activePaints.push(active),driving:{view:identity}},playBudget:()=>({rendering:false}),gauge:{syncScope:idle},
    revive:{getState:()=>({})},hollowScene:{getState:()=>({})},lastLessonRoom:null,
    mapView:{},canvas:{clientWidth:960,clientHeight:540},devicePixelRatio:1,screenFeeds:{hasSources:off},
    heldSources:new Map(),flightStick:{x:0,y:0},inspectHologram:idle,mapZoom:()=>1,
    mainFisheye:0,mapFisheye:.22,fisheyePoint:identity,unfisheyePoint:identity,
    mapFocused:false,mapControls:{update:idle,layout:()=>({})},reducedMotion:{matches:false},
    hologramInspection:null,ObservationMap:{draw:(_canvas,_scene,opts)=>inspectionFrames.push(opts.inspection?.yaw),
      hide:canvas=>{canvas.hidden=true;},placement:idle,visionOpacity:on,overviewRatio:()=>1},
    worldRasterMode:idle,centerRasterMode:idle,cabinetDetail:idle,textViewActive:off,pendingFrameComparison:false,
    newsroom:{view:idle},reviveOptics:{draw:idle},tutorialRoomAt:idle,renderTutorialCaptions:idle,
    renderSpiralMarker:idle,updateHud:idle,isHollowSoul:off,reviveActive:off,localCourtyard:on,
    localPortalWalk:idle,renderPortalNetwork:idle,ARCHITECT_GATES:[],renderSpeech:idle,nearbyRoom:null,
    renderWaitRooms:idle,broadcast:null,requestAnimationFrame:idle
  };
  const frame=runInNewContext(displayState+'\n'+frameSource+'\nframe',runtime);
  frame(0);
  frame(400);
  const beforeIdle=submissions.length;
  // Thirty 120 Hz callbacks span 250 ms. Three full paints are due.
  for(let i=1;i<=30;i++)frame(400+i*1000/120);
  assert.equal(submissions.length-beforeIdle,3);
  assert.ok(activePaints.slice(-3).every(active=>active===false));
  assert.equal(ticks.length,32);
  assert.equal(mapCanvas.hidden,true);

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
  assert.equal(submissions.at(-1),false);
  lens.view='follow';
  frame(656);
  assert.equal(submissions.at(-1),true);
  hold=true;
  const beforeHold=submissions.length;
  runtime.hologramInspection={yaw:0,pitch:0};frame(657);
  runtime.hologramInspection.yaw=.3;frame(658);frame(659);
  runtime.hologramInspection=null;frame(660);
  assert.deepEqual(inspectionFrames,[0,.3,undefined]);
  runtime.mapControls.magnification=.7;frame(661);
  runtime.mapControls.pan=.75;frame(662);frame(663);
  assert.equal(inspectionFrames.length,5);
  assert.equal(submissions.length,beforeHold);
  assert.equal(ticks.at(-1),663);
});

test('inspection releases held movement, keeps selected opacity and rearms gamepad movement and look after release',()=>{
  const section=(start,end)=>ui.slice(ui.indexOf(start),ui.indexOf(end,ui.indexOf(start)));
  const modes=[],presses=[],worldMoves=[],turns=[],opacities=[];
  const pad={forward:true,lookX:0,lookY:0};
  const off=()=>false,idle=()=>{};
  const runtime={
    game:{getState:()=>({mode:'play',map:{space:true}}),clearInput:()=>presses.push('clear'),press:(...values)=>presses.push(values)},
    world:{clear:()=>worldMoves.push('clear'),input:(...values)=>worldMoves.push(values)},
    isHollowSoul:off,reviveActive:off,freeFlight:off,hubId:'hub',mapFocused:false,hologramInspection:null,
    pressedKeys:new Map(),heldSources:new Map(),flightStick:{x:0,y:0},reviveStick:{x:0,y:0},
    lastPad:{},heldOnGuestExit:new Set(),touchDeck:null,document:{querySelectorAll:()=>[]},
    mapControls:{setFocused:value=>modes.push(value)},mapView:{setAttribute:idle},restingOpacity:.58,
    ObservationMap:{setOpacity:value=>opacities.push(value)},program:false,panel:{},controlsBlocked:off,
    raceSpectator:null,lastDisplayTime:0,readPadKeys:()=>({...pad}),renderer:{orbit:(x,y)=>turns.push([x,y])}
  };
  const methods=runInNewContext([
    section('function hold(action','function releaseInputs()'),
    section('function updateMapFocus(','function mapZoom()'),
    section('function pollPad(time)','\ntry {'),
    '({hold,pollPad,updateMapFocus})'
  ].join('\n'),runtime);
  methods.hold('forward','KeyW',true);methods.pollPad(16);
  assert.deepEqual(presses,[['forward',true]]);
  methods.updateMapFocus(true);
  assert.deepEqual(presses,[['forward',true],'clear']);assert.deepEqual(worldMoves,presses);
  methods.hold('right','KeyD',true);pad.lookX=1;methods.pollPad(32);
  assert.equal(runtime.heldSources.get('right').size,1);
  assert.equal(presses.length,2);assert.equal(turns.length,1);
  methods.updateMapFocus(false);methods.pollPad(48);
  assert.equal(presses.length,3);assert.equal(turns.length,1);
  pad.forward=false;pad.lookX=0;methods.pollPad(64);
  pad.forward=true;pad.lookX=1;methods.pollPad(80);
  assert.deepEqual(presses.at(-1),['forward',true]);assert.deepEqual(worldMoves,presses);
  assert.equal(turns.length,2);assert.deepEqual(modes,[true,false]);assert.deepEqual(opacities,[.58,.58]);
});
