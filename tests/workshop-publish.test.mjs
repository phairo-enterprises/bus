import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorkshop} from '../plate/plate-workshop.js';
import {editorLibrary} from '../spacetimedb/src/editor-library.mjs';

test('a delayed publish receipt preserves a newer revision already read from the host',async()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value;}};
  const editor=createWorkshop({storage,library:{entries:[],assets:new Map()}});
  const doc=editor.document;
  const snapshot=(document,revision)=>({plates:[{id:document.id,owned:true,document,revision}]});
  editor.replaceRemote(snapshot(doc,1));
  const pending=Promise.withResolvers();
  const publication=editor.publish({publish:()=>pending.promise},1);
  editor.replaceRemote(snapshot({...doc,name:'Newer shared plate'},3));
  pending.resolve({revision:2});
  await publication;
  assert.equal(editor.document.name,'Newer shared plate');
  assert.equal(editor.revision,3);
});

test('a publish receipt acknowledges only the submitted plate and preserves later local edits',async()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value;}};
  const open=()=>createWorkshop({storage,library:{entries:[],assets:new Map()}});
  const workshop=open();
  workshop.rename('Submitted');
  const sent=workshop.document;
  const pending=Promise.withResolvers();
  const publish=workshop.publish({publish:(document,revision)=>{
    assert.equal(document,sent);
    assert.equal(revision,0);
    return pending.promise;
  }},0);
  workshop.rename('Local draft');
  pending.resolve({id:sent.id,revision:1});
  assert.equal((await publish).hasLaterEdits,true);

  const reopened=open();
  const update={...sent,name:'Other device edit'};
  reopened.replaceRemote({plates:[{id:sent.id,owned:true,revision:2,document:update}]});
  assert.equal(reopened.document.name,'Local draft');
  assert.equal(reopened.revision,1);

  const reply=await reopened.publish({publish:(document,expected)=>{
    assert.equal(document.name,'Local draft');
    assert.equal(expected,2);
    return {id:sent.id,revision:3};
  }},2);
  assert.equal(reply.hasLaterEdits,false);
  assert.equal(open().revision,3);
});

test('whole-plate support follows its owner through save, shared revisions and reader subscriptions',async()=>{
  const session='01234567-89ab-4def-8012-3456789abcde';
  function table(index){
    const rows=new Map(),put=row=>{rows.set(row[index],row);return row;};
    return {[index]:{find:key=>rows.get(key),update:put},ordinal:{find:n=>[...rows.values()].find(r=>r.ordinal===n)},insert:put};
  }
  const db={worldAdmission:{sessionKey:{find:key=>({serial:1n,profileKey:key.split('/')[0]})}},
    worldSeat:{id:{find:()=>({body:'{"lastSeen":0}'})}},editorCatalog:table('id'),editorReader:table('owner'),editorPlate:table('id')};
  const run=(owner,op)=>editorLibrary({db,sender:{toHexString:()=>owner},timestamp:{microsSinceUnixEpoch:1000n}},session,JSON.stringify(op));
  let raw;
  const open=()=>createWorkshop({storage:{getItem:()=>raw,setItem:(_,v)=>{raw=v;}},library:{entries:[],assets:new Map()}});
  const local=open(),id=local.document.id;
  assert.equal(local.commitments()[0].subscriptionId,id);
  local.subscribePlate('Neighborhood gardens');
  assert.equal(open().document.subscriptionId,'Neighborhood gardens');
  const publish=(document,expectedRevision)=>run('holder',{op:'publish',document,expectedRevision});
  local.setBudget(3,1);
  const origin={x:0,y:0,z:0,turn:0};
  local.place({name:'Garage',parts:[{asset:'shape/box',...origin}]},origin);
  await local.publish({publish},0);
  assert.equal(run('reader',{op:'read',cursor:0}).plates[0].subscriptionId,'Neighborhood gardens');
  assert.equal(run('reader',{op:'publish',expectedRevision:1,document:{...local.document,subscriptionId:'changed'}}).status,403);
  assert.equal(run('reader',{op:'subscribe',plateId:id,itemId:'',enabled:true}).ok,true);
  const old={...local.document,name:'Edited with older client'};
  delete old.subscriptionId;delete old.vertexBudget;delete old.polygonBudget;
  assert.equal(publish(old,1).subscriptionId,'Neighborhood gardens');
  const readback=run('reader',{op:'read',cursor:0}).plates[0].document;
  assert.equal(readback.subscriptionId,'Neighborhood gardens');
  assert.equal(readback.vertexBudget,3);
  assert.equal(readback.polygonBudget,1);
  assert.deepEqual(readback.placements,local.document.placements);
  local.subscribePlate(id);
  await local.publish({publish},2);
  assert.equal(run('reader',{op:'read',cursor:0}).plates[0].subscriptionId,id);
});
