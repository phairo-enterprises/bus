import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {IDBFactory} from 'fake-indexeddb';
import {captureComparison,readComparison} from '../plate/frame-comparison.js';
import {openFrameComparison} from '../plate/frame-comparison-commands.js';
import {comparisonStore,decodeComparison} from '../plate/frame-comparison-record.js';
import {measureRegion,regionSelection} from '../plate/frame-comparison-region.js';
import {createHash} from 'node:crypto';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
const section=(start,end)=>ui.slice(ui.indexOf(start),ui.indexOf(end,ui.indexOf(start)));

// A single reusable framebuffer changes immediately after each callback.
function fixture(behindDock=false){
  let page,editing,outer=true,draws=0,download,blocked=false,fail=false;
  const doc={body:{dataset:{titleBuild:'title-fixture'}},createElement(tag){
    const node={style:{},ownerDocument:doc,setAttribute(){},append(){},click(){if(tag==='a')download=this.href;}};
    if(tag==='canvas'){
      const ctx={
        drawImage(source){node.bytes=source.bytes.slice();},
        getImageData(){
          if(blocked)throw new DOMException('Restricted','SecurityError');
          return {data:node.bytes.slice()};
        },
        createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
        putImageData(image){node.bytes=image.data.slice();}
      };
      node.getContext=()=>ctx;
    }
    return node;
  }};
  const browser={document:doc,indexedDB:new IDBFactory(),setTimeout:fn=>fn(),
    URL:{createObjectURL:blob=>blob,revokeObjectURL(){}}};
  const ctx={
    show(next){page=next;editing=null;},
    edit(label,value,submit,cancel){editing={label,value,submit,cancel};page=null;},
    currentVisit(){const active=page,field=editing;return ()=>active===page&&field===editing;}
  };
  const state={mapId:'test-map',map:{},tick:42,actor:{x:19}};
  const view={view:'follow',zoom:1,nearEndpoint:'head'};
  const canvas=Object.assign(doc.createElement('canvas'),{width:2,height:1,clientWidth:2,clientHeight:1});
  let faceSize=0;
  const renderer={
    fields:{inspect:()=>({configured:{center:12,outer:22,resolution:512},outerComparison:outer,
      centerDistance:outer ? .01 : 12,middleDistance:outer ? .02 : 22}),farResolution:()=>outer?2048:512,setOuterComparison:on=>{outer=on;}},
    viewState:()=>view,opticalBasis:()=>({eye:{x:3,y:4,z:5},projection:{x:2,y:1}}),
    sphereComparison:()=>({faceSize,faces:[1,3]}),
    draw(s,options){
      draws++;
      assert.equal(s,state);assert.equal(outer,false);
      assert.equal(options.avatarHud,false);assert.equal(options.drawMap,null);assert.equal(options.projection,false);
      assert.equal(options.demoMenu,false);
      canvas.bytes=Uint8ClampedArray.of(192,88,0,255,0,3,4,255);
      options.compareFrame('fields',canvas);
      if(fail)throw Error('Sphere failed');
      canvas.bytes.set([200,29,1]);faceSize=257;
      options.compareFrame('sphere',canvas);
      canvas.bytes.fill(0);faceSize=0;
    }
  };
  const idle=()=>{};
  let releases=0;
  const shell=runInNewContext(section('let pendingFrameComparison=','function toggleOuterComparison()')+
    '({open:requestFrameComparison,paint(){'+
    section('if(pendingFrameComparison&&!pendingFrameComparison.current()', 'const campaign=hollow.visible')+
    'if(!pendingFrameComparison)return;'+
    section('const compare=pendingFrameComparison;', 'if(renderTurns){')+
    '}})',{
      openFrameComparison:(context,options)=>openFrameComparison(context,{...options,browser}),
      panel:{open:false},currentDialog:'',touchDeck:null,feeds:[],textViewActive:()=>false,
      startFeature:()=>ctx,openCameraViews:()=>ctx.show({id:'plate-camera'}),commandBoard:{},releaseInputs:()=>releases++,
      captureComparison,sceneEnvironment:()=>({revision:'fixture-assets'}),canvas,cameraState:state,renderer,document:doc,
      root:{dataset:{titleBuild:'plate-fixture'}},devicePixelRatio:1,graphicsEdition:()=> '5.0',centerRasterMode:()=> 'standard',
      worldRasterMode:()=> 'display',lightingMode:idle,cabinetDetail:idle,performance,screenFeeds:{},forecast:null,
      newsroom:{},reducedMotion:{matches:false},program:false,interval:0,transfer:null,openingCamera:false,scoped:false,
      loadoutRepaint:false,showMap:true,paintedPinRevision:1,minimapPins:{revision:1},drawMap:assert.fail,behindDock,viewMode:behindDock?'second':'projection'
    });
  return {shell,renderer,view,state,browser,press:id=>page.items.find(item=>item.id===id).run(),
    get page(){return page;},get editing(){return editing;},get download(){return download;},
    get draws(){return draws;},get releases(){return releases;},get outer(){return outer;},
    block(){blocked=true;},fail(){fail=true;}};
}

