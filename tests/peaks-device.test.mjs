import test from 'node:test';
import assert from 'node:assert/strict';
import {jungleDevice,jungleKey,peaksReceiptKey} from '../plate/jungle-device.js';
import {createJungleSchedule,junglePlayer as player} from '../plate/jungle-schedule.js';
import {createLocalDemoSave,localPlayerKey} from '../plate/local-demo-save.js';

const course={id:'rat-001',next:'rat-002',lineup:{seats:Array(100)},raceRecordId:'rat-001/super-s9-r10-1'};
function visit(){
  const f=createJungleSchedule(course,{version:1,globs:75,claims:1,issued:1,banked:7,
    holder:player,away:false,residents:[player],winner:player,ticket:null});
  const issued=f.request('advance');
  for(let i=0;i<issued.remaining;i++)f.advance();
  const admitted=f.snapshot();
  f.finishPeaks({entries:100,order:[player],ticks:452});
  return {admitted,result:f.snapshot()};
}
function device(){
  const files=new Map();
  const storage={get length(){return files.size;},key:i=>[...files.keys()][i],
    getItem:k=>files.get(k)??null,setItem:(k,v)=>files.set(k,v),removeItem:k=>files.delete(k)};
  return {storage,files,browser:{location:{origin:'http://127.0.0.1:3181',search:''},localStorage:storage}};
}
function refused(){
  const {admitted,result}=visit();
  const d=device(),{storage,files}=d;
  const original=storage.setItem;
  const source=jungleDevice(storage);
  source.write(admitted);
  const earlier=jungleDevice(storage);
  storage.setItem=(key,value)=>{
    if(key===jungleKey)throw new DOMException('No space','QuotaExceededError');
    original(key,value);
  };
  source.write(result);
  storage.setItem=original;
  assert.ok(files.has(peaksReceiptKey));
  return {...d,earlier,result,admitted};
}

test('receipt recovery requires the same original entry, even on a stale page',()=>{
  const {files,storage,earlier,admitted,result}=refused();
  assert.deepEqual(jungleDevice(storage).saved.schedule,result);
  const before=Array.from(files);
  assert.throws(()=>earlier.write(admitted),/changed/);
  assert.deepEqual(Array.from(files),before);
  const sameClock={version:1,schedule:admitted,scene:{other:true}};
  files.set(jungleKey,JSON.stringify(sameClock));
  const changed=Array.from(files);
  assert.throws(()=>jungleDevice(storage),/does not match/);
  assert.deepEqual(Array.from(files),changed);
});

for(const removal of ['exception','silent refusal'])test('interrupted receipt retirement · '+removal,()=>{
  const {storage,files,result}=refused();
  const d=jungleDevice(storage),remove=storage.removeItem;
  storage.removeItem=()=>{if(removal==='exception')throw Error('interrupted');};
  assert.throws(()=>d.write(result));
  assert.equal(files.has(peaksReceiptKey),true);
  assert.deepEqual(JSON.parse(files.get(jungleKey)).schedule,result);
  assert.deepEqual(jungleDevice(storage).saved.schedule,result);
  storage.removeItem=remove;
  d.write(result);
  assert.equal(files.has(peaksReceiptKey),false);
  assert.deepEqual(jungleDevice(storage).saved.schedule,result);
});

test('an earlier World branch or an invalid receipt cannot settle a different ticket',()=>{
  const {storage,files,admitted,result}=refused();
  const receipt=JSON.parse(files.get(peaksReceiptKey));
  files.set(localPlayerKey,JSON.stringify({sharedPlate:{jungleSchedule:result}}));
  for(const change of [r=>r.ticket.id++,r=>r.ticket.source='wrong',r=>r.claims++,r=>r.banked++,r=>r.ticket.kind='spectator']){
    const other=structuredClone(result);
    change(other);
    files.set(peaksReceiptKey,JSON.stringify({...receipt,after:JSON.stringify({version:1,schedule:other})}));
    const before=Array.from(files);
    assert.throws(()=>jungleDevice(storage));
    assert.deepEqual(Array.from(files),before);
  }
  files.delete(peaksReceiptKey);
  assert.deepEqual(jungleDevice(storage).saved.schedule,admitted);
});

