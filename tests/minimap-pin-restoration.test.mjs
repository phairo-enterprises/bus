import test from 'node:test';
import assert from 'node:assert/strict';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {acceptPinSet,openMinimapPinControls} from '../plate/minimap-pin-controls.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';

const mapId='lacks-momentum',other='mark-bridge';
const first={id:'lookout',name:'Lookout',mapId,type:'directional',position:{x:780,y:-320,z:96},
  yaw:1.4,pitch:-.2,roll:.03,reach:240,enabled:true};
const foreign={...first,mapId:other,name:'Bridge',yaw:4,position:{x:680,y:-340,z:-110}};
const packet={format:'max-minimap-pins',version:1,mapId,angle:1.75,pins:[{...first,yaw:2.2}]};
function device(){
  const rows=new Map(),listeners=[];
  let writes=0;
  const storage={get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:k=>rows.get(k)??null,setItem(k,v){writes++;rows.set(k,v);},removeItem(k){writes++;rows.delete(k);}};
  const open=(listen=false)=>createMinimapPins({storage,events:listen?{
    addEventListener(type,fn){assert.equal(type,'storage');listeners.push(fn);}
  }:undefined});
  const send=key=>{for(const f of listeners)f({storageArea:storage,key});};
  const writer=open();writer.importPin(first);writer.importPin(foreign);
  return {open,storage,rows,send,get writes(){return writes;}};
}
const action=(page,id)=>{
  const item=page.items.find(i=>i.id===id);
  assert.ok(item && !item.disabled,id);return item.run;
};
function prompt(store,value=packet){
  let page,completed=0,back=0;
  acceptPinSet({store,mapId,currentMap:()=>mapId,packet:value,show:next=>page=next,done:()=>completed++,back:()=>back++});
  assert.equal(page.id,'minimap-pin-conflict');
  return {page,get completed(){return completed;},get back(){return back;}};
}
function controls(t,store){
  let page,chooser,active=true,map={id:mapId,width:1680,worldLayout:{signature:'v1'}};
  const errors=[],root={ownerDocument:{createElement:()=>({childElementCount:0,setAttribute(){},append(){this.childElementCount++;},remove(){}})},append(){}};
  const deck={get pageId(){return page?.id;},openPage(next){page?.onClose();page=next;},openApps(){page?.onClose();page=null;}};
  const ctx=createFeatureKeyboard(root,()=>deck,message=>errors.push(message)).begin('Saved work');
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>chooser={click(){}}}});
  t.after(()=>original?Object.defineProperty(globalThis,'document',original):delete globalThis.document);
  openMinimapPinControls({store,pose:()=>({...first,map,mapId:map.id}),show:ctx.show,back:ctx.back,
    isActive:()=>active,onError:message=>errors.push(message)});
  return {errors,get page(){return page;},change:value=>map=value,expire:()=>active=false,close:ctx.back,
    press:id=>action(page,id)(),async choose(){
      action(page,'import-set')();
      chooser.files=[{size:200,text:async()=>JSON.stringify(packet)}];
      await chooser.onchange();assert.equal(page.id,'minimap-pin-conflict');
    }};
}

test('a foreign replacement and a foreign angle do not expire the selected map confirmation',()=>{
  const d=device(),a=d.open(true),b=d.open(),dialog=prompt(a);
  b.importSet(other,{...b.exportSet(other),angle:.4});d.send('max.minimap-set.v1/'+other);
  b.setAngle(other,.93);d.send('max.minimap-pin.v1/'+JSON.stringify([other,null]));
  const before=d.writes;
  action(dialog.page,'replace')();
  assert.equal(dialog.completed,1);assert.equal(d.writes,before+1);
  assert.deepEqual(d.open().exportSet(mapId),packet);
  assert.deepEqual(d.open().exportSet(other),b.exportSet(other));
});

test('a same-map edit after the prompt rejects the reviewed replacement even after the storage event',()=>{
  const d=device(),a=d.open(true),b=d.open(),dialog=prompt(a);
  b.setAngle(mapId,2);d.send('max.minimap-pin.v1/'+JSON.stringify([mapId,null]));
  const before=d.writes;
  assert.throws(action(dialog.page,'keep'),/changed/i);
  assert.equal(dialog.completed,0);assert.equal(d.writes,before);assert.deepEqual(d.open().exportSet(mapId),b.exportSet(mapId));
});

test('a conflict decision can install only the reviewed packet, even if its caller reuses the input object',()=>{
  const d=device(),incoming=structuredClone(packet),dialog=prompt(d.open(),incoming);
  incoming.pins[0].position.x=250;incoming.pins[0].yaw=3.4;incoming.angle=0;
  action(dialog.page,'replace')();
  assert.deepEqual(d.open().exportSet(mapId),packet);
});

