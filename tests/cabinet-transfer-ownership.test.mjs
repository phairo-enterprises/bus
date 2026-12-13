import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate as settle} from 'node:timers/promises';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function section(start,end){
  const a=ui.indexOf(start),b=ui.indexOf(end,a+1);
  assert.ok(a>=0 && b>a,start);
  return ui.slice(a,b);
}

// Deliver delayed clicks to the actual button that received the press, even
// after returning and opening another visit to the very same cabinet.
function fixture(registered=false){
  const hubId='backup-strats',jobs=[],alerts=[],arrivals=[];
  const device={id:'subgame-2',x:506,y:-319,z:-6531};
  let mapId=hubId;
  function element(){
    const events=new Map();
    return {
      children:[],setAttribute(){},
      append(...nodes){for(const n of nodes){this.children.push(n);n.parentElement=this;}},
      replaceChildren(...nodes){
        for(const n of this.children)n.parentElement=null;
        this.children=[];this.append(...nodes);
      },
      addEventListener(type,fn){events.set(type,fn);},
      click(){events.get('click')({target:this,currentTarget:this});}
    };
  }
  const noop=()=>{},game={
    getState:()=>({mapId,map:{id:mapId,worldFoundation:registered},devices:[device],actor:{name:'Player'}}),
    enterExhibit(){mapId='cabinet-exhibit';return true;},
    enterMap(id){mapId=id;},
    prepareMap(id){return new Promise((resolve,reject)=>jobs.push({id,resolve,reject}));}
  };
  const {open,nav,active}=runInNewContext([
    section('const tex = (tag, value','function link('),
    section('let transfer=null;\nconst chamberActions=', 'function openDevice('),
    '({open:()=>loadCabinetScene({id:"subgame-2"},()=>game.enterMap("rat-001"),"rat-001"),nav:chamberActions,active:()=>transfer})'
  ].join('\n'),{
    game,hubId,root:element(),canvas:{focus:noop},document:{createElement:element},
    renderer:{viewState:()=>({zoom:1}),viewAngles:()=>[],draw:noop,frameSource:()=>({width:0,height:0})},
    screenFeeds:{},reducedMotion:{matches:true},program:false,world:{view:x=>x},knownMaps:new Map(),
    cabinetExhibit:(state,source)=>{arrivals.push(source);return {cabinetExhibit:{devices:[]}};},
    freezeCabinetScreens:noop,setExhibitDestination:noop,
    closeDialog:noop,takeControl:noop,releaseInputs:noop,stopRevive:noop,isLocalEdition:()=>false,toast:s=>alerts.push(s)
  });
  const button=name=>nav.children.find(b=>b.textContent===name);
  return {open,active,jobs,alerts,nav,game,arrivals,device,leave:()=>button('Return to cabinet'),retry:()=>button('Retry destination')};
}

test('a transfer resolves the mounted device on the registered World and keeps a legacy caller intact',()=>{
  for(const registered of [false,true]){
    const f=fixture(registered);
    f.open();
    assert.equal(f.arrivals.length,1);
    if(registered)assert.equal(f.arrivals[0],f.device);
    else assert.deepEqual({...f.arrivals[0]},{id:'subgame-2'});
    f.leave().click();
  }
});

test('a queued cabinet return cannot close the replacement while its map is loading',async()=>{
  const f=fixture();f.open();
  const oldReturn=f.leave();
  oldReturn.click();f.open();
  const next=f.active();
  assert.equal(f.jobs.length,2);
  oldReturn.click();
  assert.equal(f.active(),next);
  f.jobs[0].reject(Error('late first attempt'));await settle();
  assert.equal(f.alerts.length,0);
  assert.equal(f.retry().hidden,true);
  f.jobs[1].resolve({id:'rat-001'});await settle();
  assert.equal(next.ready.plate.map.id,'rat-001');
  f.leave().click();assert.equal(f.game.getState().mapId,'backup-strats');
});

test('a queued cabinet retry cannot start another visit’s preparation',async()=>{
  const f=fixture();f.open();
  f.jobs[0].reject(Error('first visit'));await settle();
  const oldRetry=f.retry();assert.equal(oldRetry.hidden,false);
  f.leave().click();f.open();
  f.jobs[1].reject(Error('second visit'));await settle();
  oldRetry.click();
  assert.equal(f.jobs.length,2);
  assert.equal(f.retry().hidden,false);
  f.retry().click();f.retry().click();
  assert.equal(f.jobs.length,3);assert.equal(f.jobs[2].id,'rat-001');
  f.jobs[2].resolve({id:'rat-001'});await settle();
  assert.equal(f.active().ready.plate.map.id,'rat-001');
  f.leave().click();assert.equal(f.nav.hidden,true);
});

test('a queued retry cannot restart preparation after its visit is ready',async()=>{
  const f=fixture();f.open();
  f.jobs[0].reject(Error('initial failure'));await settle();
  const retry=f.retry();retry.click();
  f.jobs[1].resolve({id:'rat-001'});await settle();
  const ready=f.active().ready;
  assert.ok(ready&&retry.hidden);
  retry.click();
  assert.equal(f.jobs.length,2);
  assert.equal(f.active().ready,ready);
  f.leave().click();assert.equal(f.nav.hidden,true);
});
