import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspace} from '../plate/development-workspace.js';
import {challengeWorkspaceOwners} from '../plate/workspace-challenges.js';
import {createSpiralChallenges} from '../plate/spiral-challenge-store.js';
import {spiralPlates} from '../plate/dev-spiral-path.js';
import {createSpiralPortals} from '../plate/spiral-portals.js';
import {createRaceRecords} from '../plate/race-records.js';

const prefix='max.spiral-challenge.v1/',journal='max-development-restore-v1';
const route='1,610,320>2,940,320',short='1,620,320>1,680,320';
const reader=storage=>createSpiralChallenges(storage,()=>({id:'backup-strats',space:{plates:spiralPlates}}));
const workspace=storage=>createWorkspace({owners:challengeWorkspaceOwners(storage),storage,factory:null});
const key=row=>'challenge/'+row.id;
function device(entries=[]){
  const data=new Map(entries),writes=[];
  return {data,writes,get length(){return data.size;},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k),
    setItem(k,v){writes.push(k);data.set(k,v);}};
}
async function selection(count=1){
  const source=device(),catalog=reader(source);
  const rows=Array.from({length:count},(_,n)=>catalog.save({name:'Route '+n,code:route}));
  const text=await workspace(source).exportText(rows.map(key));
  return {rows,text};
}

test('selected unfinished challenges reopen at their exact historical revision and remain editable without progress',async()=>{
  const source=device(),catalog=reader(source);
  const first=catalog.save({name:'Unfinished',code:short});
  const edited=catalog.save({...first,name:'Climb',code:route});
  const historical={...edited,environment:{...edited.environment,revision:'8'.repeat(64)}};
  source.data.set(prefix+edited.id,JSON.stringify(historical));
  catalog.save({name:'Private',code:short});
  source.data.set('max.spiral.v1/earned/1','1');source.data.set('max.spiral.v1/reward/1','private');
  const board=workspace(source),[chosen]=await board.list();
  assert.equal(chosen.key,key(edited));assert.match(chosen.label,/Climb.*r2/);
  const text=await board.exportText([chosen.key]),packet=JSON.parse(text);
  assert.equal(packet.partial,true);assert.deepEqual(packet.rows.map(r=>r.payload),[historical]);
  assert.doesNotMatch(text,/private|earned|reward/i);
  const target=device(),app=workspace(target),plan=await app.preview(text);
  assert.equal(plan.rows[0].status,'add');assert.equal(target.writes.length,0);
  const result=await app.restore(plan);
  assert.ok(result.partial);assert.equal(result.done,1);assert.equal(await app.pending(),null);
  const reopen=reader(target);assert.deepEqual(reopen.exportDefinition(edited.id),historical);
  const same=workspace(target),review=await same.preview(text),before=[...target.writes];
  assert.equal(review.rows[0].status,'same');assert.equal((await same.restore(review)).skipped,1);
  assert.deepEqual(target.writes,before);
  const next=reopen.save({...historical,code:short},historical);
  assert.equal(next.revision,3);assert.deepEqual(reader(target).open(next.id),next);
  assert.deepEqual(catalog.open(first.id),historical);
  const portals=createSpiralPortals(target,createRaceRecords(target),assert.fail);
  assert.equal(portals.active,null);assert.equal(portals.visitedCount,0);assert.equal(portals.earnedCount(),0);
  assert.equal(portals.rewardId(1),undefined);assert.equal(portals.best(route),undefined);
  assert.equal(portals.best(short),undefined);assert.deepEqual(portals.codes(),[]);
  assert.deepEqual([...target.data.keys()].sort(),[prefix+edited.id,journal].sort());
});

