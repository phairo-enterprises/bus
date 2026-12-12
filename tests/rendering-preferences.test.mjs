import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as display from '../plate/plate-display.js';
import * as graphics from '../plate/graphics-settings.js';
import {renderingProfileControls} from '../plate/rendering-profiles.js';
import {changeRendering,refreshRendering,renderingSaveControls} from '../plate/rendering-preferences.js';

function fixture(t){
  const values=new Map(),writes=[];
  let mode='ok';
  const storage={getItem:key=>values.get(key)??null,setItem(key,value){
    writes.push(key);
    if(mode==='throw')throw Error('Quota exceeded');
    if(mode==='ok')values.set(key,value);
  }};
  const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  t.after(()=>{
    if(prior)Object.defineProperty(globalThis,'localStorage',prior);else delete globalThis.localStorage;
    display.reloadCenterRaster();display.reloadWorldRaster();display.reloadOutline();
  });
  display.reloadCenterRaster();display.reloadWorldRaster();display.reloadOutline();
  let resolution=display.readFarResolution(),applications=0;
  const comparison=display.createFieldComparison({farResolution:()=>resolution,setFarResolution:size=>{resolution=size;}},()=>applications++);
  const fields={...comparison.controls,inspect:()=>({configured:comparison.configured})};
  return {values,writes,storage,fields,configured:comparison.configured,set mode(value){mode=value;},
    get applications(){return applications;}};
}

test('failed writes report failure and retain original field, raster and snapshot preferences',t=>{
  const f=fixture(t);
  assert.ok(display.saveFieldRadii(8,19));
  assert.ok(display.saveFarResolution(512));
  assert.ok(display.setWorldRaster('low'));
  assert.ok(display.setCenterRaster('high'));
  const before=new Map(f.values);
  for(const mode of ['throw','ignore']){
    f.mode=mode;
    assert.equal(display.saveFieldRadii(15,30),false);
    assert.equal(display.saveFarResolution(0),false);
    assert.equal(display.setWorldRaster('standard'),false);
    assert.equal(display.setCenterRaster('blob'),false);
    assert.equal(display.centerRasterMode(),'blob');
    assert.equal(display.worldRasterMode(),'standard');
    assert.deepEqual(f.values,before);
    assert.deepEqual(display.readFieldRadii(),{center:8,outer:19});
    assert.equal(display.readFarResolution(),512);
    display.reloadWorldRaster();display.reloadCenterRaster();
    assert.equal(display.centerRasterMode(),'high');
    assert.equal(display.worldRasterMode(),'low');
  }
});

test('retry retains only pending normal fields while a comparison is active and other settings change',t=>{
  const f=fixture(t);
  f.fields.setOuterComparison(true);
  f.mode='throw';
  assert.deepEqual(changeRendering(f,{center:9,outer:16}),{applied:true,saved:false});
  assert.deepEqual(changeRendering(f,{resolution:0}),{applied:true,saved:false});
  assert.deepEqual(changeRendering(f,{center:16,outer:9}),{applied:false,saved:false});
  assert.deepEqual(f.configured,{center:9,outer:16,resolution:0});
  assert.equal(f.fields.farResolution(),2048);
  f.mode='ok';
  assert.deepEqual(changeRendering(f,{centerRaster:'native'}),{applied:true,saved:true});
  assert.equal(display.readFarResolution(),1024);
  assert.notEqual(display.readFieldRadii().center,9);
  assert.ok(display.saveRenderingPatch({worldRaster:'low',resolution:512}));
  refreshRendering(f,{key:display.RENDERING_KEY,storageArea:f.storage});
  assert.deepEqual(f.configured,{center:9,outer:16,resolution:0});
  assert.equal(display.worldRasterMode(),'low');
  const controls=renderingSaveControls(f,()=>({}),(_,click)=>({click}));
  assert.match(controls.status.textContent,/field radii, outer sphere resolution/);
  const count=f.applications;
  controls.retry.click();
  assert.equal(f.applications,count);
  assert.equal(controls.retry.hidden,true);
  assert.deepEqual(display.readFieldRadii(),{center:9,outer:16});
  assert.equal(display.readFarResolution(),0);
  assert.equal(f.fields.farResolution(),2048);
  f.fields.setOuterComparison(false);
  assert.equal(f.fields.farResolution(),0);
  display.reloadWorldRaster();display.reloadCenterRaster();
  assert.equal(display.worldRasterMode(),'low');
  assert.equal(display.centerRasterMode(),'native');
});

