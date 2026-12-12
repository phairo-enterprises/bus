import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorkshop} from '../plate/plate-workshop.js';
import {comparePlates,withWorkshopLock,workshopStorageKey} from '../plate/workshop-revisions.js';

const origin={x:0,y:0,z:0,turn:0};
const shape={name:'Step',parts:[{asset:'shape/box',...origin,size:[80,16,40]}]};
function fixture(){
  let text=null,beforeWrite,reject=false,skip=false,serial=0;
  const storage={
    getItem(key){assert.equal(key,workshopStorageKey);return text;},
    setItem(key,raw){
      assert.equal(key,workshopStorageKey);
      const nested=beforeWrite;beforeWrite=null;
      nested?.();
      if(reject)throw Error('quota');
      if(!skip)text=raw;
    }
  };
  const library={entries:[],assets:new Map()};
  const open=()=>createWorkshop({storage,library,makeId:prefix=>prefix+'-'+(++serial)});
  const setup=open();setup.newPlate('West','west');setup.newPlate('East','east');setup.select('west');
  return {open,storage,interleave:fn=>{beforeWrite=fn;},refuse:()=>{reject=true;},ignore:()=>{skip=true;},
    get raw(){return text;},set raw(v){text=v;}};
}
for(const race of [false,true]){
  test('stale editors retain independent plate edits'+(race?' even inside the final write':''),()=>{
    const f=fixture(),data=JSON.parse(f.raw);
    data.extra={owner:'test'};data.documents.find(r=>r.document.id==='east').extra='preserved';
    f.raw=JSON.stringify(data);
    const a=f.open(),b=f.open();b.select('east');
    const change=()=>{b.rename('East wing');assert.equal(f.open().document.name,'East wing');};
    if(race)f.interleave(change);else change();
    a.rename('West wing');
    const seen=f.open();
    assert.equal(seen.document.name,'West wing');
    assert.equal(seen.documents.find(r=>r.id==='east').name,'East wing');
    assert.equal(a.alternatives.length,0);
    assert.deepEqual(JSON.parse(f.raw).extra,data.extra);
    assert.equal(JSON.parse(f.raw).documents.find(r=>r.document.id==='east').extra,'preserved');
    a.undo();seen.reload();
    assert.equal(seen.document.name,'West');
    seen.select('east');assert.equal(seen.document.name,'East wing');
  });
  test('competing placements retain both alternatives through a reload'+(race?' during a nested write':''),()=>{
    const f=fixture(),id=f.open().place(shape,origin);
    const a=f.open(),b=f.open();
    const change=()=>{b.move([id],{...origin,x:17,turn:1});};
    if(race)f.interleave(change);else change();
    a.move([id],{...origin,z:19,turn:2});
    const review=f.open(),[revision]=review.alternatives;
    assert.equal(revision.base.placements[0].turn,0);
    assert.equal(review.document.placements[0].turn,1);
    assert.equal(revision.alternative.placements[0].turn,2);
    const comparison=review.compare(revision.id);
    assert.equal(comparison.unresolved,true);
    const key='placements/'+id+'/pose';
    assert.equal(comparison.changes[0].key,key);
    const prior=f.raw;
    assert.throws(()=>review.resolve(revision.id,'combine'),/Choose valid/);
    assert.equal(f.raw,prior);
    review.resolve(revision.id,'combine',{[key]:'alternative'});
    assert.equal(review.document.placements[0].turn,2);
    const retained=f.open();
    assert.equal(retained.alternatives.length,0);
    assert.equal(retained.resolutions[0].saved.placements[0].turn,1);
    assert.equal(retained.resolutions[0].accepted.placements[0].turn,2);
    assert.equal(retained.revision,0);
    review.undo();
    assert.equal(f.open().document.placements[0].turn,1);
    assert.equal(f.open().resolutions.length,1);
  });
}

test('disjoint edits on one plate combine only after explicit selection',()=>{
  const f=fixture(),a=f.open(),b=f.open();
  a.rename('Park');b.setBudget(300,42);
  const reopened=f.open(),[pending]=reopened.alternatives;
  assert.equal(reopened.document.name,'Park');assert.equal(reopened.document.vertexBudget,undefined);
  assert.equal(reopened.compare(pending.id).unresolved,false);
  reopened.resolve(pending.id,'combine');
  assert.equal(f.open().document.name,'Park');assert.equal(f.open().document.vertexBudget,300);
  assert.equal(f.open().document.polygonBudget,42);
  assert.equal(f.open().resolutions[0].base.name,'West');
});

test('compare by identity across reordering, addition, removal, transforms and a change of source geometry',()=>{
  const f=fixture(),editor=f.open();
  const id=editor.place(shape,origin),other=editor.place(shape,{...origin,x:100});
  const base=editor.document,saved=structuredClone(base),alternate=structuredClone(base);
  saved.placements.reverse();saved.placements[0].x=-31;
  saved.items[0].parts[0].size[0]=120;
  alternate.placements.shift();
  alternate.items.push({...structuredClone(alternate.items[0]),id:'second'});
  alternate.items[0].parts[0].asset='shape/ramp';alternate.placements[0].item='second';
  const key='items/'+base.items[0].id+'/parts';
  const {combined,changes}=comparePlates(base,saved,alternate,{[key]:'alternative'});
  assert.deepEqual(changes.filter(c=>c.conflict).map(c=>c.key),[key]);
  assert.ok(changes.some(c=>c.key==='placements/'+id));
  assert.ok(changes.some(c=>c.key==='items/second'));
  assert.equal(combined.items[0].parts[0].asset,'shape/ramp');
  assert.deepEqual(combined.placements,[{...origin,id:other,item:'second',x:-31}]);
  const bad=structuredClone(base);bad.placements=[];bad.items=[];
  const more=structuredClone(base);more.placements.push({...base.placements[0],id:'copy'});
  assert.equal(comparePlates(base,bad,more).combined,null,'dangling source cannot be accepted');
});

