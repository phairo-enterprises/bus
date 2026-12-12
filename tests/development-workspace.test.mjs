import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createWorkspace} from '../plate/development-workspace.js';

function options(factory=new IDBFactory()){
  const data=new Map();
  return {factory,storage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),data}};
}
function fake(kind,items=[]){
  const data=new Map(items),writes=[];
  return {kind,writes,data,
    list:()=>[...data.keys()].map(id=>({id,label:'Item '+id})),
    read:id=>data.get(id)??null,
    validate:value=>{if(!Number.isSafeInteger(value.n))throw Error('Invalid number.');},
    put(id,value,expected){
      assert.deepEqual(data.get(id)??null,expected);
      data.set(id,value);writes.push(id);
    }
  };
}
const open=(owners,config=options())=>createWorkspace({owners,...config});
const first=['one',{n:11}],second=['two',{n:22}],third=['three',{n:33}];
async function source(items=[first,second]){
  const app=open([fake('test',items)]);
  return app.exportText((await app.list()).map(row=>row.key));
}
test('selection is explicit, partial and separated by owner, with no storage dump',async()=>{
  const config=options();
  config.storage.setItem('private','credential');
  const app=open([fake('test',[first,second]),fake('more',[first])],config);
  const rows=await app.list();
  assert.deepEqual(rows.map(r=>r.key),['test/one','test/two','more/one']);
  const text=await app.exportText(['more/one']);
  assert.equal(JSON.parse(text).partial,true);
  assert.deepEqual(JSON.parse(text).rows,[{kind:'more',id:'one',label:'Item one',payload:{n:11}}]);
  assert.doesNotMatch(text,/credential|private|two/);
  await assert.rejects(app.exportText([]),/Select/);
  await assert.rejects(app.exportText(['missing']),/changed/);
});
test('preview rejects unsupported kinds, duplicates, malformed later entries and undeclared data before mutation',async()=>{
  const target=fake('test'),app=open([target]);
  for(const mutate of [
    p=>p.partial=false,p=>p.rows[0].kind='__proto__',p=>p.rows[0].secret=1,p=>p.rows.push(p.rows[0]),p=>p.rows[1].payload.n='?',
    p=>p.rows[1].id='',p=>p.rows[0].label=42
  ]){
    const packet=JSON.parse(await source());mutate(packet);
    await assert.rejects(app.preview(JSON.stringify(packet)));
  }
  assert.equal(await app.pending(),null);
  assert.equal(target.data.size,0);
});
test('all conflicts require explicit approval before mutation, preview is bound to the destination',async()=>{
  const owner=fake('test',[['two',{n:1}],['three',{n:2}]]),app=open([owner]);
  const review=await app.preview(await source([first,second,third]));
  assert.deepEqual(review.rows.map(r=>r.status),['add','conflict','conflict']);
  const choose={'test/two':'replace','test/three':'keep'};
  await assert.rejects(app.restore(review,{'test/two':'replace'}),/conflict/);
  await assert.rejects(app.restore(structuredClone(review),choose),/Preview/);
  owner.data.set('three',{n:3});
  await assert.rejects(app.restore(review,choose),/changed/);
  assert.equal(owner.writes.length,0);
  owner.data.set('three',{n:2});
  review.rows[2].status='add';
  const result=await app.restore(review,choose);
  assert.equal(result.skipped,1);
  assert.equal(result.done,2);
  assert.equal(result.total,3);
  assert.deepEqual(owner.writes,['one','two']);
  assert.deepEqual(owner.data.get('three'),{n:2});
  assert.equal(await app.pending(),null);
});
test('reopening after a commit with a lost response reuses the staged copy ID and preserves originals',async()=>{
  const config=options(),owner=fake('test',[['two',{n:1}]]);
  let copies=0;
  owner.copyId=()=>'fresh'+(++copies);
  const put=owner.put.bind(owner);
  owner.put=(id,...args)=>{put(id,...args);if(id==='fresh1')throw Error('lost response');};
  const app=open([owner],config);
  const review=await app.preview(await source([first,second,third]));
  assert.deepEqual(review.rows[1].choices,['keep','copy']);
  await assert.rejects(app.restore(review,{'test/two':'copy'}),/lost response/);
  const reopened=open([owner],config);
  assert.equal((await reopened.pending()).done,1);
  await assert.rejects(reopened.restore(await reopened.preview(await source())),/pending/);
  assert.equal((await reopened.resume()).done,3);
  assert.deepEqual(owner.writes,['one','fresh1','three']);
  assert.deepEqual(owner.data.get('two'),{n:1});
  assert.deepEqual(owner.data.get('fresh1'),{n:22});
  assert.equal(copies,1);
  assert.equal(await app.pending(),null);
});
test('failed staging never writes and interrupted recovery checks later changes before any additional writes',async()=>{
  const owner=fake('test'),config=options(null),app=open([owner],config);
  const review=await app.preview(await source([first,second,third]));
  const save=config.storage.setItem;
  config.storage.setItem=()=>{throw Error('quota');};
  await assert.rejects(app.restore(review),/quota/);
  assert.equal(owner.writes.length,0);
  config.storage.setItem=save;
  const put=owner.put.bind(owner);
  owner.put=(id,...args)=>{if(id==='two')throw Error('disk full');put(id,...args);};
  await assert.rejects(app.restore(review),/disk full/);
  owner.put=put;
  owner.data.set('three',{n:777});
  const reopened=open([owner],config);
  await assert.rejects(reopened.resume(),/changed/);
  assert.deepEqual(owner.writes,['one']);
  await reopened.discard();
  assert.equal(await app.pending(),null);
  assert.deepEqual(owner.data.get('one'),{n:11});
  assert.deepEqual(owner.data.get('three'),{n:777});
});
test('silent owner failure remains pending and duplicate restores are idempotent',async()=>{
  const owner=fake('test',[first]),app=open([owner]),text=await source();
  const original=owner.put;
  owner.put=()=>{};
  await assert.rejects(app.restore(await app.preview(text)),/verify/);
  assert.equal((await app.pending()).skipped,1);
  owner.put=original;
  await app.resume();
  assert.equal((await app.restore(await app.preview(text))).skipped,2);
  assert.deepEqual(owner.writes,['two']);
});

