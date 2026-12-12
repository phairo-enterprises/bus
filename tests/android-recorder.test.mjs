import assert from 'node:assert/strict';
import test from 'node:test';
import {openAndroidRecorder} from '../plate/android-recorder.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {acceptAndroidPort} from '../plate/live-car.js';

function fixture(t,recording={},native=false){
  const previous=['window','document'].map(name=>[name,globalThis[name]]);
  const win=globalThis.window=new EventTarget();
  const observed=new Set(),messages=[],sent=[];
  const doc=globalThis.document={
    createElement:tag=>Object.assign(new EventTarget(),{
      tag,children:[],dataset:{},append(...nodes){this.children.push(...nodes);},
      get childElementCount(){return this.children.length;},
      setAttribute(){},remove(){},select(){},clientWidth:0,clientHeight:0
    })
  };
  let page,field;
  const deck={
    get pageId(){return !field && page?.id;},
    get editingField(){return field?.input;},
    openPage(next){page?.onClose();field=null;page=next;},
    openField(input,cancel,submit){field={input,cancel,submit};},
    openApps(){page?.onClose();page=null;field=null;}
  };
  const appended=[];
  const keyboard=createFeatureKeyboard({ownerDocument:doc,append(node){appended.push(node);}},()=>deck,msg=>messages.push(msg));
  let android={
    send(action,args){sent.push([action,args]);},
    state:{recorder:{frame:'',active:false,endpoint:'',gps:false,wifi:false,sessions:[],...recording},
      atlas:{revision:1,views:[{},{}],status:'Camera ready'}}
  };
  const port={postMessage:data=>{if(data!=='ready')sent.push(JSON.parse(data));}};
  if(native){
    Object.assign(win,{top:win,location:new URL('https://backupstrats.com/'),
      document:Object.assign(new EventTarget(),{body:{classList:{contains:name=>name==='playing'}}})});
    assert.ok(acceptAndroidPort(win,{isTrusted:true,source:null,data:'max.android.v1',ports:[port]}));
    android=win.maxAndroid;
  }
  const ctx={...keyboard.begin('Android'),toast:msg=>messages.push(msg)};
  appended.length=0;
  function display(view){
    assert.equal(observed.size,0,'Every display closes before the next visit');
    observed.add(view);
    return {update(patch){Object.assign(view,patch);},close(){observed.delete(view);}};
  }
  openAndroidRecorder(ctx,android,display);
  t.after(()=>{
    deck.openApps();
    assert.equal(appended.length,0,'Keyboard must mount no recorder or atlas views');
    assert.equal(observed.size,0);
    for(const [name,value] of previous){
      if(value===undefined)delete globalThis[name];else globalThis[name]=value;
    }
  });
  return {
    sent,messages,observed,get view(){return [...observed][0];},get page(){return page;},get field(){return field;},
    receive:data=>port.onmessage({data:JSON.stringify(data)}),exit:deck.openApps,
    available:id=>page?.items.some(item=>item.id===id && !item.disabled),
    press(id){const item=page.items.find(item=>item.id===id && !item.disabled);assert.ok(item,id);item.run();},
    submit(value){field.input.value=value;field.submit();},
    back(){if(field)field.cancel();else page.back();},
    update(changes){
      android.state.recorder={...android.state.recorder,...changes};
      win.dispatchEvent(new Event('max-android-state'));
    }
  };
}

const active={active:true,frame:'record-a',status:'Step detector'};

test('the mounted keyboard subscribes only to the displayed Android view and retires native data on exit',async t=>{
  const f=fixture(t,{},true);
  assert.equal(f.page.id,'android-recorder');
  assert.equal(f.available('start'),false);
  f.receive({visit:1,recorder:active});
  assert.equal(f.available('stop'),true);
  f.press('corrections');f.press('heading');f.back();f.back();
  await Promise.resolve();
  assert.deepEqual(f.sent,[{action:'native.view',args:{panel:'recorder'},visit:1}]);
  f.press('atlas');
  assert.equal(f.available('view-0'),false);
  f.receive({visit:2,atlas:{revision:22,busy:false,views:[{},{}]}});
  assert.equal(f.available('view-0'),true);
  f.back();
  f.receive({visit:1,recorder:active});
  assert.equal(f.available('stop'),false);
  f.receive({visit:3,recorder:{active:false}});
  assert.equal(f.available('start'),true);
  f.exit();
  await Promise.resolve();
  assert.deepEqual(f.sent.map(m=>m.args.panel),['recorder','atlas','recorder','']);
  assert.deepEqual(window.maxAndroid.state,{});
});

