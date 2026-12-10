import test from 'node:test';
import assert from 'node:assert/strict';
import {workRecord} from '../spacetimedb/src/work-records.mjs';
import {createInvoice,createReceipt,encodeTextMe} from '../plate/textme-records.js';

function world() {
  const rows=new Map(),seats=new Map(),admissions=new Map();
  const db={worldAdmission:{sessionKey:{find:key=>admissions.get(key)}},worldSeat:{id:{find:id=>seats.get(id)},iter:()=>seats.values()},
    worldWorkRecord:{category:{filter:value=>[...rows.values()].filter(r=>r.category===value)},
      id:{find:id=>rows.get(id),update:row=>rows.set(row.id,row)},insert:row=>rows.set(row.id,row)}};
  function join(name,x=0){
    const serial=BigInt(seats.size+1),id=serial.toString(16).padStart(16,'0'),session=crypto.randomUUID();
    const key=name+'/'+name, tx={db,timestamp:{microsSinceUnixEpoch:1000n},sender:{toHexString:()=>name}};
    admissions.set(name+'/'+session,{profileKey:key,serial});
    seats.set(id,{id,profileKey:key,body:JSON.stringify({lastSeen:0,displayName:name,app:{room:'world'},actor:{x,y:0,z:0}})});
    return {id,request:cmd=>workRecord(tx,session,JSON.stringify(cmd))};
  }
  return {join};
}

test('nearby work acceptance serializes ownership, preserves independent evidence, and returns the original retry',()=>{
  const host=world(), requester=host.join('Sender'), observer=host.join('Observer'), outsider=host.join('Elsewhere',200000);
  for(const category of ['pickup','patrol','drive']){
    const id=crypto.randomUUID(),create={category,op:'create',id,title:'Collect sample',location:'Station',scheduledAt:'2030-02-20T08:00:00.000Z'};
    const act=(who,op,args)=>who.request({category,id,op,...args});
    assert.equal(requester.request(create).record.status,'open');
    if(category==='drive')assert.equal(requester.request(create).record.scheduledAt,create.scheduledAt);
    assert.equal(requester.request(create).record.revision,1);
    assert.equal(act(outsider,'open').status,404);
    const accept={requestId:crypto.randomUUID(),revision:1};
    assert.equal(act(observer,'accept',accept).record.owner,true);
    assert.equal(act(observer,'accept',accept).record.revision,2);
    assert.equal(act(requester,'accept',{...accept,requestId:crypto.randomUUID()}).status,409);
    const finish={requestId:crypto.randomUUID(),revision:2,note:'Field note'};
    assert.equal(act(requester,'complete',finish).status,403);
    assert.equal(act(observer,'complete',{...finish,note:''}).status,400);
    assert.equal(act(observer,'complete',finish).record.status,'complete');
    const end=act(requester,'open').record;
    assert.equal(end.history.length,2);
    assert.equal(end.history.at(-1).note,finish.note);
    assert.equal(end.ownerName,'Observer');
  }
});

test('custody acceptance, pickup, and recipient acknowledgement are separate transactions',()=>{
  const w=world(),sender=w.join('S'),carrier=w.join('C'),recipient=w.join('R'),id=crypto.randomUUID();
  const act=(who,op,revision,note='')=>who.request({op,category:'custody',id,revision,note,requestId:crypto.randomUUID()});
  const created=sender.request({op:'create',category:'custody',id,title:'Box',location:'Door',recipientSeat:recipient.id});
  assert.equal(created.record.status,'open');
  assert.equal(act(recipient,'accept',1).status,403);
  assert.equal(act(carrier,'accept',1).record.status,'accepted');
  assert.equal(act(recipient,'receive',2,'Receipt').status,409);
  assert.equal(act(carrier,'pickup',2,'Box received at dock').record.status,'in transit');
  assert.equal(act(carrier,'receive',3,'Box delivered').status,403);
  assert.equal(act(recipient,'receive',3,'Intact seal observed').record.status,'delivered');
});

test('TextMe mailboxes preserve Markdown and separately issued partial receipts',async()=>{
  const w=world(),issuer=w.join('Seller'),customer=w.join('Client'),unrelated=w.join('Visitor');
  const invoice=createInvoice({issuer:'Seller',recipient:'Client',description:'Description\n# Field evidence',amount:'21',unit:'USD'});
  const send=(who,record,recipientSeat)=>who.request({category:'textme',op:'send',id:record.id,markdown:encodeTextMe(record),recipientSeat});
  const open=(who,id)=>who.request({op:'open',category:'textme',id});
  assert.equal(send(issuer,invoice,customer.id).markdown,encodeTextMe(invoice));
  assert.equal(open(unrelated,invoice.id).status,404);
  assert.equal(open(customer,invoice.id).markdown,encodeTextMe(invoice));
  const receipt=await createReceipt(invoice,{amount:'7',description:'Separate partial receipt'});
  assert.equal(send(customer,receipt).status,403);
  assert.equal(send(issuer,receipt).markdown,encodeTextMe(receipt));
  assert.equal(open(customer,receipt.id).markdown,encodeTextMe(receipt));
  assert.equal(customer.request({category:'textme',op:'list'}).records.length,2);
});