test('a docked blind-spot view keeps map and projection out of the paired frame buffers',()=>{
  const f=fixture(true),before=structuredClone(f.state);
  f.shell.open();f.press('retry');f.shell.paint();
  assert.equal(f.draws,1);assert.equal(f.releases,1);assert.equal(f.outer,true);
  assert.equal(f.page.id,'frame-comparison');assert.deepEqual(f.state,before);
});

test('Camera entry freezes one draw, restores settings and reopens the exact pair from a fresh store',async()=>{
  const f=fixture(),before=structuredClone(f.state);
  f.shell.open();f.press('retry');f.shell.paint();
  assert.equal(f.draws,1);assert.equal(f.releases,1);assert.equal(f.outer,true);assert.deepEqual(f.state,before);
  assert.equal(f.page.id,'frame-comparison');
  f.view.zoom=8;f.state.tick++;
  f.press('difference');f.press('next-change');
  assert.match(f.page.description,/\(0, 0\).*192, 88, 0.*200, 29, 1.*8, 59, 1/);
  f.press('pixel');assert.throws(()=>f.editing.submit('2 0'),/inside/);f.editing.submit('0 0');
  f.press('save');await f.editing.submit('Local evidence');
  const storage=comparisonStore({indexedDB:f.browser.indexedDB});
  const [row]=await storage.list();
  assert.equal(row.name,'Local evidence');
  const record=await storage.open(row.id);
  assert.equal(record.metadata.tick,42);assert.equal(record.metadata.camera.zoom,1);
  assert.equal(record.metadata.camera.eyeZ,5);assert.equal(record.metadata.camera.nearEndpoint,'head');
  assert.equal(record.metadata.titleBuild,'title-fixture');assert.equal(record.metadata.plateBuild,'plate-fixture');
  assert.equal(record.metadata.environmentRevision,'fixture-assets');
  assert.equal(record.metadata.configured.outerComparison,true);
  assert.equal(record.metadata.effective.centerMetres,12);
  assert.equal(record.metadata.effective.sphereFaceSize,257);
  assert.deepEqual([...record.difference],[8,59,1,255,0,0,0,255]);
  await f.press('saved');await f.press('record-0');await f.press('export');
  assert.deepEqual(await decodeComparison(f.download),record);
  f.block();f.press('capture');f.shell.paint();assert.match(f.page.description,/restricted/);
  await f.press('export');assert.deepEqual(await decodeComparison(f.download),record);
  f.fail();f.press('capture');f.shell.paint();assert.match(f.page.description,/Sphere failed/);
  assert.equal(f.outer,true);
  f.press('remove');f.press('cancel');assert.equal((await storage.list()).length,1);
  f.press('remove');await f.press('confirm');assert.deepEqual(await storage.list(),[]);
  await f.press('export');assert.deepEqual(await decodeComparison(f.download),record);
  f.press('exit');assert.equal(f.page.id,'plate-camera');assert.equal(f.view.zoom,8);
});

test('cancelled captures and delayed storage never replace the active page or field',async()=>{
  const f=fixture();
  f.shell.open();f.page.back();f.shell.paint();
  assert.equal(f.page.id,'plate-camera');assert.equal(f.draws,0);
  f.shell.open();f.shell.paint();
  const pending=f.press('saved');f.press('pixel');
  const field=f.editing;
  await pending;
  assert.equal(f.editing,field);
  field.cancel();
  const exporting=f.press('export');f.press('exit');await exporting;
  assert.equal(f.page.id,'plate-camera');assert.equal(f.download,undefined);
  f.block();f.shell.open();f.shell.paint();
  assert.match(f.page.description,/View only/);
  assert.ok(!f.page.items.some(k=>k.id==='save'||k.id==='export'));
  f.press('sphere');assert.match(f.page.title,/Outer sphere/);
  assert.throws(()=>readComparison({fields:{width:0,height:1}}),/dimensions/);
  const lost={width:1,height:1,getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray(4)})})};
  assert.throws(()=>readComparison({fields:lost,sphere:lost}),/Opaque frame/);
});