test('options remain independent and the mounted page updates without replacing the path on every sample',t=>{
  const f=fixture(t);
  assert.equal(f.page.id,'android-recorder');
  assert.equal(f.available('corrections'),false);
  f.press('options');f.press('gps');f.update({gps:true});f.press('wifi');
  assert.deepEqual(f.sent,[['options',{gps:true}],['options',{wifi:true}]]);
  f.back();f.press('start');assert.deepEqual(f.sent.at(-1),['start',{}]);
  f.update({asking:true});assert.equal(f.available('start'),false);
  f.update({...active,asking:false});const current=f.page;
  const trail=[{xMetres:1,zMetres:2}];
  f.update({trail,metrics:{xMetres:1,zMetres:2,steps:3,speedMps:1.1,mode:'walk',accuracyMetres:.9}});
  assert.equal(f.page,current);
  assert.match(f.view.lines.join(' '),/1.1 m\/s · 3 steps/);
  assert.deepEqual(f.view.trail,trail);
  assert.equal(f.observed.size,1);
  f.press('options');assert.equal(f.available('gps'),false);
  f.back();f.press('stop');assert.deepEqual(f.sent.at(-1),['stop',{frame:'record-a'}]);
  f.back();f.update({active:false,frame:''});
  assert.equal(f.page,null);assert.equal(f.observed.size,0);
});

test('direction and position corrections use the original recording frame and reject stale submissions',t=>{
  const f=fixture(t,active);
  f.press('corrections');f.press('heading');f.submit('360');
  assert.equal(f.sent.length,0);assert.match(f.view.lines.at(-1),/360/);
  f.submit('38.5');assert.deepEqual(f.sent.at(-1),['heading',{frame:'record-a',degrees:38.5}]);
  f.press('corrections');f.press('position');f.submit('-1.9');f.back();
  assert.equal(f.field.input.value,'-1.9');
  f.submit('');assert.match(f.view.lines.at(-1),/finite/);
  f.submit('-1.9');f.submit('2.4');
  assert.deepEqual(f.sent.at(-1),['position',{frame:'record-a',x:-1.9,z:2.4}]);
  f.press('corrections');f.press('copy');f.press('corrections');f.press('patrol');
  assert.deepEqual(f.sent.slice(-2),[['copy',{frame:'record-a'}],['patrol',{frame:'record-a'}]]);
  f.press('corrections');f.press('position');f.submit('9');
  f.update({frame:'record-b'});f.submit('1');
  assert.equal(f.sent.length,4);assert.match(f.messages.at(-1),/changed/);
});

test('parked handoffs and local erasure require current confirmations and remain distinct',t=>{
  const f=fixture(t,{...active,endpoint:'trip-a/3/1'});
  f.press('parked');f.press('cancel');assert.equal(f.sent.length,0);
  f.press('parked');f.update({endpoint:'trip-b/4/2'});
  assert.equal(f.available('attach'),false);
  f.press('parked');f.press('attach');
  assert.deepEqual(f.sent.at(-1),['attach',{endpoint:'trip-b/4/2',frame:'record-a',confirm:true}]);
  f.press('data');assert.equal(f.available('remove'),false);
  f.update({active:false,frame:''});f.press('remove');f.press('cancel');
  assert.equal(f.sent.length,1);
  f.press('remove');f.update(active);assert.equal(f.available('erase'),false);
  f.update({active:false,frame:''});f.press('remove');f.press('erase');
  assert.deepEqual(f.sent.at(-1),['erase',{confirm:true}]);
});

test('recording picker handles delayed results, page selection and navigation away',t=>{
  const f=fixture(t);
  f.press('export');f.update({loading:true});f.back();
  const sessions=[{id:'A',label:'January',pages:2},{id:'B',label:'March',pages:1}];
  f.update({loading:false,sessions});assert.equal(f.page.id,'android-recorder');
  f.press('export');f.update({loading:true,sessions:[]});
  assert.deepEqual(f.page.items,[]);
  f.update({loading:false,sessions});f.press('A');f.press('part-1');
  assert.deepEqual(f.sent.at(-1),['export',{id:'A',page:1}]);
  f.press('export');f.press('B');
  assert.deepEqual(f.sent.at(-1),['export',{id:'B',page:0}]);
});
