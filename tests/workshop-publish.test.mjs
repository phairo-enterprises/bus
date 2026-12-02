import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorkshop} from '../plate/plate-workshop.js';

test('a delayed publish receipt preserves a newer revision already read from the host',async()=>{
  const storage={getItem:()=>null,setItem:()=>{}};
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