test('the renderer layout reference is independent of the build and excludes private room contents',async()=>{
  const f=fixture();
  const signature='local fixture occupant '.repeat(100);
  f.state.map.worldLayout={signature};
  f.shell.open();f.shell.paint();await f.press('export');
  const first=(await decodeComparison(f.download)).metadata;
  assert.equal(first.effective.layoutSource,'World layout');
  assert.equal(first.environmentRevision,'fixture-assets');
  assert.doesNotMatch(JSON.stringify(first),/occupant/);
  f.state.map.room={signature:signature+'alternate'};
  f.press('capture');f.shell.paint();await f.press('export');
  const second=(await decodeComparison(f.download)).metadata;
  assert.equal(second.effective.layoutSource,'Room');
  assert.notEqual(second.effective.layoutSha256,first.effective.layoutSha256);
  assert.doesNotMatch(JSON.stringify(second),/occupant/);
});

test('a retained rectangle reports only selected pixels with exact pair fingerprints and strict thresholds',async()=>{
  const f=fixture();
  f.shell.open();f.shell.paint();
  f.press('save');await f.editing.submit('Retained image pair');
  await f.press('saved');await f.press('record-0');
  f.press('region');
  for(const bad of ['1 0 2 1 3','0 0 1 0 4','0 0 1 1 256','0 0 1.5 1 0','-1 0 1 1 0','0 0 1 1'])
    assert.throws(()=>f.editing.submit(bad));
  await f.editing.submit('0, 0, 1, 1, 59');
  assert.equal(f.page.id,'frame-comparison-region');
  assert.match(f.page.content.textContent,/1 \/ 1 pixels changed · 0 \/ 1/);
  f.press('export-region');
  const report=JSON.parse(await f.download.text());
  assert.equal(report.pixels,1);
  assert.deepEqual(report.meanAbsoluteRGB,[8,59,1]);
  assert.equal(report.source.metadata.tick,42);
  assert.equal(report.source.width,2);
  assert.deepEqual(report.peakAt,{x:0,y:0});
  assert.equal(report.source.sha256.fields,createHash('sha256').update(Uint8Array.of(192,88,0,255,0,3,4,255)).digest('hex'));
  f.press('edit-region');await f.editing.submit('0 0 1 1 58');
  f.press('outline');assert.match(f.page.description,/1 \/ 1 pixels above 58/);
  f.press('difference');f.press('report');f.press('edit-region');
  await f.editing.submit('1 0 1 1 0');
  assert.match(f.page.content.textContent,/0 \/ 1 pixels changed/);
  f.press('clear-region');
  assert.ok(!f.page.items.some(item=>item.id==='report'));
  f.press('region');
  const pending=f.editing.submit('0 0 1 1 0');
  f.editing.cancel();f.press('exit');await pending;
  assert.equal(f.page.id,'plate-camera');
});

test('region metrics respect row stride, opaque RGBA8, exact paired deltas and compatible dimensions',async()=>{
  const f=fixture();
  f.shell.open();f.shell.paint();await f.press('export');
  const r=await decodeComparison(f.download);
  r.height=2;
  for(const key of ['fields','sphere','difference'])r[key]=new Uint8ClampedArray([...r[key],...r[key]]);
  r.sphere.set([3,7,16],12);r.difference.set([3,4,12],12);
  const selection=regionSelection(r,'1 0 1 2 11');
  const report=await measureRegion(r,selection);
  assert.deepEqual(report.absoluteSumRGB,[3,4,12]);
  assert.equal(report.sumSquares,169);assert.equal(report.rms,Math.sqrt(169/6));
  assert.deepEqual(report.peakAt,{x:1,y:1});assert.equal(report.above,1);
  await assert.rejects(measureRegion({...r,width:4},selection),/Incomplete/);
  r.difference[0]=0;
  await assert.rejects(measureRegion(r,selection),/disagree/);
  r.difference[0]=8;r.fields[3]=0;
  await assert.rejects(measureRegion(r,selection),/opaque/);
});