test('a failed ordinary reservation cannot create an alternate receipt',()=>{
  const {files,storage}=device();
  const {admitted}=visit();
  storage.setItem=()=>{throw new DOMException('No space','QuotaExceededError');};
  assert.throws(()=>jungleDevice(storage).write(admitted),/No space/);
  assert.equal(files.size,0);
});

test('a Jungle receipt closes the original reservation even after a missed racing write',()=>{
  const {files,storage}=device(),original=storage.setItem;
  const gate=jungleDevice(storage),s=createJungleSchedule(course);
  const paid=s.request('race'),reservation=s.snapshot();
  gate.write(reservation,{session:{tick:17}});
  const racing={...reservation,ticket:{...paid,phase:'racing',remaining:0}};
  const run=createJungleSchedule({...course,checkpoints:[{requiredCoins:75}],coins:[{value:75}]},racing);
  run.finish({ticks:18067,gateIndex:1,coins:75,entries:100,order:['jungle-2',player]});
  const result=run.snapshot();
  assert.equal(result.globs,125);
  assert.equal(result.claims,0);
  storage.setItem=(key,value)=>{if(key!==jungleKey)original(key,value);};
  assert.throws(()=>gate.write(racing,{session:{tick:3617}}),/could not be saved/);
  assert.equal(files.has(peaksReceiptKey),false);
  gate.write(result);
  assert.equal(gate.pendingResult,true);
  assert.deepEqual(jungleDevice(storage).saved.schedule,result);
  const raw=files.get(peaksReceiptKey),receipt=JSON.parse(raw);
  for(const change of [
    a=>a.ticket.number++,a=>a.ticket.owner='jungle-2',a=>a.ticket.defender='jungle-3',
    a=>a.ticket.free=true,a=>a.ticket.absent=true,a=>a.ticket.remaining++,
    a=>a.globs++,a=>a.banked++,a=>a.claims++,a=>a.ticket.coins++,a=>a.ticket.extra++,
    a=>a.ticket.full=false,a=>a.ticket.place=1,a=>a.peaks={winner:player}
  ]){
    const changed=structuredClone(result);
    change(changed);
    files.set(peaksReceiptKey,JSON.stringify({...receipt,after:JSON.stringify({version:1,schedule:changed})}));
    const prior=Array.from(files);
    assert.throws(()=>jungleDevice(storage),/does not match/);
    assert.deepEqual(Array.from(files),prior);
  }
  storage.setItem=original;
  files.set(peaksReceiptKey,raw);
  gate.write(result);
  assert.equal(gate.pendingResult,false);
  assert.equal(files.has(peaksReceiptKey),false);
  assert.deepEqual(jungleDevice(storage).saved.schedule,result);
});

test('a local demo checkpoint carries a matching pending result, never an orphan',async()=>{
  const {browser,files,result}=refused();
  let stored={revision:'0',checkpoint:''};
  const exchange=async(revision,checkpoint)=>{
    if(checkpoint)stored={revision:String(+revision+1),checkpoint};
    return stored;
  };
  await createLocalDemoSave(browser,exchange).initialize();
  const restored=device();
  await createLocalDemoSave(restored.browser,exchange).initialize();
  assert.equal(restored.files.get(jungleKey),files.get(jungleKey));
  assert.equal(restored.files.get(peaksReceiptKey),files.get(peaksReceiptKey));
  const gate=jungleDevice(restored.storage);
  assert.deepEqual(gate.saved.schedule,result);
  gate.write(result);
  assert.equal(restored.files.has(peaksReceiptKey),false);
  const broken=device(),packet=JSON.parse(stored.checkpoint);
  packet.records=packet.records.filter(([k])=>k!==jungleKey);
  stored={revision:'2',checkpoint:JSON.stringify(packet)};
  await createLocalDemoSave(broken.browser,exchange).initialize();
  assert.equal(broken.files.has(peaksReceiptKey),false);
  assert.equal(broken.files.has(jungleKey),false);
});