test('rejection, a dropped write, removed storage and corrupt rows never advance an edit',()=>{
  for(const mode of ['quota','ignore','missing','broken','duplicate','future']){
    const f=fixture(),editor=f.open(),original=editor.document;
    if(mode==='quota')f.refuse();
    if(mode==='ignore')f.ignore();
    if(mode==='missing')f.raw=null;
    if(mode==='broken')f.raw='{';
    if(mode==='duplicate'){const data=JSON.parse(f.raw);data.documents.push(data.documents[0]);f.raw=JSON.stringify(data);}
    if(mode==='future'){const data=JSON.parse(f.raw);data.version=2;f.raw=JSON.stringify(data);}
    const incoming=f.raw;
    assert.throws(()=>editor.rename('Unsafe'),undefined,mode);
    assert.equal(editor.document,original);assert.equal(f.raw,incoming);
    assert.throws(()=>editor.select('east'));assert.equal(editor.document.id,'west');
    assert.throws(()=>editor.replaceRemote({plates:[{id:'extra',owned:true,document:{...original,id:'extra'},revision:2}]}));
    assert.equal(editor.published.length,0);assert.ok(!editor.documents.some(d=>d.id==='extra'));
  }
});

test('an obsolete comparison cannot accept edits made since the review opened',()=>{
  const f=fixture(),a=f.open(),b=f.open();
  a.rename('one');b.rename('two');
  const review=f.open(),pending=review.alternatives[0];
  const third=f.open();third.rename('three');
  assert.throws(()=>review.resolve(pending.id,'alternative'),/changed/);
  assert.equal(f.open().document.name,'three');
  review.reload();review.resolve(pending.id,'saved');
  assert.equal(f.open().resolutions[0].alternative.name,'two');
  assert.equal(f.open().document.name,'three');
});

test('a late network receipt updates the sent plate, never a newly selected plate or a later edit',async()=>{
  const f=fixture(),a=f.open(),b=f.open();
  const pending=Promise.withResolvers();
  const receipt=a.publish({publish:()=>pending.promise},0);
  b.rename('Later draft');a.select('east');pending.resolve({revision:1});
  assert.equal((await receipt).hasLaterEdits,true);
  assert.equal(a.document.id,'east');assert.equal(a.revision,0);
  const editor=f.open();editor.select('west');assert.equal(editor.revision,1);
  assert.equal(editor.document.name,'Later draft');
  assert.equal(editor.alternatives.length,0);
});

test('host refresh invalidates an obsolete undo but a receipt or a sibling write does not',async()=>{
  const f=fixture(),a=f.open(),b=f.open();
  a.rename('Published name');
  await a.publish({publish:async()=>({revision:1})},0);
  assert.equal(a.canUndo,true);
  b.select('east');b.rename('New wing');
  a.reload();
  assert.equal(a.canUndo,true);
  a.replaceRemote({plates:[{owned:true,document:{...a.document,name:'New host name'},revision:2}]});
  assert.equal(a.canUndo,false);
  a.undo();
  assert.equal(f.open().document.name,'New host name');
});

test('unreadable local history cannot crash the review panel or erase the last saved geometry',()=>{
  const f=fixture(),data=JSON.parse(f.raw);
  data.documents.find(row=>row.document.id==='west').localRevisions={broken:true};
  f.raw=JSON.stringify(data);
  const raw=f.raw,editor=f.open();
  assert.equal(editor.document.name,'West');
  assert.deepEqual(editor.alternatives,[]);assert.deepEqual(editor.resolutions,[]);
  assert.throws(()=>editor.rename('Unsafe'),/unreadable/);assert.equal(f.raw,raw);
});

test('quota failure during resolution leaves both alternatives exactly as saved',()=>{
  const f=fixture(),a=f.open(),b=f.open();
  a.rename('First');b.rename('Second');
  const editor=f.open(),[pending]=editor.alternatives,raw=f.raw;
  f.refuse();
  assert.throws(()=>editor.resolve(pending.id,'alternative'),/quota/);
  assert.equal(f.raw,raw);assert.deepEqual(editor.alternatives,[pending]);
  assert.equal(editor.document.name,'First');assert.deepEqual(editor.resolutions,[]);
});

test('a real lock serializes concurrent editor commands against the shared record',async t=>{
  if(!navigator.locks?.request)return t.skip('Web Locks unavailable');
  const f=fixture(),a=f.open(),b=f.open();b.select('east');
  const events=[];
  await Promise.all([withWorkshopLock(async()=>{
    events.push('entered');
    await new Promise(resolve=>setImmediate(resolve));a.rename('A');events.push('committed');
  }),withWorkshopLock(()=>{events.push('second');b.rename('B');})]);
  assert.deepEqual(events,['entered','committed','second']);
  assert.deepEqual(f.open().documents.slice(-2).map(d=>d.name),['A','B']);
});
