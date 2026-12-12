import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';

function fixture(){
  const doc={createElement:()=>Object.assign(new EventTarget(),{
    append(){},remove(){},setAttribute(){},select(){}
  })};
  let page=null,view='apps',field=null;
  const deck={
    get pageId(){return view==='page'?page.id:null;},
    get editingField(){return view==='field'?field:null;},
    openPage(next){page?.onClose();page=next;view='page';},
    openField(next){field=next;view='field';},
    openSearch(){view='search';},
    openApps(){page?.onClose();page=null;view='apps';}
  };
  const keyboard=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,assert.fail);
  return {keyboard,deck,get page(){return page;},press:id=>page.items.find(item=>item.id===id).run()};
}

test('Android labels and draft listeners use independent field options on the shared keyboard',()=>{
  const f=fixture(),ctx=f.keyboard.begin('Recorder'),saved=[];
  ctx.edit('Camera','',assert.fail,ctx.back,null,false);
  assert.equal(f.page.description,'');
  ctx.edit('Draft','',assert.fail,ctx.back,null,text=>saved.push(text));
  const field=f.deck.editingField;
  assert.equal(f.page.description,'Draft');
  field.value='First';field.dispatchEvent(new Event('input'));
  f.deck.openApps();field.value='Stale';field.dispatchEvent(new Event('input'));
  assert.deepEqual(saved,['First']);
});

test('a delayed drive read cannot replace a reopened directory, including reuse of the same page object',async()=>{
  const {keyboard,deck,press}=fixture();
  const ctx=keyboard.begin('PassApp');
  const read=Promise.withResolvers();
  const directory={id:'passapp-drives',title:'Saved drives',items:[{id:'drive',run:async()=>{
    const current=ctx.currentVisit();
    await read.promise;
    if(current())ctx.show({id:'passapp-replay',title:'Replay',items:[]});
  }}]};
  ctx.show(directory);
  const opening=press('drive');
  ctx.show({id:'passapp',title:'PassApp',items:[]});
  ctx.show(directory);
  read.resolve();
  await opening;
  assert.equal(deck.pageId,'passapp-drives');
  await press('drive');
  assert.equal(deck.pageId,'passapp-replay');
});

test('search, feature exit, and a new launch exclude pending results from a covered or retired page',()=>{
  const {keyboard,deck}=fixture();
  const ctx=keyboard.begin('PassApp');
  const current=ctx.currentVisit();
  assert.equal(current(),true);
  deck.openSearch();
  assert.equal(current(),false);
  assert.equal(ctx.currentVisit()(),false);
  deck.openApps();
  assert.equal(current(),false);
  const another=keyboard.begin('PassApp');
  assert.equal(current(),false);
  assert.equal(ctx.currentVisit()(),false);
  assert.equal(another.currentVisit()(),true);
});

test('a pending field operation belongs to the edited input and ignores repeat or composing Enter',()=>{
  const {keyboard,deck}=fixture();
  const ctx=keyboard.begin('PassApp');
  let submits=0;
  const edit=()=>ctx.edit('Trip name','',()=>submits++);
  edit();
  const current=ctx.currentVisit(),field=deck.editingField;
  assert.equal(current(),true);
  for(const extra of [{isComposing:true},{},{repeat:true}]){
    field.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'Enter'},extra));
  }
  assert.equal(submits,1);
  edit();
  assert.notEqual(deck.editingField,field);
  assert.equal(current(),false);
  const replacement=ctx.currentVisit();
  deck.openSearch();
  assert.equal(replacement(),false);
});

test('leaving tick entry releases the playback hold once per mounted editor',()=>{
  const f=fixture(),ctx=f.keyboard.begin('Replay');
  const releases=[];
  const release=id=>()=>releases.push(id);
  const replay=()=>ctx.show({id:'dev-scene-replay',title:'Replay',items:[]});
  ctx.edit('Recorded tick','6',replay,replay,release('first'));
  const previous=f.page;
  previous.back();
  assert.deepEqual(releases,['first']);
  ctx.edit('Recorded tick','7',replay,replay,release('second'));
  previous.onClose();
  assert.deepEqual(releases,['first']);
  f.deck.openApps();
  assert.deepEqual(releases,['first','second']);
});