for(const durable of [true,false])test('an old recovery page cannot resume or discard a replacement plan · '+(durable?'IndexedDB':'local'),async()=>{
  const config=options(durable?new IDBFactory():null),owner=fake('test'),other=open([owner],config);
  const app=open([owner],config),put=owner.put;
  owner.put=()=>{throw Error('interrupted');};
  await assert.rejects(app.restore(await app.preview(await source([first]))),/interrupted/);
  const old=await app.pending();
  await other.discard(old);
  await assert.rejects(other.restore(await other.preview(await source([second]))),/interrupted/);
  const pending=await other.pending();
  owner.put=put;
  await assert.rejects(app.discard(old),/recovery changed/);
  await assert.rejects(app.resume(old),/recovery changed/);
  assert.deepEqual(await other.pending(),pending);
  assert.deepEqual(owner.writes,[]);
  await other.resume(pending);
  assert.deepEqual(owner.writes,['two']);
  assert.equal(await app.pending(),null);
});

test('opening the workspace before an import does not create an empty recovery database',async()=>{
  const config=options(),app=open([fake('test')],config);
  assert.equal(await app.pending(),null);
  assert.deepEqual(await config.factory.databases(),[]);
});

test('damaged restore markers or colliding targets cannot approve or partially apply a staged selection',async t=>{
  const key='max-development-restore-v1';
  for(const [label,damage] of [
    ['partial flag',({status})=>{status.partial=false;}],
    ['missing restore id',({status})=>{delete status.id;}],
    ['negative skipped count',({status})=>{status.skipped=-1;status.total--;}],
    ['fractional skipped count',({status})=>{status.skipped=.5;status.total+=.5;}],
    ['oversized count',({status})=>{status.total=2049;status.skipped=status.total-2;}],
    ['duplicate input',({plan})=>{plan[1].id=plan[0].id;}],
    ['copy replaces another target',({plan})=>{plan[1].target=plan[0].target;}],
    ['copy requires an overwrite',({plan})=>{plan[1].expected={n:55};}],
    ['missing destination proof',({plan})=>{delete plan[1].expected;}]
  ])await t.test(label,async()=>{
    const config=options(null),owner=fake('test',[['two',{n:2}]]),app=open([owner],config);
    const save=owner.put;owner.copyId=()=>'fork';
    owner.put=()=>{throw Error('interrupted');};
    await assert.rejects(app.restore(await app.preview(await source()),{'test/two':'copy'}),/interrupted/);
    owner.put=save;
    const journal=JSON.parse(config.storage.getItem(key));
    damage(journal);
    config.storage.setItem(key,JSON.stringify(journal));
    const reopened=open([owner],config);
    await assert.rejects(reopened.resume(),/Invalid workspace recovery/);
    assert.deepEqual(owner.writes,[]);
    assert.deepEqual([...owner.data],[['two',{n:2}]]);
    assert.deepEqual(JSON.parse(config.storage.getItem(key)),journal);
  });
});

test('an all-kept or unchanged review remains partial without opening a writer database',async()=>{
  const config=options(),owner=fake('test',[first,['two',{n:2}]]),app=open([owner],config);
  const text=await source();
  const result=await app.restore(await app.preview(text),{'test/two':'keep'});
  assert.equal(result.partial,true);assert.equal(result.total,2);assert.equal(result.skipped,2);
  assert.equal(result.done,0);assert.deepEqual(owner.writes,[]);
  assert.deepEqual(await config.factory.databases(),[]);
  assert.equal(await app.pending(),null);
});
