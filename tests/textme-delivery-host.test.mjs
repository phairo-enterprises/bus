import test from 'node:test';
import assert from 'node:assert/strict';
import {workDocument} from '../spacetimedb/src/work-documents.mjs';
import {createInvoice,createReceipt,encodeTextMe} from '../plate/textme-records.js';
import {fingerprint} from '../plate/textme-package.js';

test('delivery inspection preserves the original issuer, addressed seat, recipient profile and receipt source without a write',async()=>{
  const sender={name:'A',key:'private-a'},other={name:'A',key:'private-b'};
  const table=new Map();
  let key='private-c';
  const tx={db:{worldWorkRecord:{id:{find:id=>table.get(id)},insert:row=>table.set(row.id,row)},
    worldSeat:{id:{find:id=>({id,profileKey:key,body:JSON.stringify({displayName:'C',lastSeen:10})})}}}};
  const call=(cmd,who=sender)=>workDocument(tx,who,20,cmd);
  const invoice=createInvoice({issuer:'A',recipient:'C',description:'Crate',unit:'unit',amount:'1'});
  const probe=async(record,recipientSeat)=>({op:'delivery',kind:record.kind,id:record.id,recipientSeat,
    issuer:record.issuer,recipient:record.recipient,invoiceId:record.invoiceId,invoiceHash:record.invoiceHash,
    fingerprint:await fingerprint(record)});
  const check=await probe(invoice,'seat-c'),ready=call(check);
  assert.equal(ready.state,'absent');
  assert.equal(table.size,0);
  assert.doesNotMatch(JSON.stringify(ready),/private-/);
  assert.notEqual(call(check,other).binding,ready.binding);
  const request={op:'send',id:invoice.id,recipientSeat:'seat-c',markdown:encodeTextMe(invoice),binding:ready.binding};
  key='private-d';
  assert.equal(call(request).status,409);
  assert.notEqual(call(check).binding,ready.binding);
  assert.equal(table.size,0);
  key='private-c';
  assert.equal(call(request).sentAt,20);
  assert.equal(call(request).sentAt,20);
  assert.equal(call({...request,binding:'stale'}).status,409);
  assert.deepEqual(call(check),{state:'delivered',sentAt:20,binding:ready.binding});
  assert.equal(call({...check,recipientSeat:'wrong'}).status,409);
  assert.equal(call({...check,fingerprint:'sha256:'+'a'.repeat(64)}).status,409);
  assert.equal(call(check,other).status,409);
  const receipt=await createReceipt(invoice);
  const inspect=await probe(receipt);
  assert.equal(call({...inspect,invoiceHash:'stale'}).status,409);
  assert.equal(call(inspect,other).status,409);
  const binding=call(inspect).binding;
  assert.equal(call({op:'send',id:receipt.id,markdown:encodeTextMe(receipt),binding}).sentAt,20);
  assert.equal(call(inspect).state,'delivered');
  assert.equal(table.size,2);
});
