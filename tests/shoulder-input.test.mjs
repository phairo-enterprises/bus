import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {cameraModes,cameraZoomPercents,createCameraViewState,createFollowCameraHeight,followHeightOptions,hasFollowHeight} from '../plate/plate-camera.js';
import {createFocusedGamepadReader,sampleStandardGamepad} from '../plate/gamepad-input.js';
import {renderingSaveControls} from '../plate/rendering-preferences.js';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function section(start,end){
  const first=ui.indexOf(start),last=ui.indexOf(end,first);
  assert.ok(first>=0 && last>first,'locate '+start);
  return ui.slice(first,last);
}

test('Camera settings select the shoulder sightline, restore it on reload and preserve per-zoom heights',()=>{
  const records=new Map(),storage={getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v)};
  let rail=createFollowCameraHeight(storage);
  const lens=createCameraViewState('follow'),controls=new Map(),preferences={mainFisheye:1};
  const renderer={viewState:()=>({modes:cameraModes,view:lens.view,zoom:lens.zoom,minZoom:lens.minZoom,
    slots:[],slot:'auto',cameraHeight:rail.at(lens.zoom),sightline:rail.sightline,nearEndpoint:rail.nearEndpoint}),
    setNearEndpoint:rail.setNearEndpoint,setSightline:value=>rail.setSightline(value),setZoom:lens.setZoom,setCameraHeight:value=>rail.set(lens.view,lens.zoom,value),
    fields:{inspect:()=>({configured:{center:12,outer:22,resolution:256}})}};
  const element=()=>Object.assign(new EventTarget(),{dataset:{},append(){},setAttribute(){},replaceChildren(){}});
  const open=runInNewContext(section('function openCameraViews()','let pendingFrameComparison=')+'\nopenCameraViews',{
    preferences,save(){},syncWorldPointer(){},renderingSaveControls,commandBoard:true,
    renderer,game:{getState:()=>({mapId:'course'})},hubId:'backup-strats',rendererOptions:{mouseTurn:()=>1},
    document:{createDocumentFragment:element,createElement:element},Option:class {},
    makeSelect(label,options,value){
      const field=element(),select=element();select.options=options;select.value=value;
      controls.set(label,{field,select});return [field,select];
    },
    cameraZoomPercents,hasFollowHeight,followHeightOptions,switchPlateView:lens.select,tex:element,button:element,
    FAR_RESOLUTIONS:[],CENTER_RESOLUTIONS:[],WORLD_RASTER_MODES:[],centerRasterMode:()=>'',worldRasterMode:()=>'',
    reviveOptics:{enabled:false,focus:0},scopeControls:{enable(active){assert.equal(active,false);}},
    eyeManeuvers:[],requestFrameComparison(){},openGraphicsSettings(){},
    openDialog(id,title,...children){assert.equal(id,'camera');assert.ok(children.includes(controls.get('Third-person sightline').field));}
  });
  const choose=(name,value)=>{const {select}=controls.get(name);select.value=value;select.onchange();};
  const sight='Third-person sightline',height='Third-person height at this zoom';
  open();
  assert.equal(controls.has('Main view fisheye'),false);
  assert.equal(controls.get('Camera smoothing').select.value,'off');
  choose('Camera smoothing','on');
  assert.equal(preferences.cameraSmoothing,true);
  open();assert.equal(controls.get('Camera smoothing').select.value,'on');
  choose('Camera smoothing','off');
  assert.equal(preferences.cameraSmoothing,false);
  assert.equal(controls.get('Mouse pointer during play').select.value,'show');
  choose('Mouse pointer during play','hide');
  assert.equal(preferences.hideWorldPointer,true);
  assert.equal(controls.get(sight).select.value,'elevated');
  assert.ok(controls.get(sight).select.options.some(([id])=>id==='shoulder'));
  choose('Zoom','200');choose(height,'-50');choose(sight,'shoulder');
  choose('First-person endpoint','barrel');
  assert.equal(controls.get(height).field.hidden,true);assert.equal(lens.zoom,2);
  rail=createFollowCameraHeight(storage);open();
  assert.equal(controls.get(sight).select.value,'shoulder');
  assert.equal(controls.get('First-person endpoint').select.value,'barrel');
  choose('Camera view','free');assert.equal(controls.get(sight).field.hidden,true);
  assert.equal(controls.get('First-person endpoint').field.hidden,true);
  choose('Camera view','follow');assert.equal(controls.get(sight).field.hidden,false);
  choose(sight,'elevated');
  assert.equal(controls.get('First-person endpoint').select.value,'barrel');
  assert.equal(controls.get(height).field.hidden,false);assert.equal(controls.get(height).select.value,'-50');
});