test('same-ID differences require explicit Keep before any add and preserve unselected records byte for byte',async()=>{
  const {rows:[a,b],text}=await selection(2);
  for(const changed of [{name:'Local'},{revision:4},{environment:{...b.environment,revision:'b'.repeat(64)}}]){
    const store=device([['max.spiral.v1/reward/1','own'],['max.plate.race-best.v1/spiral/'+route+'/190','1']]);
    reader(store).save({name:'Untouched',code:short});
    store.data.set(prefix+b.id,JSON.stringify({...b,...changed},null,2)+'\n');
    const prior=[...store.data];store.writes.length=0;
    const app=workspace(store),plan=await app.preview(text);
    assert.deepEqual(plan.rows.map(r=>r.status),['add','conflict']);
    assert.deepEqual(plan.rows[1].choices,['keep']);
    for(const choice of [undefined,'replace','copy']){
      await assert.rejects(app.restore(plan,{[key(b)]:choice}),/conflict resolution/);
      assert.deepEqual(store.writes,[]);assert.deepEqual([...store.data],prior);
    }
    const status=await app.restore(plan,{[key(b)]:'keep'});
    assert.deepEqual([status.partial,status.done,status.skipped,status.total],[true,1,1,2]);
    assert.deepEqual(reader(store).open(a.id),a);
    for(const [k,v] of prior)assert.equal(store.data.get(k),v);
  }
});

test('bad identity, altered support, noncanonical data and embedded awards fail before even staging a valid earlier selection',async()=>{
  const {rows:[a,b],text}=await selection(2),store=device(),app=workspace(store);
  for(const fields of [{id:a.id},{revision:0},{code:' '+route},{surfaces:[...b.surfaces].reverse()},
      {environment:{...b.environment,earned:true}},{finish:{ticks:17}},{reward:1},{visits:[]}]){
    const packet=JSON.parse(text);Object.assign(packet.rows[1].payload,fields);
    await assert.rejects(app.preview(JSON.stringify(packet)),/identity|surface|canonical|Invalid/i);
  }
  assert.deepEqual(store.writes,[]);assert.equal(await app.pending(),null);
  store.data.set(prefix+a.id,'{');await assert.rejects(app.preview(text),SyntaxError);
  assert.equal(store.data.get(prefix+a.id),'{');assert.deepEqual(store.writes,[]);
});

test('a competing edit between preview and acceptance blocks the entire selection without replacing local work',async()=>{
  const {rows:[a,b],text}=await selection(2),store=device(),app=workspace(store);
  const plan=await app.preview(text);
  reader(store).importDefinition({...b,name:'Concurrent'});store.writes.length=0;
  await assert.rejects(app.restore(plan),/changed/);
  assert.deepEqual(store.writes,[]);assert.equal(reader(store).lookup(a.id),null);
  assert.equal(reader(store).open(b.id).name,'Concurrent');assert.equal(await app.pending(),null);
});

test('interruption after the native commit reopens exactly once when the journal advances on a later visit',async()=>{
  const {rows:[a,b],text}=await selection(2),store=device(),app=workspace(store);
  const write=store.setItem;
  store.setItem=(k,v)=>{
    if(k===journal && JSON.parse(v).status?.done===1)throw Error('Interrupted marker');
    write(k,v);
  };
  await assert.rejects(app.restore(await app.preview(text)),/Interrupted marker/);
  assert.deepEqual(reader(store).open(a.id),a);assert.equal(reader(store).lookup(b.id),null);
  const reopened=workspace(store),pending=await reopened.pending();
  assert.equal(pending.done,0);assert.equal(pending.total,2);assert.equal(pending.partial,true);
  store.setItem=write;const result=await reopened.resume();
  assert.equal(result.done,2);assert.equal(await reopened.pending(),null);
  assert.deepEqual(store.writes.filter(k=>k.startsWith(prefix)),[prefix+a.id,prefix+b.id]);
  assert.deepEqual(reader(store).open(b.id),b);
});

test('a dropped definition keeps recovery partial and a later collision blocks all remaining writes before discard',async()=>{
  const {rows:[a,b,c],text}=await selection(3),store=device(),app=workspace(store);
  const write=store.setItem;store.setItem=(k,v)=>{if(k!==prefix+b.id)write(k,v);};
  await assert.rejects(app.restore(await app.preview(text)),/unconfirmed/);
  const pending=await app.pending();assert.equal(pending.done,1);assert.equal(pending.partial,true);
  store.setItem=write;const local=reader(store).importDefinition({...c,name:'Intervening edit'});
  const reopened=workspace(store);store.writes.length=0;
  await assert.rejects(reopened.resume(),/changed/);assert.deepEqual(store.writes,[]);
  await reopened.discard();assert.equal(await reopened.pending(),null);
  assert.deepEqual(reader(store).open(a.id),a);assert.equal(reader(store).lookup(b.id),null);
  assert.deepEqual(reader(store).open(c.id),local);
});