for(const reason of ['cancel','close','expire','new layout','new map']){
  test('a retained replace callback cannot commit or navigate after '+reason,async t=>{
    const d=device(),a=d.open(),ui=controls(t,a);
    await ui.choose();
    const apply=action(ui.page,'replace'),before=d.writes;
    if(reason==='cancel')ui.press('cancel');
    if(reason==='close')ui.close();
    if(reason==='expire')ui.expire();
    if(reason==='new layout')ui.change({id:mapId,width:1680,worldLayout:{signature:'v2'}});
    if(reason==='new map')ui.change({id:other,width:1700});
    const original=ui.page;
    await apply();
    assert.equal(d.writes,before);assert.equal(ui.page,original);
    assert.deepEqual(d.open().exportPin(mapId,first.id),first);
  });
}

test('edited viewpoint, nested position and map rotation callbacks retire on navigation',t=>{
  const d=device(),a=d.open(),ui=controls(t,a);
  const rotate=action(ui.page,'rotate-right');
  ui.press('edit');ui.press('pin-lookout');
  const old=action(ui.page,'delete');ui.press('position');
  const east=action(ui.page,'east');ui.press('raise');
  const point=a.exportPin(mapId,first.id),before=d.writes,page=ui.page;
  east();old();rotate();
  assert.equal(d.writes,before);assert.equal(ui.page,page);
  assert.deepEqual(d.open().exportPin(mapId,first.id),point);assert.equal(d.open().angle(mapId),0);
  ui.change({id:other,width:1800});ui.press('west');
  assert.equal(d.writes,before);
});

test('a refreshed pin cannot be edited with an earlier displayed heading',t=>{
  const d=device(),a=d.open(true),b=d.open(),ui=controls(t,a);
  ui.press('edit');ui.press('pin-lookout');
  b.update(mapId,first.id,{yaw:3.5});
  d.send('max.minimap-pin.v1/'+JSON.stringify([mapId,first.id]));
  const before=d.writes;
  ui.press('right');
  assert.equal(d.writes,before);assert.equal(d.open().exportPin(mapId,first.id).yaw,3.5);
  assert.match(ui.errors.join(' '),/changed/i);
});

for(const op of ['edit','delete','rotate']){
  test('an undelivered change to the same '+op+' target cannot be overwritten between tabs',()=>{
    const d=device(),a=d.open(),b=d.open();
    if(op==='rotate')b.setAngle(mapId,.75);
    else b.update(mapId,first.id,{yaw:3});
    const before=d.writes;
    assert.throws(()=>op==='rotate'?a.setAngle(mapId,2):op==='edit'?a.update(mapId,first.id,{name:'stale'}):a.remove(mapId,first.id),/changed/i);
    assert.equal(d.writes,before);assert.deepEqual(d.open().exportSet(mapId),b.exportSet(mapId));
  });
}

test('a replacement between per-pin write and readback prevents a false successful edit',()=>{
  const d=device(),editor=d.open(),before=editor.exportSet(mapId),save=d.storage.setItem;
  d.storage.setItem=(key,value)=>{
    save(key,value);d.storage.setItem=save;
    d.open().importSet(mapId,packet,'replace');
  };
  assert.throws(()=>editor.update(mapId,first.id,{yaw:4}),/changed|confirmed/i);
  assert.deepEqual(editor.exportSet(mapId),before);
  assert.deepEqual(d.open().exportSet(mapId),packet);
});

test('a silent losing readback never reports the earlier import or rolls back the winning tab',()=>{
  const d=device(),editor=d.open(),before=editor.exportSet(mapId),save=d.storage.setItem;
  const newer={...packet,angle:2.5};
  d.storage.setItem=(key,value)=>{
    save(key,value);d.storage.setItem=save;d.open().importSet(mapId,newer,'replace');
  };
  assert.throws(()=>editor.importSet(mapId,packet,'replace'),/confirmed/i);
  assert.deepEqual(editor.exportSet(mapId),before);assert.deepEqual(d.open().exportSet(mapId),newer);
});

test('a failed confirmation stays on its prompt and can retry after an unrelated tab edit',async t=>{
  const d=device(),a=d.open(true),b=d.open(),ui=controls(t,a);
  await ui.choose();
  const original=ui.page,save=d.storage.setItem,old=action(original,'replace'),before=a.exportSet(mapId);
  d.storage.setItem=()=>{};
  await old();assert.equal(ui.page,original);assert.match(ui.errors.join(' '),/confirmed/i);
  assert.deepEqual(a.exportSet(mapId),before);assert.deepEqual(d.open().exportSet(mapId),before);
  d.storage.setItem=save;b.setAngle(other,.75);
  d.send('max.minimap-pin.v1/'+JSON.stringify([other,null]));
  await old();assert.equal(ui.page.id,'minimap-pins');assert.deepEqual(d.open().exportSet(mapId),packet);
  const writes=d.writes,shown=ui.page;
  await old();assert.equal(d.writes,writes);assert.equal(ui.page,shown);assert.equal(d.open().angle(other),.75);
});
