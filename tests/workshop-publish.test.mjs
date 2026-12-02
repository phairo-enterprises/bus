import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorkshop} from '../plate/plate-workshop.js';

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
