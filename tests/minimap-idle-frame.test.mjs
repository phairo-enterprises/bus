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
  const submissions=[],ticks=[];
  // The renderer projects the housing out of sight at the initial pitch.
  // Exercise the real display loop, including the idle timer and input wakeup.
  const renderer={
    viewState:()=>lens,viewAngles:()=>[lens.view,lens.pitch,lens.zoom],setCinematic:idle,overviewProgress:()=>0,
    fields:{inspect:()=>({configured:{outer:1}}),farResolution:()=>1},
    draw(_scene,{drawMap}){
      submissions.push(Boolean(drawMap));
      if(drawMap)mapCanvas.hidden=lens.pitch===0;
    }
  };
  const frame=runInNewContext(displayState+'\n'+frameSource+'\nframe',{
    renderer,panel,performance,advanceCabinetTurn:idle,showTurnForecast:idle,isOpeningWalk:off,
    createTurnRendering:()=>({prepare:()=>({hold:false,paint:false}),painted:idle,reset:idle}),
    observationMap:mapCanvas,courtyardCadence,hubId:scene.mapId,
    shellActive:on,document:{},currentDialog:'settings',controlsBlocked:off,commandsBlocked:false,pollPad:idle,
    isMapWalk:off,freeFlight:off,courtyardTour:null,program:false,raceSpectator:null,spiralPortals:{},transfer:null,
    world:{tick:time=>ticks.push(time),view:identity,live:off,status:idle,waitRooms:{state:()=>({})}},
    game:{getState:()=>scene,notePaint:idle,driving:{view:identity}},playBudget:()=>({rendering:false}),gauge:{syncScope:idle},
    revive:{getState:()=>({})},hollowScene:{getState:()=>({})},lastLessonRoom:null,
    mapView:{},canvas:{clientWidth:960,clientHeight:540},devicePixelRatio:1,screenFeeds:{hasSources:off},
    mapFocused:false,mapControls:{update:idle},reducedMotion:{matches:false},
    hologramInspection:null,ObservationMap:{hide:canvas=>{canvas.hidden=true;},placement:idle,visionOpacity:on,overviewRatio:()=>1},
    worldRasterMode:idle,centerRasterMode:idle,cabinetDetail:idle,textViewActive:off,pendingFrameComparison:false,
    newsroom:{view:idle},reviveOptics:{draw:idle},tutorialRoomAt:idle,renderTutorialCaptions:idle,
    renderSpiralMarker:idle,updateHud:idle,isHollowSoul:off,reviveActive:off,localCourtyard:on,
    localPortalWalk:idle,renderPortalNetwork:idle,ARCHITECT_GATES:[],renderSpeech:idle,nearbyRoom:null,
    renderWaitRooms:idle,broadcast:null,requestAnimationFrame:idle
  });
  frame(0);
  frame(400);
  const beforeIdle=submissions.length;
  // Thirty 120 Hz callbacks span 250 ms. Three full paints are due.
  for(let i=1;i<=30;i++)frame(400+i*1000/120);
  assert.equal(submissions.length-beforeIdle,3);
  assert.equal(ticks.length,32);
  assert.equal(mapCanvas.hidden,true);

  lens.pitch=.4;
  frame(651);
  assert.equal(submissions.length,beforeIdle+4);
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
});
