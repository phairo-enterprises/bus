import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {courtyardCadence} from '../plate/courtyard-cadence.js';

const ui=await readFile(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
const displayState=ui.slice(ui.indexOf('let displayFrame ='),ui.indexOf('let commandsBlocked'));
const frameSource=ui.slice(ui.indexOf('function frame(time)'),ui.indexOf('function syncShell()'));

test('holographic view coasts at courtyard cadence, survives first person and pauses behind menus',()=>{
  const idle=()=>{},off=()=>false,on=()=>true,identity=value=>value;
  const scene={mapId:'backup-strats',map:{},mode:'play',actor:{}};
  const lens={view:'follow',zoom:1,pitch:0};
  const mapCanvas={hidden:true},panel={open:false};
  const submissions=[],ticks=[],activePaints=[];
  let hold=false;
  // A stationary hologram and regular view share the display cadence.
  // Exercise the real display loop, including the idle timer and input wakeup.
  const renderer={
    viewState:()=>lens,viewAngles:()=>[lens.view,lens.pitch,lens.zoom],setCinematic:idle,overviewProgress:()=>0,
    mapAnchor:idle,fields:{inspect:()=>({configured:{outer:1}}),farResolution:()=>1,mapFrame:idle},
    draw(_scene,{drawMap}){
      submissions.push(Boolean(drawMap));
      if(drawMap)mapCanvas.hidden=false;
    }
  };
  const runtime={
    graphicsEdition:()=>'5.0',root:{dataset:{}},renderer,panel,performance,advanceCabinetTurn:idle,showTurnForecast:idle,isOpeningWalk:off,
    createTurnRendering:()=>({prepare:()=>({hold,paint:false}),painted:idle,reset:idle}),
    observationMap:mapCanvas,minimapPins:{revision:0},courtyardCadence,hubId:scene.mapId,originalCourtyard:true,terrainPaint:idle,
    shellActive:on,document:{},currentDialog:'settings',controlsBlocked:off,commandsBlocked:false,pollPad:idle,
    isMapWalk:off,freeFlight:off,courtyardTour:null,program:false,raceSpectator:null,spiralPortals:{},transfer:null,
    world:{tick:time=>ticks.push(time),view:identity,live:off,status:idle,waitRooms:{state:()=>({})}},
    game:{getState:()=>scene,notePaint:(_time,_cost,_gap,_budget,active)=>activePaints.push(active),driving:{view:identity}},playBudget:()=>({rendering:false}),gauge:{syncScope:idle},
    revive:{getState:()=>({})},hollowScene:{getState:()=>({})},lastLessonRoom:null,
    canvas:{clientWidth:960,clientHeight:540},devicePixelRatio:1,screenFeeds:{hasSources:off},
    heldSources:new Map(),flightStick:{x:0,y:0},
    reducedMotion:{matches:false},ObservationMap:{mode:'second',visibility:0,layer:{normal:1,hologram:.74},hide:canvas=>{canvas.hidden=true;}},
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
  assert.equal(mapCanvas.hidden,false);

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
  hold=true;
  const beforeHold=submissions.length;
  frame(657);frame(658);
  assert.equal(submissions.length,beforeHold);
  assert.equal(ticks.at(-1),658);
  runtime.minimapPins.revision++;
  frame(659);
  assert.equal(submissions.length,beforeHold+1);
});