// Exercise the actual Graphics page builder and the dialog keyboard dispatcher.
function graphicsKeyboard(renderer){
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const section=(start,end)=>ui.slice(ui.indexOf(start),ui.indexOf(end,ui.indexOf(start)));
  let page,contents=[];
  const element=(tag,textContent='')=>({tagName:tag.toUpperCase(),textContent,dataset:{},append(){},
    closest(){return this.hidden?this:null;}});
  const panelBody={contains:node=>contents.includes(node),querySelectorAll(query){
    if(query.startsWith('button'))return contents.filter(node=>['SELECT','BUTTON'].includes(node.tagName));
    return query.startsWith('p,')?contents.filter(node=>node.tagName==='P'):[];
  }};
  const scope={...display,...graphics,renderer,changeRendering,renderingSaveControls,renderingProfileControls,commandBoard:true,panelBody,Event,
    document:{createElement:element,createDocumentFragment:()=>element('fragment')},
    root:{dataset:{}},tex:element,button:(label,click)=>({...element('button',label),click}),
    makeSelect(label,choices,value){
      const node={...element('select'),getAttribute:()=>label,value,
        options:choices.map(([value,text])=>({value,text})),querySelector:()=>null,
        replaceChildren(...options){this.options=options;},
        get selectedOptions(){return this.options.filter(option=>option.value===this.value);},
        dispatchEvent(){this.onchange();}};
      return [node,node];
    },
    cabinetDetails:[],cabinetDetail:()=>'',lightingModes:[],lightingMode:()=>'',maxBounceColors:1,bouncePaletteSize:()=>1,
    budgetLimits:()=>({}),playBudget:()=>({vertices:0,opaque:0,transparent:0,textured:0,bytes:0}),
    budgetFields:[],plateBodyTotals:()=>[],graphicsEdition:()=>'4.0',switchGraphicsEdition(){},playingRelease:async()=>null,
    currentDialog:'graphics',openCameraViews(){},touchDeck:{openPage(next){page=next;},get pageId(){return page.id;}},
    openDialog(id,title,...children){contents=children;scope.showDialogKeys(id,title);}
  };
  const open=runInNewContext(section('const labelOf =','function focusDialogCommand')+
    section('function showDialogKeys(', 'let drivingSession=')+
    section('function openGraphicsSettings()', 'function openCameraViews()')+'\nopenGraphicsSettings',scope);
  return {open,get page(){return page;},has:id=>page.items.some(item=>item.id===id),
    press(id){const item=page.items.find(item=>item.id===id);assert.ok(item,'Missing '+id);item.run();}};
}

test('outline width uses existing Graphics keys, survives a failed write and leaves raster choices intact',t=>{
  const f=fixture(t),ui=graphicsKeyboard(f);
  assert.equal(display.outlineMode(),'pencil');
  assert.equal(display.setCenterRaster('coarse'),true);
  assert.equal(display.setOutline('wireframe'),false);
  ui.open();ui.press('outline-width');ui.press('pixel');
  assert.equal(display.outlineMode(),'pixel');
  assert.deepEqual(f.writes,[display.CENTER_RESOLUTION_KEY,display.RENDERING_KEY]);
  display.reloadOutline();display.reloadCenterRaster();
  assert.equal(display.outlineMode(),'pixel');
  assert.equal(display.centerRasterMode(),'coarse');
  f.mode='throw';
  ui.press('outline-width');ui.press('fine');
  assert.match(ui.page.description,/session only · outline width/);
  refreshRendering(f,{key:display.RENDERING_KEY,storageArea:f.storage});
  assert.equal(display.outlineMode(),'fine');
  f.mode='ok';ui.press('retry-graphics-save');
  assert.ok(display.setOutline('pencil',false));
  display.reloadOutline();assert.equal(display.outlineMode(),'fine');
  f.values.set(display.RENDERING_KEY,JSON.stringify({outline:'pixel'}));
  refreshRendering(f,{key:display.RENDERING_KEY,storageArea:f.storage});
  assert.equal(display.outlineMode(),'pixel');
});

test('Graphics keyboard reports a failed tier, reopens and retries the entire tier without reapplying',t=>{
  const f=fixture(t),ui=graphicsKeyboard(f);
  f.fields.setOuterComparison(true);
  ui.open();
  assert.equal(ui.has('retry-graphics-save'),false);
  ui.press('graphics-tier');ui.press('desktop');
  assert.match(ui.page.description,/Graphics change saved/);
  const before=new Map(f.values);
  assert.deepEqual(f.writes,[display.RENDERING_KEY]);
  f.mode='throw';
  ui.press('graphics-tier');ui.press('switch-1');
  assert.match(ui.page.description,/Applied for the session only/);
  assert.match(ui.page.description,/Far low/);
  assert.equal(graphics.currentGraphicsTier(f.fields),'switch-1');
  assert.equal(f.fields.farResolution(),2048);
  assert.deepEqual(f.values,before);
  const count=f.applications;
  ui.open();
  ui.press('retry-graphics-save');
  assert.match(ui.page.description,/session only/);
  assert.deepEqual(f.values,before);
  f.mode='ok';
  ui.press('retry-graphics-save');
  assert.match(ui.page.description,/Graphics change saved/);
  assert.equal(ui.has('retry-graphics-save'),false);
  assert.equal(f.applications,count);
  display.reloadCenterRaster();display.reloadWorldRaster();
  assert.equal(display.centerRasterMode(),'low');
  assert.equal(display.worldRasterMode(),'standard');
  assert.equal(display.readFarResolution(),0);
  assert.deepEqual(f.writes,Array(4).fill(display.RENDERING_KEY));
});
