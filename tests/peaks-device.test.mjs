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