test('W, dash, both triggers and fire keep independent holds while the shoulder sightline is zoomed',()=>{
  const bindings=section('const bindings =','function releaseInputs()');
  const keyboard=section('function keyboard(event', "window.addEventListener('keydown', e => keyboard");
  const padPoll=section('let lastPad =','try {\n  const receive=program');
  const zoom=section('function stepZoom(', 'function zoomAction(');
  const storage=new Map();
  const lens=createCameraViewState('follow');
  const height=createFollowCameraHeight({getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)});
  height.setSightline('shoulder');
  lens.setZoom(2);
  const buttons=[],pad={mapping:'standard',axes:[0,0,0,0],buttons};
  const doc=Object.assign(new EventTarget(),{defaultView:new EventTarget(),hasFocus:()=>true});
  const state={mapId:'backup-strats',map:{space:{}},mode:'play',hasClutch:true,equipment:{gun:true}};
  const held=new Set(),edges=[];
  const press=(action,down)=>{
    edges.push([action,down]);
    if(down)held.add(action);else held.delete(action);
  };
  const off=()=>false;
  const movementPresentation=section('function enterMovementView()', 'function cycleMapView()');
  let moved=false;
  const device=runInNewContext([bindings,keyboard,padPoll,zoom,movementPresentation,'({keyboard,pollPad})'].join('\n'),{
    extraViewVisible:true,touchDemo:null,game:{mapId:state.mapId,getState:()=>state,press,driving:{manual:true}},hubId:state.mapId,
    ObservationMap:{moved(){if(moved)return false;moved=true;return true;}},refreshMapPresentation(){},
    world:{input(){}},renderer:{viewState:()=>({view:lens.view,zoom:lens.zoom,sightline:height.sightline})},
    rendererOptions:{zoomControl:{read:()=>lens.zoom,set:lens.setZoom}},
    document:doc,navigator:{getGamepads:()=>[pad]},createFocusedGamepadReader,sampleStandardGamepad,
    isHollowSoul:off,reviveActive:off,freeFlight:off,controlsBlocked:off,shellActive:()=>true,
    program:false,commandBoard:false,integrated:false,raceSpectator:null,hologramInspection:null,panel:{open:false}
  });
  const key=(code,down=true)=>device.keyboard({code,preventDefault(){}},down);
  key('KeyW');key('ShiftLeft');key('KeyJ');
  assert.deepEqual(held,new Set(['forward','dash','shoot']));
  for(const i of [5,6,7])buttons[i]={pressed:true};
  device.pollPad(0);
  key('ShiftLeft',false);key('KeyJ',false);
  assert.deepEqual(held,new Set(['forward','dash','shoot','clutch']));
  key('Equal');assert.equal(lens.zoom,2.5);
  key('Minus');assert.equal(lens.zoom,2);
  assert.equal(height.sightline,'shoulder');
  for(const i of [5,6,7])buttons[i].pressed=false;
  device.pollPad(16);
  assert.deepEqual(held,new Set(['forward']));
  key('KeyW',false);
  assert.equal(held.size,0);
  for(const action of ['forward','dash','shoot','clutch']){
    assert.deepEqual(edges.filter(([id])=>id===action).map(([,down])=>down),[true,false]);
  }
});
